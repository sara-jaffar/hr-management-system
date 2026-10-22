"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { changePassword, logout } from "@/app/actions/account";

export function LogoutButton() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogout = async () => {
    setIsPending(true);
    setError(null);
    try {
      await logout();
      router.replace("/login");
      router.refresh();
    } catch {
      setIsPending(false);
      setError("Sign out failed. Please try again.");
    }
  };

  return (
    <>
      <button
        aria-label="Sign out of your account"
        disabled={isPending}
        onClick={handleLogout}
        type="button"
      >
        {isPending ? "Signing out..." : "Sign out"}
      </button>
      {error ? <p className="account-action-error" role="alert">{error}</p> : null}
    </>
  );
}

export function ChangePasswordForm() {
  const [message, setMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  return (
    <form
      className="auth-form"
      action={async (formData) => {
        setMessage(null);
        setSuccess(false);
        const result = await changePassword({
          currentPassword: String(formData.get("currentPassword") ?? ""),
          newPassword: String(formData.get("newPassword") ?? ""),
          confirmation: String(formData.get("confirmation") ?? ""),
        });

        if (!result.success) {
          setMessage(result.message);
          return;
        }

        setSuccess(true);
      }}
    >
      <div className="auth-field">
        <label htmlFor="current-password">Current password</label>
        <input id="current-password" name="currentPassword" type="password" />
      </div>
      <div className="auth-field">
        <label htmlFor="new-password">New password</label>
        <input id="new-password" minLength={12} name="newPassword" type="password" />
      </div>
      <div className="auth-field">
        <label htmlFor="confirm-new-password">Confirm new password</label>
        <input
          id="confirm-new-password"
          minLength={12}
          name="confirmation"
          type="password"
        />
      </div>
      {message ? <p className="auth-form-error">{message}</p> : null}
      {success ? <p className="auth-success">Password changed successfully.</p> : null}
      <button className="auth-submit" type="submit">
        Change password
      </button>
    </form>
  );
}
