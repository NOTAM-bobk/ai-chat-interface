import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import type { Attachment, Personality } from "../types";
import { MODELS, PERSONALITIES, modelById } from "../types";
import { MAX_ATTACHMENTS, formatBytes } from "../lib/attachments";
import { shouldSendOnEnter } from "../lib/composerKeys";
import { matchCommands, slashQuery, type SlashId } from "../lib/slash";
import {
  ArrowUpIcon,
  MicIcon,
  MoreIcon,
  PlusIcon,
  StopIcon,
  XIcon,
} from "./icons";
import { MenuItem, Popover } from "./Menu";
import "../panels.css";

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

/** Roughly nine lines of the composer’s 22px rhythm, then it scrolls. */
const MAX_COMPOSER_LINES = 9;

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  onNotify: (message: string) => void;
  streaming: boolean;
  modelId: string;
  onModelChange: (modelId: string) => void;
  personality: Personality;
  onPersonalityChange: (personality: Personality) => void;
  webSearch: boolean;
  onWebSearchChange: (enabled: boolean) => void;
  computerAccess: boolean;
  onComputerAccessChange: (computerAccess: boolean) => void;
  attachments: Attachment[];
  onAddFiles: (files: File[]) => void;
  onRemoveAttachment: (id: string) => void;
  onOpenSettings: () => void;
  onSlash: (command: SlashId) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  /** Bumped by `/model` so the model menu opens from the keyboard. */
  modelMenuSignal: number;
  /** The window-level drop overlay is active. */
  dropActive: boolean;
}

export function Composer({
  value,
  onChange,
  onSend,
  onStop,
  onNotify,
  streaming,
  modelId,
  onModelChange,
  personality,
  onPersonalityChange,
  webSearch,
  onWebSearchChange,
  computerAccess,
  onComputerAccessChange,
  attachments,
  onAddFiles,
  onRemoveAttachment,
  onOpenSettings,
  onSlash,
  textareaRef,
  modelMenuSignal,
  dropActive,
}: ComposerProps) {
  const [listening, setListening] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [touch, setTouch] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptBaseRef = useRef("");
  const stopPressedRef = useRef(false);
  const previousStreamingRef = useRef(streaming);
  const imagesInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);

  const model = modelById(modelId);

  const query = slashQuery(value);
  const commands = useMemo(() => (query === null ? [] : matchCommands(query)), [query]);
  const slashOpen = query !== null && !streaming && commands.length > 0;

  useEffect(() => {
    setSlashIndex(0);
  }, [query]);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    const styles = window.getComputedStyle(element);
    const line = Number.parseFloat(styles.lineHeight) || 22;
    const padding =
      (Number.parseFloat(styles.paddingTop) || 0) + (Number.parseFloat(styles.paddingBottom) || 0);
    const max = line * MAX_COMPOSER_LINES + padding;
    const next = Math.min(element.scrollHeight, max);
    element.style.height = `${next}px`;
    element.style.overflowY = element.scrollHeight > max ? "auto" : "hidden";
  }, [value, textareaRef]);

  useEffect(() => {
    const media = window.matchMedia("(pointer: coarse)");
    const update = () => setTouch(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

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
    if (streaming || (!value.trim() && attachments.length === 0)) return;
    onSend();
  }

  function runCommand(id: SlashId) {
    onChange("");
    setSlashIndex(0);
    onSlash(id);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter confirms an IME candidate; sending here would cut the word in half.
    if (event.nativeEvent.isComposing) return;

    if (query !== null && !streaming) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (commands.length === 0) return;
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setSlashIndex((index) => (index + step + commands.length) % commands.length);
        return;
      }
      if ((event.key === "Enter" || event.key === "Tab") && commands[slashIndex]) {
        event.preventDefault();
        runCommand(commands[slashIndex].id);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onChange("");
        return;
      }
    }

    if (
      shouldSendOnEnter({
        key: event.key,
        shiftKey: event.shiftKey,
        isComposing: event.nativeEvent.isComposing,
        touch,
        slashOpen,
      })
    ) {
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

  function pasteFiles(event: React.ClipboardEvent<HTMLTextAreaElement>): boolean {
    const files = Array.from(event.clipboardData.files ?? []);
    if (files.length === 0) {
      for (const item of Array.from(event.clipboardData.items ?? [])) {
        if (item.kind !== "file") continue;
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length === 0) return false;
    event.preventDefault();
    onAddFiles(files);
    return true;
  }

  function toggleVoice() {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }

    const SpeechCtor =
      (window as SpeechWindow).SpeechRecognition ?? (window as SpeechWindow).webkitSpeechRecognition;
    if (!SpeechCtor) {
      onNotify("Voice input isn’t available in this browser. Type the message instead.");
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

  const toolsOn = webSearch || computerAccess;

  return (
    <form
      className={`composer${dropActive ? " is-dropping" : ""}`}
      onSubmit={handleSubmit}
    >
      <label className="sr-only" htmlFor="prompt">
        Message
      </label>

      {dropActive ? (
        <p className="composer-drop" role="status">
          Drop to attach — up to {MAX_ATTACHMENTS} files, images to 4 MB
        </p>
      ) : null}

      {slashOpen ? (
        <div className="slash-menu" id="slash-menu" role="listbox" aria-label="Slash commands">
          <p className="slash-head">
            Commands <span>/</span>
          </p>
          {commands.map((command, index) => (
            <button
              key={command.id}
              type="button"
              id={`slash-${command.id}`}
              role="option"
              aria-selected={index === slashIndex}
              tabIndex={-1}
              className={`slash-item${index === slashIndex ? " is-active" : ""}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runCommand(command.id)}
            >
              <span className="slash-name">/{command.id}</span>
              <span className="slash-text">
                <span className="slash-label">{command.label}</span>
                <span className="slash-hint">{command.hint}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <textarea
        id="prompt"
        ref={textareaRef}
        rows={1}
        value={value}
        placeholder={attachments.length > 0 ? "Add a note…" : "Ask anything, or type / for commands"}
        autoComplete="off"
        spellCheck
        aria-describedby="composer-hints"
        aria-expanded={slashOpen}
        aria-controls={slashOpen ? "slash-menu" : undefined}
        aria-activedescendant={slashOpen ? `slash-${commands[slashIndex]?.id ?? ""}` : undefined}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        onPaste={(event) => {
          pasteFiles(event);
        }}
      />

      {attachments.length > 0 ? (
        <ul className="attachments" aria-label="Attached files">
          {attachments.map((attachment) => (
            <li
              key={attachment.id}
              className={`attachment attachment--${attachment.kind}`}
              data-attachment-id={attachment.id}
            >
              {attachment.kind === "image" && attachment.dataUrl ? (
                <img src={attachment.dataUrl} alt="" className="attachment-thumb" />
              ) : (
                <span className="attachment-ext" aria-hidden="true">
                  {attachment.name.split(".").pop()?.slice(0, 4).toUpperCase() ?? "TXT"}
                </span>
              )}
              <span className="attachment-text">
                <span className="attachment-name" title={attachment.name}>
                  {attachment.name}
                </span>
                <span className="attachment-size">
                  {formatBytes(attachment.size)} · {attachment.kind === "image" ? "image" : "text"}
                </span>
              </span>
              <button
                type="button"
                className="attachment-remove"
                aria-label={`Remove ${attachment.name}`}
                title="Remove"
                onClick={() => onRemoveAttachment(attachment.id)}
              >
                <XIcon />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="composer-bar">
        <div className="bar-left">
          <input
            ref={imagesInputRef}
            type="file"
            multiple
            hidden
            accept="image/*"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              onAddFiles(files);
            }}
          />
          <input
            ref={filesInputRef}
            type="file"
            multiple
            hidden
            accept=".md,.markdown,.txt,.json,.csv,.tsv,.yaml,.yml,.toml,.ini,.log,.ts,.tsx,.js,.jsx,.css,.html,.py,.rb,.go,.rs,.java,.kt,.c,.h,.cpp,.cs,.php,.sh,.sql,.xml,.svg"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              onAddFiles(files);
            }}
          />

          <Popover
            label="Add"
            title="Add"
            className="picker--add"
            menuLabel="Add an attachment"
            icon={<PlusIcon />}
          >
            {(close) => (
              <div className="picker-list add-menu">
                <MenuItem
                  selected={false}
                  title="Photos"
                  description="PNG, JPEG or WebP up to 4 MB"
                  onClick={() => {
                    close();
                    imagesInputRef.current?.click();
                  }}
                />
                <MenuItem
                  selected={false}
                  title="Files"
                  description="Text, code or data up to 512 KB"
                  onClick={() => {
                    close();
                    filesInputRef.current?.click();
                  }}
                />
              </div>
            )}
          </Popover>

          <Popover
            label={model.name}
            title="Model"
            className="picker--model"
            menuLabel="Choose a model"
            openSignal={modelMenuSignal}
            icon={
              <span className={`model-dot model-dot--${model.provider}`} aria-hidden="true" />
            }
          >
            {(close) => (
              <div className="picker-list">
                {MODELS.map((option) => (
                  <MenuItem
                    key={option.id}
                    selected={option.id === modelId}
                    title={option.name}
                    description={option.detail}
                    badge={option.badge}
                    onClick={() => {
                      onModelChange(option.id);
                      close();
                    }}
                  />
                ))}
                <button
                  type="button"
                  className="picker-foot"
                  data-menu-item
                  onClick={() => {
                    close();
                    onOpenSettings();
                  }}
                >
                  Keys and system prompt
                </button>
              </div>
            )}
          </Popover>

          <Popover
            label="Tools"
            title="Tools"
            className={`picker--tools${toolsOn ? " is-active" : ""}`}
            menuLabel="Conversation tools"
            icon={<MoreIcon />}
          >
            {(close) => (
              <div className="picker-list add-menu">
                <MenuItem
                  selected={webSearch}
                  title="Web search"
                  description={webSearch ? "On — replies cite their sources" : "Off"}
                  onClick={() => onWebSearchChange(!webSearch)}
                />
                <MenuItem
                  selected={computerAccess}
                  title="Sandbox"
                  description={computerAccess ? "On — short scripts can run" : "Off"}
                  onClick={() => onComputerAccessChange(!computerAccess)}
                />
                <div className="picker-sep" role="presentation" />
                <p className="picker-label">Personality</p>
                {PERSONALITIES.map((option) => (
                  <MenuItem
                    key={option.id}
                    selected={option.id === personality}
                    title={option.name}
                    description={option.summary}
                    onClick={() => {
                      onPersonalityChange(option.id);
                      close();
                    }}
                  />
                ))}
              </div>
            )}
          </Popover>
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
            title={listening ? "Stop dictating" : "Dictate a message"}
            onClick={toggleVoice}
          >
            <MicIcon />
          </button>

          {streaming ? (
            <button type="button" className="send send--stop" aria-label="Stop generating" onClick={handleStop}>
              <StopIcon />
            </button>
          ) : (
            <button
              type="submit"
              className="send"
              aria-label="Send message"
              disabled={!value.trim() && attachments.length === 0}
            >
              <ArrowUpIcon />
            </button>
          )}
        </div>
      </div>

      <p className="sr-only" id="composer-hints">
        Type a slash for commands. Enter sends, Shift and Enter adds a line. Paste or drop files to attach them,
        up to {MAX_ATTACHMENTS} per message.
      </p>
    </form>
  );
}
