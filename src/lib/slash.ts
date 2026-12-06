/** Commands offered by the composer’s `/` menu. Every one has a real handler. */
export const SLASH_COMMANDS = [
  { id: "new", label: "New chat", hint: "Leave this conversation and start fresh" },
  { id: "clear", label: "Clear conversation", hint: "Remove the messages, keep the chat" },
  { id: "rename", label: "Rename chat", hint: "Edit this chat’s title" },
  { id: "export", label: "Export chat", hint: "Download this conversation as Markdown" },
  { id: "model", label: "Switch model", hint: "Open the model list" },
  { id: "settings", label: "Settings", hint: "Providers, appearance and data" },
  { id: "theme", label: "Toggle theme", hint: "Switch between light and dark" },
] as const;

export type SlashId = (typeof SLASH_COMMANDS)[number]["id"];

export interface SlashCommand {
  id: SlashId;
  label: string;
  hint: string;
}

/**
 * The text after `/` when the composer holds nothing but a command token.
 * A slash mid-sentence is ordinary prose and must not open the menu.
 */
export function slashQuery(value: string): string | null {
  const match = /^\/([a-z]{0,12})$/i.exec(value);
  return match ? match[1].toLowerCase() : null;
}

/** Prefix matches first, then substring matches, so `/re` finds “Rename”. */
export function matchCommands(query: string): SlashCommand[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...SLASH_COMMANDS];
  const prefix = SLASH_COMMANDS.filter((command) => command.id.startsWith(q));
  const rest = SLASH_COMMANDS.filter(
    (command) => !command.id.startsWith(q) && (command.id.includes(q) || command.label.toLowerCase().includes(q)),
  );
  return [...prefix, ...rest];
}

/** The command a picked row runs, from either a click or an Enter press. */
export function commandLabel(id: SlashId): string {
  return SLASH_COMMANDS.find((command) => command.id === id)?.label ?? id;
}
