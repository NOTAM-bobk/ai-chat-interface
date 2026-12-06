import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  Attachment,
  Chat,
  ChatTurn,
  Feedback,
  Message,
  Personality,
  Settings,
} from "./types";
import { modelById, providerForModel } from "./types";
import { ChatView } from "./components/ChatView";
import { Composer } from "./components/Composer";
import { Hero } from "./components/Hero";
import { Settings as SettingsDialog } from "./components/Settings";
import { Sidebar } from "./components/Sidebar";
import { Toast, type ToastData } from "./components/Toast";
import { ShareDialog } from "./components/ShareDialog";
import { SharedUnavailable, SharedView } from "./components/SharedView";
import { MenuIcon } from "./components/icons";
import { useChatStream } from "./hooks/useChatStream";
import { useMediaQuery } from "./hooks/useMediaQuery";
import { usePersistentState } from "./hooks/usePersistentState";
import { attachmentContext, attachmentMeta } from "./lib/attachments";
import { dataFilename, exportData } from "./lib/data";
import { dayKey } from "./lib/dates";
import { parseState, storageAvailable } from "./lib/storage";
import { CONTEXT_CHAR_LIMIT, historyChars } from "./lib/context";
import { SHARE_HASH, decodeShare, type SharedChat } from "./lib/share";
import { chatToMarkdown, downloadFile, slugify, truncate, uid } from "./lib/utils";

interface ToastState extends ToastData {
  deletedChat?: Chat;
  /** A one-off undo for an action that is not a chat deletion (message edits). */
  undo?: () => void;
}

export default function App() {
  const [storageWarning, setStorageWarning] = useState(false);
  const [state, setState] = usePersistentState(() => setStorageWarning(true));
  const [toast, setToast] = useState<ToastState | null>(null);
  // While an undo toast is up, other notices wait their turn instead of
  // replacing the only way to undo the edit that produced it.
  const noticeQueue = useRef<string[]>([]);
  const notify = useCallback((message: string) => {
    setToast((current) => {
      if (current && (current.undo || current.deletedChat)) {
        noticeQueue.current.push(message);
        return current;
      }
      return { message };
    });
  }, []);
  const { streamingId, searchingId, start, stop } = useChatStream(setState, notify);
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shareChatId, setShareChatId] = useState<string | null>(null);
  const [shared, setShared] = useState<{ status: "idle" | "loading" | "ready" | "invalid"; chat?: SharedChat }>({
    status: "idle",
  });
  const [storageOk] = useState(storageAvailable);
  const isMobile = useMediaQuery("(max-width: 960px)");

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const wasSidebarOpen = useRef(false);
  const previousStreamingRef = useRef<string | null>(null);
  const lastStreamChatRef = useRef<string | null>(null);

  const activeChat = useMemo(
    () => state.chats.find((chat) => chat.id === state.activeId) ?? null,
    [state.chats, state.activeId],
  );
  const model = modelById(state.prefs.model);
  const shareChat = useMemo(
    () => state.chats.find((chat) => chat.id === shareChatId) ?? null,
    [state.chats, shareChatId],
  );
  const contextChars = useMemo(
    () => historyChars((activeChat?.messages ?? []).map((message) => ({ content: message.content }))),
    [activeChat],
  );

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
    if (toast) {
      const timer = window.setTimeout(() => setToast(null), toast.deletedChat || toast.undo ? 7000 : 3200);
      return () => window.clearTimeout(timer);
    }
    const queued = noticeQueue.current.shift();
    if (queued) setToast({ message: queued });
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

    const notification = new Notification(chat?.title ?? "Reply ready", {
      body: truncate(reply.content.replace(/[#*`>]/g, ""), 120),
      tag: `aurora-${chatId}`,
    });
    notification.onclick = () => {
      window.focus();
      setState((previous) => ({ ...previous, activeId: chatId }));
      notification.close();
    };
  }, [streamingId, state.chats, state.activeId, state.settings.notifyReplies, setState]);

  // A #share= link opens a read-only transcript instead of the local app.
  useEffect(() => {
    let alive = true;

    async function readHash() {
      const hash = window.location.hash;
      if (!hash.startsWith(SHARE_HASH)) {
        if (alive) setShared({ status: "idle" });
        return;
      }
      if (alive) setShared({ status: "loading" });
      const decoded = await decodeShare(hash.slice(SHARE_HASH.length));
      if (!alive) return;
      setShared(decoded ? { status: "ready", chat: decoded } : { status: "invalid" });
    }

    void readHash();
    const onChange = () => void readHash();
    window.addEventListener("hashchange", onChange);
    return () => {
      alive = false;
      window.removeEventListener("hashchange", onChange);
    };
  }, []);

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
      notify(`${model.name} can’t read images. Switch to Puter Auto, Gemini, or Llama 4 Maverick.`);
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
        .map(({ id, role, content, attachments }) => ({
          id,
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
      const next = [...remaining].sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id ?? null;
      return {
        ...previous,
        chats: remaining,
        activeId: previous.activeId === id ? next : previous.activeId,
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

  function togglePin(id: string) {
    const chat = state.chats.find((item) => item.id === id);
    if (!chat) return;
    const pinned = !chat.pinned;
    setState((previous) => ({
      ...previous,
      chats: previous.chats.map((item) =>
        item.id === id
          ? { ...item, pinned: pinned || undefined, pinnedAt: pinned ? Date.now() : undefined }
          : item,
      ),
    }));
    notify(pinned ? "Pinned to the top of your chats." : "Unpinned.");
  }

  function openShare(id: string) {
    setSidebarOpen(false);
    setShareChatId(id);
  }

  function focusSearch() {
    setSidebarOpen(true);
    window.setTimeout(() => {
      searchRef.current?.focus();
      searchRef.current?.select();
    }, 80);
  }

  function clearShareHash() {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setShared({ status: "idle" });
  }

  function continueShared() {
    const source = shared.chat;
    if (!source) return;
    const now = Date.now();
    const chat: Chat = {
      id: uid("chat"),
      title: truncate(source.title, 120) || "Shared chat",
      createdAt: now,
      updatedAt: now,
      messages: source.messages.map((message) => ({
        id: uid("msg"),
        role: message.role,
        content: message.content,
        createdAt: message.createdAt,
      })),
    };
    setState((previous) => ({ ...previous, chats: [chat, ...previous.chats], activeId: chat.id }));
    clearShareHash();
    notify("Copied into this browser. This conversation is yours to edit.");
    window.setTimeout(() => textareaRef.current?.focus(), 80);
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
      .map(({ id, role, content, attachments }) => ({
        id,
        role,
        content,
        attachments: attachments?.filter((attachment) => attachment.kind === "image"),
      }))
      .filter((turn) => turn.content.trim());
    if (!history.some((turn) => turn.role === "user")) return;

    void start({
      chatId: activeChat.id,
      history,
      personality: state.prefs.personality,
      modelId: state.prefs.model,
      settings: state.settings,
      webSearch: state.prefs.webSearch,
      replaceId: messageId,
    });
  }

  function setFeedback(messageId: string, value: Feedback) {
    setState((previous) => ({
      ...previous,
      chats: previous.chats.map((chat) =>
        chat.messages.some((message) => message.id === messageId)
          ? {
              ...chat,
              messages: chat.messages.map((message) =>
                message.id === messageId
                  ? { ...message, feedback: message.feedback === value ? undefined : value }
                  : message,
              ),
            }
          : chat,
      ),
    }));
  }

  /**
   * Rewrite a user message and regenerate from it. Everything after it is
   * discarded only once this runs (the composer keeps the text until Save), and
   * the toast can put the old branch back.
   */
  function editMessage(messageId: string, content: string) {
    if (!activeChat) return;
    const index = activeChat.messages.findIndex((message) => message.id === messageId);
    if (index < 0) return;
    const target = activeChat.messages[index];
    if (target.role !== "user" || !content.trim()) return;

    const chatId = activeChat.id;
    const before = activeChat.messages.slice(0, index);
    const snapshot = activeChat.messages;
    const edited: Message = {
      ...target,
      content,
      createdAt: Date.now(),
      stopped: false,
      pending: false,
      error: undefined,
      sources: undefined,
      feedback: undefined,
    };

    const history: ChatTurn[] = before
      .map(({ id, role, content: text, attachments }) => ({
        id,
        role,
        content: text,
        attachments: attachments?.filter((attachment) => attachment.kind === "image"),
      }))
      .filter((turn) => turn.content.trim());
    history.push({
      role: "user",
      content,
      attachments: edited.attachments?.filter((attachment) => attachment.kind === "image"),
    });
    if (!history.some((turn) => turn.role === "user")) return;

    setState((previous) => ({
      ...previous,
      chats: previous.chats.map((chat) =>
        chat.id === chatId ? { ...chat, updatedAt: Date.now(), messages: [...before, edited] } : chat,
      ),
    }));

    setToast({
      message: "Message updated. The replies after it were replaced.",
      undo: () => {
        stop();
        setState((previous) => ({
          ...previous,
          chats: previous.chats.map((chat) =>
            chat.id === chatId ? { ...chat, messages: snapshot } : chat,
          ),
        }));
        setToast(null);
      },
    });

    void start({
      chatId,
      history,
      personality: state.prefs.personality,
      modelId: state.prefs.model,
      settings: state.settings,
      webSearch: state.prefs.webSearch,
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

  function setComputerAccess(computerAccess: boolean) {
    updateSettings({ computerAccess });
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
        notify("That file isn’t a chat backup.");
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

  const keyboardRef = useRef({ newChat, stop, sidebarOpen, streamingId, settingsOpen, focusSearch });
  keyboardRef.current = { newChat, stop, sidebarOpen, streamingId, settingsOpen, focusSearch };

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const current = keyboardRef.current;

      if (event.key === "Escape") {
        // Menus and rename fields close themselves first and stop propagation.
        if (current.settingsOpen) return;
        if (current.sidebarOpen) setSidebarOpen(false);
        else if (current.streamingId) current.stop();
        return;
      }

      const modifier = event.metaKey || event.ctrlKey;
      if (!modifier || event.altKey) return;

      // No shortcut ever fires from inside the composer or any text field.
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) return;
      }

      const key = event.key.toLowerCase();
      if (!event.shiftKey && key === "b") {
        event.preventDefault();
        setSidebarOpen((open) => !open);
        return;
      }
      if (event.shiftKey && key === "s") {
        event.preventDefault();
        current.focusSearch();
        return;
      }
      if (!event.shiftKey && key === "n") {
        event.preventDefault();
        current.newChat();
        return;
      }
      if (!event.shiftKey && key === "k") {
        event.preventDefault();
        textareaRef.current?.focus();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (shared.status === "ready" && shared.chat) {
    return <SharedView shared={shared.chat} onContinue={continueShared} onDismiss={clearShareHash} />;
  }

  if (shared.status === "invalid") {
    return <SharedUnavailable onDismiss={clearShareHash} />;
  }

  if (shared.status === "loading") {
    return <div className="shared-view" />;
  }

  return (
    <div className={`app${activeChat ? " is-chatting" : ""}`}>
      <Sidebar
        chats={state.chats}
        activeId={state.activeId}
        open={sidebarOpen}
        isMobile={isMobile}
        searchRef={searchRef}
        onSelect={selectChat}
        onNew={newChat}
        onDelete={deleteChat}
        onRename={renameChat}
        onTogglePin={togglePin}
        onShare={openShare}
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
        </header>

        <div className={`stage ${activeChat ? "stage-chat" : "stage-hero"}`}>
          {activeChat ? (
            <ChatView
              chat={activeChat}
              streamingId={streamingId}
              searchingId={searchingId}
              modelId={state.prefs.model}
              onRegenerate={regenerate}
              onEdit={editMessage}
              onFeedback={setFeedback}
              onTogglePin={() => togglePin(activeChat.id)}
              onExport={exportChat}
              onDelete={() => deleteChat(activeChat.id)}
              onNotify={notify}
            />
          ) : (
            <div className="hero-scroll">
              <Hero
                modelId={state.prefs.model}
                webSearch={state.prefs.webSearch}
                onOpenSettings={openSettings}
                onWebSearchChange={setWebSearch}
              />
            </div>
          )}

          <div className="composer-tail">
            {storageWarning ? (
              <div className="storage-warning" role="alert">
                <span>
                  <strong>This conversation wasn’t saved.</strong> The browser refused to store it — storage is full
                  or blocked. Export a copy from Settings before closing the tab.
                </span>
                <button type="button" onClick={() => setStorageWarning(false)}>
                  Dismiss
                </button>
              </div>
            ) : null}

            <Composer
              value={draft}
              onChange={setDraft}
              onSend={sendMessage}
              onStop={stop}
              onNotify={notify}
              streaming={streamingId !== null}
              modelId={state.prefs.model}
              onModelChange={setModel}
              personality={state.prefs.personality}
              onPersonalityChange={setPersonality}
              webSearch={state.prefs.webSearch}
              onWebSearchChange={setWebSearch}
              computerAccess={state.settings.computerAccess}
              onComputerAccessChange={setComputerAccess}
              attachments={files}
              onAttachmentsChange={setFiles}
              onOpenSettings={openSettings}
              textareaRef={textareaRef}
            />
            {contextChars > CONTEXT_CHAR_LIMIT * 0.7 ? (
              <p className="context-meter">
                Long conversation · <strong>{Math.round(contextChars / 1000)}k</strong> characters. Past 48k, older
                turns are left out of replies and marked in the transcript.
              </p>
            ) : null}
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

      {shareChat ? (
        <ShareDialog chat={shareChat} onClose={() => setShareChatId(null)} onNotify={notify} />
      ) : null}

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
          onUndo={toast.deletedChat ? undoDelete : toast.undo}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </div>
  );
}
