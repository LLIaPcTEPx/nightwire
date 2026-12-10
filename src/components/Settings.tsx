import {
  FONT_ORDER,
  SCALE_SLIDERS,
  TEXT_SCALE_ORDER,
  graphicsConfig,
  GRAPHICS_ORDER,
  type FontChoice,
  type GraphicsLevel,
  type ScaleSettings,
  type TextScale,
} from "../game/settings";
import { LANGUAGES, t, type Lang } from "../game/i18n";

interface SettingsProps {
  lang: Lang;
  graphics: GraphicsLevel;
  showFps: boolean;
  textScale: TextScale;
  fontChoice: FontChoice;
  scales: ScaleSettings;
  onLang: (lang: Lang) => void;
  onGraphics: (level: GraphicsLevel) => void;
  onShowFps: (value: boolean) => void;
  onTextScale: (scale: TextScale) => void;
  onFont: (font: FontChoice) => void;
  onScales: (scales: ScaleSettings) => void;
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

const SIZE_KEY: Record<TextScale, string> = {
  small: "settings.sizeSmall",
  normal: "settings.sizeNormal",
  large: "settings.sizeLarge",
};

const FONT_KEY: Record<FontChoice, string> = {
  mono: "settings.fontMono",
  system: "settings.fontSystem",
  serif: "settings.fontSerif",
  terminal: "settings.fontTerminal",
};

const SIZE_PREVIEW: Record<TextScale, string> = {
  small: "10px",
  normal: "13px",
  large: "17px",
};

const SCALE_LABEL: Record<keyof ScaleSettings, string> = {
  buttonScale: "settings.scaleButtons",
  uiScale: "settings.scaleUi",
  hudScale: "settings.scaleHud",
};

export default function Settings({ lang, graphics, showFps, textScale, fontChoice, scales, onLang, onGraphics, onShowFps, onTextScale, onFont, onScales, onClose }: SettingsProps) {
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

          <section className="settings-group">
            <div className="settings-group-label"><span className="settings-index">04</span>{t(lang, "settings.textSize")}</div>
            <div className="settings-segmented" role="radiogroup" aria-label={t(lang, "settings.textSize")}>
              {TEXT_SCALE_ORDER.map((scale) => (
                <button
                  key={scale}
                  role="radio"
                  aria-checked={textScale === scale}
                  className={textScale === scale ? "is-active" : ""}
                  onClick={() => onTextScale(scale)}
                >
                  {t(lang, SIZE_KEY[scale])}
                </button>
              ))}
            </div>
            <p className="settings-desc">{t(lang, "settings.textSizeDesc")}</p>
          </section>

          <section className="settings-group">
            <div className="settings-group-label"><span className="settings-index">05</span>{t(lang, "settings.font")}</div>
            <div className="settings-segmented" role="radiogroup" aria-label={t(lang, "settings.font")}>
              {FONT_ORDER.map((font) => (
                <button
                  key={font}
                  role="radio"
                  aria-checked={fontChoice === font}
                  className={fontChoice === font ? "is-active" : ""}
                  onClick={() => onFont(font)}
                >
                  {t(lang, FONT_KEY[font])}
                </button>
              ))}
            </div>
            <div className="settings-font-preview" aria-label={t(lang, "settings.previewLabel")}>
              <small>{t(lang, "settings.previewLabel")}</small>
              <span style={{ fontFamily: `var(--mono)`, fontSize: SIZE_PREVIEW[textScale] }}>NIGHTWIRE // 0123456789 // АаБб 12:34</span>
            </div>
            <p className="settings-desc">{t(lang, "settings.fontDesc")}</p>
          </section>

          <section className="settings-group">
            <div className="settings-group-label"><span className="settings-index">06</span>{t(lang, "settings.scales")}</div>
            {SCALE_SLIDERS.map((slider) => (
              <label key={slider.key} className="settings-slider-row">
                <b>{t(lang, SCALE_LABEL[slider.key])}</b>
                <input
                  type="range"
                  className="settings-range"
                  min={slider.min}
                  max={slider.max}
                  step={slider.step}
                  value={scales[slider.key]}
                  onChange={(event) => onScales({ ...scales, [slider.key]: Number(event.target.value) })}
                />
                <output>×{scales[slider.key].toFixed(2)}</output>
              </label>
            ))}
            <p className="settings-desc">{t(lang, "settings.scalesDesc")}</p>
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
