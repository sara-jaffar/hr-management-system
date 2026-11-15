import "server-only";

export type EmailMessage = { to: string; subject: string; text: string };
export type SendResult =
  | { ok: true; provider: string; providerId: string | null }
  | { ok: false; provider: string; error: string };

async function viaResend(message: EmailMessage): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) {
    return { ok: false, provider: "resend", error: "RESEND_API_KEY and EMAIL_FROM must be set." };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [message.to], subject: message.subject, text: message.text }),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok) {
    return { ok: false, provider: "resend", error: (body.message ?? `HTTP ${res.status}`).slice(0, 300) };
  }
  return { ok: true, provider: "resend", providerId: body.id ?? null };
}

async function viaConsole(message: EmailMessage): Promise<SendResult> {
  console.info(`[email:console] to=${message.to} subject=${message.subject}\n${message.text}`);
  return { ok: true, provider: "console", providerId: null };
}

export async function deliverEmail(message: EmailMessage): Promise<SendResult> {
  try {
    return process.env.EMAIL_PROVIDER === "resend" ? await viaResend(message) : await viaConsole(message);
  } catch (err) {
    return { ok: false, provider: process.env.EMAIL_PROVIDER ?? "console", error: String(err).slice(0, 300) };
  }
}