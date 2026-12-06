import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { t, type Lang } from "../game/i18n";

interface DoxGateProps {
  hostname: string;
  lang: Lang;
  onSuccess: () => void;
  onCancel: () => void;
}

type Step = "hack" | "waiting" | "doks" | "logs" | "kill";

interface LogTriple {
  a: number;
  b: number;
  c: number;
}

function randomIp(): string {
  const part = () => Math.floor(Math.random() * 240) + 10;
  return `10.${part()}.${part()}.${Math.floor(Math.random() * 250) + 2}`;
}

function makeLogs(): LogTriple[] {
  return Array.from({ length: 3 }, () => {
    const a = 2 + Math.floor(Math.random() * 8);
    const b = 4 + Math.floor(Math.random() * 6);
    const c = 1 + Math.floor(Math.random() * 3);
    return { a, b: Math.max(b, c + 1), c };
  });
}

/**
 * "Dox" terminal gate used before every encrypted node in Endless mode.
 * Flow: sudo hack ip$ HOST → 5s → IP; sudo doks$ ipname IP → 3 logs;
 * PIN = Σ a*(b-c); sudo kill PIN.
 */
export default function DoxGate({ hostname, lang, onSuccess, onCancel }: DoxGateProps) {
  const [step, setStep] = useState<Step>("hack");
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [ip, setIp] = useState("");
  const [countdown, setCountdown] = useState(5);
  const [logs, setLogs] = useState<LogTriple[]>([]);
  const [pin, setPin] = useState<number | null>(null);
  const [display, setDisplay] = useState("0");
  const [selectedLog, setSelectedLog] = useState(0);
  const [results, setResults] = useState<number[]>([]);
  const linesRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const expectedHack = useMemo(() => `sudo hack ip$ ${hostname}`, [hostname]);
  const expectedDoks = useMemo(() => `sudo doks$ ipname ${ip}`, [ip]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [step]);

  // Step 1: wait 5 seconds, then reveal the IP.
  useEffect(() => {
    if (step !== "waiting") return;
    if (countdown <= 0) {
      const nextIp = randomIp();
      setIp(nextIp);
      setStep("doks");
      setError("");
      return;
    }
    const timer = window.setTimeout(() => setCountdown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [step, countdown]);

  // Step 2: after the doks command, stream exactly 3 logs.
  useEffect(() => {
    if (step !== "logs") return;
    const triples = makeLogs();
    setLogs([]);
    setResults([]);
    setPin(null);
    setDisplay("0");
    const timers = triples.map((triple, index) =>
      window.setTimeout(() => {
        setLogs((current) => [...current, triple]);
        setResults((current) => [...current, triple.a * (triple.b - triple.c)]);
        if (index === triples.length - 1) {
          const total = triples.reduce((sum, entry) => sum + entry.a * (entry.b - entry.c), 0);
          setPin(total);
          setStep("kill");
        }
      }, 500 * (index + 1)),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [step]);

  useEffect(() => {
    if (linesRef.current) linesRef.current.scrollTop = linesRef.current.scrollHeight;
  }, [step, logs, countdown, ip, error, pin]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const command = input.trim().replace(/\s+/g, " ");
    setError("");

    if (step === "hack") {
      if (command !== expectedHack) {
        setError(t(lang, "dox.errCmd"));
        return;
      }
      setInput("");
      setCountdown(5);
      setStep("waiting");
      return;
    }

    if (step === "doks") {
      if (command !== expectedDoks) {
        setError(t(lang, "dox.errCmd"));
        return;
      }
      setInput("");
      setStep("logs");
      return;
    }

    if (step === "kill") {
      const expected = `sudo kill ${pin ?? ""}`;
      if (command !== expected) {
        setError(t(lang, "dox.errPin"));
        return;
      }
      setInput("");
      window.setTimeout(onSuccess, 650);
    }
  }

  function calcFormula() {
    const log = logs[selectedLog];
    if (!log) return;
    const value = log.a * (log.b - log.c);
    setDisplay(String(value));
  }

  function calcSum() {
    setDisplay(String(results.reduce((sum, value) => sum + value, 0)));
  }

  function calcClear() {
    setDisplay("0");
  }

  const hintCommand = step === "hack" ? expectedHack : step === "doks" ? expectedDoks : step === "kill" && pin !== null ? `sudo kill ${pin}` : "";

  return (
    <div className="dox-screen" role="dialog" aria-modal="true" aria-labelledby="dox-title">
      <div className="dox-grid-bg" />
      <section className="dox-window">
        <header className="dox-head">
          <div>
            <div className="eyebrow"><span className="signal-dot danger-dot" /> {t(lang, "dox.seal")}</div>
            <h2 id="dox-title">{t(lang, "dox.title")}<span className="accent-dot">.</span></h2>
            <p>{t(lang, "dox.target", { host: hostname })}</p>
          </div>
          <button className="icon-close" onClick={onCancel} aria-label={t(lang, "dox.back")}>×</button>
        </header>

        <div className="dox-layout">
          <div className="dox-terminal" ref={linesRef}>
            <div className="dox-line"><span className="dox-prompt">&gt;_</span> {t(lang, "dox.step1")} <code>{expectedHack}</code></div>
            {step !== "hack" && <div className="dox-line ok"><span className="dox-prompt">&gt;</span> {expectedHack}</div>}
            {step === "waiting" && <div className="dox-line dim">⏳ {t(lang, "dox.wait", { s: countdown })}</div>}
            {ip && <div className="dox-line ok">✓ {t(lang, "dox.ipFound", { ip })}</div>}
            {step === "doks" || step === "logs" || step === "kill" ? (
              <>
                <div className="dox-line"><span className="dox-prompt">&gt;_</span> {t(lang, "dox.step2")} <code>{expectedDoks}</code></div>
                {step !== "doks" && <div className="dox-line ok"><span className="dox-prompt">&gt;</span> {expectedDoks}</div>}
              </>
            ) : null}
            {step === "logs" || step === "kill" ? <div className="dox-line dim">📡 {t(lang, "dox.logs")}</div> : null}
            {logs.map((log, index) => (
              <div className="dox-line log" key={index}>{t(lang, "dox.logLine", { n: index + 1, a: log.a, b: log.b, c: log.c })}</div>
            ))}
            {(step === "logs" || step === "kill") && (
              <div className="dox-line dim">🧮 {t(lang, "dox.formula")}</div>
            )}
            {step === "kill" && (
              <>
                <div className="dox-line"><span className="dox-prompt">&gt;_</span> {t(lang, "dox.step3")} <code>sudo kill {'{pin}'}</code></div>
                {pin !== null && <div className="dox-line ok">✓ {t(lang, "dox.ok")}</div>}
              </>
            )}
            {error && <div className="dox-line error">✗ {error}</div>}

            <form className="dox-input-row" onSubmit={submit}>
              <span className="dox-prompt">&gt;_</span>
              <input
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={t(lang, "dox.placeholder")}
                spellCheck={false}
                autoComplete="off"
                aria-label="console"
              />
              <button type="submit">{t(lang, "dox.run")}</button>
            </form>
            {hintCommand && step !== "kill" && (
              <button type="button" className="dox-hint-cmd" onClick={() => setInput(hintCommand)}>
                {hintCommand}
              </button>
            )}
          </div>

          <aside className="dox-calc" aria-label={t(lang, "dox.calc")}>
            <div className="dox-calc-title">{t(lang, "dox.calc")}</div>
            <div className="dox-calc-display" aria-live="polite"><small>{t(lang, "dox.display")}</small><b>{display}</b></div>
            <div className="dox-calc-logs" role="radiogroup" aria-label="log">
              {logs.map((log, index) => (
                <button
                  key={index}
                  type="button"
                  className={selectedLog === index ? "is-active" : ""}
                  onClick={() => setSelectedLog(index)}
                >
                  {t(lang, "dox.log", { n: index + 1 })} · {log.a},{log.b},{log.c}
                </button>
              ))}
            </div>
            <div className="dox-calc-actions">
              <button type="button" onClick={calcFormula}>{t(lang, "dox.actFormula")}</button>
              <button type="button" onClick={calcSum}>{t(lang, "dox.actSum")}</button>
              <button type="button" onClick={calcClear}>{t(lang, "dox.actClear")}</button>
            </div>
            <p>{t(lang, "dox.calcHint")}</p>
          </aside>
        </div>
      </section>
    </div>
  );
}
