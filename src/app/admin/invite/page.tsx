import { InviteUserForm } from "@/components/invite-user-form";
import { requirePermission, requireSession } from "@/lib/auth-authorization";

export const instant = false;

export default async function InviteUserPage() {
  await requirePermission("admin:invite");
  const session = await requireSession();

  return (
    <main className="auth-page">
      <section className="auth-card admin-card" aria-labelledby="invite-heading">
        <p className="auth-eyebrow">Administration</p>
        <h1 id="invite-heading">Invite a team member</h1>
        <p className="admin-description">
          Create an account without sending email. You will receive a one-time setup link.
        </p>
        <InviteUserForm canInviteHr={session.user.role === "SUPER_ADMIN"} />
      </section>
    </main>
  );
}
