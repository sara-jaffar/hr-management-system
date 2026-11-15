import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { CandidateSearch } from "@/components/candidate-search";
import { hasPermission } from "@/lib/permissions";
import { requirePermission } from "@/lib/auth-authorization";

export const instant = false;

export default async function SmartSearchPage() {
  const session = await requirePermission("recruitment:view");

  return (
    <main className="app-shell">
      <AppSidebar activePage="search" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>Smart search</strong>
          </div>
        </header>
        <div className="page-content workflow-page">
          <div className="workflow-heading">
            <div>
              <p className="eyebrow">RECRUITMENT</p>
              <h1>Smart candidate search</h1>
              <p className="page-subtitle">
                Describe the person in plain words. Results are ranked by meaning, so it finds relevant
                candidates even when the exact keywords differ.
              </p>
            </div>
          </div>
          <CandidateSearch canManage={hasPermission(session.user.role, "recruitment:manage")} />
        </div>
      </section>
    </main>
  );
}