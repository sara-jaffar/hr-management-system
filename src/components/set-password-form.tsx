"use client";

import { useState } from "react";
import { setPassword } from "@/app/actions/set-password";

type SetPasswordFormProps = {
  token: string;
};

export function SetPasswordForm({ token }: SetPasswordFormProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!token) {
    return <p className="auth-form-error">This setup link is invalid or incomplete.</p>;
  }

  return (
    <form
      className="auth-form"
      action={async (formData) => {
        setMessage(null);
        const result = await setPassword({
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
        <>
          <p className="admin-description">Your password is set. You can now sign in.</p>
          <a className="auth-submit auth-submit-link" href="/login">
            Go to sign in
          </a>
        </>
      ) : (
        <>
          <div className="auth-field">
            <label htmlFor="set-password">New password</label>
            <input
              autoComplete="new-password"
              id="set-password"
              minLength={12}
              name="password"
              type="password"
            />
          </div>
          <div className="auth-field">
            <label htmlFor="confirm-password">Confirm password</label>
            <input
              autoComplete="new-password"
              id="confirm-password"
              minLength={12}
              name="confirmation"
              type="password"
            />
          </div>
          {message ? <p className="auth-form-error">{message}</p> : null}
          <button className="auth-submit" type="submit">
            Set password
          </button>
        </>
      )}
    </form>
  );
}
