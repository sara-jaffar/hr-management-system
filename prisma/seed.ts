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

// The super admin is an account only: no employee row, department, profile, attendance or leave.
const SUPER_ADMIN = {
  userId: "seed-role-superadmin",
  name: "Super Admin",
  email: "superadmin@example.test",
} as const;

const buildProfile = (account: SeedAccount, skills: string[], summary: string): SeedProfile => ({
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

// Managers must come before the people who report to them.
const seedAccounts: readonly SeedAccount[] = [
  {
    userId: "seed-role-head-hr",
    name: "Layla Mansoor",
    email: "headhr@example.test",
    role: Role.MANAGER,
    department: "People Operations",
    position: "Head of People Operations",
    status: EmployeeStatus.ACTIVE,
    startDate: new Date("2021-09-01T00:00:00.000Z"),
    phone: "+973 3600 1011",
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
    managerUserId: "seed-role-head-hr",
  },
  {
    userId: "seed-role-hr-2",
    name: "Noor Al Khalifa",
    email: "hr2@example.test",
    role: Role.HR_ADMIN,
    department: "People Operations",
    position: "People Operations Specialist",
    status: EmployeeStatus.UNASSIGNED,
    startDate: new Date("2023-03-06T00:00:00.000Z"),
    phone: "+973 3600 1010",
    managerUserId: "seed-role-head-hr",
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

const profileSeeds: Record<string, { skills: string[]; summary: string }> = {
  "seed-role-head-hr": {
    skills: ["People leadership", "HR strategy", "Policy design"],
    summary: "Leads People Operations and oversees HR policy, hiring and employee relations.",
  },
  "seed-role-hr": {
    skills: ["Human resources", "Employee relations", "Policy administration"],
    summary: "Supports people operations, employee relations, and HR policy administration.",
  },
  "seed-role-hr-2": {
    skills: ["Recruitment", "Onboarding", "HR operations"],
    summary: "Coordinates HR operations, recruitment activities, and employee onboarding.",
  },
  "seed-role-manager": {
    skills: ["Team leadership", "Software development", "Project management"],
    summary: "Leads the engineering team and guides delivery of reliable HRMS products.",
  },
  "seed-role-manager-2": {
    skills: ["Customer success", "Team leadership", "Account management"],
    summary: "Leads customer success programs and builds long-term client relationships.",
  },
  "seed-role-employee-1": {
    skills: ["React", "TypeScript", "Frontend development"],
    summary: "Builds accessible and maintainable user interfaces for HRMS workflows.",
  },
  "seed-role-employee-2": {
    skills: ["Quality assurance", "Test automation", "API testing"],
    summary: "Designs and executes quality strategies for reliable product releases.",
  },
  "seed-role-employee-3": {
    skills: ["Customer support", "Account management", "Communication"],
    summary: "Supports customers and helps teams adopt HRMS capabilities successfully.",
  },
  "seed-role-employee-4": {
    skills: ["Employee onboarding", "Training", "Customer support"],
    summary: "Guides new customers through onboarding and product enablement.",
  },
  "seed-role-employee-5": {
    skills: ["Node.js", "PostgreSQL", "Backend development"],
    summary: "Develops secure backend services and integrations for HRMS workflows.",
  },
};

const MANAGER_STAGE = LeaveApprovalStage.MANAGER;
const HR_STAGE = LeaveApprovalStage.HR;
const pending = (stage: LeaveApprovalStage) => ({ stage, status: LeaveApprovalStatus.PENDING });

// Each request covers one approval case worth testing.
const seededLeaveRequests = [
  {
    // Employee: their manager, then HR.
    id: "00000000-0000-4000-8000-000000000001",
    employeeUserId: "seed-role-employee-1",
    startDate: new Date("2026-11-30T00:00:00.000Z"),
    endDate: new Date("2026-12-02T00:00:00.000Z"),
    reason: "Personal appointment",
    type: LeaveType.ANNUAL,
    days: 3,
    approvals: [pending(MANAGER_STAGE), pending(HR_STAGE)],
  },
  {
    // Manager: HR only.
    id: "00000000-0000-4000-8000-000000000002",
    employeeUserId: "seed-role-manager",
    startDate: new Date("2026-12-07T00:00:00.000Z"),
    endDate: new Date("2026-12-08T00:00:00.000Z"),
    reason: "Family commitment",
    type: LeaveType.ANNUAL,
    days: 2,
    approvals: [pending(HR_STAGE)],
  },
  {
    // Employee in another department: Casey, then HR.
    id: "00000000-0000-4000-8000-000000000003",
    employeeUserId: "seed-role-employee-3",
    startDate: new Date("2026-12-14T00:00:00.000Z"),
    endDate: new Date("2026-12-16T00:00:00.000Z"),
    reason: "Annual leave",
    type: LeaveType.ANNUAL,
    days: 3,
    approvals: [pending(MANAGER_STAGE), pending(HR_STAGE)],
  },
  {
    // HR admin Jamie: Head of People Operations first, then the OTHER HR (Noor). Jamie must not approve this.
    id: "00000000-0000-4000-8000-000000000004",
    employeeUserId: "seed-role-hr",
    startDate: new Date("2026-12-21T00:00:00.000Z"),
    endDate: new Date("2026-12-22T00:00:00.000Z"),
    reason: "Personal appointment",
    type: LeaveType.PERSONAL,
    days: 2,
    approvals: [pending(MANAGER_STAGE), pending(HR_STAGE)],
  },
  {
    // HR admin Noor: Head first, then Jamie. Noor must not approve this.
    id: "00000000-0000-4000-8000-000000000005",
    employeeUserId: "seed-role-hr-2",
    startDate: new Date("2027-01-04T00:00:00.000Z"),
    endDate: new Date("2027-01-06T00:00:00.000Z"),
    reason: "Family visit",
    type: LeaveType.ANNUAL,
    days: 3,
    approvals: [pending(MANAGER_STAGE), pending(HR_STAGE)],
  },
  {
    // Head of People Operations: a manager, so HR approves directly.
    id: "00000000-0000-4000-8000-000000000006",
    employeeUserId: "seed-role-head-hr",
    startDate: new Date("2027-01-11T00:00:00.000Z"),
    endDate: new Date("2027-01-12T00:00:00.000Z"),
    reason: "Medical appointment",
    type: LeaveType.SICK,
    days: 2,
    approvals: [pending(HR_STAGE)],
  },
] as const;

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
    // 1. Super admin is an account only. Remove anything an older seed attached to it.
    const oldAdmin = await transaction.employee.findUnique({
      where: { userId: SUPER_ADMIN.userId },
      select: { id: true },
    });
    if (oldAdmin) {
      await transaction.attendanceRecord.deleteMany({ where: { employeeId: oldAdmin.id } });
      await transaction.leaveRequest.deleteMany({ where: { employeeId: oldAdmin.id } });
      await transaction.employee.delete({ where: { id: oldAdmin.id } });
    }
    await transaction.employeeProfile.deleteMany({ where: { userId: SUPER_ADMIN.userId } });

    const adminUser = await transaction.user.upsert({
      where: { id: SUPER_ADMIN.userId },
      update: {
        name: SUPER_ADMIN.name,
        email: SUPER_ADMIN.email,
        emailVerified: true,
        role: Role.SUPER_ADMIN,
        status: UserStatus.ACTIVE,
        deactivatedAt: null,
        deactivatedById: null,
        deactivationReason: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedAt: now,
      },
      create: {
        id: SUPER_ADMIN.userId,
        name: SUPER_ADMIN.name,
        email: SUPER_ADMIN.email,
        emailVerified: true,
        role: Role.SUPER_ADMIN,
        status: UserStatus.ACTIVE,
        createdAt: now,
        updatedAt: now,
      },
    });
    await transaction.account.upsert({
      where: { id: `seed-account-${SUPER_ADMIN.userId}` },
      update: { accountId: adminUser.id, providerId: "credential", password: passwordHash, updatedAt: now },
      create: {
        id: `seed-account-${SUPER_ADMIN.userId}`,
        accountId: adminUser.id,
        providerId: "credential",
        userId: adminUser.id,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      },
    });

    // 2. The old "Executive" department only existed for the super admin. Drop it if it is empty.
    const executive = await transaction.department.findUnique({
      where: { name: "Executive" },
      select: { id: true, _count: { select: { employees: true } } },
    });
    if (executive && executive._count.employees === 0) {
      await transaction.position.deleteMany({ where: { departmentId: executive.id } });
      await transaction.department.delete({ where: { id: executive.id } });
    }

    // 3. Departments, positions, users and credentials.
    const departmentIds = new Map<string, string>();
    const positionIds = new Map<string, string>();

    for (const account of seedAccounts) {
      const department = await transaction.department.upsert({
        where: { name: account.department },
        update: { deletedAt: null, updatedAt: now },
        create: { id: randomUUID(), name: account.department, createdAt: now, updatedAt: now },
      });
      departmentIds.set(account.department, department.id);

      const position = await transaction.position.upsert({
        where: { departmentId_title: { departmentId: department.id, title: account.position } },
        update: { deletedAt: null, updatedAt: now },
        create: { id: randomUUID(), title: account.position, departmentId: department.id, createdAt: now, updatedAt: now },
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
          deactivatedAt: null,
          deactivatedById: null,
          deactivationReason: null,
          failedLoginAttempts: 0,
          lockedUntil: null,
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
        update: { accountId: user.id, providerId: "credential", password: passwordHash, updatedAt: now },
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

    // 4. Employees, in order, so every manager exists before their reports.
    const employeeIds = new Map<string, string>();
    for (const account of seedAccounts) {
      const departmentId = departmentIds.get(account.department);
      const positionId = positionIds.get(`${account.department}:${account.position}`);
      if (!departmentId || !positionId) {
        throw new Error(`Seed data references missing organization data for ${account.email}.`);
      }

      let managerId: string | null = null;
      if (account.managerUserId) {
        managerId = employeeIds.get(account.managerUserId) ?? null;
        if (!managerId) throw new Error(`Seed data references missing manager ${account.managerUserId}.`);
      }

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

    // 5. Profiles.
    for (const account of seedAccounts) {
      const seed = profileSeeds[account.userId];
      if (!seed) throw new Error(`Seed profile is missing for ${account.email}.`);
      const profile = buildProfile(account, seed.skills, seed.summary);
      const data = {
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
      };
      await transaction.employeeProfile.upsert({
        where: { userId: account.userId },
        update: data,
        create: { id: randomUUID(), userId: account.userId, createdAt: now, ...data },
      });
    }

    // 6. Department managers. People Operations is led by the Head, not by an HR admin.
    const departmentManagers: Array<[string, string]> = [
      ["People Operations", "seed-role-head-hr"],
      ["Engineering", "seed-role-manager"],
      ["Customer Success", "seed-role-manager-2"],
    ];
    for (const [name, managerUserId] of departmentManagers) {
      await transaction.department.update({
        where: { name },
        data: { managerId: employeeIds.get(managerUserId) },
      });
    }

    // 7. Leave requests, one per approval case.
    for (const request of seededLeaveRequests) {
      const employeeId = employeeIds.get(request.employeeUserId);
      if (!employeeId) {
        throw new Error(`Seed leave request references missing employee ${request.employeeUserId}.`);
      }

      const values = {
        employeeId,
        startDate: request.startDate,
        endDate: request.endDate,
        type: request.type,
        days: request.days,
        reason: request.reason,
        status: LeaveRequestStatus.PENDING,
        cancelledAt: null,
      };
      await transaction.leaveRequest.upsert({
        where: { id: request.id },
        update: values,
        create: { id: request.id, ...values },
      });

      // Stages are rebuilt each run so an older seed cannot leave a wrong stage behind.
      await transaction.leaveApproval.deleteMany({ where: { leaveRequestId: request.id } });
      for (const approval of request.approvals) {
        await transaction.leaveApproval.create({
          data: { id: randomUUID(), leaveRequestId: request.id, stage: approval.stage, status: approval.status },
        });
      }
    }
  }, { maxWait: 10_000, timeout: 30_000 });

  console.log(
    `Seeded 1 super admin account, ${seedAccounts.length} employees with profiles, and ${seededLeaveRequests.length} leave requests.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Development role seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });