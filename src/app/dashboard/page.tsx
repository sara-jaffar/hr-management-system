import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-authorization";

export const instant = false;

const dashboardPathByRole = {
  SUPER_ADMIN: "/dashboard/super-admin",
  HR_ADMIN: "/dashboard/hr-admin",
  MANAGER: "/dashboard/manager",
  EMPLOYEE: "/dashboard/employee",
} as const;

export default async function DashboardPage() {
  const session = await requireSession();
  redirect(dashboardPathByRole[session.user.role]);
}
