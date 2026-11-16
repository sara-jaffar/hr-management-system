import Link from "next/link";
import { notFound } from "next/navigation";
import { AuditAction } from "@/generated/prisma/enums";
import { AppSidebar } from "@/components/app-sidebar";
import { ProfileView } from "@/components/profile-view";
import { requireRole } from "@/lib/auth-authorization";
import { audit } from "@/lib/audit";
import { suggestPlacement } from "@/lib/assignment-suggestions";
import { prisma } from "@/lib/prisma";
import { EMPTY_PROFILE, readProfile } from "@/lib/profile";
import { ReactivateEmployeeForm } from "@/components/reactivate-employee-form";

export const instant = false;

export default async function DeactivatedPersonPage({ params }: { params: Promise<{ employeeId: string }> }) {
  const actor = await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  const { employeeId } = await params;
  const person = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      deletedAt: { not: null },
      status: "TERMINATED",
      ...(actor.user.role === "HR_ADMIN" ? { user: { role: { not: "SUPER_ADMIN" as const } } } : {}),
    },
    select: {
      id: true,
      deletedAt: true,
      department: { select: { name: true } },
      position: { select: { title: true } },
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          deactivatedAt: true,
          deactivatedById: true,
          deactivationReason: true,
          profile: { include: { cvFile: { select: { profileId: true } } } },
        },
      },
    },
  });
  if (!person) notFound();

  const [deactivatedBy, departments] = await Promise.all([
    person.user.deactivatedById
      ? prisma.user.findUnique({ where: { id: person.user.deactivatedById }, select: { name: true, email: true } })
      : null,
    prisma.department.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        managerId: true,
        positions: { where: { deletedAt: null }, select: { id: true, title: true }, orderBy: { title: "asc" } },
      },
      orderBy: { name: "asc" },
    }),
  ]);
  await audit({
    action: AuditAction.PROFILE_VIEWED,
    actorId: actor.user.id,
    subjectId: person.user.id,
    entityType: "Employee",
    entityId: person.id,
  });

  const values = person.user.profile ? readProfile(person.user.profile) : EMPTY_PROFILE;
  const choices = departments.map((department) => ({
    id: department.id,
    name: department.name,
    hasManager: Boolean(department.managerId),
    positions: department.positions,
  }));
  const suggestion = suggestPlacement(values.jobTitle, values.skills, choices);

  return (
    <main className="app-shell">
      <AppSidebar activePage="deactivated" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/admin/deactivated">Deactivated people</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>{person.user.name}</strong>
          </div>
        </header>
        <div className="page-content narrow-content">
          <Link className="back-link" href="/admin/deactivated">← Back to deactivated people</Link>
          <section className="panel profile-card">
            <h2>Deactivation</h2>
            <p>
              Deactivated {person.deletedAt?.toISOString().slice(0, 10) ?? "date unavailable"} by{" "}
              <strong>{deactivatedBy ? `${deactivatedBy.name} (${deactivatedBy.email})` : "an administrator"}</strong>.
            </p>
            <p className="field-hint">Reason: {person.user.deactivationReason ?? "No reason recorded."}</p>
            <p className="field-hint">Last assignment: {person.department.name} · {person.position.title}</p>
          </section>
          {!person.user.profile ? <section className="panel profile-card"><h2>Profile</h2><p>No profile on file.</p></section> : <ProfileView eyebrow="DEACTIVATED PROFILE" name={person.user.name} email={person.user.email} values={values} cvFileName={person.user.profile.cvFileName} cvUrl={person.user.profile.cvFile ? `/api/profile-cv/${person.user.id}` : null} />}
          <section className="panel profile-card">
            <h2>Reactivation</h2>
            <p className="page-subtitle">Choose where this person should return. They will receive a new invitation to set a password.</p>
            <ReactivateEmployeeForm employeeId={person.id} departments={departments.map(({ id, name, positions }) => ({ id, name, positions }))} suggestion={suggestion} />
          </section>
        </div>
      </section>
    </main>
  );
}
