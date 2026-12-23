const TIME_ZONE = "Europe/Istanbul";

const wholeNumber = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dayMonthFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  timeZone: TIME_ZONE,
});
const fullDateFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: TIME_ZONE,
});

export const formatCount = (n: number) => wholeNumber.format(n);
export const formatDecimal = (n: number) => decimal.format(n);
export const formatPercent = (n: number) => `%${wholeNumber.format(n)}`;

/** 1349.55 → { whole: "1.349", cents: "55" } */
export function splitPrice(value: number): { whole: string; cents: string | null } {
  const [whole, cents] = value.toFixed(2).split(".");
  return {
    whole: wholeNumber.format(Number(whole)),
    cents: cents === "00" ? null : cents,
  };
}

export function formatPrice(value: number): string {
  if (value === 0) return "Ücretsiz";
  const { whole, cents } = splitPrice(value);
  return cents ? `${whole},${cents} TL` : `${whole} TL`;
}

/** Non-breaking spaces keep "7 Ocak" on one line. */
const unbroken = (text: string) => text.replace(/ /g, "\u00a0");

export const formatDay = (date: Date) => unbroken(dayMonthFormat.format(date));
export const formatFullDate = (date: Date) => unbroken(fullDateFormat.format(date));

/** Vowel harmony for month names: Aralık'tan, Eylül'den, Ocak'a, Ekim'e. */
const MONTH_SUFFIXES: Record<string, { from: string; to: string }> = {
  Ocak: { from: "tan", to: "a" },
  Şubat: { from: "tan", to: "a" },
  Mart: { from: "tan", to: "a" },
  Nisan: { from: "dan", to: "a" },
  Mayıs: { from: "tan", to: "a" },
  Haziran: { from: "dan", to: "a" },
  Temmuz: { from: "dan", to: "a" },
  Ağustos: { from: "tan", to: "a" },
  Eylül: { from: "den", to: "e" },
  Ekim: { from: "den", to: "e" },
  Kasım: { from: "dan", to: "a" },
  Aralık: { from: "tan", to: "a" },
};

function withSuffix(date: Date, kind: "from" | "to"): string {
  const label = formatDay(date);
  const month = label.split(/\s/).pop() ?? "";
  const suffix = MONTH_SUFFIXES[month]?.[kind];
  return suffix ? `${label}'${suffix}` : label;
}

/** "16 Aralık'tan beri" */
export const formatSince = (date: Date) => `${withSuffix(date, "from")} beri`;
/** "7 Ocak'a kadar" */
export const formatUntil = (date: Date) => `${withSuffix(date, "to")} kadar`;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function formatAgo(date: Date, now: Date): string {
  const elapsed = now.getTime() - date.getTime();
  if (elapsed < MINUTE) return "az önce";
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} dk önce`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} saat önce`;
  if (elapsed < 30 * DAY) return `${Math.floor(elapsed / DAY)} gün önce`;
  return formatFullDate(date);
}

export function formatTimeLeft(end: Date, now: Date): string {
  const left = end.getTime() - now.getTime();
  if (left <= 0) return "Bitti";
  if (left < HOUR) return `Son ${Math.max(1, Math.floor(left / MINUTE))} dakika`;
  if (left < 2 * DAY) return `Son ${Math.floor(left / HOUR)} saat`;
  return `${Math.floor(left / DAY)} gün kaldı`;
}

export const isEndingSoon = (end: Date | null, now: Date) =>
  end !== null && end.getTime() - now.getTime() < 2 * DAY;
