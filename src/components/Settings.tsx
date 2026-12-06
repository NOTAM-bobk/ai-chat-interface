import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AccentId, ModelOption, Settings, Theme } from "../types";
import { ACCENTS, MODELS, WIDTHS } from "../types";
import { COMPUTER_RUNS_PER_HOUR, COMPUTER_STEPS_PER_REPLY, computerBudget } from "../lib/computer";
import { loadPuter, type PuterUser } from "../lib/puter";
import { backendHost, refreshBackend } from "../lib/backend";
import { recentDays, streakDays } from "../lib/activity";
import { isRovingKey, nextIndex } from "../lib/tabs";
import {
  CheckIcon,
  CloseIcon,
  DatabaseIcon,
  DownloadIcon,
  EyeIcon,
  EyeOffIcon,
  GearIcon,
  PaletteIcon,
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

export type SettingsTab = "general" | "appearance" | "models" | "data";

const TABS: { id: SettingsTab; label: string; icon: ReactNode }[] = [
  { id: "general", label: "General", icon: <PromptIcon /> },
  { id: "appearance", label: "Appearance", icon: <PaletteIcon /> },
  { id: "models", label: "Models", icon: <SparkIcon /> },
  { id: "data", label: "Data", icon: <DatabaseIcon /> },
];

const SWATCH: Record<AccentId, string> = {
  ink: "#7fa6f2",
  moss: "#93c4a8",
  clay: "#dda489",
  plum: "#bda4e9",
};

interface SettingsProps {
  open: boolean;
  onClose: () => void;
  tab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
  modelId: string;
  onModelChange: (modelId: string) => void;
  chatCount: number;
  activity: string[];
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
  tab,
  onTabChange,
  modelId,
  onModelChange,
  chatCount,
  activity,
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
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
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

    // Re-probe on every open so a newly added secret or host shows up immediately.
    refreshBackend().then((backend) => {
      if (cancelled) return;
      setGroq(backend.available ? (backend.groq ? "configured" : "missing") : "unreachable");
      setSearch(backend.search);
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

  function onTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!isRovingKey(event.key, "horizontal")) return;
    event.preventDefault();
    const next = nextIndex(index, event.key, TABS.length, "horizontal");
    const target = TABS[next];
    if (!target) return;
    onTabChange(target.id);
    tabRefs.current[next]?.focus();
  }

  const accountName =
    account.status === "signed-in" ? account.user?.username || account.user?.email || "Puter account" : "";

  function modelReadiness(option: ModelOption): { label: string; tone: "ready" | "needs" | "off" } {
    if (option.provider === "puter") {
      if (account.status === "signed-in") return { label: "Ready now", tone: "ready" };
      if (account.status === "loading") return { label: "Checking sign-in", tone: "off" };
      return { label: "Sign in on first send", tone: "needs" };
    }
    if (option.provider === "groq") {
      if (groq === "configured") return { label: "Ready now", tone: "ready" };
      if (groq === "checking") return { label: "Checking server", tone: "off" };
      if (groq === "missing") return { label: "Needs GROQ_API_KEY", tone: "needs" };
      return { label: "Needs the /api backend", tone: "needs" };
    }
    return settings.geminiKey ? { label: "Key saved", tone: "ready" } : { label: "Add your key", tone: "needs" };
  }

  const host = backendHost();
  const streak = streakDays(activity);
  const days = recentDays(activity, 14);
  const activeDays = days.filter((day) => day.active).length;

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
          <div className="settings-nav" role="tablist" aria-label="Settings" aria-orientation="horizontal">
            {TABS.map((item, index) => (
              <button
                key={item.id}
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                type="button"
                role="tab"
                id={`settings-tab-${item.id}`}
                aria-selected={tab === item.id}
                aria-controls={`settings-panel-${item.id}`}
                aria-label={item.label}
                tabIndex={tab === item.id ? 0 : -1}
                className={`settings-nav-btn${tab === item.id ? " is-active" : ""}`}
                onClick={() => onTabChange(item.id)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
              >
                <span className="settings-nav-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div
            className="settings-panel"
            role="tabpanel"
            id={`settings-panel-${tab}`}
            aria-labelledby={`settings-tab-${tab}`}
            tabIndex={0}
          >
            {tab === "general" ? (
              <section className="settings-section" aria-label="General">
                <p className="settings-label">General</p>
                <p className="settings-note">
                  Who answers, what they may use, and how you’re told when a reply lands.
                </p>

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
                  <p className="settings-label">Server checks</p>
                  <p className="settings-note">
                    {groq === "checking" ? `Checking the backend on ${host}…` : null}
                    {groq === "configured"
                      ? `Groq key is set on the backend at ${host}. Requests never carry it through the browser.`
                      : null}
                    {groq === "missing"
                      ? `No GROQ_API_KEY on the backend at ${host}. Groq models stay disabled until you add it.`
                      : null}
                    {groq === "unreachable"
                      ? `No /api backend on ${host}. Groq and web search need the Worker; Puter and Gemini work without one.`
                      : null}
                  </p>
                  <p className="settings-note">
                    {search === "tavily"
                      ? "Web search: Tavily, server-side, with cited sources."
                      : "Web search: keyless lookup (DuckDuckGo answers + Wikipedia). Add TAVILY_API_KEY for full results."}
                  </p>
                </div>

                <div className="pref-sub">
                  <Row
                    title="Computer access"
                    description={`Runs short JavaScript in a sandbox on this device: ${COMPUTER_STEPS_PER_REPLY} runs per reply, ${COMPUTER_RUNS_PER_HOUR} an hour, 3s each, no network. ${computerBudget().used} used this hour.`}
                  >
                    <Switch
                      checked={settings.computerAccess}
                      onChange={(next) => onSettingsChange({ computerAccess: next })}
                      label="Computer access"
                    />
                  </Row>
                  <Row title="Reply notifications" description={permissionLabel()}>
                    <Switch
                      checked={settings.notifyReplies}
                      onChange={(next) => void toggleNotifications(next)}
                      label="Reply notifications"
                    />
                  </Row>
                </div>

                <div className="pref-sub">
                  <p className="settings-label">System prompt</p>
                  <p className="settings-note">
                    Added to the assistant’s instructions on every message. Empty means the default assistant.
                  </p>
                  <label className="sr-only" htmlFor="system-prompt">
                    System prompt
                  </label>
                  <textarea
                    id="system-prompt"
                    className="pref-textarea"
                    rows={5}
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
                </div>

                <div className="activity-card">
                  <div className="activity-head">
                    <p className="settings-label">Days you wrote</p>
                    <span className="activity-streak">
                      {streak === 0 ? "No streak yet" : `${streak} day${streak === 1 ? "" : "s"} in a row`}
                    </span>
                  </div>
                  <div
                    className="activity-strip"
                    role="img"
                    aria-label={`${activeDays} of the last 14 days had a message. Current streak: ${streak}.`}
                  >
                    {days.map((day) => (
                      <span
                        key={day.key}
                        className={`activity-day${day.active ? " is-on" : ""}`}
                        title={`${day.label}${day.active ? " — wrote" : ""}`}
                      />
                    ))}
                  </div>
                  <p className="settings-note">Last 14 days, counted when you send a message. Stored only here.</p>
                </div>
              </section>
            ) : null}

            {tab === "appearance" ? (
              <section className="settings-section" aria-label="Appearance">
                <p className="settings-label">Appearance</p>
                <p className="settings-note">Changes apply live. The palette is the app’s existing one.</p>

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

                <Row title="Accent" description="Used for the send button and highlights.">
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

            {tab === "models" ? (
              <section className="settings-section" aria-label="Models">
                <p className="settings-label">Models</p>
                <p className="settings-note">
                  What each model can read, and whether this host can actually run it right now.
                </p>

                {MODELS.map((option) => {
                  const readiness = modelReadiness(option);
                  return (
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
                          {option.vision ? <span className="badge">Images</span> : null}
                          <span className={`model-ready model-ready--${readiness.tone}`}>{readiness.label}</span>
                        </span>
                        <span className="setting-desc">{option.detail}</span>
                      </span>
                    </label>
                  );
                })}

                <div className="key-card">
                  <div className="key-card-head">
                    <span className="key-card-name">Google Gemini key</span>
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
                    Keys stay in this browser and go straight to generativelanguage.googleapis.com. They cost your
                    own quota.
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

            {tab === "data" ? (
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
                  <p className="pref-hint">This removes every chat from this browser. It cannot be undone.</p>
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
                  {confirmClear ? (
                    <button type="button" className="pref-link" onClick={() => setConfirmClear(false)}>
                      Keep my chats
                    </button>
                  ) : null}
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
