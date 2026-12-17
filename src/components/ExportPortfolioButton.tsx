"use client";

import { useEffect, useState } from "react";
import type { ExportProgress } from "@/pdf/exportPortfolio";
import styles from "./ExportPortfolioButton.module.css";

type Status =
  | { kind: "idle" }
  | { kind: "working"; label: string; fraction: number }
  | { kind: "done"; label: string }
  | { kind: "failed" };

function describe(progress: ExportProgress): { label: string; fraction: number } {
  switch (progress.phase) {
    case "content":
      return { label: "Preparing", fraction: 0.02 };
    case "images":
      return {
        label: `Images ${progress.done} / ${progress.total}`,
        // Images are most of the wait; the last stretch is left for layout.
        fraction: 0.05 + 0.8 * (progress.total > 0 ? progress.done / progress.total : 1),
      };
    case "composing":
      return { label: "Composing PDF", fraction: 0.92 };
  }
}

/**
 * The owner's "Export PDF" control, bottom right on every public page.
 *
 * Those pages are static, so they can't know who is looking; this asks the
 * server once per page load and draws nothing for anyone but the owner.
 * The button is only the invitation — the data it exports is guarded by its
 * own check in /api/admin/portfolio.
 */
export default function ExportPortfolioButton() {
  const [admin, setAdmin] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/session", { cache: "no-store" })
      .then((res) => (res.ok && res.headers.get("content-type")?.includes("application/json") ? res.json() : null))
      .then((body: { admin?: boolean } | null) => {
        if (alive) setAdmin(body?.admin === true);
      })
      .catch(() => {
        // Offline or mid-deploy: no button is the right failure.
      });
    return () => {
      alive = false;
    };
  }, []);

  // Let a finished or failed run settle back to the resting label.
  useEffect(() => {
    if (status.kind !== "done" && status.kind !== "failed") return;
    const timer = window.setTimeout(() => setStatus({ kind: "idle" }), 6000);
    return () => window.clearTimeout(timer);
  }, [status]);

  if (!admin) return null;

  const working = status.kind === "working";

  const run = async () => {
    if (working) return;
    setStatus({ kind: "working", label: "Preparing", fraction: 0 });
    try {
      // react-pdf and the document layout load here, on demand.
      const { exportPortfolio } = await import("@/pdf/exportPortfolio");
      const { missingImages } = await exportPortfolio((progress) =>
        setStatus({ kind: "working", ...describe(progress) })
      );
      setStatus({
        kind: "done",
        label:
          missingImages > 0 ? `Saved · ${missingImages} image${missingImages === 1 ? "" : "s"} missing` : "Saved",
      });
    } catch (error) {
      console.error("Portfolio export failed", error);
      setStatus({ kind: "failed" });
    }
  };

  const label =
    status.kind === "working" || status.kind === "done"
      ? status.label
      : status.kind === "failed"
        ? "Export failed · Retry"
        : "Export PDF";

  return (
    <button
      type="button"
      className={styles.button}
      data-state={status.kind}
      onClick={run}
      aria-busy={working}
      aria-disabled={working}
      title="Download the whole portfolio as a PDF"
    >
      <svg className={styles.icon} viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
        <path d="M8 2v8.5 M4.5 7.5 8 11l3.5-3.5 M2.5 13.5h11" fill="none" stroke="currentColor" strokeWidth="1.1" />
      </svg>
      <span className={styles.label} aria-live="polite">
        {label}
      </span>
      {working && (
        <span className={styles.progress} aria-hidden="true" style={{ transform: `scaleX(${status.fraction})` }} />
      )}
    </button>
  );
}
