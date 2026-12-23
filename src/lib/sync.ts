import { and, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { games, research, syncState, type NewGame, type SyncJob } from "@/db/schema";
import { mapLimit } from "./http";
import { dealScore } from "./score";
import {
  CATALOG_BATCH,
  PAGE_SIZE,
  fetchBrowsePage,
  fetchCatalogDetails,
  toGameRow,
  type StoreProduct,
} from "./xbox";

const DAY = 86_400_000;
const PARALLEL_PAGES = 6;

type Progress = { done: number; total: number };

/** Takes the job unless another run is alive (its heartbeat is recent). */
async function claim(job: SyncJob): Promise<boolean> {
  const now = new Date();
  const fresh = { status: "running" as const, startedAt: now, heartbeatAt: now, done: 0, total: 0 };
  const claimed = await db
    .insert(syncState)
    .values({ job, ...fresh })
    .onConflictDoUpdate({
      target: syncState.job,
      set: { ...fresh, error: null },
      setWhere: sql`${syncState.status} <> 'running' or ${syncState.heartbeatAt} < now() - interval '60 seconds'`,
    })
    .returning({ job: syncState.job });
  return claimed.length > 0;
}

async function runJob(job: SyncJob, work: (progress: Progress) => Promise<number>) {
  if (!(await claim(job))) return;
  const progress: Progress = { done: 0, total: 0 };
  const where = eq(syncState.job, job);
  const heartbeat = setInterval(() => {
    db.update(syncState)
      .set({ ...progress, heartbeatAt: new Date() })
      .where(and(where, eq(syncState.status, "running")))
      .catch(() => undefined);
  }, 1500);

  try {
    const itemCount = await work(progress);
    clearInterval(heartbeat);
    const now = new Date();
    await db
      .update(syncState)
      .set({ status: "ok", succeededAt: now, heartbeatAt: now, itemCount, error: null, ...progress })
      .where(where);
  } catch (error) {
    clearInterval(heartbeat);
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[sync:${job}]`, message);
    await db
      .update(syncState)
      .set({ status: "error", heartbeatAt: new Date(), error: message })
      .where(where);
  }
}

const STORE_COLUMNS = [
  "title", "baseKey", "searchText", "developer", "publisher", "shortDescription", "description",
  "poster", "boxArt", "heroArt", "genres", "platforms", "passes", "ageRating", "releaseDate",
  "xboxRating", "xboxRatingCount", "price", "msrp", "discountPct", "currency", "availabilityId",
  "onSale", "saleEndsAt", "lastSeenAt",
] as const satisfies readonly (keyof NewGame)[];

async function saveGames(rows: NewGame[], withPopularity: boolean) {
  // The same id twice in one statement is an error in Postgres.
  const unique = [...new Map(rows.map((row) => [row.productId, row])).values()];
  if (unique.length === 0) return;

  const columns = withPopularity ? [...STORE_COLUMNS, "popularityRank" as const] : STORE_COLUMNS;
  const set = Object.fromEntries(
    columns.map((key) => [key, sql.raw(`excluded."${games[key].name}"`)]),
  );
  await db
    .insert(games)
    .values(unique)
    .onConflictDoUpdate({
      target: games.productId,
      set: {
        ...set,
        // A new availability means a new price period, so the old start date is void.
        saleStartsAt: sql`case when ${games.availabilityId} is not distinct from excluded.availability_id then ${games.saleStartsAt} end`,
      },
    });
}

const toRows = (products: StoreProduct[], now: Date) =>
  products.map((p) => toGameRow(p, now)).filter((row): row is NewGame => row !== null);

/**
 * Reads the store sorted by discount until discounts run out.
 * (The API accepts an "on sale" filter but ignores it, so sorting is the reliable way.)
 */
export const syncDeals = () =>
  runJob("deals", async (progress) => {
    // Past the end date the price is back to normal, whatever the last scan said.
    await db
      .update(games)
      .set({ onSale: false, price: sql`${games.msrp}`, discountPct: 0, saleStartsAt: null, saleEndsAt: null })
      .where(and(eq(games.onSale, true), lt(games.saleEndsAt, new Date())));

    const now = new Date();
    const found = new Set<string>();
    let pagesWithoutDeals = 0;

    const handle = async (products: StoreProduct[]) => {
      const rows = toRows(products, now);
      const discounted = rows.filter((row) => row.onSale);
      if (discounted.length === 0) pagesWithoutDeals++;
      await saveGames(rows, false);
      for (const row of discounted) found.add(row.productId);
      progress.done = found.size;
    };

    const first = await fetchBrowsePage("DiscountPercentage desc", 0, 0);
    await handle(first.products);

    let skip = PAGE_SIZE;
    const worker = async () => {
      while (pagesWithoutDeals < 2 && skip < first.total) {
        const mine = skip;
        skip += PAGE_SIZE;
        const page = await fetchBrowsePage("DiscountPercentage desc", mine, first.total);
        await handle(page.products);
      }
    };
    await Promise.all(Array.from({ length: PARALLEL_PAGES }, worker));

    await rescore();
    progress.total = found.size;
    return found.size;
  });

/**
 * Reads every game in the store, most popular first. The API's total is higher than
 * the number of games because some are listed twice; reading the store in three
 * different sort orders yields the same set of ids.
 */
export const syncCatalog = () =>
  runJob("catalog", async (progress) => {
    const now = new Date();
    const first = await fetchBrowsePage("MostPopular desc", 0, 0);
    progress.total = first.total;

    const save = async (products: StoreProduct[], skip: number) => {
      const rank = new Map(products.map((p, index) => [p.productId, skip + index + 1]));
      const rows = toRows(products, now).map((row) => ({
        ...row,
        popularityRank: rank.get(row.productId),
      }));
      await saveGames(rows, true);
      progress.done += products.length;
    };
    await save(first.products, 0);

    const offsets: number[] = [];
    for (let skip = PAGE_SIZE; skip < first.total; skip += PAGE_SIZE) offsets.push(skip);

    let failures = 0;
    await mapLimit(offsets, PARALLEL_PAGES, async (skip) => {
      try {
        const page = await fetchBrowsePage("MostPopular desc", skip, first.total);
        await save(page.products, skip);
      } catch (error) {
        // A few lost pages are picked up next time; many mean the store is down.
        if (++failures > offsets.length * 0.03) throw error;
      }
    });

    await db.delete(games).where(lt(games.lastSeenAt, new Date(now.getTime() - 7 * DAY)));
    await rescore();
    const [{ found }] = await db
      .select({ found: count() })
      .from(games)
      .where(gte(games.lastSeenAt, now));
    return found;
  });

/** Looks up when each new discount actually started. */
export async function fillSaleStarts(productIds?: string[]) {
  const pending = await db
    .select({ productId: games.productId, availabilityId: games.availabilityId })
    .from(games)
    .where(
      and(
        productIds ? inArray(games.productId, productIds) : eq(games.onSale, true),
        sql`(${games.titleEn} is null or ${games.saleCheckedFor} is distinct from ${games.availabilityId})`,
      ),
    );

  const batches: (typeof pending)[] = [];
  for (let i = 0; i < pending.length; i += CATALOG_BATCH) {
    batches.push(pending.slice(i, i + CATALOG_BATCH));
  }

  await mapLimit(batches, 4, async (batch) => {
    const details = await fetchCatalogDetails(batch.map((row) => row.productId));
    const values = batch.map(({ productId, availabilityId }) => {
      const detail = details.get(productId);
      const start = availabilityId ? detail?.startsAt.get(availabilityId) : undefined;
      return sql`(${productId}::text, ${detail?.titleEn ?? null}::text, ${start?.toISOString() ?? null}::timestamptz, ${availabilityId}::text)`;
    });
    await db.execute(sql`
      update games set
        title_en = coalesce(v.title_en, games.title_en, games.title),
        sale_starts_at = case when games.on_sale then coalesce(v.starts, now()) end,
        sale_checked_for = v.availability_id
      from (values ${sql.join(values, sql`, `)}) as v(product_id, title_en, starts, availability_id)
      where games.product_id = v.product_id
    `);
  });
}

/** Recomputes ranking scores for the given games, or for everything on sale. */
export async function rescore(productIds?: string[]) {
  const rows = await db
    .select({
      productId: games.productId,
      xboxRating: games.xboxRating,
      xboxRatingCount: games.xboxRatingCount,
      popularityRank: games.popularityRank,
      price: games.price,
      msrp: games.msrp,
      discountPct: games.discountPct,
      onSale: games.onSale,
      saleEndsAt: games.saleEndsAt,
      releaseDate: games.releaseDate,
      research,
    })
    .from(games)
    .leftJoin(research, eq(research.productId, games.productId))
    .where(productIds ? inArray(games.productId, productIds) : eq(games.onSale, true));

  for (let i = 0; i < rows.length; i += 500) {
    const values = rows
      .slice(i, i + 500)
      .map((row) => sql`(${row.productId}::text, ${dealScore(row, row.research)}::real)`);
    await db.execute(sql`
      update games set deal_score = v.score
      from (values ${sql.join(values, sql`, `)}) as v(product_id, score)
      where games.product_id = v.product_id
    `);
  }
}
