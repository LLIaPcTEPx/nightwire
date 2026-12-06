import { useEffect, useRef, useState, useCallback } from "react";
import { createFakeIp } from "../game/data";
import { generateCandidate, type CandidateData } from "../game/candidates";
import { t, type Lang } from "../game/i18n";
import type { NetworkNode } from "../game/types";

interface CandidateScreeningProps {
  node: NetworkNode;
  lang: Lang;
  onCancel: () => void;
  onAccess: (node: NetworkNode, ipAddress: string) => void;
  onFail: (node: NetworkNode) => void;
}

const QUOTA_TARGET = 4;
const MAX_STRIKES = 3;

function renderFace(
  features: CandidateData["features"],
  isPhoto = false,
  discrepancy?: CandidateData["photoDiscrepancy"],
  isGlitching = false,
) {
  const eyeColor = (isPhoto && discrepancy?.demonicEyes)
    ? "#ff2222"
    : (isPhoto && discrepancy?.alteredEyeColor)
      ? discrepancy.alteredEyeColor
      : features.eyeColor;

  const hairColor = (isPhoto && discrepancy?.alteredHairColor)
    ? discrepancy.alteredHairColor
    : features.hairColor;

  const hasGlasses = (isPhoto && discrepancy?.alteredGlasses !== undefined)
    ? discrepancy.alteredGlasses
    : features.glasses;

  const mouthType = (isPhoto && discrepancy?.alteredMouth)
    ? discrepancy.alteredMouth
    : features.mouth;

  return (
    <svg viewBox="0 0 200 240" className={`candidate-portrait-svg ${isGlitching ? "is-glitched" : ""}`}>
      <defs>
        <radialGradient id="faceShade" cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.3" />
        </radialGradient>
        <filter id="photoNoise" x="0%" y="0%" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" result="noise" />
          <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.35 0" />
          <feBlend mode="multiply" in="SourceGraphic" result="blend" />
        </filter>
      </defs>

      {/* Background backing */}
      <rect width="200" height="240" fill={isPhoto ? "#1c1815" : "#141c22"} rx="6" />

      {/* Shoulders & Clothing */}
      <path d="M 20 240 Q 40 180 85 180 L 115 180 Q 160 180 180 240 Z" fill={features.clothingColor} />
      <path d="M 85 180 L 100 215 L 115 180 Z" fill="#ffffff" />
      <polygon points="96,182 104,182 102,230 98,230" fill={features.tieColor} />

      {/* Neck */}
      <rect x="86" y="145" width="28" height="40" fill={features.skinTone} />
      <rect x="86" y="145" width="28" height="40" fill="url(#faceShade)" />

      {/* Head */}
      <g className="candidate-head-group">
        <ellipse cx="100" cy="110" rx="46" ry="56" fill={features.skinTone} />
        <ellipse cx="100" cy="110" rx="46" ry="56" fill="url(#faceShade)" />

        {/* Ears */}
        <circle cx="54" cy="112" r="10" fill={features.skinTone} />
        <circle cx="146" cy="112" r="10" fill={features.skinTone} />

        {/* Hair Styles */}
        {features.hairStyle === "short" && (
          <path d="M 52 95 Q 52 50 100 50 Q 148 50 148 95 Q 120 72 100 75 Q 80 72 52 95 Z" fill={hairColor} />
        )}
        {features.hairStyle === "wavy" && (
          <path d="M 48 105 Q 46 45 100 45 Q 154 45 152 105 Q 138 68 100 70 Q 62 68 48 105 Z" fill={hairColor} />
        )}
        {features.hairStyle === "parted" && (
          <path d="M 52 98 Q 50 52 100 52 Q 148 52 148 98 Q 120 62 82 66 Q 60 76 52 98 Z" fill={hairColor} />
        )}
        {features.hairStyle === "buzz" && (
          <path d="M 54 90 Q 54 58 100 58 Q 146 58 146 90 Z" fill={hairColor} opacity="0.8" />
        )}
        {features.hairStyle === "long" && (
          <path d="M 46 130 Q 46 48 100 48 Q 154 48 154 130 Q 140 70 100 70 Q 60 70 46 130 Z" fill={hairColor} />
        )}

        {/* Eyebrows */}
        <path d="M 72 90 Q 82 86 92 90" stroke={hairColor} strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <path d="M 108 90 Q 118 86 128 90" stroke={hairColor} strokeWidth="3.5" fill="none" strokeLinecap="round" />

        {/* Eyes */}
        <ellipse cx="82" cy="100" rx="9" ry="6" fill="#ffffff" />
        <ellipse cx="118" cy="100" rx="9" ry="6" fill="#ffffff" />
        <circle cx="82" cy="100" r="4.5" fill={eyeColor} />
        <circle cx="118" cy="100" r="4.5" fill={eyeColor} />
        {!discrepancy?.demonicEyes ? (
          <>
            <circle cx="82" cy="100" r="2.2" fill="#000000" />
            <circle cx="118" cy="100" r="2.2" fill="#000000" />
            <circle cx="84" cy="98" r="1.2" fill="#ffffff" />
            <circle cx="120" cy="98" r="1.2" fill="#ffffff" />
          </>
        ) : (
          <>
            <circle cx="82" cy="100" r="6" fill="#ff0000" filter="drop-shadow(0 0 4px #ff0000)" />
            <circle cx="118" cy="100" r="6" fill="#ff0000" filter="drop-shadow(0 0 4px #ff0000)" />
          </>
        )}

        {/* Nose */}
        <path d="M 100 98 L 102 118 L 96 122 L 104 122" stroke="#a07248" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />

        {/* Mouth */}
        {mouthType === "neutral" && (
          <path d="M 88 138 Q 100 140 112 138" stroke="#8c4838" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        )}
        {mouthType === "smile" && (
          <path d="M 86 136 Q 100 146 114 136" stroke="#8c4838" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        )}
        {mouthType === "tense" && (
          <path d="M 90 140 L 110 140" stroke="#8c4838" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        )}
        {mouthType === "creepy" && (
          <path d="M 78 132 Q 100 156 122 132 Q 100 142 78 132 Z" fill="#2a0000" stroke="#ff2222" strokeWidth="2" />
        )}

        {/* Facial Hair */}
        {features.facialHair && (
          <path d="M 84 132 Q 100 162 116 132 Q 108 152 100 152 Q 92 152 84 132 Z" fill={hairColor} opacity="0.65" />
        )}

        {/* Mole */}
        {features.hasMole && <circle cx="124" cy="126" r="2" fill="#3a1e12" />}

        {/* Glasses */}
        {hasGlasses && (
          <g>
            <circle cx="82" cy="100" r="14" stroke="#dcd2b4" strokeWidth="2.5" fill="rgba(255,255,255,0.12)" />
            <circle cx="118" cy="100" r="14" stroke="#dcd2b4" strokeWidth="2.5" fill="rgba(255,255,255,0.12)" />
            <line x1="96" y1="100" x2="104" y2="100" stroke="#dcd2b4" strokeWidth="2.5" />
            <line x1="68" y1="100" x2="56" y2="98" stroke="#dcd2b4" strokeWidth="2" />
            <line x1="132" y1="100" x2="144" y2="98" stroke="#dcd2b4" strokeWidth="2" />
          </g>
        )}
      </g>

      {/* Glitch Overlay if Photo is distorted */}
      {isGlitching && (
        <g className="candidate-photo-noise-overlay">
          <rect width="200" height="240" fill="none" stroke="#ff4444" strokeWidth="3" opacity="0.8" />
          <line x1="0" y1="45" x2="200" y2="45" stroke="#00ffff" strokeWidth="4" opacity="0.75" />
          <line x1="0" y1="92" x2="200" y2="92" stroke="#ff00ff" strokeWidth="3" opacity="0.8" />
          <line x1="0" y1="148" x2="200" y2="148" stroke="#00ffff" strokeWidth="5" opacity="0.75" />
          <line x1="0" y1="190" x2="200" y2="190" stroke="#ffffff" strokeWidth="2" opacity="0.9" />
          <rect x="25" y="70" width="150" height="18" fill="#ff0055" opacity="0.3" />
          <rect x="10" y="130" width="180" height="14" fill="#00ffcc" opacity="0.25" />
        </g>
      )}
    </svg>
  );
}

export default function CandidateScreening({ node, lang, onCancel, onAccess, onFail }: CandidateScreeningProps) {
  const [candidateIndex, setCandidateIndex] = useState(1);
  const [candidate, setCandidate] = useState<CandidateData>(() => generateCandidate(1));
  const [healthyAccepted, setHealthyAccepted] = useState(0);
  const [strikes, setStrikes] = useState(0);
  const [hasPhoto, setHasPhoto] = useState(false);
  const [flashActive, setFlashActive] = useState(false);
  const [headTwitched, setHeadTwitched] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "good" | "error"; text: string } | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [solvedIp, setSolvedIp] = useState("");
  const [lockedOut, setLockedOut] = useState(false);

  const twitchTimerRef = useRef<number | null>(null);

  // Next candidate generator
  const nextCandidate = useCallback(() => {
    setCandidateIndex((current) => {
      const nextId = current + 1;
      setCandidate(generateCandidate(nextId));
      setHasPhoto(false);
      setHeadTwitched(false);
      return nextId;
    });
  }, []);

  // Periodic head twitch if anomaly is active
  useEffect(() => {
    if (solvedIp || lockedOut || !candidate.hasHeadTwitch) {
      setHeadTwitched(false);
      return;
    }

    const scheduleTwitch = () => {
      const delay = Math.random() * 2000 + 2200; // Twitch every 2.2 - 4.2 seconds
      twitchTimerRef.current = window.setTimeout(() => {
        setHeadTwitched(true);
        // Split-second unnatural head rotation (240ms duration)
        window.setTimeout(() => {
          setHeadTwitched(false);
          scheduleTwitch();
        }, 240);
      }, delay);
    };

    scheduleTwitch();

    return () => {
      if (twitchTimerRef.current !== null) {
        clearTimeout(twitchTimerRef.current);
      }
    };
  }, [candidate, solvedIp, lockedOut]);

  // Handle Photo Capture
  const takePhoto = useCallback(() => {
    if (solvedIp || lockedOut) return;
    setFlashActive(true);
    window.setTimeout(() => setFlashActive(false), 220);
    setHasPhoto(true);
  }, [solvedIp, lockedOut]);

  // Accept candidate (Space) -> Must be Healthy
  const handleAccept = useCallback(() => {
    if (solvedIp || lockedOut) return;

    if (!candidate.isSick) {
      // Candidate was Healthy! Correct!
      const nextAccepted = healthyAccepted + 1;
      setHealthyAccepted(nextAccepted);
      setFeedback({ tone: "good", text: t(lang, "interview.correctAccept") });

      if (nextAccepted >= QUOTA_TARGET) {
        setSolvedIp(createFakeIp());
        return;
      }
      nextCandidate();
    } else {
      // Candidate was Sick! Mistake!
      const nextStrikes = strikes + 1;
      setStrikes(nextStrikes);
      setShakeKey((k) => k + 1);
      const reason = lang === "ru" ? candidate.anomalyReasonRu : candidate.anomalyReasonEn;
      setFeedback({ tone: "error", text: t(lang, "interview.mistakeAccept", { reason }) });

      if (nextStrikes >= MAX_STRIKES) {
        setLockedOut(true);
        return;
      }
      nextCandidate();
    }
  }, [candidate, healthyAccepted, strikes, solvedIp, lockedOut, lang, nextCandidate]);

  // Call Security (E) -> Must be Sick
  const handleReject = useCallback(() => {
    if (solvedIp || lockedOut) return;

    if (candidate.isSick) {
      // Candidate was Sick! Correct call!
      const reason = lang === "ru" ? candidate.anomalyReasonRu : candidate.anomalyReasonEn;
      setFeedback({ tone: "good", text: t(lang, "interview.correctReject", { reason }) });
      nextCandidate();
    } else {
      // Candidate was Healthy! Mistake!
      const nextStrikes = strikes + 1;
      setStrikes(nextStrikes);
      setShakeKey((k) => k + 1);
      setFeedback({ tone: "error", text: t(lang, "interview.mistakeReject") });

      if (nextStrikes >= MAX_STRIKES) {
        setLockedOut(true);
        return;
      }
      nextCandidate();
    }
  }, [candidate, strikes, solvedIp, lockedOut, lang, nextCandidate]);

  // Keyboard shortcut listener (Space = Accept, E = Security Reject, F = Photo)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (solvedIp || lockedOut) return;

      const code = event.code;
      const key = event.key.toLowerCase();

      if (code === "Space") {
        event.preventDefault();
        handleAccept();
      } else if (code === "KeyE" || key === "e" || key === "у") {
        event.preventDefault();
        handleReject();
      } else if (code === "KeyF" || key === "f" || key === "а") {
        event.preventDefault();
        takePhoto();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleAccept, handleReject, takePhoto, solvedIp, lockedOut]);

  return (
    <div className="modal-backdrop interview-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <section className="interview-window" role="dialog" aria-modal="true" aria-labelledby="interview-title">
        {/* Flash effect */}
        {flashActive && <div className="interview-flash-overlay" aria-hidden="true" />}

        {/* Topbar */}
        <header className="interview-top">
          <div className="cipher-window-brand">
            <span className="terminal-glyph">&gt;_</span>
            <span>{t(lang, "interview.brand")}</span>
          </div>
          <div className="cipher-target">
            <i className="signal-dot danger-dot" /> TARGET <b>{node.hostname}</b>
          </div>
          <button className="icon-close" onClick={onCancel} aria-label={t(lang, "interview.close")}>×</button>
        </header>

        {/* Main Layout */}
        <div className="interview-layout">
          {/* Left / Center: The Desk & Candidate Viewport */}
          <div className="interview-chamber">
            <div className="interview-viewport-header">
              <span className="eyebrow">
                <span className="signal-dot" /> {t(lang, "interview.seal")}
              </span>
              <div className="interview-counters">
                <span className="interview-counter quota-counter">
                  {t(lang, "interview.quota")}: <b>{healthyAccepted} / {QUOTA_TARGET}</b>
                </span>
                <span className="interview-counter strikes-counter">
                  {t(lang, "interview.strikes")}: <b>{strikes} / {MAX_STRIKES}</b>
                </span>
              </div>
            </div>

            {/* Candidate Desk Area */}
            <div className="interview-scene-grid">
              {/* Candidate Box */}
              <div className="candidate-box">
                <div className={`candidate-frame ${headTwitched ? "is-head-twitched" : ""}`}>
                  {renderFace(candidate.features, false, undefined, false)}
                </div>

                <div className="candidate-badge">
                  <span className="candidate-seq">#{candidateIndex}</span>
                  <strong>{candidate.name}</strong>
                  <span>{candidate.age} {t(lang, "interview.yearsOld")}</span>
                </div>

                {/* Speech transcript */}
                <div className="candidate-speech-bubble">
                  <small>{t(lang, "interview.speechLabel")}</small>
                  <p>“{lang === "ru" ? candidate.speech.textRu : candidate.speech.textEn}”</p>
                </div>
              </div>

              {/* Desk Tools: Camera & Polaroid Photo */}
              <div className="desk-tools-area">
                <div className="desk-camera-card">
                  <div className="desk-camera-glyph" onClick={takePhoto} role="button" tabIndex={0} title={t(lang, "interview.takePhoto")}>
                    <div className="camera-lens" />
                    <span className="camera-shutter-dot" />
                  </div>
                  <button className="camera-trigger-button" type="button" onClick={takePhoto}>
                    📷 {hasPhoto ? t(lang, "interview.retakePhoto") : t(lang, "interview.takePhoto")}
                  </button>
                </div>

                {/* Instant Polaroid Photo */}
                <div className="polaroid-card">
                  <div className="polaroid-header">
                    <span>{t(lang, "interview.photoCard")}</span>
                  </div>
                  <div className="polaroid-photo-viewport">
                    {hasPhoto ? (
                      renderFace(
                        candidate.features,
                        true,
                        candidate.photoDiscrepancy,
                        candidate.hasPhotoGlitch,
                      )
                    ) : (
                      <div className="polaroid-empty-state">
                        <span>📷</span>
                        <p>{t(lang, "interview.noPhoto")}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Feedback Alert */}
            {feedback && (
              <div key={shakeKey} className={`interview-feedback-alert is-${feedback.tone}`}>
                <span className="feedback-glyph">{feedback.tone === "good" ? "✓" : "⚠"}</span>
                <p>{feedback.text}</p>
              </div>
            )}

            {/* Bottom Actions Bar */}
            <div className="interview-actions-bar">
              {solvedIp ? (
                <div className="interview-success-row">
                  <div className="cipher-success">
                    <span className="success-check">✓</span>
                    <div>
                      <small>{t(lang, "cipher.ipSolved")}</small>
                      <strong>{solvedIp}</strong>
                    </div>
                  </div>
                  <button className="cipher-submit interview-enter-combat" onClick={() => onAccess(node, solvedIp)}>
                    {t(lang, "interview.enterBattle")} <span>↗</span>
                  </button>
                </div>
              ) : lockedOut ? (
                <div className="interview-failed-row">
                  <div className="interview-lockdown-text">{t(lang, "interview.failed")}</div>
                  <button className="cipher-submit hunt-choose hunt-failed" onClick={() => onFail(node)}>
                    {t(lang, "interview.close")} <span>×</span>
                  </button>
                </div>
              ) : (
                <div className="interview-decide-buttons">
                  <button
                    className="interview-btn btn-accept"
                    type="button"
                    onClick={handleAccept}
                    title="Press Space"
                  >
                    <span className="btn-key-badge">SPACE</span>
                    <strong>{t(lang, "interview.accept")}</strong>
                  </button>

                  <button
                    className="interview-btn btn-reject"
                    type="button"
                    onClick={handleReject}
                    title="Press E"
                  >
                    <span className="btn-key-badge">E</span>
                    <strong>{t(lang, "interview.reject")}</strong>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Protocols & Inspection Rules */}
          <aside className="interview-manual">
            <div className="eyebrow"><span className="signal-dot danger-dot" /> PROTOCOL // ICE</div>
            <h2 id="interview-title">{t(lang, "interview.title")}<span className="accent-dot">.</span></h2>
            <p className="interview-guide-intro">{t(lang, "interview.desc")}</p>

            <div className="rules-checklist">
              <div className="rule-item">
                <span className="rule-badge">01</span>
                <p>{t(lang, "interview.rule1")}</p>
              </div>

              <div className="rule-item">
                <span className="rule-badge">02</span>
                <p>{t(lang, "interview.rule2")}</p>
              </div>

              <div className="rule-item">
                <span className="rule-badge">03</span>
                <p>{t(lang, "interview.rule3")}</p>
              </div>

              <div className="rule-item">
                <span className="rule-badge">04</span>
                <p>{t(lang, "interview.rule4")}</p>
              </div>
            </div>

            <div className="rule-healthy-note">
              <i className="status-square" />
              <p>{t(lang, "interview.ruleHealthy")}</p>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
