import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

const at = (name: string) => timestamp(name, { withTimezone: true });

/** Every game listed in the Xbox Türkiye store. */
export const games = pgTable(
  "games",
  {
    productId: text("product_id").primaryKey(),
    title: text("title").notNull(),
    /** English title, used to find the same game on other sites. */
    titleEn: text("title_en"),
    /** Title without edition/platform words, so editions of one game group together. */
    baseKey: text("base_key").notNull(),
    /** Accent-free lowercase text used by search. */
    searchText: text("search_text").notNull(),
    developer: text("developer"),
    publisher: text("publisher"),
    shortDescription: text("short_description"),
    description: text("description"),
    poster: text("poster"),
    boxArt: text("box_art"),
    heroArt: text("hero_art"),
    genres: text("genres").array().notNull().default([]),
    platforms: text("platforms").array().notNull().default([]),
    passes: text("passes").array().notNull().default([]),
    ageRating: text("age_rating"),
    releaseDate: at("release_date"),
    xboxRating: real("xbox_rating"),
    xboxRatingCount: integer("xbox_rating_count").notNull().default(0),
    popularityRank: integer("popularity_rank"),
    /** Null when the store lists the game but does not sell it on its own. */
    price: doublePrecision("price"),
    msrp: doublePrecision("msrp"),
    discountPct: real("discount_pct").notNull().default(0),
    currency: text("currency"),
    availabilityId: text("availability_id"),
    onSale: boolean("on_sale").notNull().default(false),
    saleStartsAt: at("sale_starts_at"),
    saleEndsAt: at("sale_ends_at"),
    /** Availability whose start date has already been looked up. */
    saleCheckedFor: text("sale_checked_for"),
    dealScore: real("deal_score"),
    firstSeenAt: at("first_seen_at").notNull().defaultNow(),
    lastSeenAt: at("last_seen_at").notNull().defaultNow(),
  },
  (t) => [
    index("games_deal_idx").on(t.onSale, t.dealScore),
    index("games_base_key_idx").on(t.baseKey),
    index("games_popularity_idx").on(t.popularityRank),
  ],
);

export type DailyVotes = { day: string; up: number; down: number };
export type SourceName = "steam" | "metacritic" | "bluesky";
export type SourceStatus = "ok" | "none" | "error";

/** What other sites say about a game. One row per researched game. */
export const research = pgTable("research", {
  productId: text("product_id")
    .primaryKey()
    .references(() => games.productId, { onDelete: "cascade" }),
  /** Comments are counted from here: sale start, or 30 days back if not on sale. */
  windowStart: at("window_start").notNull(),
  steamAppId: integer("steam_app_id"),
  steamName: text("steam_name"),
  steamPositive: integer("steam_positive"),
  steamTotal: integer("steam_total"),
  steamSincePositive: integer("steam_since_positive"),
  steamSinceTotal: integer("steam_since_total"),
  steamDaily: jsonb("steam_daily").$type<DailyVotes[]>(),
  metacriticSlug: text("metacritic_slug"),
  metascore: integer("metascore"),
  metascoreCount: integer("metascore_count"),
  userScore: real("user_score"),
  userScoreCount: integer("user_score_count"),
  sources: jsonb("sources").$type<Record<SourceName, SourceStatus>>().notNull(),
  researchedAt: at("researched_at").notNull(),
});

/** Individual comments people wrote on other sites. */
export const mentions = pgTable(
  "mentions",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => games.productId, { onDelete: "cascade" }),
    source: text("source").$type<SourceName>().notNull(),
    author: text("author").notNull(),
    body: text("body").notNull(),
    lang: text("lang").$type<"tr" | "en" | "other">().notNull(),
    /** Only set when the author explicitly rated the game. */
    rating: text("rating").$type<"up" | "mixed" | "down">(),
    ratingLabel: text("rating_label"),
    detail: text("detail"),
    likes: integer("likes").notNull().default(0),
    url: text("url").notNull(),
    postedAt: at("posted_at").notNull(),
  },
  (t) => [index("mentions_product_posted_idx").on(t.productId, t.postedAt)],
);

export type SyncJob = "deals" | "catalog";

/** Progress and last result of the background store scans. */
export const syncState = pgTable("sync_state", {
  job: text("job").$type<SyncJob>().primaryKey(),
  status: text("status").$type<"running" | "ok" | "error">().notNull(),
  startedAt: at("started_at").notNull(),
  heartbeatAt: at("heartbeat_at").notNull(),
  /** Last time this job completed successfully. */
  succeededAt: at("succeeded_at"),
  done: integer("done").notNull().default(0),
  total: integer("total").notNull().default(0),
  itemCount: integer("item_count").notNull().default(0),
  error: text("error"),
});

export type Game = typeof games.$inferSelect;
export type NewGame = typeof games.$inferInsert;
export type Research = typeof research.$inferSelect;
export type Mention = typeof mentions.$inferSelect;
export type NewMention = typeof mentions.$inferInsert;
export type SyncStateRow = typeof syncState.$inferSelect;
