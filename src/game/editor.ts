/**
 * Level & monster editors. Custom monsters and levels live in localStorage
 * and can be played back in the Arena as sandbox combats.
 */
import { BOSS_VARIANTS, ELITE_VARIANTS, NORMAL_VARIANTS, type EnemyVariant } from "./enemies";
import { registerCustomEnemy } from "./i18n";
import type { WallTypeId } from "./walls";

export interface CustomMonster {
  id: string;
  name: string;
  /** Base built-in variant id: motion / pattern / shape / tier come from it. */
  base: string;
  hp: number;
  damage: number;
  speed: number;
  radius: number;
  color: string;
  fireInterval: number;
  bulletSpeed: number;
  xp: number;
  money: number;
}

export interface LevelMonster {
  x: number;
  y: number;
  /** Built-in variant id, or "custom:<id>" for a monster-editor creation. */
  ref: string;
}

export interface LevelWall {
  x: number;
  y: number;
  w: number;
  h: number;
  type: WallTypeId;
}

export interface LevelPlayer {
  x: number;
  y: number;
  hp: number;
  damage: number;
  speed: number;
}

export interface CustomLevel {
  id: string;
  name: string;
  player: LevelPlayer;
  monsters: LevelMonster[];
  walls: LevelWall[];
  createdAt: number;
}

/** Editor canvas maps onto the real combat world. */
export const WORLD_W = 3000;
export const WORLD_H = 2200;

const MONSTERS_KEY = "nightwire-monsters";
const LEVELS_KEY = "nightwire-levels";

const ALL_VARIANTS: EnemyVariant[] = [...NORMAL_VARIANTS, ...ELITE_VARIANTS, ...BOSS_VARIANTS];

export function allVariantOptions(): EnemyVariant[] {
  return ALL_VARIANTS;
}

export function findVariant(id: string): EnemyVariant | null {
  return ALL_VARIANTS.find((entry) => entry.id === id) ?? null;
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function loadList<T extends { id: string }>(key: string): T[] {
  try {
    const parsed = safeParse<T[]>(localStorage.getItem(key));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry) => entry && typeof entry.id === "string");
  } catch {
    return [];
  }
}

function saveList<T>(key: string, list: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Storage may be blocked; the editors still work in-memory.
  }
}

export function loadCustomMonsters(): CustomMonster[] {
  return loadList<CustomMonster>(MONSTERS_KEY).map((entry) => ({
    id: String(entry.id),
    name: String(entry.name ?? "CUSTOM").slice(0, 24),
    base: typeof entry.base === "string" && findVariant(entry.base) ? entry.base : "scout",
    hp: clampNum(entry.hp, 10, 20000, 100),
    damage: clampNum(entry.damage, 1, 500, 10),
    speed: clampNum(entry.speed, 20, 500, 110),
    radius: clampNum(entry.radius, 10, 90, 20),
    color: typeof entry.color === "string" && /^#[0-9a-fA-F]{6}$/.test(entry.color) ? entry.color : "#8be8c8",
    fireInterval: clampNum(entry.fireInterval, 0.25, 8, 1.6),
    bulletSpeed: clampNum(entry.bulletSpeed, 60, 900, 300),
    xp: clampNum(entry.xp, 0, 5000, 25),
    money: clampNum(entry.money, 0, 5000, 25),
  }));
}

export function saveCustomMonsters(list: CustomMonster[]): void {
  saveList(MONSTERS_KEY, list);
  registerAllCustomEnemies(list);
}

/** Make custom names visible to the combat renderer / HUD. */
export function registerAllCustomEnemies(list: CustomMonster[]): void {
  for (const monster of list) {
    registerCustomEnemy(monster.id, monster.name, t0(monster.base));
  }
}

function t0(baseId: string): string {
  return baseId.toUpperCase();
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

/** Compose a playable EnemyVariant from a custom monster definition. */
export function customMonsterVariant(monster: CustomMonster): EnemyVariant {
  const base = findVariant(monster.base) ?? findVariant("scout")!;
  return {
    ...base,
    id: monster.id,
    name: monster.name,
    subtitle: base.subtitle,
    hp: Math.round(monster.hp),
    damage: Math.round(monster.damage),
    speed: monster.speed,
    radius: monster.radius,
    color: monster.color,
    fireInterval: monster.fireInterval,
    bulletSpeed: monster.bulletSpeed,
    xp: monster.xp,
  };
}

export function loadCustomLevels(): CustomLevel[] {
  return loadList<CustomLevel>(LEVELS_KEY).map((entry) => ({
    id: String(entry.id),
    name: String(entry.name ?? "LEVEL").slice(0, 28),
    player: {
      x: clampNum(entry.player?.x, 80, WORLD_W - 80, WORLD_W / 2),
      y: clampNum(entry.player?.y, 80, WORLD_H - 80, WORLD_H / 2),
      hp: clampNum(entry.player?.hp, 20, 5000, 300),
      damage: clampNum(entry.player?.damage, 1, 500, 20),
      speed: clampNum(entry.player?.speed, 80, 600, 240),
    },
    monsters: Array.isArray(entry.monsters)
      ? entry.monsters
        .filter((m) => m && typeof m.ref === "string")
        .map((m) => ({
          x: clampNum(m.x, 40, WORLD_W - 40, WORLD_W / 2),
          y: clampNum(m.y, 40, WORLD_H - 40, WORLD_H / 2),
          ref: String(m.ref),
        }))
        .slice(0, 60)
      : [],
    walls: Array.isArray(entry.walls)
      ? entry.walls
        .filter((w) => w && (w.type === "light" || w.type === "shield" || w.type === "steel"))
        .map((w) => ({
          x: clampNum(w.x, 40, WORLD_W - 40, WORLD_W / 2),
          y: clampNum(w.y, 40, WORLD_H - 40, WORLD_H / 2),
          w: clampNum(w.w, 40, 400, 150),
          h: clampNum(w.h, 20, 400, 26),
          type: w.type as WallTypeId,
        }))
        .slice(0, 40)
      : [],
    createdAt: Number.isFinite(entry.createdAt) ? Number(entry.createdAt) : Date.now(),
  }));
}

export function saveCustomLevels(list: CustomLevel[]): void {
  saveList(LEVELS_KEY, list);
}

export function newLevelId(): string {
  return `lvl-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`;
}

export function newMonsterId(): string {
  return `custom-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`;
}

/** Resolve a level monster reference into a playable variant. */
export function resolveMonsterRef(ref: string, customs: CustomMonster[]): EnemyVariant | null {
  if (ref.startsWith("custom:")) {
    const monster = customs.find((entry) => entry.id === ref.slice(7));
    return monster ? customMonsterVariant(monster) : null;
  }
  return findVariant(ref);
}

/** A level with every monster reference resolved — ready for the Arena. */
export interface ResolvedLevelMonster {
  x: number;
  y: number;
  variant: EnemyVariant;
}

export interface LevelPlay {
  name: string;
  player: LevelPlayer;
  monsters: ResolvedLevelMonster[];
  walls: LevelWall[];
}

export function resolveLevel(level: CustomLevel, customs: CustomMonster[]): LevelPlay {
  return {
    name: level.name,
    player: { ...level.player },
    monsters: level.monsters
      .map((entry) => {
        const variant = resolveMonsterRef(entry.ref, customs);
        return variant ? { x: entry.x, y: entry.y, variant } : null;
      })
      .filter((entry): entry is ResolvedLevelMonster => entry !== null),
    walls: level.walls.map((entry) => ({ ...entry })),
  };
}
