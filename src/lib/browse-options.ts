export const SORTS = {
  populer: "En popüler",
  firsat: "En iyi fırsat",
  indirim: "En yüksek indirim",
  ucuz: "En ucuz",
  yeni: "En yeni",
  puan: "Xbox puanı",
} as const;
export type Sort = keyof typeof SORTS;

export type BrowseFilters = {
  query: string;
  genre: string;
  platform: string;
  saleOnly: boolean;
  sort: Sort;
  page: number;
};

export const PAGE_LENGTH = 48;

type RawParams = Record<string, string | string[] | undefined>;

export function parseFilters(params: RawParams): BrowseFilters {
  const read = (key: string) => {
    const value = params[key];
    return (typeof value === "string" ? value : "").slice(0, 80);
  };
  const sort = read("sirala");
  return {
    query: read("ara"),
    genre: read("tur"),
    platform: read("platform"),
    saleOnly: read("indirim") === "1",
    sort: sort in SORTS ? (sort as Sort) : "populer",
    page: Math.min(2000, Math.max(1, Math.floor(Number(read("sayfa"))) || 1)),
  };
}

export function browseHref(filters: BrowseFilters, page: number): string {
  const params = new URLSearchParams();
  if (filters.query) params.set("ara", filters.query);
  if (filters.genre) params.set("tur", filters.genre);
  if (filters.platform) params.set("platform", filters.platform);
  if (filters.saleOnly) params.set("indirim", "1");
  if (filters.sort !== "populer") params.set("sirala", filters.sort);
  if (page > 1) params.set("sayfa", String(page));
  const query = params.toString();
  return query ? `/magaza?${query}` : "/magaza";
}
