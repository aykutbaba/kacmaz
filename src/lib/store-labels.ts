const CONSOLE_GAME_PASS = ["CFQ7TTC0KHS0", "CFQ7TTC0P85B", "CFQ7TTC0K6L8", "CFQ7TTC0K5DJ"];
const PC_GAME_PASS = "CFQ7TTC0KGQ8";
const EA_PLAY = "CFQ7TTC0K5DH";
const UBISOFT_PLUS = "CFQ7TTC0QH5H";

/** Subscriptions that already include the game, with the Turkish "-de/-te" form. */
export function includedIn(passes: string[]): { name: string; within: string }[] {
  const result: { name: string; within: string }[] = [];
  if (CONSOLE_GAME_PASS.some((id) => passes.includes(id))) {
    result.push({ name: "Game Pass", within: "Game Pass'te" });
  } else if (passes.includes(PC_GAME_PASS)) {
    result.push({ name: "PC Game Pass", within: "PC Game Pass'te" });
  }
  if (passes.includes(EA_PLAY)) result.push({ name: "EA Play", within: "EA Play'de" });
  if (passes.includes(UBISOFT_PLUS)) result.push({ name: "Ubisoft+", within: "Ubisoft+'ta" });
  return result;
}

export const PLATFORMS = [
  { id: "XboxSeriesX", label: "Xbox Series X|S" },
  { id: "XboxOne", label: "Xbox One" },
  { id: "PC", label: "PC" },
] as const;

export const platformNames = (platforms: string[]) =>
  PLATFORMS.filter((p) => platforms.includes(p.id)).map((p) => p.label);
