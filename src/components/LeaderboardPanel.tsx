import { useEffect, useState } from "react";
import { fetchLeaderboard } from "../game/accounts";
import { t, type Lang } from "../game/i18n";
import type { LeaderboardEntry, LeaderboardMetric } from "../game/types";

interface LeaderboardPanelProps {
  lang: Lang;
  /** Offline sessions are never ranked — show the warning strip. */
  offline?: boolean;
  onClose: () => void;
}

const METRICS: { id: LeaderboardMetric; key: string; icon: string }[] = [
  { id: "credits", key: "leaderboard.credits", icon: "$" },
  { id: "skillPoints", key: "leaderboard.skillPoints", icon: "✦" },
  { id: "hacked", key: "leaderboard.hacked", icon: "⌘" },
];

export default function LeaderboardPanel({ lang, offline = false, onClose }: LeaderboardPanelProps) {
  const [metric, setMetric] = useState<LeaderboardMetric>("credits");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    void fetchLeaderboard(metric).then((result) => {
      if (!cancelled) setEntries(result);
    }).catch(() => {
      if (!cancelled) setError(t(lang, "leaderboard.serverUnavailable"));
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [lang, metric]);

  const selected = METRICS.find((entry) => entry.id === metric) ?? METRICS[0];

  return (
    <div className="modal-backdrop leaderboard-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="leaderboard-window" role="dialog" aria-modal="true" aria-labelledby="leaderboard-title">
        <header className="leaderboard-head">
          <div>
            <div className="eyebrow"><span className="signal-dot" /> {t(lang, "leaderboard.seal")}</div>
            <h2 id="leaderboard-title">{t(lang, "leaderboard.title")}<span className="accent-dot">.</span></h2>
          </div>
          <button className="icon-close" onClick={onClose} aria-label={t(lang, "leaderboard.close")}>×</button>
        </header>

        {offline && (
          <div className="leaderboard-offline-note" role="status">⚠ {t(lang, "leaderboard.offlineNote")}</div>
        )}

        <nav className="leaderboard-tabs" role="tablist" aria-label={t(lang, "leaderboard.title")}>
          {METRICS.map((entry) => (
            <button key={entry.id} role="tab" aria-selected={metric === entry.id} className={metric === entry.id ? "is-active" : ""} onClick={() => setMetric(entry.id)}>
              <span>{entry.icon}</span>{t(lang, entry.key)}
            </button>
          ))}
        </nav>

        <div className="leaderboard-table-head"><span>#</span><span>{t(lang, "leaderboard.operator")}</span><span>{t(lang, "leaderboard.score")}</span></div>
        <div className="leaderboard-entries" aria-live="polite">
          {loading ? (
            <div className="leaderboard-empty"><span className="leaderboard-loading-mark">⟳</span><b>{t(lang, "leaderboard.loading")}</b></div>
          ) : error ? (
            <div className="leaderboard-empty"><span className="leaderboard-empty-mark">⌁</span><b>{error}</b><small>{t(lang, "leaderboard.noServer")}</small></div>
          ) : entries.length === 0 ? (
            <div className="leaderboard-empty"><span className="leaderboard-empty-mark">∅</span><b>{t(lang, "leaderboard.empty")}</b><small>{t(lang, "leaderboard.emptyHint")}</small></div>
          ) : entries.map((entry) => (
            <div className={`leaderboard-entry ${entry.rank <= 3 ? `rank-${entry.rank}` : ""}`} key={`${entry.rank}-${entry.nickname}`}>
              <span className="leaderboard-rank">{entry.rank <= 3 ? ["Ⅰ", "Ⅱ", "Ⅲ"][entry.rank - 1] : String(entry.rank).padStart(2, "0")}</span>
              <span className="leaderboard-player"><i>{entry.nickname.slice(0, 2).toUpperCase()}</i><b>{entry.nickname}</b></span>
              <b className="leaderboard-score">
                {metric === "credits" ? `$${entry.score.toLocaleString("en-US")}` : metric === "skillPoints" ? `${entry.score} ✦` : entry.score.toLocaleString("en-US")}
              </b>
            </div>
          ))}
        </div>

        <footer className="leaderboard-footer">
          <span><i className="status-square" /> {t(lang, "leaderboard.live")}</span>
          <span>{selected.icon} {t(lang, selected.key)}</span>
        </footer>
      </section>
    </div>
  );
}