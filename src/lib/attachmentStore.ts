import type { Attachment, ChatTurn } from "../types";

/**
 * Large attachment payloads (image data URLs, document text) live in IndexedDB
 * rather than localStorage: a single 4 MB image would use most of the ~5 MB
 * quota on its own. Only metadata travels in the saved app state; the bytes are
 * looked up here when a message is resent, edited or regenerated after a reload.
 */

const DB_NAME = "aurora-attachments";
const DB_VERSION = 1;
const STORE = "payloads";

export interface AttachmentPayload {
  dataUrl?: string;
  text?: string;
}

interface StoredPayload extends AttachmentPayload {
  id: string;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => {
      const db = request.result;
      // A database created before this feature (or by another tab) may exist at
      // the same version without our store; upgrade it rather than silently
      // failing every read and write.
      if (db.objectStoreNames.contains(STORE)) {
        resolve(db);
        return;
      }
      const nextVersion = db.version + 1;
      db.close();
      let upgrade: IDBOpenDBRequest;
      try {
        upgrade = indexedDB.open(DB_NAME, nextVersion);
      } catch {
        resolve(null);
        return;
      }
      upgrade.onupgradeneeded = () => {
        const next = upgrade.result;
        if (!next.objectStoreNames.contains(STORE)) next.createObjectStore(STORE, { keyPath: "id" });
      };
      upgrade.onsuccess = () => resolve(upgrade.result);
      upgrade.onerror = () => resolve(null);
      upgrade.onblocked = () => resolve(null);
    };
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });

  return dbPromise;
}

function write(work: (store: IDBObjectStore) => void): Promise<boolean> {
  return openDb().then(
    (db) =>
      new Promise<boolean>((resolve) => {
        if (!db) return resolve(false);
        try {
          const tx = db.transaction(STORE, "readwrite");
          work(tx.objectStore(STORE));
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch {
          resolve(false);
        }
      }),
  );
}

/** A broken or slow IndexedDB must never block a resend. */
function withTimeout<T>(promise: Promise<T>, fallback: T, ms = 1500): Promise<T> {
  return Promise.race([promise, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);
}

function readMany(ids: string[]): Promise<Map<string, AttachmentPayload>> {
  const read = openDb().then(
    (db) =>
      new Promise<Map<string, AttachmentPayload>>((resolve) => {
        const found = new Map<string, AttachmentPayload>();
        if (!db || ids.length === 0) return resolve(found);
        try {
          const tx = db.transaction(STORE, "readonly");
          const store = tx.objectStore(STORE);
          for (const id of ids) {
            const request = store.get(id) as IDBRequest<StoredPayload | undefined>;
            request.onsuccess = () => {
              const record = request.result;
              if (record) found.set(id, { dataUrl: record.dataUrl, text: record.text });
            };
          }
          tx.oncomplete = () => resolve(found);
          tx.onerror = () => resolve(found);
          tx.onabort = () => resolve(found);
        } catch {
          resolve(found);
        }
      }),
  );
  return withTimeout(read, new Map());
}

/** Keeps a message’s images and document text available after a reload. */
export async function saveAttachmentPayloads(attachments: Attachment[]): Promise<void> {
  const records: StoredPayload[] = attachments
    .filter((attachment) => attachment.dataUrl || attachment.text)
    .map((attachment) => ({
      id: attachment.id,
      dataUrl: attachment.dataUrl,
      text: attachment.text,
    }));
  if (records.length === 0) return;
  await write((store) => {
    for (const record of records) store.put(record);
  });
}

export function loadAttachmentPayloads(ids: string[]): Promise<Map<string, AttachmentPayload>> {
  return readMany(ids);
}

export async function deleteAttachmentPayloads(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await write((store) => {
    for (const id of ids) store.delete(id);
  });
}

export async function clearAttachmentPayloads(): Promise<void> {
  await write((store) => store.clear());
}

/** Fills a stored attachment’s bytes back in from a payload lookup. */
export function mergePayload(
  attachment: Attachment,
  payload: AttachmentPayload | undefined,
): Attachment {
  if (!payload) return attachment;
  return {
    ...attachment,
    dataUrl: attachment.dataUrl ?? payload.dataUrl,
    text: attachment.text ?? payload.text,
  };
}

/**
 * Rebuilds full turns (metadata + bytes) for a resend. Pure apart from the
 * injected loader, so the reload path can be tested without IndexedDB.
 */
export async function hydrateTurnsWith(
  turns: ChatTurn[],
  load: (ids: string[]) => Promise<Map<string, AttachmentPayload>>,
): Promise<ChatTurn[]> {
  const ids = turns.flatMap((turn) =>
    (turn.attachments ?? [])
      .filter((attachment) => !attachment.dataUrl && !attachment.text)
      .map((attachment) => attachment.id),
  );
  if (ids.length === 0) return turns;
  const payloads = await load([...new Set(ids)]);
  return turns.map((turn) =>
    turn.attachments && turn.attachments.length > 0
      ? {
          ...turn,
          attachments: turn.attachments.map((attachment) =>
            mergePayload(attachment, payloads.get(attachment.id)),
          ),
        }
      : turn,
  );
}

export function hydrateTurns(turns: ChatTurn[]): Promise<ChatTurn[]> {
  return hydrateTurnsWith(turns, loadAttachmentPayloads);
}
