export interface ComposerKeyEvent {
  key: string;
  shiftKey: boolean;
  /** True while an IME is composing, e.g. Japanese or Chinese input. */
  isComposing: boolean;
  /** Touch keyboards use Enter for newlines; only the send button sends. */
  touch: boolean;
  /** The slash menu owns Enter while it is open. */
  slashOpen?: boolean;
}

/** Enter sends on a physical keyboard, Shift+Enter inserts a line break. */
export function shouldSendOnEnter(event: ComposerKeyEvent): boolean {
  if (event.key !== "Enter" || event.isComposing) return false;
  if (event.shiftKey || event.touch || event.slashOpen) return false;
  return true;
}

/** What Enter means inside a multi-line message on a touch keyboard. */
export function enterInsertsNewline(event: ComposerKeyEvent): boolean {
  return event.key === "Enter" && !event.isComposing && (event.touch || event.shiftKey);
}
