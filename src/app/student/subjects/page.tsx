import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { all } from "@/lib/db";
import { gradeOfStudent, subjectsForGrade, activeTopicsForGrade, topicMastery } from "@/lib/queries";
import { Empty } from "@/components/ui";

export default async function SubjectsPage() {
  const u = await requireUser("student");
  const { t, locale } = await getT();
  const gradeId = (await gradeOfStudent(u.studentId!))!;
  const subjects = await subjectsForGrade(gradeId);
  const topics = await activeTopicsForGrade(gradeId);
  const mastery = new Map((await topicMastery(u.studentId!)).map((m) => [m.topic_id, m]));
  const resources = await all<{ topic_id: number; title: string; url: string | null }>(
    "SELECT r.topic_id, r.title, r.url FROM resources r WHERE r.topic_id = ANY($1::int[]) ORDER BY r.id",
    [topics.map((x) => x.id)],
  );
  return (
    <>
      <h1>{t("nav.subjects")}</h1>
      <div className="grid">
        {subjects.map((s) => {
          const ts = topics.filter((x) => x.subject_id === s.id);
          return (
            <section key={s.id} className="card">
              <h2 style={{ marginTop: 0 }}>{nameOf(s, locale)}</h2>
              {ts.length === 0 ? (
                <Empty>{t("subjects.no_topics")}</Empty>
              ) : (
                <ul className="tree">
                  {ts.map((x) => {
                    const m = mastery.get(x.id);
                    return (
                      <li key={x.id} style={{ marginLeft: x.parent_id ? "1rem" : 0 }}>
                        {nameOf(x, locale)}{" "}
                        <span className="muted">
                          {m ? t("subjects.mastery", { pct: m.avg_pct, n: m.evidence }) : t("subjects.no_evidence")}
                        </span>
                        {resources
                          .filter((r) => r.topic_id === x.id)
                          .map((r, i) => (
                            <div key={i} className="muted">
                              ↳ {r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}
                            </div>
                          ))}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
