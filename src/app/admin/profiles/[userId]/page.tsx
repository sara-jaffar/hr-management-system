import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { ProfileView } from "@/components/profile-view";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { EMPTY_PROFILE, readProfile } from "@/lib/profile";

export const instant = false;

type Props = { params: Promise<{ userId: string }> };

export default async function PersonProfilePage({ params }: Props) {
  await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  const { userId } = await params;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      profile: { include: { cvFile: { select: { profileId: true } } } },
      employeeProfile: {
        select: {
          id: true,
          deletedAt: true,
          department: { select: { id: true, name: true } },
          position: { select: { title: true } },
        },
      },
    },
  });
  if (!user) notFound();

  const assignment = user.employeeProfile && !user.employeeProfile.deletedAt ? user.employeeProfile : null;
  const values = user.profile ? readProfile(user.profile) : EMPTY_PROFILE;

  return (
    <main className="app-shell">
      <AppSidebar activePage="employees" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/admin/people">People</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>{user.name}</strong>
          </div>
        </header>
        <div className="page-content narrow-content">
          <Link className="back-link" href="/admin/people">← Back to people</Link>

          <section className="panel profile-card" aria-label="Assignment">
            <h2>Assignment</h2>
            {assignment ? (
              <p>
                <Link className="text-link" href={`/admin/departments/${assignment.department.id}`}>{assignment.department.name}</Link>
                {" · "}{assignment.position.title}
              </p>
            ) : (
              <p>
                Not in a department yet. <Link className="text-link" href="/admin/people">Assign from the People page</Link>.
              </p>
            )}
            {!user.profile ? <p className="field-hint">This person has not filled in their profile yet.</p> : null}
          </section>

          <ProfileView
            eyebrow={user.role.replace("_", " ")}
            name={user.name}
            email={user.email}
            values={values}
            cvFileName={user.profile?.cvFileName ?? null}
            cvUrl={user.profile?.cvFile ? `/api/profile-cv/${user.id}` : null}
          />
        </div>
      </section>
    </main>
  );
}