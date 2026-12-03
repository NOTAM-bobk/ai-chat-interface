import type { Provider } from "../types";
import { providerName, SUGGESTIONS } from "../types";
import { ChevronIcon, iconFor, Mascot, SparkIcon } from "./icons";

interface HeroProps {
  provider: Provider;
  onOpenSettings: () => void;
  onSuggestion: (prompt: string) => void;
}

export function Hero({ provider, onOpenSettings, onSuggestion }: HeroProps) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-head">
        <h1 id="hero-title">How can I help?</h1>
        <p className="hero-sub">Ask anything, or start from an idea. Your chats stay in this browser.</p>
      </div>

      <div className="context">
        <div className="mascot" aria-hidden="true">
          <Mascot />
        </div>
        <button
          type="button"
          className="chip"
          onClick={onOpenSettings}
          aria-label={`Provider: ${providerName(provider)}. Open settings`}
        >
          <SparkIcon className="chip-icon" />
          <span>{providerName(provider)}</span>
          <ChevronIcon className="chev" />
        </button>
        <span className="context-note">
          <span className="dot" aria-hidden="true" />
          {provider === "puter"
            ? "Sign in with Puter"
            : provider === "gemini"
              ? "Your own key"
              : "Server key · rate limited"}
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
