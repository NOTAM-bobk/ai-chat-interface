import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AccentId, Settings, Theme } from "../types";
import { ACCENTS, MODELS, WIDTHS } from "../types";
import { COMPUTER_RUNS_PER_HOUR, COMPUTER_STEPS_PER_REPLY, computerBudget } from "../lib/computer";
import { loadPuter, type PuterUser } from "../lib/puter";
import { welcomeLines } from "../lib/welcome";
import {
  BellIcon,
  CheckIcon,
  CloseIcon,
  DatabaseIcon,
  DownloadIcon,
  EyeIcon,
  EyeOffIcon,
  GearIcon,
  KeyIcon,
  PaletteIcon,
  PencilIcon,
  PromptIcon,
  SparkIcon,
  TrashIcon,
} from "./icons";

type AccountState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; user: PuterUser | null }
  | { status: "unavailable"; reason: string };

type GroqState = "checking" | "configured" | "missing" | "unreachable";

type SectionId = "you" | "ai" | "keys" | "appearance" | "prompt" | "notifications" | "data";

const SECTIONS: { id: SectionId; label: string; icon: ReactNode }[] = [
  { id: "you", label: "You", icon: <PencilIcon /> },
  { id: "ai", label: "AI provider", icon: <SparkIcon /> },
  { id: "keys", label: "API keys", icon: <KeyIcon /> },
  { id: "appearance", label: "Appearance", icon: <PaletteIcon /> },
  { id: "prompt", label: "System prompt", icon: <PromptIcon /> },
  { id: "notifications", label: "Notifications", icon: <BellIcon /> },
  { id: "data", label: "Data", icon: <DatabaseIcon /> },
];

const SWATCH: Record<AccentId, string> = {
  sand: "#e8e2d5",
  violet: "#8b7cf6",
  mint: "#67d6a8",
  rose: "#f2779a",
  sky: "#5aa9f0",
};

interface SettingsProps {
  open: boolean;
  onClose: () => void;
  modelId: string;
  onModelChange: (modelId: string) => void;
  chatCount: number;
  onClearChats: () => void;
  storageOk: boolean;
  onNotify: (message: string) => void;
  settings: Settings;
  onSettingsChange: (patch: Partial<Settings>) => void;
  onExportData: () => void;
  onImportData: (file: File) => void;
}

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`pref-switch${checked ? " is-on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="pref-switch-thumb" />
    </button>
  );
}

function Row({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="pref-row">
      <div className="pref-row-text">
        <p className="pref-row-title">{title}</p>
        {description ? <p className="pref-row-desc">{description}</p> : null}
      </div>
      <div className="pref-row-control">{children}</div>
    </div>
  );
}

function permissionLabel(): string {
  if (typeof Notification === "undefined") return "This browser doesn’t support notifications.";
  if (Notification.permission === "granted") return "Allowed in this browser.";
  if (Notification.permission === "denied") return "Blocked — enable it in your browser’s site settings.";
  return "You’ll be asked for permission when you turn this on.";
}

export function Settings({
  open,
  onClose,
  modelId,
  onModelChange,
  chatCount,
  onClearChats,
  storageOk,
  onNotify,
  settings,
  onSettingsChange,
  onExportData,
  onImportData,
}: SettingsProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [section, setSection] = useState<SectionId>("ai");
  const [account, setAccount] = useState<AccountState>({ status: "loading" });
  const [groq, setGroq] = useState<GroqState>("checking");
  const [search, setSearch] = useState<"tavily" | "keyless">("keyless");
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [checkKey, setCheckKey] = useState(0);
  const [revealKey, setRevealKey] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setConfirmClear(false);
    setAccount({ status: "loading" });
    setGroq("checking");

    loadPuter()
      .then(async (puter) => {
        if (cancelled) return;
        if (!puter.auth.isSignedIn()) {
          setAccount({ status: "signed-out" });
          return;
        }
        const user = await puter.auth.getUser().catch(() => null);
        if (!cancelled) setAccount({ status: "signed-in", user });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setAccount({
          status: "unavailable",
          reason: error instanceof Error ? error.message : "Puter didn’t load.",
        });
      });

    fetch("/api/health")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("bad status"))))
      .then((data: { groq?: boolean; search?: string }) => {
        if (cancelled) return;
        setGroq(data.groq ? "configured" : "missing");
        setSearch(data.search === "tavily" ? "tavily" : "keyless");
      })
      .catch(() => {
        if (!cancelled) setGroq("unreachable");
      });

    return () => {
      cancelled = true;
    };
  }, [open, checkKey]);

  async function signIn() {
    setBusy(true);
    try {
      const puter = await loadPuter();
      await puter.auth.signIn();
      const user = await puter.auth.getUser().catch(() => null);
      setAccount({ status: "signed-in", user });
      onNotify("Signed in to Puter.");
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "Puter sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      const puter = await loadPuter();
      puter.auth.signOut();
      setAccount({ status: "signed-out" });
      onNotify("Signed out of Puter.");
    } catch {
      onNotify("Puter isn’t available right now.");
    }
  }

  async function toggleNotifications(next: boolean) {
    if (!next) {
      onSettingsChange({ notifyReplies: false });
      return;
    }
    if (typeof Notification === "undefined") {
      onNotify("This browser doesn’t support notifications.");
      return;
    }
    if (Notification.permission === "granted") {
      onSettingsChange({ notifyReplies: true });
      return;
    }
    if (Notification.permission === "denied") {
      onNotify("Notifications are blocked in this browser.");
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === "granted") onSettingsChange({ notifyReplies: true });
    else onNotify("Notification permission wasn’t granted.");
  }

  const accountName =
    account.status === "signed-in" ? account.user?.username || account.user?.email || "Puter account" : "";

  return (
    <dialog
      ref={dialogRef}
      className="settings settings--wide"
      aria-labelledby="settings-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="settings-sheet">
        <header className="settings-head">
          <h2 id="settings-title">
            <GearIcon />
            Settings
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings">
            <CloseIcon />
          </button>
        </header>

        <div className="settings-layout">
          <nav className="settings-nav" aria-label="Settings sections">
            {SECTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`settings-nav-btn${section === item.id ? " is-active" : ""}`}
                aria-current={section === item.id ? "page" : undefined}
                onClick={() => setSection(item.id)}
              >
                <span className="settings-nav-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="settings-panel">
            {section === "you" ? (
              <section className="settings-section" aria-label="You">
                <p className="settings-label">Your name</p>
                <p className="settings-note">
                  Aurora uses it in the welcome heading. It is saved in this browser and never sent to a provider.
                </p>
                <label className="sr-only" htmlFor="user-name">
                  Your name
                </label>
                <input
                  id="user-name"
                  className="pref-input"
                  value={settings.userName}
                  maxLength={40}
                  placeholder="Your name"
                  autoComplete="given-name"
                  onChange={(event) => onSettingsChange({ userName: event.target.value })}
                />
                <p className="pref-hint">
                  {settings.userName.trim()
                    ? `The welcome screen will say “${welcomeLines(settings.userName, 0).title}” and address you by name as it rotates.`
                    : "Leave it empty for plain greetings like “Good evening” and “How can I help?”."}
                </p>
              </section>
            ) : null}

            {section === "ai" ? (
              <section className="settings-section" aria-label="AI provider">
                <p className="settings-label">Model</p>
                <p className="settings-note">
                  Pick the model here or from the message bar. Puter needs no key; Groq and Gemini are optional.
                </p>
                {MODELS.map((option) => (
                  <label
                    key={option.id}
                    className={`setting-option${modelId === option.id ? " is-active" : ""}`}
                  >
                    <input
                      type="radio"
                      name="model"
                      value={option.id}
                      checked={modelId === option.id}
                      onChange={() => onModelChange(option.id)}
                    />
                    <span className="setting-copy">
                      <span className="setting-name">
                        {option.name}
                        {option.badge ? <span className="badge">{option.badge}</span> : null}
                        {option.provider === "gemini" && settings.geminiKey ? (
                          <span className="badge">Key saved</span>
                        ) : null}
                      </span>
                      <span className="setting-desc">{option.detail}</span>
                    </span>
                  </label>
                ))}

                <div className="pref-sub">
                  <p className="settings-label">Puter account</p>
                  {account.status === "loading" ? <p className="settings-note">Checking your Puter session…</p> : null}

                  {account.status === "signed-out" ? (
                    <div className="account-row">
                      <p className="settings-note">Not signed in. Puter will ask on your first message.</p>
                      <button type="button" className="btn btn--primary" onClick={signIn} disabled={busy}>
                        {busy ? "Opening…" : "Sign in to Puter"}
                      </button>
                    </div>
                  ) : null}

                  {account.status === "signed-in" ? (
                    <div className="account-row">
                      <p className="account-name">
                        <span className="dot" aria-hidden="true" />
                        Signed in as {accountName}
                      </p>
                      <button type="button" className="btn" onClick={signOut} disabled={busy}>
                        Sign out
                      </button>
                    </div>
                  ) : null}

                  {account.status === "unavailable" ? (
                    <div className="account-row">
                      <p className="settings-note">{account.reason}</p>
                      <button type="button" className="btn" onClick={() => setCheckKey((value) => value + 1)}>
                        Try again
                      </button>
                    </div>
                  ) : null}
                </div>

                <div className="pref-sub">
                  <p className="settings-label">Groq</p>
                  <p className="settings-note">
                    {groq === "checking" ? "Checking this deployment…" : null}
                    {groq === "configured"
                      ? "GROQ_API_KEY is set. Requests go through the Cloudflare Worker, so the key never reaches the browser."
                      : null}
                    {groq === "missing" ? "No GROQ_API_KEY secret yet. Add it to the Worker in Cloudflare, then redeploy." : null}
                    {groq === "unreachable"
                      ? "The API route isn’t available here. Groq needs the Cloudflare Worker: deploy it, or run npm run dev:worker locally."
                      : null}
                  </p>
                </div>

                <div className="pref-sub">
                  <p className="settings-label">Web search</p>
                  <p className="settings-note">
                    {search === "tavily"
                      ? "Tavily is connected on this deployment. Searches run server-side and replies cite their sources."
                      : "No TAVILY_API_KEY set, so the keyless lookup (DuckDuckGo answers + Wikipedia) is used. Add a Tavily key to the Worker for full web results."}
                  </p>
                </div>

                <div className="pref-sub">
                  <Row
                    title="Computer access"
                    description={`Runs short JavaScript in a sandboxed worker thread on this device. ${COMPUTER_STEPS_PER_REPLY} runs per reply, ${COMPUTER_RUNS_PER_HOUR} an hour, 3s each, no network. ${computerBudget().used} used this hour.`}
                  >
                    <Switch
                      checked={settings.computerAccess}
                      onChange={(next) => onSettingsChange({ computerAccess: next })}
                      label="Computer access"
                    />
                  </Row>
                </div>
              </section>
            ) : null}

            {section === "keys" ? (
              <section className="settings-section" aria-label="API keys">
                <p className="settings-label">Your own keys</p>
                <p className="settings-note">
                  Keys stay in this browser and are sent straight to the provider — never to a server of ours.
                </p>

                <div className="key-card">
                  <div className="key-card-head">
                    <span className="key-card-name">Google Gemini</span>
                    <span className={`key-status${settings.geminiKey ? " is-set" : ""}`}>
                      <span className="dot" aria-hidden="true" />
                      {settings.geminiKey ? "Key saved" : "No key"}
                    </span>
                  </div>

                  <div className="key-input">
                    <input
                      type={revealKey ? "text" : "password"}
                      value={settings.geminiKey}
                      placeholder="AIza…"
                      aria-label="Gemini API key"
                      autoComplete="off"
                      spellCheck={false}
                      onChange={(event) => onSettingsChange({ geminiKey: event.target.value })}
                    />
                    <button
                      type="button"
                      className="icon-btn tiny"
                      onClick={() => setRevealKey((value) => !value)}
                      aria-label={revealKey ? "Hide key" : "Show key"}
                    >
                      {revealKey ? <EyeOffIcon /> : <EyeIcon />}
                    </button>
                  </div>

                  <p className="key-note">
                    Select Gemini as the provider to use it. Requests go from this browser to
                    generativelanguage.googleapis.com and cost your own quota.
                  </p>

                  <div className="key-card-foot">
                    <a
                      className="pref-link"
                      href="https://aistudio.google.com/app/apikey"
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      Get a Gemini key
                    </a>
                    <button
                      type="button"
                      className="pref-link danger"
                      onClick={() => onSettingsChange({ geminiKey: "" })}
                      disabled={!settings.geminiKey}
                    >
                      Remove key
                    </button>
                  </div>
                </div>
              </section>
            ) : null}

            {section === "appearance" ? (
              <section className="settings-section" aria-label="Appearance">
                <p className="settings-label">Appearance</p>
                <p className="settings-note">Pick a theme, an accent and how wide the conversation sits.</p>

                <div className="theme-grid">
                  {(["dark", "light"] as Theme[]).map((theme) => (
                    <button
                      key={theme}
                      type="button"
                      className={`theme-option${settings.theme === theme ? " is-active" : ""}`}
                      aria-pressed={settings.theme === theme}
                      onClick={() => onSettingsChange({ theme })}
                    >
                      <span className={`theme-preview theme-preview--${theme}`} aria-hidden="true">
                        <span className="tp-side" />
                        <span className="tp-main">
                          <span className="tp-bubble" />
                          <span className="tp-line" />
                          <span className="tp-line is-short" />
                        </span>
                      </span>
                      <span className="theme-option-label">
                        {theme === "dark" ? "Dark" : "Light"}
                        {settings.theme === theme ? <CheckIcon /> : null}
                      </span>
                    </button>
                  ))}
                </div>

                <Row title="Accent" description="Used for the send button, the active mode and highlights.">
                  <div className="swatches" role="group" aria-label="Accent color">
                    {ACCENTS.map((accent) => (
                      <button
                        key={accent.id}
                        type="button"
                        className={`swatch${settings.accent === accent.id ? " is-active" : ""}`}
                        style={{ background: SWATCH[accent.id] }}
                        aria-label={accent.name}
                        aria-pressed={settings.accent === accent.id}
                        title={accent.name}
                        onClick={() => onSettingsChange({ accent: accent.id })}
                      >
                        {settings.accent === accent.id ? <CheckIcon /> : null}
                      </button>
                    ))}
                  </div>
                </Row>

                <Row title="Message width" description="How wide the conversation sits on a large screen.">
                  <div className="segmented" role="group" aria-label="Message width">
                    {WIDTHS.map((width) => (
                      <button
                        key={width.id}
                        type="button"
                        className={`segment${settings.width === width.id ? " is-active" : ""}`}
                        aria-pressed={settings.width === width.id}
                        onClick={() => onSettingsChange({ width: width.id })}
                      >
                        {width.name}
                      </button>
                    ))}
                  </div>
                </Row>

                <Row title="Reduce motion" description="Turn off the entrance and typing animations.">
                  <Switch
                    checked={settings.reduceMotion}
                    onChange={(next) => onSettingsChange({ reduceMotion: next })}
                    label="Reduce motion"
                  />
                </Row>
              </section>
            ) : null}

            {section === "prompt" ? (
              <section className="settings-section" aria-label="System prompt">
                <p className="settings-label">System prompt</p>
                <p className="settings-note">
                  Added to Aurora’s instructions on every message. Leave it empty for the default assistant.
                </p>
                <label className="sr-only" htmlFor="system-prompt">
                  System prompt
                </label>
                <textarea
                  id="system-prompt"
                  className="pref-textarea"
                  rows={7}
                  maxLength={4000}
                  placeholder="Be concise. Prefer short paragraphs and concrete examples."
                  value={settings.systemPrompt}
                  onChange={(event) => onSettingsChange({ systemPrompt: event.target.value })}
                />
                <div className="pref-textarea-foot">
                  <span>{settings.systemPrompt.length} / 4000</span>
                  <button
                    type="button"
                    className="pref-link"
                    onClick={() => onSettingsChange({ systemPrompt: "" })}
                    disabled={!settings.systemPrompt}
                  >
                    Reset
                  </button>
                </div>
              </section>
            ) : null}

            {section === "notifications" ? (
              <section className="settings-section" aria-label="Notifications">
                <p className="settings-label">Notifications</p>
                <p className="settings-note">
                  Get a desktop notification when a reply lands while you’re in another tab.
                </p>
                <Row title="Reply notifications" description={permissionLabel()}>
                  <Switch
                    checked={settings.notifyReplies}
                    onChange={(next) => void toggleNotifications(next)}
                    label="Reply notifications"
                  />
                </Row>
              </section>
            ) : null}

            {section === "data" ? (
              <section className="settings-section" aria-label="Data">
                <p className="settings-label">Data</p>
                <p className="settings-note">
                  {storageOk
                    ? `${chatCount} ${chatCount === 1 ? "chat" : "chats"} saved in this browser. Nothing leaves the device.`
                    : "Local storage is blocked, so chats can’t be saved."}
                </p>

                <div className="pref-actions">
                  <button type="button" className="btn" onClick={onExportData}>
                    <DownloadIcon />
                    Download backup
                  </button>
                  <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
                    Import backup
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/json,.json"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) onImportData(file);
                      event.target.value = "";
                    }}
                  />
                </div>

                <p className="pref-hint">
                  Backups are JSON and hold your chats, preferences and settings. API keys are never exported.
                </p>

                <div className="pref-danger">
                  <p className="pref-danger-title">Clear everything</p>
                  <button
                    type="button"
                    className={`btn${confirmClear ? " btn--danger" : ""}`}
                    disabled={chatCount === 0}
                    onClick={() => {
                      if (!confirmClear) {
                        setConfirmClear(true);
                        return;
                      }
                      onClearChats();
                      setConfirmClear(false);
                    }}
                  >
                    <TrashIcon />
                    {confirmClear ? "Click again to delete everything" : "Delete all chats"}
                  </button>
                </div>
              </section>
            ) : null}
          </div>
        </div>

        <p className="settings-foot">Your chats and settings stay on this device.</p>
      </div>
    </dialog>
  );
}
