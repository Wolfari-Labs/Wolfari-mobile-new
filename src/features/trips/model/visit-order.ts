import { ApiError } from "../../../shared/api/api-client.ts";
import { errorMessage } from "../../../shared/api/errors.ts";
import type { Activity, Plan, RouteMode, Trip } from "../types";
import { activityDay, dateKey, localTimestamp, sortedActivities, timeLabel } from "../utils.ts";

/** Suggested visiting order for one day (recommendations/route-order). The server searches; nothing changes until it is applied. */
type Timing = { starts_at: string; ends_at: string; duration_minutes: number };
type Outcome = { activity_id: string } & ({ status: "UNPLACED"; reason: string } | { status: "SCHEDULED_CHECKED" | "SCHEDULED_CONDITIONAL" | "RETAINED_FIXED"; timing: Timing });
type Note = { reason: string; occurrence_ids: string[] };
type Operation = { type: "REORDER"; activity_ids: string[] } | { type: "SET_TIME"; activity_id: string; starts_at: string; ends_at: string } | { type: "CREATE_ACTIVITY" };
export type ApplyMode = "ORDER_ONLY" | "ORDER_AND_TIME";
export type VisitPreview = {
  id: string;
  trip_id: string;
  type: "ROUTE_ORDER";
  status: "PREVIEWED" | "APPLIED" | "REJECTED" | "EXPIRED";
  base_plan_version: number;
  expires_at: string;
  applicable: boolean;
  can_apply: boolean;
  scope: { apply_mode: ApplyMode };
  apply_groups: { item_id: string; before_order: string[]; resulting_order: string[]; operations: Operation[] }[];
  day_results: { scheduled_date: string; ordered_occurrence_ids: string[]; outcomes: Outcome[]; warnings: Note[]; assumptions: Note[]; unchecked_constraints: Note[] }[];
  provider_evidence: { is_mock: boolean; stale: boolean | null }[];
};
export type VisitRequest = {
  expected_plan_version: number;
  travel_mode: RouteMode;
  apply_mode: ApplyMode;
  days: {
    scheduled_date: string;
    available_windows: { starts_at: string; ends_at: string }[];
    requested: { activity_id: string }[];
    movable_activity_ids: string[];
    duration_overrides?: { occurrence: { activity_id: string }; minutes: number }[];
  }[];
};
export type VisitForm = { day: string; from: string; to: string; mode: RouteMode; applyMode: ApplyMode; retime: boolean; picked: string[]; minutes: Record<string, string> };
type Bounds = Pick<Trip, "start_at" | "end_at" | "timezone">;
export const MAX_VISITS = 50;

const nextDay = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
/** 00:00 as an end is the midnight that closes the day. */
const instantOf = (day: string, time: string, zone: string, end = false) => localTimestamp(end && time === "00:00" ? nextDay(day) : day, time, zone);

/** The day's unfinished activities, then the ones without a day, which can be placed on this one. */
export function visitChoices(plan: Plan, day: string, zone: string): { today: Activity[]; loose: Activity[] } {
  const open = sortedActivities(plan.activities).filter((item) => item.status !== "COMPLETED");
  return { today: open.filter((item) => activityDay(item, zone) === day), loose: open.filter((item) => !activityDay(item, zone)) };
}

/** 08:00 to 21:00, wide enough for what already has a time and never outside the trip. */
export function defaultHours(plan: Plan, day: string, trip: Bounds): { from: string; to: string } {
  const zone = trip.timezone;
  const midnight = Date.parse(instantOf(day, "00:00", zone, true) ?? trip.end_at);
  const timed = visitChoices(plan, day, zone).today.filter((item) => item.starts_at);
  const at = (time: string, fallback: number) => Date.parse(instantOf(day, time, zone) ?? "") || fallback;
  const from = Math.max(Date.parse(trip.start_at), Math.min(at("08:00", midnight), ...timed.map((item) => Date.parse(item.starts_at!))));
  const to = Math.min(Date.parse(trip.end_at), midnight, Math.max(at("21:00", midnight), ...timed.map((item) => Date.parse(item.ends_at ?? item.starts_at!))));
  const label = (stamp: number) => timeLabel(new Date(stamp).toISOString(), zone);
  return { from: label(from), to: label(to) };
}

export function visitRequest(form: VisitForm, plan: Plan, trip: Bounds): { issue: string } | { request: VisitRequest } {
  const zone = trip.timezone;
  const starts_at = instantOf(form.day, form.from, zone), ends_at = instantOf(form.day, form.to, zone, true);
  if (!starts_at || !ends_at || starts_at >= ends_at) return { issue: "Giờ kết thúc phải sau giờ bắt đầu trong cùng ngày." };
  if (Date.parse(starts_at) < Date.parse(trip.start_at) || Date.parse(ends_at) > Date.parse(trip.end_at)) return { issue: `Khung giờ phải nằm trong chuyến đi (${timeLabel(trip.start_at, zone)} ngày đầu đến ${timeLabel(trip.end_at, zone)} ngày cuối).` };
  const { today, loose } = visitChoices(plan, form.day, zone);
  const chosen = [...today, ...(form.applyMode === "ORDER_AND_TIME" ? loose : [])].filter((item) => form.picked.includes(item.id));
  if (chosen.length < 2) return { issue: "Chọn ít nhất hai hoạt động để xếp thứ tự." };
  if (chosen.length > MAX_VISITS) return { issue: `Mỗi ngày xếp được tối đa ${MAX_VISITS} hoạt động.` };
  const overrides: { occurrence: { activity_id: string }; minutes: number }[] = [];
  for (const item of chosen) {
    const typed = form.minutes[item.id]?.trim();
    if (item.starts_at || !typed) continue;
    const minutes = Number(typed);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return { issue: `Thời lượng của “${item.title}” phải từ 1 đến 1440 phút.` };
    overrides.push({ occurrence: { activity_id: item.id }, minutes });
  }
  return {
    request: {
      expected_plan_version: plan.plan_version,
      travel_mode: form.mode,
      apply_mode: form.applyMode,
      days: [
        {
          scheduled_date: form.day,
          available_windows: [{ starts_at, ends_at }],
          requested: chosen.map((item) => ({ activity_id: item.id })),
          // Only what the person allowed to move; every other set time is a fixed point.
          movable_activity_ids: form.applyMode === "ORDER_AND_TIME" && form.retime ? chosen.filter((item) => item.starts_at).map((item) => item.id) : [],
          ...(overrides.length ? { duration_overrides: overrides } : {}),
        },
      ],
    },
  };
}

/** The answer belongs to this request, and has every part the page reads. */
export function isVisitPreview(value: VisitPreview, tripId: string, request: VisitRequest): boolean {
  const day = value?.day_results?.[0];
  return (
    value?.type === "ROUTE_ORDER" &&
    value.status === "PREVIEWED" &&
    value.trip_id?.toLowerCase() === tripId.toLowerCase() &&
    value.base_plan_version === request.expected_plan_version &&
    value.scope?.apply_mode === request.apply_mode &&
    Number.isFinite(Date.parse(value.expires_at)) &&
    Array.isArray(value.apply_groups) &&
    Array.isArray(value.provider_evidence) &&
    value.day_results.length === 1 &&
    day.scheduled_date === request.days[0].scheduled_date &&
    [day.ordered_occurrence_ids, day.outcomes, day.warnings, day.assumptions, day.unchecked_constraints].every(Array.isArray) &&
    day.outcomes.length === request.days[0].requested.length
  );
}

export type VisitRow = { id: string; title: string; time?: string; oldTime?: string; note?: string; tone: "ok" | "check" | "fixed" | "out" };
export function visitRows(preview: VisitPreview, plan: Plan, zone: string): VisitRow[] {
  const day = preview.day_results[0];
  const items = new Map(plan.activities.map((item) => [item.id, item]));
  const outcomes = new Map(day.outcomes.map((item) => [item.activity_id, item]));
  const span = (from: string | null, to: string | null) => (from ? `${timeLabel(from, zone)}${to ? `–${timeLabel(to, zone)}${dateKey(from, zone) === dateKey(to, zone) ? "" : " hôm sau"}` : ""}` : undefined);
  const ids = [...new Set([...day.ordered_occurrence_ids, ...outcomes.keys()])];
  // What could not be placed comes last, wherever the server lists it.
  const placed = (id: string) => outcomes.get(id)?.status !== "UNPLACED";
  return [...ids.filter(placed), ...ids.filter((id) => !placed(id))].map((id): VisitRow => {
    const item = items.get(id);
    const saved = item ? span(item.starts_at, item.ends_at) : undefined;
    const outcome = outcomes.get(id);
    const title = item?.title ?? "Hoạt động khác";
    if (!outcome) return { id, title, time: saved, note: "Giữ nguyên", tone: "fixed" };
    if (outcome.status === "UNPLACED") return { id, title, time: saved, note: reasonLabel(outcome.reason), tone: "out" };
    const time = span(outcome.timing.starts_at, outcome.timing.ends_at);
    if (outcome.status === "RETAINED_FIXED") return { id, title, time, note: "Giữ giờ cũ", tone: "fixed" };
    return { id, title, time, ...(saved && saved !== time ? { oldTime: saved } : {}), ...(outcome.status === "SCHEDULED_CONDITIONAL" ? { note: "Nên kiểm tra lại" } : {}), tone: outcome.status === "SCHEDULED_CHECKED" ? "ok" : "check" };
  });
}

/** Whether applying would change anything at all. */
export const changesPlan = (preview: VisitPreview) => preview.apply_groups.some((group) => group.operations.some((op) => op.type !== "REORDER") || group.before_order.join() !== group.resulting_order.join());

export function visitNotes(preview: VisitPreview): string[] {
  const day = preview.day_results[0];
  const notes = [...day.warnings, ...day.unchecked_constraints, ...day.assumptions].map((note) => reasonLabel(note.reason));
  if (preview.provider_evidence.some((item) => item.is_mock || item.stale)) notes.push("Có dữ liệu mô phỏng hoặc đã cũ. Hãy kiểm tra trước khi đi.");
  return [...new Set(notes)];
}

const REASONS: Record<string, string> = {
  NEEDS_DURATION: "Nhập thời lượng ghé để xếp hoạt động này.",
  ADMIN_SCOPE_UNVERIFIED: "Chưa xác định được tỉnh, thành của điểm này.",
  OUTSIDE_SUPPORTED_REGION: "Địa điểm nằm ngoài khu vực được hỗ trợ.",
  NO_AVAILABLE_WINDOW: "Không còn khoảng giờ rảnh phù hợp.",
  NO_FEASIBLE_INSERTION_FOUND: "Không tìm được chỗ phù hợp giữa các hoạt động.",
  NOT_SELECTED_WITHIN_SEARCH_BUDGET: "Chưa xếp được trong thời gian tính toán.",
  OPENING_HOURS_UNVERIFIED: "Chưa xác minh được giờ mở cửa.",
  STALE_OPENING_HOURS: "Giờ mở cửa có thể đã thay đổi.",
  CLOSED_FOR_DATE: "Địa điểm đóng cửa ngày này.",
  NO_OPEN_INTERVAL_LONG_ENOUGH: "Thời gian mở cửa không đủ cho lượt ghé này.",
  LAST_ADMISSION_PASSED: "Đã quá giờ đón khách cuối.",
  LAST_ADMISSION_UNVERIFIED: "Chưa rõ giờ đón khách cuối.",
  START_ORIGIN_NOT_PROVIDED: "Chưa tính đường đến điểm đầu.",
  END_DESTINATION_NOT_PROVIDED: "Chưa tính đường đi sau điểm cuối.",
  ENTRANCE_UNVERIFIED: "Chưa xác minh lối vào.",
  FIXED_INTERVAL_CONFLICT: "Các hoạt động giữ giờ cũ bị trùng nhau.",
  UNTIMED_CONTEXT_BARRIER: "Hoạt động chưa có giờ làm gián đoạn tuyến.",
  POLICY_ESTIMATE: "Thời lượng ước tính theo loại địa điểm.",
  PROFILE_ESTIMATE: "Thời gian đi là ước tính theo phương tiện.",
  MISSING_COORDINATES: "Địa điểm còn thiếu tọa độ.",
  MISSING_COORDINATE: "Địa điểm còn thiếu tọa độ.",
  OVERLAP: "Hai hoạt động trùng giờ.",
  ORDER_TIME_MISMATCH: "Thứ tự đã lưu khác thứ tự theo giờ bắt đầu.",
  AMBIGUOUS_ORDER: "Cần xem lại thứ tự trước khi tính thời gian đi.",
  MISSING_ACTIVITY_TIME: "Có hoạt động thiếu giờ nên chưa kiểm tra được chặng đi.",
  INSUFFICIENT_TRAVEL_TIME: "Không đủ thời gian di chuyển giữa hai điểm.",
  STALE_ROUTE_EVIDENCE: "Dữ liệu đường đi đã cũ, thời gian chỉ để tham khảo.",
  MOCK_ROUTE_EVIDENCE: "Có chặng dùng dữ liệu mô phỏng.",
  SUSPECT_COORDINATE: "Kiểm tra lại vị trí ghim trên bản đồ.",
  SNAP_TOO_FAR: "Có điểm cách quá xa đường đi. Kiểm tra lại vị trí ghim.",
  ROUTE_UNAVAILABLE: "Chưa tìm được đường đi giữa hai điểm.",
  PROVIDER_NOT_CONFIGURED: "Chưa hỗ trợ phương tiện này trên chặng đã chọn.",
  PROVIDER_UNAVAILABLE: "Nguồn chỉ đường tạm thời không phản hồi.",
  TRAVEL_UNAVAILABLE: "Dịch vụ chỉ đường tạm thời không phản hồi.",
  DEADLINE_EXCEEDED: "Hết thời gian chờ chỉ đường.",
};
/** An unknown code still says something true, never the raw code. */
export function reasonLabel(reason: string) {
  const key = reason.replace(/^RESULTING_PLAN_/, "");
  return Object.hasOwn(REASONS, key) ? REASONS[key] : "Có điều kiện chưa kiểm tra được. Hãy xem lại trước khi đi.";
}

export function visitError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "UNSUPPORTED_DSS_SCOPE") return "Chưa hỗ trợ khu vực này. Hiện có Hà Nội, Quảng Ninh, Hải Phòng, Huế, Đà Nẵng và TP. Hồ Chí Minh.";
    if (error.code === "DSS_SCOPE_TOO_LARGE") return "Ngày này có quá nhiều hoạt động để tính cùng lúc. Hãy chọn ít hơn.";
    if (error.status === 429) return "Dịch vụ đang bận. Vui lòng thử lại sau ít phút.";
    if (error.status === 409) return error.reason === "EXPIRED" ? "Đề xuất đã hết hạn. Hãy xem đề xuất mới." : "Lịch trình vừa thay đổi. Hãy xem đề xuất mới.";
  }
  return errorMessage(error);
}
