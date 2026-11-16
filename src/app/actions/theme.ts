"use server";

import { cookies } from "next/headers";
import { themeSchema, type Theme } from "@/lib/theme";

export async function setTheme(value: unknown): Promise<{ ok: true; theme: Theme } | { ok: false; message: string }> {
  const parsed = themeSchema.safeParse(value);
  if (!parsed.success) return { ok: false, message: "Choose a valid theme." };
  (await cookies()).set("theme", parsed.data, {
    maxAge: 60 * 60 * 24 * 365,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  return { ok: true, theme: parsed.data };
}
