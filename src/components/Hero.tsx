import { modelById } from "../types";
import { ChevronIcon, GlobeIcon, PencilIcon, PromptIcon } from "./icons";

const PROVIDER_NOTE: Record<string, string> = {
  puter: "Sign in with Puter",
  gemini: "Your own key",
  groq: "Server key · rate limited",
};

const SUGGESTIONS = [
  { icon: PencilIcon, label: "Draft or rewrite something", prompt: "Write ", webSearch: false },
  { icon: GlobeIcon, label: "Look up something recent", prompt: "Search the web for ", webSearch: true },
  { icon: PromptIcon, label: "Explain a piece of code", prompt: "Explain this code:\n\n", webSearch: false },
];

/** Drops a starter into the composer and focuses it. */
function prefill(text: string) {
  const field = document.getElementById("prompt");
  if (!(field instanceof HTMLTextAreaElement)) return;
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  setter?.call(field, text);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.focus();
  field.setSelectionRange(text.length, text.length);
}

interface HeroProps {
  modelId: string;
  webSearch: boolean;
  onOpenSettings: () => void;
  onWebSearchChange: (enabled: boolean) => void;
}

export function Hero({ modelId, webSearch, onOpenSettings, onWebSearchChange }: HeroProps) {
  const model = modelById(modelId);

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-head">
        <div className="hero-copy">
          <h1 id="hero-title">Three models, one window.</h1>
          <p className="hero-sub">
            Puter answers without a key, Groq runs on the server, and Gemini reads images with
            your own. Chats stay in this browser.
          </p>
        </div>
      </div>

      <div className="hero-rule" aria-hidden="true" />

      <ul className="suggestions">
        {SUGGESTIONS.map(({ icon: Icon, label, prompt, webSearch: needsSearch }) => (
          <li key={label}>
            <button
              type="button"
              className="suggestion"
              onClick={() => {
                if (needsSearch && !webSearch) onWebSearchChange(true);
                prefill(prompt);
              }}
            >
              <Icon />
              <span>{label}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="context">
        <button
          type="button"
          className="chip"
          onClick={onOpenSettings}
          aria-label={`Model: ${model.name}. Open settings`}
        >
          <span className={`model-dot model-dot--${model.provider}`} aria-hidden="true" />
          <span>{model.name}</span>
          <ChevronIcon className="chev" />
        </button>
        <span className="context-note">{PROVIDER_NOTE[model.provider] ?? "Ready"}</span>
      </div>
    </section>
  );
}
