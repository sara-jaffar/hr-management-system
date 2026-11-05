"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuditAction, EmployeeStatus } from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth-authorization";
import { parseExtractedCv } from "@/lib/cv-schema";
import { buildInviteUrl, createInvitationRecords, DuplicateUserError, reissueInvitation, requestContext } from "@/lib/invitations";
import { prisma } from "@/lib/prisma";
import { draftFromCv } from "@/lib/profile";
import { failure, UserFacingError, type ActionResult } from "@/lib/recruitment-failure";
import { moveStage } from "@/lib/recruitment-workflow";

const INVITE_TTL_HOURS = 7 * 24;

export type InviteOutcome = {
  name: string;
  email: string;
  jobTitle: string;
  inviteUrl: string;
  expiresAt: string; // ISO
};
export type HireOutcome = InviteOutcome & { placement: string | null };

const hireSchema = z.object({
  matchId: z.string().min(1).max(40),
  name: z.string().trim().min(2, "Enter the person's name.").max(100),
  email: z.string().trim().email("Enter a valid email address.").max(320),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a start date.")
    .refine((v) => !Number.isNaN(new Date(`${v}T00:00:00.000Z`).getTime()), "Choose a valid start date."),
});

function refresh() {
  revalidatePath("/recruitment", "layout");
  revalidatePath("/admin/people");
  revalidatePath("/employees");
}

// OFFERED -> HIRED in ONE transaction: account + invitation, profile prefilled from the CV,
// optional department assignment, stage change and audit trail. All of it or none of it.
export async function hireCandidate(input: unknown): Promise<ActionResult<HireOutcome>> {
  try {
    const actor = await requirePermission("recruitment:manage");
    const parsed = hireSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the hire details." };
    const d = parsed.data;
    const context = await requestContext();

    const outcome = await prisma.$transaction(
      async (tx) => {
        const match = await tx.jobMatch.findUnique({
          where: { id: d.matchId },
          select: {
            stage: true,
            offerDecision: true,
            candidate: {
              select: {
                fileName: true,
                extracted: true,
                file: { select: { data: true, sizeBytes: true } },
              },
            },
            job: {
              select: {
                id: true,
                title: true,
                headcount: true,
                departmentId: true,
                positionId: true,
                department: { select: { name: true, deletedAt: true, managerId: true } },
                position: { select: { title: true, deletedAt: true, departmentId: true } },
              },
            },
          },
        });
        if (!match) throw new UserFacingError("Candidate not found for this job.");
        if (match.stage !== "OFFERED") {
          throw new UserFacingError("Make an offer first. Only candidates with an offer can be hired.");
        }
        if (match.offerDecision !== "ACCEPTED") {
          throw new UserFacingError("Wait for the department manager to approve this offer before hiring.");
        }

        const hired = await tx.jobMatch.count({ where: { jobId: match.job.id, stage: "HIRED" } });
        if (hired >= match.job.headcount) {
          throw new UserFacingError("All openings for this job are filled. Increase the number of openings first.");
        }

        const jobTitle = match.job.position?.title ?? match.job.title;

        // 1. Account + invitation
        let invite: { userId: string; rawToken: string; expiresAt: Date };
        try {
          invite = await createInvitationRecords(tx, {
            actorId: actor.user.id,
            name: d.name,
            email: d.email,
            role: "EMPLOYEE",
            ttlHours: INVITE_TTL_HOURS,
            ...context,
            metadata: { source: "recruitment", matchId: d.matchId },
          });
        } catch (err) {
          if (err instanceof DuplicateUserError) {
            throw new UserFacingError("An account with this email already exists. Use a different email.");
          }
          throw err;
        }

        // 2. Profile prefilled from the CV (the employee reviews and confirms it after logging in)
        const draft = draftFromCv(parseExtractedCv(match.candidate.extracted));
        const profile = await tx.employeeProfile.create({
          data: {
            userId: invite.userId,
            jobTitle,
            phone: draft.phone || null,
            location: draft.location || null,
            summary: draft.summary || null,
            links: draft.links,
            skills: draft.skills,
            education: draft.education,
            languages: draft.languages,
            certifications: draft.certifications,
            experience: JSON.parse(JSON.stringify(draft.experience)),
            totalExperienceYears: draft.totalExperienceYears,
            cvFileName: match.candidate.fileName,
            cvParsedAt: new Date(),
          },
          select: { id: true },
        });
        if (match.candidate.file) {
          await tx.profileCvFile.create({
            data: {
              profileId: profile.id,
              data: new Uint8Array(match.candidate.file.data),
              sizeBytes: match.candidate.file.sizeBytes,
            },
          });
        }

        // 3. Department assignment, only when the job has both a department and a position.
        // Otherwise the person shows up in the unassigned queue after setting a password.
        const { department, position } = match.job;
        let placement: string | null = null;
        if (
          match.job.departmentId &&
          match.job.positionId &&
          department &&
          !department.deletedAt &&
          position &&
          !position.deletedAt &&
          position.departmentId === match.job.departmentId
        ) {
          const manager = department.managerId
            ? await tx.employee.findFirst({
                where: {
                  id: department.managerId,
                  deletedAt: null,
                  departmentId: match.job.departmentId,
                  user: { role: "MANAGER", status: "ACTIVE" },
                },
                select: { id: true },
              })
            : null;

          await tx.employee.create({
            data: {
              userId: invite.userId,
              departmentId: match.job.departmentId,
              positionId: match.job.positionId,
              managerId: manager?.id ?? null,
              status: EmployeeStatus.ACTIVE,
              startDate: new Date(`${d.startDate}T00:00:00.000Z`),
            },
          });
          await tx.auditLog.create({
            data: {
              action: AuditAction.EMPLOYEE_CREATED,
              success: true,
              actorId: actor.user.id,
              subjectId: invite.userId,
              metadata: { source: "recruitment" },
            },
          });
          placement = `${department.name} › ${position.title}`;
        }

        // 4. Stage change and link back to the new account
        await moveStage(tx, d.matchId, "HIRED", actor.user.id, `Hired. Invitation created for ${d.email}.`);
        await tx.jobMatch.update({ where: { id: d.matchId }, data: { hiredUserId: invite.userId } });

        return { rawToken: invite.rawToken, expiresAt: invite.expiresAt, jobTitle, placement };
      },
      { timeout: 15_000 },
    );

    refresh();
    return {
      ok: true,
      data: {
        name: d.name,
        email: d.email,
        jobTitle: outcome.jobTitle,
        inviteUrl: buildInviteUrl(outcome.rawToken),
        expiresAt: outcome.expiresAt.toISOString(),
        placement: outcome.placement,
      },
    };
  } catch (err) {
    return failure(err);
  }
}

// The link is only ever shown once, so a lost link needs a new one. Works until the password is set.
export async function regenerateHireInvite(matchId: string): Promise<ActionResult<InviteOutcome>> {
  try {
    const actor = await requirePermission("recruitment:manage");
    const match = await prisma.jobMatch.findUnique({
      where: { id: matchId },
      select: {
        stage: true,
        hiredUser: { select: { id: true, name: true, email: true, status: true } },
        job: { select: { title: true, position: { select: { title: true } } } },
      },
    });
    if (!match || match.stage !== "HIRED" || !match.hiredUser) {
      return { ok: false, message: "This candidate has not been hired." };
    }
    if (match.hiredUser.status !== "INVITED") {
      return { ok: false, message: "This person has already set a password." };
    }

    const user = match.hiredUser;
    const context = await requestContext();
    const issued = await prisma.$transaction((tx) =>
      reissueInvitation(tx, { userId: user.id, actorId: actor.user.id, ttlHours: INVITE_TTL_HOURS, ...context }),
    );

    refresh();
    return {
      ok: true,
      data: {
        name: user.name,
        email: user.email,
        jobTitle: match.job.position?.title ?? match.job.title,
        inviteUrl: buildInviteUrl(issued.rawToken),
        expiresAt: issued.expiresAt.toISOString(),
      },
    };
  } catch (err) {
    return failure(err);
  }
}