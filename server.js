#!/usr/bin/env node
// NIGHTWIRE — сервер игры и аккаунтов на Node.js (порт 8000).
// Запуск: node server.js     Туннель: cloudpub http 8000
// Аккаунты и прогресс хранятся в accounts.json рядом с этим файлом.

import { createHash, randomBytes } from "node:crypto";
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = join(root, "dist");
const dbFile = join(root, "accounts.json");
const port = Number(process.env.PORT || 8000);
const host = "0.0.0.0";
const NICK_RE = /^[A-Za-z0-9_-]{3,20}$/;
const SKILL_COSTS = {
  core: 0,
  h1: 1, h2: 1, h3: 2, h4: 1, h5: 2, h6: 2, h7: 2, h8: 2, h9: 3, h10: 3, h11: 4, h12: 5,
  dash: 2, dash_dist: 2, dash_cd: 2, dash_power: 3,
  w1: 1, w2: 1, w3: 1, w4: 2, w5: 2, w6: 2, w7: 2, w8: 3, w9: 3, w10: 3, w11: 4, w12: 5,
  o1: 1, o2: 1, o3: 1, o4: 2, o5: 2, o6: 2, o7: 3, o8: 3, o9: 3, o10: 4, o11: 4, o12: 5,
  magnet: 1, magnet2: 2, magnet3: 3,
};
const SKILL_COSTS = {
  core: 0,
  h1: 1, h2: 1, h3: 2, h4: 1, h5: 2, h6: 2, h7: 2, h8: 2, h9: 3, h10: 3, h11: 4, h12: 5,
  dash: 2, dash_dist: 2, dash_cd: 2, dash_power: 3,
  w1: 1, w2: 1, w3: 1, w4: 2, w5: 2, w6: 2, w7: 2, w8: 3, w9: 3, w10: 3, w11: 4, w12: 5,
  o1: 1, o2: 1, o3: 1, o4: 2, o5: 2, o6: 2, o7: 3, o8: 3, o9: 3, o10: 4, o11: 4, o12: 5,
  magnet: 1, magnet2: 2, magnet3: 3,
};

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8", ".png": "image/png",
  ".jpg": "image/jpeg", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8",
  ".exe": "application/octet-stream",
};

function ensureBuild() {
  if (existsSync(join(dist, "index.html"))) return;
  console.log("[NIGHTWIRE] Папка dist/ не найдена — выполняется сборка...");
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const result = spawnSync(npm, ["run", "build"], { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) process.exit(result.status || 1);
}

function loadDb() {
  try {
    const data = JSON.parse(readFileSync(dbFile, "utf8"));
    data.accounts ||= {};
    data.tokens ||= {};
    return data;
  } catch {
    return { accounts: {}, tokens: {} };
  }
}
const saveDb = (db) => writeFileSync(dbFile, JSON.stringify(db, null, 2), "utf8");
const hashPassword = (password, salt) => createHash("sha256").update(`${salt}:${password}`).digest("hex");
function leaderboardScore(save, metric) {
  if (metric === "credits") return Math.max(0, Math.floor(Number(save.credits) || 0));
  if (metric === "hacked") return Array.isArray(save.hackedComputers) ? save.hackedComputers.length : 0;
  const level = Math.max(1, Math.floor(Number(save.level) || 1));
  const totalPoints = 1 + (level - 1) + Math.floor((level - 1) / 2);
  const spent = (Array.isArray(save.skills) ? save.skills : []).reduce((sum, id) => sum + (id === "core" ? 0 : (SKILL_COSTS[id] || 0)), 0);
  return Math.max(0, totalPoints - spent);
}

function fallbackScore(save, metric) {
  if (metric === "credits") return Math.max(0, Math.floor(Number(save.credits) || 0));
  if (metric === "hacked") return Array.isArray(save.hackedComputers) ? save.hackedComputers.length : 0;
  const level = Math.max(1, Math.floor(Number(save.level) || 1));
  const total = 1 + (level - 1) + Math.floor((level - 1) / 2);
  const spent = (Array.isArray(save.skills) ? save.skills : []).reduce((sum, id) => sum + (id === "core" ? 0 : (SKILL_COSTS[id] || 0)), 0);
  return Math.max(0, total - spent);
}

function sendJson(response, code, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  response.end(body);
}

function readBody(request) {
  return new Promise((resolve) => {
    let data = "";
    request.on("data", (chunk) => {
      data += chunk;
      if (data.length > 1_000_000) request.destroy();
    });
    request.on("end", () => {
      try { resolve(JSON.parse(data || "{}")); } catch { resolve({}); }
    });
    request.on("error", () => resolve({}));
  });
}

async function handleApi(request, response, url) {
  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
    });
    response.end();
    return true;
  }

  if (url.pathname === "/api/health" && request.method === "GET") {
    sendJson(response, 200, { ok: true, accounts: true });
    return true;
  }

  if (url.pathname === "/api/leaderboard" && request.method === "GET") {
    const metric = url.searchParams.get("type") || "credits";
    if (!["credits", "skillPoints", "hacked"].includes(metric)) {
      sendJson(response, 400, { error: "bad_metric" });
      return true;
    }
    const db = loadDb();
    const rows = [];
    for (const account of Object.values(db.accounts)) {
      const progress = account.progress || {};
      const save = progress.save || {};
      if (!Object.keys(save).length) continue;
      const raw = progress.scores?.[metric];
      const score = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : leaderboardScore(save, metric);
      rows.push({ nickname: account.nickname || "???", score });
    }
    rows.sort((a, b) => (b.score - a.score) || a.nickname.localeCompare(b.nickname));
    sendJson(response, 200, { metric, entries: rows.slice(0, 100).map((row, index) => ({ rank: index + 1, ...row })) });
    return true;
  }

  if ((url.pathname === "/api/register" || url.pathname === "/api/login") && request.method === "POST") {
    const body = await readBody(request);
    const nickname = String(body.nickname || "").trim();
    const password = String(body.password || "");
    if (!NICK_RE.test(nickname)) return sendJson(response, 400, { error: "errNickFormat" }), true;
    if (password.length < 4) return sendJson(response, 400, { error: "errPasswordShort" }), true;

    const db = loadDb();
    const key = nickname.toLowerCase();
    if (url.pathname === "/api/register") {
      if (db.accounts[key]) return sendJson(response, 409, { error: "errNickTaken" }), true;
      const salt = randomBytes(8).toString("hex");
      db.accounts[key] = {
        nickname, salt, hash: hashPassword(password, salt),
        progress: null, createdAt: new Date().toISOString(),
      };
    } else {
      const account = db.accounts[key];
      if (!account || hashPassword(password, account.salt) !== account.hash) {
        return sendJson(response, 401, { error: "errBadLogin" }), true;
      }
    }
    const token = randomBytes(24).toString("hex");
    db.tokens[token] = key;
    saveDb(db);
    sendJson(response, 200, { token, nickname: db.accounts[key].nickname });
    return true;
  }

  if (url.pathname === "/api/progress" && request.method === "GET") {
    const token = url.searchParams.get("token") || "";
    const db = loadDb();
    const key = db.tokens[token];
    if (!key || !db.accounts[key]) return sendJson(response, 401, { error: "errBadLogin" }), true;
    sendJson(response, 200, { progress: db.accounts[key].progress || null });
    return true;
  }

  if (url.pathname === "/api/progress" && request.method === "PUT") {
    const body = await readBody(request);
    const db = loadDb();
    const key = db.tokens[String(body.token || "")];
    if (!key || !db.accounts[key]) return sendJson(response, 401, { error: "errBadLogin" }), true;
    if (!body.progress || typeof body.progress !== "object") return sendJson(response, 400, { error: "bad_progress" }), true;
    db.accounts[key].progress = body.progress;
    saveDb(db);
    sendJson(response, 200, { ok: true, updatedAt: body.progress.updatedAt || null });
    return true;
  }

  if (url.pathname.startsWith("/api/")) {
    sendJson(response, 404, { error: "not_found" });
    return true;
  }
  return false;
}

ensureBuild();

const server = createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  if (await handleApi(request, response, url)) return;

  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/index.html";
  const resolved = normalize(join(dist, pathname));
  if (!resolved.startsWith(normalize(dist + sep))) {
    response.writeHead(403).end("403 — доступ запрещён");
    return;
  }
  if (!existsSync(resolved) || !statSync(resolved).isFile()) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("404 — файл не найден");
    return;
  }
  response.writeHead(200, {
    "Content-Type": MIME[extname(resolved).toLowerCase()] || "application/octet-stream",
    "Content-Length": statSync(resolved).size,
    "Cache-Control": "no-cache, no-store, must-revalidate",
    "Access-Control-Allow-Origin": "*",
  });
  createReadStream(resolved).pipe(response);
});

server.listen(port, host, () => {
  console.log("=".repeat(58));
  console.log(" NIGHTWIRE — сервер игры запущен");
  console.log(` Локально:  http://localhost:${port}`);
  console.log(` Сеть:     http://${host}:${port}`);
  console.log(` Cloudpub:  cloudpub http ${port}`);
  console.log(" Аккаунты:  accounts.json");
  console.log(" Остановка: Ctrl+C");
  console.log("=".repeat(58));
});
