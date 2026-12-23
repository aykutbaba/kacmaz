CREATE TABLE IF NOT EXISTS "games" (
	"product_id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"title_en" text,
	"base_key" text NOT NULL,
	"search_text" text NOT NULL,
	"developer" text,
	"publisher" text,
	"short_description" text,
	"description" text,
	"poster" text,
	"box_art" text,
	"hero_art" text,
	"genres" text[] DEFAULT '{}' NOT NULL,
	"platforms" text[] DEFAULT '{}' NOT NULL,
	"passes" text[] DEFAULT '{}' NOT NULL,
	"age_rating" text,
	"release_date" timestamp with time zone,
	"xbox_rating" real,
	"xbox_rating_count" integer DEFAULT 0 NOT NULL,
	"popularity_rank" integer,
	"price" double precision,
	"msrp" double precision,
	"discount_pct" real DEFAULT 0 NOT NULL,
	"currency" text,
	"availability_id" text,
	"on_sale" boolean DEFAULT false NOT NULL,
	"sale_starts_at" timestamp with time zone,
	"sale_ends_at" timestamp with time zone,
	"sale_checked_for" text,
	"deal_score" real,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mentions" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"source" text NOT NULL,
	"author" text NOT NULL,
	"body" text NOT NULL,
	"lang" text NOT NULL,
	"rating" text,
	"rating_label" text,
	"detail" text,
	"likes" integer DEFAULT 0 NOT NULL,
	"url" text NOT NULL,
	"posted_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "research" (
	"product_id" text PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"steam_app_id" integer,
	"steam_name" text,
	"steam_positive" integer,
	"steam_total" integer,
	"steam_since_positive" integer,
	"steam_since_total" integer,
	"steam_daily" jsonb,
	"metacritic_slug" text,
	"metascore" integer,
	"metascore_count" integer,
	"user_score" real,
	"user_score_count" integer,
	"sources" jsonb NOT NULL,
	"researched_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sync_state" (
	"job" text PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"heartbeat_at" timestamp with time zone NOT NULL,
	"succeeded_at" timestamp with time zone,
	"done" integer DEFAULT 0 NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"item_count" integer DEFAULT 0 NOT NULL,
	"error" text
);
--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "mentions" ADD CONSTRAINT "mentions_product_id_games_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."games"("product_id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "research" ADD CONSTRAINT "research_product_id_games_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."games"("product_id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "games_deal_idx" ON "games" USING btree ("on_sale","deal_score");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "games_base_key_idx" ON "games" USING btree ("base_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "games_popularity_idx" ON "games" USING btree ("popularity_rank");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mentions_product_posted_idx" ON "mentions" USING btree ("product_id","posted_at");