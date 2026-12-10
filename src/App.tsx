import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import Arena, { type ArenaGameEvent, type Spoils } from "./components/Arena";
import CipherGate from "./components/CipherGate";
import HackedDetails from "./components/HackedDetails";
import ItemHunt from "./components/ItemHunt";
import CandidateScreening from "./components/CandidateScreening";
import SkillTree from "./components/SkillTree";
import AchievementsPanel from "./components/AchievementsPanel";
import SecretRiddle from "./components/SecretRiddle";
import CodeDial from "./components/CodeDial";
import { DEFAULT_SAVE, generateTargets, getGameStats, loadSave, nextModuleCost, normalizeSaveData, removeAndRefill, STORAGE_KEY, xpToNextLevel } from "./game/data";
import { ACHIEVEMENT_TOTAL, SECRET_ACHIEVEMENT, SECRET_CODE, achievementDef, evaluateAchievements, type AchievementId } from "./game/achievements";
import { MODULE_MAP, SKILL_MAP, totalAbilityPoints } from "./game/skills";
import { loadLang, saveLang, skillName, t, type Lang } from "./game/i18n";
import {
  loadFontChoice,
  loadGraphics,
  loadScales,
  loadShowFps,
  loadTextScale,
  saveFontChoice,
  saveGraphics,
  saveScales,
  saveShowFps,
  saveTextScale,
  type FontChoice,
  type GraphicsLevel,
  type ScaleSettings,
  type TextScale,
} from "./game/settings";
import Settings from "./components/Settings";
import FpsCounter from "./components/FpsCounter";
import AccountPanel from "./components/AccountPanel";
import LeaderboardPanel from "./components/LeaderboardPanel";
import EndlessMode from "./components/EndlessMode";
import { checkServer, fetchProgress, loadSession, pushProgress, type AccountSession } from "./game/accounts";
import { POTIONS, refreshShopStock, usePotionEffects } from "./game/potions";
import { WALL_MAP, type WallTypeId } from "./game/walls";
import {
  loadCustomLevels,
  loadCustomMonsters,
  registerAllCustomEnemies,
  resolveLevel,
  saveCustomLevels,
  saveCustomMonsters,
  type CustomLevel,
  type CustomMonster,
  type LevelPlay,
} from "./game/editor";
import LevelEditor from "./components/LevelEditor";
import MonsterEditor from "./components/MonsterEditor";
import { useAppShell } from "./appShell";
import type { ActivityEvent, GameStats, HackedComputerRecord, NetworkNode, PotionId, SaveData } from "./game/types";

function createEvent(message: string, tone: ActivityEvent["tone"] = "neutral"): ActivityEvent {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    time: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }),
    message,
    tone,
  };
}

/** Electron loads the game over file://; the download card is only for the web build. */
/** Hide desktop-download links only inside Electron, not when the HTML is opened from disk. */
const IS_DESKTOP_APP = typeof navigator !== "undefined" && /electron/i.test(navigator.userAgent);

function compactDuration(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function loadInitialEvents(): ActivityEvent[] {
  return [
    createEvent("Passive scanner launched. Waiting for nodes…"),
    createEvent("Tunnel anonymized.", "good"),
    createEvent("Segment boundary: 10.0.0.0/24", "neutral"),
  ];
}

function addMissionReward(save: SaveData, node: NetworkNode, reward: number, xpMultiplier: number, bonusXp = 0): { next: SaveData; xpReward: number; gainedPoints: number } {
  const xpReward = Math.round((58 + node.level * 9 + (node.kind === "boss" ? 48 : node.kind === "encrypted" ? 21 : 0)) * xpMultiplier) + Math.max(0, Math.round(bonusXp));
  let xp = save.xp + xpReward;
  let level = save.level;
  let gainedPoints = 0;
  let requirement = xpToNextLevel(level);

  while (xp >= requirement) {
    xp -= requirement;
    level += 1;
    gainedPoints += 1;
    requirement = xpToNextLevel(level);
  }

  return {
    next: { ...save, credits: save.credits + reward, level, xp },
    xpReward,
    gainedPoints,
  };
}

function nodeFloatStyle(id: string, index: number): CSSProperties {
  const seed = Array.from(id).reduce((sum, char) => sum + char.charCodeAt(0), index * 37);
  return {
    "--float-duration": `${3.2 + (seed % 17) / 10}s`,
    "--float-delay": `${(seed % 31) / -10}s`,
  } as CSSProperties;
}

function NetworkMap({
  nodes,
  hacked,
  selectedId,
  focusId,
  focusRequest,
  nickname,
  isScanning,
  onSelect,
  onOpenHacked,
}: {
  nodes: NetworkNode[];
  hacked: HackedComputerRecord[];
  selectedId: string;
  focusId: string;
  focusRequest: number;
  nickname: string;
  isScanning: boolean;
  onSelect: (node: NetworkNode) => void;
  onOpenHacked: (node: HackedComputerRecord) => void;
}) {
  const mapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    id: number; x: number; y: number; startX: number; startY: number;
    lastX: number; lastY: number; lastTime: number; vx: number; vy: number; moved: boolean;
  } | null>(null);
  const inertiaFrame = useRef<number | null>(null);
  const [viewport, setViewport] = useState({ width: 700, height: 345 });
  const [camera, setCamera] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [dragging, setDragging] = useState(false);
  const cameraRef = useRef(camera);
  const zoomRef = useRef(zoom);
  cameraRef.current = camera;
  zoomRef.current = zoom;
  const viewWidth = viewport.width / zoom;
  const viewHeight = viewport.height / zoom;
  const viewBox = `${camera.x - viewWidth / 2} ${camera.y - viewHeight / 2} ${viewWidth} ${viewHeight}`;

  function stopInertia() {
    if (inertiaFrame.current !== null) cancelAnimationFrame(inertiaFrame.current);
    inertiaFrame.current = null;
  }

  function glide(vx: number, vy: number) {
    let previous = performance.now();
    const step = (now: number) => {
      const dt = Math.min(now - previous, 40);
      previous = now;
      // A short decay adds weight without letting the camera travel far away.
      const decay = Math.exp(-dt / 115);
      vx *= decay;
      vy *= decay;
      if (Math.hypot(vx, vy) < 0.015) {
        inertiaFrame.current = null;
        return;
      }
      const next = { x: cameraRef.current.x + vx * dt, y: cameraRef.current.y + vy * dt };
      cameraRef.current = next;
      setCamera(next);
      inertiaFrame.current = requestAnimationFrame(step);
    };
    inertiaFrame.current = requestAnimationFrame(step);
  }

  useEffect(() => () => {
    if (inertiaFrame.current !== null) cancelAnimationFrame(inertiaFrame.current);
  }, []);

  // Native listener: React's onWheel is passive, so it cannot stop page scrolling.
  useEffect(() => {
    const element = mapRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      stopInertia();
      const rect = element.getBoundingClientRect();
      const currentZoom = zoomRef.current;
      const currentCamera = cameraRef.current;
      const nextZoom = Math.max(0.3, Math.min(2.6, currentZoom * Math.exp(-event.deltaY * 0.0015)));
      if (nextZoom === currentZoom) return;
      // Keep the world point under the cursor fixed while zooming.
      const offsetX = event.clientX - rect.left - rect.width / 2;
      const offsetY = event.clientY - rect.top - rect.height / 2;
      const worldX = currentCamera.x + offsetX / currentZoom;
      const worldY = currentCamera.y + offsetY / currentZoom;
      const nextCamera = { x: worldX - offsetX / nextZoom, y: worldY - offsetY / nextZoom };
      cameraRef.current = nextCamera;
      zoomRef.current = nextZoom;
      setCamera(nextCamera);
      setZoom(nextZoom);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  function zoomBy(factor: number) {
    stopInertia();
    setZoom((current) => Math.max(0.3, Math.min(2.6, current * factor)));
  }

  useEffect(() => {
    const element = mapRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setViewport({
        width: Math.max(1, entry.contentRect.width),
        height: Math.max(1, entry.contentRect.height),
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const activePoints = useMemo(() => nodes.map((node, index) => ({
    node,
    x: node.mapX ?? (Math.cos((index / Math.max(nodes.length, 1)) * Math.PI * 2) * 210),
    y: node.mapY ?? (Math.sin((index / Math.max(nodes.length, 1)) * Math.PI * 2) * 165),
  })), [nodes]);
  const activePointsRef = useRef(activePoints);
  activePointsRef.current = activePoints;
  const hackedPoints = hacked.map((node, index) => ({ node, x: node.mapX, y: node.mapY, archiveIndex: index }));
  const left = camera.x - viewWidth / 2 - 120;
  const right = camera.x + viewWidth / 2 + 120;
  const top = camera.y - viewHeight / 2 - 90;
  const bottom = camera.y + viewHeight / 2 + 90;
  const visibleActive = activePoints.filter(({ x, y }) => x >= left && x <= right && y >= top && y <= bottom);
  const visibleHacked = hackedPoints.filter(({ x, y }) => x >= left && x <= right && y >= top && y <= bottom);
  const homeVisible = camera.x - viewWidth / 2 < 60 && camera.x + viewWidth / 2 > -60 && camera.y - viewHeight / 2 < 60 && camera.y + viewHeight / 2 > -60;

  useEffect(() => {
    const target = activePointsRef.current.find(({ node }) => node.id === focusId);
    if (target) {
      stopInertia();
      const next = { x: target.x, y: target.y };
      cameraRef.current = next;
      setCamera(next);
    }
  }, [focusId, focusRequest]);

  function startDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || (event.target as HTMLElement).closest(".map-node")) return;
    stopInertia();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: camera.x,
      startY: camera.y,
      lastX: event.clientX,
      lastY: event.clientY,
      lastTime: performance.now(),
      vx: 0,
      vy: 0,
      moved: false,
    };
    setDragging(true);
  }

  function moveDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    const now = performance.now();
    const elapsed = now - drag.lastTime;
    if (elapsed > 0 && (event.clientX !== drag.lastX || event.clientY !== drag.lastY)) {
      drag.vx = Math.max(-1.1, Math.min(1.1, (drag.lastX - event.clientX) / zoomRef.current / elapsed));
      drag.vy = Math.max(-1.1, Math.min(1.1, (drag.lastY - event.clientY) / zoomRef.current / elapsed));
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      drag.lastTime = now;
    }
    const next = { x: drag.startX - dx / zoomRef.current, y: drag.startY - dy / zoomRef.current };
    cameraRef.current = next;
    setCamera(next);
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (event.type === "pointerup" && drag.moved && performance.now() - drag.lastTime < 80) {
      glide(drag.vx, drag.vy);
    }
  }

  return (
    <div
      ref={mapRef}
      className={`network-map ${isScanning ? "is-scanning" : ""} ${dragging ? "is-dragging" : ""}`}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      aria-label="Карта сети. Перемещай поле зажатой левой кнопкой мыши, колесо мыши меняет масштаб."
    >
      <div className="map-coordinate coordinate-one">СИГНАЛ АКТИВЕН <i className="signal-dot" /> <span>10.0.0.0 / {String(nodes.length + hacked.length).padStart(3, "0")}</span></div>
      <div className="map-coordinate coordinate-two">X {Math.round(camera.x)} <span>/</span> Y {Math.round(camera.y)} <span>/</span> ×{zoom.toFixed(2)} <span className="map-pan-hint">· ЛКМ — ДВИГАТЬ · КОЛЕСО — МАСШТАБ</span></div>
      <svg className="map-graphics" viewBox={viewBox} preserveAspectRatio="none" aria-label="Схема обнаруженных и взломанных устройств">
        <defs>
          <linearGradient id="mapLink" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#6cf4cc" stopOpacity=".12" />
            <stop offset=".5" stopColor="#6cf4cc" stopOpacity=".54" />
            <stop offset="1" stopColor="#6cf4cc" stopOpacity=".12" />
          </linearGradient>
          <radialGradient id="mapHubGlow">
            <stop offset="0" stopColor="#64eac2" stopOpacity=".25" />
            <stop offset="1" stopColor="#64eac2" stopOpacity="0" />
          </radialGradient>
          <pattern id="mapInfiniteGrid" width="52" height="52" patternUnits="userSpaceOnUse">
            <path d="M52 0H0V52" fill="none" stroke="rgba(106,165,143,.11)" strokeWidth=".7" />
            <circle cx="0" cy="0" r="1.1" fill="rgba(133,226,190,.17)" />
          </pattern>
        </defs>
        <rect className="map-grid-fill" x={camera.x - viewWidth} y={camera.y - viewHeight} width={viewWidth * 2} height={viewHeight * 2} fill="url(#mapInfiniteGrid)" />
        <circle cx="0" cy="0" r="170" className="map-ring map-ring-large" />
        <circle cx="0" cy="0" r="112" className="map-ring map-ring-small" />
        <circle cx="0" cy="0" r="260" className="map-ring map-ring-dashed" />
        <circle cx="0" cy="0" r="74" fill="url(#mapHubGlow)" />

        {visibleHacked.map(({ node, x, y }) => (
          <line key={`edge-${node.id}`} x1="0" y1="0" x2={x} y2={y} className="map-edge map-edge-hacked" />
        ))}
        {visibleActive.map(({ node, x, y }) => (
          <line key={`edge-${node.id}`} x1="0" y1="0" x2={x} y2={y} className={`map-edge ${node.id === selectedId ? "edge-selected" : ""}`} />
        ))}

        {visibleHacked.map(({ node, x, y, archiveIndex }) => (
          <g transform={`translate(${x} ${y})`} key={node.id}>
            <g
              className={`map-node-float map-node map-node-history map-node-${node.kind === "boss" ? "boss" : node.kind === "encrypted" ? "encrypted" : "normal"}`}
              style={nodeFloatStyle(node.id, archiveIndex)}
              data-map-node="true"
              role="button"
              tabIndex={0}
              aria-label={`Открыть отчёт взломанного компьютера ${node.hostname}`}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => { event.stopPropagation(); onOpenHacked(node); }}
              onKeyDown={(event) => event.key === "Enter" && onOpenHacked(node)}
            >
              <circle className="map-node-pulse" r="15" />
              <circle className="map-node-core" r="5.5" />
              <circle className="map-node-center" r="1.8" />
              <text className="map-node-id map-node-history-id" x="0" y="-23">#{String(archiveIndex + 1).padStart(4, "0")}</text>
              <text className="map-node-name" x="0" y="29">{node.hostname}</text>
              <text className="map-node-tag" x="0" y="41">{node.encrypted ? "ШИФР / ВЗЛОМАН" : "ВЗЛОМАН"}{node.hadBoss ? " / BOSS" : ""}</text>
            </g>
          </g>
        ))}

        {visibleActive.map(({ node, x, y }, index) => {
          const selected = node.id === selectedId;
          const kind = node.kind === "boss" ? "boss" : node.kind === "encrypted" ? "encrypted" : "normal";
          return (
            <g transform={`translate(${x} ${y})`} key={node.id}>
              <g
                className={`map-node-float map-node map-node-${kind} ${selected ? "is-selected" : ""}`}
                style={nodeFloatStyle(node.id, index + hacked.length)}
                data-map-node="true"
                role="button"
                tabIndex={0}
                aria-label={`Выбрать ${node.hostname}, уровень ${node.level}`}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => { event.stopPropagation(); stopInertia(); setCamera({ x, y }); onSelect(node); }}
                onKeyDown={(event) => event.key === "Enter" && onSelect(node)}
              >
                <circle className="map-node-pulse" r={selected ? 24 : 18} />
                <circle className="map-node-core" r={selected ? 8 : 6} />
                <circle className="map-node-center" r="2" />
                <text className="map-node-id" x="0" y="-28">{String(index + 1).padStart(2, "0")}</text>
                <text className="map-node-name" x="0" y="35">{node.hostname}</text>
                <text className="map-node-tag" x="0" y="47">{node.kind === "boss" ? "BLACK ICE" : node.kind === "encrypted" ? "КРИПТОУЗЕЛ" : `LVL ${String(node.level).padStart(2, "0")}`}</text>
              </g>
            </g>
          );
        })}

        {homeVisible && (
          <g className="map-home" transform="translate(0 0)">
            <circle className="map-home-outer" r="31" />
            <circle className="map-home-inner" r="20" />
            <path d="M-8 -4h16v11h-16z M-4 10h8 M0 7v3" />
            <text x="0" y="48">{nickname.toUpperCase().slice(0, 14)}</text>
            <text className="map-home-tag" x="0" y="61">ТВОЯ МАШИНА</text>
          </g>
        )}
      </svg>
      <div className="map-sweep" />
      <div className="map-live-indicator"><i /> LIVE <b>·</b> {nodes.length + hacked.length} УЗЛА</div>
      <div className="map-zoom-controls" onPointerDown={(event) => event.stopPropagation()}>
        <button type="button" onClick={() => zoomBy(1.2)} aria-label="Приблизить">+</button>
        <button type="button" onClick={() => zoomBy(1 / 1.2)} aria-label="Отдалить">−</button>
      </div>
      <button className="map-recenter" onPointerDown={(event) => event.stopPropagation()} onClick={() => { stopInertia(); setCamera({ x: 0, y: 0 }); setZoom(1); }}>ЦЕНТР ↗</button>
      <span className="map-crosshair crosshair-one" />
      <span className="map-crosshair crosshair-two" />
    </div>
  );
}

function App() {
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [targets, setTargets] = useState<NetworkNode[]>(() => {
    const initialSave = loadSave();
    return initialSave.activeComputers.length > 0 ? initialSave.activeComputers : generateTargets(initialSave.level);
  });
  const [selectedId, setSelectedId] = useState(() => targets[0]?.id ?? "");
  const [focusTargetId, setFocusTargetId] = useState("");
  const [focusRequest, setFocusRequest] = useState(0);
  const [events, setEvents] = useState<ActivityEvent[]>(loadInitialEvents);
  const [activeTarget, setActiveTarget] = useState<NetworkNode | null>(null);
  const [cipherTarget, setCipherTarget] = useState<NetworkNode | null>(null);
  const [selectedHacked, setSelectedHacked] = useState<HackedComputerRecord | null>(null);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [toast, setToast] = useState("");
  const [nicknameDraft, setNicknameDraft] = useState("");
  const [screen, setScreen] = useState<"menu" | "game">("menu");
  const [nicknameStep, setNicknameStep] = useState(false);
  const [playMode, setPlayMode] = useState<"choose" | "offline" | "online" | null>(null);
  const [lang, setLang] = useState<Lang>(() => loadLang());
  const switchLang = (next: Lang) => { setLang(next); saveLang(next); };
  const [graphics, setGraphics] = useState<GraphicsLevel>(() => loadGraphics());
  const switchGraphics = (next: GraphicsLevel) => { setGraphics(next); saveGraphics(next); };
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Level & monster editors (custom content lives in localStorage).
  const [editorOpen, setEditorOpen] = useState<"none" | "levels" | "monsters">("none");
  const [customMonsters, setCustomMonsters] = useState<CustomMonster[]>(() => {
    const list = loadCustomMonsters();
    registerAllCustomEnemies(list);
    return list;
  });
  const [customLevels, setCustomLevels] = useState<CustomLevel[]>(() => loadCustomLevels());
  const [editorPlay, setEditorPlay] = useState<{ target: NetworkNode; play: LevelPlay; stats: GameStats } | null>(null);
  const [showFps, setShowFps] = useState<boolean>(() => loadShowFps());
  const switchShowFps = (value: boolean) => { setShowFps(value); saveShowFps(value); };
  const [session, setSession] = useState<AccountSession | null>(() => loadSession());
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountMode, setAccountMode] = useState<"login" | "register">("login");
  const [cloudReady, setCloudReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [iceTeamOpen, setIceTeamOpen] = useState(false);
  const [inEndless, setInEndless] = useState(false);
  const [fury, setFury] = useState(false);
  const pendingEndless = useRef(false);
  const autoSync = useRef(false);
  const offlineSession = useRef(false);
  const bootSession = useRef<AccountSession | null>(session);
  const bootHydrated = useRef(false);
  // Normal-mode potion runtime (shared across every fight, like the belt itself).
  const potionRuntime = usePotionEffects();
  // Achievements + the 8-3-1-5 secret ritual.
  const [achOpen, setAchOpen] = useState(false);
  const [secretOpen, setSecretOpen] = useState(false);
  const [achNotices, setAchNotices] = useState<AchievementId[]>([]);
  const achNotified = useRef<Set<string>>(new Set());
  const secretSeq = useRef<number[]>([]);
  // Interface preferences.
  const [textScale, setTextScale] = useState<TextScale>(() => loadTextScale());
  const [fontChoice, setFontChoice] = useState<FontChoice>(() => loadFontChoice());
  const [scales, setScales] = useState<ScaleSettings>(() => loadScales());
  const switchTextScale = (next: TextScale) => { setTextScale(next); saveTextScale(next); };
  const switchFont = (next: FontChoice) => { setFontChoice(next); saveFontChoice(next); };
  const switchScales = (next: ScaleSettings) => {
    setScales(next);
    saveScales(next);
    const root = document.documentElement;
    root.style.setProperty("--button-scale", String(next.buttonScale));
    root.style.setProperty("--ui-scale", String(next.uiScale));
    root.style.setProperty("--hud-scale", String(next.hudScale));
  };

  useEffect(() => {
    document.documentElement.dataset.textScale = textScale;
    document.documentElement.dataset.font = fontChoice;
  }, [textScale, fontChoice]);

  // Re-apply slider values after reload (state initializer alone does not touch the DOM).
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--button-scale", String(scales.buttonScale));
    root.style.setProperty("--ui-scale", String(scales.uiScale));
    root.style.setProperty("--hud-scale", String(scales.hudScale));
  }, []);

  useEffect(() => { void checkServer().then(setCloudReady); }, []);

  // Keep the cloud copy fresh after the player chose to sync this device.
  useEffect(() => {
    if (!session || !autoSync.current || offlineSession.current) return;
    const timer = window.setTimeout(() => {
      void pushProgress(session, save).catch(() => undefined);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [save, session]);

  // A persisted session must hydrate its cloud save on startup before the player resumes.
  useEffect(() => {
    const initial = bootSession.current;
    if (!initial || bootHydrated.current) return;
    bootHydrated.current = true;
    let cancelled = false;
    void fetchProgress(initial).then((remote) => {
      if (cancelled) return;
      if (remote?.save) {
        autoSync.current = true;
        const normalized = normalizeSaveData(remote.save);
        setSave(normalized);
        setTargets(normalized.activeComputers.length ? normalized.activeComputers : generateTargets(normalized.level));
      } else {
        autoSync.current = true;
      }
    }).catch(() => {
      // Keep the local save visible; the account dialog can retry when the server is reachable.
    });
    return () => { cancelled = true; };
  }, []);

  async function handleSession(next: AccountSession | null) {
    setSession(next);
    if (!next) { autoSync.current = false; return; }
    // Signing in is one of the two ways to leave offline mode.
    offlineSession.current = false;
    setPlayMode(null);
    autoSync.current = false;
    setToast(t(lang, "account.welcome", { name: next.nickname }));
    setAccountOpen(false);
    setNicknameStep(false);
    try {
      const remote = await fetchProgress(next);
      if (remote?.save) {
        autoSync.current = true;
        applyCloudSave(remote.save);
        setToast(t(lang, "account.progressDownloaded"));
      } else {
        // Only migrate a local profile when it belongs to this exact account.
        const sameLocalPlayer = save.nickname.toLowerCase() === next.nickname.toLowerCase();
        if (sameLocalPlayer) {
          setSave((current) => ({ ...current, nickname: next.nickname }));
        } else {
          const fresh = normalizeSaveData({ ...DEFAULT_SAVE, nickname: next.nickname });
          const freshTargets = generateTargets(fresh.level);
          setSave({ ...fresh, activeComputers: freshTargets });
          setTargets(freshTargets);
          setSelectedId(freshTargets[0]?.id ?? "");
        }
        autoSync.current = true;
        setScreen("game");
      }
    } catch {
      setToast(t(lang, "account.errNetwork"));
    }
  }

  function applyCloudSave(cloudSave: SaveData) {
    offlineSession.current = false;
    const normalized = normalizeSaveData(cloudSave);
    setSave(normalized);
    const restoredTargets = normalized.activeComputers.length ? normalized.activeComputers : generateTargets(normalized.level);
    setTargets(restoredTargets);
    setSelectedId(restoredTargets[0]?.id ?? "");
    setScreen("game");
  }

  async function uploadProgress() {
    if (!session) return;
    // Offline runs are never ranked — nothing leaves this machine.
    if (offlineSession.current) {
      setToast(t(lang, "leaderboard.offlineNote"));
      return;
    }
    setSyncing(true);
    try {
      await pushProgress(session, save);
      autoSync.current = true;
      setToast(t(lang, "account.progressUploaded"));
    } catch {
      setToast(t(lang, "account.errNetwork"));
    } finally {
      setSyncing(false);
    }
  }

  async function downloadProgress() {
    if (!session) return;
    setSyncing(true);
    try {
      const remote = await fetchProgress(session);
      if (!remote?.save) setToast(t(lang, "account.nothingToDownload"));
      else { applyCloudSave(remote.save); autoSync.current = true; setToast(t(lang, "account.progressDownloaded")); }
    } catch {
      setToast(t(lang, "account.errNetwork"));
    } finally {
      setSyncing(false);
    }
  }
  const missionStartedAt = useRef<number | null>(null);
  const cipherDuration = useRef(0);
  const shell = useAppShell();
  const ownedSkills = useMemo(() => Array.from(new Set([...(save.skills ?? []), ...(save.bonusSkills ?? [])])), [save.skills, save.bonusSkills]);
  const stats = useMemo(() => getGameStats(ownedSkills, save.modules), [ownedSkills, save.modules]);
  const selectedNode = targets.find((node) => node.id === selectedId) ?? targets[0];
  const xpRequirement = xpToNextLevel(save.level);
  const xpPercent = Math.min(100, (save.xp / xpRequirement) * 100);
  // Ability points are derived from level minus the cost of every purchased
  // (non-core) skill, so the counter always reflects what is actually spendable.
  const spentOnSkills = useMemo(() => (save.skills ?? []).reduce((sum, id) => {
    if (id === "core") return sum;
    return sum + (SKILL_MAP[id]?.cost ?? 0);
  }, 0), [save.skills]);
  const abilityPoints = Math.max(0, totalAbilityPoints(save.level) - spentOnSkills);

  useEffect(() => {
    if (offlineSession.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {
      // Local progress remains available for the current session if storage is blocked.
    }
  }, [save]);

  // The merchant rerolls his shelf every 5 minutes — even while the shop is closed.
  useEffect(() => {
    const check = () => {
      setSave((current) => {
        const next = refreshShopStock(current.shop);
        return next === current.shop ? current : { ...current, shop: next };
      });
    };
    check();
    const timer = window.setInterval(check, 5000);
    return () => window.clearInterval(timer);
  }, []);


  useEffect(() => {
    setSave((current) => {
      const sameNodes = current.activeComputers.length === targets.length &&
        current.activeComputers.every((node, index) => {
          const next = targets[index];
          return node.id === next?.id && node.unlocked === next.unlocked && node.ipAddress === next.ipAddress;
        });
      return sameNodes ? current : { ...current, activeComputers: targets };
    });
  }, [targets]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3100);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const recordEvent = useCallback((message: string, tone: ActivityEvent["tone"] = "neutral") => {
    setEvents((current) => [createEvent(message, tone), ...current].slice(0, 18));
  }, []);

  // ── Achievements ────────────────────────────────────────────────────────
  const bumpAch = useCallback((key: string, amount = 1) => {
    setSave((current) => ({
      ...current,
      achCounters: { ...current.achCounters, [key]: (current.achCounters[key] ?? 0) + amount },
    }));
  }, []);

  // Counters and level feed the achievement goals; the secret is unlocked by
  // the ritual alone and never appears here.
  useEffect(() => {
    const fresh = evaluateAchievements(save.achCounters, save.level)
      .filter((id) => !save.achievements.includes(id) && !achNotified.current.has(id));
    if (!fresh.length) return;
    for (const id of fresh) achNotified.current.add(id);
    setSave((current) => ({
      ...current,
      achievements: [...current.achievements, ...fresh.filter((id) => !current.achievements.includes(id))],
    }));
    setAchNotices((queue) => [...queue, ...fresh]);
    for (const id of fresh) recordEvent(`${t(lang, "ach.toast")}: ${t(lang, `ach.${id}`)}`, "good");
  }, [save.achCounters, save.level, save.achievements, lang, recordEvent]);

  // The ritual: press 8 3 1 5 in the main menu.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (screen !== "menu" || secretOpen) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const match = /^(?:Digit|Numpad)([0-9])$/.exec(event.code);
      if (!match) return;
      const digit = Number(match[1]);
      const expected = SECRET_CODE[secretSeq.current.length];
      if (digit === expected) {
        secretSeq.current = [...secretSeq.current, digit];
        if (secretSeq.current.length === SECRET_CODE.length) {
          secretSeq.current = [];
          setSecretOpen(true);
        }
      } else {
        secretSeq.current = digit === SECRET_CODE[0] ? [digit] : [];
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [screen, secretOpen]);

  const handleSecretFail = useCallback(() => {
    setSecretOpen(false);
    secretSeq.current = [];
    setToast(t(lang, "secret.deathDesc"));
    recordEvent(t(lang, "secret.death"), "warning");
  }, [lang, recordEvent]);

  // The access dial materializes only under the whispered settings:
  // Russian language · small text · terminal font.
  const dialActive = lang === "ru" && textScale === "small" && fontChoice === "terminal";
  const handleDialCode = useCallback((code: string) => {
    if (code !== SECRET_CODE.join("")) return false;
    setSecretOpen(true);
    return true;
  }, []);

  const handleSecretSuccess = useCallback(() => {
    setSecretOpen(false);
    secretSeq.current = [];
    if (!save.achievements.includes(SECRET_ACHIEVEMENT)) {
      achNotified.current.add(SECRET_ACHIEVEMENT);
      setSave((current) => current.achievements.includes(SECRET_ACHIEVEMENT)
        ? current
        : { ...current, achievements: [...current.achievements, SECRET_ACHIEVEMENT] });
      setAchNotices((queue) => [...queue, SECRET_ACHIEVEMENT]);
      recordEvent(`${t(lang, "ach.toast")}: ${t(lang, "ach.secret")}`, "good");
    }
  }, [lang, recordEvent, save.achievements]);

  /** In-combat events (windows, spikes, chests, potions) feed the counters. */
  const handleGameEvent = useCallback((event: ArenaGameEvent) => {
    const map: Record<ArenaGameEvent, string> = {
      windowClosed: "windows",
      spikeKilled: "spikes",
      chestOpened: "chests",
      potionDrunk: "potions",
    };
    bumpAch(map[event]);
  }, [bumpAch]);

  function initializeProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nickname = nicknameDraft.trim().slice(0, 20);
    if (!nickname) return;
    const offline = playMode === "offline";
    // Offline progress is intentionally ephemeral: nothing is written to storage.
    offlineSession.current = offline;
    setSave((current) => ({ ...current, nickname }));
    setNicknameStep(false);
    setScreen("game");
    if (offline) {
      recordEvent(t(lang, "offline.started", { name: nickname }), "warning");
      setToast(t(lang, "offline.warning"));
    } else {
      recordEvent(t(lang, "event.operatorConnected", { name: nickname }), "good");
      setToast(t(lang, "toast.welcome", { name: nickname }));
    }
    if (pendingEndless.current) {
      pendingEndless.current = false;
      setInEndless(true);
      bumpAch("endless");
    }
  }

  const scanNetwork = useCallback(() => {
    const [newNode] = generateTargets(save.level, [...targets, ...save.hackedComputers], 1);
    if (newNode) setTargets((current) => [...current, newNode]);
    setIsScanning(true);
    window.setTimeout(() => setIsScanning(false), 900);
    if (newNode) {
      recordEvent(`Пассивный скан обнаружил ${newNode.hostname}.`, "good");
      setToast(`Новый узел: ${newNode.hostname}`);
    }
  }, [recordEvent, save.hackedComputers, save.level, targets]);

  /** Removes a computer from the list. New ones appear only when 2–3 remain. */
  const dropTarget = useCallback((nodeId: string, level: number, hacked: HackedComputerRecord[]) => {
    const { nodes, added } = removeAndRefill(targets, nodeId, level, hacked);
    setTargets(nodes);
    setSelectedId((current) => (current === nodeId ? nodes[0]?.id ?? "" : current));
    if (added.length > 0) {
      setIsScanning(true);
      window.setTimeout(() => setIsScanning(false), 900);
      recordEvent(`Сеть обновилась: найдено новых узлов — ${added.length}.`, "good");
    }
    return added.length;
  }, [recordEvent, targets]);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (screen !== "game") return;
      if (event.key.toLowerCase() !== "r" || event.repeat || !save.nickname || activeTarget || cipherTarget || skillsOpen || leaderboardOpen) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, [contenteditable='true']")) return;
      event.preventDefault();
      scanNetwork();
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [activeTarget, cipherTarget, leaderboardOpen, save.nickname, scanNetwork, screen, skillsOpen]);

  function enterNode(node: NetworkNode) {
    setSelectedId(node.id);
    missionStartedAt.current = Date.now();
    cipherDuration.current = 0;
    if (node.kind === "encrypted" && !node.unlocked) {
      // 3 puzzles in regular mode: letter cipher, item hunt, or candidate screening (1/3 each)!
      const roll = Math.random();
      const puzzleType = roll < 0.334 ? "cipher" as const : roll < 0.667 ? "items" as const : "interview" as const;
      const chosen = { ...node, puzzle: puzzleType };
      setTargets((current) => current.map((entry) => entry.id === node.id ? chosen : entry));
      setCipherTarget(chosen);
      recordEvent(
        chosen.puzzle === "items"
          ? (lang === "ru" ? `Поиск аппаратного ключа на ${node.hostname}.` : `Searching hardware key on ${node.hostname}.`)
          : chosen.puzzle === "interview"
          ? (lang === "ru" ? `Скрининг кандидатов на ${node.hostname}.` : `Candidate screening on ${node.hostname}.`)
          : (lang === "ru" ? `Запрошен криптоанализ ${node.hostname}.` : `Cryptanalysis requested for ${node.hostname}.`),
        "warning",
      );
      return;
    }
    setActiveTarget(node);
  }

  const accessEncryptedNode = useCallback((node: NetworkNode, ipAddress: string) => {
    const unlocked = { ...node, unlocked: true, ipAddress };
    if (missionStartedAt.current !== null) {
      cipherDuration.current += Math.max(0, Date.now() - missionStartedAt.current);
      missionStartedAt.current = null;
    }
    setTargets((current) => current.map((entry) => entry.id === node.id ? unlocked : entry));
    setCipherTarget(null);
    setActiveTarget(unlocked);
    recordEvent(`IP ${ipAddress} вычислен. Туннель к ${node.hostname} открыт.`, "good");
  }, [recordEvent]);

  function purchaseSkill(id: string) {
    const skill = SKILL_MAP[id];
    if (!skill || id === "core" || ownedSkills.includes(id)) return;
    if (!skill.requires.every((requirement) => ownedSkills.includes(requirement))) return;
    if (abilityPoints < skill.cost) {
      setToast(t(lang, "toast.noPoints"));
      return;
    }

    setSave((current) => ({
      ...current,
      skills: [...current.skills, id],
    }));
    recordEvent(`Способность «${skill.name}» внедрена за ${skill.cost} очк.`, "good");
    setToast(`${skill.name} · −${skill.cost} очк.`);
  }

  const awardBonusSkill = useCallback((id: string) => {
    const skill = SKILL_MAP[id];
    if (!skill || id === "core") return;
    setSave((current) => {
      const known = new Set([...(current.skills ?? []), ...(current.bonusSkills ?? [])]);
      if (known.has(id)) return current;
      return { ...current, bonusSkills: [...(current.bonusSkills ?? []), id] };
    });
    recordEvent(t(lang, "loot.skillPicked", { name: skillName(id, lang) }), "good");
    setToast(t(lang, "loot.skillPicked", { name: skillName(id, lang) }));
  }, [lang, recordEvent]);

  function purchaseModule(id: string) {
    const module = MODULE_MAP[id];
    const cost = nextModuleCost(id, save.modules);
    if (!module || cost === null || save.credits < cost) {
      if (cost !== null) setToast(t(lang, "toast.noCredits"));
      return;
    }

    setSave((current) => ({
      ...current,
      credits: current.credits - cost,
      modules: { ...current.modules, [id]: Math.floor((current.modules[id] ?? 0) + 1) },
    }));
    recordEvent(`Модуль «${module.name}» улучшен за $${cost}.`, "good");
    setToast(`${module.name} · уровень ${Math.floor((save.modules[id] ?? 0) + 1)}`);
  }

  /** Drink from the persistent belt: the slot frees up, the effect lands after the animation. */
  const saveRef = useRef(save);
  saveRef.current = save;
  const drinkPotionSlot = useCallback((index: number) => {
    const id = saveRef.current.potions[index];
    if (!id) return;
    potionRuntime.drink(id);
    setSave((current) => {
      if (!current.potions[index]) return current;
      return { ...current, potions: current.potions.filter((_, slot) => slot !== index) };
    });
  }, [potionRuntime]);

  /** Buy a potion from the merchant into the persistent belt. */
  function buyPotion(id: PotionId) {
    const def = POTIONS[id];
    const listing = save.shop.listings.find((entry) => entry.id === id);
    if (!listing || listing.count <= 0) return;
    if (save.potions.length >= stats.inventorySlots) {
      setToast(t(lang, "shop.inventoryFull"));
      return;
    }
    if (save.credits < def.price) {
      setToast(t(lang, "toast.noCredits"));
      return;
    }
    setSave((current) => ({
      ...current,
      credits: current.credits - def.price,
      potions: [...current.potions, id],
      shop: {
        ...current.shop,
        listings: current.shop.listings
          .map((entry) => entry.id === id ? { ...entry, count: entry.count - 1 } : entry)
          .filter((entry) => entry.count > 0),
      },
    }));
    recordEvent(t(lang, "shop.bought", { name: t(lang, `potion.${id}`), price: def.price }), "good");
    setToast(t(lang, "shop.bought", { name: t(lang, `potion.${id}`), price: def.price }));
    bumpAch("buys");
  }

  /** Buy a deployable wall from the merchant (stacks per type). */
  function buyWall(id: WallTypeId) {
    const def = WALL_MAP[id];
    const listing = save.shop.listings.find((entry) => entry.id === id);
    if (!listing || listing.count <= 0) return;
    if (save.credits < def.price) {
      setToast(t(lang, "toast.noCredits"));
      return;
    }
    setSave((current) => ({
      ...current,
      credits: current.credits - def.price,
      walls: { ...current.walls, [id]: Math.min(99, (current.walls[id] ?? 0) + 1) },
      shop: {
        ...current.shop,
        listings: current.shop.listings
          .map((entry) => entry.id === id ? { ...entry, count: entry.count - 1 } : entry)
          .filter((entry) => entry.count > 0),
      },
    }));
    recordEvent(t(lang, "shop.bought", { name: t(lang, def.nameKey), price: def.price }), "good");
    setToast(t(lang, "shop.bought", { name: t(lang, def.nameKey), price: def.price }));
    bumpAch("buys");
  }

  /** Editor sandbox: run a custom level in the Arena with its own rules. */
  function playCustomLevel(level: CustomLevel) {
    const play = resolveLevel(level, customMonsters);
    const target: NetworkNode = {
      id: `editor-${level.id}`,
      hostname: level.name || "CUSTOM",
      level: 1,
      kind: "workstation",
      enemyCount: Math.max(1, play.monsters.length),
      reward: 0,
      unlocked: true,
      mapX: 0,
      mapY: 0,
    };
    const testStats: GameStats = {
      ...stats,
      maxHealth: level.player.hp,
      damage: level.player.damage,
      moveSpeed: level.player.speed,
    };
    setEditorOpen("none");
    setEditorPlay({ target, play, stats: testStats });
  }

  function updateCustomMonsters(list: CustomMonster[]) {
    setCustomMonsters(list);
    saveCustomMonsters(list);
  }

  function updateCustomLevels(list: CustomLevel[]) {
    setCustomLevels(list);
    saveCustomLevels(list);
  }

  const finishMission = useCallback((won: boolean, combatDurationMs = 0, spoils: Spoils = { xp: 0, money: 0 }) => {
    if (won && activeTarget) {
      const baseReward = Math.round(activeTarget.reward * stats.rewardMultiplier);
      const reward = baseReward + Math.max(0, Math.round(spoils.money));
      const { next, xpReward, gainedPoints } = addMissionReward(save, activeTarget, reward, stats.xpMultiplier, spoils.xp);
      const record: HackedComputerRecord = {
        id: activeTarget.id,
        hostname: activeTarget.hostname,
        level: activeTarget.level,
        kind: activeTarget.kind,
        enemyCount: activeTarget.enemyCount,
        encrypted: activeTarget.kind === "encrypted",
        hadBoss: activeTarget.kind === "boss",
        durationMs: cipherDuration.current + Math.max(0, combatDurationMs),
        moneyEarned: reward,
        xpEarned: xpReward,
        completedAt: new Date().toISOString(),
        ipAddress: activeTarget.ipAddress,
        mapX: activeTarget.mapX ?? 0,
        mapY: activeTarget.mapY ?? 0,
      };
      const updatedHacked = [...save.hackedComputers, record];
      const nextWithHistory = { ...next, hackedComputers: updatedHacked };
      setSave(nextWithHistory);
      bumpAch("wins");
      bumpAch("credits", reward);
      if (activeTarget.kind === "boss") bumpAch("bosses");
      const didLevelUp = next.level > save.level;
      recordEvent(
        `${activeTarget.hostname} очищен. +${reward} CR / +${xpReward} XP${didLevelUp ? ` // УРОВЕНЬ ${next.level}` : ""}`,
        "good",
      );
      const added = dropTarget(activeTarget.id, next.level, updatedHacked);
      setToast(didLevelUp ? `Новый уровень: ${next.level} · ОЧКИ +${gainedPoints}` : added > 0 ? `+$${reward} · сеть обновлена` : `+$${reward} // +${xpReward} XP`);
    } else if (activeTarget) {
      // Lost fight: the machine detects the intrusion and vanishes from the network.
      dropTarget(activeTarget.id, save.level, save.hackedComputers);
      recordEvent(`${activeTarget.hostname} обнаружил вторжение и исчез из сети.`, "warning");
      setToast(`${activeTarget.hostname} потерян`);
    }
    missionStartedAt.current = null;
    cipherDuration.current = 0;
    setActiveTarget(null);
  }, [activeTarget, bumpAch, dropTarget, recordEvent, save, stats.rewardMultiplier, stats.xpMultiplier]);

  const abandonMission = useCallback(() => {
    if (activeTarget) {
      dropTarget(activeTarget.id, save.level, save.hackedComputers);
      recordEvent(`Бой на ${activeTarget.hostname} брошен. Узел исчез из сети.`, "warning");
      setToast(`${activeTarget.hostname} потерян`);
    }
    missionStartedAt.current = null;
    cipherDuration.current = 0;
    setActiveTarget(null);
  }, [activeTarget, dropTarget, recordEvent, save.hackedComputers, save.level]);

  const failEncrypted = useCallback((node: NetworkNode) => {
    dropTarget(node.id, save.level, save.hackedComputers);
    recordEvent(`${node.hostname}: неверный ключ. Узел разорвал соединение.`, "warning");
    setToast(`${node.hostname} потерян`);
    missionStartedAt.current = null;
    cipherDuration.current = 0;
    setCipherTarget(null);
  }, [dropTarget, recordEvent, save.hackedComputers, save.level]);

  const cancelCipher = useCallback(() => {
    missionStartedAt.current = null;
    cipherDuration.current = 0;
    setCipherTarget(null);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
      return;
    }
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, []);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (leaderboardOpen) setLeaderboardOpen(false);
      else if (skillsOpen) setSkillsOpen(false);
      else if (selectedHacked) setSelectedHacked(null);
      else if (cipherTarget) cancelCipher();
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [cancelCipher, cipherTarget, leaderboardOpen, selectedHacked, skillsOpen]);

  function randomNickname() {
    const codenames = ["SPECTRE", "NULLBYTE", "RAVEN", "GHOST", "NEONFOX", "VOID"];
    setNicknameDraft(`${codenames[Math.floor(Math.random() * codenames.length)]}_${Math.floor(Math.random() * 90 + 10)}`);
  }

  /** Online play always routes through the account dialog. */
  function openAccount(mode: "login" | "register") {
    setAccountMode(mode);
    setAccountOpen(true);
    setSettingsOpen(false);
  }

  /**
   * Web first run asks how to play: offline (ephemeral nickname) or online
   * (account). The desktop .exe has no registration — it signs into existing
   * accounts only, and can still be played offline.
   */
  /** Offline always starts a brand-new run and never touches saved progress. */
  function startOffline() {
    // Already inside an offline run? Going to the menu did NOT quit it — resume.
    if (offlineSession.current && save.nickname) {
      setScreen("game");
      return;
    }
    setPlayMode("offline");
    offlineSession.current = true;
    setSave({ ...DEFAULT_SAVE, nickname: "", skills: ["core"], modules: {}, hackedComputers: [], activeComputers: [], potions: [] });
    setTargets(generateTargets(1));
    setSelectedId("");
    setNicknameDraft("");
    setNicknameStep(true);
  }

  function chooseOnline() {
    setPlayMode("online");
    if (session) { void handleSession(session); return; }
    openAccount("login");
  }


  function goToMenu() {
    // Entering the menu does NOT end an offline run — only signing in /
    // registering or the explicit LEAVE OFFLINE button does that.
    setPlayMode((current) => (current === "offline" ? "offline" : null));
    setSkillsOpen(false);
    setLeaderboardOpen(false);
    setSelectedHacked(null);
    setCipherTarget(null);
    setNicknameStep(false);
    setScreen("menu");
    recordEvent(t(lang, "event.menu"), "neutral");
    if (offlineSession.current) setToast(t(lang, "offline.menuKeep"));
  }

  /** The explicit way out of offline mode (below the sign in / register buttons). */
  function exitOffline() {
    if (!offlineSession.current && playMode !== "offline") return;
    offlineSession.current = false;
    const restored = loadSave();
    setSave(restored);
    setTargets(restored.activeComputers?.length ? restored.activeComputers : generateTargets(restored.level));
    setSelectedId("");
    setPlayMode(null);
    setNicknameStep(false);
    recordEvent(t(lang, "offline.exitDone"), "good");
    setToast(t(lang, "offline.exitDone"));
  }

  function startEndless() {
    if (!save.nickname) {
      pendingEndless.current = true;
      setPlayMode("offline");
      setNicknameStep(true);
      setScreen("menu");
      return;
    }
    setInEndless(true);
    bumpAch("endless");
    setScreen("game");
  }

  const earnEndlessMoney = useCallback((amount: number) => {
    setSave((current) => ({ ...current, credits: current.credits + amount }));
    bumpAch("credits", amount);
    recordEvent(t(lang, "endless.incomeEvent", { amount }), "good");
  }, [bumpAch, lang, recordEvent]);

  return (
    <div className="app-shell" data-graphics={graphics} data-fury={fury ? "true" : undefined}>
      <div className="ambient-grid" />
      {/* Red-sector wash: greens turn red during endless level 16+, then fade back smoothly. */}
      <div className="fury-wash" style={{ opacity: fury ? 0.92 : 0 }} aria-hidden="true" />
      {inEndless && (
        <EndlessMode
          key={lang}
          nickname={save.nickname}
          lang={lang}
          graphics={graphics}
          level={save.level}
          xp={save.xp}
          xpRequired={xpRequirement}
          potionSlots={stats.inventorySlots}
          onEarn={earnEndlessMoney}
          onSkillNotice={(notice) => setToast(`${notice.name} · ${notice.detail}`)}
          onGameEvent={handleGameEvent}
          onFury={setFury}
          onExit={() => { setInEndless(false); setScreen("menu"); }}
        />
      )}
      <header className="topbar">
        <a className="brand" href="#home" aria-label="Nightwire — к сканеру сети">
          <span className="brand-mark"><i /><i /><i /><b /></span>
          <span className="brand-name">NIGHTWIRE<span>/NET</span><small>ANOMALY DIVISION</small></span>
        </a>

        <nav className="main-nav" aria-label={t(lang, "nav.menu")}>
          <button className="nav-menu-return" onClick={goToMenu} title={t(lang, "nav.menu")}><span aria-hidden="true">‹</span><em>{t(lang, "nav.menu")}</em></button>
          <span className="nav-active"><i /> {t(lang, "nav.scanner")}</span>
          <button onClick={() => setSkillsOpen(true)}>{t(lang, "nav.skills")} <em className="points-badge" title={t(lang, "skill.abilityPoints")}>{abilityPoints}</em></button>
        </nav>

        <div className="topbar-profile">
          {!inEndless && (
            <button className="install-button endless-top-button" onClick={startEndless} title={t(lang, "endless.button")}>
              <span aria-hidden="true">∞</span>
              <span>{t(lang, "top.endless")}</span>
            </button>
          )}
          <button className="install-button settings-button" onClick={() => setLeaderboardOpen(true)} title={t(lang, "leaderboard.button")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v2h3v3c0 2.2-1.8 4-4 4h-.4A5 5 0 0 1 13 16.9V19h3v2H8v-2h3v-2.1A5 5 0 0 1 8.4 13H8c-2.2 0-4-1.8-4-4V6h3V4Zm0 4H6v1c0 1.1.9 2 2 2V8Zm10 0v3c1.1 0 2-.9 2-2V8h-2Z" /></svg>
            <span>{t(lang, "leaderboard.button")}</span>
          </button>
          <button className="install-button settings-button" onClick={() => setSettingsOpen(true)} title={t(lang, "top.settings")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8.5 3.5-1.9-1.1.3-2.2-2.1-1.2-1.7 1.4-2-.8-.5-2.1h-2.4l-.5 2.1-2 .8-1.7-1.4-2.1 1.2.3 2.2L3.5 12l1.9 1.1-.3 2.2 2.1 1.2 1.7-1.4 2 .8.5 2.1h2.4l.5-2.1 2-.8 1.7 1.4 2.1-1.2-.3-2.2L20.5 12Z" /></svg>
            <span>{t(lang, "top.settings")}</span>
          </button>
          {playMode === "offline" && <span className="offline-badge" title={t(lang, "offline.warning")}>{t(lang, "offline.badge")}</span>}
          <div className="topbar-balance"><span>{t(lang, "top.credits")}</span><b><i>$</i>{save.credits.toLocaleString("en-US")}</b></div>
          <span className="topbar-divider" />
          <div className="profile-chip">
            <span className="profile-avatar">{save.nickname ? save.nickname.slice(0, 2).toUpperCase() : "NW"}</span>
            <span className="profile-details"><b>{save.nickname || t(lang, "top.newOperator")}</b><small>{t(lang, "menu.level")} {String(save.level).padStart(2, "0")} <i /> {t(lang, "top.active")}</small></span>
          </div>
          <button className="install-button" onClick={shell.install} hidden={!shell.canInstall} title="Установить NIGHTWIRE как приложение">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10m0 0 4-4m-4 4-4-4M5 19h14" /></svg>
            <span>УСТАНОВИТЬ</span>
          </button>
          <button className="install-button fullscreen-button" onClick={toggleFullscreen} title="Полноэкранный режим">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg>
            <span>ЭКРАН</span>
          </button>
          {!IS_DESKTOP_APP && (
            <a className="install-button exe-top-button" href="release/NIGHTWIRE-NET.exe" download="NIGHTWIRE-NET.exe" title="Скачать portable .exe для Windows">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10m0 0 4-4m-4 4-4-4M5 19h14" /></svg>
              <span>.EXE</span>
            </a>
          )}
        </div>
      </header>

      <main className="main-content" id="home">
        <div className="page-heading">
          <div>
            <div className="eyebrow"><span className="signal-dot" /> ЛОКАЛЬНЫЙ СЕГМЕНТ <span className="eyebrow-divider">/</span> 10.0.0.0/24</div>
            <h1>{t(lang, "page.title")}<span className="accent-dot">.</span></h1>
            <p>{t(lang, "page.desc")}</p>
          </div>
          <button className={`scan-button ${isScanning ? "scan-running" : ""}`} onClick={scanNetwork}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M7 12a5 5 0 1 0 10 0 5 5 0 0 0-10 0Z" /></svg>
            <span>{isScanning ? t(lang, "scan.scanning") : t(lang, "scan.refresh")}</span>
            <kbd>R</kbd>
          </button>
        </div>

        <section className="network-workspace" aria-label="Найденные устройства в сети">
          <div className="network-map-column">
            <div className="workspace-heading">
              <div><span className="workspace-index">01</span><h2>Бесконечная карта</h2></div>
              <span className="online-count"><i /> LIVE · {targets.length + save.hackedComputers.length} УЗЛА</span>
            </div>
            <NetworkMap
              nodes={targets}
              hacked={save.hackedComputers}
              selectedId={selectedNode?.id ?? ""}
              focusId={focusTargetId}
              focusRequest={focusRequest}
              nickname={save.nickname || "ОПЕРАТОР"}
              isScanning={isScanning}
              onSelect={(node) => setSelectedId(node.id)}
              onOpenHacked={setSelectedHacked}
            />
            <div className="map-legend">
              <span><i className="legend-dot you-dot" /> ТВОЙ УЗЕЛ</span>
              <span><i className="legend-dot" /> НЕ ВЗЛОМАН</span>
              <span><i className="legend-dot encrypted-legend" /> ШИФР</span>
              <span><i className="legend-dot boss-legend" /> BOSS</span>
              <span><i className="legend-dot archive-legend" /> АРХИВ</span>
            </div>
          </div>

          <div className="target-column">
            <div className="workspace-heading target-heading">
              <div><span className="workspace-index">02</span><h2>Ещё не взломаны</h2></div>
              <span className="target-counter">{String(targets.length).padStart(2, "0")} / ∞</span>
            </div>
            <div className="target-list">
              {targets.map((node, index) => (
                <article
                  key={node.id}
                  className={`target-row ${node.id === selectedNode?.id ? "row-selected" : ""} target-${node.kind}`}
                  onClick={() => { setSelectedId(node.id); setFocusTargetId(node.id); setFocusRequest((request) => request + 1); }}
                  onMouseEnter={() => setSelectedId(node.id)}
                >
                  <span className="target-index">{String(index + 1).padStart(2, "0")}</span>
                  <span className="target-glyph" aria-hidden="true"><i /><i /><i /></span>
                  <div className="target-info">
                    <div className="target-name-line"><h3>{node.hostname}</h3><span>LV.{String(node.level).padStart(2, "0")}</span></div>
                    <div className="target-meta">
                      <span className={`node-class node-class-${node.kind}`}>{node.kind === "boss" ? t(lang, "node.boss") : node.kind === "encrypted" ? node.unlocked ? t(lang, "node.decrypted") : t(lang, "node.encrypted") : t(lang, "node.open")}</span>
                      <span className="target-separator">/</span>
                      <span>{node.enemyCount} ЦЕЛЕЙ</span>
                    </div>
                  </div>
                  <div className="target-reward"><small>{t(lang, "node.reward")}</small><b><i>$</i>{node.reward.toLocaleString("en-US")}</b></div>
                  <button className="join-button" onClick={(event) => { event.stopPropagation(); enterNode(node); }}>
                    <span>{t(lang, "node.join")}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 10h12m-5-5 5 5-5 5" /></svg>
                  </button>
                  <span className="row-edge" />
                </article>
              ))}
            </div>
            <div className="node-warning"><span className="warning-bracket">[!]</span><p><b>BLACK ICE</b> · {t(lang, "node.warning")}</p></div>

            <section className="hacked-archive" aria-label="Архив взломанных компьютеров">
              <div className="archive-heading">
                <div><span className="workspace-index">03</span><h2>Взломанные узлы</h2></div>
                <span>{save.hackedComputers.length.toLocaleString("ru-RU")} <b>/ ∞</b></span>
              </div>
              <div className="archive-list">
                {save.hackedComputers.length === 0 ? (
                  <div className="archive-empty"><span className="archive-empty-glyph">∅</span><span>{t(lang, "archive.emptyTitle")}</span><small>{t(lang, "archive.emptyText")}</small></div>
                ) : [...save.hackedComputers].reverse().map((record, index) => (
                  <button className={`archive-row archive-${record.kind}`} key={record.id} onClick={() => setSelectedHacked(record)}>
                    <span className="archive-order">#{String(save.hackedComputers.length - index).padStart(4, "0")}</span>
                    <span className="archive-glyph">✓</span>
                    <span className="archive-host"><b>{record.hostname}</b><small>{record.encrypted ? t(lang, "archive.cipher") : t(lang, "archive.open")}{record.hadBoss ? t(lang, "archive.blackIce") : ""}</small></span>
                    <span className="archive-duration">{compactDuration(record.durationMs)}</span>
                    <span className="archive-earnings">+${record.moneyEarned.toLocaleString("ru-RU")}</span>
                    <span className="archive-arrow">↗</span>
                  </button>
                ))}
              </div>
              <div className="archive-infinite"><i /> ВТОРОЙ СЕГМЕНТ / ЗАПИСИ ДОБАВЛЯЮТСЯ БЕСКОНЕЧНО</div>
            </section>
          </div>
        </section>

        <section className="network-footer" aria-label="Прогресс оператора">
          <div className="last-signal">
            <span className="terminal-glyph">&gt;_</span>
            <div><small>{t(lang, "footer.signal")}</small><b>{events[0]?.message ?? t(lang, "footer.wait")}</b></div>
          </div>
          <div className="progress-status">
            <div className="progress-meta"><span>{t(lang, "footer.nextLevel", { level: String(save.level + 1).padStart(2, "0") })} <b></b></span><span>{save.xp} <i>/ {xpRequirement} XP</i></span></div>
            <div className="progress-track"><span style={{ width: `${xpPercent}%` }} /></div>
          </div>
          <div className="segment-status"><span className="status-square" /> СВЯЗЬ ЗАЩИЩЕНА <small>RTT 024 MS</small></div>
        </section>

        {!IS_DESKTOP_APP && <section className="desktop-download" aria-label="Скачать приложение для Windows">
          <div className="desktop-platform">
            <span className="desktop-platform-glyph">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 6.2 11 5.2v6.3H3.5V6.2Zm8.3-1L20.5 4v7.5h-8.7V5.2ZM3.5 12.5H11v6.3l-7.5-1v-5.3Zm8.3 0h8.7V20l-8.7-1.2v-6.3Z" /></svg>
            </span>
            <div>
              <h3>NIGHTWIRE для Windows<span className="accent-dot">.</span></h3>
              <p>{t(lang, "dl.desc")}</p>
              <div className="desktop-meta">
                <span>.EXE</span><span>WINDOWS 10/11 · X64</span><span>72 МБ</span><span>BUILD 01.04.26</span>
              </div>
            </div>
          </div>
          <div className="desktop-download-action">
            <a className="exe-download-button" href="release/NIGHTWIRE-NET.exe" download="NIGHTWIRE-NET.exe">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 20h16" /></svg>
              <span>{t(lang, "dl.download")}</span>
              <small>72 МБ</small>
            </a>
            <a className="desktop-hash html-download" href="downloads/NIGHTWIRE.html" download="NIGHTWIRE.html">{t(lang, "dl.html")}<span>↗</span></a>
            <span className="desktop-note">{t(lang, "dl.note")}</span>
          </div>
        </section>}

        <footer className="app-footer"><span>{t(lang, "footer.brand")}</span><span>{t(lang, "footer.noNet")}</span><span>{t(lang, "footer.build")}</span></footer>
      </main>

      {activeTarget && (
        <Arena
          key={activeTarget.id}
          target={activeTarget}
          nickname={save.nickname}
          stats={stats}
          reward={Math.round(activeTarget.reward * stats.rewardMultiplier)}
          level={save.level}
          xp={save.xp}
          xpRequired={xpRequirement}
          lang={lang}
          graphics={graphics}
          ownedSkills={ownedSkills}
          potions={save.potions}
          potionSlots={stats.inventorySlots}
          potionEffects={potionRuntime.effects}
          onPotionUse={drinkPotionSlot}
          walls={save.walls}
          onWallUse={(id) => {
            setSave((current) => ({
              ...current,
              walls: { ...current.walls, [id]: Math.max(0, (current.walls[id] ?? 0) - 1) },
            }));
          }}
          onSkillPickup={awardBonusSkill}
          onSkillNotice={(notice) => setToast(`${notice.name} · ${notice.detail}`)}
          onGameEvent={handleGameEvent}
          onFinish={finishMission}
          onAbandon={abandonMission}
          onMenu={() => { abandonMission(); setScreen("menu"); }}
        />
      )}

      {cipherTarget && (cipherTarget.puzzle === "items"
        ? <ItemHunt key={`${cipherTarget.id}-items`} node={cipherTarget} lang={lang} onCancel={cancelCipher} onAccess={accessEncryptedNode} onFail={failEncrypted} />
        : cipherTarget.puzzle === "interview"
        ? <CandidateScreening key={`${cipherTarget.id}-interview`} node={cipherTarget} lang={lang} onCancel={cancelCipher} onAccess={accessEncryptedNode} onFail={failEncrypted} />
        : <CipherGate key={`${cipherTarget.id}-cipher`} node={cipherTarget} lang={lang} onCancel={cancelCipher} onAccess={accessEncryptedNode} />)}

      {selectedHacked && <HackedDetails record={selectedHacked} lang={lang} onClose={() => setSelectedHacked(null)} />}

      {settingsOpen && (
        <Settings
          lang={lang}
          graphics={graphics}
          showFps={showFps}
          textScale={textScale}
          fontChoice={fontChoice}
          scales={scales}
          onLang={switchLang}
          onGraphics={switchGraphics}
          onShowFps={switchShowFps}
          onTextScale={switchTextScale}
          onFont={switchFont}
          onScales={switchScales}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {editorOpen === "levels" && (
        <LevelEditor
          lang={lang}
          levels={customLevels}
          monsters={customMonsters}
          onChangeLevels={updateCustomLevels}
          onPlay={playCustomLevel}
          onOpenMonsterEditor={() => setEditorOpen("monsters")}
          onClose={() => setEditorOpen("none")}
        />
      )}

      {editorOpen === "monsters" && (
        <MonsterEditor
          lang={lang}
          monsters={customMonsters}
          onChange={updateCustomMonsters}
          onClose={() => setEditorOpen("levels")}
        />
      )}

      {editorPlay && (
        <Arena
          key={editorPlay.target.id}
          target={editorPlay.target}
          nickname={save.nickname || "TEST"}
          stats={editorPlay.stats}
          reward={0}
          level={1}
          xp={0}
          xpRequired={100}
          lang={lang}
          graphics={graphics}
          ownedSkills={ownedSkills}
          potions={save.potions}
          potionSlots={stats.inventorySlots}
          potionEffects={potionRuntime.effects}
          onPotionUse={drinkPotionSlot}
          walls={save.walls}
          customLevel={editorPlay.play}
          onFinish={() => setEditorPlay(null)}
          onAbandon={() => setEditorPlay(null)}
          onMenu={() => setEditorPlay(null)}
        />
      )}

      {showFps && <FpsCounter />}

      {skillsOpen && (
        <SkillTree
          level={save.level}
          xp={save.xp}
          xpRequired={xpRequirement}
          credits={save.credits}
          points={abilityPoints}
          purchased={ownedSkills}
          modules={save.modules}
          stats={stats}
          potions={save.potions}
          walls={save.walls}
          shop={save.shop}
          lang={lang}
          onBuySkill={purchaseSkill}
          onBuyModule={purchaseModule}
          onBuyPotion={buyPotion}
          onBuyWall={buyWall}
          onClose={() => setSkillsOpen(false)}
        />
      )}

      {toast && <div className="toast-message" role="status"><span className="signal-dot" />{toast}</div>}

      {screen === "menu" && (
        <div className="welcome-screen main-menu-screen">
          <div className="welcome-grid" />
          <div className="welcome-orbit orbit-a" /><div className="welcome-orbit orbit-b" />
          <div className="welcome-topline">
            <span className="brand-mark"><i /><i /><i /><b /></span>
            <span>NIGHTWIRE / ANOMALY DIVISION</span>
            <span>SECURE ENTRY // 00:00:01</span>
            <div className={`ice-team ${iceTeamOpen ? "is-open" : ""}`}>
              <button type="button" onClick={() => setIceTeamOpen((open) => !open)} aria-expanded={iceTeamOpen}>
                <span aria-hidden="true">★</span>{t(lang, "menu.ideaBadge")}
              </button>
              {iceTeamOpen && <span className="ice-team-note">{t(lang, "menu.idea")}</span>}
            </div>
          </div>
          <div className="welcome-content menu-content">
            <div className="welcome-kicker"><span className="signal-dot" /> СИСТЕМА ГОТОВА <span>//</span> КАНАЛ ОТКРЫТ</div>
            <div className="welcome-wordmark">NIGHTWIRE<span>/NET</span></div>
            <h1>{t(lang, "menu.title1")}<br /><span>{t(lang, "menu.title2")}</span></h1>
            <p>{t(lang, "menu.desc")}</p>

            {nicknameStep ? (
              <form className="operator-form menu-nickname-form" onSubmit={initializeProfile}>
                <label htmlFor="operator-name">{t(lang, "nick.label")}</label>
                <div className="operator-input-wrap">
                  <span>&gt;_</span>
                  <input id="operator-name" autoFocus maxLength={20} value={nicknameDraft} onChange={(event) => setNicknameDraft(event.target.value)} placeholder={t(lang, "nick.placeholder")} autoComplete="nickname" />
                  <button type="button" onClick={randomNickname} title={t(lang, "nick.random")} aria-label={t(lang, "nick.random")}>↻</button>
                </div>
                <p className="mode-warning">{t(lang, "offline.warning")}</p>
                <button className="initialize-button" type="submit" disabled={!nicknameDraft.trim()}>{t(lang, "nick.submit")} <span>↗</span></button>
                <button className="menu-back-button" type="button" onClick={goToMenu}>← {t(lang, "nick.back")}</button>
              </form>
            ) : playMode === "choose" ? (
              <div className="menu-modes">
                <div className="mode-choice">
                  <button type="button" className="mode-card" onClick={() => startOffline()}>
                    <span className="mode-icon">⌂</span>
                    <b>{t(lang, "play.offline")}</b>
                    <small>{t(lang, "play.offlineWarn")}</small>
                  </button>
                  <button type="button" className="mode-card is-online" onClick={chooseOnline}>
                    <span className="mode-icon">◎</span>
                    <b>{t(lang, "play.online")}</b>
                    <small>{IS_DESKTOP_APP ? t(lang, "play.onlineApp") : t(lang, "play.onlineWeb")}</small>
                  </button>
                </div>
                <div className="mode-note">
                  <span><i className="status-square" /> {IS_DESKTOP_APP ? t(lang, "mode.desktopNote") : t(lang, "mode.webNote")}</span>
                </div>
                <button className="menu-back-button" type="button" onClick={goToMenu}>← {t(lang, "nick.back")}</button>
              </div>
            ) : (
              <div className="menu-modes">
                <button className="menu-play-button" onClick={() => {
                  // An offline run survives the menu — resume it directly.
                  if (offlineSession.current && save.nickname) { setScreen("game"); return; }
                  setPlayMode("choose");
                }}>
                  <span className="menu-play-icon" aria-hidden="true">▶</span>
                  <span className="menu-play-copy">
                    <b>{save.nickname ? t(lang, "menu.continue") : t(lang, "menu.play")}</b>
                    <small>{save.nickname ? t(lang, "menu.continueDesc", { name: save.nickname, level: save.level }) : t(lang, "menu.playDesc")}</small>
                  </span>
                  <span className="menu-play-arrow" aria-hidden="true">↗</span>
                </button>

                {save.nickname && (
                  <div className="menu-profile-strip">
                    <span><i>{t(lang, "menu.operator")}</i><b>{save.nickname}</b></span>
                    <span><i>{t(lang, "menu.level")}</i><b>{String(save.level).padStart(2, "0")}</b></span>
                    <span><i>{t(lang, "menu.credits")}</i><b>${save.credits.toLocaleString("en-US")}</b></span>
                    <span><i>{t(lang, "menu.hacked")}</i><b>{save.hackedComputers.length}</b></span>
                  </div>
                )}

                <div className="menu-secondary">
                  {!IS_DESKTOP_APP && (
                    <a className="menu-exe-button" href="release/NIGHTWIRE-NET.exe" download="NIGHTWIRE-NET.exe">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 20h16" /></svg>
                      <span>{t(lang, "menu.downloadExe")}</span>
                      <b>72 MB</b>
                    </a>
                  )}
                  <button className="menu-screen-button" onClick={() => setEditorOpen("levels")} type="button">{t(lang, "editor.menuButton")}</button>
                  <button className="menu-screen-button" onClick={toggleFullscreen} type="button">{t(lang, "menu.fullscreen")}</button>
                </div>

                <div className="menu-hint-row">
                  <span><i className="status-square" /> {t(lang, "menu.saveHint")}</span>
                  <span>{session ? session.nickname : t(lang, "account.guest")}</span>
                </div>
              </div>
            )}
            <div className="welcome-disclaimer"><i /> {t(lang, "menu.disclaimer")}</div>
          </div>
          {dialActive
            ? <CodeDial lang={lang} onSubmit={handleDialCode} />
            : <div className="welcome-side-code" aria-hidden="true">01001110<br />01000101<br />01010100<br />01010111<br />01001001<br />01010010<br />01000101</div>}

          <div className="menu-account" aria-label={t(lang, "account.title")}>
            {session && playMode !== "offline" ? (
              <button type="button" className="menu-account-current" onClick={() => openAccount("login")}>
                <span className="menu-account-avatar">{session.nickname.slice(0, 2).toUpperCase()}</span>
                <span><b>{session.nickname}</b><small>{session.mode === "cloud" ? t(lang, "account.synced") : t(lang, "account.localMode")}</small></span>
              </button>
            ) : (
              <div className="menu-account-buttons">
                <button type="button" className="menu-account-btn" onClick={() => openAccount("login")}>{t(lang, "account.login")}</button>
                {!IS_DESKTOP_APP && (
                  <button type="button" className="menu-account-btn is-primary" onClick={() => openAccount("register")}>{t(lang, "account.register")}</button>
                )}
              </div>
            )}
            <button type="button" className="menu-account-btn leaderboard-menu-btn" onClick={() => setLeaderboardOpen(true)}>{t(lang, "leaderboard.button")}</button>
            <button type="button" className="menu-account-btn ach-menu-btn" onClick={() => setAchOpen(true)}>
              {t(lang, "ach.button")}<em className="ach-menu-count">{Math.min(save.achievements.length, ACHIEVEMENT_TOTAL)}/{ACHIEVEMENT_TOTAL}</em>
            </button>
            {playMode === "offline" && (
              <button type="button" className="menu-account-btn offline-exit-btn" onClick={exitOffline}>{t(lang, "offline.exit")}</button>
            )}
            <span className="menu-account-note">{playMode === "offline" ? t(lang, "offline.exitHint") : t(lang, "account.choose")}</span>
          </div>
          <div className="welcome-footer"><span>NW://MAIN-MENU</span><span>BUILD 01.04.26</span><span>IP MASK ACTIVE</span></div>
        </div>
      )}

      {leaderboardOpen && typeof document !== "undefined" && createPortal(
        <LeaderboardPanel lang={lang} offline={playMode === "offline"} onClose={() => setLeaderboardOpen(false)} />,
        document.body,
      )}

      {achOpen && typeof document !== "undefined" && createPortal(
        <AchievementsPanel
          lang={lang}
          unlocked={save.achievements}
          counters={save.achCounters}
          level={save.level}
          onClose={() => setAchOpen(false)}
        />,
        document.body,
      )}

      {secretOpen && typeof document !== "undefined" && createPortal(
        <SecretRiddle
          lang={lang}
          graphics={graphics}
          profile={{ nickname: save.nickname, level: save.level, credits: save.credits, hacked: save.hackedComputers.length }}
          onFail={handleSecretFail}
          onSuccess={handleSecretSuccess}
        />,
        document.body,
      )}

      {achNotices.length > 0 && typeof document !== "undefined" && createPortal(
        <div className="ach-toast-stack" aria-live="polite">
          {achNotices.map((id, index) => (
            <AchievementToast key={`${id}-${index}`} id={id} lang={lang} onDone={() => setAchNotices((queue) => queue.filter((_, i) => i !== index))} />
          ))}
        </div>,
        document.body,
      )}

      {accountOpen && typeof document !== "undefined" && createPortal((
        <AccountPanel
          key={accountMode}
          lang={lang}
          session={session}
          cloud={cloudReady}
          syncing={syncing}
          initialMode={accountMode}
          allowRegister={!IS_DESKTOP_APP}
          onSession={handleSession}
          onCloudStatus={setCloudReady}
          onUpload={uploadProgress}
          onDownload={downloadProgress}
          onLeaderboard={() => { setAccountOpen(false); setLeaderboardOpen(true); }}
          onClose={() => setAccountOpen(false)}
        />
      ), document.body)}

    </div>
  );
}

/** Fly-in card announcing a freshly unlocked achievement. */
function AchievementToast({ id, lang, onDone }: { id: string; lang: Lang; onDone: () => void }) {
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    const timer = window.setTimeout(() => doneRef.current(), id === "secret" ? 6500 : 4500);
    return () => window.clearTimeout(timer);
  }, [id]);
  const def = achievementDef(id);
  return (
    <div className={`ach-toast ${id === SECRET_ACHIEVEMENT ? "is-secret" : ""}`}>
      <span className="ach-toast-icon" aria-hidden="true">{def?.icon ?? "★"}</span>
      <div className="ach-toast-copy">
        <small>{t(lang, "ach.toast")}</small>
        <b>{t(lang, `ach.${id}`)}</b>
        <i>{t(lang, `ach.${id}Desc`)}</i>
      </div>
    </div>
  );
}

export default App;