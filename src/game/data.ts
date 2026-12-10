import { WORDS } from "./words";
import { MODULES, SKILLS, SKILL_ROOT_ID, moduleCost, type StatKey } from "./skills";
import { ACHIEVEMENT_IDS } from "./achievements";
import { makeShopStock, POTION_IDS } from "./potions";
import { emptyWallCounts, isWallId, type WallCounts, type WallTypeId } from "./walls";
import type { CipherPuzzle, GameStats, HackedComputerRecord, NetworkNode, NodeKind, PotionId, SaveData, ShopStock } from "./types";

export const STORAGE_KEY = "nightwire-save-v2";
export const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const SYMBOLS = Array.from("0123456789!@#$%^&*()-_=+[]{};:,.<>?");

export const DEFAULT_SAVE: SaveData = {
  nickname: "",
  credits: 90,
  level: 1,
  xp: 0,
  skills: [SKILL_ROOT_ID],
  bonusSkills: [],
  modules: {},
  hackedComputers: [],
  activeComputers: [],
  potions: [],
  walls: emptyWallCounts(),
  shop: makeShopStock(0),
  achievements: [],
  achCounters: {},
};

/** Validate/migrate cloud saves as well as localStorage saves from older builds. */
export function normalizeSaveData(value: unknown): SaveData {
  const parsed = value && typeof value === "object" ? value as Partial<SaveData> : {};
  const modules: Record<string, number> = {};

  if (parsed.modules && typeof parsed.modules === "object") {
    for (const [key, raw] of Object.entries(parsed.modules)) {
      if (MODULES.some((module) => module.id === key) && Number.isFinite(raw)) {
        modules[key] = Math.max(0, Math.floor(Number(raw)));
      }
    }
  }

  const skills = Array.isArray(parsed.skills)
    ? parsed.skills.filter((skill): skill is string => SKILLS.some((entry) => entry.id === skill))
    : [];
  const bonusSkills = Array.isArray(parsed.bonusSkills)
    ? parsed.bonusSkills.filter((skill): skill is string => SKILLS.some((entry) => entry.id === skill && skill !== SKILL_ROOT_ID))
    : [];

  const hackedComputers = Array.isArray(parsed.hackedComputers)
    ? parsed.hackedComputers.filter((entry): entry is HackedComputerRecord => Boolean(
      entry && typeof entry === "object" && typeof entry.id === "string" &&
      typeof entry.hostname === "string" && typeof entry.level === "number" &&
      ["workstation", "encrypted", "boss"].includes(entry.kind) &&
      typeof entry.durationMs === "number" && typeof entry.moneyEarned === "number" &&
      typeof entry.completedAt === "string",
    )).map((entry) => ({
      ...entry,
      hostname: entry.hostname.slice(0, 32),
      level: Math.max(1, Math.floor(entry.level)),
      enemyCount: Math.max(0, Math.floor(Number(entry.enemyCount) || 0)),
      durationMs: Math.max(0, Math.floor(entry.durationMs)),
      moneyEarned: Math.max(0, Math.floor(entry.moneyEarned)),
      xpEarned: Math.max(0, Math.floor(Number(entry.xpEarned) || 0)),
      encrypted: Boolean(entry.encrypted),
      hadBoss: Boolean(entry.hadBoss),
      mapX: Number.isFinite(entry.mapX) ? entry.mapX : 0,
      mapY: Number.isFinite(entry.mapY) ? entry.mapY : 0,
    }))
    : [];

  const activeComputers = Array.isArray(parsed.activeComputers)
    ? parsed.activeComputers.filter((entry): entry is NetworkNode => Boolean(
      entry && typeof entry === "object" && typeof entry.id === "string" &&
      typeof entry.hostname === "string" && typeof entry.level === "number" &&
      ["workstation", "encrypted", "boss"].includes(entry.kind) && typeof entry.reward === "number",
    )).map((entry) => {
      if (entry.kind !== "encrypted") return entry;
      if (entry.puzzle === "cipher" || entry.puzzle === "items" || entry.puzzle === "interview") return entry;
      return { ...entry, puzzle: Math.random() < 0.334 ? "cipher" as const : Math.random() < 0.667 ? "items" as const : "interview" as const };
    })
    : [];

  const potions = Array.isArray(parsed.potions)
    ? parsed.potions.filter((id): id is PotionId => POTION_IDS.includes(id as PotionId)).slice(0, 8)
    : [];

  const walls: WallCounts = emptyWallCounts();
  if (parsed.walls && typeof parsed.walls === "object") {
    for (const key of Object.keys(walls) as Array<keyof WallCounts>) {
      const value = (parsed.walls as Partial<WallCounts>)[key];
      if (Number.isFinite(value)) walls[key] = Math.min(99, Math.max(0, Math.floor(Number(value))));
    }
  }

  let shop: ShopStock = makeShopStock(0);
  if (parsed.shop && typeof parsed.shop === "object") {
    const raw = parsed.shop as Partial<ShopStock>;
    const listings = Array.isArray(raw.listings)
      ? raw.listings
        .filter((entry) => entry && (POTION_IDS.includes(entry.id as PotionId) || isWallId(String(entry.id))) && Number.isFinite(entry.count))
        .map((entry) => ({ id: entry.id as PotionId | WallTypeId, count: Math.min(5, Math.max(1, Math.floor(Number(entry.count)))) }))
        .slice(0, 8)
      : [];
    shop = {
      listings,
      restockAt: Number.isFinite(raw.restockAt) ? Number(raw.restockAt) : 0,
    };
    if (listings.length === 0 || shop.restockAt <= 0) shop = makeShopStock(0);
  }

  const achievements = Array.isArray(parsed.achievements)
    ? Array.from(new Set(parsed.achievements.filter((id): id is string => typeof id === "string" && ACHIEVEMENT_IDS.includes(id as never))))
    : [];
  const achCounters: Record<string, number> = {};
  if (parsed.achCounters && typeof parsed.achCounters === "object") {
    for (const [key, value] of Object.entries(parsed.achCounters as Record<string, unknown>)) {
      if (typeof key === "string" && Number.isFinite(value)) achCounters[key] = Math.max(0, Number(value));
    }
  }

  return {
    ...DEFAULT_SAVE,
    nickname: typeof parsed.nickname === "string" ? parsed.nickname.slice(0, 20) : "",
    credits: Number.isFinite(parsed.credits) ? Math.max(0, Math.floor(Number(parsed.credits))) : DEFAULT_SAVE.credits,
    level: Number.isFinite(parsed.level) ? Math.max(1, Math.floor(Number(parsed.level))) : DEFAULT_SAVE.level,
    xp: Number.isFinite(parsed.xp) ? Math.max(0, Math.floor(Number(parsed.xp))) : DEFAULT_SAVE.xp,
    skills: Array.from(new Set([SKILL_ROOT_ID, ...skills])),
    bonusSkills: Array.from(new Set(bonusSkills)),
    modules,
    hackedComputers,
    activeComputers,
    potions,
    walls,
    shop,
    achievements,
    achCounters,
  };
}

export function loadSave(): SaveData {
  if (typeof window === "undefined") return DEFAULT_SAVE;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem("nightwire-save-v1");
    if (!raw) return DEFAULT_SAVE;
    return normalizeSaveData(JSON.parse(raw));
  } catch {
    return DEFAULT_SAVE;
  }
}

export function xpToNextLevel(level: number): number {
  return 130 + Math.max(0, level - 1) * 26;
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomHostname(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const suffix = Array.from({ length: 5 }, () => chars[randomInt(0, chars.length - 1)]).join("");
  return `DESKTOP-${suffix}`;
}

function createNode(kind: NodeKind, level: number, unlocked: boolean): NetworkNode {
  const difficultyBand = Math.floor((level - 1) / 15);
  // More enemies on every level; bosses also bring an escort.
  const enemyCount = Math.min(28, kind === "boss"
    ? 3 + difficultyBand * 2 + Math.floor(level / 8) + Math.floor(Math.random() * 2)
    : kind === "encrypted"
      ? 5 + difficultyBand * 2 + Math.floor(level / 4) + Math.floor(Math.random() * 2)
      : 3 + difficultyBand * 2 + Math.floor(level / 4) + Math.floor(Math.random() * 2));

  // Награды намеренно скромные: экономика требует прокачки, а не разового джекпота.
  const reward = kind === "boss"
    ? 96 + level * 13
    : kind === "encrypted"
      ? 52 + level * 9
      : 26 + level * 6;

  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`,
    hostname: randomHostname(),
    level,
    kind,
    enemyCount,
    reward,
    unlocked,
    // Encrypted nodes roll one of the 3 puzzles (cipher, item hunt, or candidate interview).
    ...(kind === "encrypted" ? { puzzle: Math.random() < 0.334 ? "cipher" as const : Math.random() < 0.5 ? "items" as const : "interview" as const } : {}),
  };
}

/** Removes a computer; refills the list only once just 2–3 machines remain. */
export function removeAndRefill(
  current: NetworkNode[],
  removedId: string,
  level: number,
  hacked: Array<{ mapX?: number; mapY?: number; hostname?: string }>,
): { nodes: NetworkNode[]; added: NetworkNode[] } {
  const remaining = current.filter((node) => node.id !== removedId);
  if (remaining.length > 3) return { nodes: remaining, added: [] };
  const added = generateTargets(level, [...remaining, ...hacked], Math.max(0, 6 - remaining.length));
  return { nodes: [...remaining, ...added], added };
}

export function generateTargets(
  level: number,
  reserved: Array<{ mapX?: number; mapY?: number; hostname?: string }> = [],
  count = 5,
): NetworkNode[] {
  const safeLevel = Math.max(1, Math.floor(level));
  const plans: { kind: NodeKind; offset: number }[] = [
    { kind: "workstation", offset: 0 },
    { kind: "workstation", offset: 1 },
    { kind: "encrypted", offset: 2 },
    { kind: "workstation", offset: 3 },
    { kind: "boss", offset: 4 },
  ];
  const used = new Set(reserved.flatMap((entry) => typeof entry.hostname === "string" ? [entry.hostname] : []));
  const occupied = reserved
    .filter((entry) => Number.isFinite(entry.mapX) && Number.isFinite(entry.mapY))
    .map((entry) => ({ x: entry.mapX as number, y: entry.mapY as number }));

  const result: NetworkNode[] = [];
  const starterOrbit = [
    { x: 0, y: -110 },
    { x: -90, y: -32 },
    { x: 90, y: -32 },
    { x: -90, y: 68 },
    { x: 90, y: 68 },
  ];
  for (let index = 0; index < Math.max(0, Math.floor(count)); index += 1) {
    const plan = plans[(reserved.length + index) % plans.length];
    let node = createNode(plan.kind, safeLevel + plan.offset, plan.kind !== "encrypted");
    while (used.has(node.hostname)) node = createNode(plan.kind, safeLevel + plan.offset, plan.kind !== "encrypted");
    used.add(node.hostname);

    // Five machines form a ring; every next ring recedes into the infinite network.
    const serial = reserved.length + index;
    const ring = Math.floor(serial / 5);
    const slot = serial % 5;
    const angle = (slot / 5) * Math.PI * 2 - Math.PI / 2 + ring * 0.23;
    const radius = 460 + Math.max(0, ring - 1) * 360;
    let mapX = ring === 0 ? starterOrbit[slot].x : Math.round(Math.cos(angle) * radius);
    let mapY = ring === 0 ? starterOrbit[slot].y : Math.round(Math.sin(angle) * radius);
    let attempts = 0;

    while (occupied.some((point) => Math.hypot(point.x - mapX, point.y - mapY) < 100) && attempts < 16) {
      const adjustedRing = ring + Math.floor((attempts + 1) / 5);
      const adjustedSlot = (slot + attempts + 1) % 5;
      const adjustedAngle = (adjustedSlot / 5) * Math.PI * 2 - Math.PI / 2 + adjustedRing * 0.23;
      const adjustedRadius = 460 + Math.max(0, adjustedRing - 1) * 360;
      mapX = Math.round(Math.cos(adjustedAngle) * adjustedRadius);
      mapY = Math.round(Math.sin(adjustedAngle) * adjustedRadius);
      attempts += 1;
    }

    node.mapX = mapX;
    node.mapY = mapY;
    occupied.push({ x: mapX, y: mapY });
    result.push(node);
  }
  return result;
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(0, index);
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

export function createCipherPuzzle(node: NetworkNode): CipherPuzzle {
  const possibleWords = WORDS.filter((word) => word.length >= 5 && word.length <= 8);
  const secret = possibleWords[randomInt(0, possibleWords.length - 1)];
  const symbols = shuffle(SYMBOLS).slice(0, 26);
  const key = Array.from(LETTERS, (letter, index) => ({ letter, symbol: symbols[index] }));
  const cipherMap = Object.fromEntries(key.map(({ letter, symbol }) => [letter, symbol]));

  return {
    node,
    secret,
    code: Array.from(secret, (letter) => cipherMap[letter]),
    key,
    guess: "",
    attempts: 0,
    hinted: false,
    hintLetter: secret[0],
    error: "",
    solved: false,
    ipAddress: "",
  };
}

export function createFakeIp(): string {
  return `10.${randomInt(12, 230)}.${randomInt(0, 255)}.${randomInt(2, 254)}`;
}

const BASE_TOTALS: Record<StatKey, number> = {
  damage: 24,
  fireInterval: 0.36,
  maxHealth: 100,
  moveSpeed: 232,
  killHeal: 0,
  rewardMultiplier: 1,
  damageReduction: 0,
  critChance: 0.03,
  critMultiplier: 1.6,
  bulletSpeed: 720,
  pierce: 0,
  multishot: 1,
  regen: 0,
  xpMultiplier: 1,
  dashUnlocked: 0,
  dashDistance: 0,
  dashCooldown: 0,
  dashDamage: 0,
  magnetRadius: 0,
  inventorySlots: 1,
};

export function getGameStats(skills: string[], modules: Record<string, number> = {}): GameStats {
  const totals: Record<StatKey, number> = { ...BASE_TOTALS };

  const apply = (effects: Partial<Record<StatKey, number>>) => {
    for (const [key, value] of Object.entries(effects) as [StatKey, number][]) {
      totals[key] = (totals[key] ?? 0) + value;
    }
  };

  for (const skill of SKILLS) {
    if (skill.id !== SKILL_ROOT_ID && skills.includes(skill.id)) apply(skill.effects);
  }
  for (const module of MODULES) {
    const level = Math.max(0, Math.floor(modules[module.id] ?? 0));
    if (level <= 0) continue;
    for (const [key, value] of Object.entries(module.effects) as [StatKey, number][]) {
      totals[key] += value * level;
    }
  }

  return {
    damage: Math.max(8, Math.round(totals.damage)),
    fireInterval: Math.min(0.36, Math.max(0.12, Number(totals.fireInterval.toFixed(3)))),
    maxHealth: Math.round(totals.maxHealth),
    moveSpeed: Math.round(totals.moveSpeed),
    killHeal: Math.round(totals.killHeal),
    rewardMultiplier: Number(totals.rewardMultiplier.toFixed(3)),
    damageReduction: Math.min(0.6, Number(totals.damageReduction.toFixed(3))),
    critChance: Math.min(0.75, Number(totals.critChance.toFixed(3))),
    critMultiplier: Number(Math.min(3.4, totals.critMultiplier).toFixed(2)),
    bulletSpeed: Math.round(totals.bulletSpeed),
    pierce: Math.max(0, Math.floor(totals.pierce)),
    multishot: Math.max(1, Math.min(4, Math.floor(totals.multishot))),
    regen: Number(Math.max(0, totals.regen).toFixed(2)),
    xpMultiplier: Number(totals.xpMultiplier.toFixed(3)),
    dashUnlocked: totals.dashUnlocked > 0,
    dashDistance: Math.round(260 + totals.dashDistance),
    dashCooldown: Math.max(1.0, 3.4 + totals.dashCooldown),
    dashDamage: Math.round(45 + totals.dashDamage),
    magnetRadius: Math.round(40 + totals.magnetRadius),
    inventorySlots: Math.min(4, Math.max(1, Math.round(totals.inventorySlots))),
  };
}

export function nextModuleCost(moduleId: string, modules: Record<string, number>): number | null {
  const module = MODULES.find((entry) => entry.id === moduleId);
  if (!module) return null;
  const level = Math.floor(modules[moduleId] ?? 0);
  if (level >= module.maxLevel) return null;
  return moduleCost(module, level);
}
