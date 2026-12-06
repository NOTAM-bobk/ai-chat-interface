import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { Chat, ChatTurn, Message, Personality, PersistedState, Settings } from "../types";
import { modelById, providerName } from "../types";
import { aiErrorMessage, streamReply } from "../lib/ai";
import {
  COMPUTER_STEPS_PER_REPLY,
  computerBudget,
  computerResultPrompt,
  extractComputerBlock,
  runInSandbox,
  takeComputerRun,
} from "../lib/computer";
import { SearchUnavailableError, searchPrompt, searchWeb } from "../lib/search";
import { selectContext } from "../lib/context";
import { rateLimitDelaySeconds } from "../lib/retry";
import { uid } from "../lib/utils";

interface StartOptions {
  chatId: string;
  history: ChatTurn[];
  personality: Personality;
  modelId: string;
  settings: Settings;
  webSearch: boolean;
  replaceId?: string;
}

const FLUSH_MS = 48;
/** A reply that has produced nothing for this long is reported as waiting. */
const STALL_MS = 25_000;

/** A short, readable name derived from the first thing the user asked. */
export function autoTitle(text: string): string {
  const original = text.replace(/\s+/g, " ").trim();
  let clean = original;
  clean = clean.replace(/^(hey|hi|hello)[,!\s]+/i, "");
  clean = clean.replace(
    /^(can you|could you|would you|please|pls|i need you to|i want you to|help me|i need to|i want to|tell me|explain to me)\s+/i,
    "",
  );
  clean = clean.replace(/[?.!,:;]+$/, "");
  if (!clean.trim()) clean = original;
  const clause = clean.split(/[.!?;\n]/)[0] ?? clean;
  const words = clause.split(" ").filter(Boolean).slice(0, 6).join(" ");
  const title = (words || clean).slice(0, 60) || original.slice(0, 60);
  return title.charAt(0).toUpperCase() + title.slice(1);
}

/** A message that carries no subject of its own, e.g. "hi", "thanks" or "ok". */
export function isGreetingOnly(text: string): boolean {
  return /^\s*(hey|hi|hello|yo|sup|howdy|good\s+(morning|afternoon|evening)|thanks|thank\s+you|cheers|ok|okay|cool|nice)(\s+there)?[\s,.!?]*$/i.test(
    text,
  );
}

/**
 * Titles are only replaced when the chat opened with a greeting that says nothing
 * about the subject, and only until a real question has named it. Any other title
 * came from the user's own words, so later messages must not rewrite it.
 */
export function retitle(current: string, first: string, latest: string): string {
  const opening = first.replace(/\s+/g, " ").trim();
  const newest = latest.replace(/\s+/g, " ").trim();
  if (!opening || !newest) return current;
  if (!isGreetingOnly(opening) || isGreetingOnly(newest)) return current;
  const stillGreeting = isGreetingOnly(current) || current === autoTitle(opening);
  return stillGreeting ? autoTitle(newest) : current;
}

export function useChatStream(
  setState: Dispatch<SetStateAction<PersistedState>>,
  onNotice?: (message: string) => void,
) {
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [searchingId, setSearchingId] = useState<string | null>(null);
  const [stalled, setStalled] = useState(false);
  const stalledRef = useRef(false);
  const lastActivityRef = useRef(0);
  const watchdogRef = useRef<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const currentRef = useRef<{ chatId: string; messageId: string } | null>(null);
  const bufferRef = useRef("");
  const timerRef = useRef<number | null>(null);
  const runRef = useRef(0);

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function clearWatchdog() {
    if (watchdogRef.current !== null) {
      window.clearInterval(watchdogRef.current);
      watchdogRef.current = null;
    }
  }

  function markActivity() {
    lastActivityRef.current = Date.now();
    if (stalledRef.current) {
      stalledRef.current = false;
      setStalled(false);
    }
  }

  function patchChat(chatId: string, update: (chat: Chat) => Chat) {
    setState((previous) => ({
      ...previous,
      chats: previous.chats.map((chat) => (chat.id === chatId ? update(chat) : chat)),
    }));
  }

  function appendText(chatId: string, messageId: string, text: string) {
    if (!text) return;
    patchChat(chatId, (chat) => ({
      ...chat,
      messages: chat.messages.map((message) =>
        message.id === messageId ? { ...message, content: message.content + text } : message,
      ),
    }));
  }

  function flush() {
    const current = currentRef.current;
    const text = bufferRef.current;
    if (!current || !text) return;
    bufferRef.current = "";
    appendText(current.chatId, current.messageId, text);
  }

  function stop() {
    const current = currentRef.current;
    const pending = bufferRef.current;
    currentRef.current = null;
    bufferRef.current = "";
    runRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = null;
    clearTimer();
    clearWatchdog();
    setStalled(false);
    stalledRef.current = false;
    setStreamingId(null);
    setSearchingId(null);
    if (!current) return;

    patchChat(current.chatId, (chat) => ({
      ...chat,
      messages: chat.messages.flatMap((message) => {
        if (message.id !== current.messageId) return [message];
        const content = message.content + pending;
        if (!content.trim() && !message.error) return [];
        return [{ ...message, content, stopped: true, pending: false }];
      }),
    }));
  }

  async function start({
    chatId,
    history,
    personality,
    modelId,
    settings,
    webSearch,
    replaceId,
  }: StartOptions) {
    stop();
    const runId = runRef.current + 1;
    runRef.current = runId;

    const messageId = replaceId ?? uid("msg");
    const createdAt = Date.now();
    bufferRef.current = "";
    currentRef.current = { chatId, messageId };

    // Older turns that no longer fit the provider budget are left out here, and
    // the reply records where the cut happened so the transcript can say so.
    const selection = selectContext(history);
    const contextFields =
      selection.dropped > 0
        ? { contextFrom: selection.fromId ?? undefined, contextDropped: selection.dropped }
        : { contextFrom: undefined, contextDropped: undefined };

    patchChat(chatId, (chat) => {
      if (replaceId) {
        return {
          ...chat,
          updatedAt: createdAt,
          messages: chat.messages.map((message) =>
            message.id === replaceId
              ? {
                  ...message,
                  content: "",
                  createdAt,
                  stopped: false,
                  pending: true,
                  error: undefined,
                  retryAt: undefined,
                  sources: undefined,
                  ...contextFields,
                }
              : message,
          ),
        };
      }
      const message: Message = {
        id: messageId,
        role: "assistant",
        content: "",
        createdAt,
        pending: true,
        ...contextFields,
      };
      return { ...chat, updatedAt: createdAt, messages: [...chat.messages, message] };
    });

    setStreamingId(messageId);
    setStalled(false);
    stalledRef.current = false;
    lastActivityRef.current = Date.now();
    clearWatchdog();
    watchdogRef.current = window.setInterval(() => {
      if (!currentRef.current) return;
      if (Date.now() - lastActivityRef.current < STALL_MS) return;
      if (stalledRef.current) return;
      stalledRef.current = true;
      setStalled(true);
    }, 5_000);
    const controller = new AbortController();
    controllerRef.current = controller;
    timerRef.current = window.setInterval(flush, FLUSH_MS);

    let searchContext = "";
    const question = [...selection.turns].reverse().find((turn) => turn.role === "user");

    if (webSearch && question) {
      setSearchingId(messageId);
      try {
        const results = await searchWeb(question.content, controller.signal);
        if (runRef.current !== runId || controller.signal.aborted) return;
        if (results.length > 0) {
          searchContext = searchPrompt(results);
          const sources = results.map(({ title, url }) => ({ title, url }));
          patchChat(chatId, (chat) => ({
            ...chat,
            messages: chat.messages.map((message) =>
              message.id === messageId ? { ...message, sources } : message,
            ),
          }));
        } else {
          onNotice?.("No web results for that. The reply used the model’s own knowledge.");
        }
      } catch (error) {
        // Search is best-effort, but a missing route must not look like a search.
        if (controller.signal.aborted) return;
        onNotice?.(
          error instanceof SearchUnavailableError
            ? `${error.message} The reply used the model’s own knowledge.`
            : "Web search failed. The reply used the model’s own knowledge.",
        );
      } finally {
        if (runRef.current === runId) setSearchingId(null);
      }
      if (runRef.current !== runId || controller.signal.aborted) return;
    }

    try {
      const tools = settings.computerAccess;
      let turns = selection.turns;
      let steps = 0;

      while (true) {
        const full = await streamReply({
          modelId,
          messages: turns,
          personality,
          signal: controller.signal,
          apiKey: settings.geminiKey,
          personalPrompt: settings.systemPrompt,
          searchContext,
          computer: tools,
          onDelta: (text) => {
            if (runRef.current !== runId) return;
            bufferRef.current += text;
            markActivity();
          },
        });
        if (runRef.current !== runId || controller.signal.aborted) return;
        flush();

        if (!tools) break;

        const code = extractComputerBlock(full);
        if (!code) break;

        if (steps >= COMPUTER_STEPS_PER_REPLY) {
          appendText(chatId, messageId, "\n\n_Sandbox step limit reached for this reply._");
          break;
        }
        if (!takeComputerRun()) {
          const budget = computerBudget();
          appendText(
            chatId,
            messageId,
            `\n\n_Sandbox limit reached (${budget.limit} runs an hour). Try again in about ${budget.resetInMinutes} min._`,
          );
          break;
        }

        steps += 1;
        const result = await runInSandbox(code);
        if (runRef.current !== runId || controller.signal.aborted) return;

        turns = [
          ...turns,
          { role: "assistant", content: full },
          { role: "user", content: computerResultPrompt(result) },
        ];
      }

      if (runRef.current !== runId || controller.signal.aborted) return;

      clearTimer();
      clearWatchdog();
      setStalled(false);
      stalledRef.current = false;
      currentRef.current = null;
      controllerRef.current = null;
      setStreamingId(null);
      const asked = history.filter((turn) => turn.role === "user");
      const firstAsked = asked[0]?.content ?? "";
      const lastAsked = asked[asked.length - 1]?.content ?? "";
      patchChat(chatId, (chat) => ({
        ...chat,
        title: retitle(chat.title, firstAsked, lastAsked),
        messages: chat.messages.map((message) => {
          if (message.id !== messageId) return message;
          // A provider can end a stream without sending a single token; say so
          // instead of leaving a blank reply that reads as "stopped".
          if (!message.content.trim()) {
            return {
              ...message,
              pending: false,
              error: "The model returned an empty reply. Try again or switch models.",
            };
          }
          return { ...message, pending: false, retryAt: undefined, retryAttempt: undefined };
        }),
      }));
    } catch (error) {
      if (runRef.current !== runId || controller.signal.aborted) return;

      clearTimer();
      clearWatchdog();
      setStalled(false);
      stalledRef.current = false;
      bufferRef.current = "";
      currentRef.current = null;
      controllerRef.current = null;
      setStreamingId(null);
      setSearchingId(null);

      const message = aiErrorMessage(error, providerName(modelById(modelId).provider));
      const rateLimited = rateLimitDelaySeconds(error);
      patchChat(chatId, (chat) => ({
        ...chat,
        messages: chat.messages.map((item) =>
          item.id === messageId
            ? {
                ...item,
                error: message,
                pending: false,
                stopped: false,
                retryAt: rateLimited ? Date.now() + rateLimited * 1000 : undefined,
                retryAttempt: rateLimited ? (item.retryAttempt ?? 0) + 1 : undefined,
              }
            : item,
        ),
      }));
    }
  }

  useEffect(
    () => () => {
      controllerRef.current?.abort();
      clearTimer();
      clearWatchdog();
    },
    [],
  );

  return { streamingId, searchingId, stalled, start, stop };
}
