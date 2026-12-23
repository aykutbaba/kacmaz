/**
 * The Xbox store, Steam and Metacritic all spell the same game differently
 * ("Grand Theft Auto V (Xbox One & Xbox Series X|S)" vs "Grand Theft Auto V Enhanced").
 * These helpers reduce titles to a comparable form. A wrong match would produce a
 * wrong verdict, so matching is strict: equal after cleanup, or no match at all.
 */

export function fold(text: string): string {
  return text
    .replace(/[™®©℠]/g, " ")
    .replace(/[ıİ]/g, "i")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const PLATFORM_IN_BRACKETS =
  /[([][^)\]]*(?:xbox|windows|\bpc\b|preview|önizleme|\bwin\b|win ?10)[^)\]]*[)\]]/gi;

const PLATFORM_TAIL =
  /(?: for| icin)? (?:xbox one(?: and| ve)? xbox series x s|xbox series x s(?: and| ve)? xbox one|xbox series x s|xbox series xs|xbox series x|xbox one|windows 1[01]|windows|xbox|pc)(?: edition| version| surumu?)?$/;

const EDITION_ADJECTIVES = [
  "digital", "dijital", "deluxe", "ultimate", "definitive", "complete", "gold", "premium",
  "standard", "standart", "legend", "legendary", "special", "ozel", "enhanced", "anniversary",
  "collectors", "launch", "super", "supporter", "supporters", "tam", "altin", "extended",
  "expanded", "champions", "champion", "mvp", "superstar", "vault", "cross gen", "crossgen",
  "game of the year", "yilin oyunu", "goty", "remastered", "directors", "final", "royal",
  "hero", "heroes", "elite", "founders", "starter", "xl", "all in one", "year \\d",
  "\\d+th anniversary", "\\d+ yildonumu", "the",
].join("|");

const EDITION_NOUNS =
  "edition|version|versiyon|versiyonu|surum|surumu|bundle|pack|package|paket|paketi|upgrade|cut";

const EDITION_TAIL = new RegExp(
  `(?: (?:${EDITION_ADJECTIVES}))* (?:${EDITION_NOUNS})(?: (?:year )?\\d+)?$`,
);
const DELUXE_COLLECTION_TAIL = / (?:deluxe|ultimate|complete|premium) (?:collection|koleksiyonu?)$/;
const LONE_TAIL =
  / (?:remastered|goty|enhanced|deluxe|game of the year|20 year celebration|digital|dijital)$/;

export function normalizeTitle(raw: string): string {
  const cleaned = fold(raw.replace(PLATFORM_IN_BRACKETS, " "))
    .replace(/&/g, " and ")
    .replace(/['’‘`´]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  const withoutPlatform = cleaned.replace(PLATFORM_TAIL, "").trim();
  return withoutPlatform || cleaned || raw.trim().toLowerCase();
}

/** ": Voidheart Edition", " — The Keepsake Sea Edition": a named edition after a separator. */
const NAMED_EDITION = /(?::|\s[-–—])\s[^:–—]*(?:\bedition|\bbundle|\bsürüm(?:ü)?|\bpaketi)\s*$/iu;

/** Title without edition words: "Red Dead Redemption 2: Ultimate Edition" → "red dead redemption 2". */
export function baseTitle(raw: string): string {
  const withoutPlatform = raw.replace(PLATFORM_IN_BRACKETS, " ").trim();
  let current = normalizeTitle(withoutPlatform.replace(NAMED_EDITION, "") || raw);
  for (let i = 0; i < 4; i++) {
    const next = current
      .replace(EDITION_TAIL, "")
      .replace(DELUXE_COLLECTION_TAIL, "")
      .replace(LONE_TAIL, "")
      .replace(PLATFORM_TAIL, "")
      .trim();
    if (!next || next === current) break;
    current = next;
  }
  return current;
}

const compact = (text: string) => text.replace(/ /g, "");

/** 3 = same full title, 2 = same game but different edition, 0 = different game. */
export function matchStrength(ours: string, theirs: string): 0 | 2 | 3 {
  if (compact(normalizeTitle(ours)) === compact(normalizeTitle(theirs))) return 3;
  if (compact(baseTitle(ours)) === compact(baseTitle(theirs))) return 2;
  return 0;
}

// `\b` is ASCII-only in JavaScript and misses words like "çok", hence the lookarounds.
const TURKISH_LETTERS = /[ğĞşŞıİ]/;
const TURKISH_WORDS =
  /(?<!\p{L})(?:çok|oyun|oyunu|oyunun|için|değil|güzel|kötü|bence|kesinlikle|indirimde|alın|almayın)(?!\p{L})/iu;
const ENGLISH_HINT =
  /\b(?:the|and|is|this|game|you|it|with|for|but|not|great|good|bad|fun|best|love)\b/gi;

export function detectLanguage(text: string): "tr" | "en" | "other" {
  if (TURKISH_LETTERS.test(text) || TURKISH_WORDS.test(text)) return "tr";
  const words = text.split(/\s+/).length;
  const hits = text.match(ENGLISH_HINT)?.length ?? 0;
  return hits > 0 && hits / words > 0.08 ? "en" : "other";
}
