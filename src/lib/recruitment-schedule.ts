import "server-only";
import type { Tx } from "@/lib/recruitment-workflow";

// True when the person already has a scheduled interview overlapping this time.
// Durations are capped at 8 hours, so an 8 hour look-back is enough.
export async function interviewerBusy(tx: Tx, interviewerId: string, start: Date, durationMin: number): Promise<boolean> {
  const end = new Date(start.getTime() + durationMin * 60_000);
  const nearby = await tx.interview.findMany({
    where: {
      interviewerId,
      status: "SCHEDULED",
      scheduledAt: { gte: new Date(start.getTime() - 480 * 60_000), lt: end },
    },
    select: { scheduledAt: true, durationMin: true },
  });
  return nearby.some(
    (i) => i.scheduledAt < end && new Date(i.scheduledAt.getTime() + i.durationMin * 60_000) > start,
  );
}