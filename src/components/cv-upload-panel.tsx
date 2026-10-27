"use client";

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

const PACE_MS = 4500;
const MAX_BYTES = 5 * 1024 * 1024;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function CvUploadPanel({ focusJobId }: { focusJobId?: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);

  const patch = (index: number, changes: Partial<Row>) =>
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...changes } : row)));

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0 || busy) return;
    const list = Array.from(files);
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

  function ordered(matches: Match[]) {
    return [...matches].sort((a, b) => Number(b.jobId === focusJobId) - Number(a.jobId === focusJobId) || b.score - a.score);
  }

  function statusText(row: Row) {
    if (row.state === "waiting") return "Waiting";
    if (row.state === "working") return "Analyzing...";
    if (row.state === "error") return row.message ?? "Failed";
    return row.cached ? "Already analyzed" : "Done";
  }

  return (
    <section className="panel cv-upload-panel">
      <label className={`cv-upload${busy ? " is-busy" : ""}`}>
        <input ref={inputRef} type="file" accept="application/pdf" multiple disabled={busy} onChange={(e) => handleFiles(e.target.files)} />
        <strong>{busy ? `Analyzing ${finished} of ${rows.length}...` : "Upload CVs"}</strong>
        <span>PDF, up to 5MB each. Each CV is matched against all open jobs.</span>
      </label>
      <p className="upload-hint">
        Free Gemini tier: Google may use uploads to improve its models. Use sample CVs only until billing is enabled.
      </p>
      {rows.length > 0 ? (
        <ul className="upload-results">
          {rows.map((row, i) => (
            <li key={`${row.name}-${i}`}>
              <div><strong>{row.name}</strong><small className={`upload-state state-${row.state}`}>{statusText(row)}</small></div>
              {row.matches && row.matches.length > 0 ? (
                <div className="chip-row">
                  {ordered(row.matches).slice(0, 4).map((m) => (
                    <span className="chip" key={m.jobId}>{m.title} · {m.score}%</span>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}