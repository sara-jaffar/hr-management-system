import { ChangePasswordForm, LogoutButton } from "@/components/account-actions";
import { requireRole } from "@/lib/auth-authorization";

export const instant = false;

export default async function AccountPasswordPage() {
  await requireRole(["SUPER_ADMIN", "HR_ADMIN", "MANAGER", "EMPLOYEE"]);

  return (
    <main className="auth-page">
      <section className="auth-card admin-card" aria-labelledby="password-heading">
        <p className="auth-eyebrow">Account security</p>
        <h1 id="password-heading">Change your password</h1>
        <ChangePasswordForm />
        <div className="account-logout">
          <LogoutButton />
        </div>
      </section>
    </main>
  );
}
