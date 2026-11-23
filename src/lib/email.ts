import "server-only";

export type EmailMessage = { to: string; subject: string; text: string };
export type SendResult =
  | { ok: true; provider: string; providerId: string | null }
  | { ok: false; provider: string; error: string };

// Development only: emails are printed to the server console instead of being sent.
export async function deliverEmail(message: EmailMessage): Promise<SendResult> {
  console.info(`[email:console] to=${message.to} subject=${message.subject}\n${message.text}`);
  return { ok: true, provider: "console", providerId: null };
}