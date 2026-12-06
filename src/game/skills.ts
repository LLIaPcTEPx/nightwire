export type SkillBranch = "hunter" | "warden" | "oracle";

import type { SkillRarity } from "./types";

export type StatKey =
  | "damage"
  | "fireInterval"
  | "maxHealth"
  | "moveSpeed"
  | "killHeal"
  | "rewardMultiplier"
  | "damageReduction"
  | "critChance"
  | "critMultiplier"
  | "bulletSpeed"
  | "pierce"
  | "multishot"
  | "regen"
  | "xpMultiplier"
  | "dashUnlocked"
  | "dashDistance"
  | "dashCooldown"
  | "dashDamage"
  | "magnetRadius"
  | "inventorySlots";

export type IconKey =
  | "bolt"
  | "shield"
  | "crosshair"
  | "heart"
  | "speed"
  | "coins"
  | "eye"
  | "pulse"
  | "chip"
  | "blade"
  | "orbit"
  | "radar"
  | "target"
  | "split"
  | "core";

export interface SkillDefinition {
  id: string;
  name: string;
  detail: string;
  branch: SkillBranch;
  cost: number;
  requires: string[];
  x: number;
  y: number;
  icon: IconKey;
  /** Pet-RNG-style rarity division. */
  rarity: SkillRarity;
  effects: Partial<Record<StatKey, number>>;
}

export interface ModuleDefinition {
  id: string;
  name: string;
  detail: string;
  icon: IconKey;
  maxLevel: number;
  baseCost: number;
  step: number;
  effects: Partial<Record<StatKey, number>>;
}

export const SKILL_ROOT_ID = "core";

export const BRANCH_LABELS: Record<SkillBranch, string> = {
  hunter: "HUNTER",
  warden: "WARDEN",
  oracle: "ORACLE",
};

/** Rarity divisions in the style of Pet RNG — from scrap metal to mythic. */
export const RARITY_ORDER: SkillRarity[] = ["common", "uncommon", "rare", "epic", "legendary", "mythic"];

export const RARITY_COLORS: Record<SkillRarity, string> = {
  common: "#9aa5a0",
  uncommon: "#7fd68c",
  rare: "#58a6ff",
  epic: "#c07bff",
  legendary: "#ffb84d",
  mythic: "#ff6875",
};

export const GLYPHS: Record<IconKey, { paths: string[]; circles: [number, number, number][] }> = {
  core: { paths: ["M12 3 20 12 12 21 4 12Z"], circles: [[12, 12, 3.4]] },
  bolt: { paths: ["M13 2 5.5 13.5h5l-1 8.5 8-11.5h-5.2L13 2Z"], circles: [] },
  shield: { paths: ["M12 2.5 20 5.4v6.9c0 5-3.4 8.5-8 10.2-4.6-1.7-8-5.2-8-10.2V5.4L12 2.5Z", "M8.6 12.2 11 14.6l4.6-4.8"], circles: [] },
  crosshair: { paths: ["M12 2.6v4.2M12 17.2v4.2M2.6 12h4.2M17.2 12h4.2"], circles: [[12, 12, 4.6]] },
  heart: { paths: ["M12 20.4C7.2 17.4 4 14.2 4 10.6A4.4 4.4 0 0 1 12 8a4.4 4.4 0 0 1 8 2.6c0 3.6-3.2 6.8-8 9.8Z"], circles: [] },
  speed: { paths: ["M3.5 7.5h10M6.5 12h12M3.5 16.5h8", "M17.5 5.5 21 8l-3.5 2.5"], circles: [] },
  coins: { paths: ["M4.6 8.2c0-1.9 3.3-3.4 7.4-3.4s7.4 1.5 7.4 3.4-3.3 3.4-7.4 3.4S4.6 10.1 4.6 8.2Z", "M4.6 8.2v7.4c0 1.9 3.3 3.4 7.4 3.4s7.4-1.5 7.4-3.4V8.2"], circles: [] },
  eye: { paths: ["M2.4 12S6.2 6 12 6s9.6 6 9.6 6-3.8 6-9.6 6S2.4 12 2.4 12Z"], circles: [[12, 12, 2.8]] },
  pulse: { paths: ["M2.6 12.4h4.2l2-5.4 3.4 10.4 2.2-5h6"], circles: [] },
  chip: { paths: ["M7.4 7.4h9.2v9.2H7.4Z", "M10 3.2v3M14 3.2v3M10 17.8v3M14 17.8v3M3.2 10h3M3.2 14h3M17.8 10h3M17.8 14h3"], circles: [] },
  blade: { paths: ["M5.6 18.4 18.4 5.6l1 5.2-8.6 8.6-5.2-1Z", "M4 20.2 6.6 17.6"], circles: [] },
  orbit: { paths: ["M12 6.6a5.4 5.4 0 1 1 0 10.8 5.4 5.4 0 0 1 0-10.8Z", "M3.2 12a8.8 4 0 1 0 17.6 0 8.8 4 0 1 0-17.6 0"], circles: [] },
  radar: { paths: ["M12 12 17.6 6.4", "M4.2 12a7.8 7.8 0 1 1 15.6 0 7.8 7.8 0 0 1-15.6 0Z"], circles: [] },
  target: { paths: ["M12 3.4v3M12 17.6v3M3.4 12h3M17.6 12h3"], circles: [[12, 12, 5.6], [12, 12, 1.6]] },
  split: { paths: ["M12 3.6v6M12 9.6 5.6 16v4.4M12 9.6 18.4 16v4.4"], circles: [] },
};

export const SKILLS: SkillDefinition[] = [
  {
    id: "core",
    name: "Ядро протокола",
    detail: "Базовый контур оперативника. Открыт автоматически.",
    branch: "warden",
    cost: 0,
    requires: [],
    x: 600,
    y: 62,
    icon: "core",
    rarity: "rare",
    effects: {},
  },

  // ─── HUNTER: огневая мощь ───────────────────────────────────────────────
  { id: "h1", name: "Тактический лазер", detail: "+6 к урону каждого выстрела.", branch: "hunter", cost: 1, requires: ["core"], x: 450, y: 106, icon: "bolt", rarity: "common", effects: { damage: 6 } },
  { id: "h2", name: "Разгон затвора", detail: "Скорострельность выше на 0.045 сек.", branch: "hunter", cost: 1, requires: ["h1"], x: 370, y: 168, icon: "pulse", rarity: "common", effects: { fireInterval: -0.045 } },
  { id: "h3", name: "Сплиттер", detail: "+1 снаряд в очереди, −3 урона.", branch: "hunter", cost: 2, requires: ["h1"], x: 450, y: 210, icon: "split", rarity: "rare", effects: { multishot: 1, damage: -3 } },
  { id: "h4", name: "Лёгкий сплав", detail: "Скорость пули +90.", branch: "hunter", cost: 1, requires: ["h2"], x: 286, y: 150, icon: "speed", rarity: "common", effects: { bulletSpeed: 90 } },
  { id: "h5", name: "Меткость", detail: "Шанс крита +7%.", branch: "hunter", cost: 2, requires: ["h2"], x: 232, y: 240, icon: "crosshair", rarity: "rare", effects: { critChance: 0.07 } },
  { id: "h6", name: "Разрывные", detail: "Множитель крита +0.25.", branch: "hunter", cost: 2, requires: ["h3"], x: 370, y: 280, icon: "blade", rarity: "rare", effects: { critMultiplier: 0.25 } },
  { id: "h7", name: "Двойной спуск", detail: "Скорострельность +0.035 сек.", branch: "hunter", cost: 2, requires: ["h4", "h5"], x: 156, y: 214, icon: "bolt", rarity: "rare", effects: { fireInterval: -0.035 } },
  { id: "h8", name: "Игла", detail: "Пули пробивают +1 цель.", branch: "hunter", cost: 2, requires: ["h5"], x: 176, y: 330, icon: "target", rarity: "rare", effects: { pierce: 1 } },
  { id: "h9", name: "Фокус", detail: "+10 к урону.", branch: "hunter", cost: 3, requires: ["h6"], x: 400, y: 372, icon: "radar", rarity: "epic", effects: { damage: 10 } },
  { id: "h10", name: "Шквал", detail: "+1 снаряд, скорострельность +0.02 сек.", branch: "hunter", cost: 3, requires: ["h8"], x: 120, y: 424, icon: "split", rarity: "epic", effects: { multishot: 1, fireInterval: -0.02 } },
  { id: "h11", name: "Разлом", detail: "Пробитие +1 и крит +8%.", branch: "hunter", cost: 4, requires: ["h9"], x: 292, y: 452, icon: "blade", rarity: "legendary", effects: { pierce: 1, critChance: 0.08 } },
  // Намеренно ослаблен относительно прежней версии.
  { id: "h12", name: "Гиперрезонанс", detail: "+11 урона и +0.2 к множителю крита.", branch: "hunter", cost: 5, requires: ["h10", "h11"], x: 212, y: 540, icon: "orbit", rarity: "mythic", effects: { damage: 11, critMultiplier: 0.2 } },
  { id: "dash", name: "Фазовый разгон", detail: "Открывает слайд: рывок с ножем и неуязвимостью. Пробел / Shift.", branch: "hunter", cost: 2, requires: ["h9"], x: 460, y: 450, icon: "speed", rarity: "rare", effects: { dashUnlocked: 1 } },
  { id: "dash_dist", name: "Инерция", detail: "+90 к длине слайда.", branch: "hunter", cost: 2, requires: ["dash"], x: 360, y: 530, icon: "orbit", rarity: "rare", effects: { dashDistance: 90 } },
  { id: "dash_cd", name: "Быстрый возврат", detail: "−0.9 сек. к перезарядке слайда.", branch: "hunter", cost: 2, requires: ["dash"], x: 600, y: 555, icon: "pulse", rarity: "rare", effects: { dashCooldown: -0.9 } },
  { id: "dash_power", name: "Кромсатель", detail: "+60 к урону ножа во время слайда.", branch: "hunter", cost: 3, requires: ["dash_dist", "dash_cd"], x: 480, y: 565, icon: "blade", rarity: "epic", effects: { dashDamage: 60 } },
  // Слабые добавления: дешёвые, но честные.
  { id: "h13", name: "Точный ствол", detail: "+4 к урону. Слабый, но дешёвый апгрейд.", branch: "hunter", cost: 1, requires: ["h1"], x: 330, y: 100, icon: "bolt", rarity: "common", effects: { damage: 4 } },
  { id: "h14", name: "Кустарный патрон", detail: "+2 к урону и +1% к криту.", branch: "hunter", cost: 1, requires: ["h5"], x: 96, y: 296, icon: "target", rarity: "common", effects: { damage: 2, critChance: 0.01 } },
  { id: "h15", name: "Импульсный режим", detail: "Скорострельность +0.025 сек. Небольшой прирост.", branch: "hunter", cost: 2, requires: ["h11"], x: 330, y: 590, icon: "pulse", rarity: "uncommon", effects: { fireInterval: -0.025 } },

  // ─── WARDEN: живучесть ──────────────────────────────────────────────────
  { id: "w1", name: "Кевларовая сетка", detail: "+25 к максимальному здоровью.", branch: "warden", cost: 1, requires: ["core"], x: 600, y: 150, icon: "shield", rarity: "common", effects: { maxHealth: 25 } },
  { id: "w2", name: "Пластины", detail: "+22 к здоровью.", branch: "warden", cost: 1, requires: ["w1"], x: 545, y: 215, icon: "chip", rarity: "common", effects: { maxHealth: 22 } },
  { id: "w3", name: "Рефлекс", detail: "+20 к скорости передвижения.", branch: "warden", cost: 1, requires: ["w1"], x: 655, y: 215, icon: "speed", rarity: "common", effects: { moveSpeed: 20 } },
  { id: "w4", name: "Терморегуляция", detail: "Урон по тебе снижен на 4%.", branch: "warden", cost: 2, requires: ["w2"], x: 495, y: 292, icon: "shield", rarity: "rare", effects: { damageReduction: 0.04 } },
  { id: "w5", name: "Биоволокно", detail: "+30 к здоровью и +6 к лечению за убийство.", branch: "warden", cost: 2, requires: ["w3"], x: 705, y: 292, icon: "heart", rarity: "rare", effects: { maxHealth: 30, killHeal: 6 } },
  // Регенерация намеренно ослаблена: окна и аномалии должны ощущаться.
  { id: "w6", name: "Регенерация", detail: "Восстановление 0.9 HP/сек после урона.", branch: "warden", cost: 2, requires: ["w2"], x: 560, y: 308, icon: "pulse", rarity: "rare", effects: { regen: 0.9 } },
  { id: "w7", name: "Компенсаторы", detail: "+16 скорости и −3% урона.", branch: "warden", cost: 2, requires: ["w3"], x: 640, y: 308, icon: "orbit", rarity: "rare", effects: { moveSpeed: 16, damageReduction: 0.03 } },
  { id: "w8", name: "Абляция", detail: "Урон по тебе снижен на 7%.", branch: "warden", cost: 3, requires: ["w4", "w6"], x: 510, y: 398, icon: "shield", rarity: "epic", effects: { damageReduction: 0.07 } },
  { id: "w9", name: "Пиявка", detail: "+5 здоровья за каждое убийство.", branch: "warden", cost: 3, requires: ["w6", "w7"], x: 600, y: 404, icon: "eye", rarity: "epic", effects: { killHeal: 5 } },
  { id: "w10", name: "Второе дыхание", detail: "+1.4 HP/сек и +14 к здоровью.", branch: "warden", cost: 3, requires: ["w7", "w5"], x: 690, y: 398, icon: "heart", rarity: "epic", effects: { regen: 1.4, maxHealth: 14 } },
  { id: "w11", name: "Бастион", detail: "+50 к здоровью и −5% урона.", branch: "warden", cost: 4, requires: ["w8", "w9"], x: 545, y: 492, icon: "chip", rarity: "legendary", effects: { maxHealth: 50, damageReduction: 0.05 } },
  { id: "w12", name: "Нулевой контур", detail: "−7% урона, +1.6 HP/сек.", branch: "warden", cost: 5, requires: ["w9", "w10"], x: 655, y: 492, icon: "orbit", rarity: "mythic", effects: { damageReduction: 0.07, regen: 1.6 } },
  { id: "w13", name: "Нанитный каркас", detail: "+18 к здоровью. Слабый, но дешёвый апгрейд.", branch: "warden", cost: 1, requires: ["w2"], x: 600, y: 260, icon: "chip", rarity: "common", effects: { maxHealth: 18 } },
  { id: "w14", name: "Стабилизатор", detail: "+3 к лечению за убийство и +12 здоровья.", branch: "warden", cost: 2, requires: ["w8"], x: 415, y: 500, icon: "heart", rarity: "rare", effects: { killHeal: 3, maxHealth: 12 } },
  { id: "w15", name: "Криптокамера", detail: "+22 к здоровью и −2% урона.", branch: "warden", cost: 3, requires: ["w12"], x: 700, y: 560, icon: "shield", rarity: "epic", effects: { maxHealth: 22, damageReduction: 0.02 } },

  // ─── ORACLE: добыча и данные ────────────────────────────────────────────
  { id: "o1", name: "Чёрный рынок", detail: "+10% кредитов с каждой сети.", branch: "oracle", cost: 1, requires: ["core"], x: 750, y: 106, icon: "coins", rarity: "common", effects: { rewardMultiplier: 0.1 } },
  { id: "o2", name: "Дамп данных", detail: "+8% опыта за сеанс.", branch: "oracle", cost: 1, requires: ["o1"], x: 830, y: 168, icon: "chip", rarity: "common", effects: { xpMultiplier: 0.08 } },
  { id: "o3", name: "Тихий вход", detail: "−3% урона и +10 к скорости.", branch: "oracle", cost: 1, requires: ["o1"], x: 750, y: 210, icon: "eye", rarity: "common", effects: { damageReduction: 0.03, moveSpeed: 10 } },
  { id: "o4", name: "Тайник", detail: "+10% кредитов.", branch: "oracle", cost: 2, requires: ["o2"], x: 894, y: 150, icon: "coins", rarity: "rare", effects: { rewardMultiplier: 0.1 } },
  { id: "o5", name: "Криптомодуль", detail: "+7% опыта и +5% кредитов.", branch: "oracle", cost: 2, requires: ["o2"], x: 948, y: 240, icon: "radar", rarity: "rare", effects: { xpMultiplier: 0.07, rewardMultiplier: 0.05 } },
  { id: "o6", name: "Маскировка", detail: "Урон по тебе снижен на 5%.", branch: "oracle", cost: 2, requires: ["o3"], x: 810, y: 280, icon: "shield", rarity: "rare", effects: { damageReduction: 0.05 } },
  { id: "o7", name: "Слияние", detail: "+12% кредитов.", branch: "oracle", cost: 3, requires: ["o4", "o5"], x: 1024, y: 214, icon: "bolt", rarity: "epic", effects: { rewardMultiplier: 0.12 } },
  { id: "o8", name: "Нейроскан", detail: "+11% опыта и +6 к лечению.", branch: "oracle", cost: 3, requires: ["o5"], x: 1004, y: 330, icon: "target", rarity: "epic", effects: { xpMultiplier: 0.11, killHeal: 6 } },
  { id: "o9", name: "Фантом", detail: "−6% урона и +14 к скорости.", branch: "oracle", cost: 3, requires: ["o6"], x: 880, y: 372, icon: "eye", rarity: "epic", effects: { damageReduction: 0.06, moveSpeed: 14 } },
  { id: "o10", name: "Наследие", detail: "+16% опыта.", branch: "oracle", cost: 4, requires: ["o8"], x: 1060, y: 424, icon: "chip", rarity: "legendary", effects: { xpMultiplier: 0.16 } },
  { id: "o11", name: "Хронометраж", detail: "+9% кредитов и +9% опыта.", branch: "oracle", cost: 4, requires: ["o8", "o9"], x: 888, y: 452, icon: "pulse", rarity: "legendary", effects: { rewardMultiplier: 0.09, xpMultiplier: 0.09 } },
  // Намеренно ослаблен относительно прежней версии.
  { id: "o12", name: "Аномалия", detail: "+14% кредитов и −4% урона.", branch: "oracle", cost: 5, requires: ["o10", "o11"], x: 968, y: 540, icon: "orbit", rarity: "mythic", effects: { rewardMultiplier: 0.14, damageReduction: 0.04 } },
  { id: "magnet", name: "Магнит добычи", detail: "+90 к радиусу подбора опыта и денег.", branch: "oracle", cost: 1, requires: ["o3"], x: 740, y: 330, icon: "radar", rarity: "common", effects: { magnetRadius: 90 } },
  { id: "magnet2", name: "Тесла-катушка", detail: "+120 к радиусу подбора.", branch: "oracle", cost: 2, requires: ["magnet"], x: 760, y: 430, icon: "target", rarity: "rare", effects: { magnetRadius: 120 } },
  { id: "magnet3", name: "Аномальный приток", detail: "+150 к радиусу подбора.", branch: "oracle", cost: 3, requires: ["magnet2"], x: 680, y: 480, icon: "chip", rarity: "epic", effects: { magnetRadius: 150 } },
  { id: "o13", name: "Теневой брокер", detail: "+6% кредитов. Слабый, но дешёвый апгрейд.", branch: "oracle", cost: 1, requires: ["o1"], x: 860, y: 100, icon: "coins", rarity: "common", effects: { rewardMultiplier: 0.06 } },
  { id: "o14", name: "Профилировщик", detail: "+5% опыта. Небольшой прирост.", branch: "oracle", cost: 2, requires: ["o5"], x: 1090, y: 300, icon: "radar", rarity: "uncommon", effects: { xpMultiplier: 0.05 } },
  { id: "o15", name: "Чёрный сейф", detail: "+10% кредитов.", branch: "oracle", cost: 3, requires: ["o10"], x: 1120, y: 480, icon: "coins", rarity: "epic", effects: { rewardMultiplier: 0.1 } },

  // ─── Слоты инвентаря зелий ──────────────────────────────────────────────
  { id: "slot1", name: "Слот инвентаря I", detail: "+1 слот для зелий в инвентаре.", branch: "oracle", cost: 1, requires: ["o3"], x: 830, y: 240, icon: "chip", rarity: "uncommon", effects: { inventorySlots: 1 } },
  { id: "slot2", name: "Слот инвентаря II", detail: "+1 слот для зелий в инвентаре.", branch: "oracle", cost: 2, requires: ["slot1"], x: 890, y: 320, icon: "chip", rarity: "rare", effects: { inventorySlots: 1 } },
  { id: "slot3", name: "Слот инвентаря III", detail: "+1 слот для зелий в инвентаре.", branch: "oracle", cost: 3, requires: ["slot2"], x: 960, y: 390, icon: "chip", rarity: "epic", effects: { inventorySlots: 1 } },
];

export const SKILL_MAP: Record<string, SkillDefinition> = Object.fromEntries(SKILLS.map((skill) => [skill.id, skill]));

/** Skill ids that expand the potion inventory. */
export const SLOT_SKILL_IDS = ["slot1", "slot2", "slot3"];

export const MODULES: ModuleDefinition[] = [
  { id: "resonator", name: "Резонатор", detail: "+3 к урону за уровень.", icon: "bolt", maxLevel: 5, baseCost: 190, step: 190, effects: { damage: 3 } },
  { id: "cooler", name: "Охлаждение", detail: "−0.012 сек. к интервалу за уровень.", icon: "pulse", maxLevel: 5, baseCost: 230, step: 240, effects: { fireInterval: -0.012 } },
  { id: "plating", name: "Броневые пластины", detail: "+14 к здоровью за уровень.", icon: "shield", maxLevel: 5, baseCost: 200, step: 205, effects: { maxHealth: 14 } },
  { id: "servo", name: "Сервоприводы", detail: "+9 к скорости за уровень.", icon: "speed", maxLevel: 5, baseCost: 170, step: 170, effects: { moveSpeed: 9 } },
  { id: "fence", name: "Скупщик", detail: "+4% кредитов за уровень.", icon: "coins", maxLevel: 5, baseCost: 260, step: 270, effects: { rewardMultiplier: 0.04 } },
  { id: "scope", name: "Прицел", detail: "+2% к шансу крита за уровень.", icon: "crosshair", maxLevel: 5, baseCost: 240, step: 250, effects: { critChance: 0.02 } },
];

export const MODULE_MAP: Record<string, ModuleDefinition> = Object.fromEntries(MODULES.map((module) => [module.id, module]));

export function moduleCost(module: ModuleDefinition, currentLevel: number): number {
  return module.baseCost + module.step * currentLevel;
}

export function isSkillUnlocked(skillId: string, purchased: string[]): boolean {
  const skill = SKILL_MAP[skillId];
  if (!skill) return false;
  if (skill.id === SKILL_ROOT_ID) return true;
  if (purchased.includes(skill.id)) return false;
  return skill.requires.every((requirement) => purchased.includes(requirement));
}

export function totalAbilityPoints(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return 1 + (safeLevel - 1) + Math.floor((safeLevel - 1) / 2);
}
