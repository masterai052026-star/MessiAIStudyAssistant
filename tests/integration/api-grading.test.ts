// Integration (ADR-0005, AI-02): full API grading pipeline against the real DB and a LOCAL MOCK Anthropic server.
// No real API key, no network, no cost. Synthetic rows only; everything created is deleted; provider row restored.
// Skips automatically if DATABASE_URL is missing or real jobs are queued (never touches the owner's queue).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import type { AddressInfo } from "node:net";

for (const line of fs.existsSync(".env") ? fs.readFileSync(".env", "utf8").split(/\r?\n/) : []) {
  const m = /^([A-Z_]+)=(.*)$/.exec(line);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}

const hasDb = !!process.env.DATABASE_URL;
let server: http.Server;
let requests: { headers: http.IncomingHttpHeaders; body: Record<string, unknown> }[] = [];
let reply: (body: Record<string, unknown>) => { status: number; json: unknown } = () => ({ status: 500, json: {} });

const okMessage = (score: number | null) => ({
  status: 200,
  json: {
    id: "msg_mock", type: "message", role: "assistant", model: "claude-sonnet-5-5", stop_reason: "end_turn", stop_details: null,
    content: [{ type: "text", text: JSON.stringify({ score, extracted_answer: "3/4", steps: [{ description: "Quy đồng", correct: true, evidence: "page 1" }, { description: "Rút gọn", correct: false, evidence: null }], error_type: "rút gọn", explanation: "Gần đúng rồi!", suggested_exercise: "1/3 + 1/6 = ?", evidence_page: 1 }) }],
    usage: { input_tokens: 3000, output_tokens: 1000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  },
});

describe.skipIf(!hasDb)("API grading pipeline (mock Anthropic)", () => {
  // Lazy imports so the module-level pool picks up DATABASE_URL loaded above.
  let db: typeof import("@/lib/db");
  let grading: typeof import("@/lib/grading");
  const created = { users: [] as number[], providerBackup: null as Record<string, unknown> | null, files: [] as string[], queuedBefore: 0, visibility: null as string | null };
  let studentId = 0, subjectId = 0, providerId = 0;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        const body = raw ? JSON.parse(raw) : {};
        requests.push({ headers: req.headers, body });
        const r = reply(body);
        res.writeHead(r.status, { "content-type": "application/json", "request-id": "req_mock_1" });
        res.end(JSON.stringify(r.json));
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    process.env.ANTHROPIC_API_KEY = "sk-test-mock";

    db = await import("@/lib/db");
    grading = await import("@/lib/grading");
    created.queuedBefore = (await db.one<{ n: number }>("SELECT COUNT(*)::int n FROM grading_jobs WHERE status IN ('queued','running')"))!.n;
    if (created.queuedBefore > 0) return;

    const p = (await db.one<Record<string, unknown>>("SELECT * FROM ai_providers WHERE api_type='anthropic' ORDER BY id LIMIT 1"))!;
    created.providerBackup = p;
    created.visibility = (await db.one<{ value: string }>("SELECT value FROM settings WHERE key='ai_result_visibility'"))?.value ?? null;
    providerId = p.id as number;
    await db.exec("UPDATE ai_providers SET enabled=true, child_data_approved=true, model='claude-sonnet-5-5', input_price_per_mtok=2, output_price_per_mtok=10, monthly_cost_limit=4, daily_cost_limit=1, per_student_daily_calls=2, max_pages_per_call=6, max_output_tokens=8000 WHERE id=$1", [providerId]);

    const grade = (await db.one<{ id: number }>("SELECT id FROM grades WHERE code='G5'"))!.id;
    subjectId = (await db.one<{ id: number }>("SELECT id FROM subjects WHERE code='MATH' AND grade_id=$1", [grade]))!.id;
    const u = (await db.one<{ id: number }>("INSERT INTO users (username, display_name, role) VALUES ('zz_it_kid','ZZ Kid','student') RETURNING id"))!;
    created.users.push(u.id);
    studentId = (await db.one<{ id: number }>("INSERT INTO students (user_id, grade_id) VALUES ($1,$2) RETURNING id", [u.id, grade]))!.id;
  });

  afterAll(async () => {
    server?.close();
    if (!db) return;
    if (created.users.length) await db.exec("DELETE FROM users WHERE id = ANY($1::int[])", [created.users]);
    await db.exec("DELETE FROM ai_usage WHERE provider_id=$1 AND student_id IS NULL AND submission_id IS NULL AND model IS NOT NULL AND created_at > now() - interval '10 minutes'", [providerId]);
    const b = created.providerBackup;
    if (b) {
      await db.exec(
        "UPDATE ai_providers SET enabled=$2, child_data_approved=$3, model=$4, input_price_per_mtok=$5, output_price_per_mtok=$6, monthly_cost_limit=$7, daily_cost_limit=$8, per_student_daily_calls=$9, max_pages_per_call=$10, max_output_tokens=$11 WHERE id=$1",
        [b.id, b.enabled, b.child_data_approved, b.model, b.input_price_per_mtok, b.output_price_per_mtok, b.monthly_cost_limit, b.daily_cost_limit, b.per_student_daily_calls, b.max_pages_per_call, b.max_output_tokens] as never,
      );
    }
    if (created.visibility === null) await db.exec("DELETE FROM settings WHERE key='ai_result_visibility'");
    else await db.exec("UPDATE settings SET value=$1 WHERE key='ai_result_visibility'", [created.visibility]);
    for (const k of created.files) try { fs.unlinkSync(path.join(process.cwd(), "data", "uploads", k)); } catch { /* ignore */ }
    await db.pool().end();
  });

  async function makeSubmission(answerKey: string | null) {
    const { saveFile } = await import("@/lib/storage");
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    const key = saveFile(png, "image/png");
    created.files.push(key);
    const s = (await db.one<{ id: number }>("INSERT INTO submissions (student_id, subject_id, question_text, answer_key, status) VALUES ($1,$2,'1/2 + 1/4 = ?',$3,'queued') RETURNING id", [studentId, subjectId, answerKey]))!;
    await db.exec("INSERT INTO submission_pages (submission_id, page_no, storage_key, mime, size_bytes) VALUES ($1,1,$2,'image/png',$3)", [s.id, key, png.length]);
    await db.exec("INSERT INTO grading_jobs (submission_id, idempotency_key, status, mode) VALUES ($1,$2,'queued','api')", [s.id, `it:${s.id}`]);
    return s.id;
  }

  it("grades via the API, settles the measured cost, stores a pending AI result", async () => {
    if (created.queuedBefore > 0) return; // owner's jobs pending: do not run the worker
    requests = [];
    reply = () => okMessage(8);
    const sid = await makeSubmission("3/4");
    expect(await grading.processOne()).toBe(true);

    expect(requests).toHaveLength(1);
    const req = requests[0];
    // SDK 1.x sends the key as a Bearer token.
    expect(req.headers["x-api-key"] ?? req.headers["authorization"]).toMatch(/sk-test-mock/);
    expect(String(req.headers["anthropic-beta"])).toContain("server-side-fallback-2026-07-01");
    expect(req.body.model).toBe("claude-sonnet-5-5");
    expect(req.body.fallbacks).toBe("default");
    expect((req.body.output_config as { format: { type: string } }).format.type).toBe("json_schema");
    const content = (req.body.messages as { content: { type: string }[] }[])[0].content;
    expect(content.map((c) => c.type)).toEqual(["image", "text"]);
    expect(JSON.stringify(req.body)).not.toContain("ZZ Kid"); // no personal data sent

    const r = await db.one<{ source: string; status: string; score: number; provisional: boolean }>("SELECT source, status, score, provisional FROM grading_results WHERE submission_id=$1", [sid]);
    expect(r).toMatchObject({ source: "ai", status: "pending_review", score: 8, provisional: false });
    const u = await db.one<{ status: string; outcome: string; input_tokens: number; output_tokens: number; cost: number; model: string }>(
      "SELECT status, outcome, input_tokens, output_tokens, cost::float AS cost, model FROM ai_usage WHERE submission_id=$1", [sid]);
    expect(u).toMatchObject({ status: "settled", outcome: "ok", input_tokens: 3000, output_tokens: 1000, model: "claude-sonnet-5-5" });
    expect(u!.cost).toBeCloseTo((3000 * 2 + 1000 * 10) / 1e6, 6); // $0.016
    expect((await db.one<{ status: string }>("SELECT status FROM submissions WHERE id=$1", [sid]))!.status).toBe("awaiting_review");
  });

  it("refusal / invalid output -> no score invented, handed to the parent", async () => {
    if (created.queuedBefore > 0) return;
    reply = () => ({ status: 200, json: { ...okMessage(null).json, content: [{ type: "text", text: "not json" }] } });
    const sid = await makeSubmission(null);
    await grading.processOne();
    expect(await db.one("SELECT 1 FROM grading_results WHERE submission_id=$1", [sid])).toBeUndefined();
    const j = await db.one<{ status: string; error: string }>("SELECT status, error FROM grading_jobs WHERE submission_id=$1", [sid]);
    expect(j!.error).toContain("schema_");
    expect((await db.one<{ outcome: string }>("SELECT outcome FROM ai_usage WHERE submission_id=$1", [sid]))!.outcome).toBe("invalid_output");
  });

  it("per-student daily limit (2) blocks the 3rd call without calling the API", async () => {
    if (created.queuedBefore > 0) return;
    requests = [];
    reply = () => okMessage(5);
    const sid = await makeSubmission("3/4");
    await grading.processOne();
    expect(requests).toHaveLength(0);
    const j = await db.one<{ status: string; error: string }>("SELECT status, error FROM grading_jobs WHERE submission_id=$1", [sid]);
    expect(j).toMatchObject({ status: "failed", error: "student_daily_limit" });
    expect((await db.one<{ status: string }>("SELECT status FROM submissions WHERE id=$1", [sid]))!.status).toBe("awaiting_review");
  });

  it("mode B (auto_accept): AI result accepted at once, audited, parent can still override", async () => {
    if (created.queuedBefore > 0) return;
    await db.exec("UPDATE ai_providers SET per_student_daily_calls=0 WHERE id=$1", [providerId]);
    await db.exec("INSERT INTO settings (key, value) VALUES ('ai_result_visibility','auto_accept') ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value");
    reply = () => okMessage(9);
    const sid = await makeSubmission("3/4");
    await grading.processOne();
    const r = await db.one<{ status: string; source: string; reason: string; reviewer_id: number | null; score: number }>("SELECT status, source, reason, reviewer_id, score FROM grading_results WHERE submission_id=$1", [sid]);
    expect(r).toMatchObject({ status: "accepted", source: "ai", reason: "auto_accept", reviewer_id: null, score: 9 });
    expect((await db.one<{ status: string }>("SELECT status FROM submissions WHERE id=$1", [sid]))!.status).toBe("accepted");
    expect((await db.one<{ status: string }>("SELECT status FROM grading_jobs WHERE submission_id=$1", [sid]))!.status).toBe("done");
    // unreadable work is never auto-accepted
    reply = () => okMessage(null);
    const sid2 = await makeSubmission("3/4");
    await grading.processOne();
    expect((await db.one<{ status: string }>("SELECT status FROM grading_results WHERE submission_id=$1", [sid2]))!.status).toBe("pending_review");
    expect((await db.one<{ status: string }>("SELECT status FROM submissions WHERE id=$1", [sid2]))!.status).toBe("awaiting_review");
    await db.exec("UPDATE settings SET value='parent_first' WHERE key='ai_result_visibility'");
  });

  it("ADM-02: a submission whose page files were deleted goes to the parent without any API call", async () => {
    if (created.queuedBefore > 0) return;
    requests = [];
    reply = () => okMessage(8);
    const sid = await makeSubmission("3/4");
    await db.exec("UPDATE submission_pages SET storage_key=NULL, deleted_at=now() WHERE submission_id=$1", [sid]);
    await grading.processOne();
    expect(requests.length).toBe(0);
    expect((await db.one<{ error: string }>("SELECT error FROM grading_jobs WHERE submission_id=$1", [sid]))!.error).toBe("files_deleted");
    expect((await db.one<{ status: string }>("SELECT status FROM submissions WHERE id=$1", [sid]))!.status).toBe("awaiting_review");
    // the DB refuses a page that is neither stored nor marked deleted
    await expect(db.exec("UPDATE submission_pages SET deleted_at=NULL WHERE submission_id=$1", [sid])).rejects.toThrow();
  });

  it("monthly budget exhausted -> stopped before any call", async () => {
    if (created.queuedBefore > 0) return;
    await db.exec("UPDATE ai_providers SET per_student_daily_calls=0, monthly_cost_limit=0.01 WHERE id=$1", [providerId]);
    requests = [];
    const sid = await makeSubmission("3/4");
    await grading.processOne();
    expect(requests).toHaveLength(0);
    const j = await db.one<{ error: string }>("SELECT error FROM grading_jobs WHERE submission_id=$1", [sid]);
    expect(j!.error).toMatch(/budget_|daily_budget_reached/);
  });
});
