const TIME_ZONE = "America/Argentina/Buenos_Aires";

export function argentinaToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (year === undefined || month === undefined || day === undefined) {
    throw new Error("calendar date is not readable");
  }
  return `${year}-${month}-${day}`;
}

export function monthStart(day: string): string {
  return `${day.slice(0, 8)}01`;
}

export function formatDay(day: string): string {
  const [year, month, date] = day.split("-");
  if (year === undefined || month === undefined || date === undefined) {
    return day;
  }
  return `${date}/${month}/${year}`;
}

export function monthEnd(year: number, month: number): string {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
}

/** The month bounds the dashboard reads: from the 1st to the month end, never past today. */
export function monthRange(
  year: number,
  month: number,
  today: string,
): { from: string; to: string } {
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const end = monthEnd(year, month);
  return { from, to: end < today ? end : today };
}
