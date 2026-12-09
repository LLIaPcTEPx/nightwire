import { useEffect, useRef, useState, type FormEvent } from "react";
import { checkRiddleAnswer } from "../game/achievements";
import { t, type Lang } from "../game/i18n";
import type { GraphicsLevel } from "../game/settings";

interface SecretRiddleProps {
  lang: Lang;
  /** For the fake menu's high-graphics motion (it lives outside app-shell). */
  graphics: GraphicsLevel;
  /** Profile data for the fake menu replica. */
  profile: { nickname: string; level: number; credits: number; hacked: number };
  onFail: () => void;
  onSuccess: () => void;
}

type SecretPhase = "blackout" | "question" | "fakeMenu" | "clickStorm" | "death";

const BLACKOUT_MS = 5000;
const DEATH_MS = 3800;
const STORM_SECONDS = 15;
const STORM_CLICKS = 125;

/**
 * The 8-3-1-5 ritual: the screen dies, a black-and-white riddle appears, and
 * behind a wrong answer waits only a shadow. A correct answer opens a menu
 * that is *almost* the original — find the tiny button, then click 125 times
 * in 15 seconds to claim the eleventh achievement.
 */
export default function SecretRiddle({ lang, graphics, profile, onFail, onSuccess }: SecretRiddleProps) {
  const [phase, setPhase] = useState<SecretPhase>("blackout");
  const [answer, setAnswer] = useState("");

  // Blackout: the screen dies, then the riddle surfaces after 5 seconds.
  useEffect(() => {
    if (phase !== "blackout") return;
    const timer = window.setTimeout(() => setPhase("question"), BLACKOUT_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // Death cutscene → back to the menu, ritual reset.
  useEffect(() => {
    if (phase !== "death") return;
    const timer = window.setTimeout(() => onFail(), DEATH_MS);
    return () => window.clearTimeout(timer);
  }, [phase, onFail]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (checkRiddleAnswer(answer)) setPhase("fakeMenu");
    else setPhase("death");
  };

  return (
    <div className="secret-root" data-graphics={graphics} role="dialog" aria-modal="true">
      {phase === "blackout" && <div className="secret-blackout" />}

      {phase === "question" && (
        <div className="secret-question-stage">
          <form className="secret-question-window" onSubmit={submit}>
            <div className="secret-window-bar"><span>SYSTEM_QUERY.EXE</span><i>— □ ×</i></div>
            <h2>{t(lang, "secret.answerLabel")}</h2>
            <p className="secret-riddle">{t(lang, "secret.question")}</p>
            <input
              autoFocus
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              placeholder={t(lang, "secret.answerPlaceholder")}
              aria-label={t(lang, "secret.answerLabel")}
            />
            <button type="submit">{t(lang, "secret.submit")}</button>
          </form>
        </div>
      )}

      {phase === "fakeMenu" && <FakeMenu lang={lang} profile={profile} onTiny={() => setPhase("clickStorm")} />}
      {phase === "clickStorm" && <ClickStorm lang={lang} onWin={onSuccess} onTimeout={() => setPhase("death")} />}

      {phase === "death" && (
        <div className="secret-death">
          <div className="death-fog" />
          <div className="death-shadow" />
          <div className="death-flash" />
          <div className="death-copy">
            <h2>{t(lang, "secret.death")}</h2>
            <p>{t(lang, "secret.deathDesc")}</p>
          </div>
        </div>
      )}
    </div>
  );
}

/** The main menu — but every button is dead and reads "...". Except one. */
function FakeMenu({ lang, profile, onTiny }: { lang: Lang; profile: { nickname: string; level: number; credits: number; hacked: number }; onTiny: () => void }) {
  return (
    <div className="secret-fake welcome-screen main-menu-screen">
      <div className="welcome-grid" />
      <div className="welcome-orbit orbit-a" /><div className="welcome-orbit orbit-b" />
      <div className="welcome-topline">
        <span className="brand-mark"><i /><i /><i /><b /></span>
        <span>NIGHTWIRE / ANOMALY DIVISION</span>
        <span>SECURE ENTRY // 00:00:01</span>
      </div>
      <div className="welcome-content menu-content">
        <div className="welcome-kicker"><span className="signal-dot" /> СИСТЕМА ГОТОВА <span>//</span> КАНАЛ ОТКРЫТ</div>
        <div className="welcome-wordmark">NIGHTWIRE<span>/NET</span></div>
        <h1>{t(lang, "menu.title1")}<br /><span>{t(lang, "menu.title2")}</span></h1>
        <p>{t(lang, "menu.desc")}</p>

        <div className="menu-modes">
          <button className="menu-play-button" type="button" disabled>
            <span className="menu-play-icon" aria-hidden="true">▶</span>
            <span className="menu-play-copy"><b>...</b><small>...</small></span>
            <span className="menu-play-arrow" aria-hidden="true">↗</span>
          </button>
          {profile.nickname && (
            <div className="menu-profile-strip">
              <span><i>{t(lang, "menu.operator")}</i><b>{profile.nickname}</b></span>
              <span><i>{t(lang, "menu.level")}</i><b>{String(profile.level).padStart(2, "0")}</b></span>
              <span><i>{t(lang, "menu.credits")}</i><b>${profile.credits.toLocaleString("en-US")}</b></span>
              <span><i>{t(lang, "menu.hacked")}</i><b>{profile.hacked}</b></span>
            </div>
          )}
          <div className="menu-secondary">
            <button className="menu-screen-button" type="button" disabled>...</button>
            <button className="menu-screen-button" type="button" disabled>...</button>
          </div>
          <div className="menu-hint-row">
            <span><i className="status-square" /> {t(lang, "secret.menuDots")}</span>
            <span>{profile.nickname || t(lang, "account.guest")}</span>
          </div>
        </div>
        <div className="welcome-disclaimer"><i /> ...</div>
      </div>
      <div className="welcome-side-code" aria-hidden="true">01001110<br />01000101<br />01010100<br />01010111<br />01001001<br />01010010<br />01000101</div>

      <div className="menu-account" aria-hidden="true">
        <div className="menu-account-buttons">
          <button type="button" className="menu-account-btn" disabled>...</button>
          <button type="button" className="menu-account-btn is-primary" disabled>...</button>
        </div>
        <button type="button" className="menu-account-btn leaderboard-menu-btn" disabled>...</button>
        <span className="menu-account-note">...</span>
      </div>

      {/* The difference from the original menu: one very small button. */}
      <button type="button" className="secret-tiny-button" aria-label="." onClick={onTiny} />

      <div className="welcome-footer"><span>NW://MAIN-MENU</span><span>BUILD 01.04.26</span><span>IP MASK ACTIVE</span></div>
    </div>
  );
}

/** 125 clicks, 15 seconds. Anywhere on the screen counts. */
function ClickStorm({ lang, onWin, onTimeout }: { lang: Lang; onWin: () => void; onTimeout: () => void }) {
  const [clicks, setClicks] = useState(0);
  const [remaining, setRemaining] = useState(STORM_SECONDS * 1000);
  const doneRef = useRef(false);
  const clicksRef = useRef(0);

  useEffect(() => {
    const started = performance.now();
    const tick = window.setInterval(() => {
      const left = STORM_SECONDS * 1000 - (performance.now() - started);
      if (left <= 0) {
        window.clearInterval(tick);
        if (!doneRef.current) {
          doneRef.current = true;
          onTimeout();
        }
      } else {
        setRemaining(left);
      }
    }, 90);
    return () => window.clearInterval(tick);
  }, [onTimeout]);

  const registerClick = () => {
    if (doneRef.current) return;
    clicksRef.current += 1;
    setClicks(clicksRef.current);
    if (clicksRef.current >= STORM_CLICKS) {
      doneRef.current = true;
      onWin();
    }
  };

  return (
    <div className="secret-storm" onPointerDown={registerClick}>
      <div className="secret-storm-scanlines" />
      <h2>{t(lang, "secret.stormTitle")}</h2>
      <p className="secret-storm-hint">{t(lang, "secret.stormHint")}</p>
      <div className="secret-storm-counters">
        <div><span>{t(lang, "secret.clicks")}</span><b>{clicks}<i>/{STORM_CLICKS}</i></b></div>
        <div><span>{t(lang, "secret.time")}</span><b>{(remaining / 1000).toFixed(1)}<i>s</i></b></div>
      </div>
      <div className="secret-storm-bar"><i style={{ width: `${Math.min(100, (clicks / STORM_CLICKS) * 100)}%` }} /></div>
      <div className="secret-storm-target" aria-hidden="true">CLICK</div>
    </div>
  );
}
