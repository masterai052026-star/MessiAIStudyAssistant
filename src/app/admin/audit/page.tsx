import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { all } from "@/lib/db";
import { Empty, fmtDateTime } from "@/components/ui";

const PAGE = 100;

/** ADM-01: read-only audit trail (newest first, paged). */
export default async function AuditPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  await requireUser("admin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const before = Number(sp.before) || null;
  const rows = await all<{ id: number; action: string; entity: string | null; entity_id: string | null; detail: unknown; created_at: Date; actor: string | null }>(
    `SELECT a.id, a.action, a.entity, a.entity_id, a.detail, a.created_at, u.display_name AS actor
     FROM audit_log a LEFT JOIN users u ON u.id=a.actor_id WHERE ($1::bigint IS NULL OR a.id < $1) ORDER BY a.id DESC LIMIT ${PAGE}`,
    [before],
  );
  return (
    <>
      <h1>{t("nav.audit")}</h1>
      {rows.length === 0 ? (
        <Empty>{t("audit.empty")}</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("common.date")}</th>
                <th>{t("audit.actor")}</th>
                <th>{t("audit.action")}</th>
                <th>{t("audit.entity")}</th>
                <th>{t("audit.detail")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtDateTime(r.created_at, locale)}</td>
                  <td>{r.actor ?? t("audit.system")}</td>
                  <td>
                    <code>{r.action}</code>
                  </td>
                  <td>{r.entity ? `${r.entity} #${r.entity_id ?? ""}` : "—"}</td>
                  <td>
                    <code style={{ fontSize: "0.8rem", overflowWrap: "anywhere" }}>{r.detail ? JSON.stringify(r.detail) : ""}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length === PAGE && (
        <p>
          <Link href={`/admin/audit?before=${rows[rows.length - 1].id}`}>{t("audit.older")}</Link>
        </p>
      )}
    </>
  );
}
