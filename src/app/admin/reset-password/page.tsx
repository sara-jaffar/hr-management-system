import { PasswordResetRequestForm } from "@/components/password-reset-form";
import { requireRole } from "@/lib/auth-authorization";

export const instant = false;

export default async function AdminResetPasswordPage() {
  await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);

  return (
    <main className="auth-page">
      <section className="auth-card admin-card" aria-labelledby="reset-heading">
        <p className="auth-eyebrow">Administration</p>
        <h1 id="reset-heading">Reset a user password</h1>
        <p className="admin-description">
          Create a one-time reset link without sending email.
        </p>
        <PasswordResetRequestForm />
      </section>
    </main>
  );
}
