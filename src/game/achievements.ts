/**
 * NIGHTWIRE achievements.
 *
 * Ten are earned through normal play; the eleventh is SECRET: it never shows
 * in the list until the 8-3-1-5 ritual is completed. The counter, however,
 * always reads 11.
 */
export type AchievementId =
  | "firstWin"
  | "endlessRun"
  | "level10"
  | "bossSlayer"
  | "windowSlayer"
  | "potionDrinker"
  | "shopBuyer"
  | "bigMoney"
  | "spikeSlayer"
  | "chestHunter"
  | "secret";

export interface AchievementDef {
  id: AchievementId;
  /** Small glyph for the achievement card. */
  icon: string;
  /** Counter key in `SaveData.achCounters`… */
  counter?: string;
  /** …and the goal for that counter. */
  goal?: number;
  /** Or a level requirement instead. */
  levelGoal?: number;
  /** Hidden from the list until unlocked. */
  secret?: boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "firstWin", icon: "⚡", counter: "wins", goal: 1 },
  { id: "endlessRun", icon: "∞", counter: "endless", goal: 1 },
  { id: "level10", icon: "▲", levelGoal: 10 },
  { id: "bossSlayer", icon: "☠", counter: "bosses", goal: 1 },
  { id: "windowSlayer", icon: "✕", counter: "windows", goal: 25 },
  { id: "potionDrinker", icon: "⚗", counter: "potions", goal: 5 },
  { id: "shopBuyer", icon: "$", counter: "buys", goal: 1 },
  { id: "bigMoney", icon: "◆", counter: "credits", goal: 25000 },
  { id: "spikeSlayer", icon: "✦", counter: "spikes", goal: 10 },
  { id: "chestHunter", icon: "▣", counter: "chests", goal: 10 },
  { id: "secret", icon: "?", secret: true },
];

export const ACHIEVEMENT_IDS: AchievementId[] = ACHIEVEMENTS.map((entry) => entry.id);

/** The counter always shows this total — including the hidden one. */
export const ACHIEVEMENT_TOTAL = ACHIEVEMENTS.length;

export const SECRET_ACHIEVEMENT: AchievementId = "secret";

export function achievementDef(id: string): AchievementDef | undefined {
  return ACHIEVEMENTS.find((entry) => entry.id === id);
}

/** Which achievements are satisfied by the given counters and level (secret excluded). */
export function evaluateAchievements(counters: Record<string, number>, level: number): AchievementId[] {
  const done: AchievementId[] = [];
  for (const def of ACHIEVEMENTS) {
    if (def.secret) continue;
    if (def.levelGoal !== undefined) {
      if (level >= def.levelGoal) done.push(def.id);
      continue;
    }
    if (def.counter && def.goal !== undefined && (counters[def.counter] ?? 0) >= def.goal) {
      done.push(def.id);
    }
  }
  return done;
}

/** Progress snapshot for the panel: 0..1 per achievement. */
export function achievementProgress(def: AchievementDef, counters: Record<string, number>, level: number): number {
  if (def.secret) return 1;
  if (def.levelGoal !== undefined) return Math.min(1, level / def.levelGoal);
  if (def.counter && def.goal) return Math.min(1, (counters[def.counter] ?? 0) / def.goal);
  return 1;
}

/**8-3-1-5 — the code that opens the secret ritual. */
export const SECRET_CODE = [8, 3, 1, 5];

/** The riddle answer, accepted with any spelling ("как угодно можно писать"). */
const ANSWER_STEMS = ["дистим", "дистем", "дистым", "дистим", "dystim", "dysthim", "dystem", "dysthem", "distim", "disthim", "disthem", "distym", "dysstim"];

export function normalizeAnswer(raw: string): string {
  return raw.toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]/g, "");
}

function levenshtein(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  let previous = Array.from({ length: cols }, (_, index) => index);
  for (let i = 1; i < rows; i += 1) {
    const current = [i];
    for (let j = 1; j < cols; j += 1) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[cols - 1];
}

/** Generous matching: stems, or a short edit distance to the canonical answer. */
export function checkRiddleAnswer(raw: string): boolean {
  const norm = normalizeAnswer(raw);
  if (!norm) return false;
  if (ANSWER_STEMS.some((stem) => norm.includes(stem))) return true;
  return levenshtein(norm, "дистимия") <= 2 || levenshtein(norm, "dysthymia") <= 2;
}
