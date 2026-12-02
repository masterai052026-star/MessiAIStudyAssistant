// Media management helpers (ADM-02). Pure: no DB access — unit-tested in tests/unit/media.test.ts.

export const MEDIA_PAGE_SIZE = 60;
export const MEDIA_MAX_DELETE = 500;

export type MediaSort = "newest" | "oldest" | "largest";
export type MediaKind = "all" | "image" | "pdf";
export type MediaShow = "live" | "deleted" | "all";

export interface MediaFilter {
  subject: number | null;
  kind: MediaKind;
  olderThanDays: number | null;
  sort: MediaSort;
  show: MediaShow;
  page: number;
}

const OLDER = [30, 90, 180, 365];

/** Parse the GET filter; anything unknown falls back to a safe default. */
export function parseFilter(sp: Record<string, string | undefined>): MediaFilter {
  const n = (v: string | undefined) => (v && /^\d{1,9}$/.test(v) ? Number(v) : null);
  const older = n(sp.older);
  return {
    subject: n(sp.subject),
    kind: sp.kind === "image" || sp.kind === "pdf" ? sp.kind : "all",
    olderThanDays: older !== null && OLDER.includes(older) ? older : null,
    sort: sp.sort === "oldest" || sp.sort === "largest" ? sp.sort : "newest",
    show: sp.show === "deleted" || sp.show === "all" ? sp.show : "live",
    page: Math.max(1, Math.min(10_000, n(sp.page) ?? 1)),
  };
}

export const OLDER_OPTIONS = OLDER;

/** WHERE clause + params for the filter (table aliases: p = submission_pages, s = submissions). Whitelisted pieces only. */
export function filterSql(f: MediaFilter, studentIds: number[]): { where: string; params: (number | number[])[]; order: string } {
  const params: (number | number[])[] = [studentIds];
  const w = ["s.student_id = ANY($1::int[])"];
  if (f.show === "live") w.push("p.deleted_at IS NULL");
  if (f.show === "deleted") w.push("p.deleted_at IS NOT NULL");
  if (f.subject !== null) {
    params.push(f.subject);
    w.push(`s.subject_id = $${params.length}`);
  }
  if (f.kind === "image") w.push("p.mime IN ('image/jpeg','image/png')");
  if (f.kind === "pdf") w.push("p.mime = 'application/pdf'");
  if (f.olderThanDays !== null) {
    params.push(f.olderThanDays);
    w.push(`p.created_at < now() - make_interval(days => $${params.length})`);
  }
  const order = f.sort === "oldest" ? "p.created_at ASC, p.id ASC" : f.sort === "largest" ? "p.size_bytes DESC, p.id DESC" : "p.created_at DESC, p.id DESC";
  return { where: w.join(" AND "), params, order };
}

/** Selected page ids from a form: positive integers, de-duplicated, capped. */
export function parseIds(values: unknown[], max = MEDIA_MAX_DELETE): number[] {
  const out = new Set<number>();
  for (const v of values) {
    const s = String(v ?? "");
    if (!/^\d{1,9}$/.test(s)) continue;
    const id = Number(s);
    if (id > 0) out.add(id);
    if (out.size >= max) break;
  }
  return [...out];
}

/** Friendly download/display name: bai-108-trang-1.jpg */
export function mediaName(submissionId: number, pageNo: number, mime: string): string {
  const ext = mime === "application/pdf" ? "pdf" : mime === "image/png" ? "png" : "jpg";
  return `bai-${submissionId}-trang-${pageNo}.${ext}`;
}

/** Submissions whose pages must not be deleted right now (a grading job may be reading them). */
export const BUSY_STATUSES = ["queued", "grading"];

/** Only same-page relative URLs are allowed as the redirect target after a delete. */
export function safeMediaBack(v: string): string {
  return /^\/admin\/media(\?[\w=&%.-]*)?$/.test(v) ? v : "/admin/media";
}
