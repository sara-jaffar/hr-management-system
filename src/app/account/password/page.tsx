import { ChangePasswordForm, LogoutButton } from "@/components/account-actions";
import { requirePermission } from "@/lib/auth-authorization";

export const instant = false;

export default async function AccountPasswordPage() {
  await requirePermission("account:password-change");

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
