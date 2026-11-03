import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { profileCompletion, readProfile } from "@/lib/profile";

export const instant = false;

function todayUtc(): Date {
  return new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
}

export default async function EmployeePage() {
  const session = await requireRole(["EMPLOYEE"]);
  const [employee, profileRow] = await Promise.all([
    prisma.employee.findFirst({
      where: { userId: session.user.id, deletedAt: null },
      select: {
        id: true,
        status: true,
        startDate: true,
        phone: true,
        department: { select: { name: true } },
        position: { select: { title: true } },
      },
    }),
    prisma.employeeProfile.findUnique({ where: { userId: session.user.id } }),
  ]);

  const profile = profileRow ? readProfile(profileRow) : null;
  const completion = profile ? profileCompletion(profile) : { complete: false, percent: 0, missing: ["Job title", "Phone number", "At least one skill"] };

  const attendance = employee
    ? await prisma.attendanceRecord.findUnique({
        where: { employeeId_date: { employeeId: employee.id, date: todayUtc() } },
        select: { status: true, clockIn: true, clockOut: true },
      })
    : null;

  return (
    <main className="app-shell">
      <AppSidebar activePage="overview" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>Employee</strong>
          </div>
        </header>
        <div className="page-content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">MY WORKSPACE</p>
              <h1>{session.user.name}</h1>
              <p className="page-subtitle">Your profile, attendance, leave allowance, and payslips.</p>
            </div>
            {employee ? (
              <span className={`status-pill status-${employee.status.toLowerCase()}`}>{employee.status.replace("_", " ")}</span>
            ) : (
              <span className="status-pill status-pending">Awaiting assignment</span>
            )}
          </div>

          {!completion.complete ? (
            <div className="payroll-warning" role="note">
              <p>
                Your profile is {completion.percent}% complete. Still needed: {completion.missing.join(", ")}.
              </p>
              <Link className="text-link" href="/profile">Complete your profile</Link>
            </div>
          ) : null}

          {employee ? (
            <section className="stats-grid" aria-label="My work summary">
              <article className="stat-card">
                <span className="stat-label">Position</span>
                <strong className="stat-value">{employee.position.title}</strong>
                <div className="stat-foot"><span>{employee.department.name} · {employee.status}</span></div>
              </article>
              <article className="stat-card">
                <span className="stat-label">Today&apos;s attendance</span>
                <strong className="stat-value">{attendance?.status ?? "Not recorded"}</strong>
                <div className="stat-foot">
                  <span>{attendance?.clockIn ? `Clocked in at ${attendance.clockIn.toISOString().slice(11, 16)} UTC` : "No clock-in recorded"}</span>
                </div>
              </article>
            </section>
          ) : (
            <section className="panel profile-details" aria-label="Assignment status">
              <h2>Waiting for your department</h2>
              <p className="field-hint">
                HR will place you in a department based on your profile. Attendance, leave and payslips
                become available as soon as that is done.
              </p>
            </section>
          )}

          <section className="panel profile-details" style={{ marginTop: 20 }}>
            <h2>Employee information</h2>
            <dl>
              <div><dt>Work email</dt><dd>{session.user.email}</dd></div>
              <div><dt>Job title</dt><dd>{profile?.jobTitle || "Not provided"}</dd></div>
              <div><dt>Phone</dt><dd>{employee?.phone ?? (profile?.phone || "Not provided")}</dd></div>
              {employee ? (
                <>
                  <div><dt>Start date</dt><dd>{employee.startDate.toISOString().slice(0, 10)}</dd></div>
                  <div><dt>Leave allowance</dt><dd>30 days per calendar year</dd></div>
                </>
              ) : null}
            </dl>
            <p style={{ marginTop: 16 }}>
              <Link className="text-link" href="/profile">Edit my profile</Link>
            </p>
          </section>
        </div>
      </section>
    </main>
  );
}