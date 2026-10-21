"use client";

import { useState } from "react";
import { createPasswordReset } from "@/app/actions/password-reset";

export function PasswordResetRequestForm() {
  const [resetUrl, setResetUrl] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  return (
    <form
      className="auth-form"
      action={async (formData) => {
        setMessage(null);
        setResetUrl(null);
        setCopyStatus(null);
        setIsPending(true);

        try {
          const result = await createPasswordReset({
            email: String(formData.get("email") ?? ""),
          });
          setResetUrl(result.resetUrl);
        } catch {
          setMessage("Unable to create this password reset.");
        } finally {
          setIsPending(false);
        }
      }}
    >
      <div className="auth-field">
        <label htmlFor="reset-email">User email</label>
        <input id="reset-email" name="email" type="email" />
      </div>
      {message ? <p className="auth-form-error">{message}</p> : null}
      <button className="auth-submit" disabled={isPending} type="submit">
        {isPending ? "Creating reset link..." : "Create reset link"}
      </button>
      {resetUrl ? (
        <div className="invite-result" role="status">
          <p>Copy this link and share it securely. It expires in 30 minutes.</p>
          <div className="invite-link-row">
            <input aria-label="Password reset link" readOnly value={resetUrl} />
            <button
              className="secondary-button"
              onClick={async () => {
                await navigator.clipboard.writeText(resetUrl);
                setCopyStatus("Copied");
              }}
              type="button"
            >
              {copyStatus ?? "Copy"}
            </button>
          </div>
        </div>
      ) : null}
    </form>
  );
}
