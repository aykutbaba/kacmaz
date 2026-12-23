import type { NewMention } from "@/db/schema";
import { HttpError, requestJson } from "../http";
import { baseTitle, detectLanguage, matchStrength, normalizeTitle } from "../titles";

const API = "https://backend.metacritic.com";
/** Xbox first: when a review exists on several platforms, the console version matters most. */
const PLATFORMS = ["xbox-series-x", "xbox-one", "pc", "playstation-5"];
const PLATFORM_NAMES: Record<string, string> = {
  "xbox-series-x": "Xbox Series X",
  "xbox-one": "Xbox One",
  pc: "PC",
  "playstation-5": "PS5",
};

type ScoreSummary = { score?: number | null; reviewCount?: number | null };
type SearchResponse = {
  data?: {
    items?: {
      title: string;
      slug: string;
      premiereYear?: number | null;
      criticScoreSummary?: ScoreSummary;
    }[];
  };
};
type ProductResponse = {
  data?: { item?: { criticScoreSummary?: ScoreSummary; platforms?: { slug: string }[] } };
};
type StatsResponse = { data?: { item?: ScoreSummary } };
type ReviewsResponse = {
  data?: {
    items?: { id: string; quote?: string; score?: number; date: string; author?: string }[];
  };
};

export type MetacriticFindings = {
  slug: string;
  metascore: number | null;
  metascoreCount: number;
  userScore: number | null;
  userScoreCount: number;
  mentions: Omit<NewMention, "productId">[];
  /** A review page was too slow to load, so some comments are missing. */
  incomplete: boolean;
};

export async function findMetacriticSlug(
  title: string,
  releaseYear: number | null,
): Promise<string | null> {
  const terms = [...new Set([normalizeTitle(title), baseTitle(title)])];
  let best: { slug: string; rank: number } | null = null;

  for (const term of terms) {
    const { data } = await requestJson<SearchResponse>(
      `${API}/finder/metacritic/search/${encodeURIComponent(term)}/web?offset=0&limit=10&mcoTypeId=13`,
    );
    for (const item of data?.items ?? []) {
      const strength = matchStrength(title, item.title);
      if (!strength) continue;
      // Remakes share a name with the original; the closer release year wins.
      const yearGap =
        releaseYear && item.premiereYear ? Math.abs(releaseYear - item.premiereYear) : 5;
      // "Gears 5 GOTY Edition" exists there without a score; plain "Gears 5" is the useful page.
      const scored = item.criticScoreSummary?.score ? 150 : 0;
      const rank = strength * 100 + scored - Math.min(yearGap, 50);
      if (!best || rank > best.rank) best = { slug: item.slug, rank };
    }
    if (best && best.rank > 400) break;
  }
  return best?.slug ?? null;
}

const ignoreMissing = (error: unknown) => {
  if (error instanceof HttpError && error.status === 404) return {};
  throw error;
};

export async function fetchMetacritic(slug: string): Promise<MetacriticFindings> {
  const [product, users] = await Promise.all([
    requestJson<ProductResponse>(`${API}/games/metacritic/${slug}/web`),
    requestJson<StatsResponse>(
      `${API}/reviews/metacritic/user/games/${slug}/stats/web`,
    ).catch(ignoreMissing) as Promise<StatsResponse>,
  ]);

  const item = product.data?.item;
  const available = new Set((item?.platforms ?? []).map((p) => p.slug));
  const platforms = PLATFORMS.filter((p) => available.has(p));

  let incomplete = false;
  const perPlatform = await Promise.all(
    platforms.map(async (platform) => {
      const response = (await requestJson<ReviewsResponse>(
        `${API}/reviews/metacritic/user/games/${slug}/platform/${platform}/web?offset=0&limit=40&sort=date`,
        // Rarely visited pages can take 10+ seconds there; the verdict should not wait for that.
        { timeoutMs: 3_500, retries: 1 },
      ).catch((error: unknown) => {
        if (!(error instanceof HttpError && error.status === 404)) incomplete = true;
        return {};
      })) as ReviewsResponse;
      return (response.data?.items ?? []).flatMap((review) => {
        const body = review.quote?.trim() ?? "";
        const score = review.score ?? 0;
        if (body.length < 25) return [];
        return [
          {
            id: `metacritic:${review.id}`,
            source: "metacritic" as const,
            author: review.author || "Metacritic üyesi",
            body: body.slice(0, 1600),
            lang: detectLanguage(body),
            rating: score >= 7 ? ("up" as const) : score >= 5 ? ("mixed" as const) : ("down" as const),
            ratingLabel: `${score}/10`,
            detail: PLATFORM_NAMES[platform],
            likes: 0,
            url: `https://www.metacritic.com/game/${slug}/user-reviews/?platform=${platform}`,
            // Metacritic only publishes the day, so pin it to noon UTC.
            postedAt: new Date(`${review.date}T12:00:00Z`),
          },
        ];
      });
    }),
  );

  return {
    slug,
    metascore: item?.criticScoreSummary?.score || null,
    metascoreCount: item?.criticScoreSummary?.reviewCount ?? 0,
    userScore: users.data?.item?.score || null,
    userScoreCount: users.data?.item?.reviewCount ?? 0,
    mentions: perPlatform.flat(),
    incomplete,
  };
}
