"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { rescoreAll } from "@/app/actions/recruitment";

export function RefreshMatchesButton() {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run() {
    setMessage(null);
    startTransition(async () => {
      const result = await rescoreAll();
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setMessage(`Re-scored ${result.data.jobs} job${result.data.jobs === 1 ? "" : "s"}.`);
      router.refresh();
    });
  }

  return (
    <div className="refresh-matches">
      <button className="secondary-button" type="button" disabled={pending} onClick={run}>
        {pending ? "Re-scoring..." : "Re-score all"}
      </button>
      <span role="status" className="cv-message">{message}</span>
    </div>
  );
}