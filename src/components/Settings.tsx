import { useEffect, useRef, useState } from "react";
import type { Provider } from "../types";
import { PROVIDERS } from "../types";
import { loadPuter, type PuterUser } from "../lib/puter";
import { CloseIcon, GearIcon } from "./icons";

type AccountState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; user: PuterUser | null }
  | { status: "unavailable"; reason: string };

type GroqState = "checking" | "configured" | "missing" | "unreachable";

interface SettingsProps {
  open: boolean;
  onClose: () => void;
  provider: Provider;
  onProviderChange: (provider: Provider) => void;
  chatCount: number;
  onClearChats: () => void;
  storageOk: boolean;
  onNotify: (message: string) => void;
}

export function Settings({
  open,
  onClose,
  provider,
  onProviderChange,
  chatCount,
  onClearChats,
  storageOk,
  onNotify,
}: SettingsProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [account, setAccount] = useState<AccountState>({ status: "loading" });
  const [groq, setGroq] = useState<GroqState>("checking");
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [checkKey, setCheckKey] = useState(0);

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
      .then((data: { groq?: boolean }) => {
        if (!cancelled) setGroq(data.groq ? "configured" : "missing");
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

  const accountName = account.status === "signed-in" ? account.user?.username || account.user?.email || "Puter account" : "";

  return (
    <dialog
      ref={dialogRef}
      className="settings"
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

        <div className="settings-body">
          <section className="settings-section">
            <p className="settings-label">AI provider</p>
            <p className="settings-note">Puter is the default and needs no key. Groq is optional and rate limited.</p>
            {PROVIDERS.map((option) => (
              <label
                key={option.id}
                className={`setting-option${provider === option.id ? " is-active" : ""}`}
              >
                <input
                  type="radio"
                  name="provider"
                  value={option.id}
                  checked={provider === option.id}
                  onChange={() => onProviderChange(option.id)}
                />
                <span className="setting-copy">
                  <span className="setting-name">
                    {option.name}
                    {option.id === "puter" ? <span className="badge">Default</span> : null}
                  </span>
                  <span className="setting-desc">{option.summary}</span>
                </span>
              </label>
            ))}
          </section>

          <section className="settings-section">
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
          </section>

          <section className="settings-section">
            <p className="settings-label">Groq</p>
            <p className="settings-note">
              {groq === "checking" ? "Checking this deployment…" : null}
              {groq === "configured"
                ? "GROQ_API_KEY is set. Requests go through the Cloudflare Worker, so the key never reaches the browser."
                : null}
              {groq === "missing"
                ? "No GROQ_API_KEY secret yet. Add it to the Worker in Cloudflare, then redeploy."
                : null}
              {groq === "unreachable"
                ? "The API route isn’t available here. Groq needs the Cloudflare Worker: deploy it, or run npm run dev:worker locally."
                : null}
            </p>
            <p className="settings-note">
              Groq rate-limits requests. When the limit is hit, Aurora says so and you can switch back to Puter.
            </p>
          </section>

          <section className="settings-section">
            <p className="settings-label">This device</p>
            <p className="settings-note">
              {storageOk
                ? `${chatCount} ${chatCount === 1 ? "chat" : "chats"} saved in this browser.`
                : "Local storage is blocked, so chats can’t be saved."}
            </p>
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
              {confirmClear ? "Click again to delete everything" : "Delete all chats"}
            </button>
          </section>
        </div>

        <p className="settings-foot">More settings are coming. Provider and chats stay on this device.</p>
      </div>
    </dialog>
  );
}
