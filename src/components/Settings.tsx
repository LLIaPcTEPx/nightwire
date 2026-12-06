import { graphicsConfig, GRAPHICS_ORDER, type GraphicsLevel } from "../game/settings";
import { LANGUAGES, t, type Lang } from "../game/i18n";

interface SettingsProps {
  lang: Lang;
  graphics: GraphicsLevel;
  showFps: boolean;
  onLang: (lang: Lang) => void;
  onGraphics: (level: GraphicsLevel) => void;
  onShowFps: (value: boolean) => void;
  onClose: () => void;
}

const LEVEL_KEY: Record<GraphicsLevel, string> = {
  low: "settings.low",
  medium: "settings.medium",
  high: "settings.high",
};

const LEVEL_DESC: Record<GraphicsLevel, string> = {
  low: "settings.lowDesc",
  medium: "settings.mediumDesc",
  high: "settings.highDesc",
};

const BAR_WIDTH: Record<GraphicsLevel, string> = {
  low: "33%",
  medium: "66%",
  high: "100%",
};

export default function Settings({ lang, graphics, showFps, onLang, onGraphics, onShowFps, onClose }: SettingsProps) {
  const config = graphicsConfig(graphics);

  return (
    <div className="modal-backdrop settings-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="settings-window" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header className="settings-head">
          <div>
            <div className="eyebrow"><span className="signal-dot" /> {t(lang, "settings.seal")}</div>
            <h2 id="settings-title">{t(lang, "settings.title")}<span className="accent-dot">.</span></h2>
          </div>
          <button className="icon-close" onClick={onClose} aria-label={t(lang, "settings.close")}>×</button>
        </header>

        <div className="settings-body">
          <section className="settings-group">
            <div className="settings-group-label"><span className="settings-index">01</span>{t(lang, "settings.graphics")}</div>
            <div className="settings-segmented" role="radiogroup" aria-label={t(lang, "settings.graphics")}>
              {GRAPHICS_ORDER.map((level) => (
                <button
                  key={level}
                  role="radio"
                  aria-checked={graphics === level}
                  className={graphics === level ? "is-active" : ""}
                  onClick={() => onGraphics(level)}
                >
                  {t(lang, LEVEL_KEY[level])}
                </button>
              ))}
            </div>
            <div className="settings-meter" aria-hidden="true">
              <i style={{ width: BAR_WIDTH[graphics] }} />
            </div>
            <p className="settings-desc">{t(lang, LEVEL_DESC[graphics])}</p>

            <dl className="settings-specs">
              <div><dt>{t(lang, "settings.quality")}</dt><dd>{t(lang, LEVEL_KEY[graphics])}</dd></div>
              <div><dt>{t(lang, "settings.pixels")}</dt><dd>×{config.dprCap}</dd></div>
              <div><dt>{t(lang, "settings.effects")}</dt><dd>{Math.round(config.particles * 100)}%</dd></div>
              <div><dt>{t(lang, "settings.glow")}</dt><dd>{Math.round(config.shadowStrength * 100)}%</dd></div>
            </dl>
          </section>

          <section className="settings-group">
            <div className="settings-group-label"><span className="settings-index">02</span>{t(lang, "settings.display")}</div>
            <div className="settings-toggle-row">
              <div className="settings-toggle-copy">
                <b>{t(lang, "settings.showFps")}</b>
                <small>{t(lang, "settings.showFpsDesc")}</small>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={showFps}
                className={`settings-switch ${showFps ? "is-on" : ""}`}
                onClick={() => onShowFps(!showFps)}
              >
                <span className="settings-switch-knob" />
                <em>{showFps ? t(lang, "settings.on") : t(lang, "settings.off")}</em>
              </button>
            </div>
          </section>

          <section className="settings-group">
            <div className="settings-group-label"><span className="settings-index">03</span>{t(lang, "settings.language")}</div>
            <div className="settings-segmented" role="radiogroup" aria-label={t(lang, "settings.language")}>
              {LANGUAGES.map((entry) => (
                <button
                  key={entry.id}
                  role="radio"
                  aria-checked={lang === entry.id}
                  className={lang === entry.id ? "is-active" : ""}
                  onClick={() => onLang(entry.id)}
                >
                  {entry.short} · {entry.label}
                </button>
              ))}
            </div>
            <p className="settings-desc">{t(lang, "settings.note")}</p>
          </section>
        </div>

        <footer className="settings-foot">
          <span><i className="status-square" /> {t(lang, "settings.performance")}</span>
          <button className="settings-done" onClick={onClose}>{t(lang, "settings.close")} <span>↗</span></button>
        </footer>
      </section>
    </div>
  );
}
