import type { WallCounts, WallTypeId } from "./walls";

export type NodeKind = "workstation" | "encrypted" | "boss";

/** Potions bought in the merchant shop or found in endless-mode chests. */
export type PotionId = "strength" | "speed" | "regen";

/** Remaining seconds of every potion effect (0 = inactive). */
export interface PotionEffects {
  strength: number;
  speed: number;
  regen: number;
}

/** Pet-RNG-style rarity divisions for skill-tree nodes. */
export type SkillRarity = "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythic";

export interface NetworkNode {
  id: string;
  hostname: string;
  level: number;
  kind: NodeKind;
  enemyCount: number;
  reward: number;
  unlocked: boolean;
  ipAddress?: string;
  mapX?: number;
  mapY?: number;
  /** Which lock an encrypted computer uses. Older saves default to the cipher. */
  puzzle?: "cipher" | "items" | "interview";
}

export interface HackedComputerRecord {
  id: string;
  hostname: string;
  level: number;
  kind: NodeKind;
  enemyCount: number;
  encrypted: boolean;
  hadBoss: boolean;
  durationMs: number;
  moneyEarned: number;
  xpEarned: number;
  completedAt: string;
  ipAddress?: string;
  mapX: number;
  mapY: number;
}

export interface SaveData {
  nickname: string;
  credits: number;
  level: number;
  xp: number;
  skills: string[];
  /** Skill-tree abilities awarded by loot; these do not spend ability points. */
  bonusSkills: string[];
  modules: Record<string, number>;
  hackedComputers: HackedComputerRecord[];
  activeComputers: NetworkNode[];
  /** Persistent potion inventory: one potion per slot, never stacked. */
  potions: PotionId[];
  /** Owned deployable walls, stacked by type (bought in the merchant shop). */
  walls: WallCounts;
  /** Merchant stock — rerolled every 5 minutes. */
  shop: ShopStock;
  /** Unlocked achievement ids (the 11th, "secret", joins the list only when found). */
  achievements: string[];
  /** Lifetime counters feeding achievement goals. */
  achCounters: Record<string, number>;
}

export interface ShopListing {
  /** A potion or a wall type — the shop sells both. */
  id: PotionId | WallTypeId;
  count: number;
}

export interface ShopStock {
  listings: ShopListing[];
  /** Timestamp (ms) of the next merchant restock. */
  restockAt: number;
}

export type LeaderboardMetric = "credits" | "skillPoints" | "hacked";

export interface LeaderboardEntry {
  rank: number;
  nickname: string;
  score: number;
}

export interface GameStats {
  damage: number;
  fireInterval: number;
  maxHealth: number;
  moveSpeed: number;
  killHeal: number;
  rewardMultiplier: number;
  damageReduction: number;
  critChance: number;
  critMultiplier: number;
  bulletSpeed: number;
  pierce: number;
  multishot: number;
  regen: number;
  xpMultiplier: number;
  dashUnlocked: boolean;
  dashDistance: number;
  dashCooldown: number;
  dashDamage: number;
  magnetRadius: number;
  inventorySlots: number;
}

export interface CipherPuzzle {
  node: NetworkNode;
  secret: string;
  code: string[];
  key: { letter: string; symbol: string }[];
  guess: string;
  attempts: number;
  hinted: boolean;
  hintLetter: string;
  error: string;
  solved: boolean;
  ipAddress: string;
}

export interface ActivityEvent {
  id: string;
  time: string;
  message: string;
  tone: "neutral" | "good" | "warning";
}
