"use client";

import { useState } from "react";
import { MODE_LABEL, INTERVIEW_STATUS_CLASS, INTERVIEW_STATUS_LABEL } from "@/lib/recruitment-labels";
import type { InterviewMode, InterviewStatus } from "@/generated/prisma/enums";

type Props = {
  scheduledAt: string;
  status: InterviewStatus;
  interviewerName: string;
  mode: InterviewMode;
  durationMin: number;
  locationOrLink: string | null;
  interviewHref?: string;
};

export function InterviewDetailsDialog({
  scheduledAt,
  status,
  interviewerName,
  mode,
  durationMin,
  locationOrLink,
  interviewHref,
}: Props) {
  const [open, setOpen] = useState(false);
  const when = new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(scheduledAt));

  return (
    <>
      <div className="candidate-interview-summary">
        <span className={`status-pill ${INTERVIEW_STATUS_CLASS[status]}`}>
          {INTERVIEW_STATUS_LABEL[status]}
        </span>
        <button className="interview-details-button" type="button" onClick={() => setOpen(true)}>
          View interview details
        </button>
      </div>

      {open ? (
        <div className="dpt-overlay" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}>
          <div className="dpt-modal interview-details-modal" role="dialog" aria-modal="true" aria-labelledby="interview-details-title">
            <div className="dpt-modal-head">
              <div>
                <h2 id="interview-details-title">Interview details</h2>
                <p>{when}</p>
              </div>
              <button type="button" className="dpt-close" aria-label="Close interview details" onClick={() => setOpen(false)}>
                ×
              </button>
            </div>
            <dl className="interview-details-list">
              <div><dt>Status</dt><dd><span className={`status-pill ${INTERVIEW_STATUS_CLASS[status]}`}>{INTERVIEW_STATUS_LABEL[status]}</span></dd></div>
              <div><dt>Interviewer</dt><dd>{interviewerName}</dd></div>
              <div><dt>Format</dt><dd>{MODE_LABEL[mode]} · {durationMin} minutes</dd></div>
              {locationOrLink ? <div><dt>Location or link</dt><dd>{locationOrLink}</dd></div> : null}
            </dl>
            {interviewHref ? (
              <div className="dpt-form-actions">
                <a className="primary-button" href={interviewHref}>Open interview</a>
                <button className="secondary-button" type="button" onClick={() => setOpen(false)}>Close</button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
