import type { Attachment } from "../types";
import { uid } from "./utils";

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_TEXT_BYTES = 512 * 1024;
export const MAX_TEXT_CHARS = 20_000;
export const MAX_ATTACHMENTS = 4;

const TEXT_EXTENSIONS =
  /\.(md|markdown|txt|json|jsonc|csv|tsv|ya?ml|toml|ini|log|ts|tsx|jsx?|mjs|cjs|css|scss|html?|py|rb|go|rs|java|kt|c|h|cpp|hpp|cs|php|sh|sql|xml|svg)$/i;

export function isTextFile(file: File): boolean {
  return file.type.startsWith("text/") || file.type === "application/json" || TEXT_EXTENSIONS.test(file.name);
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error(`Couldn’t read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

/** Reads one picked file into something the chat can use. */
export async function readAttachment(file: File): Promise<Attachment> {
  if (file.type.startsWith("image/")) {
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error(`${file.name} is over 4 MB. Try a smaller image.`);
    }
    const dataUrl = await readAsDataUrl(file);
    if (!dataUrl) throw new Error(`Couldn’t read ${file.name}.`);
    return {
      id: uid("att"),
      name: file.name,
      kind: "image",
      mime: file.type || "image/png",
      size: file.size,
      dataUrl,
    };
  }

  if (!isTextFile(file)) {
    throw new Error(`${file.name} isn’t supported. Add an image, code or text file.`);
  }
  if (file.size > MAX_TEXT_BYTES) {
    throw new Error(`${file.name} is over 512 KB. Try a smaller file.`);
  }

  const raw = await file.text();
  return {
    id: uid("att"),
    name: file.name,
    kind: "text",
    mime: file.type || "text/plain",
    size: file.size,
    text: raw.slice(0, MAX_TEXT_CHARS),
  };
}

/** Text files are folded into the user's message so every model can read them. */
export function attachmentContext(attachments: Attachment[]): string {
  const documents = attachments.filter((attachment) => attachment.kind === "text" && attachment.text?.trim());
  if (documents.length === 0) return "";

  const blocks = documents.map((document) => {
    const truncated = document.text && document.text.length >= MAX_TEXT_CHARS ? "\n…(truncated)" : "";
    return `<file name="${document.name}">\n${document.text}${truncated}\n</file>`;
  });

  return `${blocks.join("\n\n")}\n\nUse the attached file${documents.length === 1 ? "" : "s"} above as the primary source for this message.`;
}

/** Metadata only: what gets persisted with a message. */
export function attachmentMeta(attachments: Attachment[]): Attachment[] {
  return attachments.map(({ id, name, kind, mime, size }) => ({ id, name, kind, mime, size }));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
