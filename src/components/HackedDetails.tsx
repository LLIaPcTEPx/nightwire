import { t, type Lang } from "../game/i18n";
import type { HackedComputerRecord } from "../game/types";

interface HackedDetailsProps {
  record: HackedComputerRecord;
  lang: Lang;
  onClose: () => void;
}

function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.floor(Math.max(0, milliseconds) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")} ч ${String(minutes).padStart(2, "0")} мин ${String(seconds).padStart(2, "0")} сек`;
  }
  return `${String(minutes).padStart(2, "0")} мин ${String(seconds).padStart(2, "0")} сек`;
}

function formatDate(value: string, lang: Lang): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t(lang, "hd.unknown");
  return date.toLocaleString(lang === "ru" ? "ru-RU" : "en-US", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function HackedDetails({ record, lang, onClose }: HackedDetailsProps) {
  const rows: [string, string][] = [
    [t(lang, "hd.time"), formatDuration(record.durationMs)],
    [t(lang, "hd.enemies"), String(record.enemyCount).padStart(2, "0")],
    [t(lang, "hd.encryption"), record.encrypted ? t(lang, "hd.yesIp") : t(lang, "hd.noOpen")],
    [t(lang, "hd.boss"), record.hadBoss ? t(lang, "hd.yes") : t(lang, "hd.no")],
    [t(lang, "hd.credits"), `+$${record.moneyEarned.toLocaleString("en-US")}`],
    [t(lang, "hd.xp"), `+${record.xpEarned.toLocaleString("en-US")} XP`],
    [t(lang, "hd.nodeLevel"), `LV. ${String(record.level).padStart(2, "0")}`],
    [t(lang, "hd.completed"), formatDate(record.completedAt, lang)],
    ...(record.ipAddress ? [[t(lang, "hd.ip"), record.ipAddress] as [string, string]] : []),
  ];

  return (
    <div className="modal-backdrop hacked-details-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="hacked-details-window" role="dialog" aria-modal="true" aria-labelledby="hacked-details-title">
        <header className="hacked-details-head">
          <div>
            <div className="eyebrow"><span className="signal-dot" /> {t(lang, "hd.eyebrow")}</div>
            <h2 id="hacked-details-title">{record.hostname}<span className="accent-dot">.</span></h2>
            <p>{record.kind === "boss" ? t(lang, "hd.blackIce") : record.kind === "encrypted" ? t(lang, "hd.encryptedNode") : t(lang, "hd.workstation")}</p>
          </div>
          <button className="icon-close" onClick={onClose} aria-label={t(lang, "hd.back")}>×</button>
        </header>

        <div className="hacked-result-strip">
          <span className="archive-seal">✓</span>
          <div><small>{t(lang, "hd.status")}</small><b>{t(lang, "hd.cleared")}</b></div>
          <span className="archive-index">{t(lang, "hd.archive", { index: String(record.level).padStart(3, "0") })}</span>
        </div>

        <dl className="hacked-facts">
          {rows.map(([label, value]) => (
            <div className="hacked-fact" key={label}>
              <dt>{label}</dt>
              <dd className={label === t(lang, "hd.credits") ? "fact-reward" : label === t(lang, "hd.boss") && record.hadBoss ? "fact-boss" : ""}>{value}</dd>
            </div>
          ))}
        </dl>

        <footer className="hacked-details-foot">
          <span><i className="status-square" /> {t(lang, "hd.saved")}</span>
          <button onClick={onClose}>{t(lang, "hd.back")} <span>↗</span></button>
        </footer>
      </section>
    </div>
  );
}