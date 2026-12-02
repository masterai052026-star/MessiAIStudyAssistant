import fs from "node:fs";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { all, one } from "@/lib/db";
import { storageRoot } from "@/lib/storage";
import { formatBytes } from "@/lib/image-size";
import { parseFilter, filterSql, mediaName, MEDIA_PAGE_SIZE, OLDER_OPTIONS, BUSY_STATUSES } from "@/lib/media";
import { Flash, Stat, Empty, StatusBadge, fmtDateTime } from "@/components/ui";
import { ConfirmSubmit, SelectAll } from "@/components/MediaControls";
import { deleteMediaAction } from "@/app/actions/admin";

export const dynamic = "force-dynamic";

interface Row {
  id: number; submission_id: number; page_no: number; mime: string; size_bytes: number; created_at: Date; deleted_at: Date | null;
  status: string; student: string; subject_vi: string; subject_en: string;
}

function diskSpace(): { free: number; total: number } | null {
  try {
    const dir = storageRoot();
    fs.mkdirSync(dir, { recursive: true });
    const s = fs.statfsSync(dir);
    return { free: s.bavail * s.bsize, total: s.blocks * s.bsize };
  } catch {
    return null;
  }
}

/** ADM-02 Media management: view uploaded pages, their size and upload date; delete files to free disk space. */
export default async function MediaPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const u = await requireUser("admin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const f = parseFilter(sp);
  const students = u.linkedStudentIds;
  const q = filterSql(f, students);

  const [totals, match, rows, subjects] = await Promise.all([
    one<{ live_n: number; live_bytes: number; del_n: number; del_bytes: number }>(
      `SELECT COUNT(*) FILTER (WHERE p.deleted_at IS NULL)::int AS live_n, COALESCE(SUM(p.size_bytes) FILTER (WHERE p.deleted_at IS NULL),0)::float AS live_bytes,
              COUNT(*) FILTER (WHERE p.deleted_at IS NOT NULL)::int AS del_n, COALESCE(SUM(p.size_bytes) FILTER (WHERE p.deleted_at IS NOT NULL),0)::float AS del_bytes
       FROM submission_pages p JOIN submissions s ON s.id=p.submission_id WHERE s.student_id = ANY($1::int[])`,
      [students],
    ),
    one<{ n: number; bytes: number }>(
      `SELECT COUNT(*)::int AS n, COALESCE(SUM(p.size_bytes),0)::float AS bytes FROM submission_pages p JOIN submissions s ON s.id=p.submission_id WHERE ${q.where}`,
      q.params,
    ),
    all<Row>(
      `SELECT p.id, p.submission_id, p.page_no, p.mime, p.size_bytes, p.created_at, p.deleted_at, s.status,
              us.display_name AS student, sj.name_vi AS subject_vi, sj.name_en AS subject_en
       FROM submission_pages p JOIN submissions s ON s.id=p.submission_id
       JOIN students st ON st.id=s.student_id JOIN users us ON us.id=st.user_id
       JOIN subjects sj ON sj.id=s.subject_id
       WHERE ${q.where} ORDER BY ${q.order} LIMIT ${MEDIA_PAGE_SIZE} OFFSET ${(f.page - 1) * MEDIA_PAGE_SIZE}`,
      q.params,
    ),
    all<{ id: number; name_vi: string; name_en: string }>(
      "SELECT DISTINCT sj.id, sj.name_vi, sj.name_en FROM subjects sj JOIN students st ON st.grade_id=sj.grade_id WHERE st.id = ANY($1::int[]) ORDER BY sj.id",
      [students],
    ),
  ]);
  const disk = diskSpace();
  const pages = Math.max(1, Math.ceil((match?.n ?? 0) / MEDIA_PAGE_SIZE));
  const qs = (over: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    const cur: Record<string, string | number | null> = { subject: f.subject, kind: f.kind === "all" ? null : f.kind, older: f.olderThanDays, sort: f.sort === "newest" ? null : f.sort, show: f.show === "live" ? null : f.show, page: f.page === 1 ? null : f.page, ...over };
    for (const [k, v] of Object.entries(cur)) if (v !== null && v !== undefined && v !== "") p.set(k, String(v));
    const s = p.toString();
    return `/admin/media${s ? `?${s}` : ""}`;
  };
  const back = qs({});
  const multiStudent = students.length > 1;

  return (
    <>
      <div className="page-head">
        <h1>{t("nav.media")}</h1>
        <p>{t("media.intro")}</p>
      </div>
      <Flash t={t} sp={sp} />

      <div className="stats">
        <Stat label={t("media.stat_files")} value={totals?.live_n ?? 0} />
        <Stat label={t("media.stat_size")} value={formatBytes(totals?.live_bytes ?? 0)} />
        <Stat label={t("media.stat_freed")} value={formatBytes(totals?.del_bytes ?? 0)} hint={t("media.stat_freed_hint", { n: totals?.del_n ?? 0 })} />
        {disk && <Stat label={t("media.stat_disk")} value={formatBytes(disk.free)} hint={t("media.stat_disk_hint", { total: formatBytes(disk.total) })} />}
      </div>

      <form method="get" action="/admin/media" className="card media-filters">
        <label>
          {t("media.filter_subject")}
          <select name="subject" defaultValue={f.subject ?? ""}>
            <option value="">{t("media.filter_all_subjects")}</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {locale === "en" ? s.name_en : s.name_vi}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("media.filter_kind")}
          <select name="kind" defaultValue={f.kind}>
            <option value="all">{t("media.kind_all")}</option>
            <option value="image">{t("media.kind_image")}</option>
            <option value="pdf">{t("media.kind_pdf")}</option>
          </select>
        </label>
        <label>
          {t("media.filter_older")}
          <select name="older" defaultValue={f.olderThanDays ?? ""}>
            <option value="">{t("media.older_any")}</option>
            {OLDER_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {t("media.older_n", { n: d })}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("media.filter_sort")}
          <select name="sort" defaultValue={f.sort}>
            <option value="newest">{t("media.sort_newest")}</option>
            <option value="oldest">{t("media.sort_oldest")}</option>
            <option value="largest">{t("media.sort_largest")}</option>
          </select>
        </label>
        <label>
          {t("media.filter_show")}
          <select name="show" defaultValue={f.show}>
            <option value="live">{t("media.show_live")}</option>
            <option value="deleted">{t("media.show_deleted")}</option>
            <option value="all">{t("media.show_all")}</option>
          </select>
        </label>
        <button className="btn btn-secondary" type="submit">
          {t("common.show")}
        </button>
      </form>

      <p className="muted small">
        {t("media.matching", { n: match?.n ?? 0, size: formatBytes(match?.bytes ?? 0) })} · {t("media.no_video")}
      </p>

      {rows.length === 0 ? (
        <Empty>{t("media.empty")}</Empty>
      ) : (
        <form id="media-form" action={deleteMediaAction}>
          <input type="hidden" name="back" value={back} />
          <div className="media-bar">
            <SelectAll label={t("media.select_all")} formId="media-form" />
            <ConfirmSubmit className="btn btn-danger" message={t("media.confirm_bulk")}>
              {t("media.delete_selected")}
            </ConfirmSubmit>
          </div>
          <ul className="media-grid">
            {rows.map((r) => {
              const busy = BUSY_STATUSES.includes(r.status);
              const live = r.deleted_at === null;
              const name = mediaName(r.submission_id, r.page_no, r.mime);
              return (
                <li key={r.id} className={`media-card${live ? "" : " is-deleted"}`}>
                  <div className="media-thumb">
                    {!live ? (
                      <span className="media-deleted-tile">{t("media.file_deleted")}</span>
                    ) : r.mime === "application/pdf" ? (
                      <a href={`/api/files/${r.id}`} target="_blank" rel="noopener" className="pdf">
                        PDF
                      </a>
                    ) : (
                      <a href={`/api/files/${r.id}`} target="_blank" rel="noopener">
                        <img src={`/api/files/${r.id}`} alt={name} loading="lazy" />
                      </a>
                    )}
                  </div>
                  <div className="media-meta">
                    <label className="check media-name">
                      <input type="checkbox" name="ids" value={r.id} disabled={!live || busy} aria-label={name} />
                      <strong title={name}>{name}</strong>
                    </label>
                    <dl>
                      <dt>{t("media.col_size")}</dt>
                      <dd>{formatBytes(r.size_bytes)}</dd>
                      <dt>{t("media.col_date")}</dt>
                      <dd>{fmtDateTime(r.created_at, locale)}</dd>
                      <dt>{t("media.col_sub")}</dt>
                      <dd>
                        <Link href={`/admin/review/${r.submission_id}`}>#{r.submission_id}</Link> · {t("media.page_n", { n: r.page_no })} · {locale === "en" ? r.subject_en : r.subject_vi}
                        {multiStudent && ` · ${r.student}`}
                      </dd>
                    </dl>
                    <div className="spread">
                      <StatusBadge t={t} status={r.status} />
                      {live && !busy && (
                        <ConfirmSubmit className="btn btn-ghost btn-small media-del" name="only" value={String(r.id)} message={t("media.confirm_one")}>
                          {t("media.delete_one")}
                        </ConfirmSubmit>
                      )}
                    </div>
                    {busy && live && <p className="muted small">{t("media.busy")}</p>}
                    {!live && <p className="muted small">{t("media.deleted_on", { date: fmtDateTime(r.deleted_at, locale) })}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        </form>
      )}

      {pages > 1 && (
        <nav className="spread" aria-label={t("media.page_of", { page: f.page, pages })} style={{ marginTop: "1rem" }}>
          {f.page > 1 ? <Link href={qs({ page: f.page - 1 })}>{t("media.prev")}</Link> : <span />}
          <span className="muted">{t("media.page_of", { page: f.page, pages })}</span>
          {f.page < pages ? <Link href={qs({ page: f.page + 1 })}>{t("media.next")}</Link> : <span />}
        </nav>
      )}
    </>
  );
}
