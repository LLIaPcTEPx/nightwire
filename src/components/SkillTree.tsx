import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import {
  BRANCH_LABELS,
  GLYPHS,
  MODULES,
  RARITY_COLORS,
  RARITY_ORDER,
  SKILLS,
  SKILL_MAP,
  SKILL_ROOT_ID,
  isSkillUnlocked,
  moduleCost,
  type IconKey,
} from "../game/skills";
import { POTIONS, formatMmSs } from "../game/potions";
import { WALL_TYPES, type WallCounts, type WallTypeId } from "../game/walls";
import { formatEffect, type StatKeyLike } from "../game/skillFormat";
import { effectLabel, moduleDetail, moduleName, skillDetail, skillName, t, type Lang } from "../game/i18n";
import type { GameStats as Stats, PotionId, ShopStock } from "../game/types";

interface SkillTreeProps {
  level: number;
  xp: number;
  xpRequired: number;
  credits: number;
  points: number;
  purchased: string[];
  modules: Record<string, number>;
  stats: Stats;
  lang: Lang;
  /** Persistent potion inventory (one potion = one slot). */
  potions: PotionId[];
  /** Owned deployable walls, stacked per type. */
  walls: WallCounts;
  /** Merchant stock — rerolled every 5 minutes by the app. */
  shop: ShopStock;
  onBuySkill: (id: string) => void;
  onBuyModule: (id: string) => void;
  onBuyPotion: (id: PotionId) => void;
  onBuyWall: (id: WallTypeId) => void;
  onClose: () => void;
}

const VIEW_WIDTH = 1200;
const VIEW_HEIGHT = 660;

function Glyph({ icon, size = 20 }: { icon: IconKey; size?: number }) {
  const glyph = GLYPHS[icon];
  const scale = size / 24;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <g transform={`scale(${scale})`}>
        {glyph.paths.map((path, index) => <path key={index} d={path} />)}
        {glyph.circles.map(([cx, cy, r], index) => <circle key={`c-${index}`} cx={cx} cy={cy} r={r} />)}
      </g>
    </svg>
  );
}

function effectKeys(effects: Partial<Record<StatKeyLike, number>>): StatKeyLike[] {
  return Object.keys(effects) as StatKeyLike[];
}

function skillFloatStyle(index: number): CSSProperties {
  return {
    "--skill-float-duration": `${3.8 + (index % 7) * 0.29}s`,
    "--skill-float-delay": `${(index % 11) * -0.37}s`,
  } as CSSProperties;
}

export default function SkillTree({
  level,
  xp,
  xpRequired,
  credits,
  points,
  purchased,
  modules,
  stats,
  potions,
  walls,
  shop,
  lang,
  onBuySkill,
  onBuyModule,
  onBuyPotion,
  onBuyWall,
  onClose,
}: SkillTreeProps) {
  const [tab, setTab] = useState<"skills" | "modules" | "shop">("skills");
  // Merchant countdown ticker.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const restockIn = Math.max(0, Math.floor((shop.restockAt - now) / 1000));
  const [activeId, setActiveId] = useState<string>("h1");
  const stageRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef({ x: 0, y: 0, scale: 1 });
  const [view, setView] = useState(viewRef.current);
  const [panning, setPanning] = useState(false);
  const dragRef = useRef<{
    id: number; x: number; y: number; startX: number; startY: number;
    lastX: number; lastY: number; lastTime: number; vx: number; vy: number; moved: boolean;
  } | null>(null);
  const inertiaFrame = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const active = SKILL_MAP[activeId] ?? SKILLS[1];
  const activePurchased = purchased.includes(active.id);
  const activeAvailable = isSkillUnlocked(active.id, purchased);
  const activeAffordable = points >= active.cost;
  const syncTotal = SKILLS.length - 1;
  const syncDone = purchased.filter((id) => id !== SKILL_ROOT_ID).length;
  const xpPercent = Math.max(0, Math.min(100, (xp / xpRequired) * 100));

  function updateView(next: { x: number; y: number; scale: number }) {
    viewRef.current = next;
    setView(next);
  }

  function stopInertia() {
    if (inertiaFrame.current !== null) cancelAnimationFrame(inertiaFrame.current);
    inertiaFrame.current = null;
  }

  function glide(vx: number, vy: number) {
    let previous = performance.now();
    const step = (now: number) => {
      const dt = Math.min(now - previous, 40);
      previous = now;
      const decay = Math.exp(-dt / 115);
      vx *= decay;
      vy *= decay;
      if (Math.hypot(vx, vy) < 0.015) {
        inertiaFrame.current = null;
        return;
      }
      updateView({ ...viewRef.current, x: viewRef.current.x + vx * dt, y: viewRef.current.y + vy * dt });
      inertiaFrame.current = requestAnimationFrame(step);
    };
    inertiaFrame.current = requestAnimationFrame(step);
  }

  useEffect(() => () => {
    if (inertiaFrame.current !== null) cancelAnimationFrame(inertiaFrame.current);
  }, []);

  useEffect(() => {
    if (tab !== "skills") stopInertia();
  }, [tab]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || tab !== "skills") return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      stopInertia();
      const rect = stage.getBoundingClientRect();
      const px = (event.clientX - rect.left) / Math.max(rect.width, 1);
      const py = (event.clientY - rect.top) / Math.max(rect.height, 1);
      const current = viewRef.current;
      const nextScale = Math.max(0.62, Math.min(2.6, current.scale * (event.deltaY > 0 ? 0.9 : 1.11)));
      const worldWidth = VIEW_WIDTH / current.scale;
      const worldHeight = VIEW_HEIGHT / current.scale;
      const cursorX = current.x + px * worldWidth;
      const cursorY = current.y + py * worldHeight;
      updateView({
        scale: nextScale,
        x: cursorX - px * (VIEW_WIDTH / nextScale),
        y: cursorY - py * (VIEW_HEIGHT / nextScale),
      });
    };

    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [tab]);

  function startPan(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || (event.target as Element).closest?.("button")) return;
    stopInertia();
    suppressClick.current = false;
    dragRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: viewRef.current.x,
      startY: viewRef.current.y,
      lastX: event.clientX,
      lastY: event.clientY,
      lastTime: performance.now(),
      vx: 0,
      vy: 0,
      moved: false,
    };
  }

  function movePan(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || drag.id !== event.pointerId || !stage) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) <= 4) return;
    drag.moved = true;
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.setPointerCapture(event.pointerId);
      setPanning(true);
    }
    const rect = stage.getBoundingClientRect();
    const worldPerPxX = (VIEW_WIDTH / viewRef.current.scale) / Math.max(rect.width, 1);
    const worldPerPxY = (VIEW_HEIGHT / viewRef.current.scale) / Math.max(rect.height, 1);
    const now = performance.now();
    const elapsed = now - drag.lastTime;
    if (elapsed > 0 && (event.clientX !== drag.lastX || event.clientY !== drag.lastY)) {
      drag.vx = Math.max(-1.3, Math.min(1.3, (drag.lastX - event.clientX) * worldPerPxX / elapsed));
      drag.vy = Math.max(-1.3, Math.min(1.3, (drag.lastY - event.clientY) * worldPerPxY / elapsed));
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      drag.lastTime = now;
    }
    updateView({
      ...viewRef.current,
      x: drag.startX - dx * worldPerPxX,
      y: drag.startY - dy * worldPerPxY,
    });
  }

  function endPan(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.moved) suppressClick.current = true;
    dragRef.current = null;
    setPanning(false);
    if (event.type === "pointerup" && drag.moved && performance.now() - drag.lastTime < 80) {
      glide(drag.vx, drag.vy);
    }
  }

  const links = useMemo(
    () =>
      SKILLS.flatMap((skill) =>
        skill.requires.map((requirement) => {
          const parent = SKILL_MAP[requirement];
          return {
            id: `${requirement}-${skill.id}`,
            from: parent,
            to: skill,
            active: purchased.includes(skill.id) && purchased.includes(requirement),
          };
        }),
      ),
    [purchased],
  );

  return (
    <div className="ability-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="ability-window" role="dialog" aria-modal="true" aria-labelledby="ability-title">
        <header className="ability-menubar">
          <button className="ability-menu-button" onClick={onClose}>
            <span className="menu-glyph"><i /><i /><i /></span> МЕНЮ
          </button>
          <nav className="ability-tabs" aria-label="Разделы прокачки">
            <button className={tab === "skills" ? "is-current" : ""} onClick={() => setTab("skills")}>{t(lang, "skill.tabSkills")}</button>
            <button className={tab === "modules" ? "is-current" : ""} onClick={() => setTab("modules")}>{t(lang, "skill.tabModules")}</button>
            <button className={tab === "shop" ? "is-current" : ""} onClick={() => setTab("shop")}>{t(lang, "skill.tabShop")}</button>
          </nav>
          <div className="ability-menubar-right">
            <span className="menubar-credits"><i>$</i>{credits.toLocaleString("ru-RU")}</span>
            <button className="ability-close" onClick={onClose} aria-label="Закрыть окно прокачки">×</button>
          </div>
        </header>

        {tab === "skills" ? (
          <>
            <div className="ability-emblem">
              <span className="emblem-ring">
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <circle className="emblem-track" cx="50" cy="50" r="44" />
                  <circle
                    className="emblem-value"
                    cx="50" cy="50" r="44"
                    strokeDasharray={2 * Math.PI * 44}
                    strokeDashoffset={2 * Math.PI * 44 * (1 - syncDone / syncTotal)}
                    transform="rotate(-90 50 50)"
                  />
                </svg>
                <b>{level}</b>
              </span>
              <span className="emblem-caption"><b>{t(lang, "skill.sync")}</b><small>{t(lang, "skill.nodes", { done: syncDone, total: syncTotal })}</small></span>
            </div>

            <div
              ref={stageRef}
              className={`ability-stage ${panning ? "is-panning" : ""}`}
              onPointerDown={startPan}
              onPointerMove={movePan}
              onPointerUp={endPan}
              onPointerCancel={endPan}
            >
              <span className="branch-label branch-hunter">{BRANCH_LABELS.hunter}</span>
              <span className="branch-label branch-warden">{BRANCH_LABELS.warden}</span>
              <span className="branch-label branch-oracle">{BRANCH_LABELS.oracle}</span>

              <div className="ability-pan-hint">{t(lang, "skill.panHint")}</div>
              <button type="button" className="ability-recenter" onClick={() => { stopInertia(); updateView({ x: 0, y: 0, scale: 1 }); }}>{t(lang, "skill.center")}</button>
              <svg className="ability-graph" viewBox={`${view.x} ${view.y} ${VIEW_WIDTH / view.scale} ${VIEW_HEIGHT / view.scale}`} preserveAspectRatio="xMidYMid meet">
                <defs>
                  <radialGradient id="stageGlow">
                    <stop offset="0" stopColor="#f5c542" stopOpacity=".12" />
                    <stop offset="1" stopColor="#f5c542" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <rect x="170" y="180" width="300" height="300" className="stage-panel panel-hunter" />
                <rect x="430" y="150" width="340" height="340" className="stage-panel panel-warden" />
                <rect x="730" y="180" width="300" height="300" className="stage-panel panel-oracle" />
                <circle cx="600" cy="300" r="230" fill="url(#stageGlow)" />

                {links.map((link) => (
                  <line
                    key={link.id}
                    x1={link.from.x} y1={link.from.y} x2={link.to.x} y2={link.to.y}
                    className={link.active ? "link-active" : "link-idle"}
                  />
                ))}

                {SKILLS.map((skill, index) => {
                  const owned = purchased.includes(skill.id);
                  const available = isSkillUnlocked(skill.id, purchased);
                  const state = owned ? "owned" : available ? (points >= skill.cost ? "open" : "poor") : "locked";
                  const selected = skill.id === activeId;
                  return (
                    <g key={skill.id} transform={`translate(${skill.x} ${skill.y})`}>
                      <g
                        className={`ab-node node-${skill.branch} is-${state} ${selected ? "is-active" : ""}`}
                        style={skillFloatStyle(index)}
                        role="button"
                        tabIndex={0}
                        aria-label={`${skillName(skill.id, lang)}: ${owned ? t(lang, "skill.installed") : `${skill.cost} pts`}`}
                        onMouseEnter={() => setActiveId(skill.id)}
                        onFocus={() => setActiveId(skill.id)}
                        onClick={() => {
                          if (suppressClick.current) {
                            suppressClick.current = false;
                            return;
                          }
                          setActiveId(skill.id);
                          if (available && points >= skill.cost) onBuySkill(skill.id);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setActiveId(skill.id);
                            if (available && points >= skill.cost) onBuySkill(skill.id);
                          }
                        }}
                      >
                        {skill.id === SKILL_ROOT_ID && <circle className="node-halo" r="40" />}
                        <circle className="node-plate" r={skill.id === SKILL_ROOT_ID ? 34 : 26} />
                        <g className="node-glyph" transform={`translate(-11 -11) scale(${skill.id === SKILL_ROOT_ID ? 0.96 : 0.92})`}>
                          {GLYPHS[skill.icon].paths.map((path, index) => <path key={index} d={path} />)}
                          {GLYPHS[skill.icon].circles.map(([cx, cy, r], index) => <circle key={`c-${index}`} cx={cx} cy={cy} r={r} />)}
                        </g>
                        {owned && <circle className="node-dot" cx="0" cy={skill.id === SKILL_ROOT_ID ? -42 : -33} r="3" />}
                        <g className="node-rarity" transform={`translate(${skill.id === SKILL_ROOT_ID ? 27 : 20} ${skill.id === SKILL_ROOT_ID ? -31 : -24})`}>
                          <rect x="-4.2" y="-4.2" width="8.4" height="8.4" transform="rotate(45)" fill={RARITY_COLORS[skill.rarity]} />
                        </g>
                        <text className="node-cost" y={skill.id === SKILL_ROOT_ID ? 56 : 46}>{owned ? "АКТИВНО" : `${skill.cost} ОЧ.`}</text>
                      </g>
                    </g>
                  );
                })}
              </svg>

              <div className="ability-center">
                <span className="points-ring">
                  <svg viewBox="0 0 100 100" aria-hidden="true">
                    <circle className="points-track" cx="50" cy="50" r="40" />
                  </svg>
                  <b>{points}</b>
                </span>
                <span className="points-caption">{t(lang, "skill.abilityPoints")}</span>
                <span className="ability-xp-track"><i style={{ width: `${xpPercent}%` }} /></span>
                <span className="ability-xp-value">{xp} / {xpRequired}</span>
              </div>
            </div>

            <div className="ability-rarity-legend" aria-label={t(lang, "rarity.legend")}>
              <span className="rarity-legend-title">{t(lang, "rarity.legend")}</span>
              {RARITY_ORDER.map((rarity) => (
                <span key={rarity} className="rarity-chip" style={{ color: RARITY_COLORS[rarity], borderColor: `${RARITY_COLORS[rarity]}55` } as CSSProperties}>
                  <i style={{ background: RARITY_COLORS[rarity] } as CSSProperties} />
                  {t(lang, `rarity.${rarity}`)}
                </span>
              ))}
            </div>

            <aside className="ability-detail">
              <span className="detail-icon"><Glyph icon={active.icon} size={22} /></span>
              <div className="detail-body">
                <div className="detail-title">
                  <span className={`detail-branch branch-${active.branch}`}>{BRANCH_LABELS[active.branch]}</span>
                  <span className="detail-rarity" style={{ color: RARITY_COLORS[active.rarity], borderColor: `${RARITY_COLORS[active.rarity]}66` } as CSSProperties}>{t(lang, `rarity.${active.rarity}`)}</span>
                  <h3>{skillName(active.id, lang)}</h3>
                </div>
                <p>{skillDetail(active.id, lang)}</p>
                <ul className="detail-effects">
                  {effectKeys(active.effects).map((key) => (
                    <li key={key}><span>{effectLabel(key, lang)}</span><b>{formatEffect(key, active.effects[key] ?? 0)}</b></li>
                  ))}
                  {effectKeys(active.effects).length === 0 && <li><span>{t(lang, "skill.baseNode")}</span><b>{t(lang, "skill.opened")}</b></li>}
                </ul>
              </div>
              <div className="detail-action">
                <span className={activePurchased ? "state-owned" : activeAvailable ? (activeAffordable ? "state-open" : "state-poor") : "state-locked"}>
                  {activePurchased ? t(lang, "skill.installed") : !activeAvailable ? t(lang, "skill.locked") : activeAffordable ? t(lang, "skill.available") : t(lang, "skill.needsPoints")}
                </span>
                <button
                  disabled={!activeAvailable || activePurchased || points < active.cost}
                  onClick={() => onBuySkill(active.id)}
                >
                  {activePurchased ? t(lang, "skill.inNode") : t(lang, "skill.implant", { cost: active.cost })}
                </button>
              </div>
            </aside>

            <footer className="ability-statline">
              <div><span>{t(lang, "stat.damage")}</span><b>{stats.damage}</b></div>
              <div><span>{t(lang, "stat.rate")}</span><b>{stats.fireInterval.toFixed(2)}s</b></div>
              <div><span>{t(lang, "stat.health")}</span><b>{stats.maxHealth}</b></div>
              <div><span>{t(lang, "stat.crit")}</span><b>{Math.round(stats.critChance * 100)}%</b></div>
              <div><span>{t(lang, "stat.defense")}</span><b>{Math.round(stats.damageReduction * 100)}%</b></div>
              <div><span>{t(lang, "stat.credits")}</span><b>+{Math.round((stats.rewardMultiplier - 1) * 100)}%</b></div>
              <div><span>{t(lang, "stat.xp")}</span><b>+{Math.round((stats.xpMultiplier - 1) * 100)}%</b></div>
            </footer>
          </>
        ) : tab === "modules" ? (
          <div className="module-screen">
            <div className="module-intro">
              <div>
                <span className="module-eyebrow"><i /> {t(lang, "module.eyebrow")}</span>
                <h2 id="ability-title">{t(lang, "module.title")}<span className="accent-dot">.</span></h2>
                <p>Постоянные улучшения за кредиты. Работают вместе с деревом способностей.</p>
              </div>
              <div className="module-balance"><span>{t(lang, "module.available")}</span><b><i>$</i>{credits.toLocaleString("en-US")}</b></div>
            </div>
            <div className="module-grid">
              {MODULES.map((module, index) => {
                const level = Math.floor(modules[module.id] ?? 0);
                const maxed = level >= module.maxLevel;
                const cost = moduleCost(module, level);
                const affordable = credits >= cost;
                return (
                  <article className={`module-card ${maxed ? "is-maxed" : ""}`} key={module.id} style={{ animationDelay: `${index * 0.05}s` }}>
                    <span className="module-icon"><Glyph icon={module.icon} size={20} /></span>
                    <div className="module-info">
                      <h3>{moduleName(module.id, lang)}</h3>
                      <p>{moduleDetail(module.id, lang)}</p>
                    </div>
                    <div className="module-pips" aria-label={t(lang, "module.level", { level, max: module.maxLevel })}>
                      {Array.from({ length: module.maxLevel }, (_, pip) => <i key={pip} className={pip < level ? "is-filled" : ""} />)}
                    </div>
                    <button className="module-buy" disabled={maxed || !affordable} onClick={() => onBuyModule(module.id)}>
                      {maxed ? t(lang, "module.max") : <><i>$</i>{cost.toLocaleString("en-US")}</>}
                    </button>
                  </article>
                );
              })}
            </div>
            <footer className="ability-statline">
              <div><span>{t(lang, "stat.damage")}</span><b>{stats.damage}</b></div>
              <div><span>{t(lang, "stat.rate")}</span><b>{stats.fireInterval.toFixed(2)}s</b></div>
              <div><span>{t(lang, "stat.health")}</span><b>{stats.maxHealth}</b></div>
              <div><span>{t(lang, "stat.speed")}</span><b>{stats.moveSpeed}</b></div>
              <div><span>{t(lang, "stat.crit")}</span><b>{Math.round(stats.critChance * 100)}%</b></div>
              <div><span>{t(lang, "stat.credits")}</span><b>+{Math.round((stats.rewardMultiplier - 1) * 100)}%</b></div>
            </footer>
          </div>
        ) : (
          <div className="shop-screen">
            <div className="module-intro">
              <div>
                <span className="module-eyebrow"><i /> {t(lang, "shop.seal")}</span>
                <h2 id="ability-title">{t(lang, "shop.title")}<span className="accent-dot">.</span></h2>
                <p>{t(lang, "shop.desc")}</p>
              </div>
              <div className="shop-restock">
                <span>{t(lang, "shop.restock")}</span>
                <b>{formatMmSs(restockIn)}</b>
              </div>
            </div>
            <div className="shop-grid">
              {(["strength", "speed", "regen"] as PotionId[]).map((id, index) => {
                const def = POTIONS[id];
                const listing = shop.listings.find((entry) => entry.id === id);
                const count = listing?.count ?? 0;
                const full = potions.length >= stats.inventorySlots;
                const affordable = credits >= def.price;
                return (
                  <article key={id} className={`shop-card potion-${id} ${count <= 0 ? "is-out" : ""}`} style={{ animationDelay: `${index * 0.05}s` }}>
                    <span className="shop-flask" style={{ "--potion-color": def.color } as CSSProperties} />
                    <div className="shop-info">
                      <h3>{t(lang, `potion.${id}`)}</h3>
                      <p>{t(lang, `potion.${id}Desc`)}</p>
                      <div className="shop-meta">
                        <span>{t(lang, "shop.duration")}: {t(lang, "shop.seconds", { seconds: def.duration })}</span>
                        <span className={`shop-count ${count > 0 ? "has-stock" : ""}`}>{count > 0 ? `${t(lang, "shop.inStock")} ×${count}` : t(lang, "shop.outOfStock")}</span>
                      </div>
                    </div>
                    <button
                      className="module-buy"
                      disabled={count <= 0 || !affordable || full}
                      onClick={() => onBuyPotion(id)}
                    >
                      {count <= 0
                        ? t(lang, "shop.outOfStock")
                        : full
                          ? t(lang, "shop.inventoryFull")
                          : !affordable
                            ? t(lang, "shop.noCredits")
                            : <><i>$</i>{def.price}</>}
                    </button>
                  </article>
                );
              })}
            </div>
            <div className="module-intro shop-walls-head">
              <div>
                <span className="module-eyebrow"><i /> {t(lang, "shop.wallsSeal")}</span>
                <h2>{t(lang, "shop.wallsTitle")}<span className="accent-dot">.</span></h2>
                <p>{t(lang, "shop.wallsDesc")}</p>
              </div>
            </div>
            <div className="shop-grid">
              {WALL_TYPES.map((wall, index) => {
                const listing = shop.listings.find((entry) => entry.id === wall.id);
                const count = listing?.count ?? 0;
                const owned = walls[wall.id];
                const affordable = credits >= wall.price;
                return (
                  <article key={wall.id} className={`shop-card wall-card wall-${wall.id} ${count <= 0 ? "is-out" : ""}`} style={{ animationDelay: `${index * 0.05}s` }}>
                    <span className="shop-flask wall-glyph" style={{ "--potion-color": wall.color } as CSSProperties} />
                    <div className="shop-info">
                      <h3>{t(lang, wall.nameKey)}</h3>
                      <p>{t(lang, wall.descKey)}</p>
                      <div className="shop-meta">
                        <span>{t(lang, "shop.wallHp")}: {wall.hp}</span>
                        <span className={`shop-count ${count > 0 ? "has-stock" : ""}`}>{count > 0 ? `${t(lang, "shop.inStock")} ×${count}` : t(lang, "shop.outOfStock")}</span>
                        <span className="shop-count has-stock">{t(lang, "shop.wallOwned")}: ×{owned}</span>
                      </div>
                    </div>
                    <button
                      className="module-buy"
                      disabled={count <= 0 || !affordable}
                      onClick={() => onBuyWall(wall.id)}
                    >
                      {count <= 0
                        ? t(lang, "shop.outOfStock")
                        : !affordable
                          ? t(lang, "shop.noCredits")
                          : <><i>$</i>{wall.price}</>}
                    </button>
                  </article>
                );
              })}
            </div>
            <p className="shop-note"><i className="status-square" /> {t(lang, "shop.rarityNote")}</p>
            <div className="shop-inventory">
              <span className="shop-inventory-title">{t(lang, "inv.title")} · {t(lang, "inv.slots", { used: potions.length, total: stats.inventorySlots })}</span>
              <div className="shop-inventory-slots">
                {Array.from({ length: stats.inventorySlots }, (_, index) => {
                  const id = potions[index];
                  return (
                    <span key={index} className={`shop-inv-slot ${id ? "is-filled" : ""}`}>
                      {id
                        ? <i className="shop-flask small" style={{ "--potion-color": POTIONS[id].color } as CSSProperties} />
                        : <small>{t(lang, "inv.empty")}</small>}
                    </span>
                  );
                })}
              </div>
              <span className="shop-inventory-note">{t(lang, "inv.expand")}</span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}


