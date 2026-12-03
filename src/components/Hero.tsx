import { useEffect, useState } from "react";
import { modelById, SUGGESTIONS } from "../types";
import { WELCOME_ROTATION_MS, welcomeLines } from "../lib/welcome";
import { ChevronIcon, iconFor, Mascot, SparkIcon } from "./icons";

interface HeroProps {
  modelId: string;
  userName: string;
  onOpenSettings: () => void;
  onSuggestion: (prompt: string) => void;
}

const PROVIDER_NOTE: Record<string, string> = {
  puter: "Sign in with Puter",
  gemini: "Your own key",
  groq: "Server key · rate limited",
};

export function Hero({ modelId, userName, onOpenSettings, onSuggestion }: HeroProps) {
  const model = modelById(modelId);
  const [tick, setTick] = useState(() => Math.floor(Math.random() * 5));

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), WELCOME_ROTATION_MS);
    return () => window.clearInterval(timer);
  }, []);

  const { title, sub } = welcomeLines(userName, tick);

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-head">
        <div className="hero-copy" key={tick}>
          <h1 id="hero-title">{title}</h1>
          <p className="hero-sub">{sub}</p>
        </div>
      </div>

      <div className="context">
        <div className="mascot" aria-hidden="true">
          <Mascot />
        </div>
        <button
          type="button"
          className="chip"
          onClick={onOpenSettings}
          aria-label={`Model: ${model.name}. Open settings`}
        >
          <SparkIcon className="chip-icon" />
          <span>{model.name}</span>
          <ChevronIcon className="chev" />
        </button>
        <span className="context-note">
          <span className="dot" aria-hidden="true" />
          {PROVIDER_NOTE[model.provider] ?? "Ready"}
        </span>
      </div>

      <div className="suggestions">
        {SUGGESTIONS.map((suggestion, index) => (
          <button
            key={suggestion.title}
            type="button"
            className="suggestion-card"
            onClick={() => onSuggestion(suggestion.prompt)}
          >
            <span className="suggestion-icon" aria-hidden="true">
              {iconFor(suggestion.icon)}
            </span>
            <span className="suggestion-body">
              <span className="suggestion-title">
                {suggestion.title}
                {index === 0 ? <span className="tag">New</span> : null}
              </span>
              <span className="suggestion-description">{suggestion.description}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
