import { redirect } from "next/navigation";
import { requireSession, type UserRole } from "@/lib/auth-authorization";

export const instant = false;

const rolePathByRole: Record<UserRole, string> = {
  SUPER_ADMIN: "super-admin",
  HR_ADMIN: "hr-admin",
  MANAGER: "manager",
  EMPLOYEE: "employee",
};

const roleLabel: Record<UserRole, string> = {
  SUPER_ADMIN: "Super administrator",
  HR_ADMIN: "HR administrator",
  MANAGER: "Manager",
  EMPLOYEE: "Employee",
};

type DashboardRolePageProps = {
  params: Promise<{ role: string }>;
};

export default async function RoleDashboardPage({ params }: DashboardRolePageProps) {
  const session = await requireSession();
  const { role } = await params;
  const expectedPath = rolePathByRole[session.user.role];

  if (role !== expectedPath) {
    redirect(`/dashboard/${expectedPath}`);
  }

  return (
    <main className="placeholder-dashboard">
      <p className="auth-eyebrow">Peoplewise dashboard</p>
      <h1>{roleLabel[session.user.role]} dashboard</h1>
      <p>
        Welcome, {session.user.name}. Your role-specific workspace will appear here.
      </p>
    </main>
  );
}
