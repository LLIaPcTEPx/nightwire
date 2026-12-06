/**
 * Graphics quality presets. "high" is the game exactly as designed; lower
 * presets remove work (glow, particles, textures, animations, pixel density)
 * so the frame rate RISES on weak devices. No preset caps the frame rate.
 */
export type GraphicsLevel = "low" | "medium" | "high";

export interface GraphicsConfig {
  level: GraphicsLevel;
  /** Cap on device pixel ratio — the single biggest fill-rate saving. */
  dprCap: number;
  /** Global multiplier for canvas glow / shadowBlur (0 disables shadows). */
  shadowStrength: number;
  /** Multiplier for explosion and impact particle counts. */
  particles: number;
  /** Hard ceiling on simultaneous particles. */
  maxParticles: number;
  /** Bullet streaks, vignette and floor glow gradients. */
  trail: boolean;
  vignette: boolean;
  /** Background grid, star dust and world marker crosses. */
  grid: boolean;
  markers: boolean;
  /** How often (ms) the combat HUD re-renders. */
  hudInterval: number;
}

export const GRAPHICS_ORDER: GraphicsLevel[] = ["low", "medium", "high"];

export const GRAPHICS_PRESETS: Record<GraphicsLevel, GraphicsConfig> = {
  low: {
    level: "low",
    dprCap: 1,
    shadowStrength: 0,
    particles: 0.3,
    maxParticles: 90,
    trail: false,
    vignette: false,
    grid: false,
    markers: false,
    hudInterval: 220,
  },
  medium: {
    level: "medium",
    dprCap: 1.25,
    shadowStrength: 0.45,
    particles: 0.6,
    maxParticles: 220,
    trail: true,
    vignette: false,
    grid: true,
    markers: false,
    hudInterval: 150,
  },
  high: {
    level: "high",
    dprCap: 2,
    shadowStrength: 1,
    particles: 1,
    maxParticles: 600,
    trail: true,
    vignette: true,
    grid: true,
    markers: true,
    hudInterval: 110,
  },
};

export function graphicsConfig(level: GraphicsLevel): GraphicsConfig {
  return GRAPHICS_PRESETS[level] ?? GRAPHICS_PRESETS.high;
}

const KEY = "nightwire-graphics";
const FPS_KEY = "nightwire-show-fps";

export function loadGraphics(): GraphicsLevel {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === "low" || raw === "medium" || raw === "high") return raw;
  } catch {
    // Storage may be blocked; defaults still apply.
  }
  return "high";
}

export function saveGraphics(level: GraphicsLevel): void {
  try {
    localStorage.setItem(KEY, level);
  } catch {
    // Ignore storage failures.
  }
}

export function loadShowFps(): boolean {
  try {
    return localStorage.getItem(FPS_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveShowFps(value: boolean): void {
  try {
    localStorage.setItem(FPS_KEY, value ? "1" : "0");
  } catch {
    // Ignore storage failures.
  }
}
