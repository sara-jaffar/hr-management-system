"use client";

import { useState } from "react";

type Props = { to?: string | null; subject: string; body: string };

export function EmailDraftBox({ to, subject, body }: Props) {
  const [subjectText, setSubjectText] = useState(subject);
  const [bodyText, setBodyText] = useState(body);
  const [note, setNote] = useState<string | null>(null);

  async function copy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNote(`${label} copied.`);
    } catch {
      setNote("Copy failed. Select the text and copy it manually.");
    }
    setTimeout(() => setNote(null), 2500);
  }

  const mailto = `mailto:${to ?? ""}?subject=${encodeURIComponent(subjectText)}&body=${encodeURIComponent(bodyText)}`;

  return (
    <div className="ip-draft">
      <label className="ds-field">
        <span>Subject</span>
        <input className="ds-input" value={subjectText} onChange={(e) => setSubjectText(e.target.value)} />
      </label>
      <label className="ds-field">
        <span>Message (edit before sending if you like)</span>
        <textarea className="ds-input" rows={12} value={bodyText} onChange={(e) => setBodyText(e.target.value)} />
      </label>
      <div className="cv-actions">
        <button className="secondary-button" type="button" onClick={() => void copy("Message", bodyText)}>
          Copy message
        </button>
        <button className="secondary-button" type="button" onClick={() => void copy("Subject", subjectText)}>
          Copy subject
        </button>
        <a className="cv-link" href={mailto}>Open in mail app</a>
        <span className="cv-message" role="status">{note}</span>
      </div>
    </div>
  );
}