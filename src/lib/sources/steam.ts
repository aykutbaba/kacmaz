import type { DailyVotes, NewMention } from "@/db/schema";
import { requestJson } from "../http";
import { baseTitle, detectLanguage, matchStrength, normalizeTitle } from "../titles";

const STORE = "https://store.steampowered.com";
const DAY = 86_400;

type SearchResponse = { items?: { type: string; id: number; name: string }[] };
type SteamReview = {
  recommendationid: string;
  author: { steamid: string; personaname?: string; playtime_at_review?: number };
  language: string;
  review: string;
  timestamp_created: number;
  voted_up: boolean;
  votes_up: number;
};
type ReviewsResponse = {
  query_summary?: { total_positive?: number; total_reviews?: number };
  reviews?: SteamReview[];
};
type HistogramResponse = {
  results?: {
    recent?: { date: number; recommendations_up: number; recommendations_down: number }[];
  };
};

export type SteamFindings = {
  appId: number;
  name: string;
  positive: number;
  total: number;
  sincePositive: number;
  sinceTotal: number;
  daily: DailyVotes[];
  mentions: Omit<NewMention, "productId">[];
};

export async function findSteamApp(
  title: string,
): Promise<{ appId: number; name: string } | null> {
  const terms = [...new Set([baseTitle(title), normalizeTitle(title)])];
  let edition: { appId: number; name: string } | null = null;

  for (const term of terms) {
    const query = new URLSearchParams({ term, l: "english", cc: "US" });
    const { items = [] } = await requestJson<SearchResponse>(
      `${STORE}/api/storesearch/?${query}`,
    );
    for (const item of items) {
      if (item.type !== "app") continue;
      const strength = matchStrength(title, item.name);
      if (strength === 3) return { appId: item.id, name: item.name };
      if (strength === 2) edition ??= { appId: item.id, name: item.name };
    }
  }
  return edition;
}

function reviews(appId: number, params: Record<string, string | number>) {
  const query = new URLSearchParams({ json: "1", purchase_type: "all" });
  for (const [key, value] of Object.entries(params)) query.set(key, String(value));
  return requestJson<ReviewsResponse>(`${STORE}/ajaxappreviews/${appId}?${query}`);
}

function toMention(appId: number, review: SteamReview): Omit<NewMention, "productId"> | null {
  const body = review.review
    .replace(/\r/g, "")
    .replace(/\[\/?[a-z0-9*]+(?:=[^\]]*)?\]/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const letters = body.match(/\p{L}/gu)?.length ?? 0;
  // Skip one-word jokes and ASCII art; they still count in the totals.
  if (letters < 15 || letters / body.length < 0.55) return null;

  const claimed =
    review.language === "turkish" ? "tr" : review.language === "english" ? "en" : "other";
  const hours = Math.round((review.author.playtime_at_review ?? 0) / 60);
  return {
    id: `steam:${review.recommendationid}`,
    source: "steam",
    author: review.author.personaname || "Steam oyuncusu",
    body: body.slice(0, 1600),
    // Some people write in English while their Steam is set to Turkish.
    lang: claimed === "tr" && detectLanguage(body) === "en" ? "en" : claimed,
    rating: review.voted_up ? "up" : "down",
    ratingLabel: review.voted_up ? "Tavsiye ediyor" : "Tavsiye etmiyor",
    detail: hours >= 1 ? `${hours.toLocaleString("tr-TR")} saat oynamış` : null,
    // Steam reports absurd values when a review was down-voted into the negatives.
    likes: review.votes_up < 1_000_000 ? review.votes_up : 0,
    url: `https://steamcommunity.com/profiles/${review.author.steamid}/recommended/${appId}/`,
    postedAt: new Date(review.timestamp_created * 1000),
  };
}

export async function fetchSteam(
  app: { appId: number; name: string },
  windowStart: Date,
): Promise<SteamFindings> {
  const start = Math.floor(windowStart.getTime() / 1000);
  const end = Math.floor(Date.now() / 1000) + DAY;
  const since = { date_range_type: "include", start_date: start, end_date: end };

  const [overall, sinceAll, turkish, turkishTop, englishTop, histogram] = await Promise.all([
    reviews(app.appId, { filter: "recent", language: "all", num_per_page: 1 }),
    reviews(app.appId, { filter: "recent", language: "all", num_per_page: 1, ...since }),
    reviews(app.appId, { filter: "recent", language: "turkish", num_per_page: 80, ...since }),
    reviews(app.appId, { filter: "all", language: "turkish", num_per_page: 20, ...since }),
    reviews(app.appId, { filter: "all", language: "english", num_per_page: 40, ...since }),
    requestJson<HistogramResponse>(
      `${STORE}/appreviewhistogram/${app.appId}?l=english&review_score_preference=0`,
    ).catch((): HistogramResponse => ({})),
  ]);

  let collected = [turkish, turkishTop, englishTop].flatMap((r) => r.reviews ?? []);
  if (collected.length < 8) {
    // Little-known game: keep a few older reviews so the page is not empty.
    const older = await reviews(app.appId, { filter: "recent", language: "all", num_per_page: 20 });
    collected = collected.concat(older.reviews ?? []);
  }

  const unique = new Map<string, Omit<NewMention, "productId">>();
  for (const review of collected) {
    const mention = toMention(app.appId, review);
    if (mention) unique.set(mention.id, mention);
  }

  return {
    ...app,
    positive: overall.query_summary?.total_positive ?? 0,
    total: overall.query_summary?.total_reviews ?? 0,
    sincePositive: sinceAll.query_summary?.total_positive ?? 0,
    sinceTotal: sinceAll.query_summary?.total_reviews ?? 0,
    daily: (histogram.results?.recent ?? []).map((d) => ({
      day: new Date(d.date * 1000).toISOString().slice(0, 10),
      up: d.recommendations_up,
      down: d.recommendations_down,
    })),
    mentions: [...unique.values()],
  };
}
