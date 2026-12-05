import { modelById } from "../types";
import { ChevronIcon, GlobeIcon, PencilIcon, PromptIcon } from "./icons";

const PROVIDER_NOTE: Record<string, string> = {
  puter: "Sign in with Puter",
  gemini: "Your own key",
  groq: "Server key · rate limited",
};

const SUGGESTIONS = [
  { icon: PencilIcon, label: "Write or edit", prompt: "Write " },
  { icon: GlobeIcon, label: "Search the web", prompt: "Search the web for " },
  { icon: PromptIcon, label: "Work through code", prompt: "Explain this code:\n\n" },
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
  onOpenSettings: () => void;
}

export function Hero({ modelId, onOpenSettings }: HeroProps) {
  const model = modelById(modelId);

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-head">
        <div className="hero-copy">
          <h1 id="hero-title">What’s on the agenda today?</h1>
          <p className="hero-sub">
            Ask a question, attach a page of notes, or turn on web search. Nothing leaves this
            browser unless you ask for the web.
          </p>
        </div>
      </div>

      <ul className="suggestions">
        {SUGGESTIONS.map(({ icon: Icon, label, prompt }) => (
          <li key={label}>
            <button type="button" className="suggestion" onClick={() => prefill(prompt)}>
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
