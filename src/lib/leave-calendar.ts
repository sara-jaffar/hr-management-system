const DEFAULT_WEEKEND_DAYS = new Set([5, 6]);

function weekendDays(): Set<number> {
  const configured = process.env.LEAVE_WEEKEND_DAYS?.split(",")
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isInteger(value) && value >= 0 && value <= 6);
  return configured?.length ? new Set(configured) : DEFAULT_WEEKEND_DAYS;
}

export function workingDaysBetween(start: Date, end: Date): number {
  const weekends = weekendDays();
  let days = 0;
  for (const cursor = new Date(start); cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    if (!weekends.has(cursor.getUTCDay())) days += 1;
  }
  return days;
}

export function formatLeaveDateRange(start: string, end: string, days: number): string {
  const startDate = new Date(`${start}T00:00:00.000Z`);
  const endDate = new Date(`${end}T00:00:00.000Z`);
  const sameMonth = startDate.getUTCMonth() === endDate.getUTCMonth();
  const month = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
  const year = endDate.getUTCFullYear();
  const left = `${startDate.getUTCDate()}${sameMonth ? "" : ` ${month.format(startDate)}`}`;
  const right = `${endDate.getUTCDate()} ${month.format(endDate)} ${year}`;
  return `${left}-${right} · ${days} working day${days === 1 ? "" : "s"}`;
}

export function formatShortDate(value: Date): string {
  return new Intl.DateTimeFormat("en", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(value);
}
