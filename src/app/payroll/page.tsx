import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { requireSession } from "@/lib/auth-authorization";
import { formatMinorUnits, type CurrencyCode } from "@/lib/payroll-calculation";
import { listOwnPayslipsAction, listPayrollRunsAction, listSalaryStructuresAction } from "@/app/actions/payroll";

export const instant = false;

function formatAmount(amount: number, currency: string): string {
  if (!Object.hasOwn({ BHD: true, EUR: true, GBP: true, JPY: true, USD: true }, currency)) {
    return "Unsupported currency";
  }
  return formatMinorUnits(amount, currency as CurrencyCode);
}

export default async function PayrollPage() {
  const session = await requireSession();
  const isEmployee = session.user.role === "EMPLOYEE";
  const payslips = isEmployee ? await listOwnPayslipsAction() : null;
  const runs = isEmployee ? null : await listPayrollRunsAction();
  const salaries = isEmployee ? null : await listSalaryStructuresAction();

  return (
    <div className="app-shell">
      <AppSidebar activePage="payroll" />
      <main className="page-content">
        <header className="page-header">
          <div>
            <p className="eyebrow">Payroll <span className="coming-soon-badge">Coming soon</span></p>
            <h1>{isEmployee ? "My payslips" : "Payroll runs"}</h1>
            <p className="page-subtitle">
              {isEmployee
                ? "Review finalized payslips assigned to your employee profile."
                : "Review payroll runs and their finalization state."}
            </p>
          </div>
          <Link className="button button-secondary" href="/dashboard">Back to dashboard</Link>
        </header>

        {isEmployee ? (
          <section className="table-card" aria-label="Payslips">
            <table className="workflow-table">
              <thead>
                <tr><th>Month</th><th>Status</th><th>Gross</th><th>Deductions</th><th>Net</th></tr>
              </thead>
              <tbody>
                {payslips?.length ? payslips.map((payslip) => (
                  <tr key={payslip.id}>
                    <td>{payslip.payrollRun.month}</td>
                    <td>{payslip.payrollRun.status}</td>
                    <td>{formatAmount(payslip.grossMinorUnits, payslip.currency)}</td>
                    <td>{formatAmount(payslip.totalDeductionsMinorUnits, payslip.currency)}</td>
                    <td>{formatAmount(payslip.netMinorUnits, payslip.currency)}</td>
                  </tr>
                )) : <tr><td className="empty-state" colSpan={5}>No payslips are available.</td></tr>}
              </tbody>
            </table>
          </section>
        ) : (
          <>
          <section className="table-card" aria-label="Payroll runs">
            <table className="workflow-table">
              <thead>
                <tr><th>Month</th><th>Status</th><th>Payslips</th><th>Finalized</th></tr>
              </thead>
              <tbody>
                {runs?.length ? runs.map((run) => (
                  <tr key={run.id}>
                    <td>{run.month}</td>
                    <td>{run.status}</td>
                    <td>{run.payslipCount}</td>
                    <td>{run.finalizedAt ? new Date(run.finalizedAt).toLocaleString() : "Not finalized"}</td>
                  </tr>
                )) : <tr><td className="empty-state" colSpan={4}>No payroll runs are available.</td></tr>}
              </tbody>
            </table>
          </section>
          <section className="table-card" aria-label="Bahrain salary structures">
            <div className="panel-heading"><div><h2>Bahrain salary structures</h2><p>All salary values are stored and displayed in BHD with three decimal places.</p></div></div>
            <table className="workflow-table">
              <thead><tr><th>Employee</th><th>Effective from</th><th>Base salary</th><th>Currency</th></tr></thead>
              <tbody>{salaries?.length ? salaries.map((salary) => <tr key={salary.id}><td>{salary.employee.user.name}</td><td>{salary.effectiveFrom}</td><td>{formatAmount(salary.baseSalaryMinorUnits, salary.currency)}</td><td>{salary.currency}</td></tr>) : <tr><td className="empty-state" colSpan={4}>No salary structures are available.</td></tr>}</tbody>
            </table>
          </section>
          </>
        )}
      </main>
    </div>
  );
}
