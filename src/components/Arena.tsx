import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { NORMAL_VARIANTS, rollEncounter, type EnemyShape, type EnemyVariant } from "../game/enemies";
import { xpToNextLevel } from "../game/data";
import { graphicsConfig, type GraphicsConfig, type GraphicsLevel } from "../game/settings";
import { enemyName, enemySubtitle, popupPhrase, skillDetail, skillName, t, type Lang } from "../game/i18n";
import { GLYPHS, SKILL_MAP } from "../game/skills";
import { DRINK_ANIM_MS, POTIONS, formatMmSs, rollChestPotion } from "../game/potions";
import PopupStorm, { type PopupWindow } from "./PopupStorm";
import TouchJoystick from "./TouchJoystick";
import { WALL_MAP, pushOutOfWalls, wallAtPoint, wallPlacement, type CombatWall, type WallCounts, type WallTypeId } from "../game/walls";
import type { LevelPlay } from "../game/editor";
import type { GameStats, NetworkNode, PotionEffects, PotionId } from "../game/types";

export interface Spoils {
  xp: number;
  money: number;
}

export interface SkillPickupNotice {
  id: string;
  name: string;
  detail: string;
}

/** In-combat events that feed achievement counters. */
export type ArenaGameEvent = "windowClosed" | "spikeKilled" | "chestOpened" | "potionDrunk";

interface ArenaProps {
  target: NetworkNode;
  nickname: string;
  stats: GameStats;
  reward: number;
  level: number;
  xp: number;
  xpRequired: number;
  lang: Lang;
  graphics: GraphicsLevel;
  ownedSkills: string[];
  endlessMode?: boolean;
  /** Potion inventory: one entry per occupied slot (they never stack). */
  potions?: PotionId[];
  /** Total inventory slots (1 by default, more via the skill tree). */
  potionSlots?: number;
  /** Live potion-effect timers, shared with the menu between fights. */
  potionEffects?: PotionEffects;
  /** Drink a potion from slot `index`: animation first, effect after. */
  onPotionUse?: (index: number) => void;
  /** Owned deployable walls (consumed on placement; not used in endless mode). */
  walls?: WallCounts;
  /** A wall charge was deployed in combat. */
  onWallUse?: (id: WallTypeId) => void;
  /** Editor sandbox: play a custom level with its own spawn, stats and cover. */
  customLevel?: LevelPlay;
  /** A chest potion was picked up (endless run inventory). */
  onPotionPickup?: (id: PotionId) => void;
  onSkillPickup?: (skillId: string) => void;
  onSkillNotice?: (notice: SkillPickupNotice) => void;
  /** Small in-combat events for achievement counters. */
  onGameEvent?: (event: ArenaGameEvent) => void;
  onFinish: (won: boolean, combatDurationMs: number, spoils: Spoils) => void;
  onAbandon: () => void;
  onMenu: () => void;
  /** Milliseconds spent on the cipher/interview gate before combat (shown in the total time). */
  cipherTimeMs?: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  damage: number;
  hostile: boolean;
  radius: number;
  pierce: number;
  crit: boolean;
  color: string;
  homing?: boolean;
}

interface Enemy {
  id: number;
  variant: EnemyVariant;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  fireIn: number;
  angle: number;
  flash: number;
  touchIn: number;
  phase: number;
  spiral: number;
  summonIn: number;
  enraged: boolean;
  wave1Fired: boolean;
  wave2Fired: boolean;
  knifeHit: boolean;
}

interface Loot {
  id: number;
  kind: "xp" | "money" | "skill" | "potion";
  amount: number;
  skillId?: string;
  potionId?: PotionId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  phase: number;
}

interface Chest {
  x: number;
  y: number;
  xp: number;
  money: number;
  opened: boolean;
  openedAt: number;
  hits: number;
  flash: number;
  skillId?: string;
  potionId?: PotionId;
}

/** Fury-mode anomaly: a spiky circle drifting across the screen. Click it to death. */
interface Spike {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  clicksLeft: number;
  maxClicks: number;
  flash: number;
  spin: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  text?: string;
}

interface CombatState {
  playerX: number;
  playerY: number;
  spawnX: number;
  spawnY: number;
  driftX: number;
  driftY: number;
  hp: number;
  angle: number;
  fireIn: number;
  hurtIn: number;
  time: number;
  invulnerability: number;
  shake: number;
  dashIn: number;
  dashT: number;
  dashDirX: number;
  dashDirY: number;
  enemies: Enemy[];
  bullets: Bullet[];
  loot: Loot[];
  chest: Chest;
  spikes: Spike[];
  walls: CombatWall[];
  nextSpikeAt: number;
  particles: Particle[];
  collectedXp: number;
  collectedMoney: number;
  clearedAt: number | null;
  finished: boolean;
  totalAtStart: number;
  nextId: number;
  levelBonus: number;
}

interface InputState {
  keys: Set<string>;
  pointerKeys: Set<string>;
  mouseX: number;
  mouseY: number;
  firing: boolean;
  dashQueued: boolean;
  /** Touch fire button: the game auto-aims at the nearest enemy while held. */
  autoAim: boolean;
  /** Virtual joystick vector (-1..1 per axis, deadzoned); wins over the keys. */
  moveX: number;
  moveY: number;
  /** Wall deploy request (Z/X/C keys or the wall buttons); consumed by the tick. */
  wallQueued: WallTypeId | null;
}

interface HudState {
  hp: number;
  enemies: number;
  elapsed: number;
  x: number;
  y: number;
  pressed: string;
  collectedXp: number;
  collectedMoney: number;
  countdown: number | null;
  chestOpened: boolean;
  chestDistance: number;
  chestHits: number;
  totalEnemies: number;
  dashIn: number;
  spikes: number;
}

type MoveDir = "up" | "down" | "left" | "right";

function movementDirection(event: KeyboardEvent): MoveDir | null {
  switch (event.code) {
    case "KeyW": case "ArrowUp": return "up";
    case "KeyS": case "ArrowDown": return "down";
    case "KeyA": case "ArrowLeft": return "left";
    case "KeyD": case "ArrowRight": return "right";
    default:
      switch (event.key.toLowerCase()) {
        case "w": case "ц": case "arrowup": return "up";
        case "s": case "ы": case "arrowdown": return "down";
        case "a": case "ф": case "arrowleft": return "left";
        case "d": case "в": case "arrowright": return "right";
        default: return null;
      }
  }
}

const WORLD_WIDTH = 3000;
const WORLD_HEIGHT = 2200;
const COLLECT_WINDOW = 5;
const random = (min: number, max: number) => Math.random() * (max - min) + min;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function scaleEnemy(variant: EnemyVariant, level: number, bossSlot = false): Omit<Enemy, "id" | "x" | "y" | "phase"> {
  const difficulty = Math.floor((level - 1) / 15);
  const hpScale = 1 + (level - 1) * 0.24 + difficulty * 0.35;
  const hp = Math.round(variant.hp * hpScale * (bossSlot ? 1.15 : 1));
  return {
    variant,
    hp,
    maxHp: hp,
    speed: variant.speed + Math.min(70, level * 0.8),
    damage: Math.round(variant.damage + level * 0.35 + difficulty * 1.5),
    radius: variant.radius,
    fireIn: random(0.8, 1.8),
    angle: 0,
    flash: 0,
    touchIn: 0,
    spiral: 0,
    summonIn: variant.summon ? 6 : Number.POSITIVE_INFINITY,
    enraged: false,
    wave1Fired: false,
    wave2Fired: false,
    knifeHit: false,
  };
}

function spawnCombat(target: NetworkNode, stats: GameStats, ownedSkills: string[], endlessMode: boolean, customLevel?: LevelPlay | null): CombatState {
  const level = target.level;
  const bosses = target.kind === "boss" ? (level >= 45 ? 2 : 1) : 0;
  const minions = clamp(Math.max(2, target.enemyCount - bosses), 2, 26);
  const eliteChance = Math.min(0.3, 0.06 + level * 0.008) + (target.kind === "encrypted" ? 0.08 : 0);
  const plans = rollEncounter(level, minions, bosses, eliteChance);
  // Custom editor levels place raw (unscaled) monsters exactly where the
  // designer dropped them; regular nodes scale the rolled encounter by level.
  const enemies: Enemy[] = customLevel
    ? customLevel.monsters.map((entry, index) => {
        const variant = entry.variant;
        return {
          variant,
          hp: variant.hp,
          maxHp: variant.hp,
          speed: variant.speed,
          damage: variant.damage,
          radius: variant.radius,
          fireIn: random(0.8, 1.8),
          angle: 0,
          flash: 0,
          touchIn: 0,
          spiral: 0,
          summonIn: variant.summon ? 6 : Number.POSITIVE_INFINITY,
          enraged: false,
          wave1Fired: false,
          wave2Fired: false,
          knifeHit: false,
          id: index,
          x: entry.x,
          y: entry.y,
          phase: random(0, Math.PI * 2),
        };
      })
    : plans.map((plan, index) => {
      const angle = (Math.PI * 2 * index) / plans.length + random(-0.22, 0.22);
      const distance = plan.bossSlot ? 240 + index * 70 : 130 + (index % 5) * 58 + random(0, 40);
      return {
        ...scaleEnemy(plan.variant, level, plan.bossSlot),
        id: index,
        x: clamp(WORLD_WIDTH / 2 + Math.cos(angle) * distance, 90, WORLD_WIDTH - 90),
        y: clamp(WORLD_HEIGHT / 2 + Math.sin(angle) * distance, 90, WORLD_HEIGHT - 90),
        phase: random(0, Math.PI * 2),
      };
    });

  const chestAngle = random(0, Math.PI * 2);
  // The chest spawns far away — the golden guide line is your map to it.
  const chestDistance = random(560, 820);
  const possibleChestSkills = Object.keys(SKILL_MAP).filter((id) => id !== "core" && !ownedSkills.includes(id));
  // Endless: the rare chest slot holds a skill upgrade OR a potion — more
  // expensive potions drop much less often.
  const chestPotion = endlessMode ? rollChestPotion() : null;
  const chestSkill = !chestPotion && endlessMode && possibleChestSkills.length > 0 && Math.random() < 0.35
    ? possibleChestSkills[Math.floor(Math.random() * possibleChestSkills.length)]
    : undefined;

  return {
    playerX: customLevel?.player.x ?? WORLD_WIDTH / 2,
    playerY: customLevel?.player.y ?? WORLD_HEIGHT / 2,
    spawnX: customLevel?.player.x ?? WORLD_WIDTH / 2,
    spawnY: customLevel?.player.y ?? WORLD_HEIGHT / 2,
    driftX: 0,
    driftY: 0,
    hp: customLevel?.player.hp ?? stats.maxHealth,
    angle: 0,
    fireIn: 0,
    hurtIn: 0,
    time: 0,
    invulnerability: 0,
    shake: 0,
    dashIn: 0,
    dashT: 0,
    dashDirX: 1,
    dashDirY: 0,
    enemies,
    bullets: [],
    loot: [],
    chest: {
      x: clamp(WORLD_WIDTH / 2 + Math.cos(chestAngle) * chestDistance, 80, WORLD_WIDTH - 80),
      y: clamp(WORLD_HEIGHT / 2 + Math.sin(chestAngle) * chestDistance, 80, WORLD_HEIGHT - 80),
      xp: 10 + Math.floor(Math.random() * 91),
      money: 10 + Math.floor(Math.random() * 91),
      opened: false,
      openedAt: 0,
      hits: 0,
      flash: 0,
      skillId: chestSkill,
      potionId: chestPotion ?? undefined,
    },
    spikes: [],
    walls: customLevel
      ? customLevel.walls.map((wall) => ({ ...wall, hp: WALL_MAP[wall.type].hp, maxHp: WALL_MAP[wall.type].hp }))
      : [],
    nextSpikeAt: 6,
    particles: [],
    collectedXp: 0,
    collectedMoney: 0,
    clearedAt: null,
    finished: false,
    totalAtStart: enemies.length,
    nextId: 1000 + enemies.length,
    levelBonus: level * 1.2,
  };
}

function makeParticle(x: number, y: number, color: string, size: number, life: number, text?: string): Particle {
  const angle = random(0, Math.PI * 2);
  const speed = text ? 0 : random(40, 230);
  return {
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    life, maxLife: life, color, size, text,
  };
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function polygon(ctx: CanvasRenderingContext2D, sides: number, radius: number, innerRatio = 1) {
  ctx.beginPath();
  const points = innerRatio < 1 ? sides * 2 : sides;
  for (let point = 0; point < points; point += 1) {
    const angle = (point / points) * Math.PI * 2 - Math.PI / 2;
    const distance = innerRatio < 1 && point % 2 === 1 ? radius * innerRatio : radius;
    const px = Math.cos(angle) * distance;
    const py = Math.sin(angle) * distance;
    if (point === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function bodyPath(ctx: CanvasRenderingContext2D, shape: EnemyShape, radius: number) {
  switch (shape) {
    case "triangle": polygon(ctx, 3, radius); break;
    case "square": roundedRect(ctx, -radius * 0.82, -radius * 0.82, radius * 1.64, radius * 1.64, 4); break;
    case "diamond": polygon(ctx, 4, radius); break;
    case "hex": polygon(ctx, 6, radius); break;
    case "circle": ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.closePath(); break;
    case "spike": polygon(ctx, 4, radius, 0.52); break;
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, enemy: Enemy, x: number, y: number, time: number, lang: Lang) {
  const { variant, radius } = enemy;
  const boss = variant.tier === "boss";

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.43;
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.ellipse(3, radius * 0.75, radius * 1.08, radius * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (enemy.enraged) {
    ctx.save();
    ctx.rotate(time * 1.3);
    ctx.strokeStyle = `rgba(255, 91, 58, ${0.5 + Math.sin(time * 7) * 0.28})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, radius + (boss ? 24 : 9), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (boss) {
    ctx.save();
    ctx.rotate(time * 0.55);
    ctx.strokeStyle = `${variant.color}66`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, radius + 14 + Math.sin(time * 2) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let index = 0; index < 6; index += 1) {
      const angle = (index / 6) * Math.PI * 2;
      ctx.fillStyle = variant.color;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * (radius + 14), Math.sin(angle) * (radius + 14), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (variant.tier === "elite") {
    ctx.strokeStyle = `${variant.color}55`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.rotate(enemy.angle + Math.PI / 2);
  ctx.shadowColor = variant.color;
  ctx.shadowBlur = boss ? 26 : variant.tier === "elite" ? 16 : 10;
  ctx.fillStyle = enemy.flash > 0 ? "#fff4ec" : boss ? "#241016" : "#1a1418";
  bodyPath(ctx, variant.shape, radius);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = variant.color;
  ctx.lineWidth = boss ? 2.4 : 1.6;
  ctx.stroke();

  bodyPath(ctx, variant.shape, radius * 0.45);
  ctx.fillStyle = `${variant.color}22`;
  ctx.fill();
  ctx.fillStyle = variant.color;
  ctx.beginPath();
  ctx.arc(radius * 0.16, 0, boss ? 4.2 : 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (boss) {
    ctx.strokeStyle = `rgba(255,255,255,${0.5 + Math.sin(time * 4) * 0.2})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, radius + 22, 0, Math.PI * 2);
    ctx.stroke();
  }

  const barWidth = boss ? 96 : variant.tier === "elite" ? 58 : 42;
  const barY = y - radius - (boss ? 26 : 16);
  ctx.fillStyle = "rgba(4, 8, 12, .86)";
  ctx.fillRect(x - barWidth / 2, barY, barWidth, boss ? 5 : 3.5);
  ctx.fillStyle = variant.color;
  ctx.fillRect(x - barWidth / 2, barY, barWidth * clamp(enemy.hp / enemy.maxHp, 0, 1), boss ? 5 : 3.5);

  if (boss || variant.tier === "elite") {
    ctx.textAlign = "center";
    ctx.font = "600 9px ui-monospace, SFMono-Regular, monospace";
    ctx.fillStyle = variant.color;
    ctx.fillText(`${boss ? "BLACK ICE // " : ""}${enemyName(variant.id, lang)}`, x, barY - 8);
    ctx.font = "500 8px ui-monospace, SFMono-Regular, monospace";
    ctx.globalAlpha = 0.85;
    ctx.fillText(enemySubtitle(variant.id, lang), x, barY + 10);
    ctx.globalAlpha = 1;
  }
}

function drawPlayer(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, nickname: string, time: number, invulnerable: number) {
  const step = Math.sin(time * 13) * 1.7;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = invulnerable > 0 && Math.floor(time * 20) % 2 === 0 ? 0.45 : 1;
  ctx.fillStyle = "rgba(0,0,0,.52)";
  ctx.beginPath();
  ctx.ellipse(1, 15, 17, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#18252a";
  roundedRect(ctx, -12, 2 + step, 9, 17, 4);
  ctx.fill();
  roundedRect(ctx, 4, 2 - step, 9, 17, 4);
  ctx.fill();
  ctx.fillStyle = "#49c6aa";
  roundedRect(ctx, -12, 14 + step, 10, 5, 2);
  ctx.fill();
  roundedRect(ctx, 3, 14 - step, 10, 5, 2);
  ctx.fill();

  ctx.shadowColor = "#69f5d1";
  ctx.shadowBlur = 16;
  ctx.fillStyle = "#153c38";
  roundedRect(ctx, -14, -13, 28, 23, 8);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#77e3c2";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#a5f8d9";
  roundedRect(ctx, 0, -8, 12, 8, 4);
  ctx.fill();
  ctx.fillStyle = "#10221f";
  ctx.fillRect(5, -6, 5, 4);

  ctx.fillStyle = "#24343a";
  roundedRect(ctx, 8, -3, 23, 7, 3);
  ctx.fill();
  ctx.fillStyle = "#8bf5d3";
  ctx.fillRect(24, -1, 8, 3);
  ctx.restore();

  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "600 10px ui-monospace, SFMono-Regular, monospace";
  ctx.fillStyle = "#d9fff3";
  ctx.shadowColor = "#6effd0";
  ctx.shadowBlur = 12;
  ctx.fillText(nickname.toUpperCase(), x, y - 33);
  ctx.restore();
}

function drawChest(ctx: CanvasRenderingContext2D, chest: Chest, x: number, y: number, time: number) {
  if (chest.opened) {
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = "#ffd37a";
    roundedRect(ctx, x - 20, y - 6, 40, 22, 5);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Integrity pips: the chest breaks after exactly 3 hits.
  for (let index = 0; index < 3; index += 1) {
    const pipX = x - 14 + index * 14;
    const pipY = y - 36;
    ctx.save();
    ctx.translate(pipX, pipY);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = index < 3 - chest.hits ? "#ffe2a6" : "rgba(255, 226, 166, .18)";
    ctx.fillRect(-3.4, -3.4, 6.8, 6.8);
    ctx.restore();
  }

  if (chest.flash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, chest.flash * 6);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const pulse = 0.55 + Math.sin(time * 3) * 0.25;
  ctx.save();
  ctx.shadowColor = "#ffcc66";
  ctx.shadowBlur = 24;
  ctx.strokeStyle = `rgba(255, 208, 110, ${pulse})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, 27 + Math.sin(time * 2) * 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.fillStyle = "#3a2817";
  roundedRect(ctx, x - 19, y - 9, 38, 24, 4);
  ctx.fill();
  ctx.strokeStyle = "#ffd37a";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = "#ffd37a";
  roundedRect(ctx, x - 20, y - 18, 40, 11, 4);
  ctx.fill();
  ctx.fillStyle = "#6b4a20";
  ctx.fillRect(x - 20, y - 8, 40, 2);
  ctx.fillStyle = "#fff0bd";
  roundedRect(ctx, x - 3, y + 1, 6, 7, 1.5);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "600 9px ui-monospace, SFMono-Regular, monospace";
  ctx.fillStyle = "#ffe2a6";
  ctx.shadowColor = "#ffcc66";
  ctx.shadowBlur = 10;
  ctx.fillText("СУНДУК", x, y - 28);
  ctx.restore();
}

/** Potion flask drawn as a loot orb and in the inventory rack. */
export function drawPotionFlask(ctx: CanvasRenderingContext2D, id: PotionId, size: number, time: number) {
  const def = POTIONS[id];
  const wobble = Math.sin(time * 3) * size * 0.05;
  ctx.save();
  ctx.translate(0, wobble);
  ctx.shadowColor = def.glow;
  ctx.shadowBlur = size * 0.9;
  // Glass body
  ctx.fillStyle = "rgba(10, 16, 22, .92)";
  roundedRect(ctx, -size * 0.34, -size * 0.18, size * 0.68, size * 0.78, size * 0.2);
  ctx.fill();
  // Coloured liquid
  const liquid = ctx.createLinearGradient(0, size * 0.02, 0, size * 0.58);
  liquid.addColorStop(0, def.color);
  liquid.addColorStop(1, `${def.color}99`);
  ctx.fillStyle = liquid;
  roundedRect(ctx, -size * 0.27, size * 0.02, size * 0.54, size * 0.52, size * 0.15);
  ctx.fill();
  // Neck + cork
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(18, 26, 32, .95)";
  roundedRect(ctx, -size * 0.12, -size * 0.42, size * 0.24, size * 0.28, size * 0.07);
  ctx.fill();
  ctx.strokeStyle = def.color;
  ctx.lineWidth = Math.max(1, size * 0.05);
  ctx.stroke();
  ctx.fillStyle = "#d9c9a6";
  roundedRect(ctx, -size * 0.15, -size * 0.52, size * 0.3, size * 0.13, size * 0.05);
  ctx.fill();
  // Highlight
  ctx.fillStyle = "rgba(255,255,255,.4)";
  roundedRect(ctx, -size * 0.2, size * 0.08, size * 0.09, size * 0.3, size * 0.05);
  ctx.fill();
  ctx.restore();
}

/** Fury-mode anomaly: a spiky circle that must be clicked to death. */
function drawSpike(ctx: CanvasRenderingContext2D, spike: Spike, x: number, y: number, time: number, lang: Lang) {
  const { radius } = spike;
  const pulse = 1 + Math.sin(time * 4 + spike.spin) * 0.07;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spike.spin + time * 0.7);

  // Spikes
  ctx.shadowColor = "rgba(255, 74, 58, .8)";
  ctx.shadowBlur = 22;
  ctx.fillStyle = spike.flash > 0 ? "#ffe3d8" : "#b3271c";
  polygon(ctx, 12, radius * 1.42 * pulse, 0.62);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Body
  ctx.beginPath();
  ctx.arc(0, 0, radius * pulse, 0, Math.PI * 2);
  ctx.closePath();
  const body = ctx.createRadialGradient(0, -radius * 0.2, radius * 0.1, 0, 0, radius);
  body.addColorStop(0, spike.flash > 0 ? "#ffb9a8" : "#7c1710");
  body.addColorStop(1, "#3b0a08");
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = "#ff6850";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Eye
  ctx.rotate(-(spike.spin + time * 0.7));
  ctx.fillStyle = "#ffd9cf";
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 0.34, radius * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2b0705";
  ctx.beginPath();
  ctx.arc(Math.sin(time * 2 + spike.spin) * radius * 0.1, 0, radius * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Clicks left — small red pips above the body
  const pips = spike.maxClicks;
  const pipY = y - radius * 1.9;
  for (let index = 0; index < pips; index += 1) {
    const pipX = x - (pips * 6) / 2 + index * 6;
    ctx.fillStyle = index < spike.clicksLeft ? "#ff8b78" : "rgba(255, 139, 120, .22)";
    ctx.fillRect(pipX, pipY, 4, 4);
  }

  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "600 8px ui-monospace, SFMono-Regular, monospace";
  ctx.fillStyle = "#ffb3a3";
  ctx.fillText(`${t(lang, "spike.name")} · ${t(lang, "spike.clicksLeft", { left: spike.clicksLeft })}`, x, pipY - 7);
  ctx.restore();
}

function drawScene(ctx: CanvasRenderingContext2D, game: CombatState, width: number, height: number, dpr: number, nickname: string, input: InputState, lang: Lang) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#080d11";
  ctx.fillRect(0, 0, width, height);

  const centerX = width / 2;
  const centerY = height / 2;
  const shakeX = game.shake > 0 ? random(-game.shake, game.shake) : 0;
  const shakeY = game.shake > 0 ? random(-game.shake, game.shake) : 0;
  const screenPoint = (x: number, y: number) => ({
    x: centerX + x - game.playerX + shakeX,
    y: centerY + y - game.playerY + shakeY,
  });

  const gridSize = 54;
  const offsetX = ((game.playerX % gridSize) + gridSize) % gridSize;
  const offsetY = ((game.playerY % gridSize) + gridSize) % gridSize;
  if (Q.grid) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(126, 214, 186, 0.16)";
    ctx.beginPath();
    for (let x = -gridSize; x < width + gridSize; x += gridSize) {
      ctx.moveTo(x - offsetX, 0);
      ctx.lineTo(x - offsetX, height);
    }
    for (let y = -gridSize; y < height + gridSize; y += gridSize) {
      ctx.moveTo(0, y - offsetY);
      ctx.lineTo(width, y - offsetY);
    }
    ctx.stroke();
  }

  // Full-screen gradient texture is rebuilt each frame — only worth it on High.
  if (Q.vignette) {
    const floorGlow = ctx.createRadialGradient(centerX, centerY, 20, centerX, centerY, Math.max(width, height) * 0.7);
    floorGlow.addColorStop(0, "rgba(29, 94, 79, 0.1)");
    floorGlow.addColorStop(0.7, "rgba(9, 26, 27, 0.025)");
    floorGlow.addColorStop(1, "rgba(0, 0, 0, 0.3)");
    ctx.fillStyle = floorGlow;
    ctx.fillRect(0, 0, width, height);
  }

  if (Q.grid) {
    for (let index = 0; index < 56; index += 1) {
      const baseX = (index * 173.17 + Math.sin(index * 9.1) * 41) % width;
      const baseY = (index * 89.31 + Math.cos(index * 4.3) * 37) % height;
      const x = (baseX - (game.playerX % width) + width) % width;
      const y = (baseY - (game.playerY % height) + height) % height;
      ctx.fillStyle = index % 5 === 0 ? "rgba(104, 244, 205, .23)" : "rgba(177, 219, 211, .12)";
      ctx.fillRect(x, y, index % 5 === 0 ? 2 : 1, index % 5 === 0 ? 2 : 1);
    }
  }

  if (Q.markers) {
    ctx.strokeStyle = "rgba(126, 214, 186, 0.2)";
    ctx.lineWidth = 1;
    const markerStartX = Math.floor((game.playerX - width) / 120) * 120;
    const markerStartY = Math.floor((game.playerY - height) / 120) * 120;
    for (let markerX = markerStartX; markerX <= game.playerX + width; markerX += 120) {
      for (let markerY = markerStartY; markerY <= game.playerY + height; markerY += 120) {
        const marker = screenPoint(markerX, markerY);
        ctx.beginPath();
        ctx.moveTo(marker.x - 6, marker.y);
        ctx.lineTo(marker.x + 6, marker.y);
        ctx.moveTo(marker.x, marker.y - 6);
        ctx.lineTo(marker.x, marker.y + 6);
        ctx.stroke();
      }
    }
  }

  // Golden guide from the entry point to the spawned chest.
  const chestPoint = screenPoint(game.chest.x, game.chest.y);
  const spawnPoint = screenPoint(game.spawnX, game.spawnY);
  if (!game.chest.opened) {
    ctx.save();
    ctx.strokeStyle = "rgba(255, 204, 102, .38)";
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 9]);
    ctx.lineDashOffset = -game.time * 22;
    ctx.shadowColor = "#ffd37a";
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.moveTo(spawnPoint.x, spawnPoint.y);
    ctx.lineTo(chestPoint.x, chestPoint.y);
    ctx.stroke();
    ctx.restore();

    // Trail beacons along the golden path — the chest is far, follow the dots.
    const pathLength = Math.hypot(chestPoint.x - spawnPoint.x, chestPoint.y - spawnPoint.y);
    const beaconCount = Math.max(1, Math.floor(pathLength / 110));
    ctx.save();
    for (let index = 1; index <= beaconCount; index += 1) {
      const mix = index / (beaconCount + 1);
      const dotX = spawnPoint.x + (chestPoint.x - spawnPoint.x) * mix;
      const dotY = spawnPoint.y + (chestPoint.y - spawnPoint.y) * mix;
      const glow = 0.3 + Math.sin(game.time * 3 + index * 1.7) * 0.18;
      ctx.fillStyle = `rgba(255, 215, 124, ${glow})`;
      ctx.shadowColor = "#ffd37a";
      ctx.shadowBlur = 7;
      ctx.beginPath();
      ctx.arc(dotX, dotY, 2.6, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    const beacon = ctx.createRadialGradient(chestPoint.x, chestPoint.y, 2, chestPoint.x, chestPoint.y, 60);
    beacon.addColorStop(0, "rgba(255, 215, 124, .24)");
    beacon.addColorStop(1, "rgba(255, 215, 124, 0)");
    ctx.fillStyle = beacon;
    ctx.fillRect(chestPoint.x - 60, chestPoint.y - 60, 120, 120);
    ctx.restore();
  }
  if (chestPoint.x > -80 && chestPoint.x < width + 80 && chestPoint.y > -80 && chestPoint.y < height + 80) {
    drawChest(ctx, game.chest, chestPoint.x, chestPoint.y, game.time);
  } else if (!game.chest.opened) {
    const angle = Math.atan2(chestPoint.y - centerY, chestPoint.x - centerX);
    const edgeX = centerX + Math.cos(angle) * Math.min(width, height) * 0.38;
    const edgeY = centerY + Math.sin(angle) * Math.min(width, height) * 0.38;
    ctx.save();
    ctx.translate(edgeX, edgeY);
    ctx.rotate(angle);
    ctx.fillStyle = "#ffd37a";
    ctx.shadowColor = "#ffcc66";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  for (const drop of game.loot) {
    const position = screenPoint(drop.x, drop.y);
    const bob = Math.sin(game.time * 4 + drop.phase) * 3;
    ctx.save();
    ctx.translate(position.x, position.y + bob);
    if (drop.kind === "xp") {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "rgba(124, 255, 224, .17)";
      ctx.fillRect(-9, -9, 18, 18);
      ctx.strokeStyle = "#8dffe1";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-5, -5, 10, 10);
      ctx.shadowColor = "#75ffdf";
      ctx.shadowBlur = 12;
      ctx.fillStyle = "#d8fff6";
      ctx.fillRect(-2.5, -2.5, 5, 5);
    } else if (drop.kind === "skill" && drop.skillId) {
      const skill = SKILL_MAP[drop.skillId];
      const glyph = skill ? GLYPHS[skill.icon] : null;
      ctx.save();
      if (Q.level === "high") ctx.rotate(Math.sin(game.time * 1.7 + drop.phase) * 0.12);
      ctx.shadowColor = "#e7a3ff";
      ctx.shadowBlur = 17;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(13, -8);
      ctx.lineTo(13, 8);
      ctx.lineTo(0, 15);
      ctx.lineTo(-13, 8);
      ctx.lineTo(-13, -8);
      ctx.closePath();
      ctx.fillStyle = "rgba(80, 30, 105, .92)";
      ctx.fill();
      ctx.strokeStyle = "#e7a3ff";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.shadowBlur = 0;
      if (glyph) {
        ctx.save();
        ctx.translate(-8.5, -8.5);
        ctx.scale(0.72, 0.72);
        ctx.strokeStyle = "#fff0ff";
        ctx.fillStyle = "rgba(255, 240, 255, .14)";
        ctx.lineWidth = 1.8;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (const path of glyph.paths) ctx.stroke(new Path2D(path));
        for (const [cx, cy, radius] of glyph.circles) {
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    } else if (drop.kind === "potion" && drop.potionId) {
      drawPotionFlask(ctx, drop.potionId, 30, game.time);
    } else {
      ctx.shadowColor = "#ffd16a";
      ctx.shadowBlur = 10;
      ctx.fillStyle = "#ffd16a";
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#98702a";
      ctx.font = "700 7px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText("$", 0, 2.5);
    }
    ctx.restore();
  }

  // Deployed cover walls: slab + health bar.
  for (const wall of game.walls) {
    const position = screenPoint(wall.x, wall.y);
    if (position.x < -160 || position.x > width + 160 || position.y < -160 || position.y > height + 160) continue;
    const def = WALL_MAP[wall.type];
    const ratio = Math.max(0, wall.hp / wall.maxHp);
    ctx.save();
    ctx.translate(position.x, position.y);
    ctx.fillStyle = "rgba(6, 12, 14, .78)";
    ctx.fillRect(-wall.w / 2 - 2, -wall.h / 2 - 2, wall.w + 4, wall.h + 4);
    ctx.fillStyle = def.color;
    ctx.globalAlpha = 0.2 + ratio * 0.32;
    ctx.fillRect(-wall.w / 2, -wall.h / 2, wall.w, wall.h);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2;
    ctx.strokeRect(-wall.w / 2, -wall.h / 2, wall.w, wall.h);
    // Slab seams.
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    const seams = wall.w > wall.h ? wall.w : wall.h;
    for (let s = -seams / 2 + 24; s < seams / 2; s += 30) {
      ctx.beginPath();
      if (wall.w > wall.h) {
        ctx.moveTo(s, -wall.h / 2);
        ctx.lineTo(s, wall.h / 2);
      } else {
        ctx.moveTo(-wall.w / 2, s);
        ctx.lineTo(wall.w / 2, s);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // HP bar above the slab.
    const barW = Math.max(wall.w, 40);
    ctx.fillStyle = "rgba(0, 0, 0, .55)";
    ctx.fillRect(-barW / 2, -wall.h / 2 - 9, barW, 4);
    ctx.fillStyle = ratio > 0.45 ? def.color : "#ff6875";
    ctx.fillRect(-barW / 2, -wall.h / 2 - 9, barW * ratio, 4);
    ctx.restore();
  }

  for (const enemy of game.enemies) {
    const position = screenPoint(enemy.x, enemy.y);
    if (position.x < -120 || position.x > width + 120 || position.y < -120 || position.y > height + 120) continue;
    drawEnemy(ctx, enemy, position.x, position.y, game.time, lang);
  }

  for (const spike of game.spikes) {
    const position = screenPoint(spike.x, spike.y);
    drawSpike(ctx, spike, position.x, position.y, game.time, lang);
  }

  for (const bullet of game.bullets) {
    const position = screenPoint(bullet.x, bullet.y);
    ctx.save();
    ctx.strokeStyle = bullet.color;
    ctx.globalAlpha = Q.trail ? 0.38 : 1;
    ctx.lineWidth = bullet.hostile ? 2 : 3;
    if (Q.trail) {
      ctx.beginPath();
      ctx.moveTo(position.x - bullet.vx * 0.035, position.y - bullet.vy * 0.035);
      ctx.lineTo(position.x, position.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.shadowColor = bullet.color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = bullet.color;
    ctx.beginPath();
    ctx.arc(position.x, position.y, bullet.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const particle of game.particles) {
    const position = screenPoint(particle.x, particle.y);
    const alpha = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.color;
    if (particle.text) {
      ctx.font = "600 12px ui-monospace, SFMono-Regular, monospace";
      ctx.textAlign = "center";
      ctx.fillText(particle.text, position.x, position.y);
    } else {
      ctx.shadowColor = particle.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(position.x, position.y, particle.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const playerX = centerX + shakeX + game.driftX;
  const playerY = centerY + shakeY + game.driftY;

  if (game.dashT > 0) {
    const dashAngle = Math.atan2(game.dashDirY, game.dashDirX);
    ctx.save();
    ctx.translate(playerX, playerY);
    ctx.rotate(dashAngle);
    // Motion trail
    for (let index = 1; index <= 5; index += 1) {
      ctx.globalAlpha = 0.16 - index * 0.025;
      ctx.fillStyle = "#9dffe6";
      ctx.beginPath();
      ctx.ellipse(-index * 16, 0, 18 - index, 8 - index * 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // The knife drawn while sliding
    ctx.shadowColor = "#9dffe6";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#10231f";
    ctx.fillRect(10, -2.4, 7, 5);
    ctx.fillStyle = "#eafff7";
    roundedRect(ctx, 16, -2.2, 34, 4.4, 2);
    ctx.fill();
    ctx.strokeStyle = "#8dffe1";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#8dffe1";
    ctx.fillRect(44, -3.4, 3, 6.8);
    ctx.restore();
  }

  drawPlayer(ctx, playerX, playerY, game.angle, nickname, game.time, game.invulnerability);

  const reticleX = input.mouseX;
  const reticleY = input.mouseY;
  ctx.save();
  ctx.strokeStyle = input.firing ? "#f4ffdc" : "rgba(154, 255, 221, .9)";
  ctx.lineWidth = 1;
  ctx.shadowColor = "#69f5d1";
  ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.arc(reticleX, reticleY, input.firing ? 10 : 13, 0, Math.PI * 2);
  ctx.moveTo(reticleX - 21, reticleY);
  ctx.lineTo(reticleX - 7, reticleY);
  ctx.moveTo(reticleX + 7, reticleY);
  ctx.lineTo(reticleX + 21, reticleY);
  ctx.moveTo(reticleX, reticleY - 21);
  ctx.lineTo(reticleX, reticleY - 7);
  ctx.moveTo(reticleX, reticleY + 7);
  ctx.lineTo(reticleX, reticleY + 21);
  ctx.stroke();
  ctx.restore();

  if (Q.vignette) {
    const vignette = ctx.createRadialGradient(centerX, centerY, Math.min(width, height) * 0.25, centerX, centerY, Math.max(width, height) * 0.78);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(1,4,7,.54)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }
}

function fireEnemyVolley(game: CombatState, enemy: Enemy, targetX: number, targetY: number) {
  const { variant } = enemy;
  const baseAngle = Math.atan2(targetY - enemy.y, targetX - enemy.x);
  const bullets: { angle: number; speed?: number }[] = [];

  switch (variant.pattern) {
    case "single": bullets.push({ angle: baseAngle }); break;
    case "double": bullets.push({ angle: baseAngle - 0.09 }, { angle: baseAngle + 0.09 }); break;
    case "fan": bullets.push({ angle: baseAngle - 0.2 }, { angle: baseAngle }, { angle: baseAngle + 0.2 }); break;
    case "radial":
      for (let index = 0; index < 8; index += 1) bullets.push({ angle: baseAngle + (index / 8) * Math.PI * 2 });
      break;
    case "spiral":
      enemy.spiral += 0.55;
      for (let index = 0; index < 3; index += 1) bullets.push({ angle: enemy.spiral + (index / 3) * Math.PI * 2 });
      break;
    case "homing":
      bullets.push({ angle: baseAngle - 0.22, speed: 175 }, { angle: baseAngle + 0.22, speed: 175 });
      break;
    case "none": return;
  }

  const homing = variant.pattern === "homing";
  const speed = variant.tier === "boss" ? variant.bulletSpeed + 15 : variant.bulletSpeed;
  for (const shot of bullets) {
    game.bullets.push({
      x: enemy.x + Math.cos(shot.angle) * (enemy.radius + 7),
      y: enemy.y + Math.sin(shot.angle) * (enemy.radius + 7),
      vx: Math.cos(shot.angle) * (shot.speed ?? speed),
      vy: Math.sin(shot.angle) * (shot.speed ?? speed),
      life: homing ? 4.2 : 3,
      damage: homing ? Math.round(enemy.damage * 1.3) : enemy.damage,
      hostile: true,
      radius: homing ? 5.6 : variant.tier === "boss" ? 4.4 : variant.tier === "elite" ? 3.6 : 3,
      pierce: 0,
      crit: false,
      color: homing ? "#ff9fe4" : variant.color,
      homing,
    });
  }
}

function dropLoot(game: CombatState, enemy: Enemy) {
  const bossBonus = enemy.variant.tier === "boss" ? 45 : 0;
  const xpAmount = Math.max(4, Math.round((6 + enemy.variant.xp + bossBonus + game.levelBonus) * (0.9 + Math.random() * 0.35)));
  const shards = enemy.variant.tier === "boss" ? 5 : 1;
  for (let index = 0; index < shards; index += 1) {
    game.loot.push({
      id: game.nextId++,
      kind: "xp",
      amount: Math.max(2, Math.round(xpAmount / shards)),
      x: enemy.x + random(-14, 14),
      y: enemy.y + random(-14, 14),
      vx: random(-120, 120),
      vy: random(-120, 120),
      life: 30,
      phase: random(0, Math.PI * 2),
    });
  }
  if (Math.random() < 0.55 || enemy.variant.tier !== "normal") {
    game.loot.push({
      id: game.nextId++,
      kind: "money",
      amount: Math.max(2, Math.round((3 + enemy.variant.damage) * (enemy.variant.tier === "boss" ? 3 : 1))),
      x: enemy.x + random(-10, 10),
      y: enemy.y + random(-10, 10),
      vx: random(-100, 100),
      vy: random(-100, 100),
      life: 30,
      phase: random(0, Math.PI * 2),
    });
  }
}

function spawnSummon(game: CombatState, boss: Enemy) {
  const variant = NORMAL_VARIANTS.find((entry) => entry.id === boss.variant.summon) ?? NORMAL_VARIANTS[0];
  const scaled = scaleEnemy(variant, boss.variant.minLevel, false);
  game.enemies.push({
    ...scaled,
    id: game.nextId++,
    x: boss.x + random(-40, 40),
    y: boss.y + random(-40, 40),
    phase: random(0, Math.PI * 2),
  });
  game.particles.push(makeParticle(boss.x, boss.y, boss.variant.color, 3, 0.6, "ПРИЗЫВ"));
}

/** Escort wave summoned by the strongest bosses while they fight. */
function fireWave(game: CombatState, boss: Enemy, count: number) {
  const level = Math.max(1, boss.variant.minLevel);
  for (let index = 0; index < count; index += 1) {
    const variant = NORMAL_VARIANTS[Math.floor(Math.random() * NORMAL_VARIANTS.length)];
    const scaled = scaleEnemy(variant, level, false);
    const angle = (index / count) * Math.PI * 2 + random(0, 1);
    game.enemies.push({
      ...scaled,
      id: game.nextId++,
      x: clamp(boss.x + Math.cos(angle) * 70, 90, WORLD_WIDTH - 90),
      y: clamp(boss.y + Math.sin(angle) * 70, 90, WORLD_HEIGHT - 90),
      phase: random(0, Math.PI * 2),
    });
  }
  game.particles.push(makeParticle(boss.x, boss.y, boss.variant.color, 1, 2.2, "ВОЛНА ПОДКРЕПЛЕНИЙ"));
}

/** Spill a chest reward as collectible XP / money orbs (same icons as enemy drops). */
function spillOrbs(game: CombatState, kind: "xp" | "money", total: number) {
  const pieces = total >= 60 ? 3 : 2;
  let remaining = total;
  for (let index = 0; index < pieces; index += 1) {
    const share = index === pieces - 1 ? remaining : Math.max(1, Math.round(total / pieces));
    remaining -= share;
    game.loot.push({
      id: game.nextId++,
      kind,
      amount: share,
      x: game.chest.x,
      y: game.chest.y,
      vx: random(-150, 150),
      vy: random(-150, 150),
      life: 30,
      phase: random(0, Math.PI * 2),
    });
  }
}

function openChest(game: CombatState) {
  if (game.chest.opened) return;
  game.chest.opened = true;
  game.chest.openedAt = game.time;
  // Contents are physical orbs: XP and money are collected by walking over them.
  spillOrbs(game, "xp", game.chest.xp);
  spillOrbs(game, "money", game.chest.money);
  if (game.chest.skillId) {
    game.loot.push({
      id: game.nextId++,
      kind: "skill",
      amount: 0,
      skillId: game.chest.skillId,
      x: game.chest.x,
      y: game.chest.y - 16,
      vx: random(-80, 80),
      vy: -random(120, 220),
      life: 35,
      phase: random(0, Math.PI * 2),
    });
  }
  if (game.chest.potionId) {
    game.loot.push({
      id: game.nextId++,
      kind: "potion",
      amount: 0,
      potionId: game.chest.potionId,
      x: game.chest.x,
      y: game.chest.y - 16,
      vx: random(-80, 80),
      vy: -random(120, 220),
      life: 35,
      phase: random(0, Math.PI * 2),
    });
    game.particles.push(makeParticle(game.chest.x, game.chest.y - 52, POTIONS[game.chest.potionId].color, 1, 2.2, "ЗЕЛЬЕ В СУНДУКЕ"));
  }
  game.particles.push(makeParticle(game.chest.x, game.chest.y - 30, "#ffe2a6", 1, 2.4, `СУНДУК: +${game.chest.xp} XP / +$${game.chest.money}`));
}

function strikeChest(game: CombatState) {
  const chest = game.chest;
  if (chest.opened) return;
  chest.hits += 1;
  chest.flash = 0.16;
  if (chest.hits >= 3) {
    openChest(game);
  } else {
    game.particles.push(makeParticle(chest.x, chest.y - 24, "#ffe2a6", 1, 0.7, `${3 - chest.hits} ХИТА ДО СЛОМА`));
  }
}

/** Live quality settings for the render helpers (one arena is active at a time). */
let Q: GraphicsConfig = graphicsConfig("high");

export default function Arena({ target, nickname, stats, reward, level, xp, xpRequired, lang, graphics, ownedSkills, endlessMode = false, potions, potionSlots = 0, potionEffects, onPotionUse, walls, onWallUse, customLevel, onPotionPickup, onSkillPickup, onSkillNotice, onGameEvent, onFinish, onAbandon, onMenu, cipherTimeMs = 0 }: ArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<InputState>({ keys: new Set(), pointerKeys: new Set(), mouseX: 0, mouseY: 0, firing: false, dashQueued: false, autoAim: false, moveX: 0, moveY: 0, wallQueued: null });
  const statsRef = useRef(stats);
  statsRef.current = stats;
  const effectsRef = useRef<PotionEffects>(potionEffects ?? { strength: 0, speed: 0, regen: 0 });
  effectsRef.current = potionEffects ?? { strength: 0, speed: 0, regen: 0 };
  const potionsRef = useRef(potions);
  potionsRef.current = potions;
  const wallsRef = useRef(walls);
  wallsRef.current = walls;
  const wallUseRef = useRef(onWallUse);
  wallUseRef.current = onWallUse;
  const endlessRef = useRef(endlessMode);
  endlessRef.current = endlessMode;
  const customLevelRef = useRef(customLevel);
  customLevelRef.current = customLevel;
  const potionUseRef = useRef(onPotionUse);
  potionUseRef.current = onPotionUse;
  const potionPickupRef = useRef(onPotionPickup);
  potionPickupRef.current = onPotionPickup;
  const gameEventRef = useRef(onGameEvent);
  gameEventRef.current = onGameEvent;
  const potionSlotsRef = useRef(potionSlots);
  potionSlotsRef.current = potionSlots;
  const drinkLockRef = useRef(false);
  const [drinkFx, setDrinkFx] = useState<{ id: PotionId; key: number } | null>(null);
  // Touch devices get the fire button (auto-aim) in addition to the D-pad.
  const [touchUI] = useState(() => typeof window !== "undefined"
    && (window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0));

  /** Slot click / hotkey: play the drink animation first, then the effect lands. */
  function drinkPotion(index: number) {
    const belt = potionsRef.current ?? [];
    const id = belt[index];
    if (!id || drinkLockRef.current) return;
    drinkLockRef.current = true;
    setDrinkFx({ id, key: Date.now() });
    potionUseRef.current?.(index);
    gameEventRef.current?.("potionDrunk");
    window.setTimeout(() => {
      drinkLockRef.current = false;
      setDrinkFx(null);
    }, DRINK_ANIM_MS);
  }
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const skillPickupRef = useRef(onSkillPickup);
  skillPickupRef.current = onSkillPickup;
  const skillNoticeRef = useRef(onSkillNotice);
  skillNoticeRef.current = onSkillNotice;
  const ownedSkillsRef = useRef(ownedSkills);
  ownedSkillsRef.current = ownedSkills;
  const spoilsRef = useRef<Spoils>({ xp: 0, money: 0 });
  const durationRef = useRef(0);
  const [result, setResult] = useState<boolean | null>(null);
  const [spoils, setSpoils] = useState<Spoils>({ xp: 0, money: 0 });
  const [skillNotice, setSkillNotice] = useState<SkillPickupNotice | null>(null);
  useEffect(() => {
    if (!skillNotice) return;
    const timeout = window.setTimeout(() => setSkillNotice(null), 5400);
    return () => window.clearTimeout(timeout);
  }, [skillNotice]);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [popups, setPopups] = useState<PopupWindow[]>([]);
  const popupsRef = useRef<PopupWindow[]>([]);
  const popupSeq = useRef(1);
  const nextPopupAt = useRef(2.5);
  const [hud, setHud] = useState<HudState>({
    hp: stats.maxHealth,
    enemies: 0,
    elapsed: 0,
    x: WORLD_WIDTH / 2,
    y: WORLD_HEIGHT / 2,
    pressed: "",
    collectedXp: 0,
    collectedMoney: 0,
    countdown: null,
    chestOpened: false,
    chestDistance: 0,
    chestHits: 0,
    totalEnemies: target.enemyCount,
    dashIn: 0,
    spikes: 0,
  });

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) inputRef.current.firing = false;
  }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;

    const input = inputRef.current;
    input.keys.clear();
    input.pointerKeys.clear();
    input.firing = false;
    input.moveX = 0;
    input.moveY = 0;
    Q = graphicsConfig(graphics);

    // Scale every canvas glow in one place: at 0 strength shadows cost nothing.
    Object.defineProperty(ctx, "shadowBlur", {
      configurable: true,
      get() { return this.__blur ?? 0; },
      set(value: number) { this.__blur = value * Q.shadowStrength; },
    });

    const game = spawnCombat(target, statsRef.current, ownedSkillsRef.current, endlessMode, customLevelRef.current);
    /** Endless level 16+: the red sector with spike anomalies. */
    const furyMode = endlessMode && target.level > 15;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let frame = 0;
    let previousTime = performance.now();
    let lastHud = 0;
    let resultReported = false;

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      width = Math.max(1, bounds.width);
      height = Math.max(1, bounds.height);
      dpr = Math.min(window.devicePixelRatio || 1, Q.dprCap);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      input.mouseX = width / 2;
      input.mouseY = height / 2;
    };

    const pointerMove = (event: MouseEvent) => {
      const bounds = canvas.getBoundingClientRect();
      input.mouseX = event.clientX - bounds.left;
      input.mouseY = event.clientY - bounds.top;
    };
    const pointerDown = (event: MouseEvent) => {
      if (event.button !== 0) return;
      input.firing = true;
      pointerMove(event);
      // Fury anomalies swallow clicks: 5–10 hits burst one.
      const worldX = game.playerX + (input.mouseX - width / 2);
      const worldY = game.playerY + (input.mouseY - height / 2);
      for (const spike of game.spikes) {
        if (spike.clicksLeft <= 0) continue;
        if (Math.hypot(spike.x - worldX, spike.y - worldY) < spike.radius * 1.55) {
          spike.clicksLeft -= 1;
          spike.flash = 0.16;
          game.particles.push(makeParticle(spike.x, spike.y - spike.radius * 1.7, "#ff8b78", 1, 0.6, `×${spike.clicksLeft}`));
          if (spike.clicksLeft <= 0) {
            addExplosion(spike.x, spike.y, "#ff6850", 30, 1.15);
            game.particles.push(makeParticle(spike.x, spike.y - 30, "#ffb3a3", 1, 1.4, t(lang, "spike.name")));
            gameEventRef.current?.("spikeKilled");
          }
          break;
        }
      }
    };
    const pointerUp = () => { input.firing = false; };
    const contextMenu = (event: MouseEvent) => event.preventDefault();
    const keyDown = (event: KeyboardEvent) => {
      const direction = movementDirection(event);
      if (direction) {
        event.preventDefault();
        event.stopPropagation();
        input.keys.add(direction);
        return;
      }
      if (event.code === "Space" || event.code === "ShiftLeft" || event.code === "KeyE") {
        event.preventDefault();
        event.stopPropagation();
        if (!pausedRef.current) input.dashQueued = true;
        return;
      }
      if (event.code === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setPaused((current) => !current);
        return;
      }
      // Wall deploy hotkeys: Z / X / C drop light / shield / steel cover.
      if (event.code === "KeyZ" || event.code === "KeyX" || event.code === "KeyC") {
        event.preventDefault();
        event.stopPropagation();
        if (!pausedRef.current) {
          input.wallQueued = event.code === "KeyZ" ? "light" : event.code === "KeyX" ? "shield" : "steel";
        }
        return;
      }
      // Potion belt hotkeys: 1…n drinks the matching inventory slot.
      const digit = /^Digit([1-9])$/.exec(event.code);
      if (digit) {
        const index = Number(digit[1]) - 1;
        const belt = potionsRef.current ?? [];
        if (index < (potionSlotsRef.current || 0) && belt[index] && !pausedRef.current && !game.finished && !drinkLockRef.current) {
          event.preventDefault();
          event.stopPropagation();
          drinkPotion(index);
        }
      }
    };
    const keyUp = (event: KeyboardEvent) => {
      const direction = movementDirection(event);
      if (direction) input.keys.delete(direction);
    };
    const releaseKeys = () => { input.keys.clear(); input.pointerKeys.clear(); input.firing = false; input.autoAim = false; input.moveX = 0; input.moveY = 0; };

    const addExplosion = (x: number, y: number, color: string, amount: number, scale = 1) => {
      const count = Math.max(1, Math.round(amount * Q.particles));
      for (let index = 0; index < count; index += 1) {
        const particle = makeParticle(x, y, color, random(1.5, 4.2) * scale, random(0.24, 0.68));
        particle.vx *= scale;
        particle.vy *= scale;
        game.particles.push(particle);
      }
    };

    const finish = (won: boolean) => {
      if (resultReported) return;
      resultReported = true;
      game.finished = true;
      // A won node never loses an ability from a chest: any shard still on the floor is secured.
      if (won) {
        for (const drop of game.loot) {
          if (drop.kind === "potion" && drop.potionId) {
            potionPickupRef.current?.(drop.potionId);
            skillNoticeRef.current?.({ id: drop.potionId, name: t(lang, `potion.${drop.potionId}`), detail: t(lang, `potion.${drop.potionId}Desc`) });
          }
          if (drop.kind === "skill" && drop.skillId) {
            const skill = SKILL_MAP[drop.skillId];
            if (!skill) continue;
            skillPickupRef.current?.(skill.id);
            skillNoticeRef.current?.({ id: skill.id, name: skillName(skill.id, lang), detail: skillDetail(skill.id, lang) });
          }
        }
      }
      durationRef.current = Math.max(0, Math.round(cipherTimeMs)) + Math.round(game.time * 1000);
      spoilsRef.current = { xp: game.collectedXp, money: game.collectedMoney };
      setSpoils({ xp: game.collectedXp, money: game.collectedMoney });
      setResult(won);
    };

    const collectLoot = () => {
      const magnetBase = statsRef.current.magnetRadius * (game.clearedAt !== null ? 2.5 : 1);
      for (const drop of game.loot) {
        const distance = Math.hypot(drop.x - game.playerX, drop.y - game.playerY);
        const magnetRadius = magnetBase;
        if (distance < magnetRadius) {
          const pull = distance < 32 ? 9 : (1 - distance / magnetRadius) * 3.2;
          drop.vx += ((game.playerX - drop.x) / Math.max(distance, 1)) * pull * 46;
          drop.vy += ((game.playerY - drop.y) / Math.max(distance, 1)) * pull * 46;
          drop.vx *= 0.94;
          drop.vy *= 0.94;
        }
        if (distance < 27) {
          drop.life = 0;
          if (drop.kind === "xp") {
            game.collectedXp += drop.amount;
            game.particles.push(makeParticle(game.playerX, game.playerY - 18, "#8dffe1", 1, 0.8, `+${drop.amount} XP`));
          } else if (drop.kind === "money") {
            game.collectedMoney += drop.amount;
            game.particles.push(makeParticle(game.playerX, game.playerY - 18, "#ffd16a", 1, 0.8, `+$${drop.amount}`));
          } else if (drop.kind === "potion" && drop.potionId) {
            const potionName = t(lang, `potion.${drop.potionId}`);
            potionPickupRef.current?.(drop.potionId);
            game.particles.push(makeParticle(game.playerX, game.playerY - 24, POTIONS[drop.potionId].color, 1, 1.8, `${t(lang, "inv.potionPicked", { name: potionName })}`));
            setSkillNotice({ id: drop.potionId, name: potionName, detail: t(lang, `potion.${drop.potionId}Desc`) });
          } else if (drop.skillId) {
            const skill = SKILL_MAP[drop.skillId];
            if (skill) {
              const notice = { id: skill.id, name: skillName(skill.id, lang), detail: skillDetail(skill.id, lang) };
              skillPickupRef.current?.(skill.id);
              skillNoticeRef.current?.(notice);
              setSkillNotice(notice);
              game.particles.push(makeParticle(game.playerX, game.playerY - 24, "#e7a3ff", 1, 1.8, `НАВЫК: ${skillName(skill.id, lang)}`));
            }
          }
        }
      }
      game.loot = game.loot.filter((drop) => drop.life > 0);
    };

    const tick = (now: number) => {
      // No frame cap: lower presets do less work per frame, so FPS rises.
      const dt = Math.min(0.034, Math.max(0, (now - previousTime) / 1000));
      previousTime = now;

      if (!game.finished && !pausedRef.current) {
        game.time += dt;
        game.fireIn = Math.max(0, game.fireIn - dt);
        game.invulnerability = Math.max(0, game.invulnerability - dt);
        game.shake = Math.max(0, game.shake - dt * 13);
        game.hurtIn = Math.max(0, game.hurtIn - dt);
        const liveStats = statsRef.current;
        const potionEff = effectsRef.current;
        const damageMult = potionEff.strength > 0 ? 1.5 : 1;
        const speedMult = potionEff.speed > 0 ? 1.5 : 1;
        const bonusRegen = potionEff.regen > 0 ? 5 : 0;
        const held = (direction: MoveDir) => input.keys.has(direction) || input.pointerKeys.has(direction);
        let moveX = Number(held("right")) - Number(held("left"));
        let moveY = Number(held("down")) - Number(held("up"));
        if (Math.abs(input.moveX) > 0.01 || Math.abs(input.moveY) > 0.01) {
          moveX = input.moveX;
          moveY = input.moveY;
        }
        const moveLength = Math.hypot(moveX, moveY);
        game.dashIn = Math.max(0, game.dashIn - dt);

        if (input.dashQueued) {
          input.dashQueued = false;
          if (liveStats.dashUnlocked && game.dashIn <= 0 && game.dashT <= 0) {
            let dirX = moveX;
            let dirY = moveY;
            if (Math.hypot(dirX, dirY) < 0.1) {
              dirX = Math.cos(game.angle);
              dirY = Math.sin(game.angle);
            }
            const dirLength = Math.hypot(dirX, dirY) || 1;
            game.dashDirX = dirX / dirLength;
            game.dashDirY = dirY / dirLength;
            game.dashT = 0.16;
            game.dashIn = liveStats.dashCooldown;
            game.invulnerability = Math.max(game.invulnerability, 0.3);
            for (const enemy of game.enemies) enemy.knifeHit = false;
            addExplosion(game.playerX, game.playerY, "#9dffe6", 10, 0.6);
          }
        }

        // Wall deploy request (Z/X/C or the wall buttons). Cover never appears
        // in endless mode; every slab consumes one bought charge except inside
        // the editor sandbox where walls are free for testing.
        if (input.wallQueued) {
          const wallId = input.wallQueued;
          input.wallQueued = null;
          const sandbox = !!customLevelRef.current;
          const owned = wallsRef.current?.[wallId] ?? 0;
          if (!endlessRef.current && (sandbox || owned > 0) && !game.finished) {
            const def = WALL_MAP[wallId];
            const spot = wallPlacement(game.playerX, game.playerY, game.angle, wallId, WORLD_WIDTH, WORLD_HEIGHT);
            game.walls.push({ ...spot, hp: def.hp, maxHp: def.hp, type: wallId });
            if (!sandbox) wallUseRef.current?.(wallId);
            addExplosion(spot.x, spot.y, def.color, 8, 0.5);
          }
        }

        if (game.dashT > 0) {
          game.dashT = Math.max(0, game.dashT - dt);
          const dashSpeed = liveStats.dashDistance / 0.16;
          game.playerX = clamp(game.playerX + game.dashDirX * dashSpeed * dt, 55, WORLD_WIDTH - 55);
          game.playerY = clamp(game.playerY + game.dashDirY * dashSpeed * dt, 55, WORLD_HEIGHT - 55);
          game.driftX = game.dashDirX * 20;
          game.driftY = game.dashDirY * 20;
        } else if (moveLength > 0) {
          game.playerX = clamp(game.playerX + (moveX / moveLength) * liveStats.moveSpeed * speedMult * dt, 55, WORLD_WIDTH - 55);
          game.playerY = clamp(game.playerY + (moveY / moveLength) * liveStats.moveSpeed * speedMult * dt, 55, WORLD_HEIGHT - 55);
        }
        if (game.dashT <= 0) {
          const driftBlend = Math.min(1, dt * 12);
          game.driftX += ((moveLength > 0 ? (moveX / moveLength) * 20 : 0) - game.driftX) * driftBlend;
          game.driftY += ((moveLength > 0 ? (moveY / moveLength) * 20 : 0) - game.driftY) * driftBlend;
        }
        if (input.autoAim && game.enemies.length > 0) {
          // Touch fire button: track the nearest enemy for the player.
          let aimTarget = game.enemies[0];
          let aimDist = Math.hypot(aimTarget.x - game.playerX, aimTarget.y - game.playerY);
          for (const enemy of game.enemies) {
            const dist = Math.hypot(enemy.x - game.playerX, enemy.y - game.playerY);
            if (dist < aimDist) { aimDist = dist; aimTarget = enemy; }
          }
          game.angle = Math.atan2(aimTarget.y - game.playerY, aimTarget.x - game.playerX);
          input.mouseX = width / 2 + Math.cos(game.angle) * 260;
          input.mouseY = height / 2 + Math.sin(game.angle) * 260;
        } else {
          game.angle = Math.atan2(input.mouseY - height / 2, input.mouseX - width / 2);
        }

        if (input.firing && game.fireIn <= 0) {
          const barrels = liveStats.multishot;
          const spreadStep = 0.085;
          const baseSpread = -(barrels - 1) * spreadStep * 0.5;
          for (let barrel = 0; barrel < barrels; barrel += 1) {
            const shotAngle = game.angle + baseSpread + barrel * spreadStep;
            const crit = Math.random() < liveStats.critChance;
            game.bullets.push({
              x: game.playerX + Math.cos(game.angle) * 30,
              y: game.playerY + Math.sin(game.angle) * 30,
              vx: Math.cos(shotAngle) * liveStats.bulletSpeed,
              vy: Math.sin(shotAngle) * liveStats.bulletSpeed,
              life: 1.1,
              damage: liveStats.damage * damageMult * (crit ? liveStats.critMultiplier : 1),
              hostile: false,
              radius: crit ? 4.4 : 3.5,
              pierce: liveStats.pierce,
              crit,
              color: crit ? "#ffe9a8" : "#82ffdc",
            });
          }
          game.particles.push(makeParticle(game.playerX + Math.cos(game.angle) * 28, game.playerY + Math.sin(game.angle) * 28, "#a9ffe1", 2.5, 0.13));
          game.fireIn = liveStats.fireInterval;
        }

        for (const enemy of game.enemies) {
          const { variant } = enemy;
          enemy.flash = Math.max(0, enemy.flash - dt);
          enemy.touchIn = Math.max(0, enemy.touchIn - dt);
          enemy.fireIn -= dt;
          enemy.summonIn -= dt;
          const dx = game.playerX - enemy.x;
          const dy = game.playerY - enemy.y;
          const distance = Math.hypot(dx, dy) || 1;
          enemy.angle = Math.atan2(dy, dx);
          const preferred = variant.preferredDistance;
          const nx = dx / distance;
          const ny = dy / distance;

          if (variant.hasPhases && !enemy.enraged && enemy.hp < enemy.maxHp * 0.55) {
            enemy.enraged = true;
            game.shake = Math.max(game.shake, 6);
            addExplosion(enemy.x, enemy.y, "#ff5b3a", 30, 1.25);
            game.particles.push(makeParticle(enemy.x, enemy.y - 30, "#ff8a62", 1, 2.4, "ФАЗА II · ЯРОСТЬ"));
          }
          if (variant.hasWaves && !enemy.wave1Fired && enemy.hp < enemy.maxHp * 0.7) {
            enemy.wave1Fired = true;
            fireWave(game, enemy, 3);
          }
          if (variant.hasWaves && !enemy.wave2Fired && enemy.hp < enemy.maxHp * 0.35) {
            enemy.wave2Fired = true;
            fireWave(game, enemy, 2);
          }
          if (variant.pull && distance < 480) {
            const pullStrength = (1 - distance / 480) * variant.pull * (enemy.enraged ? 1.6 : 1);
            game.playerX = clamp(game.playerX + nx * pullStrength * dt, 55, WORLD_WIDTH - 55);
            game.playerY = clamp(game.playerY + ny * pullStrength * dt, 55, WORLD_HEIGHT - 55);
          }

          const speed = enemy.speed * (enemy.enraged ? 1.35 : 1);

          if (variant.motion === "orbit") {
            if (distance > preferred + 30) { enemy.x += nx * speed * dt; enemy.y += ny * speed * dt; }
            else if (distance < preferred - 30) { enemy.x -= nx * speed * 0.65 * dt; enemy.y -= ny * speed * 0.65 * dt; }
            const tangent = Math.sin(game.time * 0.8 + enemy.phase) > 0 ? 1 : -1;
            enemy.x += -ny * tangent * speed * 0.7 * dt;
            enemy.y += nx * tangent * speed * 0.7 * dt;
          } else if (variant.motion === "sniper") {
            if (distance > preferred + 20) { enemy.x += nx * speed * dt; enemy.y += ny * speed * dt; }
            else if (distance < preferred - 70) { enemy.x -= nx * speed * 0.8 * dt; enemy.y -= ny * speed * 0.8 * dt; }
            enemy.x += -ny * Math.sin(game.time + enemy.phase) * speed * 0.35 * dt;
            enemy.y += nx * Math.sin(game.time + enemy.phase) * speed * 0.35 * dt;
          } else if (variant.motion === "swarm") {
            const weave = Math.sin(game.time * 5 + enemy.phase) * 0.6;
            enemy.x += (nx - ny * weave) * speed * dt;
            enemy.y += (ny + nx * weave) * speed * dt;
          } else if (variant.motion === "charger") {
            const dash = Math.sin(game.time * 1.7 + enemy.phase) > 0.3;
            enemy.x += nx * speed * (dash ? 1.55 : 0.42) * dt;
            enemy.y += ny * speed * (dash ? 1.55 : 0.42) * dt;
          } else {
            if (distance > preferred) { enemy.x += nx * speed * dt; enemy.y += ny * speed * dt; }
            else if (distance < preferred * 0.55) { enemy.x -= nx * speed * 0.45 * dt; enemy.y -= ny * speed * 0.45 * dt; }
          }

          if ((variant.motion === "swarm" || variant.motion === "charger") && distance < enemy.radius + 22 && enemy.touchIn <= 0 && game.invulnerability <= 0) {
            game.hp = Math.max(0, game.hp - enemy.damage * (1 - liveStats.damageReduction));
            enemy.touchIn = 0.8;
            game.invulnerability = 0.34;
            game.shake = 5;
            addExplosion(game.playerX, game.playerY, "#ff6875", 9, 0.55);
          }

          // Walls shove monsters back out — they cannot cross the slab.
          if (game.walls.length > 0) {
            const pushed = pushOutOfWalls(enemy.x, enemy.y, enemy.radius, game.walls);
            enemy.x = pushed.x;
            enemy.y = pushed.y;
          }

          if (variant.pattern !== "none" && distance < Math.max(width, height) * 0.9 && enemy.fireIn <= 0) {
            fireEnemyVolley(game, enemy, game.playerX, game.playerY);
            enemy.fireIn = variant.fireInterval * (enemy.enraged ? 0.55 : 1) * random(0.88, 1.12);
          }

          if (variant.summon && enemy.summonIn <= 0 && game.enemies.filter((entry) => entry.variant.id === variant.summon).length < 5) {
            spawnSummon(game, enemy);
            enemy.summonIn = 7;
          }
        }

        for (const bullet of game.bullets) {
          if (bullet.homing) {
            const desired = Math.atan2(game.playerY - bullet.y, game.playerX - bullet.x);
            const current = Math.atan2(bullet.vy, bullet.vx);
            let diff = desired - current;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const turn = Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));
            const magnitude = Math.hypot(bullet.vx, bullet.vy);
            const next = current + turn;
            bullet.vx = Math.cos(next) * magnitude;
            bullet.vy = Math.sin(next) * magnitude;
          }
          bullet.x += bullet.vx * dt;
          bullet.y += bullet.vy * dt;
          bullet.life -= dt;
          if (bullet.hostile) {
            const wallHit = game.walls.length > 0 ? wallAtPoint(bullet.x, bullet.y, bullet.radius, game.walls) : null;
            if (wallHit) {
              wallHit.hp -= bullet.damage;
              bullet.life = 0;
              game.particles.push(makeParticle(bullet.x, bullet.y, WALL_MAP[wallHit.type].color, 1, 0.5, `-${Math.round(bullet.damage)}`));
              continue;
            }
            if (Math.hypot(bullet.x - game.playerX, bullet.y - game.playerY) < 17 + bullet.radius && game.invulnerability <= 0) {
              game.hp = Math.max(0, game.hp - bullet.damage * (1 - liveStats.damageReduction));
              game.invulnerability = 0.34;
              game.shake = 5;
              addExplosion(game.playerX, game.playerY, "#ff6875", 9, 0.55);
              bullet.life = 0;
            }
          } else {
            if (!game.chest.opened && Math.hypot(bullet.x - game.chest.x, bullet.y - game.chest.y) < 30) {
              bullet.life = 0;
              strikeChest(game);
              if (game.chest.opened) gameEventRef.current?.("chestOpened");
            }
            for (const enemy of game.enemies) {
              if (enemy.hp <= 0) continue;
              if (Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y) < enemy.radius + bullet.radius) {
                enemy.hp -= bullet.damage;
                enemy.flash = 0.09;
                game.particles.push(makeParticle(enemy.x, enemy.y - enemy.radius, bullet.crit ? "#ffe9a8" : "#b9ffe1", 1, 0.55, `${bullet.crit ? "КРИТ " : ""}-${Math.round(bullet.damage)}`));
                if (enemy.hp <= 0) {
                  addExplosion(enemy.x, enemy.y, enemy.variant.color, enemy.variant.tier === "boss" ? 38 : 16, enemy.variant.tier === "boss" ? 1.3 : 0.8);
                  game.particles.push(makeParticle(enemy.x, enemy.y - 24, enemy.variant.color, 1, 1.3, enemyName(enemy.variant.id, lang)));
                  if (liveStats.killHeal > 0) {
                    game.hp = Math.min(liveStats.maxHealth, game.hp + liveStats.killHeal);
                    game.particles.push(makeParticle(enemy.x, enemy.y - 12, "#8cffbf", 1, 0.9, `+${liveStats.killHeal} HP`));
                  }
                  dropLoot(game, enemy);
                }
                if (bullet.pierce > 0) bullet.pierce -= 1;
                else bullet.life = 0;
                break;
              }
            }
          }
        }

        for (const drop of game.loot) {
          drop.x += drop.vx * dt;
          drop.y += drop.vy * dt;
          drop.vx *= Math.exp(-2.3 * dt);
          drop.vy *= Math.exp(-2.3 * dt);
          drop.life -= 0;
        }
        collectLoot();

        // Knife: while sliding, the blade cuts anything it touches.
        if (game.dashT > 0) {
          for (const enemy of game.enemies) {
            if (enemy.knifeHit || enemy.hp <= 0) continue;
            if (Math.hypot(enemy.x - game.playerX, enemy.y - game.playerY) < enemy.radius + 36) {
              enemy.knifeHit = true;
              enemy.hp -= liveStats.dashDamage;
              enemy.flash = 0.12;
              game.particles.push(makeParticle(enemy.x, enemy.y - enemy.radius, "#d8fff6", 1, 0.6, `НОЖ −${liveStats.dashDamage}`));
              if (enemy.hp <= 0) {
                addExplosion(enemy.x, enemy.y, enemy.variant.color, 16, 0.8);
                dropLoot(game, enemy);
              }
            }
          }
          if (!game.chest.opened && Math.hypot(game.chest.x - game.playerX, game.chest.y - game.playerY) < 42) {
            strikeChest(game);
            if (game.chest.opened) gameEventRef.current?.("chestOpened");
          }
        }

        game.bullets = game.bullets.filter((bullet) => bullet.life > 0);
        game.enemies = game.enemies.filter((enemy) => enemy.hp > 0);
        // Walls decay slowly on their own and vanish when their HP runs out.
        for (const wall of game.walls) wall.hp -= WALL_MAP[wall.type].decayPerSecond * dt;
        game.walls = game.walls.filter((wall) => wall.hp > 0);
        for (const particle of game.particles) {
          particle.x += particle.vx * dt;
          particle.y += particle.vy * dt;
          particle.vx *= Math.max(0, 1 - dt * 2.4);
          particle.vy *= Math.max(0, 1 - dt * 2.4);
          particle.life -= dt;
          if (particle.text) particle.y -= 20 * dt;
        }
        game.particles = game.particles.filter((particle) => particle.life > 0);
        if (game.particles.length > Q.maxParticles) {
          game.particles.splice(0, game.particles.length - Q.maxParticles);
        }

        // Protected nodes spam hostile windows — both kinds are dangerous:
        // 3+ open windows drain 20 HP/s. Close (✕) or smash them below three.
        let dotActive = false;
        if (target.kind === "encrypted" || target.kind === "boss") {
          const isBoss = target.kind === "boss";
          const maxWindows = isBoss ? 8 : 9;
          nextPopupAt.current -= dt;
          const openCount = popupsRef.current.length;
          // The swarm only bites at 3+ windows: then it drains 20 HP/s total.
          if (openCount >= 3) {
            game.hp = Math.max(0, game.hp - 20 * dt);
            game.shake = Math.max(game.shake, 1.6);
            dotActive = true;
          }
          if (!game.finished && nextPopupAt.current <= 0 && openCount < maxWindows) {
            const id = popupSeq.current++;
            popupsRef.current = [...popupsRef.current, {
              id,
              x: Math.round(random(14, Math.max(20, width - Math.min(340, width * 0.8) - 14))),
              y: Math.round(random(108, Math.max(120, height - 180))),
              text: popupPhrase(id * 7 + Math.floor(game.time), lang),
              title: t(lang, "popup.title"),
              z: 10 + id,
              smash: isBoss,
            }];
            setPopups(popupsRef.current);
            nextPopupAt.current = isBoss ? random(2.6, 5.2) : random(3.2, 6.5);
          }
        }

        // Endless level 16+ — the red sector: spike anomalies crawl the screen.
        // Click each one 5–10 times before three gather and start draining.
        if (furyMode) {
          game.nextSpikeAt -= dt;
          if (!game.finished && game.nextSpikeAt <= 0 && game.spikes.length < 4) {
            const clicks = Math.floor(random(5, 11));
            const angle = random(0, Math.PI * 2);
            game.spikes.push({
              id: game.nextId++,
              x: clamp(game.playerX + Math.cos(angle) * random(220, 380), 110, WORLD_WIDTH - 110),
              y: clamp(game.playerY + Math.sin(angle) * random(170, 300), 110, WORLD_HEIGHT - 110),
              vx: random(-70, 70),
              vy: random(-70, 70),
              radius: 34,
              clicksLeft: clicks,
              maxClicks: clicks,
              flash: 0,
              spin: random(0, Math.PI * 2),
            });
            game.particles.push(makeParticle(game.playerX, game.playerY - 92, "#ff6850", 1, 2.2, "АНОМАЛИЯ-ШИП НА ЭКРАНЕ!"));
            game.nextSpikeAt = random(9, 17);
          }
          const minX = Math.max(110, game.playerX - width * 0.44);
          const maxX = Math.min(WORLD_WIDTH - 110, game.playerX + width * 0.44);
          const minY = Math.max(110, game.playerY - height * 0.44);
          const maxY = Math.min(WORLD_HEIGHT - 110, game.playerY + height * 0.44);
          for (const spike of game.spikes) {
            spike.flash = Math.max(0, spike.flash - dt);
            spike.spin += dt * 0.6;
            spike.vx += random(-46, 46) * dt;
            spike.vy += random(-46, 46) * dt;
            const speed = Math.hypot(spike.vx, spike.vy);
            if (speed > 150) {
              spike.vx = (spike.vx / speed) * 150;
              spike.vy = (spike.vy / speed) * 150;
            }
            spike.x += spike.vx * dt;
            spike.y += spike.vy * dt;
            if (spike.x <= minX || spike.x >= maxX) {
              spike.x = clamp(spike.x, minX, Math.max(minX, maxX));
              spike.vx *= -1;
            }
            if (spike.y <= minY || spike.y >= maxY) {
              spike.y = clamp(spike.y, minY, Math.max(minY, maxY));
              spike.vy *= -1;
            }
          }
          game.spikes = game.spikes.filter((spike) => spike.clicksLeft > 0);
          if (game.spikes.length >= 3) {
            // Three anomalies on screen = −45 HP every second.
            game.hp = Math.max(0, game.hp - 45 * dt);
            game.shake = Math.max(game.shake, 2.2);
            dotActive = true;
          }
        }

        if (game.hp <= 0) {
          finish(false);
        } else if (game.enemies.length === 0 && game.clearedAt === null) {
          game.clearedAt = game.time;
          game.bullets = [];
          game.particles.push(makeParticle(game.playerX, game.playerY - 60, "#ffd37a", 1, 2.6, "УЗЕЛ ЗАЧИЩЕН — СОБЕРИ ДОБЫЧУ!"));
        } else if (game.clearedAt !== null && game.time - game.clearedAt >= COLLECT_WINDOW) {
          finish(true);
        }

        // Regeneration from upgrades is weakened while windows or anomalies
        // drain HP — with no incoming damage it works at full strength again.
        const regenRate = (liveStats.regen + bonusRegen) * (dotActive ? 0.25 : 1);
        if (regenRate > 0 && game.hurtIn <= 0 && game.hp < liveStats.maxHealth) {
          game.hp = Math.min(liveStats.maxHealth, game.hp + regenRate * dt);
        }

        game.chest.flash = Math.max(0, game.chest.flash - dt);
        if (game.chest.opened && game.time - game.chest.openedAt < 0.1) {
          addExplosion(game.chest.x, game.chest.y, "#ffd37a", 28, 1.1);
        }
      }

      drawScene(ctx, game, width, height, dpr, nickname, input, lang);
      if (now - lastHud > Q.hudInterval) {
        setHud({
          hp: game.hp,
          enemies: game.enemies.length,
          elapsed: game.time,
          x: game.playerX,
          y: game.playerY,
          pressed: ["up", "down", "left", "right"].filter((direction) => input.keys.has(direction) || input.pointerKeys.has(direction)).join(","),
          collectedXp: game.collectedXp,
          collectedMoney: game.collectedMoney,
          countdown: game.clearedAt === null ? null : Math.max(0, COLLECT_WINDOW - (game.time - game.clearedAt)),
          chestOpened: game.chest.opened,
          chestDistance: Math.hypot(game.chest.x - game.playerX, game.chest.y - game.playerY),
          chestHits: game.chest.hits,
          totalEnemies: game.totalAtStart,
          dashIn: game.dashIn,
          spikes: game.spikes.length,
        });
        lastHud = now;
      }
      if (!game.finished) frame = requestAnimationFrame(tick);
    };

    resize();
    const arena = canvas.closest(".arena-screen") as HTMLElement | null;
    arena?.focus({ preventScroll: true });
    window.addEventListener("resize", resize);
    window.addEventListener("keydown", keyDown, true);
    window.addEventListener("keyup", keyUp, true);
    window.addEventListener("blur", releaseKeys);
    window.addEventListener("mouseup", pointerUp);
    canvas.addEventListener("mousemove", pointerMove);
    canvas.addEventListener("mousedown", pointerDown);
    canvas.addEventListener("contextmenu", contextMenu);
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", keyDown, true);
      window.removeEventListener("keyup", keyUp, true);
      window.removeEventListener("blur", releaseKeys);
      window.removeEventListener("mouseup", pointerUp);
      canvas.removeEventListener("mousemove", pointerMove);
      canvas.removeEventListener("mousedown", pointerDown);
      canvas.removeEventListener("contextmenu", contextMenu);
    };
  }, [lang, nickname, target]);

  const closePopup = (id: number) => {
    popupsRef.current = popupsRef.current.filter((entry) => entry.id !== id);
    setPopups(popupsRef.current);
    gameEventRef.current?.("windowClosed");
  };
  const dragPopup = (id: number, x: number, y: number) => {
    popupsRef.current = popupsRef.current.map((entry) => entry.id === id ? { ...entry, x, y } : entry);
    setPopups(popupsRef.current);
  };
  const openPopupCount = popups.length;
  const healthPercent = Math.max(0, Math.min(100, (hud.hp / stats.maxHealth) * 100));
  const totalElapsed = hud.elapsed + Math.max(0, cipherTimeMs) / 1000;
  const minutes = Math.floor(totalElapsed / 60).toString().padStart(2, "0");
  const seconds = Math.floor(totalElapsed % 60).toString().padStart(2, "0");
  const held = new Set(hud.pressed.split(",").filter(Boolean));
  const totalMoney = reward + spoils.money;
  // Live preview: collected enemy XP is already enough to level up before extraction.
  let previewLevel = level;
  let previewXp = xp + hud.collectedXp;
  let previewRequired = Math.max(1, xpRequired);
  while (previewXp >= previewRequired && previewLevel < level + 25) {
    previewXp -= previewRequired;
    previewLevel += 1;
    previewRequired = xpToNextLevel(previewLevel);
  }
  const gainedLevels = previewLevel - level;
  const progressXp = Math.min(100, (previewXp / previewRequired) * 100);
  const countdown = hud.countdown;
  const bossTotal = target.kind === "boss" ? (target.level >= 45 ? 2 : 1) : 0;

  return (
    <div
      className="arena-screen"
      role="application"
      tabIndex={0}
      aria-label="Игровая 2D арена"
      onKeyDown={(event) => {
        const direction = movementDirection(event.nativeEvent);
        if (direction) {
          event.preventDefault();
          inputRef.current.keys.add(direction);
          return;
        }
        if (event.code === "Space" || event.code === "ShiftLeft" || event.code === "KeyE") {
          event.preventDefault();
          inputRef.current.dashQueued = true;
        }
      }}
      onKeyUp={(event) => {
        const direction = movementDirection(event.nativeEvent);
        if (direction) inputRef.current.keys.delete(direction);
      }}
    >
      <canvas ref={canvasRef} className="arena-canvas" aria-label="Battlefield. WASD move, mouse aim, LMB fire." />
      <div className="arena-grain" />
      {popups.length > 0 && <PopupStorm windows={popups} lang={lang} onClose={closePopup} onDrag={dragPopup} />}

      <header className="arena-topbar">
        <div className="arena-mission">
          <button className="arena-back" onClick={onAbandon} aria-label={t(lang, "pause.abort")}>‹</button>
          <div>
            <div className="arena-overline"><span className="signal-dot danger-dot" /> {t(lang, "arena.infiltration", { level: String(target.level).padStart(2, "0") })}</div>
            <h2>{target.hostname}<span> // {target.kind === "boss" ? t(lang, "arena.blackIce") : target.kind === "encrypted" ? t(lang, "arena.cipherGate") : t(lang, "arena.workstation")}</span></h2>
          </div>
        </div>
        <div className="arena-objective">
          <span>{t(lang, "arena.left")}</span>
          <b><i>{String(hud.enemies).padStart(2, "0")}</i> / {String(Math.max(hud.totalEnemies, hud.enemies)).padStart(2, "0")}</b>
          {bossTotal > 0 && <em className="boss-indicator">{t(lang, "arena.bossCount", { count: bossTotal })}</em>}
          {(target.kind === "encrypted" || target.kind === "boss") && (
            <div className={`popup-counter ${openPopupCount >= 3 ? "is-danger" : ""}`}>
              <span className="popup-counter-label">{t(lang, "combat.popups")} {openPopupCount}/{target.kind === "boss" ? 8 : 9}</span>
              <span className="popup-counter-pips">{Array.from({ length: target.kind === "boss" ? 8 : 9 }, (_, i) => <i key={i} className={i < openPopupCount ? "is-filled" : ""} />)}</span>
            </div>
          )}
          {endlessMode && target.level > 15 && (
            <div className={`spike-counter ${hud.spikes >= 3 ? "is-danger" : ""}`}>
              <span>{t(lang, "arena.spikes")} · {hud.spikes}</span>
              {hud.spikes >= 3 && <em>{t(lang, "arena.spikeDrain")}</em>}
            </div>
          )}
        </div>
        <div className="arena-run-info">
          <span>{t(lang, "arena.time")}</span>
          <b>{minutes}:{seconds}</b>
          <button onClick={() => setPaused(true)}>{t(lang, "arena.menu")} <span>≡</span></button>
        </div>
      </header>

      <div className="arena-coordinate"><span>{t(lang, "arena.sector")}</span><b>X {Math.round(hud.x)} · Y {Math.round(hud.y)}</b><i className="radar-pip" /></div>

      <section className="loot-hud" aria-live="polite">
        <div className="loot-hud-title"><span>{t(lang, "loot.title")}</span><i className="status-square" /></div>
        <div className="loot-hud-row"><span className="loot-xp-mark">✦</span><b>{hud.collectedXp}</b><small>XP</small></div>
        <div className="loot-hud-row"><span className="loot-money-mark">$</span><b>{hud.collectedMoney}</b><small>CR</small></div>
        <div className={`chest-tracker ${hud.chestOpened ? "is-open" : ""}`}>
          <span>{hud.chestOpened ? t(lang, "loot.chestOpen") : t(lang, "loot.chestHits", { left: 3 - hud.chestHits })}</span>
          <i />
        </div>
      </section>

      {skillNotice && (
        <div className="skill-pickup-notice" role="status">
          <span className="skill-pickup-glyph">✦</span>
          <span className="skill-pickup-copy">
            <b>{t(lang, "loot.skillPicked", { name: skillNotice.name })}</b>
            <small>{t(lang, "loot.skillPickedDesc", { detail: skillNotice.detail })}</small>
          </span>
        </div>
      )}

      {countdown !== null && result === null && (
        <div className="collect-banner" role="status">
          <div className="collect-banner-top"><span><i className="status-square" /> {t(lang, "collect.title")}</span><b>{countdown.toFixed(1)}</b></div>
          <strong>{t(lang, "collect.head")}</strong>
          <p>{t(lang, "collect.desc", { seconds: Math.ceil(countdown), chest: hud.chestOpened ? t(lang, "collect.open") : t(lang, "collect.progress", { done: Math.min(3, hud.chestHits) }) })}</p>
          <div className="collect-track"><i style={{ width: `${(countdown / COLLECT_WINDOW) * 100}%` }} /></div>
        </div>
      )}

      <section className="combat-hud" aria-live="polite">
        <div className="combat-user">
          <span className="combat-avatar">{nickname.slice(0, 2).toUpperCase()}</span>
          <div><small>{t(lang, "combat.operator")}</small><strong>{nickname}</strong></div>
          <span className={`combat-level ${gainedLevels > 0 ? "is-leveled" : ""}`}>
            {gainedLevels > 0 ? `▲ LVL ${String(previewLevel).padStart(2, "0")}` : `LVL ${String(level).padStart(2, "0")}`}
          </span>
        </div>
        <div className="health-readout"><span>{t(lang, "combat.integrity")}</span><b>{Math.ceil(hud.hp)} <i>/ {stats.maxHealth} HP</i></b></div>
        <div className={`health-track ${healthPercent < 32 ? "critical-health" : ""}`}><span style={{ width: `${healthPercent}%` }} /></div>
        <div className="session-xp">
          <div className="session-xp-head"><span>{t(lang, "combat.xp")} <b>+{hud.collectedXp}</b>{gainedLevels > 0 && <em className="level-up-tag">{t(lang, "combat.levelUp", { count: gainedLevels })}</em>}</span><span>{previewXp} / {previewRequired} XP</span></div>
          <div className="session-xp-track"><i style={{ width: `${progressXp}%` }} /></div>
        </div>
        <div className="combat-loadout">
          <span><i>{t(lang, "combat.damage")}</i>{stats.damage}</span>
          <span><i>{t(lang, "combat.rate")}</i>{stats.fireInterval.toFixed(2)}s</span>
          <span><i>{t(lang, "combat.crit")}</i>{Math.round(stats.critChance * 100)}%</span>
          <span><i>{t(lang, "combat.projectiles")}</i>{stats.multishot}</span>
          <span><i>{t(lang, "combat.pierce")}</i>{stats.pierce}</span>
        </div>
        <div className="combat-hints">
          <span><i className="hint-dot" /> {hud.chestOpened ? t(lang, "loot.chestOpen") : t(lang, "loot.chestBroken")}</span>
          <span className="key-hints"><kbd className={held.has("up") ? "is-held" : ""}>W</kbd><kbd className={held.has("left") ? "is-held" : ""}>A</kbd><kbd className={held.has("down") ? "is-held" : ""}>S</kbd><kbd className={held.has("right") ? "is-held" : ""}>D</kbd> {t(lang, "combat.movement")}</span>
        </div>
      </section>

      {stats.dashUnlocked && (
        <button
          type="button"
          className={`dash-button ${hud.dashIn > 0 ? "is-cooling" : ""}`}
          aria-label={t(lang, "combat.dash")}
          onPointerDown={(event) => {
            event.preventDefault();
            inputRef.current.dashQueued = true;
          }}
        >
          <span>{t(lang, "combat.dash")}</span>
          <small>{hud.dashIn > 0 ? `${hud.dashIn.toFixed(1)}s` : t(lang, "combat.dashKey")}</small>
        </button>
      )}

      {touchUI && (
        <button
          type="button"
          className="touch-fire-button"
          aria-label={t(lang, "combat.fire")}
          disabled={paused || result !== null}
          onPointerDown={(event: ReactPointerEvent<HTMLButtonElement>) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            inputRef.current.autoAim = true;
            inputRef.current.firing = true;
          }}
          onPointerUp={() => { inputRef.current.firing = false; inputRef.current.autoAim = false; }}
          onPointerCancel={() => { inputRef.current.firing = false; inputRef.current.autoAim = false; }}
          onLostPointerCapture={() => { inputRef.current.firing = false; inputRef.current.autoAim = false; }}
        >
          <span>{t(lang, "combat.fire")}</span>
          <small>{t(lang, "combat.autoAim")}</small>
        </button>
      )}

      {!endlessMode && (walls || customLevel) && (
        <div className="wall-buttons" aria-label={t(lang, "shop.wallsTitle")}>
          {(["light", "shield", "steel"] as const).map((id, index) => {
            const def = WALL_MAP[id];
            const sandbox = !!customLevel;
            const count = walls?.[id] ?? 0;
            return (
              <button
                key={id}
                type="button"
                className={!sandbox && count <= 0 ? "is-empty" : ""}
                disabled={paused || result !== null || (!sandbox && count <= 0)}
                title={t(lang, def.nameKey)}
                onPointerDown={(event) => {
                  event.preventDefault();
                  inputRef.current.wallQueued = id;
                }}
              >
                <i style={{ background: def.color }} />
                <span>{["Z", "X", "C"][index]}</span>
                <small>{sandbox ? "∞" : `×${count}`}</small>
              </button>
            );
          })}
        </div>
      )}

      <TouchJoystick
        label={t(lang, "combat.joystick")}
        onChange={(x, y) => {
          inputRef.current.moveX = x;
          inputRef.current.moveY = y;
        }}
      />

      {paused && result === null && (
        <div className="arena-pause-backdrop">
          <section className="arena-pause" role="dialog" aria-modal="true" aria-labelledby="pause-title">
            <span className="pause-kicker"><i className="signal-dot" /> {t(lang, "pause.seal")}</span>
            <h2 id="pause-title">{t(lang, "pause.title")}<span className="accent-dot">.</span></h2>
            <p>{t(lang, "pause.desc", { host: target.hostname })}</p>
            <button className="pause-primary" onClick={() => setPaused(false)}>{t(lang, "pause.continue")} <span>▶</span></button>
            <button className="pause-secondary" onClick={onAbandon}>{t(lang, "pause.abort")} <span>×</span></button>
            <button className="pause-secondary pause-menu" onClick={onMenu}>{t(lang, "pause.menu")} <span>↗</span></button>
            <span className="pause-hint">{t(lang, "pause.hint")}</span>
          </section>
        </div>
      )}

      {result !== null && (
        <div className="combat-result-backdrop">
          <section className={`combat-result ${result ? "result-win" : "result-loss"}`} role="dialog" aria-modal="true">
            <div className="result-scanline" />
            <span className="result-kicker">{result ? t(lang, "result.winSeal") : t(lang, "result.loseSeal")}</span>
            <h2>{result ? t(lang, "result.winTitle") : t(lang, "result.loseTitle")}</h2>
            <p>{result ? t(lang, "result.winDesc", { host: target.hostname }) : t(lang, "result.loseDesc")}</p>
            {result && (
              <div className="result-spoils">
                <div><span>{t(lang, "result.mainReward")}</span><b><i>$</i>{reward.toLocaleString("en-US")}</b></div>
                <div><span>{t(lang, "result.lootReward")}</span><b className="spoils-extra">+{spoils.money.toLocaleString("en-US")} CR</b><small>+{spoils.xp} XP</small></div>
                <div className="spoils-total"><span>{t(lang, "result.total")}</span><b><i>$</i>{totalMoney.toLocaleString("en-US")}</b></div>
              </div>
            )}
            <button className="result-continue" onClick={() => onFinish(result, durationRef.current, spoilsRef.current)}>
              {result ? t(lang, "result.collect") : t(lang, "result.return")}<span>↗</span>
            </button>
          </section>
        </div>
      )}

      {potionSlots > 0 && typeof document !== "undefined" && createPortal(
        <aside className="potion-rack" aria-label={t(lang, "inv.title")}>
          <div className="potion-rack-title">
            <span>{t(lang, "inv.title")}</span>
            <b>{t(lang, "inv.slots", { used: potions?.length ?? 0, total: potionSlots })}</b>
          </div>
          <div className="potion-rack-slots">
            {Array.from({ length: potionSlots }, (_, index) => {
              const id = potions?.[index];
              return (
                <button
                  key={index}
                  type="button"
                  className={`potion-slot ${id ? `is-filled potion-${id}` : "is-empty"}`}
                  disabled={!id}
                  title={id ? `${t(lang, `potion.${id}`)} — ${t(lang, `potion.${id}Desc`)}` : t(lang, "inv.empty")}
                  onClick={() => id && drinkPotion(index)}
                >
                  <span className="potion-slot-key">{index + 1}</span>
                  {id
                    ? <span className="potion-flask" style={{ "--potion-color": POTIONS[id].color } as CSSProperties} />
                    : <span className="potion-slot-empty">{t(lang, "inv.empty")}</span>}
                </button>
              );
            })}
          </div>
          <div className="potion-rack-hint">{t(lang, "inv.hint", { max: potionSlots })}</div>
          <div className="potion-rack-effects">
            {(["strength", "speed", "regen"] as PotionId[]).map((id) => {
              const left = potionEffects?.[id] ?? 0;
              if (left <= 0) return null;
              return (
                <div key={id} className="potion-effect-timer">
                  <span className="potion-effect-icon" style={{ background: POTIONS[id].color }} />
                  <b>{formatMmSs(left)}</b>
                </div>
              );
            })}
          </div>
          {drinkFx && (
            <div key={drinkFx.key} className="potion-drink-anim">
              <span className="potion-flask is-drinking" style={{ "--potion-color": POTIONS[drinkFx.id].color } as CSSProperties} />
              <b>{t(lang, `potion.${drinkFx.id}`)}</b>
            </div>
          )}
        </aside>,
        document.body,
      )}
    </div>
  );
}
