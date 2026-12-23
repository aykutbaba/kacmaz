/**
 * Player reviews can be crude. Swear words are replaced with hearts, the same way
 * Steam does it, so the opinion stays readable.
 */
export const MASK = "♥♥♥";

const PROFANITY = new RegExp(
  `(?<!\\p{L})(?:${[
    "or[ou]s[pb]u\\p{L}*",
    "oç\\p{L}{0,3}",
    "a[mw]k",
    "a[mw]?q",
    "am[ıi]n[ae]\\p{L}*",
    "amc[ıi]k\\p{L}*",
    "pi[çc](?:i|in|ler|lik|leri|lerin)?",
    "yarr?a[kğ]\\p{L}*",
    "taş?şa[kğ]\\p{L}*",
    // "götür-" (to carry) and "siklet" (weight class) are ordinary words.
    "göt(?!ür)\\p{L}*",
    "sik(?:e|t|i|ko|le(?!t)|m)\\p{L}*",
    "sk(?:er|ey|t[iı]r)\\p{L}*",
    "ibne\\p{L}*",
    "puşt\\p{L}*",
    "kahpe\\p{L}*",
    "pezeven[kg]\\p{L}*",
    "gavat\\p{L}*",
    "(?:mother)?fuck\\p{L}*",
    "(?:bull)?sh[iı]t\\p{L}*",
    "b[iı]tch\\p{L}*",
    "cunt\\p{L}*",
    "n[iı]gg\\p{L}*",
    "fagg?\\p{L}*",
  ].join("|")})(?!\\p{L})`,
  "gu",
);

export const tidyComment = (text: string) =>
  maskProfanity(text.replace(/\s*\n\s*/g, "\n").trim());

export function maskProfanity(text: string): string {
  // Turkish lowercasing keeps "SIKICI" (boring) apart from the swear word it resembles.
  const lower = text.toLocaleLowerCase("tr-TR");
  if (lower.length !== text.length) return text.replace(PROFANITY, MASK);

  let result = "";
  let cursor = 0;
  for (const match of lower.matchAll(PROFANITY)) {
    result += text.slice(cursor, match.index) + MASK;
    cursor = match.index + match[0].length;
  }
  return result + text.slice(cursor);
}
