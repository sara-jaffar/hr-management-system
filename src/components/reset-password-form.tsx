"use client";

import { useState } from "react";
import { resetPassword } from "@/app/actions/password-reset";

export function ResetPasswordForm({ token }: { token: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!token) {
    return <p className="auth-form-error">This reset link is invalid or incomplete.</p>;
  }

  return (
    <form
      className="auth-form"
      action={async (formData) => {
        setMessage(null);
        const result = await resetPassword({
          token,
          password: String(formData.get("password") ?? ""),
          confirmation: String(formData.get("confirmation") ?? ""),
        });

        if (!result.success) {
          setMessage(result.message);
          return;
        }

        setSuccess(true);
      }}
    >
      {success ? (
        <a className="auth-submit auth-submit-link" href="/login">Go to sign in</a>
      ) : (
        <>
          <div className="auth-field">
            <label htmlFor="reset-new-password">New password</label>
            <input id="reset-new-password" minLength={12} name="password" type="password" />
          </div>
          <div className="auth-field">
            <label htmlFor="reset-confirm-password">Confirm password</label>
            <input
              id="reset-confirm-password"
              minLength={12}
              name="confirmation"
              type="password"
            />
          </div>
          {message ? <p className="auth-form-error">{message}</p> : null}
          <button className="auth-submit" type="submit">Reset password</button>
        </>
      )}
    </form>
  );
}
