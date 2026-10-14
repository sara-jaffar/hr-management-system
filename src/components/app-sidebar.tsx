import Link from "next/link";
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  Clock3,
  LayoutDashboard,
  Users,
  Wallet,
} from "lucide-react";

type AppSidebarProps = {
  activePage: "overview" | "employees";
};

const navigation = [
  { label: "Overview", icon: LayoutDashboard, href: "/", page: "overview" },
  { label: "Employees", icon: Users, href: "/employees", page: "employees" },
  { label: "Attendance", icon: Clock3, href: "/#attendance" },
  { label: "Leave", icon: CalendarDays, href: "/#leave", count: "4" },
  { label: "Payroll", icon: Wallet, href: "/#payroll" },
  { label: "Team calendar", icon: CalendarDays, href: "/#events" },
];

export function AppSidebar({ activePage }: AppSidebarProps) {
  return (
    <aside className="sidebar">
      <Link className="brand" href="/" aria-label="Peoplewise home">
        <span className="brand-mark">
          <Users size={19} strokeWidth={2.4} />
        </span>
        <span>peoplewise</span>
      </Link>

      <div className="workspace-switcher">
        <span className="workspace-avatar">A</span>
        <span className="workspace-copy">
          <strong>Acme Inc.</strong>
          <small>Workspace</small>
        </span>
        <ChevronDown size={16} />
      </div>

      <nav className="side-nav" aria-label="Main navigation">
        <p className="nav-label">WORKSPACE</p>
        {navigation.map(({ label, icon: Icon, href, page, count }) => (
          <Link
            aria-current={page === activePage ? "page" : undefined}
            className={`nav-item${page === activePage ? " active" : ""}`}
            href={href}
            key={label}
          >
            <Icon size={18} strokeWidth={1.8} />
            <span>{label}</span>
            {count && <span className="nav-count">{count}</span>}
          </Link>
        ))}

        <p className="nav-label nav-label-spaced">ORGANIZATION</p>
        <Link className="nav-item" href="/#organization">
          <BriefcaseBusiness size={18} strokeWidth={1.8} />
          <span>Departments</span>
        </Link>
      </nav>

      <div className="sidebar-bottom">
        <div className="help-card">
          <div className="help-icon"><CircleHelp size={17} /></div>
          <strong>Need a hand?</strong>
          <p>Visit our help center to get started.</p>
          <a href="mailto:support@peoplewise.example">Get support <ArrowRight size={14} /></a>
        </div>
        <button className="profile-button" type="button">
          <span className="profile-avatar">SC</span>
          <span className="profile-copy">
            <strong>Sarah Chen</strong>
            <small>HR Administrator</small>
          </span>
          <ChevronDown size={16} />
        </button>
      </div>
    </aside>
  );
}
