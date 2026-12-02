// How AI grading results reach the student (owner request 2026-12-02, ADR-0005 amendment).
//  parent_first  (C, default): student sees nothing until the parent accepts.
//  show_pending  (A): student sees the AI draft at once, labelled "not reviewed by parent"; it counts only after acceptance.
//  auto_accept   (B): the AI result is accepted automatically (counts at once); the parent can still override.
import { getSetting } from "./db";

export const VISIBILITY_SETTING = "ai_result_visibility";
export const VISIBILITY_MODES = ["show_pending", "auto_accept", "parent_first"] as const;
export type Visibility = (typeof VISIBILITY_MODES)[number];

export const toVisibility = (v: string | null | undefined): Visibility =>
  (VISIBILITY_MODES as readonly string[]).includes(v ?? "") ? (v as Visibility) : "parent_first";

export async function getVisibility(): Promise<Visibility> {
  return toVisibility(await getSetting(VISIBILITY_SETTING, "parent_first"));
}

/** Only real AI results with a score may be auto-accepted; anything unreadable always goes to the parent. */
export function shouldAutoAccept(v: Visibility, source: string, score: number | null): boolean {
  return v === "auto_accept" && source === "ai" && score !== null;
}

/** Whether the student may see a still-pending AI draft. */
export function studentSeesPending(v: Visibility): boolean {
  return v === "show_pending";
}
