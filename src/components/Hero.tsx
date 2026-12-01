import { SUGGESTIONS } from "../types";
import { iconFor, Mascot } from "./icons";
import { ModelMenu } from "./ModelMenu";

interface HeroProps {
  modelId: string;
  onModelChange: (id: string) => void;
  onSuggestion: (prompt: string) => void;
}

export function Hero({ modelId, onModelChange, onSuggestion }: HeroProps) {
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
        <ModelMenu value={modelId} onChange={onModelChange} variant="chip" />
        <span className="context-note">
          <span className="dot" aria-hidden="true" />
          Demo mode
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
