import { useEffect, useMemo, useRef, useState } from "react";
import type { Chat, Message, Mode } from "./types";
import { MODELS } from "./types";
import { ChatView } from "./components/ChatView";
import { Composer } from "./components/Composer";
import { Hero } from "./components/Hero";
import { Sidebar } from "./components/Sidebar";
import { StreakBar } from "./components/StreakBar";
import { Toast, type ToastData } from "./components/Toast";
import { MenuIcon } from "./components/icons";
import { useMediaQuery } from "./hooks/useMediaQuery";
import { usePersistentState } from "./hooks/usePersistentState";
import { useSimulatedStream } from "./hooks/useSimulatedStream";
import { computeStreak, dayKey } from "./lib/dates";
import { storageAvailable } from "./lib/storage";
import { chatToMarkdown, downloadFile, slugify, truncate, uid } from "./lib/utils";

interface ToastState extends ToastData {
  deletedChat?: Chat;
}

export default function App() {
  const [state, setState] = usePersistentState();
  const { streamingId, start, stop } = useSimulatedStream(setState);
  const [draft, setDraft] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [storageOk] = useState(storageAvailable);
  const isMobile = useMediaQuery("(max-width: 960px)");

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const wasSidebarOpen = useRef(false);

  const activeChat = useMemo(
    () => state.chats.find((chat) => chat.id === state.activeId) ?? null,
    [state.chats, state.activeId],
  );
  const bestStreak = useMemo(() => computeStreak(state.activity).best, [state.activity]);

  const streamingChatId = useMemo(() => {
    if (!streamingId) return null;
    return state.chats.find((chat) => chat.messages.some((message) => message.id === streamingId))?.id ?? null;
  }, [state.chats, streamingId]);

  useEffect(() => {
    if (!isMobile) setSidebarOpen(false);
  }, [isMobile]);

  useEffect(() => {
    if (wasSidebarOpen.current && !sidebarOpen && isMobile) burgerRef.current?.focus();
    wasSidebarOpen.current = sidebarOpen;
  }, [sidebarOpen, isMobile]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.deletedChat ? 7000 : 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (window.matchMedia("(min-width: 961px)").matches) textareaRef.current?.focus();
  }, []);

  function notify(message: string) {
    setToast({ message });
  }

  function sendMessage() {
    const text = draft.trim();
    if (!text || streamingId) return;

    const now = Date.now();
    const chatId = activeChat?.id ?? uid("chat");
    const today = dayKey();
    const userMessage: Message = { id: uid("msg"), role: "user", content: text, createdAt: now };

    setState((previous) => {
      const isExisting = previous.chats.some((chat) => chat.id === chatId);
      const chats = isExisting
        ? previous.chats.map((chat) =>
            chat.id === chatId ? { ...chat, updatedAt: now, messages: [...chat.messages, userMessage] } : chat,
          )
        : [
            { id: chatId, title: truncate(text, 48), createdAt: now, updatedAt: now, messages: [userMessage] },
            ...previous.chats,
          ];
      return {
        ...previous,
        chats,
        activeId: chatId,
        activity: previous.activity.includes(today) ? previous.activity : [...previous.activity, today],
      };
    });

    setDraft("");
    setSidebarOpen(false);
    start({ chatId, prompt: text, mode: state.prefs.mode, modelId: state.prefs.modelId });
  }

  function newChat() {
    stop();
    setState((previous) => ({ ...previous, activeId: null }));
    setDraft("");
    setSidebarOpen(false);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  }

  function selectChat(id: string) {
    if (streamingId) stop();
    setState((previous) => ({ ...previous, activeId: id }));
    setSidebarOpen(false);
  }

  function chatForUndo(chat: Chat): Chat {
    if (!streamingId) return chat;
    const target = chat.messages.find((message) => message.id === streamingId);
    if (!target) return chat;

    if (!target.content.trim()) {
      return { ...chat, messages: chat.messages.filter((message) => message.id !== streamingId) };
    }

    return {
      ...chat,
      messages: chat.messages.map((message) =>
        message.id === streamingId ? { ...message, stopped: true, pending: false } : message,
      ),
    };
  }

  function deleteChat(id: string) {
    const removed = state.chats.find((chat) => chat.id === id);
    if (!removed) return;
    const snapshot = streamingChatId === id ? chatForUndo(removed) : removed;
    if (streamingChatId === id) stop();

    setState((previous) => {
      const remaining = previous.chats.filter((chat) => chat.id !== id);
      return {
        ...previous,
        chats: remaining,
        activeId: previous.activeId === id ? (remaining[0]?.id ?? null) : previous.activeId,
      };
    });
    setToast({ message: "Chat deleted", deletedChat: snapshot });
    if (state.activeId === id && !sidebarOpen) {
      window.setTimeout(() => textareaRef.current?.focus(), 0);
    }
  }

  function undoDelete() {
    if (!toast?.deletedChat) return;
    const chat = toast.deletedChat;
    const keepActiveStream = streamingId !== null && streamingChatId !== chat.id;
    setState((previous) => ({
      ...previous,
      chats: [chat, ...previous.chats.filter((item) => item.id !== chat.id)],
      activeId: keepActiveStream ? previous.activeId : chat.id,
    }));
    setToast(null);
  }

  function renameChat(id: string, title: string) {
    setState((previous) => ({
      ...previous,
      chats: previous.chats.map((chat) => (chat.id === id ? { ...chat, title: title.slice(0, 120) } : chat)),
    }));
  }

  function regenerate(messageId: string) {
    if (!activeChat || streamingId) return;
    const index = activeChat.messages.findIndex((message) => message.id === messageId);
    if (index < 0) return;
    const target = activeChat.messages[index];
    const prompt = activeChat.messages
      .slice(0, index)
      .reverse()
      .find((message) => message.role === "user")?.content;
    if (!prompt) return;

    start({
      chatId: activeChat.id,
      prompt,
      mode: state.prefs.mode,
      modelId: state.prefs.modelId,
      replaceId: target.id,
      attempt: (target.attempt ?? 0) + 1,
    });
  }

  function exportChat() {
    if (!activeChat) return;
    downloadFile(`${slugify(activeChat.title)}.md`, chatToMarkdown(activeChat), "text/markdown;charset=utf-8");
    notify("Transcript downloaded.");
  }

  function setMode(mode: Mode) {
    setState((previous) => ({ ...previous, prefs: { ...previous.prefs, mode } }));
  }

  function setModel(modelId: string) {
    setState((previous) => ({
      ...previous,
      prefs: {
        ...previous.prefs,
        modelId: MODELS.some((model) => model.id === modelId) ? modelId : previous.prefs.modelId,
      },
    }));
  }

  const keyboardRef = useRef({ newChat, stop, sidebarOpen, streamingId });
  keyboardRef.current = { newChat, stop, sidebarOpen, streamingId };

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const current = keyboardRef.current;
      const modifier = event.metaKey || event.ctrlKey;
      if (modifier && !event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        textareaRef.current?.focus();
        return;
      }
      if (modifier && event.shiftKey && event.key.toLowerCase() === "o") {
        event.preventDefault();
        current.newChat();
        return;
      }
      if (event.key === "Escape") {
        if (current.sidebarOpen) setSidebarOpen(false);
        else if (current.streamingId) current.stop();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function applySuggestion(prompt: string) {
    setDraft(prompt);
    textareaRef.current?.focus();
  }

  return (
    <div className={`app${activeChat ? " is-chatting" : ""}`}>
      <Sidebar
        chats={state.chats}
        activeId={state.activeId}
        open={sidebarOpen}
        isMobile={isMobile}
        bestStreak={bestStreak}
        onSelect={selectChat}
        onNew={newChat}
        onDelete={deleteChat}
        onRename={renameChat}
        onClose={() => setSidebarOpen(false)}
      />

      {sidebarOpen ? (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close chat history"
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      <main
        className="main"
        inert={isMobile && sidebarOpen}
        aria-hidden={isMobile && sidebarOpen ? true : undefined}
      >
        <header className="topbar">
          <button
            ref={burgerRef}
            type="button"
            className="icon-btn burger"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open chat history"
            aria-expanded={sidebarOpen}
            aria-controls="chat-sidebar"
          >
            <MenuIcon />
          </button>
          <StreakBar activity={state.activity} />
          <span className="save-pill">
            <span className={`dot${storageOk ? "" : " dot--off"}`} aria-hidden="true" />
            {storageOk ? "Saved on this device" : "Storage blocked"}
          </span>
        </header>

        <div className={`stage ${activeChat ? "stage-chat" : "stage-hero"}`}>
          {activeChat ? (
            <ChatView
              chat={activeChat}
              streamingId={streamingId}
              mode={state.prefs.mode}
              modelId={state.prefs.modelId}
              onRegenerate={regenerate}
              onExport={exportChat}
              onDelete={() => deleteChat(activeChat.id)}
              onNotify={notify}
            />
          ) : (
            <div className="hero-scroll">
              <Hero modelId={state.prefs.modelId} onModelChange={setModel} onSuggestion={applySuggestion} />
            </div>
          )}

          <div className="composer-tail">
            <Composer
              value={draft}
              onChange={setDraft}
              onSend={sendMessage}
              onStop={stop}
              onNotify={notify}
              streaming={streamingId !== null}
              mode={state.prefs.mode}
              onModeChange={setMode}
              modelId={state.prefs.modelId}
              onModelChange={setModel}
              textareaRef={textareaRef}
            />
            <p className="foot">
              {storageOk
                ? "Demo interface — replies are simulated locally. Chats stay in this browser."
                : "This browser blocks local storage, so chats won’t be saved."}
            </p>
          </div>
        </div>
      </main>

      {toast ? (
        <Toast
          toast={toast}
          onUndo={toast.deletedChat ? undoDelete : undefined}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </div>
  );
}
