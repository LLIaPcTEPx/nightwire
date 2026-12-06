export type EnemyShape = "diamond" | "hex" | "triangle" | "square" | "circle" | "spike";
export type EnemyMotion = "chase" | "orbit" | "sniper" | "swarm" | "charger";
export type EnemyPattern = "single" | "double" | "fan" | "radial" | "spiral" | "homing" | "none";

export interface EnemyVariant {
  id: string;
  name: string;
  subtitle: string;
  tier: "normal" | "elite" | "boss";
  color: string;
  shape: EnemyShape;
  motion: EnemyMotion;
  pattern: EnemyPattern;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  preferredDistance: number;
  fireInterval: number;
  bulletSpeed: number;
  minLevel: number;
  xp: number;
  summon?: string;
  /** Below 55% HP the boss enrages: faster, more violent fire, new color. */
  hasPhases?: boolean;
  /** Strongest bosses summon escort waves at 70% and 35% HP. */
  hasWaves?: boolean;
  /** Pulls the operator towards itself while alive. */
  pull?: number;
}

/** Ten regular security programs with clearly different strengths. */
export const NORMAL_VARIANTS: EnemyVariant[] = [
  { id: "scout", name: "VX-Скаут", subtitle: "Быстрый · хрупкий", tier: "normal", color: "#ff7b88", shape: "triangle", motion: "swarm", pattern: "single", hp: 34, speed: 120, damage: 5, radius: 13, preferredDistance: 150, fireInterval: 1.9, bulletSpeed: 205, minLevel: 1, xp: 7 },
  { id: "striker", name: "T-Страйкер", subtitle: "Стрелок · баланс", tier: "normal", color: "#ff9b6b", shape: "diamond", motion: "chase", pattern: "single", hp: 62, speed: 78, damage: 8, radius: 16, preferredDistance: 190, fireInterval: 1.4, bulletSpeed: 225, minLevel: 1, xp: 9 },
  { id: "bulwark", name: "B-Булворк", subtitle: "Танк · медленный", tier: "normal", color: "#e2a26a", shape: "square", motion: "chase", pattern: "fan", hp: 150, speed: 44, damage: 12, radius: 23, preferredDistance: 220, fireInterval: 2.3, bulletSpeed: 175, minLevel: 2, xp: 15 },
  { id: "lancer", name: "L-Ланцет", subtitle: "Снайпер · дальний", tier: "normal", color: "#ffb46a", shape: "spike", motion: "sniper", pattern: "double", hp: 48, speed: 64, damage: 11, radius: 15, preferredDistance: 360, fireInterval: 2.1, bulletSpeed: 390, minLevel: 2, xp: 11 },
  { id: "swarmer", name: "W-Сварм", subtitle: "Очень быстрый · таран", tier: "normal", color: "#ff5f9d", shape: "circle", motion: "swarm", pattern: "none", hp: 26, speed: 152, damage: 9, radius: 12, preferredDistance: 60, fireInterval: 9, bulletSpeed: 200, minLevel: 3, xp: 8 },
  { id: "specter", name: "S-Спектр", subtitle: "Стрейф · нестабильный", tier: "normal", color: "#c084ff", shape: "diamond", motion: "orbit", pattern: "double", hp: 58, speed: 96, damage: 8, radius: 16, preferredDistance: 240, fireInterval: 1.6, bulletSpeed: 235, minLevel: 4, xp: 11 },
  { id: "turret", name: "G-Турель", subtitle: "Статичная · ливень пуль", tier: "normal", color: "#ff7c5e", shape: "hex", motion: "chase", pattern: "radial", hp: 132, speed: 25, damage: 7, radius: 21, preferredDistance: 280, fireInterval: 2.5, bulletSpeed: 165, minLevel: 5, xp: 16 },
  { id: "ravager", name: "R-Опустошитель", subtitle: "Таран · мощный", tier: "normal", color: "#ff6257", shape: "spike", motion: "charger", pattern: "none", hp: 94, speed: 112, damage: 16, radius: 19, preferredDistance: 60, fireInterval: 9, bulletSpeed: 200, minLevel: 6, xp: 13 },
  { id: "mirror", name: "M-Мираж", subtitle: "Дрейф · веер", tier: "normal", color: "#88e5cf", shape: "diamond", motion: "orbit", pattern: "fan", hp: 82, speed: 72, damage: 9, radius: 18, preferredDistance: 300, fireInterval: 2.0, bulletSpeed: 215, minLevel: 8, xp: 14 },
  { id: "collector", name: "C-Сборщик", subtitle: "Щит · регенерирует", tier: "normal", color: "#d7c86e", shape: "hex", motion: "chase", pattern: "single", hp: 118, speed: 52, damage: 10, radius: 20, preferredDistance: 260, fireInterval: 1.8, bulletSpeed: 195, minLevel: 10, xp: 16 },
];

/** Twelve boss programs. Boss nodes roll one, or two from level 45. */
export const BOSS_VARIANTS: EnemyVariant[] = [
  { id: "warden", name: "WARDEN", subtitle: "Тюремщик · тройной залп", tier: "boss", color: "#ff5664", shape: "hex", motion: "chase", pattern: "fan", hp: 420, speed: 46, damage: 14, radius: 34, preferredDistance: 200, fireInterval: 1.5, bulletSpeed: 230, minLevel: 1, xp: 46 },
  { id: "monolith", name: "MONOLITH", subtitle: "Монолит · круговой обстрел", tier: "boss", color: "#ff965c", shape: "square", motion: "chase", pattern: "radial", hp: 620, speed: 28, damage: 13, radius: 42, preferredDistance: 240, fireInterval: 2.2, bulletSpeed: 190, minLevel: 4, xp: 58 },
  { id: "executor", name: "EXECUTOR", subtitle: "Палач · быстрый таран", tier: "boss", color: "#ff4d8d", shape: "spike", motion: "charger", pattern: "double", hp: 360, speed: 102, damage: 18, radius: 29, preferredDistance: 120, fireInterval: 1.1, bulletSpeed: 250, minLevel: 8, xp: 52 },
  { id: "overseer", name: "OVERSEER", subtitle: "Надзиратель · веер из пяти", tier: "boss", color: "#f7c057", shape: "diamond", motion: "orbit", pattern: "fan", hp: 460, speed: 68, damage: 12, radius: 31, preferredDistance: 280, fireInterval: 1.6, bulletSpeed: 240, minLevel: 12, xp: 60 },
  { id: "hive", name: "HIVE", subtitle: "Улей · призывает скаутов", tier: "boss", color: "#c084ff", shape: "hex", motion: "orbit", pattern: "radial", hp: 500, speed: 44, damage: 11, radius: 36, preferredDistance: 300, fireInterval: 2.8, bulletSpeed: 180, minLevel: 16, xp: 66, summon: "scout" },
  { id: "architect", name: "ARCHITECT", subtitle: "Архитектор · спираль", tier: "boss", color: "#8ba8ff", shape: "diamond", motion: "chase", pattern: "spiral", hp: 540, speed: 40, damage: 12, radius: 35, preferredDistance: 250, fireInterval: 1.25, bulletSpeed: 205, minLevel: 22, xp: 70 },
  { id: "widow", name: "WIDOW", subtitle: "Вдова · самонаводящиеся нити", tier: "boss", color: "#ff77d9", shape: "spike", motion: "sniper", pattern: "homing", hp: 480, speed: 72, damage: 13, radius: 32, preferredDistance: 320, fireInterval: 1.9, bulletSpeed: 185, minLevel: 14, xp: 64 },
  { id: "tyrant", name: "TYRANT", subtitle: "Тиранин · фаза ярости", tier: "boss", color: "#ff6b3d", shape: "square", motion: "charger", pattern: "fan", hp: 680, speed: 88, damage: 16, radius: 36, preferredDistance: 140, fireInterval: 1.3, bulletSpeed: 250, minLevel: 28, xp: 76, hasPhases: true },
  { id: "nexus", name: "NEXUS", subtitle: "Нексус · волны подкреплений", tier: "boss", color: "#7ad7ff", shape: "hex", motion: "orbit", pattern: "radial", hp: 760, speed: 38, damage: 12, radius: 40, preferredDistance: 280, fireInterval: 2.3, bulletSpeed: 190, minLevel: 36, xp: 84, hasWaves: true },
  { id: "vortex", name: "VORTEX", subtitle: "Вихрь · тянет и вращает · фазы", tier: "boss", color: "#b06bff", shape: "circle", motion: "orbit", pattern: "spiral", hp: 820, speed: 52, damage: 14, radius: 42, preferredDistance: 260, fireInterval: 1.15, bulletSpeed: 215, minLevel: 44, xp: 92, hasPhases: true, hasWaves: true, pull: 30 },
];

export const ELITE_VARIANTS: EnemyVariant[] = [
  { id: "overclock", name: "ОВЕРКЛОК", subtitle: "Элита · шквальный огонь", tier: "elite", color: "#ffcc66", shape: "triangle", motion: "orbit", pattern: "fan", hp: 150, speed: 118, damage: 10, radius: 19, preferredDistance: 220, fireInterval: 1.0, bulletSpeed: 270, minLevel: 1, xp: 24 },
  { id: "centurion", name: "ЦЕНТУРИОН", subtitle: "Элита · тяжёлая броня", tier: "elite", color: "#ffa36b", shape: "square", motion: "chase", pattern: "double", hp: 240, speed: 46, damage: 14, radius: 26, preferredDistance: 210, fireInterval: 1.8, bulletSpeed: 220, minLevel: 5, xp: 30 },
  { id: "phantom", name: "ФАНТОМ", subtitle: "Элита · снайпер", tier: "elite", color: "#a6a5ff", shape: "spike", motion: "sniper", pattern: "double", hp: 120, speed: 92, damage: 13, radius: 18, preferredDistance: 380, fireInterval: 1.7, bulletSpeed: 360, minLevel: 9, xp: 28 },
];

export interface EncounterPlan {
  variant: EnemyVariant;
  bossSlot: boolean;
}

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function poolFor(level: number): EnemyVariant[] {
  const available = NORMAL_VARIANTS.filter((variant) => variant.minLevel <= level);
  return available.length > 0 ? available : [NORMAL_VARIANTS[0]];
}

/** Builds a varied lineup: strong/slow, fast/weak, ranged, tanks and bosses. */
export function rollEncounter(level: number, minions: number, bosses: number, eliteChance: number): EncounterPlan[] {
  const plans: EncounterPlan[] = [];
  const bossPool = BOSS_VARIANTS.filter((variant) => variant.minLevel <= Math.max(level, 1));
  const usableBosses = bossPool.length > 0 ? bossPool : [BOSS_VARIANTS[0]];
  const shuffledBosses = [...usableBosses].sort(() => Math.random() - 0.5);

  for (let index = 0; index < bosses; index += 1) {
    plans.push({ variant: shuffledBosses[index % shuffledBosses.length], bossSlot: true });
  }

  const pool = [...poolFor(level)].sort(() => Math.random() - 0.5);
  for (let index = 0; index < minions; index += 1) {
    if (Math.random() < eliteChance) {
      const elites = ELITE_VARIANTS.filter((variant) => variant.minLevel <= level);
      if (elites.length > 0) {
        plans.push({ variant: pick(elites), bossSlot: false });
        continue;
      }
    }
    plans.push({ variant: pool[index % pool.length], bossSlot: false });
  }

  return plans;
}
