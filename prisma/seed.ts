import "dotenv/config";

import { randomUUID } from "node:crypto";
import { EmployeeStatus, Role, UserStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

type SeedEmployee = {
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

const fakeEmployees: readonly SeedEmployee[] = [
  {
    userId: "seed-user-morgan-lee",
    name: "Morgan Lee",
    email: "morgan.lee.seed@example.test",
    role: Role.MANAGER,
    department: "Engineering",
    position: "Engineering Manager",
    status: EmployeeStatus.ACTIVE,
    startDate: new Date("2022-08-01T00:00:00.000Z"),
    phone: "+1 555 010 2001",
  },
  {
    userId: "seed-user-jordan-kim",
    name: "Jordan Kim",
    email: "jordan.kim.seed@example.test",
    role: Role.EMPLOYEE,
    department: "Engineering",
    position: "Frontend Developer",
    status: EmployeeStatus.ACTIVE,
    startDate: new Date("2023-01-16T00:00:00.000Z"),
    phone: "+1 555 010 2002",
    managerUserId: "seed-user-morgan-lee",
  },
  {
    userId: "seed-user-taylor-reed",
    name: "Taylor Reed",
    email: "taylor.reed.seed@example.test",
    role: Role.EMPLOYEE,
    department: "People Operations",
    position: "People Specialist",
    status: EmployeeStatus.ON_LEAVE,
    startDate: new Date("2021-11-08T00:00:00.000Z"),
    phone: "+1 555 010 2003",
  },
];

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed fake employee data in production.");
  }

  const now = new Date();

  await prisma.$transaction(async (transaction) => {
    const departmentIds = new Map<string, string>();
    const positionIds = new Map<string, string>();

    for (const employee of fakeEmployees) {
      const department = await transaction.department.upsert({
        where: { name: employee.department },
        update: { deletedAt: null, updatedAt: now },
        create: {
          id: randomUUID(),
          name: employee.department,
          createdAt: now,
          updatedAt: now,
        },
      });
      departmentIds.set(employee.department, department.id);

      const position = await transaction.position.upsert({
        where: {
          departmentId_title: {
            departmentId: department.id,
            title: employee.position,
          },
        },
        update: { deletedAt: null, updatedAt: now },
        create: {
          id: randomUUID(),
          title: employee.position,
          departmentId: department.id,
          createdAt: now,
          updatedAt: now,
        },
      });
      positionIds.set(`${employee.department}:${employee.position}`, position.id);

      await transaction.user.upsert({
        where: { id: employee.userId },
        update: {
          name: employee.name,
          email: employee.email,
          role: employee.role,
          status: UserStatus.ACTIVE,
          updatedAt: now,
        },
        create: {
          id: employee.userId,
          name: employee.name,
          email: employee.email,
          role: employee.role,
          status: UserStatus.ACTIVE,
          createdAt: now,
          updatedAt: now,
        },
      });
    }

    const employeeIds = new Map<string, string>();
    for (const employee of fakeEmployees) {
      const departmentId = departmentIds.get(employee.department);
      const positionId = positionIds.get(`${employee.department}:${employee.position}`);
      if (!departmentId || !positionId) {
        throw new Error(`Seed data references missing department or position for ${employee.email}.`);
      }

      const managerId = employee.managerUserId
        ? (await transaction.employee.findUnique({
            where: { userId: employee.managerUserId },
            select: { id: true },
          }))?.id
        : undefined;

      const record = await transaction.employee.upsert({
        where: { userId: employee.userId },
        update: {
          departmentId,
          positionId,
          managerId,
          status: employee.status,
          startDate: employee.startDate,
          phone: employee.phone,
          deletedAt: null,
          updatedAt: now,
        },
        create: {
          id: randomUUID(),
          userId: employee.userId,
          departmentId,
          positionId,
          managerId,
          status: employee.status,
          startDate: employee.startDate,
          phone: employee.phone,
          createdAt: now,
          updatedAt: now,
        },
      });
      employeeIds.set(employee.userId, record.id);
    }

    for (const employee of fakeEmployees) {
      if (employee.managerUserId && !employeeIds.has(employee.managerUserId)) {
        throw new Error(`Seed data references missing manager ${employee.managerUserId}.`);
      }
    }
  });

  console.log(`Seeded ${fakeEmployees.length} fake employees.`);
}

main()
  .catch((error: unknown) => {
    console.error("Employee seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
