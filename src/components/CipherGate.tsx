import { useState, type FormEvent } from "react";
import { t, type Lang } from "../game/i18n";
import { createCipherPuzzle, createFakeIp } from "../game/data";
import type { NetworkNode } from "../game/types";

interface CipherGateProps {
  node: NetworkNode;
  lang: Lang;
  onCancel: () => void;
  onAccess: (node: NetworkNode, ipAddress: string) => void;
}

export default function CipherGate({ node, lang, onCancel, onAccess }: CipherGateProps) {
  const [puzzle] = useState(() => createCipherPuzzle(node));
  const [guess, setGuess] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [hinted, setHinted] = useState(false);
  const [error, setError] = useState("");
  const [solvedIp, setSolvedIp] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (solvedIp) {
      onAccess(node, solvedIp);
      return;
    }

    if (guess.trim().toUpperCase() === puzzle.secret) {
      setSolvedIp(createFakeIp());
      setError("");
      return;
    }

    setAttempts((current) => current + 1);
    setError(t(lang, "cipher.error"));
  }

  return (
    <div className="modal-backdrop cipher-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onCancel()}>
      <section className="cipher-window" role="dialog" aria-modal="true" aria-labelledby="cipher-title">
        <header className="cipher-window-top">
          <div className="cipher-window-brand"><span className="terminal-glyph">&gt;_</span><span>{t(lang, "cipher.brand")}</span></div>
          <div className="cipher-target"><i className="signal-dot danger-dot" /> {t(lang, "cipher.target")} <b>{node.hostname}</b></div>
          <button className="icon-close" onClick={onCancel} aria-label={t(lang, "nav.menu")}>×</button>
        </header>

        <div className="cipher-intro">
          <div>
            <div className="eyebrow"><span className="signal-dot danger-dot" /> {t(lang, "cipher.seal")}</div>
            <h2 id="cipher-title">{t(lang, "cipher.title")}<span className="accent-dot">.</span></h2>
            <p>{t(lang, "cipher.desc")}</p>
          </div>
          <div className="cipher-sequence"><span>{t(lang, "cipher.attempts")}</span><b>{String(attempts).padStart(2, "0")}</b><i>{t(lang, "cipher.unlimited")}</i></div>
        </div>

        <div className="cipher-layout">
          <div className={`cipher-payload ${solvedIp ? "payload-solved" : ""}`}>
            <div className="cipher-panel-label"><span>01 // {t(lang, "cipher.packet")}</span><span>{t(lang, "cipher.symbols", { count: puzzle.secret.length })}</span></div>
            <div className="cipher-code" aria-label={`Зашифрованная последовательность из ${puzzle.code.length} символов`}>
              {puzzle.code.map((symbol, index) => <span key={`${symbol}-${index}`}>{symbol}</span>)}
            </div>
            <div className="cipher-code-foot"><span>ENC / AES-SHADOW</span><span className="tiny-wave"><i /><i /><i /><i /><i /><i /></span><span>0{puzzle.code.length} BYTES</span></div>

            {solvedIp ? (
              <div className="cipher-success">
                <span className="success-check">✓</span>
                <div><small>{t(lang, "cipher.ipSolved")}</small><strong>{solvedIp}</strong></div>
              </div>
            ) : (
              <form className="cipher-form" onSubmit={submit}>
                <label htmlFor="decoded-word">{t(lang, "cipher.inputLabel")}</label>
                <div className="cipher-input-row">
                  <input
                    id="decoded-word"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    maxLength={10}
                    value={guess}
                    onChange={(event) => { setGuess(event.target.value.replace(/[^a-z]/gi, "").toUpperCase()); setError(""); }}
                    placeholder="ВВЕДИ КОД"
                    aria-describedby="cipher-feedback"
                  />
                  {hinted && <span className="cipher-hint-letter">{puzzle.secret[0]}</span>}
                </div>
                <div className="cipher-form-actions">
                  <span id="cipher-feedback" className={error ? "cipher-error" : "cipher-placeholder"} aria-live="polite">{error || t(lang, "cipher.helper")}</span>
                  <button className="button-quiet" type="button" disabled={hinted} onClick={() => setHinted(true)}>
                    {hinted ? t(lang, "cipher.hintUsed") : t(lang, "cipher.hint")}
                  </button>
                </div>
                <button className="cipher-submit" type="submit">{t(lang, "cipher.check")} <span>↗</span></button>
              </form>
            )}

            {solvedIp && <button className="cipher-submit cipher-access" onClick={() => onAccess(node, solvedIp)}>{t(lang, "cipher.enterBattle")} <span>↗</span></button>}
          </div>

          <aside className="cipher-key-panel">
            <div className="cipher-panel-label"><span>02 // {t(lang, "cipher.keyTitle")}</span><span>ROT: ∞</span></div>
            <div className="cipher-key-grid">
              {puzzle.key.map(({ letter, symbol }) => (
                <div className="cipher-key-entry" key={letter}>
                  <code>{symbol}</code><span>→</span><b>{letter}</b>
                </div>
              ))}
            </div>
            <div className="cipher-key-note"><span className="status-square" /> {t(lang, "cipher.keyNote")}</div>
          </aside>
        </div>

        <footer className="cipher-window-footer">
          <span><i /> {t(lang, "cipher.localNote")}</span>
          <button onClick={onCancel}>{t(lang, "cipher.cancel")} <span>ESC</span></button>
        </footer>
      </section>
    </div>
  );
}