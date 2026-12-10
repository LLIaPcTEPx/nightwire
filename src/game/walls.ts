/**
 * Deployable cover walls. They block monster movement and hostile bullets
 * (the bullet damages the wall), decay slowly on their own, and are bought
 * in the potion shop as stackable charges. Player and player bullets pass.
 */

export type WallTypeId = "light" | "shield" | "steel";

export interface WallType {
  id: WallTypeId;
  /** i18n key for the display name. */
  nameKey: string;
  /** i18n key for the one-line description. */
  descKey: string;
  hp: number;
  color: string;
  glow: string;
  price: number;
  /** HP lost per second while deployed. */
  decayPerSecond: number;
}

export const WALL_TYPES: WallType[] = [
  {
    id: "light",
    nameKey: "wall.light",
    descKey: "wall.lightDesc",
    hp: 80,
    color: "#7fd7c4",
    glow: "rgba(127, 215, 196, .4)",
    price: 30,
    decayPerSecond: 1.5,
  },
  {
    id: "shield",
    nameKey: "wall.shield",
    descKey: "wall.shieldDesc",
    hp: 180,
    color: "#6fa8ff",
    glow: "rgba(111, 168, 255, .4)",
    price: 75,
    decayPerSecond: 1.2,
  },
  {
    id: "steel",
    nameKey: "wall.steel",
    descKey: "wall.steelDesc",
    hp: 320,
    color: "#c9d2e8",
    glow: "rgba(201, 210, 232, .4)",
    price: 140,
    decayPerSecond: 0.8,
  },
];

export const WALL_MAP: Record<WallTypeId, WallType> = {
  light: WALL_TYPES[0],
  shield: WALL_TYPES[1],
  steel: WALL_TYPES[2],
};

export const WALL_IDS: WallTypeId[] = ["light", "shield", "steel"];

export function isWallId(id: string): id is WallTypeId {
  return id === "light" || id === "shield" || id === "steel";
}

export type WallCounts = Record<WallTypeId, number>;

export function emptyWallCounts(): WallCounts {
  return { light: 0, shield: 0, steel: 0 };
}

/** A deployed wall slab in combat coordinates. */
export interface CombatWall {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  type: WallTypeId;
}

/**
 * Place a slab in front of `angle` (the player's aim), perpendicular to it:
 * aiming sideways drops a vertical wall, aiming up/down drops a horizontal one.
 */
export function wallPlacement(
  playerX: number,
  playerY: number,
  angle: number,
  _type: WallTypeId,
  worldWidth: number,
  worldHeight: number,
): { x: number; y: number; w: number; h: number } {
  const ahead = 100;
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const vertical = Math.abs(dirX) >= Math.abs(dirY);
  const w = vertical ? 26 : 150;
  const h = vertical ? 150 : 26;
  let x = playerX + dirX * ahead;
  let y = playerY + dirY * ahead;
  x = Math.min(worldWidth - 40, Math.max(40, x));
  y = Math.min(worldHeight - 40, Math.max(40, y));
  return { x, y, w, h };
}

/** Circle-vs-slab push-out: returns the corrected position for a radius. */
export function pushOutOfWalls(
  x: number,
  y: number,
  radius: number,
  walls: CombatWall[],
): { x: number; y: number; blocked: boolean } {
  let px = x;
  let py = y;
  let blocked = false;
  for (const wall of walls) {
    const left = wall.x - wall.w / 2;
    const right = wall.x + wall.w / 2;
    const top = wall.y - wall.h / 2;
    const bottom = wall.y + wall.h / 2;
    const nearX = Math.max(left, Math.min(px, right));
    const nearY = Math.max(top, Math.min(py, bottom));
    const dx = px - nearX;
    const dy = py - nearY;
    const distSq = dx * dx + dy * dy;
    if (distSq >= radius * radius) continue;
    blocked = true;
    if (distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      px = nearX + (dx / dist) * radius;
      py = nearY + (dy / dist) * radius;
    } else {
      // Center is inside the slab: push out along the shallowest axis.
      const pushLeft = px - left;
      const pushRight = right - px;
      const pushTop = py - top;
      const pushBottom = bottom - py;
      const min = Math.min(pushLeft, pushRight, pushTop, pushBottom);
      if (min === pushLeft) px = left - radius;
      else if (min === pushRight) px = right + radius;
      else if (min === pushTop) py = top - radius;
      else py = bottom + radius;
    }
  }
  return { x: px, y: py, blocked };
}

/** Does a point (bullet) hit any wall? Returns the wall so the caller can dent it. */
export function wallAtPoint(x: number, y: number, radius: number, walls: CombatWall[]): CombatWall | null {
  for (const wall of walls) {
    if (
      x + radius > wall.x - wall.w / 2 &&
      x - radius < wall.x + wall.w / 2 &&
      y + radius > wall.y - wall.h / 2 &&
      y - radius < wall.y + wall.h / 2
    ) {
      return wall;
    }
  }
  return null;
}
