import type { ChatTurn } from "../types";

/** Kept in step with the Cloudflare worker's request budget. */
export const CONTEXT_CHAR_LIMIT = 48_000;
export const CONTEXT_TURN_LIMIT = 60;
export const CONTEXT_MESSAGE_LIMIT = 12_000;

export const TRIMMED_MARKER = "\n\n[… trimmed to fit the model’s per-message limit]";

export interface ContextSelection {
  turns: ChatTurn[];
  /** How many of the oldest turns were left out. */
  dropped: number;
  /** Characters actually sent as conversation history. */
  chars: number;
  /** Id of the first turn that was sent, when the history has ids. */
  fromId: string | null;
}

export function historyChars(turns: { content: string }[]): number {
  return turns.reduce((total, turn) => total + turn.content.length, 0);
}

function clamp(turn: ChatTurn): ChatTurn {
  if (turn.content.length <= CONTEXT_MESSAGE_LIMIT) return turn;
  return { ...turn, content: turn.content.slice(0, CONTEXT_MESSAGE_LIMIT) + TRIMMED_MARKER };
}

/**
 * Builds the newest window of a conversation that fits the provider budget.
 * The newest turn is always kept; older turns are dropped whole, never clipped
 * mid-message, so the cut point in the transcript is honest.
 */
export function selectContext(
  turns: ChatTurn[],
  limit = CONTEXT_CHAR_LIMIT,
  maxTurns = CONTEXT_TURN_LIMIT,
): ContextSelection {
  const kept: ChatTurn[] = [];
  let chars = 0;

  for (let index = turns.length - 1; index >= 0; index -= 1) {
    if (kept.length >= maxTurns) break;
    const turn = turns[index];
    const cost = Math.min(turn.content.length, CONTEXT_MESSAGE_LIMIT);
    const isNewest = kept.length === 0;
    if (!isNewest && chars + cost > limit) break;
    kept.unshift(clamp(turn));
    chars += cost;
  }

  return {
    turns: kept,
    dropped: turns.length - kept.length,
    chars,
    fromId: kept[0]?.id ?? null,
  };
}
