"use client";

import { useState } from "react";
import { createLeaveRequest } from "@/app/actions/leave";

export function LeaveRequestForm() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(formData: FormData) {
    setError(null);
    setSuccess(false);
    setIsSubmitting(true);
    try {
      await createLeaveRequest({
        startDate: formData.get("startDate"),
        endDate: formData.get("endDate"),
        leaveType: formData.get("leaveType"),
        reason: formData.get("reason"),
      });
      setSuccess(true);
      (document.getElementById("leave-request-form") as HTMLFormElement | null)?.reset();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Leave request could not be submitted.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form id="leave-request-form" className="leave-form" action={submit}>
      <div className="leave-form-grid">
        <label className="form-field"><span>From</span><input name="startDate" required type="date" /></label>
        <label className="form-field"><span>To</span><input name="endDate" required type="date" /></label>
      </div>
      <label className="form-field"><span>Leave type</span><select defaultValue="ANNUAL" name="leaveType"><option value="ANNUAL">Annual leave · counts toward 30 days</option><option value="SICK">Sick leave · separate allowance</option><option value="PERSONAL">Personal leave · counts toward 30 days</option><option value="UNPAID">Unpaid leave · counts toward 30 days</option></select></label>
      <label className="form-field"><span>Reason</span><textarea name="reason" maxLength={500} required rows={3} /></label>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {success ? <p className="auth-success" role="status">Request submitted for approval.</p> : null}
      <button className="primary-button" disabled={isSubmitting} type="submit">{isSubmitting ? "Submitting..." : "Request leave"}</button>
    </form>
  );
}
