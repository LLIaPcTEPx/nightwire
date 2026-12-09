import { useState, type FormEvent } from "react";
import {
  AccountError,
  checkServer,
  configureAccountServer,
  loadAccountServer,
  login,
  logout,
  register,
  type AccountErrorCode,
  type AccountSession,
} from "../game/accounts";
import { t, type Lang } from "../game/i18n";

interface AccountPanelProps {
  lang: Lang;
  initialMode?: "login" | "register";
  /** The desktop application may only sign in; registration lives on the website. */
  allowRegister?: boolean;
  session: AccountSession | null;
  cloud: boolean;
  syncing: boolean;
  onSession: (session: AccountSession | null) => void;
  onUpload: () => void;
  onDownload: () => void;
  onCloudStatus?: (available: boolean) => void;
  onLeaderboard: () => void;
  onClose: () => void;
}

const ERROR_KEY: Record<AccountErrorCode, string> = {
  errNickFormat: "account.errNickFormat",
  errNickTaken: "account.errNickTaken",
  errPasswordShort: "account.errPasswordShort",
  errPasswordMatch: "account.errPasswordMatch",
  errBadLogin: "account.errBadLogin",
  errNetwork: "account.errNetwork",
};

export default function AccountPanel({ lang, initialMode = "login", allowRegister = true, session, cloud, syncing, onSession, onUpload, onDownload, onCloudStatus, onLeaderboard, onClose }: AccountPanelProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [serverOrigin, setServerOrigin] = useState(() => loadAccountServer());
  const [serverChecking, setServerChecking] = useState(false);
  const [serverMessage, setServerMessage] = useState("");

  async function connectServer() {
    setServerMessage("");
    setServerChecking(true);
    try {
      configureAccountServer(serverOrigin);
      const available = await checkServer(true);
      onCloudStatus?.(available);
      setServerMessage(t(lang, available ? "account.serverOk" : "account.serverBad"));
    } catch {
      setServerMessage(t(lang, "account.invalidServerUrl"));
    } finally {
      setServerChecking(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = mode === "register"
        ? await register(nickname, password, confirm)
        : await login(nickname, password);
      onSession(result);
    } catch (caught) {
      const code = caught instanceof AccountError ? caught.code : "errNetwork";
      setError(t(lang, ERROR_KEY[code]));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop account-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="account-window" role="dialog" aria-modal="true" aria-labelledby="account-title">
        <header className="account-head">
          <div>
            <div className="eyebrow"><span className="signal-dot" /> {t(lang, "account.seal")}</div>
            <h2 id="account-title">{session ? t(lang, "account.profile") : t(lang, "account.title")}<span className="accent-dot">.</span></h2>
          </div>
          <div className="account-head-actions">
            <button type="button" className="account-action account-leaderboard-btn" onClick={onLeaderboard}>{t(lang, "leaderboard.button")}</button>
            <button className="icon-close" onClick={onClose} aria-label={t(lang, "account.close")}>×</button>
          </div>
        </header>

        {session ? (
          <div className="account-profile">
            <div className="account-avatar">{session.nickname.slice(0, 2).toUpperCase()}</div>
            <div className="account-name">
              <b>{session.nickname}</b>
              <small>{session.mode === "cloud" ? t(lang, "account.cloudMode") : t(lang, "account.localMode")}</small>
            </div>
            <span className={`account-sync ${syncing ? "is-busy" : ""}`}>{syncing ? t(lang, "account.syncing") : t(lang, "account.synced")}</span>

            <div className="account-actions">
              <button className="account-action" onClick={onUpload} disabled={syncing}>
                <span>↑</span>{t(lang, "account.upload")}
              </button>
              <button className="account-action" onClick={onDownload} disabled={syncing}>
                <span>↓</span>{t(lang, "account.download")}
              </button>
            </div>
            <p className="account-note">{session.mode === "cloud" ? t(lang, "account.cloudNote") : t(lang, "account.localNote")}</p>
            <button className="account-logout" onClick={() => { logout(); onSession(null); }}>{t(lang, "account.logout")}</button>
          </div>
        ) : (
          <>
            <div className={`account-tabs ${allowRegister ? "" : "is-single"}`} role="tablist">
              <button role="tab" aria-selected={mode === "login"} className={mode === "login" ? "is-active" : ""} onClick={() => { setMode("login"); setError(""); }}>{t(lang, "account.login")}</button>
              {allowRegister && (
                <button role="tab" aria-selected={mode === "register"} className={mode === "register" ? "is-active" : ""} onClick={() => { setMode("register"); setError(""); }}>{t(lang, "account.register")}</button>
              )}
            </div>
            {!allowRegister && <p className="account-note account-app-note">{t(lang, "account.appNote")}</p>}

            {!allowRegister && (
              <div className="account-server-setup">
                <label htmlFor="account-server-url">{t(lang, "account.serverUrl")}</label>
                <div className="account-server-row">
                  <input
                    id="account-server-url"
                    value={serverOrigin}
                    spellCheck={false}
                    autoComplete="url"
                    onChange={(event) => setServerOrigin(event.target.value)}
                    placeholder={t(lang, "account.serverPlaceholder")}
                  />
                  <button type="button" onClick={() => void connectServer()} disabled={serverChecking}>
                    {serverChecking ? "…" : t(lang, "account.serverConnect")}
                  </button>
                </div>
                <small>{serverMessage || t(lang, "account.serverHelp")}</small>
              </div>
            )}

            <form className="account-form" onSubmit={submit}>
              <label htmlFor="account-nick">{t(lang, "account.nickname")}</label>
              <input
                id="account-nick"
                value={nickname}
                maxLength={20}
                autoComplete="username"
                spellCheck={false}
                onChange={(event) => setNickname(event.target.value)}
                placeholder="GHOST_07"
              />

              <label htmlFor="account-pass">{t(lang, "account.password")}</label>
              <input
                id="account-pass"
                type="password"
                value={password}
                maxLength={64}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                onChange={(event) => setPassword(event.target.value)}
              />

              {mode === "register" && (
                <>
                  <label htmlFor="account-confirm">{t(lang, "account.confirm")}</label>
                  <input
                    id="account-confirm"
                    type="password"
                    value={confirm}
                    maxLength={64}
                    autoComplete="new-password"
                    onChange={(event) => setConfirm(event.target.value)}
                  />
                </>
              )}

              {error && <p className="account-error" role="alert">{error}</p>}
              <p className="account-note">{cloud ? t(lang, "account.cloudAvailable") : t(lang, "account.localAvailable")}</p>

              <button className="account-submit" type="submit" disabled={busy || !nickname.trim() || !password}>
                {busy ? t(lang, "account.wait") : mode === "register" ? t(lang, "account.create") : t(lang, "account.enter")}
                <span>↗</span>
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
