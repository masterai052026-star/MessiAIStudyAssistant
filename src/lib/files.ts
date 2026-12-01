// SUB-01 file validation by content (magic bytes), not by client-declared type or extension.
export type AllowedMime = "image/jpeg" | "image/png" | "application/pdf";

export function sniffMime(buf: Uint8Array): AllowedMime | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) return "image/png";
  if (buf.length >= 5 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46 && buf[4] === 0x2d) return "application/pdf";
  return null;
}

export const EXT: Record<AllowedMime, string> = { "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" };

export type FileCheck = { ok: true; mime: AllowedMime } | { ok: false; error: "unsupported_type" | "too_large" | "empty" };

export function checkFile(buf: Uint8Array, maxBytes: number): FileCheck {
  if (buf.length === 0) return { ok: false, error: "empty" };
  if (buf.length > maxBytes) return { ok: false, error: "too_large" };
  const mime = sniffMime(buf);
  return mime ? { ok: true, mime } : { ok: false, error: "unsupported_type" };
}
