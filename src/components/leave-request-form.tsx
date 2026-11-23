"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createLeaveRequest } from "@/app/actions/leave";
import { authClient } from "@/lib/auth-client";
import { useEmployees } from "@/hooks/use-employees";

function workingDays(start: string, end: string): number {
  if (!start || !end || end < start) return 0;
  let count = 0;
  const cursor = new Date(`${start}T00:00:00.000Z`);
  const finish = new Date(`${end}T00:00:00.000Z`);
  while (cursor <= finish) {
    if (![5, 6].includes(cursor.getUTCDay())) count += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

export function LeaveRequestForm({ onSuccess }: { onSuccess?: () => void }) {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const { employees } = useEmployees();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const days = useMemo(() => workingDays(start, end), [start, end]);
  const canCreateForEmployee =
    session?.user && "role" in session.user &&
    (session.user.role === "HR_ADMIN" || session.user.role === "SUPER_ADMIN");

  async function submit(formData: FormData) {
    setError(null);
    setSuccess(false);
    setIsSubmitting(true);
    const result = await createLeaveRequest({
      startDate: formData.get("startDate"),
      endDate: formData.get("endDate"),
      type: formData.get("type"),
      reason: formData.get("reason"),
      ...(employeeId ? { employeeId } : {}),
    });
    if (result.ok) {
      setSuccess(true);
      setStart("");
      setEnd("");
      setEmployeeId("");
      (document.getElementById("leave-request-form") as HTMLFormElement | null)?.reset();
      window.dispatchEvent(new Event("leave-request-created"));
      router.refresh();
      onSuccess?.();
    } else setError(result.message);
    setIsSubmitting(false);
  }

  return (
    <form id="leave-request-form" className="leave-form" action={submit}>
      {canCreateForEmployee ? (
        <label className="form-field">
          <span>Employee</span>
          <select name="employeeId" onChange={(event) => setEmployeeId(event.target.value)} value={employeeId}>
            <option value="">My own leave</option>
            {employees
              .filter((employee) => employee.status !== "Inactive")
              .map((employee) => (
                <option key={employee.id} value={employee.id}>{employee.name} · {employee.department}</option>
              ))}
          </select>
        </label>
      ) : null}
      <div className="leave-form-grid">
        <label className="form-field"><span>From</span><input name="startDate" onChange={(event) => setStart(event.target.value)} required type="date" value={start} /></label>
        <label className="form-field"><span>To</span><input name="endDate" onChange={(event) => setEnd(event.target.value)} required type="date" value={end} /></label>
      </div>
      <p className="leave-day-count" aria-live="polite">{days ? `${days} working day${days === 1 ? "" : "s"} · Friday and Saturday weekends` : "Select dates to calculate working days"}</p>
      <label className="form-field"><span>Leave type</span><select defaultValue="ANNUAL" name="type"><option value="ANNUAL">Annual leave · uses annual balance</option><option value="SICK">Sick leave · separate allowance</option><option value="PERSONAL">Personal leave · uses annual balance</option><option value="UNPAID">Unpaid leave · uses annual balance</option></select></label>
      <label className="form-field"><span>Reason</span><textarea name="reason" maxLength={500} required rows={4} /></label>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {success ? <p className="auth-success" role="status">Leave request submitted.</p> : null}
      <button className="primary-button" disabled={isSubmitting} type="submit">{isSubmitting ? "Submitting..." : "Submit request"}</button>
    </form>
  );
}
