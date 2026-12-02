// Serves a submission page from private storage after an authorisation check (SUB-01, AUTH-01).
import { currentUser } from "@/lib/auth";
import { canAccessStudent } from "@/lib/rbac";
import { one } from "@/lib/db";
import { readFile } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return new Response("unauthenticated", { status: 401 });
  const pageId = Number((await ctx.params).id);
  if (!Number.isInteger(pageId)) return new Response("not found", { status: 404 });
  const p = await one<{ storage_key: string | null; mime: string; student_id: number }>(
    "SELECT p.storage_key, p.mime, s.student_id FROM submission_pages p JOIN submissions s ON s.id=p.submission_id WHERE p.id=$1",
    [pageId],
  );
  // Same 404 for "missing" and "not yours" to avoid leaking existence.
  if (!p || !canAccessStudent(u, p.student_id)) return new Response("not found", { status: 404 });
  if (!p.storage_key) return new Response("deleted", { status: 410, headers: { "Cache-Control": "no-store" } });
  let body: Buffer;
  try {
    body = readFile(p.storage_key);
  } catch {
    return new Response("not found", { status: 404 });
  }
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": p.mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      // Images get a locked-down CSP; PDFs need the browser's built-in viewer, so they rely on nosniff + validated magic bytes.
      ...(p.mime === "application/pdf" ? {} : { "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" }),
      "Content-Disposition": "inline",
    },
  });
}
