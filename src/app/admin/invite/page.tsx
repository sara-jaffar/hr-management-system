import { InviteUserForm } from "@/components/invite-user-form";
import { requireRole } from "@/lib/auth-authorization";

export const instant = false;

export default async function InviteUserPage() {
  await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);

  return (
    <main className="auth-page">
      <section className="auth-card admin-card" aria-labelledby="invite-heading">
        <p className="auth-eyebrow">Administration</p>
        <h1 id="invite-heading">Invite a team member</h1>
        <p className="admin-description">
          Create an account without sending email. You will receive a one-time setup link.
        </p>
        <InviteUserForm />
      </section>
    </main>
  );
}
