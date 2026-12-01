// AUTH-01 isolation, SUB-01 file validation, password hashing.
import { describe, it, expect } from "vitest";
import { canAccessStudent, canAdminister } from "@/lib/rbac";
import { checkFile, sniffMime } from "@/lib/files";
import { hashPassword, verifyPassword, passwordPolicyError } from "@/lib/crypto";

describe("RBAC", () => {
  const student = { userId: 2, role: "student" as const, studentId: 10, linkedStudentIds: [] };
  const parent = { userId: 1, role: "admin" as const, studentId: null, linkedStudentIds: [10, 11] };
  const otherParent = { userId: 3, role: "admin" as const, studentId: null, linkedStudentIds: [12] };
  it("student sees only own data", () => {
    expect(canAccessStudent(student, 10)).toBe(true);
    expect(canAccessStudent(student, 11)).toBe(false);
  });
  it("parent sees only linked students", () => {
    expect(canAccessStudent(parent, 11)).toBe(true);
    expect(canAccessStudent(otherParent, 10)).toBe(false);
  });
  it("only admins administer", () => {
    expect(canAdminister(student)).toBe(false);
    expect(canAdminister(parent)).toBe(true);
  });
});

describe("file validation by magic bytes", () => {
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
  const pdf = new TextEncoder().encode("%PDF-1.7\n");
  const html = new TextEncoder().encode("<html><script>alert(1)</script>");
  it("detects allowed types", () => {
    expect(sniffMime(jpg)).toBe("image/jpeg");
    expect(sniffMime(png)).toBe("image/png");
    expect(sniffMime(pdf)).toBe("application/pdf");
  });
  it("rejects unsupported, empty and oversized files", () => {
    expect(checkFile(html, 1000)).toEqual({ ok: false, error: "unsupported_type" });
    expect(checkFile(new Uint8Array(), 1000)).toEqual({ ok: false, error: "empty" });
    expect(checkFile(jpg, 3)).toEqual({ ok: false, error: "too_large" });
  });
});

describe("password hashing", () => {
  it("verifies correct and rejects wrong passwords", () => {
    const h = hashPassword("correct horse");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("correct horse", h)).toBe(true);
    expect(verifyPassword("wrong", h)).toBe(false);
    expect(verifyPassword("x", null)).toBe(false);
  });
  it("enforces minimum length", () => expect(passwordPolicyError("short")).toBe("password_too_short"));
});
