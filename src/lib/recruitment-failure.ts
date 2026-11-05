import { AuthorizationError } from "@/lib/auth-authorization";
import { StageError } from "@/lib/recruitment-stages";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string };

// For business-rule problems the user should read, such as "All openings are filled".
export class UserFacingError extends Error {}

export function failure(err: unknown): { ok: false; message: string } {
  if (err instanceof AuthorizationError || err instanceof StageError || err instanceof UserFacingError) {
    return { ok: false, message: err.message };
  }
  // requireSession() redirects by throwing. Never swallow it.
  if (
    typeof err === "object" &&
    err &&
    "digest" in err &&
    String((err as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  ) {
    throw err;
  }
  console.error("[recruitment]", err);
  return { ok: false, message: "Something went wrong. Please try again." };
}