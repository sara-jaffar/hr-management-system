"use client";

import { useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  Clock3,
  LayoutDashboard,
  Search,
  Users,
  Wallet,
} from "lucide-react";

const employees = [
  {
    name: "Olivia Rhye",
    email: "olivia.rhye@untitledui.com",
    role: "Product Designer",
    department: "Design",
    status: "Full-time",
    initials: "OR",
    color: "peach",
  },
  {
    name: "Phoenix Baker",
    email: "phoenix.baker@untitledui.com",
    role: "Engineering Manager",
    department: "Engineering",
    status: "Full-time",
    initials: "PB",
    color: "lavender",
  },
  {
    name: "Lana Steiner",
    email: "lana.steiner@untitledui.com",
    role: "Frontend Developer",
    department: "Engineering",
    status: "Full-time",
    initials: "LS",
    color: "mint",
  },
  {
    name: "Demi Wilkinson",
    email: "demi.wilkinson@untitledui.com",
    role: "Product Manager",
    department: "Product",
    status: "Part-time",
    initials: "DW",
    color: "blue",
  },
  {
    name: "Candice Wu",
    email: "candice.wu@untitledui.com",
    role: "Growth Marketer",
    department: "Marketing",
    status: "Full-time",
    initials: "CW",
    color: "rose",
  },
];

const navigation = [
  { label: "Overview", icon: LayoutDashboard, href: "#overview", active: true },
  { label: "Employees", icon: Users, href: "#employees" },
  { label: "Attendance", icon: Clock3, href: "#attendance" },
  { label: "Leave", icon: CalendarDays, href: "#leave", count: "4" },
  { label: "Payroll", icon: Wallet, href: "#payroll" },
  { label: "Team calendar", icon: CalendarDays, href: "#events" },
];

export default function Home() {
  const [query, setQuery] = useState("");
  const filteredEmployees = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return employees;

    return employees.filter((employee) =>
      [
        employee.name,
        employee.email,
        employee.role,
        employee.department,
      ].some((value) => value.toLowerCase().includes(normalizedQuery)),
    );
  }, [query]);

  return (
    <main className="app-shell" id="overview">
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="Peoplewise home">
          <span className="brand-mark">
            <Users size={19} strokeWidth={2.4} />
          </span>
          <span>peoplewise</span>
        </a>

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
          {navigation.map(({ label, icon: Icon, href, active, count }) => (
            <a
              className={`nav-item${active ? " active" : ""}`}
              href={href}
              key={label}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {count && <span className="nav-count">{count}</span>}
            </a>
          ))}

          <p className="nav-label nav-label-spaced">ORGANIZATION</p>
          <a className="nav-item" href="#organization">
            <BriefcaseBusiness size={18} strokeWidth={1.8} />
            <span>Departments</span>
          </a>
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

      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>Overview</strong>
          </div>
          <div className="topbar-actions">
            <label className="search-box">
              <Search size={17} />
              <input
                aria-label="Search employees"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search employees..."
                type="search"
                value={query}
              />
              <kbd>⌘ K</kbd>
            </label>
            <button className="icon-button notification-button" aria-label="Notifications" type="button">
              <Bell size={19} />
              <span />
            </button>
            <span className="topbar-avatar">SC</span>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">WEDNESDAY, OCTOBER 14, 2026</p>
              <h1>Good morning, Sarah <span>✦</span></h1>
              <p className="page-subtitle">Here&apos;s what&apos;s happening with your team today.</p>
            </div>
            <button className="date-button" type="button">
              <CalendarDays size={16} />
              This month
              <ChevronDown size={15} />
            </button>
          </div>

          <section className="stats-grid" aria-label="Workforce summary">
            <article className="stat-card">
              <div className="stat-topline">
                <span className="stat-label">Total employees</span>
                <span className="stat-icon purple"><Users size={18} /></span>
              </div>
              <strong className="stat-value">248</strong>
              <div className="stat-foot">
                <span className="trend positive"><ArrowUpRight size={14} /> 12.5%</span>
                <span>vs. last month</span>
              </div>
            </article>
            <article className="stat-card">
              <div className="stat-topline">
                <span className="stat-label">Present today</span>
                <span className="stat-icon green"><Clock3 size={18} /></span>
              </div>
              <strong className="stat-value">216 <small>/ 248</small></strong>
              <div className="stat-foot">
                <span className="trend positive"><ArrowUpRight size={14} /> 4.2%</span>
                <span>vs. last week</span>
              </div>
            </article>
            <article className="stat-card" id="leave">
              <div className="stat-topline">
                <span className="stat-label">On leave</span>
                <span className="stat-icon amber"><CalendarDays size={18} /></span>
              </div>
              <strong className="stat-value">08</strong>
              <div className="stat-foot">
                <span className="trend neutral">Today</span>
                <span>across 4 departments</span>
              </div>
            </article>
            <article className="stat-card" id="payroll">
              <div className="stat-topline">
                <span className="stat-label">Payroll this month</span>
                <span className="stat-icon blue"><Wallet size={18} /></span>
              </div>
              <strong className="stat-value">$842,400</strong>
              <div className="stat-foot">
                <span className="trend negative"><ArrowDownRight size={14} /> 2.1%</span>
                <span>vs. last month</span>
              </div>
            </article>
          </section>

          <section className="content-grid">
            <article className="panel employee-panel" id="employees">
              <div className="panel-heading">
                <div>
                  <h2>People</h2>
                  <p>A snapshot of your growing team.</p>
                </div>
                <a className="text-link" href="#employees">View all <ArrowRight size={15} /></a>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>EMPLOYEE</th>
                      <th>ROLE</th>
                      <th>DEPARTMENT</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEmployees.map((employee) => (
                      <tr key={employee.email}>
                        <td>
                          <div className="employee-cell">
                            <span className={`employee-avatar ${employee.color}`}>{employee.initials}</span>
                            <span className="employee-info">
                              <strong>{employee.name}</strong>
                              <small>{employee.email}</small>
                            </span>
                          </div>
                        </td>
                        <td>{employee.role}</td>
                        <td><span className="department-pill">{employee.department}</span></td>
                        <td><span className={`status-pill ${employee.status === "Full-time" ? "status-full" : "status-part"}`}><i />{employee.status}</span></td>
                      </tr>
                    ))}
                    {filteredEmployees.length === 0 && (
                      <tr>
                        <td className="empty-state" colSpan={4}>No employees match &ldquo;{query}&rdquo;.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="table-footer">
                <span>Showing <strong>{filteredEmployees.length}</strong> of 248 employees</span>
                <a href="#employees">Browse directory <ArrowRight size={14} /></a>
              </div>
            </article>

            <div className="right-column">
              <article className="panel attendance-panel" id="attendance">
                <div className="panel-heading">
                  <div>
                    <h2>Attendance</h2>
                    <p>Today, October 14</p>
                  </div>
                  <button className="more-button" aria-label="Attendance options" type="button">···</button>
                </div>
                <div className="attendance-summary">
                  <div className="attendance-number">
                    <strong>87<span>%</span></strong>
                    <small>of your team is in</small>
                  </div>
                  <div className="attendance-ring" aria-label="87 percent attendance">
                    <span>87%</span>
                  </div>
                </div>
                <div className="attendance-legend">
                  <span><i className="legend-present" /> Present <strong>216</strong></span>
                  <span><i className="legend-away" /> Away <strong>32</strong></span>
                </div>
              </article>

              <article className="panel birthdays-panel" id="events">
                <div className="panel-heading">
                  <div>
                    <h2>Coming up</h2>
                    <p>Don&apos;t miss these moments</p>
                  </div>
                  <a className="subtle-link" href="#events">See calendar</a>
                </div>
                <div className="event-row">
                  <div className="event-date"><strong>16</strong><small>OCT</small></div>
                  <span className="event-avatar birthday-avatar">🎂</span>
                  <div className="event-copy"><strong>Birthday</strong><small>Alex Morgan · Design</small></div>
                  <span className="event-days">in 2 days</span>
                </div>
                <div className="event-row">
                  <div className="event-date"><strong>18</strong><small>OCT</small></div>
                  <span className="event-avatar work-avatar"><BriefcaseBusiness size={16} /></span>
                  <div className="event-copy"><strong>Work anniversary</strong><small>Jordan Lee · Engineering</small></div>
                  <span className="event-days">in 4 days</span>
                </div>
                <div className="event-row">
                  <div className="event-date"><strong>21</strong><small>OCT</small></div>
                  <span className="event-avatar birthday-avatar">🎂</span>
                  <div className="event-copy"><strong>Birthday</strong><small>Sam Taylor · Product</small></div>
                  <span className="event-days">in 7 days</span>
                </div>
              </article>
            </div>
          </section>

          <footer className="page-footer">
            <span>© 2026 Peoplewise, Inc.</span>
            <span>Made for people, built for teams.</span>
          </footer>
        </div>
      </section>
    </main>
  );
}
