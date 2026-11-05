"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitInterviewFeedback } from "@/app/actions/interviews";
import { RECOMMENDATION_LABEL, RECOMMENDATION_OPTIONS } from "@/lib/recruitment-labels";

export function InterviewFeedbackForm({ interviewId }: { interviewId: string }) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [recommendation, setRecommendation] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await submitInterviewFeedback({ interviewId, rating, recommendation, feedback });
      if (!result.ok) setError(result.message);
      else router.refresh();
    });
  }

  return (
    <form className="ip-form" onSubmit={submit}>
      <fieldset className="ip-rating" disabled={pending}>
        <legend>Overall rating</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n}>
            <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} />
            <span>{n}</span>
          </label>
        ))}
        <small>1 = weak, 5 = excellent</small>
      </fieldset>

      <label className="ds-field">
        <span>Recommendation</span>
        <select className="ds-select" value={recommendation} onChange={(e) => setRecommendation(e.target.value)} disabled={pending}>
          <option value="">Choose one</option>
          {RECOMMENDATION_OPTIONS.map((r) => (
            <option key={r} value={r}>{RECOMMENDATION_LABEL[r]}</option>
          ))}
        </select>
      </label>

      <label className="ds-field">
        <span>Feedback (strengths, concerns, what you tested)</span>
        <textarea className="ds-input" rows={6} maxLength={2000} value={feedback} onChange={(e) => setFeedback(e.target.value)} disabled={pending} />
      </label>

      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <button className="primary-button" type="submit" disabled={pending}>
        {pending ? "Submitting..." : "Submit feedback"}
      </button>
    </form>
  );
}