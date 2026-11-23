export type EmailDraft = { subject: string; body: string };

type Mode = "ONSITE" | "VIDEO" | "PHONE";

export function interviewDraft(a: {
  name: string;
  jobTitle: string;
  whenText: string;
  durationMin: number;
  mode: Mode;
  locationOrLink: string | null;
}): EmailDraft {
  const how =
    a.mode === "VIDEO"
      ? `Video call. Link: ${a.locationOrLink ?? "we will send it shortly"}`
      : a.mode === "ONSITE"
        ? `In person at: ${a.locationOrLink ?? "location to be confirmed"}`
        : `Phone call${a.locationOrLink ? ` (${a.locationOrLink})` : ""}`;

  return {
    subject: `Interview invitation: ${a.jobTitle}`,
    body: [
      `Dear ${a.name},`,
      "",
      `Thank you for your interest in the ${a.jobTitle} position. We would like to invite you to an interview.`,
      "",
      `When: ${a.whenText}`,
      `Duration: about ${a.durationMin} minutes`,
      `Format: ${how}`,
      "",
      "Please reply to confirm that this time works for you, or suggest an alternative.",
      "",
      "Kind regards,",
      "HR Team",
    ].join("\n"),
  };
}

// Sent when HR makes an offer. No link here: the account is only created at the hire step.
export function offerDraft(a: { name: string; jobTitle: string }): EmailDraft {
  return {
    subject: `Job offer: ${a.jobTitle}`,
    body: [
      `Dear ${a.name},`,
      "",
      `Thank you for taking the time to interview with us. We are pleased to offer you the position of ${a.jobTitle}.`,
      "",
      "Please reply to this email to let us know whether you accept the offer. Once you confirm, we will send you a separate email with a link to set up your account.",
      "",
      "If you have any questions, just reply and we will be happy to help.",
      "",
      "Kind regards,",
      "HR Team",
    ].join("\n"),
  };
}

export function inviteDraft(a: {
  name: string;
  jobTitle: string;
  placement: string | null;
  inviteUrl: string;
  expiresText: string;
}): EmailDraft {
  return {
    subject: `Welcome aboard: ${a.jobTitle}`,
    body: [
      `Dear ${a.name},`,
      "",
      `We are delighted to welcome you as ${a.jobTitle}${a.placement ? ` (${a.placement})` : ""}.`,
      "",
      "To get started, set your password and review your profile using the link below. We pre-filled your profile from your CV, so please check it and save it.",
      "",
      a.inviteUrl,
      "",
      `The link can be used once and expires on ${a.expiresText}.`,
      "",
      "Kind regards,",
      "HR Team",
    ].join("\n"),
  };
}