import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { Chat, ChatTurn, Message, Mode, PersistedState, Provider, Settings } from "../types";
import { aiErrorMessage, streamReply } from "../lib/ai";
import { uid } from "../lib/utils";

interface StartOptions {
  chatId: string;
  history: ChatTurn[];
  mode: Mode;
  provider: Provider;
  settings: Settings;
  replaceId?: string;
}

const FLUSH_MS = 48;

export function useChatStream(setState: Dispatch<SetStateAction<PersistedState>>) {
  const [streamingId, setStreamingId] = useState<string | null>(null);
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
    setStreamingId(null);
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

  async function start({ chatId, history, mode, provider, settings, replaceId }: StartOptions) {
    stop();
    const runId = runRef.current + 1;
    runRef.current = runId;

    const messageId = replaceId ?? uid("msg");
    const createdAt = Date.now();
    bufferRef.current = "";
    currentRef.current = { chatId, messageId };

    patchChat(chatId, (chat) => {
      if (replaceId) {
        return {
          ...chat,
          updatedAt: createdAt,
          messages: chat.messages.map((message) =>
            message.id === replaceId
              ? { ...message, content: "", createdAt, stopped: false, pending: true, error: undefined }
              : message,
          ),
        };
      }
      const message: Message = { id: messageId, role: "assistant", content: "", createdAt, pending: true };
      return { ...chat, updatedAt: createdAt, messages: [...chat.messages, message] };
    });

    setStreamingId(messageId);
    const controller = new AbortController();
    controllerRef.current = controller;
    timerRef.current = window.setInterval(flush, FLUSH_MS);

    try {
      await streamReply({
        provider,
        messages: history,
        mode,
        signal: controller.signal,
        apiKey: settings.geminiKey,
        personalPrompt: settings.systemPrompt,
        onDelta: (text) => {
          if (runRef.current !== runId) return;
          bufferRef.current += text;
        },
      });
      if (runRef.current !== runId || controller.signal.aborted) return;

      flush();
      clearTimer();
      currentRef.current = null;
      controllerRef.current = null;
      setStreamingId(null);
      patchChat(chatId, (chat) => ({
        ...chat,
        messages: chat.messages.map((message) =>
          message.id === messageId ? { ...message, pending: false } : message,
        ),
      }));
    } catch (error) {
      if (runRef.current !== runId || controller.signal.aborted) return;

      clearTimer();
      bufferRef.current = "";
      currentRef.current = null;
      controllerRef.current = null;
      setStreamingId(null);

      const message = aiErrorMessage(error);
      patchChat(chatId, (chat) => ({
        ...chat,
        messages: chat.messages.map((item) =>
          item.id === messageId ? { ...item, error: message, pending: false, stopped: true } : item,
        ),
      }));
    }
  }

  useEffect(
    () => () => {
      controllerRef.current?.abort();
      clearTimer();
    },
    [],
  );

  return { streamingId, start, stop };
}
