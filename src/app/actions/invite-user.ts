"use server";

import { createInvite } from "@/lib/invitations";

export async function inviteUser(input: unknown) {
  return createInvite(input);
}
