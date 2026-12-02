"use client";
// ADR-0004: Gemini blocks iframes (X-Frame-Options: DENY), so the Gemini app opens in a separate window docked to
// the right half of the screen; the prompt starts with "/<skill>" (or "@<skill>"). The app itself sends nothing to Google.
import { useState } from "react";
import { Icon } from "./Icon";
import { GEMINI_APP_URL } from "@/lib/gemini";
import { logStudentGeminiOpenAction } from "@/app/actions/student";

interface PageRef { id: number; page_no: number; mime: string }

export function GeminiPanel({ submissionId, skillCall, prompt, pages, L }: {
  submissionId: number;
  skillCall: string | null; // e.g. "/cham-bai-lop5"
  prompt: string;
  pages: PageRef[];
  L: Record<string, string>;
}) {
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  function openGemini() {
    // window.open must run synchronously inside the click handler or popup blockers stop it.
    const w = Math.max(480, Math.round(window.screen.availWidth / 2));
    const left = window.screen.availWidth - w;
    const win = window.open(GEMINI_APP_URL, "slai-gemini", `popup=yes,width=${w},height=${window.screen.availHeight},left=${left},top=0`);
    if (!win) {
      setMsg({ kind: "error", text: L.popup_blocked });
      return;
    }
    win.focus();
    void logStudentGeminiOpenAction(submissionId).catch(() => {});
    setMsg({ kind: "ok", text: L.opened });
  }

  async function copyText(text: string, okText: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMsg({ kind: "ok", text: okText });
    } catch {
      setMsg({ kind: "error", text: L.copy_failed });
    }
  }

  /** Copy a page image as PNG (the only image type browsers put on the clipboard), ready to paste into Gemini. */
  async function copyImage(p: PageRef) {
    try {
      const blob = await (await fetch(`/api/files/${p.id}`)).blob();
      const bmp = await createImageBitmap(blob);
      const c = document.createElement("canvas");
      c.width = bmp.width;
      c.height = bmp.height;
      c.getContext("2d")!.drawImage(bmp, 0, 0);
      const png = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      setMsg({ kind: "ok", text: `${L.image_copied} ${p.page_no}` });
    } catch {
      setMsg({ kind: "error", text: L.copy_failed });
    }
  }

  return (
    <div>
      <ol className="steps">
        <li>
          <button type="button" className="btn" onClick={openGemini}>
            <Icon name="spark" size={16} />
            {L.open_gemini}
          </button>
          <div className="muted">{L.open_hint}</div>
        </li>
        <li>
          <span>{L.step_images}</span>
          <div className="row" style={{ marginTop: "0.4rem" }}>
            {pages.map((p) =>
              p.mime === "application/pdf" ? (
                <a key={p.id} className="btn btn-secondary btn-small" href={`/api/files/${p.id}`} download={`trang-${p.page_no}.pdf`}>
                  {L.download_pdf} {p.page_no}
                </a>
              ) : (
                <button key={p.id} type="button" className="btn btn-secondary btn-small" onClick={() => copyImage(p)}>
                  {L.copy_image} {p.page_no}
                </button>
              ),
            )}
          </div>
        </li>
        <li>
          <button type="button" className="btn btn-secondary" onClick={() => copyText(prompt, L.prompt_copied)}>
            {L.copy_prompt}
          </button>
          {skillCall && (
            <div className="muted" style={{ marginTop: "0.3rem" }}>
              {L.skill_note} <code>{skillCall}</code>
            </div>
          )}
          <details style={{ marginTop: "0.4rem" }}>
            <summary className="muted">{L.show_prompt}</summary>
            <pre className="pre" style={{ fontSize: "0.82rem" }}>{prompt}</pre>
          </details>
        </li>
        <li>{L.step_paste}</li>
      </ol>
      {msg && (
        <p className={`flash ${msg.kind === "ok" ? "flash-ok" : "flash-error"}`} role="status" aria-live="polite" style={{ marginTop: "0.75rem" }}>
          {msg.text}
        </p>
      )}
    </div>
  );
}
