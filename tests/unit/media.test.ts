// ADM-02 media management helpers (owner request 2026-12-02).
import { describe, it, expect } from "vitest";
import { parseFilter, filterSql, parseIds, mediaName, safeMediaBack } from "@/lib/media";

describe("media management", () => {
  it("parses filters with safe defaults", () => {
    expect(parseFilter({})).toEqual({ subject: null, kind: "all", olderThanDays: null, sort: "newest", show: "live", page: 1 });
    expect(parseFilter({ subject: "3", kind: "pdf", older: "90", sort: "largest", show: "deleted", page: "2" })).toEqual({
      subject: 3, kind: "pdf", olderThanDays: 90, sort: "largest", show: "deleted", page: 2,
    });
    expect(parseFilter({ subject: "1;drop", kind: "x", older: "7", sort: "evil", show: "?", page: "-1" })).toMatchObject({
      subject: null, kind: "all", olderThanDays: null, sort: "newest", show: "live", page: 1,
    });
  });
  it("builds parameterised SQL only from whitelisted pieces", () => {
    const q = filterSql(parseFilter({ subject: "5", kind: "image", older: "30", sort: "oldest" }), [1, 2]);
    expect(q.where).toBe("s.student_id = ANY($1::int[]) AND p.deleted_at IS NULL AND s.subject_id = $2 AND p.mime IN ('image/jpeg','image/png') AND p.created_at < now() - make_interval(days => $3)");
    expect(q.params).toEqual([[1, 2], 5, 30]);
    expect(q.order).toBe("p.created_at ASC, p.id ASC");
    expect(filterSql(parseFilter({ show: "all" }), [1]).where).toBe("s.student_id = ANY($1::int[])");
  });
  it("parses selected ids: integers only, unique, capped", () => {
    expect(parseIds(["3", "3", "x", "0", "-2", "1.5", 7, "12"])).toEqual([3, 7, 12]);
    expect(parseIds(["1", "2", "3"], 2)).toEqual([1, 2]);
  });
  it("names files and restricts the redirect target", () => {
    expect(mediaName(108, 1, "image/jpeg")).toBe("bai-108-trang-1.jpg");
    expect(mediaName(9, 2, "application/pdf")).toBe("bai-9-trang-2.pdf");
    expect(safeMediaBack("/admin/media?sort=largest&page=2")).toBe("/admin/media?sort=largest&page=2");
    expect(safeMediaBack("https://evil.example")).toBe("/admin/media");
    expect(safeMediaBack("/admin/media/../settings")).toBe("/admin/media");
    expect(safeMediaBack("/\\evil.com")).toBe("/admin/media");
  });
});
