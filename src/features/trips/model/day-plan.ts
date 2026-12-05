import type { Activity } from "../types";
import { timeLabel } from "../utils.ts";

const SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const LONG = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

/** "T7", "CN" for a YYYY-MM-DD calendar day. */
export function weekdayShort(day: string) {
  return SHORT[weekday(day)];
}

/** "Chủ Nhật, 13 tháng 12" for a YYYY-MM-DD calendar day. */
export function dayTitle(day: string) {
  const [, month, date] = day.split("-").map(Number);
  return `${LONG[weekday(day)]}, ${date} tháng ${month}`;
}

type Timed = Pick<Activity, "id" | "title" | "starts_at" | "ends_at">;

/**
 * Timed activities whose ranges overlap, each with the first other activity it clashes with,
 * e.g. `Trùng giờ với “Lớp làm đèn lồng” (09:30 – 11:00)`.
 */
export function timeConflicts(activities: Timed[], timezone: string) {
  const timed = activities.filter((item) => item.starts_at && item.ends_at && Date.parse(item.ends_at) > Date.parse(item.starts_at));
  const result = new Map<string, string>();
  for (const item of timed) {
    const start = Date.parse(item.starts_at!), end = Date.parse(item.ends_at!);
    const other = timed.find((candidate) => candidate.id !== item.id && Date.parse(candidate.starts_at!) < end && Date.parse(candidate.ends_at!) > start);
    if (other) result.set(item.id, `Trùng giờ với “${other.title}” (${timeLabel(other.starts_at, timezone)} – ${timeLabel(other.ends_at, timezone)})`);
  }
  return result;
}

/** Hours from the first timed start to the last timed end of a day; 0 with no timed activity. */
export function dayHours(activities: Pick<Activity, "starts_at" | "ends_at">[]) {
  const starts = activities.flatMap((item) => (item.starts_at ? [Date.parse(item.starts_at)] : []));
  const ends = activities.flatMap((item) => (item.ends_at ? [Date.parse(item.ends_at)] : item.starts_at ? [Date.parse(item.starts_at)] : []));
  if (!starts.length) return 0;
  return (Math.max(...ends) - Math.min(...starts)) / 3_600_000;
}

/** A day longer than this many hours gets a gentle "consider dropping one" note. */
export const LONG_DAY_HOURS = 11;

/** "11,5 giờ" with a Vietnamese decimal comma. */
export function hoursLabel(hours: number) {
  return `${(Math.round(hours * 2) / 2).toString().replace(".", ",")} giờ`;
}
