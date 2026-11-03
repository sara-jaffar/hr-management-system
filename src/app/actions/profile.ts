"use server";

import { revalidatePath } from "next/cache";
import { AuditAction } from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth-authorization";
import { actionFailure, type ActionResult } from "@/lib/action-result";
import { extractCv } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import { draftFromCv, EMPTY_PROFILE, profileCompletion, readProfile } from "@/lib/profile";
import { profileFieldsSchema, type ProfileValues } from "@/lib/profile-schemas";

const MAX_BYTES = 5 * 1024 * 1024;
const CV_COOLDOWN_MS = 15_000; // protects the shared Gemini quota

export type MyProfile = {
  values: ProfileValues;
  cvFileName: string | null;
  completedAt: string | null;
  completion: ReturnType<typeof profileCompletion>;
};

export async function getMyProfile(): Promise<MyProfile> {
  const session = await requirePermission("profile:edit-own");
  const row = await prisma.employeeProfile.findUnique({ where: { userId: session.user.id } });
  const values = row ? readProfile(row) : EMPTY_PROFILE;
  return {
    values,
    cvFileName: row?.cvFileName ?? null,
    completedAt: row?.completedAt?.toISOString() ?? null,
    completion: profileCompletion(values),
  };
}

// Reads a CV with Gemini and returns a DRAFT. Nothing in the profile fields is
// written here: the user reviews the draft and confirms with saveMyProfile().
export async function analyzeProfileCv(
  formData: FormData,
): Promise<ActionResult<{ fileName: string; draft: ProfileValues }>> {
  try {
    const session = await requirePermission("profile:edit-own");
    const userId = session.user.id;

    const file = formData.get("cv");
    if (!(file instanceof File)) return { ok: false, message: "No file received." };
    if (file.size === 0 || file.size > MAX_BYTES) return { ok: false, message: "The PDF must be under 5MB." };

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
      return { ok: false, message: "Only PDF files are supported." };
    }

    const fileName = file.name.replace(/[^\p{L}\p{N}._ -]/gu, "").slice(0, 120) || "cv.pdf";

    const previous = await prisma.employeeProfile.findUnique({ where: { userId }, select: { cvParsedAt: true } });
    if (previous?.cvParsedAt && Date.now() - previous.cvParsedAt.getTime() < CV_COOLDOWN_MS) {
      return { ok: false, message: "Please wait a few seconds before uploading again." };
    }

    // Claim the cooldown before the slow Gemini call so double clicks cannot stack requests.
    const profile = await prisma.employeeProfile.upsert({
      where: { userId },
      create: { userId, cvFileName: fileName, cvParsedAt: new Date() },
      update: { cvFileName: fileName, cvParsedAt: new Date() },
      select: { id: true },
    });

    const extracted = await extractCv(buffer);
    if (extracted.textQuality === "poor") {
      return { ok: false, message: "We could not read this PDF. Try a text-based CV instead of a scan." };
    }

    const bytes = new Uint8Array(buffer);
    await prisma.$transaction([
      prisma.profileCvFile.upsert({
        where: { profileId: profile.id },
        create: { profileId: profile.id, data: bytes, sizeBytes: buffer.length },
        update: { data: bytes, sizeBytes: buffer.length },
      }),
      prisma.auditLog.create({
        data: { action: AuditAction.PROFILE_CV_PARSED, success: true, actorId: userId, subjectId: userId },
      }),
    ]);

    return { ok: true, data: { fileName, draft: draftFromCv(extracted) } };
  } catch (err) {
    return actionFailure("profile", err);
  }
}

export async function saveMyProfile(input: unknown): Promise<ActionResult<{ complete: boolean }>> {
  try {
    const session = await requirePermission("profile:edit-own");
    const parsed = profileFieldsSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the highlighted fields." };
    }

    const data = parsed.data;
    const { complete } = profileCompletion({
      ...data,
      phone: data.phone ?? "",
      location: data.location ?? "",
      summary: data.summary ?? "",
    });

    const fields = {
      jobTitle: data.jobTitle,
      phone: data.phone,
      location: data.location,
      summary: data.summary,
      links: data.links,
      skills: data.skills,
      education: data.education,
      languages: data.languages,
      certifications: data.certifications,
      experience: JSON.parse(JSON.stringify(data.experience)),
      totalExperienceYears: data.totalExperienceYears,
    };

    const existing = await prisma.employeeProfile.findUnique({
      where: { userId: session.user.id },
      select: { completedAt: true },
    });
    const completedAt = complete ? (existing?.completedAt ?? new Date()) : null;

    await prisma.$transaction([
      prisma.employeeProfile.upsert({
        where: { userId: session.user.id },
        create: { userId: session.user.id, ...fields, completedAt },
        update: { ...fields, completedAt },
      }),
      prisma.auditLog.create({
        data: { action: AuditAction.PROFILE_UPDATED, success: true, actorId: session.user.id, subjectId: session.user.id },
      }),
    ]);

    revalidatePath("/profile");
    revalidatePath("/employee");
    return { ok: true, data: { complete } };
  } catch (err) {
    return actionFailure("profile", err);
  }
}