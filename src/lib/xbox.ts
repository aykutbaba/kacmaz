import type { NewGame } from "@/db/schema";
import { requestJson } from "./http";
import { baseTitle, fold } from "./titles";

/**
 * Client for the two public endpoints xbox.com itself uses:
 *  - emerald "browse": the full store listing with prices, 25 games per page
 *  - display catalog: product details, including when a discount started
 */

const LOCALE = "tr-TR";
const MARKET = "TR";
const BROWSE_URL = `https://emerald.xboxservices.com/xboxcomfd/browse?locale=${LOCALE}`;
const CATALOG_URL = "https://displaycatalog.mp.microsoft.com/v7.0/products";

export const PAGE_SIZE = 25;
export const CATALOG_BATCH = 20;

export type BrowseOrder = "DiscountPercentage desc" | "MostPopular desc";

type StoreImage = { url?: string };
type StorePrice = {
  availabilityId: string;
  discountPercentage?: number;
  listPrice?: number;
  msrp?: number;
  currency?: string;
  endDateUtc?: string;
};
export type StoreProduct = {
  productId: string;
  title?: string;
  developerName?: string;
  publisherName?: string;
  shortDescription?: string;
  description?: string;
  images?: { boxArt?: StoreImage; poster?: StoreImage; superHeroArt?: StoreImage };
  categories?: string[];
  availableOn?: string[];
  includedWithPassesProductIds?: string[];
  contentRating?: { rating?: string };
  releaseDate?: string;
  averageRating?: number;
  ratingCount?: number;
  specificPrices?: { purchaseable?: StorePrice[] };
};

type BrowseResponse = {
  channels: Record<string, { products?: { productId: string }[]; totalItems?: number }>;
  productSummaries?: StoreProduct[];
};

const base64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64");

/** One page of the store. `total` comes from the first page and is needed to jump ahead. */
export async function fetchBrowsePage(
  order: BrowseOrder,
  skip: number,
  total: number,
): Promise<{ products: StoreProduct[]; total: number }> {
  const filters = base64({ orderby: { id: "orderby", choices: [{ id: order }] } });
  const response = await requestJson<BrowseResponse>(BROWSE_URL, {
    method: "POST",
    timeoutMs: 20_000,
    retries: 3,
    headers: {
      "Content-Type": "application/json",
      "x-ms-api-version": "1.1",
      "ms-cv": "kacmaz.1",
      Origin: "https://www.xbox.com",
      Referer: "https://www.xbox.com/",
    },
    body: JSON.stringify({
      Filters: filters,
      ReturnFilters: false,
      ChannelKeyToBeUsedInResponse: "BROWSE",
      ...(skip > 0 && {
        EncodedCT: base64({
          HasMore: true,
          SkipCount: skip,
          TotalCount: total,
          PreviousPageProductIds: [],
        }),
      }),
    }),
  });

  const channel = Object.values(response.channels)[0];
  const byId = new Map((response.productSummaries ?? []).map((p) => [p.productId, p]));
  // The channel list carries the real order; summaries come back unordered.
  const products = (channel?.products ?? [])
    .map(({ productId }) => byId.get(productId))
    .filter((p): p is StoreProduct => Boolean(p));
  return { products, total: channel?.totalItems ?? total };
}

const https = (url: string | undefined) =>
  url ? url.replace(/^(?:https?:)?\/\//, "https://") : null;

/** "01/07/2027 09:59:59" (UTC). Dates in the year 9998 mean "no end". */
function parseStoreEnd(value: string | undefined): Date | null {
  const match = value?.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})/);
  if (!match || Number(match[3]) > 2100) return null;
  const [, month, day, year, h, m, s] = match;
  return new Date(`${year}-${month}-${day}T${h}:${m}:${s}Z`);
}

function parseRelease(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  const year = date.getUTCFullYear();
  return Number.isNaN(date.getTime()) || year < 1980 || year > 2100 ? null : date;
}

export function toGameRow(product: StoreProduct, now: Date): NewGame | null {
  const title = product.title?.trim();
  if (!title) return null;

  const prices = (product.specificPrices?.purchaseable ?? []).filter(
    (p) => typeof p.listPrice === "number",
  );
  const best = prices.sort((a, b) => a.listPrice! - b.listPrice!)[0];
  const price = best?.listPrice ?? null;
  const msrp = best?.msrp ?? price;
  const discounted = price !== null && msrp !== null && msrp > price;

  return {
    productId: product.productId,
    title,
    baseKey: baseTitle(title),
    searchText: fold(`${title} ${product.developerName ?? ""} ${product.publisherName ?? ""}`),
    developer: product.developerName || null,
    publisher: product.publisherName || null,
    shortDescription: product.shortDescription?.trim() || null,
    description: product.description?.trim() || null,
    poster: https(product.images?.poster?.url),
    boxArt: https(product.images?.boxArt?.url),
    heroArt: https(product.images?.superHeroArt?.url),
    genres: product.categories ?? [],
    platforms: product.availableOn ?? [],
    passes: product.includedWithPassesProductIds ?? [],
    ageRating: product.contentRating?.rating ?? null,
    releaseDate: parseRelease(product.releaseDate),
    xboxRating: product.ratingCount ? (product.averageRating ?? null) : null,
    xboxRatingCount: product.ratingCount ?? 0,
    price,
    msrp,
    discountPct: discounted ? Math.round((1 - price / msrp) * 1000) / 10 : 0,
    currency: best?.currency ?? null,
    availabilityId: best?.availabilityId ?? null,
    onSale: discounted,
    saleEndsAt: discounted ? parseStoreEnd(best.endDateUtc) : null,
    lastSeenAt: now,
  };
}

type CatalogResponse = {
  Products?: {
    ProductId: string;
    LocalizedProperties?: { ProductTitle?: string }[];
    DisplaySkuAvailabilities?: {
      Availabilities?: { AvailabilityId: string; Conditions?: { StartDate?: string } }[];
    }[];
  }[];
};

export type CatalogDetails = {
  titleEn: string | null;
  /** Availability id → when that price became active. */
  startsAt: Map<string, Date>;
};

/** English title and price start dates for up to 20 products. */
export async function fetchCatalogDetails(
  productIds: string[],
): Promise<Map<string, CatalogDetails>> {
  const query = new URLSearchParams({
    bigIds: productIds.join(","),
    market: MARKET,
    languages: "en-us",
    "MS-CV": "kacmaz.1",
  });
  const response = await requestJson<CatalogResponse>(`${CATALOG_URL}?${query}`, {
    timeoutMs: 30_000,
  });

  const result = new Map<string, CatalogDetails>();
  for (const product of response.Products ?? []) {
    const startsAt = new Map<string, Date>();
    for (const sku of product.DisplaySkuAvailabilities ?? []) {
      for (const availability of sku.Availabilities ?? []) {
        const start = new Date(availability.Conditions?.StartDate ?? "");
        // The catalog uses the year 1753 for "always available".
        if (!Number.isNaN(start.getTime()) && start.getUTCFullYear() > 2000) {
          startsAt.set(availability.AvailabilityId, start);
        }
      }
    }
    result.set(product.ProductId, {
      titleEn: product.LocalizedProperties?.[0]?.ProductTitle?.trim() || null,
      startsAt,
    });
  }
  return result;
}

export const storeUrl = (productId: string) =>
  `https://www.xbox.com/${LOCALE}/games/store/oyun/${productId}`;
