import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { EXT, type AllowedMime } from "./files";

// Private storage: outside public/, served only through the authorised /api/files route.
// Default: <project>/data/uploads (git-ignored). Override with STORAGE_DIR.
export function storageRoot(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR || path.join(process.cwd(), "data", "uploads"));
}

export function saveFile(buf: Uint8Array, mime: AllowedMime): string {
  const key = `${new Date().toISOString().slice(0, 7)}/${randomBytes(16).toString("hex")}.${EXT[mime]}`;
  const full = resolveKey(key);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, buf, { flag: "wx" });
  return key;
}

export function resolveKey(key: string): string {
  if (!/^\d{4}-\d{2}\/[0-9a-f]{32}\.(jpg|png|pdf)$/.test(key)) throw new Error("invalid storage key");
  return path.join(/*turbopackIgnore: true*/ storageRoot(), key);
}

export function readFile(key: string): Buffer {
  return fs.readFileSync(resolveKey(key));
}

export function deleteFile(key: string) {
  try {
    fs.unlinkSync(resolveKey(key));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
}
