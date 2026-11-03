import "dotenv/config";

import argon2 from "argon2";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { EmployeeStatus, LeaveApprovalStage, LeaveApprovalStatus, LeaveRequestStatus, LeaveType, Role, UserStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

const seedPasswordSchema = z
  .string()
  .min(12, "SEED_DEV_PASSWORD must be at least 12 characters long.");

type SeedAccount = {
  userId: string;
  name: string;
  email: string;
  role: Role;
  department: string;
  position: string;
  status: EmployeeStatus;
  startDate: Date;
  phone: string;
  managerUserId?: string;
};

type SeedProfile = {
  location: string;
  summary: string;
  skills: string[];
  education: string[];
  languages: string[];
  certifications: string[];
  experience: {
    title: string;
    company: string;
    kind: "job" | "internship" | "freelance" | "other";
    start: string;
    end: string | null;
    summary: string;
  }[];
  totalExperienceYears: number;
};

const defaultProfile = (account: SeedAccount, skills: string[], summary: string): SeedProfile => ({
  location: "Manama, Bahrain",
  summary,
  skills,
  education: ["Bachelor of Business Administration"],
  languages: ["Arabic", "English"],
  certifications: [],
  experience: [{
    title: account.position,
    company: "Acme HRMS",
    kind: "job",
    start: account.startDate.toISOString().slice(0, 7),
    end: null,
    summary: `Responsible for ${account.position.toLowerCase()} responsibilities at Acme HRMS.`,
  }],
  totalExperienceYears: Math.max(1, new Date().getUTCFullYear() - account.startDate.getUTCFullYear()),
});

const seedAccounts: readonly SeedAccount[] = [
  {
    userId: "seed-role-superadmin",
    name: "Alex Stone",
    email: "superadmin@example.test",
    role: Role.SUPER_ADMIN,
    department: "Executive",
    position: "System Administrator",
    status: EmployeeStatus.ACTIVE,
    startDate: new Date("2022-01-10T00:00:00.000Z"),
    phone: "+973 3600 1001",
  },
  {
    userId: "seed-role-hr",
    name: "Jamie Brooks",
    email: "hr@example.test",
    role: Role.HR_ADMIN,
    department: "People Operations",
    position: "HR Administrator",
    status: EmployeeStatus.ACTIVE,
    startDate: new Date("2022-02-14T00:00:00.000Z"),
    phone: "+973 3600 1002",
  },
  {
    userId: "seed-role-hr-2",
    name: "Noor Al Khalifa",
    email: "hr2@example.test",
    role: Role.HR_ADMIN,
    department: "People Operations",
    position: "People Operations Specialist",
    status: EmployeeStatus.ACTIVE,
    startDate: new Date("2023-03-06T00:00:00.000Z"),
    phone: "+973 3600 1010",
  },
  {
    userId: "seed-role-manager",
    name: "Morgan Lee",
    email: "manager@example.test",
    role: Role.MANAGER,
    department: "Engineering",
    position: "Engineering Manager",
    status: EmployeeStatus.ACTIVE,
    startDate: new Date("2022-08-01T00:00:00.000Z"),
    phone: "+973 3600 1003",
  },
  {
    userId: "seed-role-manager-2",
    name: "Casey Patel",
    email: "manager2@example.test",
    role: Role.MANAGER,
    department: "Customer Success",
    position: "Customer Success Manager",
    status: EmployeeStatus.ACTIVE,
    startDate: new Date("2022-09-12T00:00:00.000Z"),
    phone: "+973 3600 1006",
  },
  {
    userId: "seed-role-employee-1",
    name: "Jordan Kim",
    email: "employee1@example.test",
    role: Role.EMPLOYEE,
    department: "Engineering",
    position: "Frontend Developer",
    status: EmployeeStatus.ACTIVE,
    startDate: new Date("2023-01-16T00:00:00.000Z"),
    phone: "+973 3600 1004",
    managerUserId: "seed-role-manager",
  },
  {
    userId: "seed-role-employee-2",
    name: "Taylor Reed",
    email: "employee2@example.test",
    role: Role.EMPLOYEE,
    department: "Engineering",
    position: "QA Specialist",
    status: EmployeeStatus.ACTIVE,
    startDate: new Date("2023-04-03T00:00:00.000Z"),
    phone: "+973 3600 1005",
    managerUserId: "seed-role-manager",
  },
  {
    userId: "seed-role-employee-3",
    name: "Riley Morgan",
    email: "employee3@example.test",
    role: Role.EMPLOYEE,
    department: "Customer Success",
    position: "Customer Success Specialist",
    status: EmployeeStatus.ACTIVE,
    startDate: new Date("2023-05-22T00:00:00.000Z"),
    phone: "+973 3600 1007",
    managerUserId: "seed-role-manager-2",
  },
  {
    userId: "seed-role-employee-4",
    name: "Avery Johnson",
    email: "employee4@example.test",
    role: Role.EMPLOYEE,
    department: "Customer Success",
    position: "Onboarding Specialist",
    status: EmployeeStatus.ACTIVE,
    startDate: new Date("2023-07-10T00:00:00.000Z"),
    phone: "+973 3600 1008",
    managerUserId: "seed-role-manager-2",
  },
  {
    userId: "seed-role-employee-5",
    name: "Samira Hassan",
    email: "employee5@example.test",
    role: Role.EMPLOYEE,
    department: "Engineering",
    position: "Backend Developer",
    status: EmployeeStatus.ACTIVE,
    startDate: new Date("2024-02-05T00:00:00.000Z"),
    phone: "+973 3600 1009",
    managerUserId: "seed-role-manager",
  },
];

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed development role accounts in production.");
  }

  const passwordResult = seedPasswordSchema.safeParse(process.env.SEED_DEV_PASSWORD);
  if (!passwordResult.success) {
    throw new Error(passwordResult.error.issues[0]?.message ?? "SEED_DEV_PASSWORD is invalid.");
  }

  const now = new Date();
  const passwordHash = await argon2.hash(passwordResult.data);

  await prisma.$transaction(async (transaction) => {
    const departmentIds = new Map<string, string>();
    const positionIds = new Map<string, string>();

    for (const account of seedAccounts) {
      const department = await transaction.department.upsert({
        where: { name: account.department },
        update: { deletedAt: null, updatedAt: now },
        create: {
          id: randomUUID(),
          name: account.department,
          createdAt: now,
          updatedAt: now,
        },
      });
      departmentIds.set(account.department, department.id);

      const position = await transaction.position.upsert({
        where: {
          departmentId_title: {
            departmentId: department.id,
            title: account.position,
          },
        },
        update: { deletedAt: null, updatedAt: now },
        create: {
          id: randomUUID(),
          title: account.position,
          departmentId: department.id,
          createdAt: now,
          updatedAt: now,
        },
      });
      positionIds.set(`${account.department}:${account.position}`, position.id);

      const user = await transaction.user.upsert({
        where: { id: account.userId },
        update: {
          name: account.name,
          email: account.email,
          emailVerified: true,
          role: account.role,
          status: UserStatus.ACTIVE,
          updatedAt: now,
        },
        create: {
          id: account.userId,
          name: account.name,
          email: account.email,
          emailVerified: true,
          role: account.role,
          status: UserStatus.ACTIVE,
          createdAt: now,
          updatedAt: now,
        },
      });

      await transaction.account.upsert({
        where: { id: `seed-account-${account.userId}` },
        update: {
          accountId: user.id,
          providerId: "credential",
          password: passwordHash,
          updatedAt: now,
        },
        create: {
          id: `seed-account-${account.userId}`,
          accountId: user.id,
          providerId: "credential",
          userId: user.id,
          password: passwordHash,
          createdAt: now,
          updatedAt: now,
        },
      });
    }

    const employeeIds = new Map<string, string>();
    for (const account of seedAccounts) {
      const departmentId = departmentIds.get(account.department);
      const positionId = positionIds.get(`${account.department}:${account.position}`);
      if (!departmentId || !positionId) {
        throw new Error(`Seed data references missing organization data for ${account.email}.`);
      }

      const managerId = account.managerUserId
        ? (await transaction.employee.findUnique({
            where: { userId: account.managerUserId },
            select: { id: true },
          }))?.id
        : null;

      const employee = await transaction.employee.upsert({
        where: { userId: account.userId },
        update: {
          departmentId,
          positionId,
          managerId,
          status: account.status,
          startDate: account.startDate,
          phone: account.phone,
          deletedAt: null,
          updatedAt: now,
        },
        create: {
          id: randomUUID(),
          userId: account.userId,
          departmentId,
          positionId,
          managerId,
          status: account.status,
          startDate: account.startDate,
          phone: account.phone,
          createdAt: now,
          updatedAt: now,
        },
      });
      employeeIds.set(account.userId, employee.id);
    }

    const profiles: Record<string, SeedProfile> = {
      "seed-role-superadmin": defaultProfile(seedAccounts[0], ["Leadership", "System administration", "Strategic planning"], "Leads platform administration and organizational strategy for Acme HRMS."),
      "seed-role-hr": defaultProfile(seedAccounts[1], ["Human resources", "Employee relations", "Policy administration"], "Supports people operations, employee relations, and HR policy administration."),
      "seed-role-hr-2": defaultProfile(seedAccounts[2], ["Recruitment", "Onboarding", "HR operations"], "Coordinates HR operations, recruitment activities, and employee onboarding."),
      "seed-role-manager": defaultProfile(seedAccounts[3], ["Team leadership", "Software development", "Project management"], "Leads the engineering team and guides delivery of reliable HRMS products."),
      "seed-role-manager-2": defaultProfile(seedAccounts[4], ["Customer success", "Team leadership", "Account management"], "Leads customer success programs and builds long-term client relationships."),
      "seed-role-employee-1": defaultProfile(seedAccounts[5], ["React", "TypeScript", "Frontend development"], "Builds accessible and maintainable user interfaces for HRMS workflows."),
      "seed-role-employee-2": defaultProfile(seedAccounts[6], ["Quality assurance", "Test automation", "API testing"], "Designs and executes quality strategies for reliable product releases."),
      "seed-role-employee-3": defaultProfile(seedAccounts[7], ["Customer support", "Account management", "Communication"], "Supports customers and helps teams adopt HRMS capabilities successfully."),
      "seed-role-employee-4": defaultProfile(seedAccounts[8], ["Employee onboarding", "Training", "Customer support"], "Guides new customers through onboarding and product enablement."),
      "seed-role-employee-5": defaultProfile(seedAccounts[9], ["Node.js", "PostgreSQL", "Backend development"], "Develops secure backend services and integrations for HRMS workflows."),
    };

    for (const account of seedAccounts) {
      const profile = profiles[account.userId];
      if (!profile) throw new Error(`Seed profile is missing for ${account.email}.`);
      await transaction.employeeProfile.upsert({
        where: { userId: account.userId },
        update: {
          jobTitle: account.position,
          phone: account.phone,
          location: profile.location,
          summary: profile.summary,
          skills: profile.skills,
          education: profile.education,
          languages: profile.languages,
          certifications: profile.certifications,
          experience: profile.experience,
          totalExperienceYears: profile.totalExperienceYears,
          completedAt: now,
          updatedAt: now,
        },
        create: {
          id: randomUUID(),
          userId: account.userId,
          jobTitle: account.position,
          phone: account.phone,
          location: profile.location,
          summary: profile.summary,
          skills: profile.skills,
          education: profile.education,
          languages: profile.languages,
          certifications: profile.certifications,
          experience: profile.experience,
          totalExperienceYears: profile.totalExperienceYears,
          completedAt: now,
          createdAt: now,
          updatedAt: now,
        },
      });
    }

    await transaction.department.update({
      where: { name: "Engineering" },
      data: { managerId: employeeIds.get("seed-role-manager") },
    });
    await transaction.department.update({
      where: { name: "Customer Success" },
      data: { managerId: employeeIds.get("seed-role-manager-2") },
    });

    const salariesInBhd: Record<string, { id: string; amount: number }> = {
      "seed-role-superadmin": { id: "00000000-0000-4000-8000-000000000101", amount: 3200000 },
      "seed-role-hr": { id: "00000000-0000-4000-8000-000000000102", amount: 2200000 },
      "seed-role-manager": { id: "00000000-0000-4000-8000-000000000103", amount: 2800000 },
      "seed-role-manager-2": { id: "00000000-0000-4000-8000-000000000104", amount: 2600000 },
      "seed-role-employee-1": { id: "00000000-0000-4000-8000-000000000105", amount: 1400000 },
      "seed-role-employee-2": { id: "00000000-0000-4000-8000-000000000106", amount: 1300000 },
      "seed-role-employee-3": { id: "00000000-0000-4000-8000-000000000107", amount: 1250000 },
      "seed-role-employee-4": { id: "00000000-0000-4000-8000-000000000108", amount: 1200000 },
      "seed-role-employee-5": { id: "00000000-0000-4000-8000-000000000109", amount: 1500000 },
    };
    for (const [userId, employeeId] of employeeIds) {
      const salary = salariesInBhd[userId] ?? { id: randomUUID(), amount: 1000000 };
      await transaction.salaryStructure.upsert({
        where: { id: salary.id },
        update: { baseSalaryMinorUnits: salary.amount, currency: "BHD", effectiveFrom: new Date("2026-01-01T00:00:00.000Z"), effectiveTo: null, createdById: "seed-role-hr" },
        create: { id: salary.id, employeeId, baseSalaryMinorUnits: salary.amount, currency: "BHD", effectiveFrom: new Date("2026-01-01T00:00:00.000Z"), createdById: "seed-role-hr" },
      });
    }

    for (const account of seedAccounts) {
      if (account.managerUserId && !employeeIds.has(account.managerUserId)) {
        throw new Error(`Seed data references missing manager ${account.managerUserId}.`);
      }
    }

    const seededLeaveRequests = [
      {
        id: "00000000-0000-4000-8000-000000000001",
        employeeUserId: "seed-role-employee-1",
        startDate: new Date("2026-11-02T00:00:00.000Z"),
        endDate: new Date("2026-11-04T00:00:00.000Z"),
        reason: "Personal appointment",
        type: LeaveType.ANNUAL,
        days: 3,
        approvals: [{ stage: LeaveApprovalStage.MANAGER, status: LeaveApprovalStatus.PENDING }, { stage: LeaveApprovalStage.HR, status: LeaveApprovalStatus.PENDING }],
      },
      {
        id: "00000000-0000-4000-8000-000000000002",
        employeeUserId: "seed-role-manager",
        startDate: new Date("2026-11-09T00:00:00.000Z"),
        endDate: new Date("2026-11-10T00:00:00.000Z"),
        reason: "Family commitment",
        type: LeaveType.ANNUAL,
        days: 2,
        approvals: [{ stage: LeaveApprovalStage.HR, status: LeaveApprovalStatus.PENDING }],
      },
      {
        id: "00000000-0000-4000-8000-000000000003",
        employeeUserId: "seed-role-employee-3",
        startDate: new Date("2026-11-16T00:00:00.000Z"),
        endDate: new Date("2026-11-18T00:00:00.000Z"),
        reason: "Annual leave",
        type: LeaveType.ANNUAL,
        days: 3,
        approvals: [{ stage: LeaveApprovalStage.MANAGER, status: LeaveApprovalStatus.PENDING }, { stage: LeaveApprovalStage.HR, status: LeaveApprovalStatus.PENDING }],
      },
      {
        id: "00000000-0000-4000-8000-000000000004",
        employeeUserId: "seed-role-hr",
        startDate: new Date("2026-11-23T00:00:00.000Z"),
        endDate: new Date("2026-11-24T00:00:00.000Z"),
        reason: "Personal appointment",
        type: LeaveType.PERSONAL,
        days: 2,
        approvals: [{ stage: LeaveApprovalStage.HR, status: LeaveApprovalStatus.PENDING }],
      },
    ] as const;

    for (const request of seededLeaveRequests) {
      const employeeId = employeeIds.get(request.employeeUserId);
      if (!employeeId) {
        throw new Error(`Seed leave request references missing employee ${request.employeeUserId}.`);
      }

      await transaction.leaveRequest.upsert({
        where: { id: request.id },
        update: {
          employeeId,
          startDate: request.startDate,
          endDate: request.endDate,
          type: request.type,
          days: request.days,
          reason: request.reason,
          status: LeaveRequestStatus.PENDING,
        },
        create: {
          id: request.id,
          employeeId,
          startDate: request.startDate,
          endDate: request.endDate,
          type: request.type,
          days: request.days,
          reason: request.reason,
          status: LeaveRequestStatus.PENDING,
        },
      });
      for (const approval of request.approvals) {
        await transaction.leaveApproval.upsert({
          where: { leaveRequestId_stage: { leaveRequestId: request.id, stage: approval.stage } },
          update: { status: approval.status, approverId: null, comment: null, decidedAt: null },
          create: { id: randomUUID(), leaveRequestId: request.id, stage: approval.stage, status: approval.status },
        });
      }
    }
  }, { maxWait: 10_000, timeout: 30_000 });

  console.log(`Seeded ${seedAccounts.length} role accounts, employee profiles, and 4 leave requests.`);
}

main()
  .catch((error: unknown) => {
    console.error("Development role seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
