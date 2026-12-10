import { useState, type ChangeEvent } from "react";
import { allVariantOptions, newMonsterId, type CustomMonster } from "../game/editor";
import { t, type Lang } from "../game/i18n";

interface MonsterEditorProps {
  lang: Lang;
  monsters: CustomMonster[];
  onChange: (list: CustomMonster[]) => void;
  onClose: () => void;
}

const DEFAULT_DRAFT = (base: string): CustomMonster => ({
  id: newMonsterId(),
  name: "NEW BOT",
  base,
  hp: 120,
  damage: 12,
  speed: 120,
  radius: 20,
  color: "#8be8c8",
  fireInterval: 1.6,
  bulletSpeed: 320,
  xp: 30,
  money: 30,
});

const NUM_FIELDS: Array<{ key: keyof CustomMonster; min: number; max: number; step: number; label: string }> = [
  { key: "hp", min: 10, max: 4000, step: 10, label: "HP" },
  { key: "damage", min: 1, max: 300, step: 1, label: "DMG" },
  { key: "speed", min: 20, max: 500, step: 5, label: "SPD" },
  { key: "radius", min: 10, max: 90, step: 1, label: "SIZE" },
  { key: "fireInterval", min: 0.25, max: 8, step: 0.05, label: "FIRE s" },
  { key: "bulletSpeed", min: 60, max: 900, step: 10, label: "BULLET" },
  { key: "xp", min: 0, max: 2000, step: 5, label: "XP" },
  { key: "money", min: 0, max: 2000, step: 5, label: "$" },
];

export default function MonsterEditor({ lang, monsters, onChange, onClose }: MonsterEditorProps) {
  const [draft, setDraft] = useState<CustomMonster | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const variants = allVariantOptions();
  const startCreate = () => {
    setDraft(DEFAULT_DRAFT("scout"));
    setSelectedId(null);
  };
  const startEdit = (monster: CustomMonster) => {
    setDraft({ ...monster });
    setSelectedId(monster.id);
  };
  const saveDraft = () => {
    if (!draft) return;
    const exists = monsters.some((entry) => entry.id === draft.id);
    const next = exists ? monsters.map((entry) => (entry.id === draft.id ? draft : entry)) : [...monsters, draft];
    onChange(next);
    setSelectedId(draft.id);
    setDraft(null);
  };
  const remove = (id: string) => {
    onChange(monsters.filter((entry) => entry.id !== id));
    if (draft?.id === id) setDraft(null);
    if (selectedId === id) setSelectedId(null);
  };

  return (
    <div className="modal-backdrop settings-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="settings-window editor-window" role="dialog" aria-modal="true">
        <header className="settings-head">
          <div>
            <div className="eyebrow"><span className="signal-dot" /> {t(lang, "editor.monsterSeal")}</div>
            <h2>{t(lang, "editor.monsterTitle")}<span className="accent-dot">.</span></h2>
          </div>
          <button className="icon-close" onClick={onClose} aria-label={t(lang, "settings.close")}>×</button>
        </header>

        <div className="editor-body">
          <aside className="editor-list">
            <button className="editor-add" onClick={startCreate}>+ {t(lang, "editor.newMonster")}</button>
            {monsters.map((monster) => (
              <article key={monster.id} className={`editor-list-item ${selectedId === monster.id ? "is-selected" : ""}`}>
                <button className="editor-list-pick" onClick={() => startEdit(monster)}>
                  <i style={{ background: monster.color }} />
                  <span>{monster.name}</span>
                  <small>{monster.hp} HP · {monster.damage} DMG</small>
                </button>
                <button className="editor-list-remove" onClick={() => remove(monster.id)} aria-label="×">×</button>
              </article>
            ))}
            {monsters.length === 0 && <p className="editor-empty">{t(lang, "editor.noMonsters")}</p>}
          </aside>

          <div className="editor-form">
            {draft ? (
              <>
                <label className="editor-field">
                  <b>{t(lang, "editor.name")}</b>
                  <input
                    type="text"
                    maxLength={24}
                    value={draft.name}
                    onChange={(event: ChangeEvent<HTMLInputElement>) => setDraft({ ...draft, name: event.target.value })}
                  />
                </label>
                <label className="editor-field">
                  <b>{t(lang, "editor.base")}</b>
                  <select value={draft.base} onChange={(event: ChangeEvent<HTMLSelectElement>) => setDraft({ ...draft, base: event.target.value })}>
                    {variants.map((variant) => (
                      <option key={variant.id} value={variant.id}>{variant.tier.toUpperCase()} · {variant.name}</option>
                    ))}
                  </select>
                </label>
                <label className="editor-field editor-field-color">
                  <b>{t(lang, "editor.color")}</b>
                  <input
                    type="color"
                    value={draft.color}
                    onChange={(event: ChangeEvent<HTMLInputElement>) => setDraft({ ...draft, color: event.target.value })}
                  />
                  <span className="editor-color-chip" style={{ background: draft.color }} />
                </label>
                {NUM_FIELDS.map((field) => (
                  <label key={field.key} className="settings-slider-row editor-slider">
                    <b>{field.label}</b>
                    <input
                      type="range"
                      className="settings-range"
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      value={Number(draft[field.key])}
                      onChange={(event) => setDraft({ ...draft, [field.key]: Number(event.target.value) })}
                    />
                    <output>{Number(draft[field.key]).toFixed(field.step < 1 ? 2 : 0)}</output>
                  </label>
                ))}
                <div className="editor-form-actions">
                  <button className="settings-done" onClick={saveDraft}>{t(lang, "editor.save")} <span>↗</span></button>
                  <button className="editor-cancel" onClick={() => setDraft(null)}>{t(lang, "editor.cancel")}</button>
                </div>
              </>
            ) : (
              <div className="editor-form-hint">
                <p>{t(lang, "editor.monsterHint")}</p>
                <button className="editor-add" onClick={startCreate}>+ {t(lang, "editor.newMonster")}</button>
              </div>
            )}
          </div>
        </div>

        <footer className="settings-foot">
          <span><i className="status-square" /> {t(lang, "editor.savedNote")}</span>
          <button className="settings-done" onClick={onClose}>{t(lang, "settings.close")} <span>↗</span></button>
        </footer>
      </section>
    </div>
  );
}
