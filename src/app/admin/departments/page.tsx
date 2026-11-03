import Link from "next/link";
import { listDepartments } from "@/app/actions/departments";
import { DepartmentManagement } from "@/components/department-management";
import { AppSidebar } from "@/components/app-sidebar";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export const instant = false;

export default async function DepartmentsPage() {
  await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  const [departments, managers] = await Promise.all([
    listDepartments(),
    prisma.employee.findMany({
      where: { deletedAt: null, status: "ACTIVE", user: { role: "MANAGER", status: "ACTIVE" } },
      select: { id: true, user: { select: { name: true } } },
      orderBy: { user: { name: "asc" } },
    }),
  ]);

  return (
    <main className="app-shell">
      <AppSidebar activePage="departments" />
      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>Departments</strong></div></header>
        <div className="page-content workflow-page">
          <div className="workflow-heading"><div><p className="eyebrow">ORGANIZATION</p><h1>Departments</h1><p className="page-subtitle">HR manages department leaders and assigns each employee to the right manager.</p></div></div>
          <DepartmentManagement departments={departments} managers={managers.map((manager) => ({ id: manager.id, label: manager.user.name }))} />
        </div>
      </section>
    </main>
  );
}
