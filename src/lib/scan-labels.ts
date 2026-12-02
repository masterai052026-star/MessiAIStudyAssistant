import type { T } from "@/i18n/server";
import { messages, type MsgKey } from "@/i18n/messages";

/** Collect every "scan.*" message into a flat label object for the client ScanForm. */
export function scanLabels(t: T): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of Object.keys(messages.vi) as MsgKey[]) if (k.startsWith("scan.")) out[k.slice(5)] = t(k);
  return out;
}

/** Generic: every "<prefix>.*" message as a flat label object for a client component. */
export function labelsFor(t: T, prefix: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of Object.keys(messages.vi) as MsgKey[]) if (k.startsWith(prefix + ".")) out[k.slice(prefix.length + 1)] = t(k);
  return out;
}
