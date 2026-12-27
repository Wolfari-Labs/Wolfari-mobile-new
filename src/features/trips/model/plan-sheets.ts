import type { Cell, Sheet } from "../../../shared/files/xlsx.ts";
import type { Activity, Plan, Trip } from "../types";
import { activityDay, calendarLabel, dateKey, sortedActivities, timeLabel } from "../utils.ts";

const KINDS: Record<string, string> = {
  OTHER: "Khác", SIGHTSEEING: "Tham quan", SWIMMING: "Bơi lội", WALKING: "Đi bộ", PHOTO: "Chụp ảnh", FOOD: "Ăn uống", MEAL: "Ăn uống", RESTAURANT: "Ăn uống", CAFE: "Cà phê",
  HIKING: "Leo núi", TEMPLE: "Viếng đền, chùa", CHURCH: "Thăm nhà thờ", OUTDOOR: "Ngoài trời", ENTERTAINMENT: "Vui chơi", CULTURE: "Trải nghiệm văn hóa", MUSEUM: "Bảo tàng",
  PICNIC: "Dã ngoại", RESORT: "Nghỉ dưỡng", BEACH: "Đi biển", SHOPPING: "Mua sắm", TRANSPORT: "Di chuyển",
};
const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const dayLabel = (day: string) => `${WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()]}, ${calendarLabel(day)}`;
const number = (value: string | null): Cell => (value?.trim() && Number.isFinite(Number(value)) ? Number(value) : null);
const status = (value: "TODO" | "COMPLETED") => (value === "COMPLETED" ? "Đã xong" : "Chưa xong");

/** The current plan as sheets: what the PDF holds, in cells. Fund figures never leave the app. */
export function planSheets(trip: Pick<Trip, "timezone">, plan: Plan, memberName: (membershipId: string) => string): Sheet[] {
  const zone = trip.timezone;
  const places = new Map(plan.selected_locations.map((place) => [place.id, place]));
  const titles = new Map(plan.activities.map((item) => [item.id, item.title]));
  const byDay = new Map<string, Activity[]>();
  for (const item of sortedActivities(plan.activities)) {
    const day = activityDay(item, zone) ?? "";
    byDay.set(day, [...(byDay.get(day) ?? []), item]);
  }
  const days = [...byDay].sort(([a], [b]) => (a || "9999").localeCompare(b || "9999"));
  return [
    {
      name: "Lịch trình",
      widths: [16, 9, 9, 36, 18, 32, 42, 40, 12],
      header: ["Ngày", "Bắt đầu", "Kết thúc", "Hoạt động", "Loại", "Địa điểm", "Địa chỉ", "Ghi chú", "Trạng thái"],
      rows: days.flatMap(([day, list]) =>
        list.map((item) => {
          const place = places.get(item.selected_location_id ?? "");
          return [
            day ? dayLabel(day) : "Chưa xếp ngày",
            item.starts_at && timeLabel(item.starts_at, zone),
            item.ends_at && timeLabel(item.ends_at, zone),
            item.title,
            KINDS[item.activity_type] ?? item.activity_type,
            place?.name ?? null,
            place?.address ?? null,
            item.description,
            status(item.status),
          ];
        }),
      ),
    },
    {
      name: "Địa điểm",
      widths: [36, 50, 13, 13],
      header: ["Địa điểm", "Địa chỉ", "Vĩ độ", "Kinh độ"],
      rows: plan.selected_locations.map((place) => [place.name, place.address, number(place.latitude), number(place.longitude)]),
    },
    {
      name: "Hành lý",
      widths: [34, 10, 12, 18, 22, 22, 36, 12],
      header: ["Món đồ", "Số lượng", "Đơn vị", "Danh sách", "Người mang", "Hạn chuẩn bị", "Ghi chú", "Trạng thái"],
      rows: plan.packing_items.map((item) => [
        item.name,
        number(item.quantity),
        item.unit,
        item.category,
        item.assigned_member_id && memberName(item.assigned_member_id),
        item.due_at && `${dayLabel(dateKey(item.due_at, zone))} ${timeLabel(item.due_at, zone)}`,
        item.note,
        status(item.status),
      ]),
    },
    {
      name: "Trang phục",
      widths: [34, 34, 50],
      header: ["Dùng cho", "Trang phục", "Ghi chú"],
      rows: plan.dress_codes.map((item) => [
        item.scope_type === "DAY" && item.plan_date ? dayLabel(item.plan_date) : (titles.get(item.activity_id ?? "") ?? "Cả chuyến"),
        item.label,
        item.description,
      ]),
    },
  ];
}
