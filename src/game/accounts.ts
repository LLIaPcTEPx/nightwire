import { SKILL_MAP, totalAbilityPoints } from "./skills";
import type { LeaderboardEntry, LeaderboardMetric, SaveData } from "./types";

export interface AccountSession {
  nickname: string;
  token: string;
  mode: "cloud" | "local";
}

export interface CloudProgress {
  save: SaveData;
  updatedAt: string;
  scores?: Record<LeaderboardMetric, number>;
}

export type AccountErrorCode =
  | "errNickFormat"
  | "errNickTaken"
  | "errPasswordShort"
  | "errPasswordMatch"
  | "errBadLogin"
  | "errNetwork";

export class AccountError extends Error {
  code: AccountErrorCode;
  constructor(code: AccountErrorCode) {
    super(code);
    this.code = code;
  }
}

const SESSION_KEY = "nightwire-session";
const LOCAL_DB_KEY = "nightwire-accounts";
const API_ORIGIN_KEY = "nightwire-account-server";
/** Same-origin on the website; the local server when running inside the .exe. */
function apiBase(): string {
  const protocol = typeof location !== "undefined" ? location.protocol : "http:";
  if (/^https?:$/.test(protocol)) return "/api";
  try {
    const configured = localStorage.getItem(API_ORIGIN_KEY);
    if (configured) return `${new URL(configured).origin}/api`;
  } catch {
    // Use localhost for a portable desktop app with the local server.
  }
  return "http://localhost:8000/api";
}

export function loadAccountServer(): string {
  try { return localStorage.getItem(API_ORIGIN_KEY) || "http://localhost:8000"; }
  catch { return "http://localhost:8000"; }
}

export function configureAccountServer(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    try { localStorage.removeItem(API_ORIGIN_KEY); } catch { /* ignore */ }
    serverAvailable = null;
    return "http://localhost:8000";
  }
  let url: URL;
  try {
    url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error("Invalid server URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Invalid server protocol");
  const origin = url.origin;
  try { localStorage.setItem(API_ORIGIN_KEY, origin); } catch { /* ignore */ }
  serverAvailable = null;
  return origin;
}

interface LocalAccount {
  nickname: string;
  salt: string;
  hash: string;
  progress: CloudProgress | null;
}

type LocalDb = Record<string, LocalAccount>;

let serverAvailable: boolean | null = null;

function randomHex(bytes = 16): string {
  const array = new Uint8Array(bytes);
  crypto.getRandomValues(array);
  return Array.from(array, (value) => value.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  if (crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
  }
  // Very old browsers: still better than storing plain text.
  return btoa(`${salt}:${password}`);
}

function readLocalDb(): LocalDb {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_DB_KEY) || "{}") as LocalDb;
  } catch {
    return {};
  }
}

function writeLocalDb(db: LocalDb): void {
  localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(db));
}

export function validateNickname(nickname: string): boolean {
  return /^[A-Za-z0-9_-]{3,20}$/.test(nickname.trim());
}

/** The API only exists when the game is served by server.py / server.js. */
export async function checkServer(force = false): Promise<boolean> {
  if (!force && serverAvailable !== null) return serverAvailable;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    let response: Response;
    try {
      response = await fetch(`${apiBase()}/health`, { signal: controller.signal, cache: "no-store" });
    } finally {
      clearTimeout(timer);
    }
    serverAvailable = response.ok;
  } catch {
    serverAvailable = false;
  }
  return serverAvailable;
}

export function loadSession(): AccountSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AccountSession;
    return parsed?.nickname && parsed?.token ? parsed : null;
  } catch {
    return null;
  }
}

function storeSession(session: AccountSession | null): void {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage failures.
  }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBase()}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    });
  } catch {
    throw new AccountError("errNetwork");
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = (payload as { error?: string }).error;
    throw new AccountError((code as AccountErrorCode) || "errNetwork");
  }
  return payload as T;
}

export async function register(nickname: string, password: string, confirm: string): Promise<AccountSession> {
  const name = nickname.trim();
  if (!validateNickname(name)) throw new AccountError("errNickFormat");
  if (password.length < 4) throw new AccountError("errPasswordShort");
  if (password !== confirm) throw new AccountError("errPasswordMatch");

  if (await checkServer(true)) {
    const result = await api<{ token: string; nickname: string }>("/register", {
      method: "POST",
      body: JSON.stringify({ nickname: name, password }),
    });
    const session: AccountSession = { nickname: result.nickname, token: result.token, mode: "cloud" };
    storeSession(session);
    return session;
  }

  const db = readLocalDb();
  const key = name.toLowerCase();
  if (db[key]) throw new AccountError("errNickTaken");
  const salt = randomHex(8);
  db[key] = { nickname: name, salt, hash: await hashPassword(password, salt), progress: null };
  writeLocalDb(db);
  const session: AccountSession = { nickname: name, token: `local-${key}`, mode: "local" };
  storeSession(session);
  return session;
}

export async function login(nickname: string, password: string): Promise<AccountSession> {
  const name = nickname.trim();
  if (!validateNickname(name)) throw new AccountError("errNickFormat");

  if (await checkServer(true)) {
    const result = await api<{ token: string; nickname: string }>("/login", {
      method: "POST",
      body: JSON.stringify({ nickname: name, password }),
    });
    const session: AccountSession = { nickname: result.nickname, token: result.token, mode: "cloud" };
    storeSession(session);
    return session;
  }

  const db = readLocalDb();
  const account = db[name.toLowerCase()];
  if (!account) throw new AccountError("errBadLogin");
  const hash = await hashPassword(password, account.salt);
  if (hash !== account.hash) throw new AccountError("errBadLogin");
  const session: AccountSession = { nickname: account.nickname, token: `local-${name.toLowerCase()}`, mode: "local" };
  storeSession(session);
  return session;
}

export function logout(): void {
  storeSession(null);
}

export async function fetchProgress(session: AccountSession): Promise<CloudProgress | null> {
  if (session.mode === "cloud") {
    const result = await api<{ progress: CloudProgress | null }>(`/progress?token=${encodeURIComponent(session.token)}`);
    return result.progress;
  }
  const account = readLocalDb()[session.nickname.toLowerCase()];
  return account?.progress ?? null;
}

export async function pushProgress(session: AccountSession, save: SaveData): Promise<CloudProgress> {
  const spent = (save.skills || []).reduce((sum, id) => sum + (id === "core" ? 0 : (SKILL_MAP[id]?.cost ?? 0)), 0);
  const scores: Record<LeaderboardMetric, number> = {
    credits: Math.max(0, Math.floor(save.credits || 0)),
    skillPoints: Math.max(0, totalAbilityPoints(save.level || 1) - spent),
    hacked: (save.hackedComputers || []).length,
  };
  const progress: CloudProgress = { save, updatedAt: new Date().toISOString(), scores };
  if (session.mode === "cloud") {
    await api("/progress", {
      method: "PUT",
      body: JSON.stringify({ token: session.token, progress }),
    });
    return progress;
  }
  const db = readLocalDb();
  const key = session.nickname.toLowerCase();
  if (db[key]) {
    db[key].progress = progress;
    writeLocalDb(db);
  }
  return progress;
}


export async function fetchLeaderboard(metric: LeaderboardMetric): Promise<LeaderboardEntry[]> {
  if (!(await checkServer(true))) throw new AccountError("errNetwork");
  const result = await api<{ entries: LeaderboardEntry[] }>(`/leaderboard?type=${encodeURIComponent(metric)}`);
  return Array.isArray(result.entries) ? result.entries : [];
}
