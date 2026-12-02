"use client";
// SUB-01: upload or camera capture, preview, rotate/crop, reorder, retake. Edits are applied client-side
// with <canvas> right before upload; originals are sent untouched when not edited.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { fitWithin, formatBytes, JPEG_QUALITY } from "@/lib/image-size";

type Mime = "image/jpeg" | "image/png" | "application/pdf";
interface Page {
  id: string;
  blob: Blob;
  mime: Mime;
  url: string;
  rotation: 0 | 90 | 180 | 270;
  crop: { t: number; r: number; b: number; l: number }; // percent per side
  out?: { key: string; blob: Blob }; // downscaled JPEG for the current rotation/crop
}
interface Opt { id: number; label: string }
interface TopicOpt extends Opt { subject_id: number }
interface AssignmentOpt extends Opt { subject_id: number; topic_id: number | null; has_question: boolean }

export interface ScanLabels {
  [k: string]: string;
}

const ALLOWED: Mime[] = ["image/jpeg", "image/png", "application/pdf"];
const uid = () => Math.random().toString(36).slice(2);

export function ScanForm(props: {
  L: ScanLabels;
  subjects: Opt[];
  topics: TopicOpt[];
  assignments: AssignmentOpt[];
  maxPages: number;
  maxMb: number;
  studentId?: number; // admin submitting on behalf of a linked student
  isAdmin?: boolean;
  initialAssignment?: number;
}) {
  const { L } = props;
  const router = useRouter();
  const [pages, setPages] = useState<Page[]>([]);
  const [assignmentId, setAssignmentId] = useState<string>(props.initialAssignment ? String(props.initialAssignment) : "");
  const [subjectId, setSubjectId] = useState<string>("");
  const [topicId, setTopicId] = useState<string>("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [answerKey, setAnswerKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState<{ on: boolean; replaceId: string | null }>({ on: false, replaceId: null });
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cropOpen, setCropOpen] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const assignment = props.assignments.find((a) => String(a.id) === assignmentId);
  const effectiveSubject = assignment ? String(assignment.subject_id) : subjectId;

  useEffect(() => () => stopCamera(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => pages.forEach((p) => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  function addBlobs(blobs: { blob: Blob; mime: Mime }[], replaceId: string | null = null) {
    setError(null);
    const maxBytes = props.maxMb * 1024 * 1024;
    for (const b of blobs) {
      if (!ALLOWED.includes(b.mime)) return setError(L.err_unsupported_type);
      if (b.mime === "application/pdf" && b.blob.size > maxBytes) return setError(L.err_too_large);
    }
    setPages((prev) => {
      const fresh = blobs.map((b) => ({ id: uid(), blob: b.blob, mime: b.mime, url: URL.createObjectURL(b.blob), rotation: 0 as const, crop: { t: 0, r: 0, b: 0, l: 0 } }));
      if (replaceId) return prev.map((p) => (p.id === replaceId ? fresh[0] : p));
      if (prev.length + fresh.length > props.maxPages) {
        setError(L.err_too_many_pages);
        return prev;
      }
      return [...prev, ...fresh];
    });
  }

  function onFiles(list: FileList | null) {
    if (!list) return;
    addBlobs(Array.from(list).map((f) => ({ blob: f, mime: f.type as Mime })));
    if (fileRef.current) fileRef.current.value = "";
  }

  async function startCamera(replaceId: string | null = null) {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(L.camera_unavailable);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } }, audio: false });
      streamRef.current = stream;
      setCamera({ on: true, replaceId });
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch (e) {
      const name = (e as DOMException)?.name;
      setCameraError(name === "NotAllowedError" || name === "SecurityError" ? L.camera_denied : L.camera_unavailable);
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamera({ on: false, replaceId: null });
  }

  function capture() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    const replaceId = camera.replaceId;
    c.toBlob(
      (b) => {
        if (b) addBlobs([{ blob: b, mime: "image/jpeg" }], replaceId);
        if (replaceId) stopCamera();
      },
      "image/jpeg",
      0.9,
    );
  }

  const update = (id: string, fn: (p: Page) => Page) => setPages((prev) => prev.map((p) => (p.id === id ? fn(p) : p)));
  const rotate = (id: string, dir: 1 | -1) => update(id, (p) => ({ ...p, rotation: (((p.rotation + dir * 90) % 360) + 360) % 360 as Page["rotation"] }));
  const move = (i: number, dir: -1 | 1) =>
    setPages((prev) => {
      const j = i + dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const remove = (id: string) =>
    setPages((prev) => {
      const p = prev.find((x) => x.id === id);
      if (p) URL.revokeObjectURL(p.url);
      return prev.filter((x) => x.id !== id);
    });

  const editKey = (p: Page) => `${p.rotation}|${p.crop.t}|${p.crop.r}|${p.crop.b}|${p.crop.l}`;

  /** Rotate + crop + downscale (≤1600 px long edge) + JPEG 85 %. PDFs are sent as-is. */
  async function render(p: Page): Promise<Blob> {
    if (p.mime === "application/pdf") return p.blob;
    if (p.out && p.out.key === editKey(p)) return p.out.blob;
    const img = await createImageBitmap(p.blob);
    const sx = (img.width * p.crop.l) / 100;
    const sy = (img.height * p.crop.t) / 100;
    const sw = img.width * (1 - (p.crop.l + p.crop.r) / 100);
    const sh = img.height * (1 - (p.crop.t + p.crop.b) / 100);
    const swap = p.rotation === 90 || p.rotation === 270;
    const target = fitWithin(swap ? sh : sw, swap ? sw : sh);
    const c = document.createElement("canvas");
    c.width = target.width;
    c.height = target.height;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; // PNG transparency -> white paper
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingQuality = "high";
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((p.rotation * Math.PI) / 180);
    const dw = sw * target.scale, dh = sh * target.scale;
    ctx.drawImage(img, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
    img.close();
    const out = await new Promise<Blob>((res, rej) => c.toBlob((bl) => (bl ? res(bl) : rej(new Error("encode"))), "image/jpeg", JPEG_QUALITY));
    // Keep the original when it is already smaller and unedited (e.g. a tiny scan).
    const edited = p.rotation !== 0 || p.crop.t || p.crop.r || p.crop.b || p.crop.l;
    return !edited && p.mime === "image/jpeg" && p.blob.size <= out.size ? p.blob : out;
  }

  // Pre-compute the downscaled version so the tile can show "3.2 MB → 310 KB".
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const p of pages) {
        if (p.mime === "application/pdf" || (p.out && p.out.key === editKey(p))) continue;
        try {
          const blob = await render({ ...p, out: undefined });
          if (cancelled) return;
          const key = editKey(p);
          setPages((prev) => prev.map((x) => (x.id === p.id && editKey(x) === key ? { ...x, out: { key, blob } } : x)));
        } catch {
          /* preview size is best-effort */
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pages]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!pages.length) return setError(L.err_no_pages);
    if (!assignment && !subjectId) return setError(L.err_subject_required);
    setBusy(true);
    try {
      const fd = new FormData();
      if (props.studentId) fd.set("student_id", String(props.studentId));
      if (assignmentId) fd.set("assignment_id", assignmentId);
      if (!assignment) {
        fd.set("subject_id", subjectId);
        if (topicId) fd.set("topic_id", topicId);
      }
      fd.set("question_text", question);
      fd.set("student_answer_text", answer);
      if (props.isAdmin) fd.set("answer_key", answerKey);
      for (const [i, p] of pages.entries()) {
        const b = await render(p);
        if (b.size > props.maxMb * 1024 * 1024) {
          setError(L.err_too_large);
          return;
        }
        fd.append("pages", b, `page-${i + 1}.${p.mime === "application/pdf" ? "pdf" : b.type === "image/png" ? "png" : "jpg"}`);
      }
      const res = await fetch("/api/submissions", { method: "POST", body: fd });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(L[`err_${body.error}`] ?? L.err_generic);
        return;
      }
      stopCamera();
      router.push(props.isAdmin ? `/admin/review/${body.id}` : `/student/submissions/${body.id}`);
    } catch {
      setError(L.err_generic);
    } finally {
      setBusy(false);
    }
  }

  const topics = props.topics.filter((t) => String(t.subject_id) === effectiveSubject);

  return (
    <form onSubmit={submit} className="stack" style={{ maxWidth: "none" }} noValidate>
      {error && (
        <div className="flash flash-error" role="alert">
          {error}
        </div>
      )}

      <fieldset>
        <legend>{L.step_what}</legend>
        <div className="grid">
          {props.assignments.length > 0 && (
            <label>
              {L.assignment}
              <select value={assignmentId} onChange={(e) => setAssignmentId(e.target.value)}>
                <option value="">{L.adhoc}</option>
                {props.assignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!assignment && (
            <>
              <label>
                {L.subject}
                <select value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setTopicId(""); }} required>
                  <option value="">{L.choose}</option>
                  {props.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {L.topic}
                <select value={topicId} onChange={(e) => setTopicId(e.target.value)} disabled={!topics.length}>
                  <option value="">{topics.length ? L.optional : L.no_topics}</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>
        <label>
          {L.question}
          <span className="hint">{assignment?.has_question ? L.question_from_assignment : L.question_hint}</span>
          <textarea value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={4000} />
        </label>
        <label>
          {L.typed_answer}
          <span className="hint">{L.typed_answer_hint}</span>
          <input value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={2000} />
        </label>
        {props.isAdmin && !assignment && (
          <label>
            {L.answer_key}
            <span className="hint">{L.answer_key_hint}</span>
            <input value={answerKey} onChange={(e) => setAnswerKey(e.target.value)} maxLength={2000} />
          </label>
        )}
      </fieldset>

      <fieldset>
        <legend>{L.step_pages}</legend>
        <p className="muted">{L.pages_hint}</p>
        <div className="row">
          <label className="btn btn-secondary" style={{ display: "inline-flex" }}>
            {L.upload}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,application/pdf" multiple onChange={(e) => onFiles(e.target.files)} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} />
          </label>
          {!camera.on ? (
            <button type="button" className="btn btn-secondary" onClick={() => startCamera(null)}>
              {L.camera_start}
            </button>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={stopCamera}>
              {L.camera_stop}
            </button>
          )}
          <span className="muted">
            {pages.length}/{props.maxPages} · ≤ {props.maxMb} MB
          </span>
        </div>
        {cameraError && (
          <div className="flash flash-warn" role="alert">
            {cameraError}
          </div>
        )}
        {camera.on && (
          <div className="camera">
            <video ref={videoRef} playsInline muted aria-label={L.camera_preview} />
            <div className="row">
              <button type="button" className="btn" onClick={capture}>
                {camera.replaceId ? L.retake_capture : L.capture}
              </button>
            </div>
          </div>
        )}

        {pages.length > 0 && (
          <ol className="pages" aria-label={L.pages_list}>
            {pages.map((p, i) => (
              <li key={p.id} className="page-tile">
                <strong>
                  {L.page} {i + 1}
                </strong>
                <span className="muted" style={{ fontSize: "0.8rem" }}>
                  {p.mime === "application/pdf"
                    ? formatBytes(p.blob.size)
                    : p.out
                      ? `${formatBytes(p.blob.size)} → ${formatBytes(p.out.blob.size)}`
                      : `${formatBytes(p.blob.size)} · ${L.compressing}`}
                </span>
                {p.mime === "application/pdf" ? (
                  <div className="pdf">PDF</div>
                ) : (
                  <div style={{ overflow: "hidden", borderRadius: 6 }}>
                    <img
                      src={p.url}
                      alt={`${L.page} ${i + 1}`}
                      style={{
                        transform: `rotate(${p.rotation}deg)`,
                        clipPath: `inset(${p.crop.t}% ${p.crop.r}% ${p.crop.b}% ${p.crop.l}%)`,
                      }}
                    />
                  </div>
                )}
                <div className="row">
                  <button type="button" className="btn btn-ghost btn-small" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`${L.move_up} ${i + 1}`}>
                    ↑
                  </button>
                  <button type="button" className="btn btn-ghost btn-small" onClick={() => move(i, 1)} disabled={i === pages.length - 1} aria-label={`${L.move_down} ${i + 1}`}>
                    ↓
                  </button>
                  {p.mime !== "application/pdf" && (
                    <>
                      <button type="button" className="btn btn-ghost btn-small" onClick={() => rotate(p.id, -1)} aria-label={`${L.rotate_left} ${i + 1}`}>
                        ⟲
                      </button>
                      <button type="button" className="btn btn-ghost btn-small" onClick={() => rotate(p.id, 1)} aria-label={`${L.rotate_right} ${i + 1}`}>
                        ⟳
                      </button>
                      <button type="button" className="btn btn-ghost btn-small" onClick={() => setCropOpen(cropOpen === p.id ? null : p.id)} aria-expanded={cropOpen === p.id}>
                        {L.crop}
                      </button>
                    </>
                  )}
                  <button type="button" className="btn btn-ghost btn-small" onClick={() => startCamera(p.id)}>
                    {L.retake}
                  </button>
                  <button type="button" className="btn btn-ghost btn-small" onClick={() => remove(p.id)} aria-label={`${L.remove} ${i + 1}`}>
                    ✕
                  </button>
                </div>
                {cropOpen === p.id && (
                  <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
                    {(["t", "r", "b", "l"] as const).map((side) => (
                      <label key={side} style={{ fontWeight: 400 }}>
                        {L[`crop_${side}`]} ({p.crop[side]}%)
                        <input
                          type="range"
                          min={0}
                          max={40}
                          value={p.crop[side]}
                          onChange={(e) => update(p.id, (x) => ({ ...x, crop: { ...x.crop, [side]: Number(e.target.value) } }))}
                          style={{ minHeight: 0 }}
                        />
                      </label>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </fieldset>

      <div className="row">
        <button className="btn" type="submit" disabled={busy || !pages.length} aria-busy={busy}>
          {busy ? L.submitting : L.submit}
        </button>
      </div>
    </form>
  );
}
