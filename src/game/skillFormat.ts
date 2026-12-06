import type { StatKey } from "./skills";

export type StatKeyLike = StatKey;

export const EFFECT_LABELS: Record<StatKey, string> = {
  damage: "УРОН",
  fireInterval: "ИНТЕРВАЛ ОГНЯ",
  maxHealth: "ЗДОРОВЬЕ",
  moveSpeed: "СКОРОСТЬ",
  killHeal: "ЛЕЧЕНИЕ ЗА УБИЙСТВО",
  rewardMultiplier: "КРЕДИТЫ",
  damageReduction: "СНИЖЕНИЕ УРОНА",
  critChance: "ШАНС КРИТА",
  critMultiplier: "СИЛА КРИТА",
  bulletSpeed: "СКОРОСТЬ ПУЛИ",
  pierce: "ПРОБИТИЕ",
  multishot: "СНАРЯДОВ В ОЧЕРЕДИ",
  regen: "РЕГЕНЕРАЦИЯ",
  xpMultiplier: "ОПЫТ",
  dashUnlocked: "ФАЗОВЫЙ СЛАЙД",
  dashDistance: "ДЛИНА СЛАЙДА",
  dashCooldown: "ПЕРЕЗАРЯДКА СЛАЙДА",
  dashDamage: "УРОН НОЖА",
  magnetRadius: "РАДИУС МАГНИТА",
  inventorySlots: "СЛОТЫ ИНВЕНТАРЯ",
};

const PERCENT_KEYS: StatKey[] = [
  "rewardMultiplier",
  "damageReduction",
  "critChance",
  "xpMultiplier",
];

export function formatEffect(key: StatKey, value: number): string {
  if (key === "dashUnlocked") return "ВКЛ";
  if (key === "dashCooldown") return `${Number(value.toFixed(1))} с`;

  if (PERCENT_KEYS.includes(key)) {
    const percent = Math.round(value * 100);
    return `${percent > 0 ? "+" : ""}${percent}%`;
  }

  const rounded = Number.isInteger(value) ? value : Number(value.toFixed(3));
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded}`;
}
