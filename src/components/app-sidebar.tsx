"use client";

import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Clock3,
  LayoutDashboard,
  User,
  Users,
} from "lucide-react";
import { LogoutButton } from "@/components/account-actions";
import { authClient } from "@/lib/auth-client";
import { hasPermission, isUserRole, type Permission } from "@/lib/permissions";
import { getLeaveInboxCount } from "@/app/actions/leave";
import { useEffect, useState } from "react";

type AppSidebarProps = {
  activePage: "overview" | "employees" | "departments" | "attendance" | "leave" | "recruitment" | "profile";
};

const navigation: readonly {
  label: string;
  icon: typeof LayoutDashboard;
  href: string;
  page?: AppSidebarProps["activePage"];
  permission: Permission;
  count?: string;
}[] = [
  { label: "Overview", icon: LayoutDashboard, href: "/", page: "overview", permission: "workspace:view" },
  { label: "My profile", icon: User, href: "/profile", page: "profile", permission: "profile:edit-own" },
  { label: "People", icon: Users, href: "/employees", page: "employees", permission: "employee:view-all" },
  { label: "Departments", icon: Building2, href: "/admin/departments", page: "departments", permission: "employee:update" },
  { label: "Attendance", icon: Clock3, href: "/attendance", page: "attendance", permission: "attendance:view-all" },
  { label: "Leave", icon: CalendarDays, href: "/leave", page: "leave", permission: "leave:view-own" },
  { label: "Jobs", icon: Briefcase, href: "/recruitment", page: "recruitment", permission: "recruitment:view" },
  { label: "Job requests", icon: ClipboardList, href: "/recruitment/requests", page: "recruitment", permission: "recruitment:request" },
];

export function AppSidebar({ activePage }: AppSidebarProps) {
  const [leaveCount, setLeaveCount] = useState(0);
  const { data: session } = authClient.useSession();
  const roleValue =
    session?.user && "role" in session.user ? session.user.role : null;
  const role = typeof roleValue === "string" && isUserRole(roleValue) ? roleValue : null;
  useEffect(() => {
    let active = true;
    const refreshLeaveCount = () => void getLeaveInboxCount().then((result) => {
      if (active && result.ok) setLeaveCount(result.data);
    });
    refreshLeaveCount();
    window.addEventListener("leave-request-created", refreshLeaveCount);
    return () => {
      active = false;
      window.removeEventListener("leave-request-created", refreshLeaveCount);
    };
  }, [role]);
  const visibleNavigation = role
    ? navigation
        .filter(({ permission }) => hasPermission(role, permission))
        .filter(({ label }) => label !== "Overview" || role === "HR_ADMIN" || role === "MANAGER")
        .map((item) =>
          item.label === "Overview"
            ? { ...item, href: role === "MANAGER" ? "/manager" : role === "HR_ADMIN" ? "/dashboard" : "/" }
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
        <div className="account-logout">
          <LogoutButton />
        </div>
      </div>
    </aside>
  );
}