"use client";

import { useState } from "react";

type SetPasswordFormProps = {
  token: string;
};

export function SetPasswordForm({ token }: SetPasswordFormProps) {
  const [message, setMessage] = useState<string | null>(null);

  if (!token) {
    return <p className="auth-form-error">This setup link is invalid or incomplete.</p>;
  }

  return (
    <div className="auth-form">
      <p className="admin-description">
        Password setup will be enabled after the invitation is verified.
      </p>
      {message ? <p className="auth-form-error">{message}</p> : null}
      <button
        className="auth-submit"
        onClick={() => setMessage("This invitation is ready for verification.")}
        type="button"
      >
        Continue
      </button>
    </div>
  );
}
