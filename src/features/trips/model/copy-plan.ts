import { ApiError } from "../../../shared/api/api-client.ts";
import type { createTripsApi } from "../api/trips.api";
import type { Activity, DressCode, PackingItem, Plan, SelectedLocation, Trip } from "../types";
import { activityDay, dateKey, localTimestamp, sortedActivities, timeLabel, tripDays } from "../utils.ts";
import { isSampleId, sampleTrip } from "./sample-trips.ts";

/** What a new trip starts from: nothing, a sample itinerary, or a trip being duplicated. */
export type TripTemplate = "blank" | (string & {});
const COPY = /^trip:([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i;
export const copyOf = (tripId: string): TripTemplate => `trip:${tripId}`;
export const copiedTripId = (template: TripTemplate | undefined) => COPY.exec(template ?? "")?.[1];
export const isTemplate = (value: unknown): value is TripTemplate =>
  value === "blank" || (typeof value === "string" && (isSampleId(value) || COPY.test(value)));

/** A plan to copy, with the first day it was made for and the zone its clocks are in. */
export type PlanSource = {
  tripId?: string;
  firstDay: string;
  timezone: string;
  places: SelectedLocation[];
  activities: Activity[];
  dressCodes: DressCode[];
  packing: PackingItem[];
};
export const tripSource = (trip: Trip, plan: Plan): PlanSource => ({
  tripId: trip.id,
  firstDay: dateKey(trip.start_at, trip.timezone),
  timezone: trip.timezone,
  places: plan.selected_locations,
  activities: sortedActivities(plan.activities),
  dressCodes: plan.dress_codes,
  packing: plan.packing_items,
});

export function moveDay(day: string, by: number) {
  return new Date(Date.parse(`${day}T12:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
}
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

const SAMPLE_START = "2000-01-01";
export function sampleSource(id: string): PlanSource | undefined {
  if (!isSampleId(id)) return;
  const places: SelectedLocation[] = [];
  const activities: Activity[] = [];
  sampleTrip(id).days.forEach((stops, day) =>
    stops.forEach(([name, latitude, longitude, activityType, title]) => {
      const key = String(places.length);
      places.push({ id: key, name, address: null, latitude: String(latitude), longitude: String(longitude), provider_place_id: null, source: "MANUAL" });
      activities.push({
        id: key, trip_id: "", title, description: null, public_description: null, activity_type: activityType, selected_location_id: key,
        starts_at: null, ends_at: null, scheduled_date: moveDay(SAMPLE_START, day), position: activities.length, status: "TODO", source: "MANUAL", plan_version: 0,
      });
    }),
  );
  return { firstDay: SAMPLE_START, timezone: "UTC", places, activities, dressCodes: [], packing: [] };
}
export const sampleDays = (id: string) => (isSampleId(id) ? sampleTrip(id).days.length : 0);
export const tripLength = (trip: Trip) => tripDays(trip).length;

export type CopyApi = Pick<
  ReturnType<typeof createTripsApi>,
  "plan" | "place" | "saveLocation" | "saveLocationToken" | "reorderLocations" | "saveActivity" | "saveDressCode" | "savePackingBatch"
>;
const PACKING_BATCH = 50;
const degrees = (value: string | null) => (value?.trim() ? Number(value).toFixed(6) : null);
const instant = (value: string | null | undefined) => (value ? Date.parse(value) : null);
const text = (value: string | null | undefined) => value?.trim() || null;

/** Removes and returns the first match, so two equal items need two equal copies. */
function take<T>(items: T[], matches: (item: T) => boolean) {
  const index = items.findIndex(matches);
  return index < 0 ? undefined : items.splice(index, 1)[0];
}

/**
 * Fills a newly created trip from another plan, moved by whole days to the new start. Members, the
 * fund, what was ticked off, reminders and polls stay with the old trip.
 *
 * Every step first looks for what an earlier attempt already saved (a lost response can hide a
 * successful write), so trying again only adds what is missing and never touches other edits.
 */
export async function copyPlan(
  api: CopyApi,
  target: Pick<Trip, "id" | "start_at" | "timezone">,
  source: PlanSource,
  newKey: () => string,
  /** Copies the reference photo of an outfit; undefined when it cannot. */
  copyImage: (dressCodeId: string) => Promise<string | undefined> = async () => undefined,
) {
  const tripId = target.id;
  const shift = daysBetween(source.firstDay, dateKey(target.start_at, target.timezone));
  // Move the clock on the wall, not the instant: 08:00 stays 08:00 across daylight saving.
  const moveInstant = (at: string | null) => {
    if (!at) return null;
    const moved = localTimestamp(moveDay(dateKey(at, source.timezone), shift), timeLabel(at, source.timezone), target.timezone);
    if (!moved) throw Error("Có giờ trong lịch trình không tồn tại ở múi giờ này. Hãy chọn ngày đi khác.");
    return moved;
  };

  let current = await api.plan(tripId);
  if (!current.permissions.can_edit) throw Error("Bạn chưa có quyền sửa kế hoạch của chuyến mới.");
  let version = current.plan_version;
  const versionAfter = async (row: { plan_version?: number }) => row.plan_version ?? (await api.plan(tripId)).plan_version;
  const can = (key: "locations_write" | "dress_codes_write" | "packing_write") => current.capabilities?.[key] !== false;

  const placeIds = new Map<string, string>();
  if (can("locations_write")) {
    const saved = [...current.selected_locations];
    const same = (item: SelectedLocation, place: SelectedLocation) =>
      (!!place.provider_place_id && item.provider_place_id === place.provider_place_id) ||
      (item.name.trim() === place.name.trim() && degrees(item.latitude) === degrees(place.latitude) && degrees(item.longitude) === degrees(place.longitude));
    for (const place of source.places) {
      let copy = take(saved, (item) => same(item, place));
      if (!copy && place.provider_place_id) {
        // A place from the catalogue keeps its photo, opening hours and source this way.
        const token = await api.place(tripId, place.provider_place_id).then(
          (found) => found.selection_token,
          (cause: unknown) => {
            // The catalogue no longer has it: a plain pin below keeps the itinerary whole.
            if (cause instanceof ApiError && [400, 404, 422, 503].includes(cause.status)) return undefined;
            throw cause;
          },
        );
        if (token) copy = await api.saveLocationToken(tripId, { selection_token: token, expected_plan_version: version }, newKey());
      }
      if (!copy) {
        const attribution = place.metadata?.attribution;
        copy = await api.saveLocation(
          tripId,
          { name: place.name, address: place.address, latitude: place.latitude, longitude: place.longitude, attribution: Array.isArray(attribution) ? attribution : [], expected_plan_version: version },
          newKey(),
        );
      }
      placeIds.set(place.id, copy.id);
      if (!current.selected_locations.some((item) => item.id === copy.id)) version = await versionAfter(copy);
    }
    // Places someone else added would be missing from this list; the order then stays as it is.
    if (!saved.length && placeIds.size > 1 && current.capabilities?.locations_reorder)
      version = (await api.reorderLocations(tripId, [...placeIds.values()], version, newKey())).plan_version;
  }

  const activityIds = new Map<string, string>();
  const savedActivities = [...current.activities];
  let position = savedActivities.length;
  for (const item of source.activities) {
    const from = activityDay(item, source.timezone);
    const day = from ? moveDay(from, shift) : undefined;
    const input = {
      title: item.title,
      activity_type: item.activity_type,
      description: item.description,
      starts_at: moveInstant(item.starts_at),
      ends_at: moveInstant(item.ends_at),
      // The API takes a time or a day, never both.
      ...(item.starts_at ? {} : { scheduled_date: day ?? null }),
      selected_location_id: (item.selected_location_id && placeIds.get(item.selected_location_id)) || null,
      position,
    };
    let copy = take(
      savedActivities,
      (saved) =>
        saved.title.trim() === input.title.trim() &&
        saved.activity_type === input.activity_type &&
        activityDay(saved, target.timezone) === day &&
        instant(saved.starts_at) === instant(input.starts_at) &&
        instant(saved.ends_at) === instant(input.ends_at) &&
        saved.selected_location_id === input.selected_location_id,
    );
    if (!copy) {
      copy = await api.saveActivity(tripId, undefined, { ...input, expected_plan_version: version }, newKey());
      version = copy.plan_version;
      position++;
    }
    activityIds.set(item.id, copy.id);
  }

  if (can("dress_codes_write")) {
    const saved = [...current.dress_codes];
    for (const item of source.dressCodes) {
      const input = {
        scope_type: item.scope_type,
        plan_date: item.plan_date && moveDay(item.plan_date, shift),
        activity_id: (item.activity_id && activityIds.get(item.activity_id)) || null,
        label: item.label,
        description: item.description,
      };
      const done = take(saved, (other) => other.scope_type === input.scope_type && other.plan_date === input.plan_date && other.activity_id === input.activity_id && other.label.trim() === input.label.trim());
      if (done) continue;
      // The outfit is worth copying without its reference photo.
      const image = item.reference_image_available && current.capabilities?.dress_code_images_write ? await copyImage(item.id).catch(() => undefined) : undefined;
      version = await versionAfter(await api.saveDressCode(tripId, undefined, { ...input, ...(image ? { reference_image_id: image } : {}), expected_plan_version: version }, newKey()));
    }
  }

  if (can("packing_write")) {
    const saved = [...current.packing_items];
    const missing = source.packing
      .map((item) => ({ name: item.name, quantity: item.quantity, unit: item.unit, note: item.note, category: item.category, assigned_member_id: null, due_at: moveInstant(item.due_at) }))
      .filter(
        (item) =>
          !take(
            saved,
            (other) =>
              other.name.trim() === item.name.trim() &&
              Number(other.quantity) === Number(item.quantity) &&
              text(other.category) === text(item.category) &&
              text(other.unit) === text(item.unit) &&
              instant(other.due_at) === instant(item.due_at),
          ),
      );
    for (let from = 0; from < missing.length; from += PACKING_BATCH)
      version = (await api.savePackingBatch(tripId, missing.slice(from, from + PACKING_BATCH), version, newKey())).plan_version;
  }
}
