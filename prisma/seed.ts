import "dotenv/config";

import argon2 from "argon2";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { EmployeeStatus, Role, UserStatus } from "@/generated/prisma/enums";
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
    phone: "+1 555 010 3001",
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
    phone: "+1 555 010 3002",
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
    phone: "+1 555 010 3003",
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
    phone: "+1 555 010 3004",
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
    phone: "+1 555 010 3005",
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

    for (const account of seedAccounts) {
      if (account.managerUserId && !employeeIds.has(account.managerUserId)) {
        throw new Error(`Seed data references missing manager ${account.managerUserId}.`);
      }
    }
  });

  console.log(`Seeded ${seedAccounts.length} role accounts and employee profiles.`);
}

main()
  .catch((error: unknown) => {
    console.error("Development role seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
