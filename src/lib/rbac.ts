// AUTH-01 authorization rules. Pure: callers pass the facts loaded from the DB.
export type Role = "admin" | "student";

export interface Actor {
  userId: number;
  role: Role;
  studentId: number | null; // set for student users
  linkedStudentIds: number[]; // set for admin (parent) users
}

/** Read or write access to a student's data. */
export function canAccessStudent(actor: Actor, studentId: number): boolean {
  if (actor.role === "student") return actor.studentId === studentId;
  return actor.linkedStudentIds.includes(studentId);
}

/** Admin-only areas (curriculum, review, settings, AI usage, audit). */
export function canAdminister(actor: Actor): boolean {
  return actor.role === "admin";
}
