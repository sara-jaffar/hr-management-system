"use server";

import { setInvitedUserPassword } from "@/lib/password-setup";

export async function setPassword(input: unknown) {
  return setInvitedUserPassword(input);
}
