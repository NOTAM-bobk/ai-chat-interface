import type { PersistedState } from "../types";

/** Backup payload: everything except API keys, which never leave the browser. */
export function exportData(state: PersistedState): string {
  return JSON.stringify(
    {
      app: "aurora",
      schema: state.version,
      exportedAt: new Date().toISOString(),
      chats: state.chats,
      activity: state.activity,
      prefs: state.prefs,
      settings: { ...state.settings, geminiKey: "" },
    },
    null,
    2,
  );
}

export function dataFilename(): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return `aurora-backup-${stamp}.json`;
}
