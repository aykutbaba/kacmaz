import type { Game, Research } from "@/db/schema";
import {
  formatCount,
  formatDecimal,
  formatPercent,
  formatPrice,
  formatSince,
  formatUntil,
} from "./format";

export type ScoreGame = Pick<
  Game,
  | "xboxRating"
  | "xboxRatingCount"
  | "popularityRank"
  | "price"
  | "msrp"
  | "discountPct"
  | "onSale"
  | "saleEndsAt"
  | "releaseDate"
>;
export type ScoreResearch = Pick<
  Research,
  | "windowStart"
  | "steamPositive"
  | "steamTotal"
  | "steamSincePositive"
  | "steamSinceTotal"
  | "metascore"
  | "metascoreCount"
  | "userScore"
  | "userScoreCount"
>;

export type Verdict =
  | "kacirma"
  | "alinir"
  | "meraklisina"
  | "bekle"
  | "alma"
  | "belirsiz"
  | "ucretsiz"
  | "satilmiyor";

/** One piece of evidence: a headline figure and what it means. */
export type Reason = { good: boolean; figure: string; text: string };

export type Assessment = {
  verdict: Verdict;
  word: string;
  summary: string;
  reasons: Reason[];
};

const WORDS: Record<Verdict, string> = {
  kacirma: "Kaçırma",
  alinir: "Alınır",
  meraklisina: "Meraklısına",
  bekle: "Bekle",
  alma: "Alma",
  belirsiz: "Belirsiz",
  ucretsiz: "Ücretsiz",
  satilmiyor: "Satılmıyor",
};

/** Quality thresholds on the 0–100 scale produced by `quality`. */
const EXCELLENT = 80;
const GOOD = 65;
const MIXED = 50;
/** Recent reviews this far below the all-time share are worth a warning / a "wait". */
const COOLER = 0.12;
const MUCH_WORSE = 0.25;
/** Below this many votes across all sites there is not enough to judge. */
const MIN_VOTES = 20;
/** "Don't miss it" is a strong claim, so it needs a crowd behind it. */
const STRONG_VOTES = 200;

/** Maps a raw value onto 0–100 between the given ends. */
const scale = (value: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (value - from) / (to - from))) * 100;

/** More votes → more weight: 10 votes ≈ 0.4, 300+ votes = 1. */
const trust = (votes: number) => Math.min(1, Math.max(0.1, Math.log10(votes + 1) / 2.5));

const share = (positive: number | null, total: number | null) =>
  positive !== null && total ? positive / total : null;

/** How far comments since the sale began fall below the all-time average. */
function recentDrop(research: ScoreResearch | null): number {
  if (!research || (research.steamSinceTotal ?? 0) < 20) return 0;
  const overall = share(research.steamPositive, research.steamTotal);
  const since = share(research.steamSincePositive, research.steamSinceTotal);
  return overall !== null && since !== null ? overall - since : 0;
}

/** Weighted blend of every rating we have, 0–100. */
function quality(game: ScoreGame, research: ScoreResearch | null) {
  const signals: { value: number; weight: number }[] = [];
  let votes = game.xboxRatingCount;

  if (game.xboxRating && game.xboxRatingCount > 0) {
    // Pull small samples towards the store average so 2 five-star votes don't win.
    const adjusted =
      (3.7 * 25 + game.xboxRating * game.xboxRatingCount) / (25 + game.xboxRatingCount);
    signals.push({ value: scale(adjusted, 3, 4.8), weight: 0.3 * trust(game.xboxRatingCount) });
  }
  if (research?.steamTotal) {
    const positive = ((research.steamPositive ?? 0) + 0.7 * 20) / (research.steamTotal + 20);
    signals.push({ value: scale(positive, 0.4, 0.97), weight: 0.4 * trust(research.steamTotal) });
    votes += research.steamTotal;
  }
  if (research?.metascore && (research.metascoreCount ?? 0) >= 4) {
    signals.push({ value: scale(research.metascore, 40, 95), weight: 0.25 });
    votes += (research.metascoreCount ?? 0) * 3;
  }
  if (research?.userScore && (research.userScoreCount ?? 0) >= 10) {
    signals.push({ value: scale(research.userScore, 4, 9.2), weight: 0.1 });
    votes += research.userScoreCount ?? 0;
  }

  const weight = signals.reduce((sum, s) => sum + s.weight, 0);
  const value = weight ? signals.reduce((sum, s) => sum + s.value * s.weight, 0) / weight : 0;
  const drop = recentDrop(research);
  return { value: drop >= COOLER ? Math.max(0, value - drop * 60) : value, votes };
}

function decide(game: ScoreGame, research: ScoreResearch | null, now: Date) {
  const { value: score, votes } = quality(game, research);
  const drop = recentDrop(research);
  const until = game.saleEndsAt ? ` ${formatUntil(game.saleEndsAt)} vaktin var.` : "";
  const deep = game.discountPct >= 50;
  const pick = (verdict: Verdict, summary: string) => ({ verdict, summary });

  if (game.price === null) {
    return pick("satilmiyor", "Bu sürüm mağazada tek başına satılmıyor.");
  }
  if (game.releaseDate && game.releaseDate > now) {
    return pick("bekle", "Oyun henüz çıkmadı. İlk yorumlar gelmeden para verme.");
  }
  if (game.price === 0) {
    return pick("ucretsiz", "Para istemiyor, indirip kendin dene.");
  }
  if (votes < MIN_VOTES) {
    return pick("belirsiz", "Karar verecek kadar yorum yok. Almadan önce bir oynanış videosu izle.");
  }
  if (research && drop >= MUCH_WORSE && score + drop * 60 >= MIXED) {
    const period = game.onSale ? formatSince(research.windowStart) : "Son 30 günde";
    return pick(
      "bekle",
      `Genelde seviliyor ama ${period} yazılanlar çok daha kötü. Almadan önce olumsuz yorumlara bak.`,
    );
  }
  if (score < MIXED) {
    return pick(
      "alma",
      game.onSale
        ? "Yorumlar zayıf. İndirimde olması bunu değiştirmiyor."
        : "Yorumlar zayıf, üstelik şu an indirimde de değil.",
    );
  }
  if (!game.onSale) {
    return pick(
      "bekle",
      score >= GOOD
        ? "Oyun iyi ama şu an indirimde değil. İndirime girmesini bekle."
        : "Yorumlar karışık ve şu an indirimde değil. Acele etme.",
    );
  }
  if (score >= EXCELLENT && deep && votes < STRONG_VOTES) {
    return pick("alinir", `Az kişi oynamış ama oynayanlar beğenmiş, indirim de derin.${until}`);
  }
  if (score >= EXCELLENT && deep) {
    return pick("kacirma", `Oynayanlar çok beğeniyor, indirim de derin.${until}`);
  }
  if (score >= EXCELLENT && game.discountPct >= 25) {
    return pick("alinir", `Oyun çok iyi, indirim orta karar. Aklındaysa al.${until}`);
  }
  if (score >= GOOD && deep) {
    return pick("alinir", `İyi oyun, fiyatı da ciddi düşmüş. İlgini çekiyorsa al.${until}`);
  }
  if (score >= GOOD) {
    return pick("bekle", "Oyun iyi ama indirim zayıf. Acelen yoksa daha derinini bekle.");
  }
  return deep
    ? pick("meraklisina", "Yorumlar karışık. Türünü seviyorsan bu fiyata denenir.")
    : pick("bekle", "Yorumlar karışık, indirim de ikna etmiyor.");
}

function explain(game: ScoreGame, research: ScoreResearch | null): Reason[] {
  const reasons: Reason[] = [];

  if (game.onSale && game.price !== null && game.msrp !== null) {
    reasons.push({
      good: game.discountPct >= 40,
      figure: formatPercent(game.discountPct),
      text: `indirim: ${formatPrice(game.msrp)} yerine ${formatPrice(game.price)}`,
    });
  } else if (game.price) {
    reasons.push({ good: false, figure: "%0", text: `indirim yok, tam fiyatı ${formatPrice(game.price)}` });
  }

  const since = share(research?.steamSincePositive ?? null, research?.steamSinceTotal ?? null);
  if (research && since !== null && research.steamSinceTotal! >= 5) {
    const colder = recentDrop(research) >= COOLER;
    const period = game.onSale ? formatSince(research.windowStart) : "son 30 günde";
    reasons.push({
      good: !colder && since >= 0.75,
      figure: formatPercent(since * 100),
      text: `olumlu, ${period} Steam'e yazılan ${formatCount(research.steamSinceTotal!)} yorumda${colder ? " (genelden belirgin düşük)" : ""}`,
    });
  }

  const overall = share(research?.steamPositive ?? null, research?.steamTotal ?? null);
  if (research && overall !== null) {
    reasons.push({
      good: overall >= 0.75,
      figure: formatPercent(overall * 100),
      text: `olumlu, Steam'deki toplam ${formatCount(research.steamTotal!)} yorumda`,
    });
  }
  if (research?.metascore) {
    reasons.push({
      good: research.metascore >= 75,
      figure: String(research.metascore),
      text: `Metacritic eleştirmen puanı, ${formatCount(research.metascoreCount ?? 0)} inceleme`,
    });
  }
  if (research?.userScore && (research.userScoreCount ?? 0) >= 10) {
    reasons.push({
      good: research.userScore >= 7,
      figure: formatDecimal(research.userScore),
      text: `Metacritic oyuncu puanı (10 üzerinden), ${formatCount(research.userScoreCount ?? 0)} oy`,
    });
  }
  // One or two votes say nothing either way.
  if (game.xboxRating && game.xboxRatingCount >= 5) {
    reasons.push({
      good: game.xboxRating >= 4,
      figure: formatDecimal(game.xboxRating),
      text: `Xbox mağaza puanı (5 üzerinden), ${formatCount(game.xboxRatingCount)} oy`,
    });
  }
  return reasons;
}

export function assess(
  game: ScoreGame,
  research: ScoreResearch | null,
  now = new Date(),
): Assessment {
  const { verdict, summary } = decide(game, research, now);
  return { verdict, word: WORDS[verdict], summary, reasons: explain(game, research) };
}

/** Ranking score for discounted games: mostly quality, then discount depth, then popularity. */
export function dealScore(game: ScoreGame, research: ScoreResearch | null): number {
  if (!game.onSale || !game.price) return 0;
  const { value, votes } = quality(game, research);
  const popularity =
    0.5 * scale(Math.log10(game.xboxRatingCount + 1), 0, 3.3) +
    0.5 * (game.popularityRank ? scale(-Math.log10(game.popularityRank), -4.3, -0.5) : 40);
  const blend = 0.6 * value + 0.25 * scale(game.discountPct, 0, 80) + 0.15 * popularity;
  // Unproven games must not outrank ones other sites have vouched for.
  const vouched = Boolean(research?.steamTotal || research?.metascore);
  const confidence = votes < MIN_VOTES ? 0.5 : vouched ? 1 : 0.9;
  return Math.round(blend * confidence * 100) / 100;
}
