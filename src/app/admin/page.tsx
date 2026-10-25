import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth-authorization";

export const instant = false;

export default async function AdminPage() {
  await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  redirect("/admin/people");
}
