"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitReview } from "@/app/actions/review";

type Choice = "INTERESTED" | "DECLINED";

// "now" in the format <input type="datetime-local"> expects, in the viewer's own time zone.
function localNowValue() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const noopSubscribe = () => () => {};

export function ReviewDecisionForm({
  matchId,
  defaultChoice = null,
}: {
  matchId: string;
  defaultChoice?: Choice | null;
}) {
  const router = useRouter();
  const [choice, setChoice] = useState<Choice | null>(defaultChoice);
  const [times, setTimes] = useState(["", "", ""]);
  const [durationMin, setDurationMin] = useState(45);
  const [mode, setMode] = useState("VIDEO");
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Empty on the server, the viewer's local "now" in the browser, so they never disagree.
  const min = useSyncExternalStore(noopSubscribe, localNowValue, () => "");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!choice) {
      setError("Choose whether to interview this candidate or pass.");
      return;
    }

    let payload: unknown;
    if (choice === "DECLINED") {
      payload = { matchId, decision: "DECLINED", note };
    } else {
      const slots: string[] = [];
      for (const value of times) {
        if (!value) continue;
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) {
          setError("One of the times is not valid.");
          return;
        }
        slots.push(date.toISOString()); // converted here, in the browser's own time zone
      }
      if (slots.length === 0) {
        setError("Propose at least one time.");
        return;
      }
      payload = { matchId, decision: "INTERESTED", slots, durationMin, mode, locationOrLink: location };
    }

    startTransition(async () => {
      const result = await submitReview(payload);
      if (!result.ok) setError(result.message);
      else router.refresh();
    });
  }

  return (
    <form className="rv-form" onSubmit={submit}>
      <fieldset className="rv-choice" disabled={pending}>
        <legend className="sr-only">Your decision</legend>
        <label>
          <input type="radio" name="decision" checked={choice === "INTERESTED"} onChange={() => setChoice("INTERESTED")} />
          <span>
            <strong>Interview this candidate</strong>
            <small>Propose up to three times. HR will call the candidate and confirm one.</small>
          </span>
        </label>
        <label>
          <input type="radio" name="decision" checked={choice === "DECLINED"} onChange={() => setChoice("DECLINED")} />
          <span>
            <strong>Pass</strong>
            <small>This candidate is not a fit. HR sees your reason.</small>
          </span>
        </label>
      </fieldset>

      {choice === "INTERESTED" ? (
        <>
          <div className="ip-grid">
            {times.map((value, i) => (
              <label className="ds-field" key={i}>
                <span>{i === 0 ? "Option 1 (required)" : `Option ${i + 1} (optional)`}</span>
                <input
                  className="ds-input"
                  type="datetime-local"
                  min={min || undefined}
                  value={value}
                  onChange={(e) => setTimes((prev) => prev.map((t, j) => (j === i ? e.target.value : t)))}
                />
              </label>
            ))}
          </div>
          <div className="ip-grid">
            <label className="ds-field">
              <span>Duration (minutes)</span>
              <input
                className="ds-input"
                type="number"
                min={15}
                max={480}
                step={5}
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
              />
            </label>
            <label className="ds-field">
              <span>Format</span>
              <select className="ds-select" value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="VIDEO">Video call</option>
                <option value="ONSITE">On site</option>
                <option value="PHONE">Phone call</option>
              </select>
            </label>
            <label className="ds-field ip-wide">
              <span>Meeting link or location (not needed for phone)</span>
              <input className="ds-input" maxLength={300} value={location} onChange={(e) => setLocation(e.target.value)} />
            </label>
          </div>
        </>
      ) : null}

      {choice === "DECLINED" ? (
        <label className="ds-field">
          <span>Why are you passing?</span>
          <textarea className="ds-input" rows={4} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      ) : null}

      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {choice ? (
        <div>
          <button className="primary-button" type="submit" disabled={pending}>
            {pending ? "Saving..." : choice === "INTERESTED" ? "Send proposed times to HR" : "Pass on this candidate"}
          </button>
        </div>
      ) : null}
    </form>
  );
}