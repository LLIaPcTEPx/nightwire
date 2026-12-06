#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
NIGHTWIRE — сервер игры и аккаунтов.

Запуск:
    python server.py                 # порт 8000
    set PORT=8080 && python server.py (Windows)

Аккаунты и прогресс хранятся в accounts.json рядом с этим файлом.
Публикация через туннель: cloudpub http 8000
"""

import hashlib
import json
import os
import re
import secrets
import subprocess
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
DB_FILE = ROOT / "accounts.json"
PORT = int(os.environ.get("PORT", "8000"))
HOST = "0.0.0.0"
LOCK = threading.Lock()
NICK_RE = re.compile(r"^[A-Za-z0-9_-]{3,20}$")
SKILL_COSTS = {
    "core": 0,
    "h1": 1, "h2": 1, "h3": 2, "h4": 1, "h5": 2, "h6": 2,
    "h7": 2, "h8": 2, "h9": 3, "h10": 3, "h11": 4, "h12": 5,
    "dash": 2, "dash_dist": 2, "dash_cd": 2, "dash_power": 3,
    "w1": 1, "w2": 1, "w3": 1, "w4": 2, "w5": 2, "w6": 2,
    "w7": 2, "w8": 3, "w9": 3, "w10": 3, "w11": 4, "w12": 5,
    "o1": 1, "o2": 1, "o3": 1, "o4": 2, "o5": 2, "o6": 2,
    "o7": 3, "o8": 3, "o9": 3, "o10": 4, "o11": 4, "o12": 5,
    "magnet": 1, "magnet2": 2, "magnet3": 3,
}
SKILL_COSTS = {
    "core": 0,
    "h1": 1, "h2": 1, "h3": 2, "h4": 1, "h5": 2, "h6": 2,
    "h7": 2, "h8": 2, "h9": 3, "h10": 3, "h11": 4, "h12": 5,
    "dash": 2, "dash_dist": 2, "dash_cd": 2, "dash_power": 3,
    "w1": 1, "w2": 1, "w3": 1, "w4": 2, "w5": 2, "w6": 2,
    "w7": 2, "w8": 3, "w9": 3, "w10": 3, "w11": 4, "w12": 5,
    "o1": 1, "o2": 1, "o3": 1, "o4": 2, "o5": 2, "o6": 2,
    "o7": 3, "o8": 3, "o9": 3, "o10": 4, "o11": 4, "o12": 5,
    "magnet": 1, "magnet2": 2, "magnet3": 3,
}

MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".ico": "image/x-icon",
    ".txt": "text/plain; charset=utf-8",
    ".exe": "application/octet-stream",
}


def ensure_build() -> None:
    if (DIST / "index.html").is_file():
        return
    print("[NIGHTWIRE] Папка dist/ не найдена — выполняется сборка...")
    npm = "npm.cmd" if os.name == "nt" else "npm"
    try:
        subprocess.run([npm, "run", "build"], cwd=ROOT, check=True)
    except (OSError, subprocess.CalledProcessError) as error:
        print(f"[NIGHTWIRE] Не удалось собрать игру: {error}", file=sys.stderr)
        raise SystemExit(1) from error


def load_db() -> dict:
    if not DB_FILE.exists():
        return {"accounts": {}, "tokens": {}}
    try:
        data = json.loads(DB_FILE.read_text(encoding="utf-8"))
        data.setdefault("accounts", {})
        data.setdefault("tokens", {})
        return data
    except (json.JSONDecodeError, OSError):
        return {"accounts": {}, "tokens": {}}


def save_db(db: dict) -> None:
    temp = DB_FILE.with_suffix(".tmp")
    temp.write_text(json.dumps(db, ensure_ascii=False, indent=2), encoding="utf-8")
    temp.replace(DB_FILE)


def password_hash(password: str, salt: str) -> str:
    return hashlib.sha256(f"{salt}:{password}".encode("utf-8")).hexdigest()


def leaderboard_score(save: dict, metric: str) -> int:
    if metric == "credits":
        return max(0, int(save.get("credits", 0) or 0))
    if metric == "hacked":
        return len(save.get("hackedComputers", []) or [])
    level = max(1, int(save.get("level", 1) or 1))
    total_points = 1 + (level - 1) + (level - 1) // 2
    spent = sum(SKILL_COSTS.get(skill, 0) for skill in (save.get("skills", []) or []) if skill != "core")
    return max(0, total_points - spent)


def fallback_score(save: dict, metric: str) -> int:
    if metric == "credits":
        return max(0, int(save.get("credits", 0) or 0))
    if metric == "hacked":
        return len(save.get("hackedComputers", []) or [])
    level = max(1, int(save.get("level", 1) or 1))
    points = 1 + (level - 1) + (level - 1) // 2
    spent = sum(SKILL_COSTS.get(skill, 0) for skill in (save.get("skills", []) or []) if skill != "core")
    return max(0, points - spent)


class GameHandler(SimpleHTTPRequestHandler):
    """Раздаёт dist/ и API аккаунтов, отдаёт .exe, запрещает кеширование."""

    # ── helpers ────────────────────────────────────────────────────────
    def _json(self, code: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def _body(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > 1_000_000:
            return {}
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            return {}

    def _account_by_token(self, db: dict, token: str):
        key = db["tokens"].get(token)
        return db["accounts"].get(key) if key else None

    # ── API ────────────────────────────────────────────────────────────
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Max-Age", "86400")
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            self._json(200, {"ok": True, "accounts": True})
            return
        if parsed.path == "/api/leaderboard":
            metric = (parse_qs(parsed.query).get("type") or ["credits"])[0]
            if metric not in ("credits", "skillPoints", "hacked"):
                self._json(400, {"error": "bad_metric"})
                return
            with LOCK:
                db = load_db()
                rows = []
                for account in db["accounts"].values():
                    progress = account.get("progress") or {}
                    save = progress.get("save") or {}
                    if not save:
                        continue
                    score = (progress.get("scores") or {}).get(metric)
                    if not isinstance(score, (int, float)):
                        score = leaderboard_score(save, metric)
                    rows.append({"nickname": account.get("nickname", "???"), "score": max(0, int(score))})
                rows.sort(key=lambda row: (-row["score"], row["nickname"].casefold()))
                entries = [{"rank": index + 1, **row} for index, row in enumerate(rows[:100])]
                self._json(200, {"metric": metric, "entries": entries})
            return
        if parsed.path == "/api/progress":
            token = (parse_qs(parsed.query).get("token") or [""])[0]
            with LOCK:
                db = load_db()
                account = self._account_by_token(db, token)
                if not account:
                    self._json(401, {"error": "errBadLogin"})
                    return
                self._json(200, {"progress": account.get("progress")})
            return
        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path not in ("/api/register", "/api/login"):
            self._json(404, {"error": "not_found"})
            return
        data = self._body()
        nickname = str(data.get("nickname", "")).strip()
        password = str(data.get("password", ""))
        if not NICK_RE.match(nickname):
            self._json(400, {"error": "errNickFormat"})
            return
        if len(password) < 4:
            self._json(400, {"error": "errPasswordShort"})
            return
        key = nickname.lower()

        with LOCK:
            db = load_db()
            if parsed.path == "/api/register":
                if key in db["accounts"]:
                    self._json(409, {"error": "errNickTaken"})
                    return
                salt = secrets.token_hex(8)
                db["accounts"][key] = {
                    "nickname": nickname,
                    "salt": salt,
                    "hash": password_hash(password, salt),
                    "progress": None,
                    "createdAt": __import__("datetime").datetime.utcnow().isoformat() + "Z",
                }
            else:
                account = db["accounts"].get(key)
                if not account or password_hash(password, account["salt"]) != account["hash"]:
                    self._json(401, {"error": "errBadLogin"})
                    return

            token = secrets.token_hex(24)
            db["tokens"][token] = key
            save_db(db)
            self._json(200, {"token": token, "nickname": db["accounts"][key]["nickname"]})

    def do_PUT(self):
        parsed = urlparse(self.path)
        if parsed.path != "/api/progress":
            self._json(404, {"error": "not_found"})
            return
        data = self._body()
        token = str(data.get("token", ""))
        progress = data.get("progress")
        if not isinstance(progress, dict):
            self._json(400, {"error": "bad_progress"})
            return
        with LOCK:
            db = load_db()
            account = self._account_by_token(db, token)
            if not account:
                self._json(401, {"error": "errBadLogin"})
                return
            account["progress"] = progress
            save_db(db)
            self._json(200, {"ok": True, "updatedAt": progress.get("updatedAt")})

    # ── static game files ──────────────────────────────────────────────
    def send_head(self):
        if self.path in ("/", "/index.html", ""):
            self.path = "/index.html"
        return super().send_head()

    def guess_type(self, path):
        suffix = Path(path).suffix.lower()
        if suffix == ".exe":
            return "application/octet-stream"
        return MIME.get(suffix) or super().guess_type(path)

    def end_headers(self):
        path = self.path.split("?", 1)[0].split("#", 1)[0]
        if path.endswith((".html", ".exe", ".js", ".css")):
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def log_message(self, fmt, *args):
        print("[NIGHTWIRE]", fmt % args)


def main() -> None:
    ensure_build()
    handler = partial(GameHandler, directory=str(DIST))
    server = ThreadingHTTPServer((HOST, PORT), handler)
    print("=" * 58)
    print(" NIGHTWIRE — сервер игры запущен")
    print(f" Локально:  http://localhost:{PORT}")
    print(f" Сеть:     http://{HOST}:{PORT}")
    print(f" Cloudpub:  cloudpub http {PORT}")
    print(f" Аккаунты:  {DB_FILE.name}")
    print(" Остановка: Ctrl+C")
    print("=" * 58)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[NIGHTWIRE] Сервер остановлен.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
