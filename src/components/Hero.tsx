import { modelById } from "../types";
import { ChevronIcon } from "./icons";

const PROVIDER_NOTE: Record<string, string> = {
  puter: "Sign in with Puter",
  gemini: "Your own key",
  groq: "Server key · rate limited",
};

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
          <h1 id="hero-title">Work it through.</h1>
          <p className="hero-sub">
            Ask a question, attach a page of notes, or turn on web search. Nothing leaves this
            browser unless you ask for the web.
          </p>
        </div>
      </div>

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
        <span className="context-note">
          {PROVIDER_NOTE[model.provider] ?? "Ready"}
        </span>
      </div>
    </section>
  );
}
