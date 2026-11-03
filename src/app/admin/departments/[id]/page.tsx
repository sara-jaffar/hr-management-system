import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { DepartmentDeleteButton, DepartmentEditForm } from "@/components/department-edit-form";
import { DepartmentEmployeeAssignment } from "@/components/department-employee-assignment";
import { DepartmentTeam } from "@/components/department-team";
import { PositionManager } from "@/components/position-manager";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export const instant = false;

type Props = { params: Promise<{ id: string }> };

export default async function DepartmentDetailPage({ params }: Props) {
  await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  const { id } = await params;
  const [department, availableEmployees, positions, managers] = await Promise.all([
    prisma.department.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        name: true,
        description: true,
        managerId: true,
        manager: { select: { id: true, user: { select: { name: true, email: true } } } },
        employees: {
          where: { deletedAt: null },
          select: {
            id: true,
            userId: true,
            positionId: true,
            user: { select: { name: true, email: true } },
          },
          orderBy: { user: { name: "asc" } },
        },
      },
    }),
    prisma.employee.findMany({
      where: { deletedAt: null, status: "ACTIVE" },
      select: {
        id: true,
        departmentId: true,
        department: { select: { name: true } },
        user: { select: { name: true, email: true, role: true } },
        managedDepartment: { select: { id: true } },
      },
      orderBy: { user: { name: "asc" } },
    }),
    prisma.position.findMany({
      where: { departmentId: id, deletedAt: null },
      select: {
        id: true,
        title: true,
        _count: { select: { employees: { where: { deletedAt: null } } } },
      },
      orderBy: { title: "asc" },
    }),
    prisma.employee.findMany({
      where: { deletedAt: null, status: "ACTIVE", user: { role: "MANAGER", status: "ACTIVE" } },
      select: { id: true, user: { select: { name: true } }, managedDepartment: { select: { id: true, name: true } } },
      orderBy: { user: { name: "asc" } },
    }),
  ]);
  if (!department) notFound();

  const managerOptions = managers
    .filter((manager) => !manager.managedDepartment || manager.managedDepartment.id === department.id)
    .map((manager) => ({
      id: manager.id,
      label: `${manager.user.name}${manager.managedDepartment ? " — Current manager" : " — Available"}`,
    }));

  const members = department.employees.map((employee) => ({
    id: employee.id,
    userId: employee.userId,
    name: employee.user.name,
    email: employee.user.email,
    positionId: employee.positionId,
    isManager: department.managerId === employee.id,
  }));

  return (
    <main className="app-shell">
      <AppSidebar activePage="departments" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/admin/departments">Departments</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>{department.name}</strong>
          </div>
        </header>
        <div className="page-content workflow-page">
          <Link className="text-link" href="/admin/departments">← Back to departments</Link>
          <div className="workflow-heading department-detail-heading">
            <div>
              <p className="eyebrow">DEPARTMENT</p>
              <h1>{department.name}</h1>
              <p className="page-subtitle">{department.description || "No description added."}</p>
            </div>
            <div className="department-heading-actions">
              <DepartmentEditForm
                department={{
                  id: department.id,
                  name: department.name,
                  description: department.description,
                  managerId: department.manager?.id ?? null,
                }}
                managers={managerOptions}
              />
              <DepartmentDeleteButton departmentId={department.id} />
            </div>
          </div>

          <div className="department-detail-grid">
            <section className="panel department-detail-panel manager-card">
              <div className="detail-card-heading">
                <p className="eyebrow">DEPARTMENT MANAGER</p>
                <div className="detail-card-actions">
                  <span className="detail-card-icon">M</span>
                </div>
              </div>
              {department.manager ? (
                <>
                  <h2>{department.manager.user.name}</h2>
                  <p>{department.manager.user.email}</p>
                </>
              ) : (
                <>
                  <h2>No manager assigned</h2>
                  <p>Assign a manager to automatically manage this department’s employees.</p>
                </>
              )}
            </section>
            <section className="panel department-detail-panel team-summary-card">
              <div className="detail-card-heading">
                <p className="eyebrow">TEAM</p>
                <span className="detail-card-icon">{department.employees.length}</span>
              </div>
              <h2>{department.employees.length} employees</h2>
              <p>{department.employees.length ? "Employees assigned to this department." : "Nobody is in this department yet."}</p>
            </section>
          </div>

          <section className="panel employee-list-panel">
            <div className="workflow-table-toolbar">
              <div>
                <h2>Employees</h2>
                <p>Employees assigned to {department.name}. Move people between departments here, or place new people from the People page.</p>
              </div>
              <DepartmentEmployeeAssignment
                departmentId={department.id}
                employees={availableEmployees
                  .filter((employee) => employee.departmentId !== department.id && !employee.managedDepartment)
                  .map((employee) => ({
                    id: employee.id,
                    name: employee.user.name,
                    email: employee.user.email,
                    role: employee.user.role,
                    currentDepartmentName: employee.department.name,
                  }))}
                positions={positions.map((position) => ({ id: position.id, label: position.title }))}
              />
            </div>
            <DepartmentTeam members={members} positions={positions.map((p) => ({ id: p.id, title: p.title }))} />
          </section>

          <PositionManager
            departmentId={department.id}
            positions={positions.map((p) => ({ id: p.id, title: p.title, count: p._count.employees }))}
          />
        </div>
      </section>
    </main>
  );
}