import Link from "next/link";
import { Users } from "lucide-react";
import { listEmployees } from "@/app/actions/employees";
import { AppSidebar } from "@/components/app-sidebar";

export const instant = false;

type EmployeesPageProps = {
  searchParams: Promise<{
    search?: string;
    status?: string;
    page?: string;
  }>;
};

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

function pageUrl(search: string, status: string, page: number): string {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (status !== "CURRENT") params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/employees?${query}` : "/employees";
}

export default async function EmployeesPage({ searchParams }: EmployeesPageProps) {
  const params = await searchParams;
  const search = params.search?.trim() ?? "";
  const status = ["CURRENT", "ALL", "ACTIVE", "ON_LEAVE", "TERMINATED"].includes(params.status ?? "")
    ? (params.status ?? "CURRENT")
    : "CURRENT";
  const page = Number.isInteger(Number(params.page)) && Number(params.page) > 0
    ? Number(params.page)
    : 1;
  const result = await listEmployees({ search, status, page, pageSize: 20 });

  return (
    <main className="app-shell">
      <AppSidebar activePage="employees" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>Employees</strong>
          </div>
        </header>

        <div className="page-content workflow-page">
          <div className="workflow-heading">
            <div>
              <p className="eyebrow">PEOPLE OPERATIONS</p>
              <h1>Employees</h1>
              <p className="page-subtitle">Employee records stored in PostgreSQL.</p>
            </div>
          </div>

          <form className="directory-filters" method="get">
            <label className="directory-search">
              <span className="sr-only">Search employees</span>
              <input defaultValue={search} name="search" placeholder="Search employees" type="search" />
            </label>
            <label className="form-field">
              <span className="sr-only">Status</span>
              <select defaultValue={status} name="status">
                <option value="CURRENT">Current accounts</option>
                <option value="ALL">All active records</option>
                <option value="ACTIVE">Active</option>
                <option value="ON_LEAVE">On leave</option>
                <option value="TERMINATED">Deactivated</option>
              </select>
            </label>
            <button className="secondary-button" type="submit">Filter</button>
          </form>

          <section className="panel workflow-table-panel" aria-label="Employee directory">
            <div className="workflow-table-toolbar">
              <div>
                <h2>Directory</h2>
                <p>{result.total} employee records</p>
              </div>
              <Users size={20} />
            </div>
            <div className="table-scroll">
              <table className="directory-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Department</th>
                    <th>Position</th>
                    <th>Manager</th>
                    <th>Status</th>
                    <th>Start date</th>
                  </tr>
                </thead>
                <tbody>
                  {result.employees.map((employee) => (
                    <tr key={employee.id}>
                      <td>
                        <strong>{employee.user.name}</strong>
                        <small>{employee.user.email}</small>
                      </td>
                      <td>{employee.department.name}</td>
                      <td>{employee.position.title}</td>
                      <td>{employee.manager?.user.name ?? "—"}</td>
                      <td>{employee.status}</td>
                      <td>{formatDate(employee.startDate)}</td>
                    </tr>
                  ))}
                  {result.employees.length === 0 ? (
                    <tr><td colSpan={6}>No employees match these filters.</td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            {result.totalPages > 1 ? (
              <nav className="pagination" aria-label="Employee pages">
                {page > 1 ? <Link href={pageUrl(search, status, page - 1)}>Previous</Link> : null}
                <span>Page {page} of {result.totalPages}</span>
                {page < result.totalPages ? <Link href={pageUrl(search, status, page + 1)}>Next</Link> : null}
              </nav>
            ) : null}
          </section>
        </div>
      </section>
    </main>
  );
}
