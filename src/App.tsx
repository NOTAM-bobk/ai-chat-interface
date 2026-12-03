import { useEffect, useMemo, useRef, useState } from "react";
import type {
  Attachment,
  Chat,
  ChatTurn,
  Message,
  Mode,
  Personality,
  Settings,
} from "./types";
import { modelById, providerForModel } from "./types";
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
import { attachmentContext, attachmentMeta } from "./lib/attachments";
import { dataFilename, exportData } from "./lib/data";
import { computeStreak, dayKey } from "./lib/dates";
import { parseState, storageAvailable } from "./lib/storage";
import { chatToMarkdown, downloadFile, slugify, truncate, uid } from "./lib/utils";

interface ToastState extends ToastData {
  deletedChat?: Chat;
}

export default function App() {
  const [state, setState] = usePersistentState();
  const { streamingId, searchingId, start, stop } = useChatStream(setState);
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [storageOk] = useState(storageAvailable);
  const isMobile = useMediaQuery("(max-width: 960px)");

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const wasSidebarOpen = useRef(false);
  const previousStreamingRef = useRef<string | null>(null);
  const lastStreamChatRef = useRef<string | null>(null);

  const activeChat = useMemo(
    () => state.chats.find((chat) => chat.id === state.activeId) ?? null,
    [state.chats, state.activeId],
  );
  const bestStreak = useMemo(() => computeStreak(state.activity).best, [state.activity]);
  const model = modelById(state.prefs.model);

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
    if (streamingChatId) lastStreamChatRef.current = streamingChatId;
  }, [streamingChatId]);

  // Fire when a reply finishes while the user is looking somewhere else.
  useEffect(() => {
    const wasStreaming = previousStreamingRef.current;
    previousStreamingRef.current = streamingId;
    if (!wasStreaming || streamingId) return;

    const chatId = lastStreamChatRef.current;
    if (!chatId) return;
    if (!state.settings.notifyReplies) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

    const chat = state.chats.find((item) => item.id === chatId);
    const reply = [...(chat?.messages ?? [])].reverse().find((message) => message.role === "assistant");
    if (!reply?.content.trim()) return;

    const watching = !document.hidden && document.hasFocus() && state.activeId === chatId;
    if (watching) return;

    const notification = new Notification(chat?.title ? `Aurora · ${chat.title}` : "Aurora — reply ready", {
      body: truncate(reply.content.replace(/[#*`>]/g, ""), 120),
      tag: `aurora-${chatId}`,
    });
    notification.onclick = () => {
      window.focus();
      setState((previous) => ({ ...previous, activeId: chatId }));
      notification.close();
    };
  }, [streamingId, state.chats, state.activeId, state.settings.notifyReplies, setState]);

  function notify(message: string) {
    setToast({ message });
  }

  function openSettings() {
    setSidebarOpen(false);
    setSettingsOpen(true);
  }

  function askForNotifications() {
    if (!state.settings.notifyReplies) return;
    if (typeof Notification === "undefined") return;
    if (Notification.permission !== "default") return;
    void Notification.requestPermission().catch(() => undefined);
  }

  function sendMessage() {
    const note = draft.trim();
    if ((!note && files.length === 0) || streamingId) return;
    askForNotifications();

    const images = files.filter((attachment) => attachment.kind === "image");
    if (images.length > 0 && !model.vision) {
      notify(`${model.name} can’t read images. Switch to Gemini or Llama 4 Maverick.`);
      return;
    }

    const now = Date.now();
    const chatId = activeChat?.id ?? uid("chat");
    const today = dayKey();
    const context = attachmentContext(files);
    const display = note || `Attached ${files[0]?.name ?? "file"}`;
    const userMessage: Message = {
      id: uid("msg"),
      role: "user",
      content: display,
      createdAt: now,
      attachments: files.length > 0 ? attachmentMeta(files) : undefined,
    };
    const history: ChatTurn[] = [
      ...(activeChat?.messages ?? [])
        .map(({ role, content, attachments }) => ({
          role,
          content,
          attachments: attachments?.filter((attachment) => attachment.kind === "image"),
        }))
        .filter((turn) => turn.content.trim()),
      { role: "user", content: context ? `${display}\n\n${context}` : display, attachments: images },
    ];

    setState((previous) => {
      const isExisting = previous.chats.some((chat) => chat.id === chatId);
      const chats = isExisting
        ? previous.chats.map((chat) =>
            chat.id === chatId ? { ...chat, updatedAt: now, messages: [...chat.messages, userMessage] } : chat,
          )
        : [
            { id: chatId, title: truncate(display, 48), createdAt: now, updatedAt: now, messages: [userMessage] },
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
    setFiles([]);
    setSidebarOpen(false);
    void start({
      chatId,
      history,
      mode: state.prefs.mode,
      personality: state.prefs.personality,
      modelId: state.prefs.model,
      settings: state.settings,
      webSearch: state.prefs.webSearch,
    });
  }

  function newChat() {
    stop();
    setState((previous) => ({ ...previous, activeId: null }));
    setDraft("");
    setFiles([]);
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
      .map(({ role, content, attachments }) => ({
        role,
        content,
        attachments: attachments?.filter((attachment) => attachment.kind === "image"),
      }))
      .filter((turn) => turn.content.trim());
    if (!history.some((turn) => turn.role === "user")) return;

    void start({
      chatId: activeChat.id,
      history,
      mode: state.prefs.mode,
      personality: state.prefs.personality,
      modelId: state.prefs.model,
      settings: state.settings,
      webSearch: state.prefs.webSearch,
      replaceId: messageId,
    });
  }

  function exportChatById(id: string) {
    const chat = state.chats.find((item) => item.id === id);
    if (!chat) return;
    downloadFile(`${slugify(chat.title)}.md`, chatToMarkdown(chat), "text/markdown;charset=utf-8");
    notify("Transcript downloaded.");
  }

  function exportChat() {
    if (activeChat) exportChatById(activeChat.id);
  }

  function setMode(mode: Mode) {
    setState((previous) => ({ ...previous, prefs: { ...previous.prefs, mode } }));
  }

  function setModel(modelId: string) {
    if (streamingId) stop();
    setState((previous) => ({
      ...previous,
      prefs: { ...previous.prefs, model: modelId, provider: providerForModel(modelId) },
    }));
  }

  function setPersonality(personality: Personality) {
    setState((previous) => ({ ...previous, prefs: { ...previous.prefs, personality } }));
  }

  function setWebSearch(webSearch: boolean) {
    setState((previous) => ({ ...previous, prefs: { ...previous.prefs, webSearch } }));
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
        onExport={exportChatById}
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
              searchingId={searchingId}
              mode={state.prefs.mode}
              modelId={state.prefs.model}
              onRegenerate={regenerate}
              onExport={exportChat}
              onDelete={() => deleteChat(activeChat.id)}
              onNotify={notify}
            />
          ) : (
            <div className="hero-scroll">
              <Hero
                modelId={state.prefs.model}
                userName={state.settings.userName}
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
              modelId={state.prefs.model}
              onModelChange={setModel}
              personality={state.prefs.personality}
              onPersonalityChange={setPersonality}
              webSearch={state.prefs.webSearch}
              onWebSearchChange={setWebSearch}
              attachments={files}
              onAttachmentsChange={setFiles}
              onOpenSettings={openSettings}
              textareaRef={textareaRef}
            />
            <p className="foot">
              {storageOk
                ? model.provider === "gemini" && !state.settings.geminiKey
                  ? "Add your Gemini key in Settings → API keys to use this model."
                  : `${model.name} · chats stay in this browser.`
                : "This browser blocks local storage, so chats won’t be saved."}
            </p>
          </div>
        </div>
      </main>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        modelId={state.prefs.model}
        onModelChange={setModel}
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
