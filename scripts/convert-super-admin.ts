import "dotenv/config";
import { prisma } from "../src/lib/prisma";

async function main() {
  const admins = await prisma.user.findMany({
    where: { role: "SUPER_ADMIN" },
    select: { id: true, email: true, employeeProfile: { select: { id: true } } },
  });

  for (const admin of admins) {
    await prisma.$transaction(async (tx) => {
      const employeeId = admin.employeeProfile?.id;
      if (employeeId) {
        await tx.attendanceRecord.deleteMany({ where: { employeeId } });
        await tx.leaveRequest.deleteMany({ where: { employeeId } });
        await tx.employee.delete({ where: { id: employeeId } });
      }
      await tx.employeeProfile.deleteMany({ where: { userId: admin.id } });
      await tx.user.update({ where: { id: admin.id }, data: { name: "Super Admin" } });
    });
    console.log(`Converted ${admin.email}`);
  }
  console.log(`Done. ${admins.length} super admin account(s).`);
}

main().finally(() => prisma.$disconnect());