import { AuthorizationError } from "@/lib/auth-authorization";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string };

export function actionFailure(scope: string, err: unknown): { ok: false; message: string } {
  if (err instanceof AuthorizationError) return { ok: false, message: err.message };
  // requireSession() uses redirect(), which works by throwing. Never swallow it.
  if (
    typeof err === "object" &&
    err &&
    "digest" in err &&
    String((err as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  ) {
    throw err;
  }
  console.error(`[${scope}]`, err);
  return { ok: false, message: "Something went wrong. Please try again." };
}