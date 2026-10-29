"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { analyzeCv } from "@/app/actions/recruitment";

type Outcome = Awaited<ReturnType<typeof analyzeCv>>;
type Match = { jobId: string; title: string; score: number };
type Row = {
  name: string;
  state: "waiting" | "working" | "done" | "error";
  message?: string;
  cached?: boolean;
  matches?: Match[];
};

const PACE_MS = 4500; // keeps batches under the free tier's requests-per-minute limit
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 20;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const STATE_TEXT: Record<Row["state"], string> = {
  waiting: "Waiting",
  working: "Analyzing",
  done: "Done",
  error: "Failed",
};

export function CvUploadPanel({ focusJobId }: { focusJobId?: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const patch = (index: number, changes: Partial<Row>) =>
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...changes } : row)));

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0 || busy) return;
    const all = Array.from(files);
    const list = all.slice(0, MAX_FILES);
    setNotice(all.length > MAX_FILES ? `Only the first ${MAX_FILES} files were used.` : null);
    setBusy(true);
    setRows(list.map((file) => ({ name: file.name, state: "waiting" })));

    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      if (file.type !== "application/pdf" || file.size > MAX_BYTES) {
        patch(i, { state: "error", message: "Only PDFs under 5MB are accepted." });
        continue;
      }

      patch(i, { state: "working" });
      const formData = new FormData();
      formData.append("cv", file);

      let result: Outcome;
      try {
        result = await analyzeCv(formData);
      } catch {
        result = { ok: false, message: "Upload failed. Check your connection." };
      }

      if (result.ok) {
        patch(i, { state: "done", cached: result.data.cached, matches: result.data.matches });
        if (!result.data.cached && i < list.length - 1) await sleep(PACE_MS);
      } else {
        patch(i, { state: "error", message: result.message });
        if (i < list.length - 1) await sleep(PACE_MS);
      }
    }

    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
    router.refresh();
  }

  const finished = rows.filter((row) => row.state === "done" || row.state === "error").length;
  const failed = rows.filter((row) => row.state === "error").length;
  const statusText =
    rows.length === 0
      ? ""
      : busy
        ? `Analyzing ${Math.min(finished + 1, rows.length)} of ${rows.length}`
        : `Finished. ${rows.length - failed} analyzed${failed ? `, ${failed} failed` : ""}.`;

  const ordered = (matches: Match[]) =>
    [...matches].sort((a, b) => Number(b.jobId === focusJobId) - Number(a.jobId === focusJobId) || b.score - a.score);

  return (
    <section className="panel cv-upload-panel" aria-labelledby="upload-heading">
      <h2 id="upload-heading" className="sr-only">Upload CVs</h2>
      <label
        className={`cv-upload${busy ? " is-busy" : ""}${dragging ? " is-dragging" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          multiple
          disabled={busy}
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <strong>{busy ? "Analyzing CVs..." : "Choose CVs or drop them here"}</strong>
        <span>PDF only, up to 5MB each and {MAX_FILES} files at a time. Each CV is matched against all open jobs.</span>
      </label>

      <p className="upload-hint">
        Free Gemini tier: Google may use uploads to improve its models. Use sample CVs only until billing is enabled.
      </p>
      {notice ? <p className="upload-hint" role="note">{notice}</p> : null}

      <p className="sr-only" role="status" aria-live="polite">{statusText}</p>
      {rows.length > 0 ? (
        <>
          <div className="upload-progress">
            <progress max={rows.length} value={finished} aria-label="Upload progress" />
            <span aria-hidden="true">{statusText}</span>
          </div>
          <ul className="upload-results">
            {rows.map((row, i) => (
              <li key={`${row.name}-${i}`}>
                <div className="upload-line">
                  <strong title={row.name}>{row.name}</strong>
                  <span className={`upload-state state-${row.state}`}>
                    {row.state === "error" ? row.message ?? STATE_TEXT.error : row.state === "done" && row.cached ? "Already analyzed" : STATE_TEXT[row.state]}
                  </span>
                </div>
                {row.matches && row.matches.length > 0 ? (
                  <ul className="chip-row" aria-label={`Matches for ${row.name}`}>
                    {ordered(row.matches).slice(0, 4).map((m) => (
                      <li key={m.jobId}>
                        <Link className="chip chip-link" href={`/recruitment/${m.jobId}`}>
                          {m.title} · {m.score}%
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}