"use client";

import { Check } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { getEmailStatus, sendEmail, type SentInfo } from "@/app/actions/email";
import { ConfirmDialog } from "@/components/confirm-dialog";

type Props = { to?: string | null; subject: string; body: string; template: string };
type Feedback = { tone: "ok" | "error"; text: string };

function dateParts(iso: string) {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }),
    time: d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
  };
}

export function EmailDraftBox({ to, subject, body, template }: Props) {
  const [subjectText, setSubjectText] = useState(subject);
  const [bodyText, setBodyText] = useState(body);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [sent, setSent] = useState<SentInfo | null>(null);
  const [checked, setChecked] = useState(false);

  // Ask the server whether this exact email was already sent.
  useEffect(() => {
    if (!to) return;
    let active = true;
    getEmailStatus({ to, template, draftBody: body })
      .then((info) => {
        if (active) setSent(info);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setChecked(true);
      });
    return () => {
      active = false;
    };
  }, [to, template, body]);

  const checking = Boolean(to) && !checked;
  const closeConfirm = useCallback(() => setConfirming(false), []);

  async function copy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ tone: "ok", text: `${label} copied.` });
    } catch {
      setFeedback({ tone: "error", text: "Copy failed. Select the text and copy it manually." });
    }
  }

  async function confirmSend() {
    if (!to || sending) return;
    setSending(true);
    setFeedback(null);
    const result = await sendEmail({
      to,
      subject: subjectText,
      body: bodyText,
      template,
      draftBody: body,
      force: sent !== null,
    });
    setSending(false);
    setConfirming(false);

    if (result.ok) {
      setSent({ sentAt: result.sentAt, provider: result.provider, sentByName: result.sentByName });
      setFeedback({ tone: "ok", text: "Email sent." });
    } else {
      if (result.alreadySent) {
        const info = await getEmailStatus({ to, template, draftBody: body }).catch(() => null);
        if (info) setSent(info);
      }
      setFeedback({ tone: "error", text: result.message });
    }
  }

  const sentParts = sent ? dateParts(sent.sentAt) : null;

  return (
    <div className="ip-draft">
      <div className={`email-to${to ? "" : " is-missing"}`}>
        <span className="email-to-label">To</span>
        <strong>{to ?? "No email address on this CV. Add one to send, or copy the message."}</strong>
      </div>

      {sent && sentParts ? (
        <div className="email-sent" role="status">
          <span className="email-sent-icon" aria-hidden>
            <Check size={18} strokeWidth={3} />
          </span>
          <div className="email-sent-copy">
            <strong>Email sent</strong>
            <span>{sent.sentByName ? `Sent by ${sent.sentByName}` : "Sent by HR"}</span>
            {sent.provider === "console" ? (
              <span className="email-test-chip">Test mode: logged, not delivered</span>
            ) : null}
          </div>
          <div className="email-sent-date">
            <small>Sent on</small>
            <strong>{sentParts.date}</strong>
            <span>{sentParts.time}</span>
          </div>
        </div>
      ) : null}

      <label className="ds-field">
        <span>Subject</span>
        <input className="ds-input" value={subjectText} onChange={(e) => setSubjectText(e.target.value)} />
      </label>
      <label className="ds-field">
        <span>Message (edit before sending if you like)</span>
        <textarea className="ds-input" rows={12} value={bodyText} onChange={(e) => setBodyText(e.target.value)} />
      </label>

      <div className="email-actions">
        <button
          className={sent ? "secondary-button" : "primary-button"}
          type="button"
          disabled={!to || sending || checking}
          onClick={() => setConfirming(true)}
        >
          {checking ? "Checking..." : sent ? "Send again" : "Send email"}
        </button>
        <button className="secondary-button" type="button" onClick={() => void copy("Subject", subjectText)}>
          Copy subject
        </button>
        <button className="secondary-button" type="button" onClick={() => void copy("Message", bodyText)}>
          Copy message
        </button>
        {feedback ? (
          <span className={`email-feedback is-${feedback.tone}`} role="status">{feedback.text}</span>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirming}
        title={sent ? "Send this email again?" : "Send this email?"}
        confirmLabel={sent ? "Send again" : "Send email"}
        pendingLabel="Sending..."
        pending={sending}
        onConfirm={() => void confirmSend()}
        onCancel={closeConfirm}
      >
        <dl className="confirm-summary">
          <dt>To</dt>
          <dd>{to}</dd>
          <dt>Subject</dt>
          <dd>{subjectText}</dd>
        </dl>
        {sent && sentParts ? (
          <p className="confirm-note">
            This email was already sent on {sentParts.date} at {sentParts.time}. The candidate will receive it twice.
          </p>
        ) : (
          <p>The candidate will receive this message right away.</p>
        )}
      </ConfirmDialog>
    </div>
  );
}