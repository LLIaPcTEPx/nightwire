import { useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from "react";
import {
  WORLD_H,
  WORLD_W,
  newLevelId,
  resolveMonsterRef,
  type CustomLevel,
  type CustomMonster,
} from "../game/editor";
import { WALL_MAP, WALL_TYPES, type WallTypeId } from "../game/walls";
import { t, type Lang } from "../game/i18n";
import { allVariantOptions } from "../game/editor";

interface LevelEditorProps {
  lang: Lang;
  levels: CustomLevel[];
  monsters: CustomMonster[];
  onChangeLevels: (list: CustomLevel[]) => void;
  onPlay: (level: CustomLevel) => void;
  onOpenMonsterEditor: () => void;
  onClose: () => void;
}

type Tool = "monster" | "player" | "wall" | "erase";

const DEFAULT_LEVEL = (): CustomLevel => ({
  id: newLevelId(),
  name: "MY LEVEL",
  player: { x: WORLD_W / 2, y: WORLD_H / 2, hp: 300, damage: 20, speed: 240 },
  monsters: [],
  walls: [],
  createdAt: Date.now(),
});

export default function LevelEditor({ lang, levels, monsters, onChangeLevels, onPlay, onOpenMonsterEditor, onClose }: LevelEditorProps) {
  const [draft, setDraft] = useState<CustomLevel | null>(null);
  const [tool, setTool] = useState<Tool>("monster");
  const [monsterRef, setMonsterRef] = useState<string>(() => allVariantOptions()[0].id);
  const [wallType, setWallType] = useState<WallTypeId>("light");
  const [wallOrient, setWallOrient] = useState<"h" | "v">("h");
  const boardRef = useRef<HTMLDivElement | null>(null);

  const variants = allVariantOptions();

  const toWorld = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: Math.max(30, Math.min(WORLD_W - 30, ((event.clientX - rect.left) / rect.width) * WORLD_W)),
      y: Math.max(30, Math.min(WORLD_H - 30, ((event.clientY - rect.top) / rect.height) * WORLD_H)),
    };
  };

  const onBoardPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draft) return;
    const point = toWorld(event);
    if (!point) return;
    if (tool === "monster") {
      setDraft({ ...draft, monsters: [...draft.monsters, { x: point.x, y: point.y, ref: monsterRef }] });
    } else if (tool === "player") {
      setDraft({ ...draft, player: { ...draft.player, x: point.x, y: point.y } });
    } else if (tool === "wall") {
      const w = wallOrient === "h" ? 150 : 26;
      const h = wallOrient === "h" ? 26 : 150;
      setDraft({ ...draft, walls: [...draft.walls, { x: point.x, y: point.y, w, h, type: wallType }] });
    } else {
      // Erase: the closest item within reach disappears.
      const hitMonster = draft.monsters.reduce<{ index: number; dist: number } | null>((best, entry, index) => {
        const dist = Math.hypot(entry.x - point.x, entry.y - point.y);
        return dist < 60 && (!best || dist < best.dist) ? { index, dist } : best;
      }, null);
      if (hitMonster) {
        setDraft({ ...draft, monsters: draft.monsters.filter((_, index) => index !== hitMonster.index) });
        return;
      }
      const hitWall = draft.walls.reduce<{ index: number; dist: number } | null>((best, entry, index) => {
        const dist = Math.hypot(entry.x - point.x, entry.y - point.y);
        return dist < 120 && (!best || dist < best.dist) ? { index, dist } : best;
      }, null);
      if (hitWall) {
        setDraft({ ...draft, walls: draft.walls.filter((_, index) => index !== hitWall.index) });
      }
    }
  };

  const saveDraft = () => {
    if (!draft) return;
    const exists = levels.some((entry) => entry.id === draft.id);
    onChangeLevels(exists ? levels.map((entry) => (entry.id === draft.id ? draft : entry)) : [...levels, draft]);
    setDraft(null);
  };

  const removeLevel = (id: string) => {
    onChangeLevels(levels.filter((entry) => entry.id !== id));
    if (draft?.id === id) setDraft(null);
  };

  return (
    <div className="modal-backdrop settings-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="settings-window editor-window editor-window-wide" role="dialog" aria-modal="true">
        <header className="settings-head">
          <div>
            <div className="eyebrow"><span className="signal-dot" /> {t(lang, "editor.seal")}</div>
            <h2>{t(lang, "editor.title")}<span className="accent-dot">.</span></h2>
          </div>
          <button className="icon-close" onClick={onClose} aria-label={t(lang, "settings.close")}>×</button>
        </header>

        {!draft ? (
          <div className="editor-body">
            <aside className="editor-list">
              <button className="editor-add" onClick={() => setDraft(DEFAULT_LEVEL())}>+ {t(lang, "editor.newLevel")}</button>
              {levels.map((level) => (
                <article key={level.id} className="editor-list-item">
                  <button className="editor-list-pick" onClick={() => setDraft({ ...level })}>
                    <i style={{ background: "#8be8c8" }} />
                    <span>{level.name}</span>
                    <small>{level.monsters.length} × 🜲 · {level.walls.length} × ▮</small>
                  </button>
                  <button className="editor-list-remove" onClick={() => removeLevel(level.id)} aria-label="×">×</button>
                </article>
              ))}
              {levels.length === 0 && <p className="editor-empty">{t(lang, "editor.noLevels")}</p>}
            </aside>
            <div className="editor-form">
              <div className="editor-form-hint">
                <p>{t(lang, "editor.levelHint")}</p>
                <button className="editor-add" onClick={onOpenMonsterEditor}>{t(lang, "editor.openMonsterEditor")}</button>
              </div>
            </div>
          </div>
        ) : (
          <div className="editor-body editor-body-board">
            <div className="editor-board-side">
              <label className="editor-field">
                <b>{t(lang, "editor.name")}</b>
                <input
                  type="text"
                  maxLength={28}
                  value={draft.name}
                  onChange={(event: ChangeEvent<HTMLInputElement>) => setDraft({ ...draft, name: event.target.value })}
                />
              </label>
              <div className="editor-tools">
                <button className={tool === "monster" ? "is-active" : ""} onClick={() => setTool("monster")}>{t(lang, "editor.toolMonster")}</button>
                <button className={tool === "player" ? "is-active" : ""} onClick={() => setTool("player")}>{t(lang, "editor.toolPlayer")}</button>
                <button className={tool === "wall" ? "is-active" : ""} onClick={() => setTool("wall")}>{t(lang, "editor.toolWall")}</button>
                <button className={tool === "erase" ? "is-active" : ""} onClick={() => setTool("erase")}>{t(lang, "editor.toolErase")}</button>
              </div>
              {tool === "monster" && (
                <label className="editor-field">
                  <b>{t(lang, "editor.pickMonster")}</b>
                  <select value={monsterRef} onChange={(event: ChangeEvent<HTMLSelectElement>) => setMonsterRef(event.target.value)}>
                    <optgroup label="BUILT-IN">
                      {variants.map((variant) => (
                        <option key={variant.id} value={variant.id}>{variant.tier.toUpperCase()} · {variant.name}</option>
                      ))}
                    </optgroup>
                    {monsters.length > 0 && (
                      <optgroup label="CUSTOM">
                        {monsters.map((monster) => (
                          <option key={monster.id} value={`custom:${monster.id}`}>{monster.name}</option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </label>
              )}
              {tool === "wall" && (
                <>
                  <label className="editor-field">
                    <b>{t(lang, "editor.wallType")}</b>
                    <select value={wallType} onChange={(event: ChangeEvent<HTMLSelectElement>) => setWallType(event.target.value as WallTypeId)}>
                      {WALL_TYPES.map((wall) => (
                        <option key={wall.id} value={wall.id}>{t(lang, wall.nameKey)} · {wall.hp} HP</option>
                      ))}
                    </select>
                  </label>
                  <div className="editor-tools">
                    <button className={wallOrient === "h" ? "is-active" : ""} onClick={() => setWallOrient("h")}>{t(lang, "editor.wallH")}</button>
                    <button className={wallOrient === "v" ? "is-active" : ""} onClick={() => setWallOrient("v")}>{t(lang, "editor.wallV")}</button>
                  </div>
                </>
              )}
              <label className="settings-slider-row editor-slider">
                <b>HP</b>
                <input type="range" className="settings-range" min={20} max={5000} step={10} value={draft.player.hp}
                  onChange={(event) => setDraft({ ...draft, player: { ...draft.player, hp: Number(event.target.value) } })} />
                <output>{draft.player.hp}</output>
              </label>
              <label className="settings-slider-row editor-slider">
                <b>DMG</b>
                <input type="range" className="settings-range" min={1} max={500} step={1} value={draft.player.damage}
                  onChange={(event) => setDraft({ ...draft, player: { ...draft.player, damage: Number(event.target.value) } })} />
                <output>{draft.player.damage}</output>
              </label>
              <label className="settings-slider-row editor-slider">
                <b>SPD</b>
                <input type="range" className="settings-range" min={80} max={600} step={5} value={draft.player.speed}
                  onChange={(event) => setDraft({ ...draft, player: { ...draft.player, speed: Number(event.target.value) } })} />
                <output>{draft.player.speed}</output>
              </label>
              <div className="editor-form-actions">
                <button className="settings-done" onClick={saveDraft}>{t(lang, "editor.save")} <span>↗</span></button>
                <button className="editor-add" onClick={() => onPlay(draft)}>{t(lang, "editor.play")}</button>
                <button className="editor-cancel" onClick={() => setDraft(null)}>{t(lang, "editor.cancel")}</button>
              </div>
            </div>

            <div
              ref={boardRef}
              className={`editor-board tool-${tool}`}
              onPointerDown={onBoardPointerDown}
              role="presentation"
            >
              {draft.walls.map((wall, index) => (
                <div
                  key={`w${index}`}
                  className="editor-board-wall"
                  style={{
                    left: `${(wall.x / WORLD_W) * 100}%`,
                    top: `${(wall.y / WORLD_H) * 100}%`,
                    width: `${(wall.w / WORLD_W) * 100}%`,
                    height: `${(wall.h / WORLD_H) * 100}%`,
                    background: WALL_MAP[wall.type].color,
                  }}
                />
              ))}
              {draft.monsters.map((monster, index) => {
                const variant = resolveMonsterRef(monster.ref, monsters);
                return (
                  <div
                    key={`m${index}`}
                    className="editor-board-monster"
                    title={variant?.name ?? monster.ref}
                    style={{
                      left: `${(monster.x / WORLD_W) * 100}%`,
                      top: `${(monster.y / WORLD_H) * 100}%`,
                      background: variant?.color ?? "#ff6875",
                    }}
                  />
                );
              })}
              <div
                className="editor-board-player"
                style={{ left: `${(draft.player.x / WORLD_W) * 100}%`, top: `${(draft.player.y / WORLD_H) * 100}%` }}
                title={t(lang, "editor.toolPlayer")}
              />
            </div>
          </div>
        )}

        <footer className="settings-foot">
          <span><i className="status-square" /> {t(lang, "editor.savedNote")}</span>
          <button className="settings-done" onClick={onClose}>{t(lang, "settings.close")} <span>↗</span></button>
        </footer>
      </section>
    </div>
  );
}
