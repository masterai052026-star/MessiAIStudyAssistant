// Cells for submission lists (admin Review, student Progress): AI score · parent score · parent graded.
import type { T } from "@/i18n/server";
import { aiCell, parentDone, type ListFacts } from "@/lib/submission-view";
import { fmtScore } from "./ui";

export function AiScoreCell({ t, f, mayShowPending }: { t: T; f: ListFacts; mayShowPending: boolean }) {
  const c = aiCell(f, mayShowPending);
  if (c.kind === "score") return <strong>{fmtScore(c.score, c.max)}</strong>;
  if (c.kind === "running") return <span className="muted">{t("sv.ai_running")}</span>;
  if (c.kind === "hidden") return <span className="muted">{t("sv.ai_hidden")}</span>;
  return <span className="muted">—</span>;
}

export function ParentScoreCell({ f }: { f: ListFacts }) {
  return f.parent_score !== null ? <strong>{fmtScore(f.parent_score, f.parent_max)}</strong> : <span className="muted">—</span>;
}

export function ParentDoneCell({ t, f }: { t: T; f: ListFacts }) {
  const done = parentDone(f);
  return <span className={`badge ${done ? "badge-accepted" : "badge-awaiting_review"}`}>{t(done ? "sv.parent_done" : "sv.parent_todo")}</span>;
}
