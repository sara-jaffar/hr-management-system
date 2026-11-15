import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { AssistantChat } from "@/components/assistant-chat";
import { requireSession } from "@/lib/auth-authorization";

export const instant = false;

export default async function AssistantPage() {
  await requireSession();

  return (
    <main className="app-shell">
      <AppSidebar activePage="assistant" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>Assistant</strong>
          </div>
        </header>
        <div className="page-content workflow-page assistant-page">
          <div className="workflow-heading">
            <div>
              <p className="eyebrow">AI</p>
              <h1>HR assistant</h1>
              <p className="page-subtitle">Answers only from data your role is allowed to see.</p>
            </div>
          </div>
          <AssistantChat />
        </div>
      </section>
    </main>
  );
}