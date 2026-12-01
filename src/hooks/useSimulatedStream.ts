import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { Chat, Mode, PersistedState } from "../types";
import { generateReply } from "../lib/demo";
import { uid } from "../lib/utils";

interface StartOptions {
  chatId: string;
  prompt: string;
  mode: Mode;
  modelId: string;
  replaceId?: string;
  attempt?: number;
}

export function useSimulatedStream(setState: Dispatch<SetStateAction<PersistedState>>) {
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const currentRef = useRef<{ chatId: string; messageId: string } | null>(null);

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

  function finish() {
    const current = currentRef.current;
    if (current) {
      patchChat(current.chatId, (chat) => ({
        ...chat,
        messages: chat.messages.map((message) =>
          message.id === current.messageId ? { ...message, pending: false } : message,
        ),
      }));
    }
    clearTimer();
    currentRef.current = null;
    setStreamingId(null);
  }

  function stop() {
    clearTimer();
    const current = currentRef.current;
    currentRef.current = null;
    setStreamingId(null);
    if (!current) return;

    patchChat(current.chatId, (chat) => {
      const message = chat.messages.find((item) => item.id === current.messageId);
      if (!message) return chat;

      if (!message.content.trim()) {
        return { ...chat, messages: chat.messages.filter((item) => item.id !== current.messageId) };
      }

      return {
        ...chat,
        messages: chat.messages.map((item) =>
          item.id === current.messageId ? { ...item, stopped: true, pending: false } : item,
        ),
      };
    });
  }

  function start({ chatId, prompt, mode, modelId, replaceId, attempt = 0 }: StartOptions) {
    clearTimer();
    const reply = generateReply(prompt, mode, modelId, attempt);
    const messageId = replaceId ?? uid("msg");
    const createdAt = Date.now();

    currentRef.current = { chatId, messageId };

    patchChat(chatId, (chat) => {
      if (replaceId) {
        return {
          ...chat,
          updatedAt: createdAt,
          messages: chat.messages.map((message) =>
            message.id === replaceId
              ? { ...message, content: "", createdAt, stopped: false, attempt, pending: true }
              : message,
          ),
        };
      }

      return {
        ...chat,
        updatedAt: createdAt,
        messages: [
          ...chat.messages,
          { id: messageId, role: "assistant", content: "", createdAt, attempt, pending: true },
        ],
      };
    });

    setStreamingId(messageId);
    const tokens = reply.match(/\s*\S+/g) ?? [reply];
    let index = 0;

    timerRef.current = window.setInterval(() => {
      index += 1;
      const partial = tokens.slice(0, index).join("");
      patchChat(chatId, (chat) => ({
        ...chat,
        messages: chat.messages.map((message) =>
          message.id === messageId ? { ...message, content: partial } : message,
        ),
      }));

      if (index >= tokens.length) finish();
    }, 16);
  }

  useEffect(() => clearTimer, []);

  return { streamingId, start, stop };
}
