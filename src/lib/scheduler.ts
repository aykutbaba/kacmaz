import { db } from "@/db";
import { ensureSchema } from "@/db/migrate";
import { syncState, type SyncJob, type SyncStateRow } from "@/db/schema";
import { refreshTopResearch } from "./research";
import { fillSaleStarts, syncCatalog, syncDeals } from "./sync";

const MINUTE = 60_000;
const DEALS_EVERY = 20 * MINUTE;
const CATALOG_EVERY = 6 * 60 * MINUTE;
const RETRY_AFTER_ERROR = 2 * MINUTE;

const shared = globalThis as typeof globalThis & { __kacmazScheduler?: boolean };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let schema: Promise<void> | null = null;
/** Creates missing tables once; a failed attempt (database still booting) is retried. */
export const prepareDatabase = () =>
  (schema ??= ensureSchema().catch((error) => {
    schema = null;
    throw error;
  }));

/** Runs `task` forever. A task returning true is called again right away. */
async function loop(name: string, pause: number, task: () => Promise<boolean>) {
  for (;;) {
    let more = false;
    try {
      await prepareDatabase();
      more = await task();
    } catch (error) {
      console.error(`[scheduler:${name}]`, error instanceof Error ? error.message : error);
    }
    await sleep(more ? 1500 : pause);
  }
}

function isDue(state: SyncStateRow | undefined, every: number): boolean {
  if (!state) return true;
  const idleFor = Date.now() - state.heartbeatAt.getTime();
  if (state.status === "running") return idleFor > MINUTE;
  if (state.status === "error") return idleFor > RETRY_AFTER_ERROR;
  return !state.succeededAt || Date.now() - state.succeededAt.getTime() > every;
}

/** Keeps prices, rankings and comments current for as long as the server runs. */
export function startScheduler() {
  if (shared.__kacmazScheduler) return;
  shared.__kacmazScheduler = true;

  const readState = async () => {
    const rows = await db.select().from(syncState);
    return new Map<SyncJob, SyncStateRow>(rows.map((row) => [row.job, row]));
  };

  void loop("store", 30_000, async () => {
    const state = await readState();
    if (isDue(state.get("deals"), DEALS_EVERY)) {
      await syncDeals();
      await fillSaleStarts();
    } else if (isDue(state.get("catalog"), CATALOG_EVERY)) {
      await syncCatalog();
      await fillSaleStarts();
    }
    return false;
  });

  void loop("research", 60_000, async () => {
    const state = await readState();
    if (!state.get("deals")?.succeededAt) return false;
    return refreshTopResearch();
  });
}
