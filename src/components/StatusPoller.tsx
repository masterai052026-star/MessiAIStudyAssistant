"use client";
// GRD-02: poll job status every 2 s while grading is in flight, then refresh the server view.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const ACTIVE = new Set(["queued", "grading"]);

export function StatusPoller({ submissionId, initial, labels }: { submissionId: number; initial: string; labels: Record<string, string> }) {
  const [status, setStatus] = useState(initial);
  const router = useRouter();
  useEffect(() => {
    if (!ACTIVE.has(status)) return;
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/submissions/${submissionId}/status`, { cache: "no-store" });
        if (r.ok) {
          const j = await r.json();
          if (!stop && j.status !== status) {
            setStatus(j.status);
            router.refresh();
          }
        }
      } catch {
        /* transient network error: next tick retries */
      }
    };
    const h = setInterval(tick, 2000);
    return () => {
      stop = true;
      clearInterval(h);
    };
  }, [status, submissionId, router]);
  return (
    <p role="status" aria-live="polite" className="muted">
      {labels[status] ?? status}
      {ACTIVE.has(status) ? " …" : ""}
    </p>
  );
}
