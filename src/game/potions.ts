import { useCallback, useEffect, useRef, useState } from "react";
import { WALL_IDS } from "./walls";
import type { PotionEffects, PotionId, ShopListing, ShopStock } from "./types";

/**
 * NIGHTWIRE potion economy.
 *
 * Three potions are sold by the merchant (stock rerolls every 5 minutes) and
 * can drop from endless-mode chests. One potion always occupies exactly one
 * inventory slot — they never stack — but drinking the same potion twice
 * EXTENDS its timer: remaining seconds + the full duration.
 */
export interface PotionDefinition {
  id: PotionId;
  price: number;
  duration: number;
  color: string;
  glow: string;
  /** Merchant rarity weight — higher = appears more often. */
  shopWeight: number;
  /** Chest drop weight (endless) — higher = drops more often. */
  dropWeight: number;
}

export const POTIONS: Record<PotionId, PotionDefinition> = {
  strength: {
    id: "strength",
    price: 500,
    duration: 10,
    color: "#ff5b5b",
    glow: "rgba(255, 91, 91, .55)",
    shopWeight: 0.3,
    dropWeight: 2,
  },
  speed: {
    id: "speed",
    price: 250,
    duration: 10,
    color: "#5bc8ff",
    glow: "rgba(91, 200, 255, .55)",
    shopWeight: 0.85,
    dropWeight: 5,
  },
  regen: {
    id: "regen",
    price: 400,
    duration: 10,
    color: "#8dff6b",
    glow: "rgba(141, 255, 107, .55)",
    shopWeight: 0.55,
    dropWeight: 3,
  },
};

export const POTION_IDS: PotionId[] = ["strength", "speed", "regen"];

/** Play the drink animation first, then apply the effect. */
export const DRINK_ANIM_MS = 650;

/** The merchant restocks his shelf every 5 minutes. */
export const SHOP_RESTOCK_MS = 5 * 60 * 1000;

export const EMPTY_EFFECTS: PotionEffects = { strength: 0, speed: 0, regen: 0 };

/** Bigger bundles are rarer: 1× is common, 5× almost never shows up. */
function rollBundleCount(): number {
  const roll = Math.random();
  if (roll < 0.34) return 1;
  if (roll < 0.61) return 2;
  if (roll < 0.8) return 3;
  if (roll < 0.92) return 4;
  return 5;
}

/** Reroll the merchant shelf. Strength is rarest, speed is almost always there.
 *  Walls are staple goods: each type usually shows up in small bundles. */
export function rollShopStock(): ShopListing[] {
  const listings: ShopListing[] = [];
  for (const id of POTION_IDS) {
    const def = POTIONS[id];
    if (Math.random() <= def.shopWeight) {
      listings.push({ id, count: rollBundleCount() });
    }
  }
  for (const id of WALL_IDS) {
    if (Math.random() <= 0.66) {
      listings.push({ id, count: 1 + Math.floor(Math.random() * 3) });
    }
  }
  if (listings.length === 0) {
    listings.push({ id: "speed", count: 1 });
    listings.push({ id: "light", count: 1 });
  }
  return listings;
}

export function makeShopStock(now = Date.now()): ShopStock {
  return { listings: rollShopStock(), restockAt: now + SHOP_RESTOCK_MS };
}

/** Reroll if the timer expired. Returns the same stock when nothing changed. */
export function refreshShopStock(shop: ShopStock, now = Date.now()): ShopStock {
  if (now < shop.restockAt && shop.listings.length > 0) return shop;
  return makeShopStock(now);
}

/**
 * Endless chest drop: the rare slot can hold a potion instead of a skill
 * upgrade. More expensive potions drop much less often.
 */
export function rollChestPotion(): PotionId | null {
  if (Math.random() > 0.45) return null;
  const total = POTION_IDS.reduce((sum, id) => sum + POTIONS[id].dropWeight, 0);
  let roll = Math.random() * total;
  for (const id of POTION_IDS) {
    roll -= POTIONS[id].dropWeight;
    if (roll <= 0) return id;
  }
  return "speed";
}

export function formatMmSs(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(safe / 60);
  return `${String(minutes).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

export interface PotionRuntime {
  effects: PotionEffects;
  /** Drink a potion: the animation plays first, then the effect stacks in. */
  drink: (id: PotionId) => void;
  reset: () => void;
}

/**
 * Shared potion-effect timers. Timers run in real time: drinking the same
 * potion again adds the full duration to whatever seconds are still left.
 */
export function usePotionEffects(): PotionRuntime {
  const [effects, setEffects] = useState<PotionEffects>(EMPTY_EFFECTS);
  const pending = useRef<number[]>([]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setEffects((current) => {
        if (current.strength <= 0 && current.speed <= 0 && current.regen <= 0) return current;
        return {
          strength: Math.max(0, current.strength - 0.2),
          speed: Math.max(0, current.speed - 0.2),
          regen: Math.max(0, current.regen - 0.2),
        };
      });
    }, 200);
    return () => {
      window.clearInterval(interval);
      for (const timer of pending.current) window.clearTimeout(timer);
      pending.current = [];
    };
  }, []);

  const drink = useCallback((id: PotionId) => {
    const timer = window.setTimeout(() => {
      setEffects((current) => ({
        ...current,
        [id]: Math.max(0, current[id]) + POTIONS[id].duration,
      }));
    }, DRINK_ANIM_MS);
    pending.current.push(timer);
  }, []);

  const reset = useCallback(() => setEffects(EMPTY_EFFECTS), []);

  return { effects, drink, reset };
}
