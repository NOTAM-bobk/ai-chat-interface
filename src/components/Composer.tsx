import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from "react";
import type { Mode, Provider } from "../types";
import { MODES, MODE_PLACEHOLDERS, providerName } from "../types";
import { ArrowUpIcon, ChevronIcon, MicIcon, SparkIcon, StopIcon } from "./icons";

interface SpeechAlternative {
  transcript: string;
}

interface SpeechResult {
  isFinal: boolean;
  0: SpeechAlternative;
}

interface SpeechResultList {
  length: number;
  [index: number]: SpeechResult;
}

interface SpeechResultEvent {
  resultIndex: number;
  results: SpeechResultList;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  onNotify: (message: string) => void;
  streaming: boolean;
  mode: Mode;
  onModeChange: (mode: Mode) => void;
  provider: Provider;
  onOpenSettings: () => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}

export function Composer({
  value,
  onChange,
  onSend,
  onStop,
  onNotify,
  streaming,
  mode,
  onModeChange,
  provider,
  onOpenSettings,
  textareaRef,
}: ComposerProps) {
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptBaseRef = useRef("");
  const stopPressedRef = useRef(false);
  const previousStreamingRef = useRef(streaming);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 200)}px`;
  }, [value, textareaRef]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (previousStreamingRef.current && !streaming && stopPressedRef.current) {
      stopPressedRef.current = false;
      textareaRef.current?.focus();
    }
    previousStreamingRef.current = streaming;
  }, [streaming, textareaRef]);

  function submit() {
    if (streaming || !value.trim()) return;
    onSend();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit();
  }

  function handleStop() {
    stopPressedRef.current = true;
    onStop();
  }

  function toggleVoice() {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }

    const SpeechCtor =
      (window as SpeechWindow).SpeechRecognition ?? (window as SpeechWindow).webkitSpeechRecognition;
    if (!SpeechCtor) {
      onNotify("Voice input isn’t available in this browser.");
      return;
    }

    const recognition = new SpeechCtor();
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;
    transcriptBaseRef.current = value.trim() ? `${value.trim()} ` : "";

    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) transcript += result[0].transcript;
      }
      if (transcript.trim()) onChange(`${transcriptBaseRef.current}${transcript.trim()}`);
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };
    recognition.onerror = () => {
      setListening(false);
      recognitionRef.current = null;
      onNotify("Voice input stopped. Check the microphone permission.");
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      onNotify("Voice input couldn’t start.");
    }
  }

  return (
    <form className="composer" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor="prompt">
        Message Aurora
      </label>

      <textarea
        id="prompt"
        ref={textareaRef}
        rows={1}
        value={value}
        placeholder={MODE_PLACEHOLDERS[mode]}
        autoComplete="off"
        spellCheck
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
      />

      <div className="composer-bar">
        <div className="bar-left">
          <button
            type="button"
            className="provider-btn"
            onClick={onOpenSettings}
            aria-label={`Provider: ${providerName(provider)}. Open settings`}
            title="Change provider"
          >
            <SparkIcon />
            <span>{providerName(provider)}</span>
            <ChevronIcon className="chev" />
          </button>

          <div className="modes" role="group" aria-label="Mode">
            {MODES.map((option) => (
              <button
                key={option}
                type="button"
                className={`mode${option === mode ? " is-active" : ""}`}
                aria-pressed={option === mode}
                onClick={() => onModeChange(option)}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="bar-right">
          <span className="sr-only" aria-live="polite">
            {listening ? "Listening for your voice…" : ""}
          </span>
          <button
            type="button"
            className={`icon-btn mic${listening ? " is-listening" : ""}`}
            aria-label={listening ? "Stop voice input" : "Use voice input"}
            aria-pressed={listening}
            onClick={toggleVoice}
          >
            <MicIcon />
          </button>

          {streaming ? (
            <button type="button" className="send send--stop" aria-label="Stop generating" onClick={handleStop}>
              <StopIcon />
            </button>
          ) : (
            <button type="submit" className="send" aria-label="Send message" disabled={!value.trim()}>
              <ArrowUpIcon />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
