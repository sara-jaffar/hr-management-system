import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-authorization";
import { landingPathForRole } from "@/lib/role-routes";

export const instant = false;

export default async function DashboardPage() {
  const session = await requireSession();
  redirect(landingPathForRole(session.user.role));
}
