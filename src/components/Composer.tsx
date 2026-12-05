import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import type { Attachment, Personality } from "../types";
import { MODELS, PERSONALITIES, modelById } from "../types";
import { MAX_ATTACHMENTS, formatBytes, readAttachment } from "../lib/attachments";
import {
  ArrowUpIcon,
  MicIcon,
  MoreIcon,
  PlusIcon,
  StopIcon,
  XIcon,
} from "./icons";
import { MenuItem, Popover } from "./Menu";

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
  modelId: string;
  onModelChange: (modelId: string) => void;
  personality: Personality;
  onPersonalityChange: (personality: Personality) => void;
  webSearch: boolean;
  onWebSearchChange: (enabled: boolean) => void;
  computerAccess: boolean;
  onComputerAccessChange: (computerAccess: boolean) => void;
  attachments: Attachment[];
  onAttachmentsChange: (attachments: Attachment[]) => void;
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
  modelId,
  onModelChange,
  personality,
  onPersonalityChange,
  webSearch,
  onWebSearchChange,
  computerAccess,
  onComputerAccessChange,
  attachments,
  onAttachmentsChange,
  onOpenSettings,
  textareaRef,
}: ComposerProps) {
  const [listening, setListening] = useState(false);
  const [dragging, setDragging] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptBaseRef = useRef("");
  const stopPressedRef = useRef(false);
  const previousStreamingRef = useRef(streaming);
  const imagesInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);

  const model = modelById(modelId);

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
    if (streaming || (!value.trim() && attachments.length === 0)) return;
    onSend();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter confirms an IME candidate; sending here would cut the word in half.
    if (event.nativeEvent.isComposing) return;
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

  async function addFiles(files: File[]) {
    if (files.length === 0) return;
    const room = MAX_ATTACHMENTS - attachments.length;
    if (room <= 0) {
      onNotify(`You can attach up to ${MAX_ATTACHMENTS} files per message.`);
      return;
    }

    const accepted: Attachment[] = [];
    for (const file of files.slice(0, room)) {
      try {
        accepted.push(await readAttachment(file));
      } catch (error) {
        onNotify(error instanceof Error ? error.message : "Couldn’t add that file.");
      }
    }
    if (accepted.length > 0) onAttachmentsChange([...attachments, ...accepted]);
  }

  function handleDrop(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    dragDepthRef.current = 0;
    setDragging(false);
    void addFiles(Array.from(event.dataTransfer.files));
  }

  function removeAttachment(id: string) {
    onAttachmentsChange(attachments.filter((attachment) => attachment.id !== id));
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

  const toolsOn = webSearch || computerAccess;

  return (
    <form
      className={`composer${dragging ? " is-dragging" : ""}`}
      onSubmit={handleSubmit}
      onDragEnter={(event) => {
        event.preventDefault();
        dragDepthRef.current += 1;
        setDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        event.preventDefault();
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setDragging(false);
      }}
      onDrop={handleDrop}
    >
      <label className="sr-only" htmlFor="prompt">
        Message
      </label>

      <textarea
        id="prompt"
        ref={textareaRef}
        rows={1}
        value={value}
        placeholder={attachments.length > 0 ? "Add a note…" : "Ask anything…"}
        autoComplete="off"
        spellCheck
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        onPaste={(event) => {
          const files = Array.from(event.clipboardData.files);
          if (files.length > 0) {
            event.preventDefault();
            void addFiles(files);
          }
        }}
      />

      {attachments.length > 0 ? (
        <ul className="attachments" aria-label="Attached files">
          {attachments.map((attachment) => (
            <li key={attachment.id} className={`attachment attachment--${attachment.kind}`}>
              {attachment.kind === "image" && attachment.dataUrl ? (
                <img src={attachment.dataUrl} alt="" className="attachment-thumb" />
              ) : (
                <span className="attachment-ext" aria-hidden="true">
                  {attachment.name.split(".").pop()?.slice(0, 4).toUpperCase() ?? "TXT"}
                </span>
              )}
              <span className="attachment-text">
                <span className="attachment-name">{attachment.name}</span>
                <span className="attachment-size">{formatBytes(attachment.size)}</span>
              </span>
              <button
                type="button"
                className="attachment-remove"
                aria-label={`Remove ${attachment.name}`}
                onClick={() => removeAttachment(attachment.id)}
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
              void addFiles(files);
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
              void addFiles(files);
            }}
          />

          <Popover
            label="Add"
            title="Add"
            className="picker--add"
            icon={<PlusIcon />}
          >
            {(close) => (
              <div className="picker-list add-menu">
                <MenuItem
                  selected={false}
                  title="Photos"
                  onClick={() => {
                    close();
                    imagesInputRef.current?.click();
                  }}
                />
                <MenuItem
                  selected={false}
                  title="Files"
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
            icon={<MoreIcon />}
          >
            {(close) => (
              <div className="picker-list add-menu">
                <MenuItem
                  selected={webSearch}
                  title="Web search"
                  onClick={() => onWebSearchChange(!webSearch)}
                />
                <MenuItem
                  selected={computerAccess}
                  title="Sandbox"
                  onClick={() => onComputerAccessChange(!computerAccess)}
                />
                <div className="picker-sep" role="presentation" />
                <p className="picker-label">Personality</p>
                {PERSONALITIES.map((option) => (
                  <MenuItem
                    key={option.id}
                    selected={option.id === personality}
                    title={option.name}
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
    </form>
  );
}
