import { useState, type CSSProperties } from "react";
import { t, type Lang } from "../game/i18n";

interface CodeDialProps {
  lang: Lang;
  /** Return true when the code opens the ritual; false shakes and clears the dial. */
  onSubmit: (code: string) => boolean;
}

const SLOTS = 4;

/**
 * Rotary dial with digit entry — the dedicated way into the 8-3-1-5 ritual.
 * It only materializes in the main menu when the settings whisper the right
 * combination: RU language · small text · terminal font.
 */
export default function CodeDial({ lang, onSubmit }: CodeDialProps) {
  const [digits, setDigits] = useState<number[]>([]);
  const [shake, setShake] = useState(false);

  const press = (digit: number) => {
    if (shake || digits.length >= SLOTS) return;
    const next = [...digits, digit];
    setDigits(next);
    if (next.length === SLOTS) {
      const opened = onSubmit(next.join(""));
      if (!opened) {
        setShake(true);
        window.setTimeout(() => {
          setShake(false);
          setDigits([]);
        }, 550);
      }
    }
  };

  return (
    <aside className={`menu-dial ${shake ? "is-shake" : ""}`} aria-label={t(lang, "dial.title")}>
      <div className="dial-head">
        <span><i className="signal-dot" /> {t(lang, "dial.title")}</span>
        <b>{t(lang, "dial.hint")}</b>
      </div>
      <div className="dial-face">
        {Array.from({ length: 10 }, (_, digit) => (
          <button
            key={digit}
            type="button"
            className={`dial-digit ${digits.includes(digit) ? "is-used" : ""}`}
            style={{ "--angle": `${-90 + digit * 36}deg` } as CSSProperties}
            onClick={() => press(digit)}
          >
            {digit}
          </button>
        ))}
        <div className="dial-center">
          <div className="dial-slots" aria-live="polite">
            {Array.from({ length: SLOTS }, (_, index) => (
              <i key={index} className={digits[index] !== undefined ? "is-filled" : ""}>{digits[index] ?? ""}</i>
            ))}
          </div>
          <button
            type="button"
            className="dial-clear"
            onClick={() => { setDigits([]); setShake(false); }}
          >
            {t(lang, "dial.clear")}
          </button>
        </div>
      </div>
      {shake && <div className="dial-wrong">{t(lang, "dial.wrong")}</div>}
    </aside>
  );
}
