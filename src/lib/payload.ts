// Decoding what the file-content operation returns (bytes, base64, text, envelopes).

function decodeBase64Utf8(b64: string): string {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** A text file's content from any shape the file-content operation returns. */
export function payloadText(raw: unknown): string {
  if (raw instanceof ArrayBuffer) return payloadText(new Uint8Array(raw));
  if (ArrayBuffer.isView(raw)) return new TextDecoder().decode(new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength));
  if (raw && typeof raw === "object") {
    const env = raw as Record<string, unknown>;
    return typeof env.$content === "string" ? payloadText(env.$content) : "";
  }
  if (typeof raw !== "string") return "";
  const text = raw.replace(/^\uFEFF/, "");
  const compact = text.trim();
  // Plain text has spaces or punctuation; base64 never does.
  if (compact.length >= 8 && /^[A-Za-z0-9+/]+={0,2}$/.test(compact)) {
    try {
      return decodeBase64Utf8(compact).replace(/^\uFEFF/, "");
    } catch {
      return text;
    }
  }
  return text;
}

// The file-content operation returns raw bytes (Uint8Array) for a file served
// as application/octet-stream, which is how OneDrive serves a .json file. It
// can also hand back JSON text, base64 text, a { $content } envelope, or an
// already-parsed object. Anything else is an error.
export function parseJsonPayload(raw: unknown): unknown {
  if (raw instanceof ArrayBuffer) return parseJsonPayload(new Uint8Array(raw));
  if (ArrayBuffer.isView(raw)) {
    const bytes = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
    return parseJsonPayload(new TextDecoder().decode(bytes));
  }
  if (raw && typeof raw === "object") {
    const env = raw as Record<string, unknown>;
    if (typeof env.$content === "string") return parseJsonPayload(env.$content);
    return raw;
  }
  if (typeof raw !== "string") throw new Error("Roster file returned an unsupported format.");
  const text = raw.replace(/^\uFEFF/, "").trim();
  if (text.startsWith("{")) return JSON.parse(text);
  const decoded = decodeBase64Utf8(text).replace(/^\uFEFF/, "").trim();
  return JSON.parse(decoded);
}
