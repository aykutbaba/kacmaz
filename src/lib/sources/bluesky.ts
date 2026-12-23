import type { NewMention } from "@/db/schema";
import { requestJson } from "../http";
import { baseTitle, detectLanguage, fold } from "../titles";

const SEARCH = "https://api.bsky.app/xrpc/app.bsky.feed.searchPosts";

type Post = {
  uri: string;
  author: { handle: string; displayName?: string };
  record: { text?: string; createdAt?: string };
  embed?: { $type?: string };
  likeCount?: number;
  labels?: { val: string }[];
};

/** Shop links, coupon bots and news feeds drown out real opinions, so they are dropped. */
const ADVERT =
  /(?:R\$|[$£€]\s?\d|\d\s?(?:TL|₺|€)|#ad\b|cupom|coupon|promo|giveaway|çekiliş|affiliate|amzn|https?:\/\/|\bwww\.|% ?off|\bdeals?\b|\bsale\b|indirim(?:de|ler)|out now|now live|streaming|twitch|live now)/i;
const FEED_ACCOUNT = /(?:bot|deals?|news|haber|sale|store|shop|promo|offers|tips|radar|xbox)/i;
/** The post has to be about playing or judging the game, not just mention its name. */
const PLAYER_TALK =
  /(?<!\p{L})(?:play(?:ed|ing|s|through)?|replay(?:ed|ing)?|game(?:s|play)?|finish(?:ed|ing)?|beat|bought|worth|recommend|masterpiece|boring|fun|overrated|underrated|graphics|combat|co-?op|boss|hours|story|soundtrack|oyun\p{L}*|oyna\p{L}*|bitir\p{L}*|aldım|sıkıcı|efsane|berbat|tavsiye|hikaye\p{L}*)(?!\p{L})/iu;

/**
 * "It takes two to tango" is not about It Takes Two. Names without a digit must
 * be written like a title, i.e. with most words capitalised.
 */
function namesTheGame(body: string, name: string): boolean {
  const match = body.match(new RegExp(name.split(" ").join("[^\\p{L}\\p{N}]+"), "iu"));
  if (!match) return false;
  if (/\d/.test(name)) return true;
  const words = match[0].split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return words.filter((w) => /^\p{Lu}/u.test(w)).length / words.length >= 0.6;
}

export async function fetchBluesky(
  title: string,
  windowStart: Date,
): Promise<Omit<NewMention, "productId">[]> {
  const name = baseTitle(title);
  // One-word names ("inside", "stray") are everyday words; add context.
  const query = name.includes(" ") ? `"${name}"` : `"${name}" xbox`;

  const search = (lang: "tr" | "en", sort: "latest" | "top") =>
    requestJson<{ posts?: Post[] }>(
      `${SEARCH}?${new URLSearchParams({
        q: query,
        lang,
        sort,
        limit: "40",
        since: windowStart.toISOString(),
      })}`,
    );

  const [turkish, english] = await Promise.all([search("tr", "latest"), search("en", "top")]);

  const seenText = new Set<string>();
  return [...(turkish.posts ?? []), ...(english.posts ?? [])].flatMap((post) => {
    const body = post.record.text?.trim() ?? "";
    const postedAt = new Date(post.record.createdAt ?? "");
    const words = body.split(/\s+/).length;
    const hashtags = body.match(/#\S+/g)?.length ?? 0;
    const lang = detectLanguage(body);
    const key = fold(body).slice(0, 80);

    if (
      words < 8 ||
      hashtags > 2 ||
      lang === "other" ||
      Number.isNaN(postedAt.getTime()) ||
      postedAt < windowStart ||
      ADVERT.test(body) ||
      FEED_ACCOUNT.test(post.author.handle) ||
      post.embed?.$type?.includes("external") ||
      post.labels?.length ||
      !PLAYER_TALK.test(body) ||
      !namesTheGame(body, name) ||
      seenText.has(key)
    ) {
      return [];
    }
    seenText.add(key);

    return [
      {
        id: `bluesky:${post.uri}`,
        source: "bluesky" as const,
        author: post.author.displayName || post.author.handle,
        body: body.slice(0, 1600),
        lang,
        rating: null,
        ratingLabel: null,
        detail: null,
        likes: post.likeCount ?? 0,
        url: `https://bsky.app/profile/${post.author.handle}/post/${post.uri.split("/").pop()}`,
        postedAt,
      },
    ];
  });
}
