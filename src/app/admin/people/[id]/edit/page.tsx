import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminEmployeeEditForm } from "@/components/admin-employee-edit-form";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export const instant = false;

type Props = { params: Promise<{ id: string }> };

export default async function AdminEmployeeEditPage({ params }: Props) {
  await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  const { id } = await params;
  const [employee, departments, positions, managers] = await Promise.all([
    prisma.employee.findFirst({ where: { id, deletedAt: null }, select: { id: true, status: true, startDate: true, phone: true, departmentId: true, positionId: true, managerId: true, user: { select: { name: true, email: true } } } }),
    prisma.department.findMany({ where: { deletedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.position.findMany({ where: { deletedAt: null }, select: { id: true, title: true }, orderBy: { title: "asc" } }),
    prisma.employee.findMany({ where: { deletedAt: null, user: { role: "MANAGER", status: "ACTIVE" } }, select: { id: true, user: { select: { name: true } } }, orderBy: { user: { name: "asc" } } }),
  ]);
  if (!employee) notFound();

  return <main className="app-shell"><section className="main-area"><div className="page-content narrow-content"><Link className="text-link" href="/admin">← Back to people</Link><div className="workflow-heading"><div><p className="eyebrow">ADMINISTRATION / PEOPLE</p><h1>Edit {employee.user.name}</h1><p className="page-subtitle">{employee.user.email}</p></div></div><section className="panel admin-edit-panel"><AdminEmployeeEditForm employee={{ ...employee, startDate: employee.startDate.toISOString().slice(0, 10) }} departments={departments.map((item) => ({ id: item.id, label: item.name }))} positions={positions.map((item) => ({ id: item.id, label: item.title }))} managers={managers.map((item) => ({ id: item.id, label: item.user.name }))} /></section></div></section></main>;
}
