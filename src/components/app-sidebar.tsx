"use client";

import Link from "next/link";
import {
  Bot,
  Briefcase,
  Building2,
  CalendarCheck,
  ClipboardList,
  Clock3,
  LayoutDashboard,
  Mail,
  Moon,
  Monitor,
  Plane,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { LogoutButton } from "@/components/account-actions";
import { useTheme } from "@/components/theme-context";
import { authClient } from "@/lib/auth-client";
import { hasPermission, isUserRole, type Permission } from "@/lib/permissions";
import { getLeaveInboxCount } from "@/app/actions/leave";
import { getRecruitmentInboxCounts, type RecruitmentInboxCounts } from "@/app/actions/recruitment-inbox";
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

type NavGroup = "workspace" | "people" | "recruitment" | "admin";

const GROUPS: readonly { key: NavGroup; label: string }[] = [
  { key: "workspace", label: "Workspace" },
  { key: "people", label: "People & time" },
  { key: "recruitment", label: "Recruitment" },
  { key: "admin", label: "Administration" },
];

const navigation: readonly {
  label: string;
  icon: typeof LayoutDashboard;
  href: string;
  page?: AppSidebarProps["activePage"];
  permission: Permission;
  group: NavGroup;
}[] = [
  { label: "Overview", icon: LayoutDashboard, href: "/", page: "overview", permission: "dashboard:view", group: "workspace" },
  { label: "My profile", icon: User, href: "/profile", page: "profile", permission: "profile:edit-own", group: "workspace" },
  { label: "Assistant", icon: Bot, href: "/assistant", page: "assistant", permission: "workspace:view", group: "workspace" },

  { label: "People", icon: Users, href: "/employees", page: "employees", permission: "employee:view-all", group: "people" },
  { label: "Departments", icon: Building2, href: "/admin/departments", page: "departments", permission: "employee:update", group: "people" },
  { label: "Attendance", icon: Clock3, href: "/attendance", page: "attendance", permission: "attendance:view-all", group: "people" },
  { label: "Leave", icon: Plane, href: "/leave", page: "leave", permission: "leave:view-own", group: "people" },
  { label: "Deactivated", icon: UserX, href: "/admin/deactivated", page: "deactivated", permission: "employee:deactivate", group: "people" },

  { label: "Jobs", icon: Briefcase, href: "/recruitment", page: "recruitment", permission: "recruitment:view", group: "recruitment" },
  { label: "Smart search", icon: Sparkles, href: "/recruitment/search", page: "search", permission: "recruitment:view", group: "recruitment" },
  { label: "Job requests", icon: ClipboardList, href: "/recruitment/requests", page: "job-requests", permission: "recruitment:request", group: "recruitment" },
  { label: "Candidates", icon: UserCheck, href: "/recruitment/review", page: "review", permission: "recruitment:review", group: "recruitment" },
  { label: "My interviews", icon: CalendarCheck, href: "/recruitment/interviews", page: "interviews", permission: "recruitment:interview", group: "recruitment" },

  { label: "Audit log", icon: ShieldCheck, href: "/admin/audit", page: "audit", permission: "audit:view", group: "admin" },
  { label: "Emails", icon: Mail, href: "/admin/emails", page: "emails", permission: "email:view", group: "admin" },
];

function roleLabel(role: string | null): string | null {
  if (!role) return null;
  return role
    .split("_")
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(" ");
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// One circle for everything that needs the person's attention on the Candidates item.
function candidatesBadge(c: RecruitmentInboxCounts): { total: number; label: string } {
  const parts: string[] = [];
  if (c.candidates > 0) parts.push(`${plural(c.candidates, "candidate needs", "candidates need")} attention`);
  if (c.offers > 0) parts.push(`${plural(c.offers, "candidate is", "candidates are")} ready for an offer`);
  if (c.pendingOffers > 0) parts.push(`${plural(c.pendingOffers, "offer is", "offers are")} waiting for an answer`);
  return { total: c.candidates + c.offers + c.pendingOffers, label: parts.join(", ") };
}

export function AppSidebar({ activePage }: AppSidebarProps) {
  const { theme, changeTheme } = useTheme();
  const [leaveCount, setLeaveCount] = useState(0);
  const [recruitmentCounts, setRecruitmentCounts] = useState<RecruitmentInboxCounts>({
    candidates: 0,
    interviews: 0,
    offers: 0,
    pendingOffers: 0,
  });
  const { data: session } = authClient.useSession();
  const roleValue =
    session?.user && "role" in session.user ? session.user.role : null;
  const role = typeof roleValue === "string" && isUserRole(roleValue) ? roleValue : null;
  const roleText = roleLabel(role);

  useEffect(() => {
    let active = true;
    const refreshCount = () => {
      void getLeaveInboxCount().then((result) => {
        if (active && result.ok) setLeaveCount(result.data);
      });
    };
    refreshCount();
    const interval = window.setInterval(refreshCount, 30_000);
    const onFocus = () => refreshCount();
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refreshCount();
    };
    const onLeaveRequestCreated = () => refreshCount();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("leave-request-created", onLeaveRequestCreated);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("leave-request-created", onLeaveRequestCreated);
    };
  }, [role]);
  useEffect(() => {
    let active = true;
    if (!role || (!hasPermission(role, "recruitment:review") && !hasPermission(role, "recruitment:interview"))) {
      return () => { active = false; };
    }
    const refreshCounts = () => {
      void getRecruitmentInboxCounts().then((result) => {
        if (active) setRecruitmentCounts(result);
      });
    };
    refreshCounts();
    const interval = window.setInterval(refreshCounts, 30_000);
    const onFocus = () => refreshCounts();
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refreshCounts();
    };
    // Fired right after an offer is made, so the circle updates immediately.
    const onRecruitmentChanged = () => refreshCounts();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("recruitment-changed", onRecruitmentChanged);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("recruitment-changed", onRecruitmentChanged);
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

  const groups = GROUPS.map((group) => ({
    ...group,
    items: visibleNavigation.filter((item) => item.group === group.key),
  })).filter((group) => group.items.length > 0);

  const candidatesCount = candidatesBadge(recruitmentCounts);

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
          <small>{roleText ?? "Workspace"}</small>
        </span>
      </div>

      <nav className="side-nav" aria-label="Main navigation">
        {groups.map((group) => (
          <div className="nav-group" key={group.key}>
            <p className="nav-label">{group.label}</p>
            {group.items.map(({ label, icon: Icon, href, page }) => (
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
                {label === "Candidates" && candidatesCount.total > 0 ? (
                  <span className="nav-count" title={candidatesCount.label} aria-label={candidatesCount.label}>
                    {candidatesCount.total}
                  </span>
                ) : null}
                {label === "My interviews" && recruitmentCounts.interviews > 0 ? (
                  <span className="nav-count" aria-label={`${recruitmentCounts.interviews} interview${recruitmentCounts.interviews === 1 ? "" : "s"} need feedback`}>
                    {recruitmentCounts.interviews}
                  </span>
                ) : null}
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="profile-button">
          <span className="profile-avatar">{session?.user.name?.slice(0, 2).toUpperCase() ?? "PW"}</span>
          <span className="profile-copy">
            <strong>{session?.user.name ?? "Workspace user"}</strong>
            <small>{roleText ?? "Account"}</small>
          </span>
        </div>
        <div className="theme-actions" role="group" aria-label="Theme">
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