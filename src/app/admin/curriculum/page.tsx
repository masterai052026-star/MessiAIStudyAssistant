import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { all } from "@/lib/db";
import { Flash, Empty, StatusBadge } from "@/components/ui";
import {
  addGradeAction, addSubjectAction, addVersionAction, setVersionStatusAction,
  addTopicAction, deleteTopicAction, addResourceAction, addRubricAction,
} from "@/app/actions/admin";

interface V { id: number; name: string; status: string }
interface Tp { id: number; parent_id: number | null; name_vi: string; name_en: string; sort: number }

export default async function CurriculumPage({ searchParams }: { searchParams: Promise<{ grade?: string; subject?: string; version?: string; ok?: string; error?: string }> }) {
  await requireUser("admin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const grades = await all<{ id: number; code: string; name_vi: string; name_en: string }>("SELECT id, code, name_vi, name_en FROM grades ORDER BY sort, id");
  const gradeId = grades.find((g) => String(g.id) === sp.grade)?.id ?? grades[0]?.id;
  const subjects = gradeId ? await all<{ id: number; code: string; name_vi: string; name_en: string }>("SELECT id, code, name_vi, name_en FROM subjects WHERE grade_id=$1 ORDER BY id", [gradeId]) : [];
  const subjectId = subjects.find((s) => String(s.id) === sp.subject)?.id ?? subjects[0]?.id;
  const versions = subjectId ? await all<V>("SELECT id, name, status FROM curriculum_versions WHERE subject_id=$1 ORDER BY id DESC", [subjectId]) : [];
  const version = versions.find((v) => String(v.id) === sp.version) ?? versions.find((v) => v.status === "active") ?? versions[0];
  const topics = version ? await all<Tp>("SELECT id, parent_id, name_vi, name_en, sort FROM topics WHERE curriculum_version_id=$1 ORDER BY sort, id", [version.id]) : [];
  const resources = topics.length ? await all<{ id: number; topic_id: number; title: string; url: string | null }>("SELECT id, topic_id, title, url FROM resources WHERE topic_id = ANY($1::int[]) ORDER BY id", [topics.map((x) => x.id)]) : [];
  const rubrics = subjectId ? await all<{ id: number; name: string; max_score: number; criteria: { name: string; points: number }[] }>("SELECT id, name, max_score, criteria FROM rubrics WHERE subject_id=$1 ORDER BY id", [subjectId]) : [];
  const here = `/admin/curriculum?grade=${gradeId ?? ""}&subject=${subjectId ?? ""}${version ? `&version=${version.id}` : ""}`;

  const renderTree = (parent: number | null, depth = 0): React.ReactNode => {
    const kids = topics.filter((x) => x.parent_id === parent);
    if (!kids.length) return null;
    return (
      <ul className="tree">
        {kids.map((x) => (
          <li key={x.id}>
            <div className="row">
              <span>{nameOf(x, locale)}</span>
              <span className="muted">({locale === "en" ? x.name_vi : x.name_en})</span>
              <form action={deleteTopicAction}>
                <input type="hidden" name="topic_id" value={x.id} />
                <input type="hidden" name="back" value={here} />
                <button className="btn btn-ghost btn-small" type="submit" aria-label={`${t("common.delete")} ${nameOf(x, locale)}`}>
                  ✕
                </button>
              </form>
            </div>
            {resources
              .filter((r) => r.topic_id === x.id)
              .map((r) => (
                <div key={r.id} className="muted">
                  ↳ {r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}
                </div>
              ))}
            {depth < 4 && renderTree(x.id, depth + 1)}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <>
      <h1>{t("nav.curriculum")}</h1>
      <Flash t={t} sp={sp} />
      <nav aria-label={t("field.grade")} className="row" style={{ marginBottom: "0.5rem" }}>
        {grades.map((g) => (
          <Link key={g.id} href={`/admin/curriculum?grade=${g.id}`} className={`btn btn-small ${g.id === gradeId ? "" : "btn-ghost"}`} aria-current={g.id === gradeId ? "page" : undefined}>
            {nameOf(g, locale)}
          </Link>
        ))}
      </nav>
      <nav aria-label={t("field.subject")} className="row" style={{ marginBottom: "1rem" }}>
        {subjects.map((s) => (
          <Link key={s.id} href={`/admin/curriculum?grade=${gradeId}&subject=${s.id}`} className={`btn btn-small ${s.id === subjectId ? "btn-secondary" : "btn-ghost"}`} aria-current={s.id === subjectId ? "page" : undefined}>
            {nameOf(s, locale)}
          </Link>
        ))}
      </nav>

      {subjectId && (
        <div className="grid">
          <section className="card">
            <h2 style={{ marginTop: 0 }}>{t("curriculum.versions")}</h2>
            {versions.length === 0 && <Empty>{t("curriculum.no_versions")}</Empty>}
            <ul>
              {versions.map((v) => (
                <li key={v.id} className="row">
                  <Link href={`/admin/curriculum?grade=${gradeId}&subject=${subjectId}&version=${v.id}`}>{v.name}</Link>
                  <StatusBadge t={t} status={`cv_${v.status}`} />
                  {v.status !== "active" && (
                    <form action={setVersionStatusAction}>
                      <input type="hidden" name="version_id" value={v.id} />
                      <input type="hidden" name="status" value="active" />
                      <input type="hidden" name="back" value={here} />
                      <button className="btn btn-ghost btn-small" type="submit">
                        {t("curriculum.activate")}
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
            <form action={addVersionAction} className="inline">
              <input type="hidden" name="subject_id" value={subjectId} />
              <input type="hidden" name="back" value={here} />
              <label>
                {t("curriculum.version_name")}
                <span className="hint">{t("curriculum.version_hint")}</span>
                <input name="name" required maxLength={120} />
              </label>
              <button className="btn btn-secondary" type="submit">
                {t("common.add")}
              </button>
            </form>
          </section>

          <section className="card">
            <h2 style={{ marginTop: 0 }}>{t("curriculum.rubrics")}</h2>
            {rubrics.length === 0 && <Empty>{t("curriculum.no_rubrics")}</Empty>}
            <ul>
              {rubrics.map((r) => (
                <li key={r.id}>
                  <strong>{r.name}</strong> ({t("curriculum.max", { n: r.max_score })}): {r.criteria.map((c) => `${c.name} ${c.points}`).join(" · ")}
                </li>
              ))}
            </ul>
            <form action={addRubricAction} className="stack">
              <input type="hidden" name="subject_id" value={subjectId} />
              <input type="hidden" name="back" value={here} />
              <label>
                {t("curriculum.rubric_name")}
                <input name="name" required maxLength={120} />
              </label>
              <label>
                {t("curriculum.criteria")}
                <span className="hint">{t("curriculum.criteria_hint")}</span>
                <textarea name="criteria" required placeholder={"Đúng phép tính | 4\nLập luận đầy đủ | 4\nTrình bày | 2"} />
              </label>
              <button className="btn btn-secondary" type="submit">
                {t("common.add")}
              </button>
            </form>
          </section>
        </div>
      )}

      {version && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>
            {t("curriculum.topics")} — {version.name}
          </h2>
          {topics.length === 0 ? <Empty>{t("subjects.no_topics")}</Empty> : renderTree(null)}
          <div className="grid" style={{ marginTop: "1rem" }}>
            <form action={addTopicAction} className="stack">
              <h3>{t("curriculum.add_topic")}</h3>
              <input type="hidden" name="version_id" value={version.id} />
              <input type="hidden" name="back" value={here} />
              <label>
                {t("field.name_vi")}
                <input name="name_vi" required maxLength={200} lang="vi" />
              </label>
              <label>
                {t("field.name_en")}
                <input name="name_en" required maxLength={200} lang="en" />
              </label>
              <label>
                {t("curriculum.parent_topic")}
                <select name="parent_id">
                  <option value="">{t("curriculum.top_level")}</option>
                  {topics.map((x) => (
                    <option key={x.id} value={x.id}>
                      {nameOf(x, locale)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("curriculum.sort")}
                <input name="sort" type="number" defaultValue={topics.length + 1} />
              </label>
              <button className="btn btn-secondary" type="submit">
                {t("common.add")}
              </button>
            </form>
            {topics.length > 0 && (
              <form action={addResourceAction} className="stack">
                <h3>{t("curriculum.add_resource")}</h3>
                <input type="hidden" name="back" value={here} />
                <label>
                  {t("field.topic")}
                  <select name="topic_id" required>
                    {topics.map((x) => (
                      <option key={x.id} value={x.id}>
                        {nameOf(x, locale)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("field.title")}
                  <input name="title" required maxLength={200} />
                </label>
                <label>
                  URL
                  <input name="url" type="url" placeholder="https://" />
                </label>
                <label>
                  {t("field.note")}
                  <input name="note" maxLength={500} />
                </label>
                <button className="btn btn-secondary" type="submit">
                  {t("common.add")}
                </button>
              </form>
            )}
          </div>
        </section>
      )}

      <details className="card">
        <summary>{t("curriculum.manage_grades")}</summary>
        <div className="grid" style={{ marginTop: "1rem" }}>
          <form action={addGradeAction} className="stack">
            <h3>{t("curriculum.add_grade")}</h3>
            <label>
              {t("field.code")}
              <input name="code" required pattern="[A-Za-z0-9_\-]{1,20}" placeholder="G6" />
            </label>
            <label>
              {t("field.name_vi")}
              <input name="name_vi" required />
            </label>
            <label>
              {t("field.name_en")}
              <input name="name_en" required />
            </label>
            <label>
              {t("curriculum.sort")}
              <input name="sort" type="number" defaultValue={0} />
            </label>
            <button className="btn btn-secondary" type="submit">
              {t("common.add")}
            </button>
          </form>
          {gradeId && (
            <form action={addSubjectAction} className="stack">
              <h3>{t("curriculum.add_subject")}</h3>
              <input type="hidden" name="grade_id" value={gradeId} />
              <label>
                {t("field.code")}
                <input name="code" required pattern="[A-Za-z0-9_\-]{1,20}" placeholder="ART" />
              </label>
              <label>
                {t("field.name_vi")}
                <input name="name_vi" required />
              </label>
              <label>
                {t("field.name_en")}
                <input name="name_en" required />
              </label>
              <button className="btn btn-secondary" type="submit">
                {t("common.add")}
              </button>
            </form>
          )}
        </div>
      </details>
    </>
  );
}
