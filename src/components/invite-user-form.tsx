"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { inviteUser } from "@/app/actions/invite-user";

const inviteFormSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(100),
  email: z.string().trim().email("Enter a valid email address.").max(320),
  role: z.enum(["HR_ADMIN", "MANAGER", "EMPLOYEE"]),
});

type InviteFormValues = z.infer<typeof inviteFormSchema>;

export function InviteUserForm({ canInviteHr }: { canInviteHr: boolean }) {
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteFormValues>({
    resolver: zodResolver(inviteFormSchema),
    defaultValues: { role: "EMPLOYEE" },
  });

  const onSubmit = async (values: InviteFormValues) => {
    setServerError(null);
    setInviteUrl(null);
    setCopyStatus(null);

    try {
      const result = await inviteUser(values);
      setInviteUrl(result.inviteUrl);
      reset({ role: values.role, name: "", email: "" });
    } catch {
      setServerError("Unable to create this invitation.");
    }
  };

  const copyInvite = async () => {
    if (!inviteUrl) return;

    await navigator.clipboard.writeText(inviteUrl);
    setCopyStatus("Copied");
  };

  return (
    <form className="admin-form" onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="auth-field">
        <label htmlFor="invite-name">Full name</label>
        <input id="invite-name" autoComplete="name" {...register("name")} />
        {errors.name ? <p className="auth-field-error">{errors.name.message}</p> : null}
      </div>
      <div className="auth-field">
        <label htmlFor="invite-email">Work email</label>
        <input
          id="invite-email"
          autoComplete="email"
          inputMode="email"
          type="email"
          {...register("email")}
        />
        {errors.email ? <p className="auth-field-error">{errors.email.message}</p> : null}
      </div>
      <div className="auth-field">
        <label htmlFor="invite-role">Role</label>
        <select id="invite-role" {...register("role")}>
          <option value="EMPLOYEE">Employee</option>
          <option value="MANAGER">Manager</option>
          {canInviteHr ? <option value="HR_ADMIN">HR administrator</option> : null}
        </select>
        {errors.role ? <p className="auth-field-error">{errors.role.message}</p> : null}
      </div>
      {serverError ? (
        <p className="auth-form-error" role="alert">
          {serverError}
        </p>
      ) : null}
      <button className="auth-submit" disabled={isSubmitting} type="submit">
        {isSubmitting ? "Creating invitation..." : "Create invitation"}
      </button>
      {inviteUrl ? (
        <div className="invite-result" role="status">
          <p>Copy this link and share it with the user. It expires in 48 hours.</p>
          <div className="invite-link-row">
            <input aria-label="Invitation link" readOnly value={inviteUrl} />
            <button className="secondary-button" onClick={copyInvite} type="button">
              {copyStatus ?? "Copy"}
            </button>
          </div>
        </div>
      ) : null}
    </form>
  );
}
