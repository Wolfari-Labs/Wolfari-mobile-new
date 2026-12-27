import type { Activity, Plan, Trip } from "../types";
import { activityDay, dateKey, sortedActivities, timeLabel, tripDays } from "../utils.ts";

/** Up to three activities still ahead: today's and later ones, or the trip's first ones before it starts. */
export function nextUp(trip: Trip, plan: Plan, now = new Date()) {
  const today = dateKey(now.toISOString(), trip.timezone);
  const days = tripDays(trip);
  const ordered = days.flatMap((day) =>
    sortedActivities(plan.activities.filter((activity) => activityDay(activity, trip.timezone) === day)).sort(
      (a, b) => (a.starts_at ? Date.parse(a.starts_at) : Infinity) - (b.starts_at ? Date.parse(b.starts_at) : Infinity),
    ),
  );
  return ordered
    .filter((activity) => activity.status !== "COMPLETED" && (activityDay(activity, trip.timezone) ?? "") >= today)
    .filter((activity) => !activity.starts_at || !activity.ends_at || Date.parse(activity.ends_at) > now.getTime())
    .slice(0, 3);
}

export type NextNote = {
  when: string;
  title: string;
  note?: string;
  /** What the round button does; `itinerary` just opens the plan. */
  action: { kind: "itinerary" } | { kind: "add" } | { kind: "directions"; latitude: string; longitude: string };
};

/** The three lines under a trip's photo on the home page: when, what and where comes next. */
export function nextNote(trip: Trip, plan: Plan, now = new Date()): NextNote {
  const itinerary = { kind: "itinerary" } as const;
  if (!plan.activities.length) {
    const role = trip.current_membership.role === "OWNER" ? "Bạn là người tạo chuyến" : "Được chia sẻ với bạn";
    return plan.permissions.can_edit
      ? { when: "Chưa có lịch trình", title: "Thêm nơi muốn ghé", note: role, action: { kind: "add" } }
      : { when: "Chưa có lịch trình", title: "Trưởng nhóm chưa lên lịch", note: role, action: itinerary };
  }
  const [activity] = nextUp(trip, plan, now);
  if (!activity) {
    const waiting = plan.activities.filter((item) => item.status !== "COMPLETED" && !activityDay(item, trip.timezone)).length;
    return waiting
      ? { when: "Chưa xếp ngày", title: `${waiting} hoạt động đang chờ`, note: "Mở lịch trình để chọn ngày", action: itinerary }
      : { when: "Lịch trình", title: "Không còn hoạt động nào", note: "Mở để xem lại", action: itinerary };
  }
  const place = plan.selected_locations.find((item) => item.id === activity.selected_location_id);
  const packed = plan.packing_items.filter((item) => item.status === "COMPLETED").length;
  const packing = plan.packing_items.length ? `Hành lý đã xếp ${packed}/${plan.packing_items.length} món` : undefined;
  const ongoing = trip.lifecycle === "ONGOING";
  return {
    when: whenLabel(trip, activity, now),
    title: activity.title,
    note: ongoing ? place?.name : (packing ?? place?.name),
    action: ongoing && place?.latitude && place.longitude ? { kind: "directions", latitude: place.latitude, longitude: place.longitude } : itinerary,
  };
}

function whenLabel(trip: Trip, activity: Activity, now: Date) {
  const day = activityDay(activity, trip.timezone)!;
  const today = dateKey(now.toISOString(), trip.timezone);
  const time = activity.starts_at ? `, ${timeLabel(activity.starts_at, trip.timezone)}` : "";
  if (day === today && activity.starts_at && activity.ends_at && Date.parse(activity.starts_at) <= now.getTime()) {
    return `Đang diễn ra, đến ${timeLabel(activity.ends_at, trip.timezone)}`;
  }
  if (day === today) return `${time ? "Tiếp theo" : "Hôm nay"}${time}`;
  const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  if (trip.lifecycle === "ONGOING" && day === tomorrow) return `Ngày mai${time}`;
  const index = tripDays(trip).indexOf(day);
  return `${index === 0 ? "Ngày đầu" : `Ngày ${index + 1}`}${time}`;
}
