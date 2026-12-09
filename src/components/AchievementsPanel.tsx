import {
  ACHIEVEMENTS,
  ACHIEVEMENT_TOTAL,
  achievementProgress,
  type AchievementDef,
} from "../game/achievements";
import { t, type Lang } from "../game/i18n";

interface AchievementsPanelProps {
  lang: Lang;
  /** Unlocked achievement ids from the save. */
  unlocked: string[];
  counters: Record<string, number>;
  level: number;
  onClose: () => void;
}

export function AchievementsPanel({ lang, unlocked, counters, level, onClose }: AchievementsPanelProps) {
  // The secret card is invisible until the ritual is done — the counter still
  // says 11, so one entry is always missing from the list.
  const visible = ACHIEVEMENTS.filter((def) => !def.secret || unlocked.includes(def.id));
  const unlockedCount = ACHIEVEMENTS.filter((def) => unlocked.includes(def.id)).length;

  return (
    <div className="modal-backdrop ach-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="ach-window" role="dialog" aria-modal="true" aria-labelledby="ach-title">
        <header className="ach-head">
          <div>
            <div className="eyebrow"><span className="signal-dot" /> {t(lang, "ach.seal")}</div>
            <h2 id="ach-title">{t(lang, "ach.title")}<span className="accent-dot">.</span></h2>
            <p>{t(lang, "ach.desc")}</p>
          </div>
          <div className="ach-total" title={t(lang, "ach.counter", { unlocked: unlockedCount, total: ACHIEVEMENT_TOTAL })}>
            <b>{unlockedCount}</b><i>/</i><span>{ACHIEVEMENT_TOTAL}</span>
          </div>
          <button className="icon-close" onClick={onClose} aria-label="×">{t(lang, "settings.close")}</button>
        </header>

        <div className="ach-grid">
          {visible.map((def) => {
            const done = unlocked.includes(def.id);
            return <AchievementCard key={def.id} def={def} done={done} counters={counters} level={level} lang={lang} />;
          })}
        </div>

        <footer className="ach-foot">
          <span><i className="status-square" /> {unlockedCount < ACHIEVEMENT_TOTAL ? t(lang, "ach.allHint") : t(lang, "ach.toast")}</span>
          <button className="settings-done" onClick={onClose}>{t(lang, "settings.close")} <span>↗</span></button>
        </footer>
      </section>
    </div>
  );
}

function AchievementCard({ def, done, counters, level, lang }: { def: AchievementDef; done: boolean; counters: Record<string, number>; level: number; lang: Lang }) {
  const progress = achievementProgress(def, counters, level);
  const doneCount = def.levelGoal !== undefined
    ? level
    : def.counter
      ? Math.min(def.goal ?? 0, Math.floor(counters[def.counter] ?? 0))
      : 0;

  return (
    <article className={`ach-card ${done ? "is-unlocked" : "is-locked"} ${def.secret ? "is-secret" : ""}`}>
      <div className={`ach-icon ${done ? "is-lit" : ""}`} aria-hidden="true">{done ? def.icon : "?"}</div>
      <div className="ach-copy">
        <b>{done ? t(lang, `ach.${def.id}`) : t(lang, "ach.locked")}</b>
        <p>{done ? t(lang, `ach.${def.id}Desc`) : "••••••••••"}</p>
        {done ? (
          <small className="ach-tag is-done">{t(lang, "ach.unlockedTag")}</small>
        ) : def.levelGoal !== undefined ? (
          <small className="ach-tag">{t(lang, "ach.levelProgress", { done: doneCount, goal: def.levelGoal })}</small>
        ) : def.goal !== undefined ? (
          <small className="ach-tag">{t(lang, "ach.progress", { done: doneCount, goal: def.goal })}</small>
        ) : null}
      </div>
      <div className="ach-bar" aria-hidden="true"><i style={{ width: `${Math.round(progress * 100)}%` }} /></div>
    </article>
  );
}

export default AchievementsPanel;
