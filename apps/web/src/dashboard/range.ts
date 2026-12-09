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
