"use client";

import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Clock3,
  LayoutDashboard,
  Moon,
  Monitor,
  ScrollText,
  Search,
  Sun,
  User,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { LogoutButton } from "@/components/account-actions";
import { authClient } from "@/lib/auth-client";
import { hasPermission, isUserRole, type Permission } from "@/lib/permissions";
import { getLeaveInboxCount } from "@/app/actions/leave";
import { getRecruitmentInboxCounts } from "@/app/actions/recruitment-inbox";
import { setTheme } from "@/app/actions/theme";
import type { Theme } from "@/lib/theme";
import { useEffect, useState } from "react";

type AppSidebarProps = {
  activePage:
    | "overview"
    | "employees"
    | "departments"
    | "attendance"
    | "leave"
    | "recruitment"
    | "job-requests"
    | "review"
    | "interviews"
    | "audit"
    | "emails"
    | "deactivated"
    | "search"
    | "assistant"
    | "profile";
};

const navigation: readonly {
  label: string;
  icon: typeof LayoutDashboard;
  href: string;
  page?: AppSidebarProps["activePage"];
  permission: Permission;
  count?: string;
}[] = [
  { label: "Overview", icon: LayoutDashboard, href: "/", page: "overview", permission: "dashboard:view" },
  { label: "My profile", icon: User, href: "/profile", page: "profile", permission: "profile:edit-own" },
  { label: "People", icon: Users, href: "/employees", page: "employees", permission: "employee:view-all" },
  { label: "Departments", icon: Building2, href: "/admin/departments", page: "departments", permission: "employee:update" },
  { label: "Deactivated", icon: UserX, href: "/admin/deactivated", page: "deactivated", permission: "employee:deactivate" },
  { label: "Attendance", icon: Clock3, href: "/attendance", page: "attendance", permission: "attendance:view-all" },
  { label: "Leave", icon: CalendarDays, href: "/leave", page: "leave", permission: "leave:view-own" },
  { label: "Jobs", icon: Briefcase, href: "/recruitment", page: "recruitment", permission: "recruitment:view" },
  { label: "Smart search", icon: Search, href: "/recruitment/search", page: "search", permission: "recruitment:view" },
  { label: "Job requests", icon: ClipboardList, href: "/recruitment/requests", page: "job-requests", permission: "recruitment:request" },
  { label: "Candidates", icon: UserCheck, href: "/recruitment/review", page: "review", permission: "recruitment:review" },
  { label: "My interviews", icon: CalendarCheck, href: "/recruitment/interviews", page: "interviews", permission: "recruitment:interview" },
  { label: "Audit log", icon: ScrollText, href: "/admin/audit", page: "audit", permission: "audit:view" },
  { label: "Emails", icon: ScrollText, href: "/admin/emails", page: "emails", permission: "email:view" },
  { label: "Assistant", icon: Bot, href: "/assistant", page: "assistant", permission: "workspace:view" },
];

export function AppSidebar({ activePage }: AppSidebarProps) {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof document === "undefined") return "system";
    const current = document.documentElement.dataset.theme;
    return current === "light" || current === "dark" || current === "system" ? current : "system";
  });
  const [leaveCount, setLeaveCount] = useState(0);
  const [recruitmentCounts, setRecruitmentCounts] = useState({ candidates: 0, interviews: 0 });
  const { data: session } = authClient.useSession();
  const roleValue =
    session?.user && "role" in session.user ? session.user.role : null;
  const role = typeof roleValue === "string" && isUserRole(roleValue) ? roleValue : null;
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  async function changeTheme(next: Theme) {
    const previous = theme;
    setThemeState(next);
    const result = await setTheme(next);
    if (!result.ok) {
      setThemeState(previous);
    }
  }
  useEffect(() => {
    let active = true;
    void getLeaveInboxCount().then((result) => {
      if (active && result.ok) setLeaveCount(result.data);
    });
    return () => {
      active = false;
    };
  }, [role]);
  useEffect(() => {
    let active = true;
    if (!role || (!hasPermission(role, "recruitment:review") && !hasPermission(role, "recruitment:interview"))) {
      return () => {
        active = false;
      };
    }
    void getRecruitmentInboxCounts().then((result) => {
      if (active) setRecruitmentCounts(result);
    });
    return () => {
      active = false;
    };
  }, [role]);
  const visibleNavigation = role
    ? navigation
        .filter(({ permission }) => hasPermission(role, permission))
        .filter(({ label }) => label !== "Overview" || role === "HR_ADMIN" || role === "MANAGER")
        .map((item) =>
          item.label === "Overview" && role === "MANAGER"
            ? { ...item, href: "/manager" }
            : item.label === "People" && (role === "SUPER_ADMIN" || role === "HR_ADMIN")
              ? { ...item, href: "/admin/people", page: "employees" as const }
              : item,
        )
    : [];

  return (
    <aside className="sidebar">
      <Link className="brand" href="/" aria-label="Peoplewise home">
        <span className="brand-mark">
          <Users size={19} strokeWidth={2.4} />
        </span>
        <span>peoplewise</span>
      </Link>

      <div className="workspace-switcher">
        <span className="workspace-avatar">P</span>
        <span className="workspace-copy">
          <strong>Peoplewise</strong>
          <small>{role?.replace("_", " ") ?? "Workspace"}</small>
        </span>
        <ChevronDown size={16} />
      </div>

      <nav className="side-nav" aria-label="Main navigation">
        <p className="nav-label">WORKSPACE</p>
        {visibleNavigation.map(({ label, icon: Icon, href, page }) => (
          <Link
            aria-label={label}
            aria-current={page === activePage ? "page" : undefined}
            className={`nav-item${page === activePage ? " active" : ""}`}
            href={href}
            key={label}
            title={label}
          >
            <Icon size={18} strokeWidth={1.8} />
            <span>{label}</span>
            {label === "Leave" && leaveCount > 0 ? <span className="nav-count">{leaveCount}</span> : null}
            {label === "Candidates" && recruitmentCounts.candidates > 0 ? (
              <span className="nav-count" aria-label={`${recruitmentCounts.candidates} candidate${recruitmentCounts.candidates === 1 ? "" : "s"} need attention`}>
                {recruitmentCounts.candidates}
              </span>
            ) : null}
            {label === "My interviews" && recruitmentCounts.interviews > 0 ? (
              <span className="nav-count" aria-label={`${recruitmentCounts.interviews} interview${recruitmentCounts.interviews === 1 ? "" : "s"} need feedback`}>
                {recruitmentCounts.interviews}
              </span>
            ) : null}
          </Link>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="help-card">
          <div className="help-icon"><CircleHelp size={17} /></div>
          <strong>Need a hand?</strong>
          <p>Visit our help center to get started.</p>
          <a href="mailto:support@peoplewise.example">Get support <ArrowRight size={14} /></a>
        </div>
        <div className="profile-button">
          <span className="profile-avatar">{session?.user.name?.slice(0, 2).toUpperCase() ?? "PW"}</span>
          <span className="profile-copy">
            <strong>{session?.user.name ?? "Workspace user"}</strong>
            <small>{role?.replace("_", " ") ?? "Account"}</small>
          </span>
          <ChevronDown size={16} />
        </div>
        <div className="theme-actions" aria-label="Theme">
          {(["light", "dark", "system"] as const).map((option) => {
            const Icon = option === "light" ? Sun : option === "dark" ? Moon : Monitor;
            return (
              <button
                aria-label={`Use ${option} theme`}
                aria-pressed={theme === option}
                className="theme-button"
                key={option}
                onClick={() => void changeTheme(option)}
                type="button"
              >
                <Icon size={15} />
              </button>
            );
          })}
        </div>
        <div className="account-logout">
          <LogoutButton />
        </div>
      </div>
    </aside>
  );
}