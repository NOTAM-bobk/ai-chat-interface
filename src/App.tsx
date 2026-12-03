import { useEffect, useMemo, useRef, useState } from "react";
import type { Chat, ChatTurn, Message, Mode, Provider, Settings } from "./types";
import { ChatView } from "./components/ChatView";
import { Composer } from "./components/Composer";
import { Hero } from "./components/Hero";
import { NetworkMenu } from "./components/NetworkMenu";
import { Settings as SettingsDialog } from "./components/Settings";
import { Sidebar } from "./components/Sidebar";
import { StreakBar } from "./components/StreakBar";
import { Toast, type ToastData } from "./components/Toast";
import { MenuIcon } from "./components/icons";
import { useChatStream } from "./hooks/useChatStream";
import { useMediaQuery } from "./hooks/useMediaQuery";
import { usePersistentState } from "./hooks/usePersistentState";
import { dataFilename, exportData } from "./lib/data";
import { computeStreak, dayKey } from "./lib/dates";
import { parseState, storageAvailable } from "./lib/storage";
import { chatToMarkdown, downloadFile, slugify, truncate, uid } from "./lib/utils";

interface ToastState extends ToastData {
  deletedChat?: Chat;
}

export default function App() {
  const [state, setState] = usePersistentState();
  const { streamingId, start, stop } = useChatStream(setState);
  const [draft, setDraft] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [storageOk] = useState(storageAvailable);
  const isMobile = useMediaQuery("(max-width: 960px)");

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const wasSidebarOpen = useRef(false);
  const previousStreamingRef = useRef<string | null>(null);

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

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = state.settings.theme;
    root.dataset.accent = state.settings.accent;
    root.dataset.width = state.settings.width;
    root.dataset.motion = state.settings.reduceMotion ? "reduce" : "full";

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", state.settings.theme === "light" ? "#f8f7f4" : "#08080a");
  }, [state.settings]);

  useEffect(() => {
    const wasStreaming = previousStreamingRef.current;
    previousStreamingRef.current = streamingId;
    if (!wasStreaming || streamingId) return;
    if (!state.settings.notifyReplies) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    if (!document.hidden) return;

    const chat = state.chats.find((item) => item.id === streamingChatId);
    const reply = [...(chat?.messages ?? [])].reverse().find((message) => message.role === "assistant");
    if (!reply?.content.trim()) return;

    const notification = new Notification("Aurora — reply ready", {
      body: truncate(reply.content.replace(/[#*`>]/g, ""), 120),
    });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  }, [streamingId, streamingChatId, state.chats, state.settings.notifyReplies]);

  function notify(message: string) {
    setToast({ message });
  }

  function openSettings() {
    setSidebarOpen(false);
    setSettingsOpen(true);
  }

  function sendMessage() {
    const text = draft.trim();
    if (!text || streamingId) return;

    const now = Date.now();
    const chatId = activeChat?.id ?? uid("chat");
    const today = dayKey();
    const userMessage: Message = { id: uid("msg"), role: "user", content: text, createdAt: now };
    const history: ChatTurn[] = [
      ...(activeChat?.messages ?? [])
        .map(({ role, content }) => ({ role, content }))
        .filter((turn) => turn.content.trim()),
      { role: "user", content: text },
    ];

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
    void start({
      chatId,
      history,
      mode: state.prefs.mode,
      provider: state.prefs.provider,
      settings: state.settings,
    });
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

    const history: ChatTurn[] = activeChat.messages
      .slice(0, index)
      .map(({ role, content }) => ({ role, content }))
      .filter((turn) => turn.content.trim());
    if (!history.some((turn) => turn.role === "user")) return;

    void start({
      chatId: activeChat.id,
      history,
      mode: state.prefs.mode,
      provider: state.prefs.provider,
      settings: state.settings,
      replaceId: messageId,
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

  function setProvider(provider: Provider) {
    if (streamingId) stop();
    setState((previous) => ({ ...previous, prefs: { ...previous.prefs, provider } }));
  }

  function updateSettings(patch: Partial<Settings>) {
    setState((previous) => ({ ...previous, settings: { ...previous.settings, ...patch } }));
  }

  function exportAllData() {
    downloadFile(dataFilename(), exportData(state), "application/json");
    notify("Backup downloaded. API keys stay on this device.");
  }

  function importData(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      const imported = parseState(text);
      if (!imported) {
        notify("That file isn’t an Aurora backup.");
        return;
      }
      stop();
      setState((previous) => ({
        ...imported,
        settings: { ...imported.settings, geminiKey: previous.settings.geminiKey },
        activeId: imported.activeId ?? imported.chats[0]?.id ?? null,
      }));
      notify(`Imported ${imported.chats.length} ${imported.chats.length === 1 ? "chat" : "chats"}.`);
    };
    reader.onerror = () => notify("Couldn’t read that file.");
    reader.readAsText(file);
  }

  function clearChats() {
    stop();
    setState({
      version: 3,
      chats: [],
      activity: [],
      activeId: null,
      prefs: state.prefs,
      settings: state.settings,
    });
    setSettingsOpen(false);
    notify("All chats deleted.");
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
        onOpenSettings={openSettings}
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
          <NetworkMenu />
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
              provider={state.prefs.provider}
              onRegenerate={regenerate}
              onExport={exportChat}
              onDelete={() => deleteChat(activeChat.id)}
              onNotify={notify}
            />
          ) : (
            <div className="hero-scroll">
              <Hero
                provider={state.prefs.provider}
                onOpenSettings={openSettings}
                onSuggestion={applySuggestion}
              />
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
              provider={state.prefs.provider}
              onOpenSettings={openSettings}
              textareaRef={textareaRef}
            />
            <p className="foot">
              {storageOk
                ? state.prefs.provider === "puter"
                  ? "Replies come from Puter — you’ll sign in on your first message. Chats stay in this browser."
                  : state.prefs.provider === "gemini"
                    ? state.settings.geminiKey
                      ? "Replies come from Gemini using your own key. Chats stay in this browser."
                      : "Add your Gemini key in Settings → API keys to get replies."
                    : "Replies come from Groq, which is rate limited. Chats stay in this browser."
                : "This browser blocks local storage, so chats won’t be saved."}
            </p>
          </div>
        </div>
      </main>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        provider={state.prefs.provider}
        onProviderChange={setProvider}
        chatCount={state.chats.length}
        onClearChats={clearChats}
        storageOk={storageOk}
        onNotify={notify}
        settings={state.settings}
        onSettingsChange={updateSettings}
        onExportData={exportAllData}
        onImportData={importData}
      />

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
