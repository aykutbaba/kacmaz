import { and, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  games,
  mentions,
  research,
  type Game,
  type NewMention,
  type Research,
  type SourceName,
  type SourceStatus,
} from "@/db/schema";
import { mapLimit } from "./http";
import { fetchBluesky } from "./sources/bluesky";
import { fetchMetacritic, findMetacriticSlug } from "./sources/metacritic";
import { fetchSteam, findSteamApp } from "./sources/steam";
import { fillSaleStarts, rescore } from "./sync";

const MINUTE = 60_000;
const DAY = 86_400_000;

/** Opening a game re-reads its comments if they are older than this. */
const OPENED_REFRESH_AFTER = 20 * MINUTE;
/** Games at the top of the ranking are re-read this often in the background. */
const TOP_REFRESH_AFTER = 3 * 60 * MINUTE;
const TOP_SIZE = 150;

/** The background refresh uses three of these, the rest are for visitors. */
const MAX_PARALLEL = 8;

type ResearchQueue = {
  inFlight: Map<string, Promise<void>>;
  active: number;
  waiting: (() => void)[];
};
const shared = globalThis as typeof globalThis & { __kacmazResearch?: ResearchQueue };
const queue: ResearchQueue = (shared.__kacmazResearch ??= {
  inFlight: new Map(),
  active: 0,
  waiting: [],
});

/** Waits for a free slot so many visitors at once don't flood the other sites. */
async function inTurn(task: () => Promise<void>) {
  if (queue.active >= MAX_PARALLEL) {
    await new Promise<void>((resolve) => queue.waiting.push(resolve));
  }
  queue.active++;
  try {
    await task();
  } finally {
    queue.active--;
    queue.waiting.shift()?.();
  }
}

/** Comments count from the start of the sale, or the last 30 days without one. */
const windowStartFor = (game: Pick<Game, "onSale" | "saleStartsAt">, now: number) =>
  game.onSale && game.saleStartsAt ? game.saleStartsAt : new Date(now - 30 * DAY);

/** True when there is no research, it is old, or a sale began or ended since. */
export function needsResearch(
  game: Pick<Game, "onSale" | "saleStartsAt">,
  found: Pick<Research, "windowStart" | "researchedAt"> | null,
  now = new Date(),
  maxAge = OPENED_REFRESH_AFTER,
): boolean {
  if (!found) return true;
  const time = now.getTime();
  const expected = windowStartFor(game, time).getTime();
  return (
    time - found.researchedAt.getTime() > maxAge ||
    Math.abs(found.windowStart.getTime() - expected) > DAY
  );
}

/** Collects ratings and comments for one game. Concurrent calls share one run. */
export function researchGame(productId: string): Promise<void> {
  const running = queue.inFlight.get(productId);
  if (running) return running;
  const run = inTurn(() => collect(productId)).finally(() => queue.inFlight.delete(productId));
  queue.inFlight.set(productId, run);
  return run;
}

async function collect(productId: string) {
  await fillSaleStarts([productId]).catch((error) =>
    console.error("[research] sale start lookup failed", productId, error),
  );
  const [game] = await db.select().from(games).where(eq(games.productId, productId));
  if (!game) return;
  const [previous] = await db.select().from(research).where(eq(research.productId, productId));

  const title = game.titleEn ?? game.title;
  const windowStart = windowStartFor(game, Date.now());

  const [steam, metacritic, bluesky] = await Promise.allSettled([
    (async () => {
      const app =
        previous?.steamAppId && previous.steamName
          ? { appId: previous.steamAppId, name: previous.steamName }
          : await findSteamApp(title);
      return app && fetchSteam(app, windowStart);
    })(),
    (async () => {
      const slug =
        previous?.metacriticSlug ??
        (await findMetacriticSlug(title, game.releaseDate?.getUTCFullYear() ?? null));
      return slug && fetchMetacritic(slug);
    })(),
    fetchBluesky(title, windowStart),
  ]);

  const status = (result: PromiseSettledResult<unknown>): SourceStatus => {
    if (result.status === "rejected") return "error";
    const found = Array.isArray(result.value) ? result.value.length > 0 : Boolean(result.value);
    return found ? "ok" : "none";
  };
  const sources: Record<SourceName, SourceStatus> = {
    steam: status(steam),
    metacritic: status(metacritic),
    bluesky: status(bluesky),
  };

  const row: Research = {
    // When a site is unreachable, keep what it said last time.
    ...(previous ?? EMPTY),
    productId,
    windowStart,
    sources,
    researchedAt: new Date(),
  };
  const found: Omit<NewMention, "productId">[] = [];

  if (steam.status === "fulfilled" && steam.value) {
    const s = steam.value;
    row.steamAppId = s.appId;
    row.steamName = s.name;
    row.steamPositive = s.positive;
    row.steamTotal = s.total;
    row.steamSincePositive = s.sincePositive;
    row.steamSinceTotal = s.sinceTotal;
    row.steamDaily = s.daily;
    found.push(...s.mentions);
  }
  if (metacritic.status === "fulfilled" && metacritic.value) {
    const m = metacritic.value;
    row.metacriticSlug = m.slug;
    row.metascore = m.metascore;
    row.metascoreCount = m.metascoreCount;
    row.userScore = m.userScore;
    row.userScoreCount = m.userScoreCount;
    if (m.incomplete) sources.metacritic = "error";
    found.push(...m.mentions);
  }
  if (bluesky.status === "fulfilled") found.push(...bluesky.value);

  await db.insert(research).values(row).onConflictDoUpdate({ target: research.productId, set: row });

  const rows = [
    ...new Map(
      found.map((m) => [m.id, { ...m, id: `${productId}:${m.id}`, productId }]),
    ).values(),
  ];
  if (rows.length > 0) {
    await db
      .insert(mentions)
      .values(rows)
      .onConflictDoUpdate({
        target: mentions.id,
        set: {
          body: sql`excluded.body`,
          likes: sql`excluded.likes`,
          rating: sql`excluded.rating`,
          ratingLabel: sql`excluded.rating_label`,
          detail: sql`excluded.detail`,
        },
      });
  }
  await db
    .delete(mentions)
    .where(
      and(
        eq(mentions.productId, productId),
        lt(mentions.postedAt, new Date(windowStart.getTime() - 365 * DAY)),
      ),
    );
  await rescore([productId]);
}

const EMPTY: Omit<Research, "productId" | "windowStart" | "sources" | "researchedAt"> = {
  steamAppId: null,
  steamName: null,
  steamPositive: null,
  steamTotal: null,
  steamSincePositive: null,
  steamSinceTotal: null,
  steamDaily: null,
  metacriticSlug: null,
  metascore: null,
  metascoreCount: null,
  userScore: null,
  userScoreCount: null,
};

/** Researches the next few top-ranked games. Returns true if there is more to do. */
export async function refreshTopResearch(batchSize = 9): Promise<boolean> {
  const best = db
    .selectDistinctOn([games.baseKey], {
      productId: games.productId,
      dealScore: games.dealScore,
    })
    .from(games)
    .where(
      and(
        eq(games.onSale, true),
        or(isNull(games.saleEndsAt), gt(games.saleEndsAt, new Date())),
      ),
    )
    .orderBy(games.baseKey, desc(games.dealScore))
    .as("best");
  const top = await db
    .select({
      productId: best.productId,
      onSale: games.onSale,
      saleStartsAt: games.saleStartsAt,
      found: research,
    })
    .from(best)
    .innerJoin(games, eq(games.productId, best.productId))
    .leftJoin(research, eq(research.productId, best.productId))
    .orderBy(sql`${best.dealScore} desc nulls last`)
    .limit(TOP_SIZE);

  const now = new Date();
  const due = top.filter(({ found, ...game }) => {
    const failed = found && Object.values(found.sources).includes("error");
    return needsResearch(game, found, now, failed ? 30 * MINUTE : TOP_REFRESH_AFTER);
  });

  await mapLimit(due.slice(0, batchSize), 3, async ({ productId }) => {
    await researchGame(productId).catch((error) =>
      console.error("[research]", productId, error instanceof Error ? error.message : error),
    );
  });
  return due.length > batchSize;
}
