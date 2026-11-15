"use client";

import { useState } from "react";
import { sendEmail } from "@/app/actions/email";

type Props = { to?: string | null; subject: string; body: string; template: string };

export function EmailDraftBox({ to, subject, body, template }: Props) {
  const [subjectText, setSubjectText] = useState(subject);
  const [bodyText, setBodyText] = useState(body);
  const [note, setNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  function flash(message: string) {
    setNote(message);
    setTimeout(() => setNote(null), 4000);
  }

  async function copy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      flash(`${label} copied.`);
    } catch {
      flash("Copy failed. Select the text and copy it manually.");
    }
  }

  async function send() {
    if (!to) return;
    if (!window.confirm(`Send this email to ${to}?`)) return;
    setSending(true);
    const result = await sendEmail({ to, subject: subjectText, body: bodyText, template });
    setSending(false);
    flash(result.ok ? `Sent to ${to}.` : result.message);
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
        <button className="primary-button" type="button" disabled={!to || sending} onClick={() => void send()}>
          {sending ? "Sending..." : "Send email"}
        </button>
        <button className="secondary-button" type="button" onClick={() => void copy("Message", bodyText)}>Copy message</button>
        <button className="secondary-button" type="button" onClick={() => void copy("Subject", subjectText)}>Copy subject</button>
        <a className="cv-link" href={mailto}>Open in mail app</a>
        <span className="cv-message" role="status">{note}</span>
      </div>
    </div>
  );
}