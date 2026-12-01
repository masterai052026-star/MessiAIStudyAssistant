import type { T } from "@/i18n/server";
import type { StudentInfo } from "@/lib/queries";

/** GET form so the selected student is in the URL (?student=id). Works without JavaScript. */
export function StudentPicker({ t, students, selected, action }: { t: T; students: StudentInfo[]; selected: number | null; action: string }) {
  if (students.length <= 1) return null;
  return (
    <form method="get" action={action} className="inline" style={{ marginBottom: "1rem" }}>
      <label>
        {t("field.student")}
        <select name="student" defaultValue={selected ?? undefined}>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.display_name}
            </option>
          ))}
        </select>
      </label>
      <button className="btn btn-secondary" type="submit">
        {t("common.show")}
      </button>
    </form>
  );
}
