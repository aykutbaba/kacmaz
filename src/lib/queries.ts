import { and, asc, count, desc, eq, gt, gte, isNotNull, isNull, lt, ne, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { games, mentions, research, syncState, type SyncJob, type SyncStateRow } from "@/db/schema";
import { PAGE_LENGTH, type BrowseFilters, type Sort } from "./browse-options";
import { fold } from "./titles";

const activeSale = () =>
  and(eq(games.onSale, true), or(isNull(games.saleEndsAt), gt(games.saleEndsAt, new Date())));

const onConsole = sql`${games.platforms} && array['XboxSeriesX', 'XboxOne']::text[]`;

const cardColumns = {
  productId: games.productId,
  title: games.title,
  boxArt: games.boxArt,
  poster: games.poster,
  price: games.price,
  msrp: games.msrp,
  discountPct: games.discountPct,
  onSale: games.onSale,
  saleEndsAt: games.saleEndsAt,
  releaseDate: games.releaseDate,
  passes: games.passes,
  xboxRating: games.xboxRating,
  xboxRatingCount: games.xboxRatingCount,
  popularityRank: games.popularityRank,
  dealScore: games.dealScore,
};

export type GameCard = Awaited<ReturnType<typeof browseGames>>["items"][number];
export type RankedDeal = Awaited<ReturnType<typeof getTopDeals>>[number];

/** Best discounted console games, one entry per game even if several editions are on sale. */
export async function getTopDeals(limit: number) {
  const best = db
    .selectDistinctOn([games.baseKey], { id: games.productId })
    .from(games)
    .where(and(activeSale(), onConsole))
    .orderBy(games.baseKey, sql`${games.dealScore} desc nulls last`, asc(games.price))
    .as("best");
  return db
    .select({ ...cardColumns, research })
    .from(best)
    .innerJoin(games, eq(games.productId, best.id))
    .leftJoin(research, eq(research.productId, games.productId))
    .orderBy(sql`${games.dealScore} desc nulls last`)
    .limit(limit);
}

export async function getStoreCounts() {
  const [row] = await db
    .select({
      total: count(),
      onSale: sql<number>`count(*) filter (where ${activeSale()})`.mapWith(Number),
    })
    .from(games);
  return row;
}

/** Everything the "Alınır mı?" view needs for one game. */
export async function getGameReport(productId: string) {
  const [row] = await db
    .select({ game: games, research })
    .from(games)
    .leftJoin(research, eq(research.productId, games.productId))
    .where(eq(games.productId, productId));
  if (!row) return null;

  const windowStart = row.research?.windowStart ?? new Date();
  const [since, earlier, editions] = await Promise.all([
    db
      .select()
      .from(mentions)
      .where(and(eq(mentions.productId, productId), gte(mentions.postedAt, windowStart)))
      .orderBy(desc(mentions.postedAt))
      .limit(200),
    db
      .select()
      .from(mentions)
      .where(and(eq(mentions.productId, productId), lt(mentions.postedAt, windowStart)))
      .orderBy(desc(mentions.postedAt))
      .limit(10),
    db
      .select(cardColumns)
      .from(games)
      .where(
        and(
          eq(games.baseKey, row.game.baseKey),
          ne(games.productId, productId),
          isNotNull(games.price),
          gt(games.price, 0),
        ),
      )
      .orderBy(asc(games.price))
      .limit(5),
  ]);
  return { ...row, since, earlier, editions };
}

export type GameReport = NonNullable<Awaited<ReturnType<typeof getGameReport>>>;

const searchTokens = (query: string) =>
  fold(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 8);

const matchesAll = (tokens: string[]): SQL[] =>
  tokens.map((token) => sql`${games.searchText} like ${`%${token}%`}`);

export async function suggestGames(query: string) {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return [];
  return db
    .select({
      productId: games.productId,
      title: games.title,
      boxArt: games.boxArt,
      price: games.price,
      discountPct: games.discountPct,
    })
    .from(games)
    .where(and(...matchesAll(tokens)))
    .orderBy(
      sql`${games.searchText} like ${`${tokens.join(" ")}%`} desc`,
      sql`${games.popularityRank} asc nulls last`,
    )
    .limit(8);
}

const orderBy = (sort: Sort): SQL[] => ({
  firsat: [
    sql`case when ${activeSale()} then ${games.dealScore} end desc nulls last`,
    sql`${games.popularityRank} asc nulls last`,
  ],
  populer: [sql`${games.popularityRank} asc nulls last`],
  indirim: [desc(games.discountPct), sql`${games.popularityRank} asc nulls last`],
  ucuz: [sql`${games.price} asc nulls last`, sql`${games.popularityRank} asc nulls last`],
  yeni: [sql`case when ${games.releaseDate} <= now() then ${games.releaseDate} end desc nulls last`],
  // Few votes say little, so weigh the average by how many people voted.
  puan: [
    sql`(coalesce(${games.xboxRating}, 0) * ${games.xboxRatingCount} + 3.7 * 25) / (${games.xboxRatingCount} + 25) desc`,
  ],
})[sort];

export async function browseGames(filters: BrowseFilters) {
  const conditions = [
    ...matchesAll(searchTokens(filters.query)),
    filters.genre ? sql`${filters.genre} = any(${games.genres})` : undefined,
    filters.platform ? sql`${filters.platform} = any(${games.platforms})` : undefined,
    filters.saleOnly ? activeSale() : undefined,
    // Free and unlisted games would fill the whole "cheapest" view.
    filters.sort === "ucuz" ? gt(games.price, 0) : undefined,
  ];
  const where = and(...conditions);
  const [[{ total }], items] = await Promise.all([
    db.select({ total: count() }).from(games).where(where),
    db
      .select(cardColumns)
      .from(games)
      .where(where)
      .orderBy(...orderBy(filters.sort), asc(games.productId))
      .limit(PAGE_LENGTH)
      .offset((filters.page - 1) * PAGE_LENGTH),
  ]);
  return { total, items };
}

export async function getGenres(): Promise<string[]> {
  const result = await db.execute<{ genre: string }>(sql`
    select genre from ${games}, unnest(${games.genres}) as genre
    group by genre having count(*) >= 20 order by count(*) desc
  `);
  return result.rows.map((row) => row.genre);
}

export type StoreStatus = {
  state: "first-run" | "scanning" | "ok" | "error";
  updatedAt: string | null;
  found: number;
  /** Games with outside opinions so far; rises quickly right after the first scan. */
  researched: number;
};

/** State of the price scan, as shown in the header. */
export async function getStoreStatus(): Promise<StoreStatus> {
  const [rows, researched] = await Promise.all([
    db.select().from(syncState),
    db.$count(research),
  ]);
  const byJob = new Map<SyncJob, SyncStateRow>(rows.map((row) => [row.job, row]));
  const deals = byJob.get("deals");
  const updatedAt = deals?.succeededAt?.toISOString() ?? null;
  if (!updatedAt) {
    return {
      state: deals?.status === "error" ? "error" : "first-run",
      updatedAt,
      found: deals?.done ?? 0,
      researched,
    };
  }
  const state = deals?.status === "running" ? "scanning" : deals?.status === "error" ? "error" : "ok";
  return { state, updatedAt, found: deals?.itemCount ?? 0, researched };
}
