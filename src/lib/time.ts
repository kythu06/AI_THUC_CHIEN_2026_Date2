export const HCM_TIMEZONE = "Asia/Ho_Chi_Minh";
export const OPENING_HOUR = 7;
export const CLOSING_HOUR = 21;
export const HOURS_OF_DAY: readonly number[] = Array.from(
  { length: CLOSING_HOUR - OPENING_HOUR },
  (_, idx) => OPENING_HOUR + idx,
);

function getHcmParts(date: Date): {
  year: string;
  month: string;
  day: string;
  hour: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: HCM_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }
  const rawHour = Number(map.hour ?? "0");
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: rawHour === 24 ? 0 : rawHour,
  };
}

export function getTodayHcmDate(now: Date = new Date()): string {
  const { year, month, day } = getHcmParts(now);
  return `${year}-${month}-${day}`;
}

export function formatUtcToHcmDate(isoString: string): string {
  const parsed = new Date(isoString);
  const { year, month, day } = getHcmParts(parsed);
  return `${year}-${month}-${day}`;
}

export function formatUtcToHcmHour(isoString: string): number {
  const parsed = new Date(isoString);
  const shifted = new Date(parsed.getTime() + 7 * 60 * 60 * 1000);
  const hour = shifted.getUTCHours();
  // End-of-day 21:00 UTC+7 stays 21
  if (hour === 0 && shifted.getUTCMinutes() === 0) {
    return 24;
  }
  return hour;
}

export function toHcmIsoRange(
  dateStr: string,
  startHour: number,
  endHour: number,
): { startAt: string; endAt: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error("Ngày không đúng định dạng YYYY-MM-DD.");
  }
  if (
    !Number.isInteger(startHour) ||
    !Number.isInteger(endHour) ||
    startHour < OPENING_HOUR ||
    endHour > CLOSING_HOUR ||
    endHour <= startHour
  ) {
    throw new Error("Khung giờ phải là giờ tròn từ 07:00 đến 21:00 và giờ kết thúc > giờ bắt đầu.");
  }

  const startHh = String(startHour).padStart(2, "0");
  const endHh = String(endHour).padStart(2, "0");
  const startDate = new Date(`${dateStr}T${startHh}:00:00+07:00`);
  const endDate = new Date(`${dateStr}T${endHh}:00:00+07:00`);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw new Error("Ngày hoặc giờ không hợp lệ.");
  }

  return {
    startAt: startDate.toISOString(),
    endAt: endDate.toISOString(),
  };
}

export function isSlotInPast(
  dateStr: string,
  startHour: number,
  now: Date = new Date(),
): boolean {
  const startHh = String(startHour).padStart(2, "0");
  const slotStart = new Date(`${dateStr}T${startHh}:00:00+07:00`);
  return slotStart.getTime() <= now.getTime();
}

export function formatHcmDateDisplay(dateStr: string): string {
  const [year, month, day] = dateStr.split("-");
  if (!year || !month || !day) return dateStr;
  return `${day}/${month}/${year}`;
}

export function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}
