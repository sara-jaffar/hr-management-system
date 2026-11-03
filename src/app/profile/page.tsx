import Link from "next/link";
import { getMyProfile } from "@/app/actions/profile";
import { AppSidebar } from "@/components/app-sidebar";
import { ProfileWorkspace } from "@/components/profile-workspace";
import { requirePermission } from "@/lib/auth-authorization";
import { landingPathForRole } from "@/lib/role-routes";

export const instant = false;

type ProfilePageProps = {
  searchParams: Promise<{ welcome?: string }>;
};

export default async function ProfilePage({ searchParams }: ProfilePageProps) {
  const { welcome } = await searchParams;
  const session = await requirePermission("profile:edit-own");
  const profile = await getMyProfile();
  const firstName = session.user.name.split(" ")[0] ?? session.user.name;

  return (
    <main className="app-shell">
      <AppSidebar activePage="profile" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>My profile</strong>
          </div>
        </header>

        <div className="page-content narrow-content">
          <ProfileWorkspace
            initial={profile}
            name={session.user.name}
            firstName={firstName}
            email={session.user.email}
            landingPath={landingPathForRole(session.user.role)}
            welcome={welcome === "1" && !profile.completedAt}
          />
        </div>
      </section>
    </main>
  );
}