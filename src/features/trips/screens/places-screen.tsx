import { openURL } from "expo-linking";
import { router, useIsFocused } from "expo-router";
import { Bike, ChevronLeft, Footprints, LocateFixed, Navigation, Plus, X, type LucideIcon } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedScrollHandler, useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CalendarPlus, Car, CircleAlert, Info, Search, Trash2 } from "@/shared/ui/brand-lucide";
import { ApiError } from "@/shared/api/api-client";
import { errorMessage } from "@/shared/api/errors";
import type { Box } from "@/features/shell/model/page-flight";
import { PulledPage, PullFrame, usePullFlight } from "@/features/shell/pull-flight";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useCommand } from "@/shared/hooks/use-command";
import { useTheme } from "@/shared/theme/theme-provider";
import { shadowCard } from "@/shared/theme/tokens";
import { ArrivalProvider, Button, Callout, EmptyState, Eyebrow, FlyIn, Heading, ResourceState, Screen, Segmented, Sheet, TextField, TopBar, toast, useTabArrival, whenLoaded } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import { PlaceCard } from "../components/place-card";
import { usePlaceSelection } from "../components/place-selection";
import { mapAvailable, TripMap, type MapPoint, type MapRoute } from "../components/trip-map";
import { sectionOrder, switchTripSection, TRIP_BAR_SPACE, TripTabBar } from "../components/trip-navigation";
import { handTrip, useTrip } from "../hooks/use-trip";
import { activityMinutes, nextSlot } from "../model/auto-schedule";
import { DEFAULT_CENTER, POI_GROUPS, centerOf, distanceLabel, durationLabel, formActivityType, regionBbox, straightLine, validCoordinates, type MapRegion } from "../model/place";
import { listScale } from "../model/photo-flight";
import { coordsOf, fromPoi, fromSaved, matchingLocation, storeLocation, type PlaceItem } from "../model/place-item";
import type { Activity, ActivityInput, Plan, PoiCategory, PoiQuery, RouteMode, Trip } from "../types";
import { activityDay, calendarLabel, sortedActivities, timeLabel, tripDays } from "../utils";

type Tab = "saved" | "explore" | "route";
/** Metres per second for time estimates when only a car route (or no route) is known. */
const SPEED: Record<RouteMode, number> = { DRIVING: 8.3, WALKING: 1.25, CYCLING: 4.2 };
const MODES: { value: RouteMode; label: string; icon: LucideIcon }[] = [
  { value: "DRIVING", label: "Xe máy, ô tô", icon: Car },
  { value: "WALKING", label: "Đi bộ", icon: Footprints },
  { value: "CYCLING", label: "Xe đạp", icon: Bike },
];
const PAGE = 12;
const travelWarnings: Record<string, string> = {
  OPENING_HOURS_NOT_AVAILABLE: "Chưa có giờ mở cửa. Hãy kiểm tra trước khi ghé thăm.",
  STALE_CACHE: "Thông tin gần nhất được lưu tạm và có thể đã thay đổi.",
};

type RouteState = { line: MapRoute; distance: number; duration?: number; key: string; basis: "road" | "car-estimate" | "straight"; attribution: { text: string; url: string | null }[] };

/** Floating chip over the map: white surface with a soft shadow. */
function MapChip({ label, selected, onPress, a11y }: { label: string; selected: boolean; onPress: () => void; a11y?: string }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={shadowCard}
      className={cn("h-9 justify-center rounded-full border px-3.5", selected ? "border-primary bg-primary" : "border-border bg-surface")}
    >
      <Text className={cn("font-sans-semibold text-[13px]", selected ? "text-primary-foreground" : "text-ink")}>{label}</Text>
    </Pressable>
  );
}

export default function PlacesScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { selectPlace, setFlight, open, pull } = usePlaceSelection();
  const { reduceMotion } = useAccessibilityPreferences();
  const focused = useIsFocused();
  /** The place page lies over this list, which must still be there when the photo comes back. */
  const stay = useRef(false);
  const resource = useTrip(false, stay);
  const arrival = whenLoaded(useTabArrival(sectionOrder("places"), !!resource.data));
  const { data, api, id } = resource;
  const command = useCommand();
  const plan = data?.plan;
  const trip = data?.trip;
  const sharedWrites = plan?.capabilities?.locations_write === true;
  const editable = !!plan?.permissions.can_edit;
  const canWrite = editable && !resource.loading && !resource.error && !command.busy;
  const { height } = useWindowDimensions();
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  const showMap = mapAvailable && !tilesUnavailable;
  const mapHeight = showMap ? Math.max(360, Math.min(540, height * 0.54)) : insets.top + 246;
  const { scrollY } = arrival;
  const follow = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  // A finger on the map moves the map; below it, it pulls the page.
  const flight = usePullFlight({ scrollY, refresh: resource.reload, from: mapHeight });
  const [chosenTab, setTab] = useState<Tab>();
  const [selected, setSelected] = useState<string>();
  const [fitKey, setFitKey] = useState(0);
  const [mapType, setMapType] = useState<"standard" | "paper">("standard");
  const [error, setError] = useState<string>();
  const [limit, setLimit] = useState(PAGE);
  // Explore
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<PoiCategory>("tourism");
  const [results, setResults] = useState<{ items: PlaceItem[]; note?: string; mock?: boolean; warnings: string[]; truncated?: boolean }>();
  const [searching, setSearching] = useState(false);
  const [moved, setMoved] = useState<MapRegion>();
  const search = useRef<AbortController | null>(null);
  const lastSearch = useRef("");
  // Route
  const days = useMemo(() => (trip ? tripDays(trip) : []), [trip]);
  const [day, setDay] = useState<string>();
  const [mode, setMode] = useState<RouteMode>("DRIVING");
  const [route, setRoute] = useState<RouteState>();
  // Manual add / delete / quick add
  const [manual, setManual] = useState(false);
  const [placeName, setPlaceName] = useState("");
  const [address, setAddress] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [manualError, setManualError] = useState<string>();
  const [deleting, setDeleting] = useState<PlaceItem>();
  const [adding, setAdding] = useState<PlaceItem>();
  const quick = useCommand();
  const [pendingAdd, setPendingAdd] = useState<{ input: ActivityInput; key: string; where: string }>();
  useEffect(() => () => search.current?.abort(), []);

  // Day route: the day's activities that are attached to a place with coordinates, in order.
  const routeDay = day ?? days[0];
  const stops = useMemo(
    () =>
      !plan || !trip || !routeDay
        ? []
        : sortedActivities(plan.activities.filter((a) => activityDay(a, trip.timezone) === routeDay)).flatMap((activity) => {
            const location = plan.selected_locations.find((p) => p.id === activity.selected_location_id);
            const place = location && fromSaved(location);
            return place && validCoordinates(place.latitude, place.longitude) ? [{ activity, place }] : [];
          }),
    [plan, trip, routeDay],
  );
  const tab = chosenTab ?? (stops.length ? "route" : "saved");
  const savedPlaces = useMemo(() => (plan?.selected_locations ?? []).map(fromSaved), [plan?.selected_locations]);
  const savedCenter = useMemo(() => centerOf(savedPlaces.flatMap((p) => coordsOf(p) ?? [])), [savedPlaces]);
  const center = savedCenter ?? DEFAULT_CENTER;
  const activitiesAt = (placeId: string) => (plan?.activities ?? []).filter((a) => a.selected_location_id === placeId);
  const sharedMatch = (place: PlaceItem) => matchingLocation(plan?.selected_locations ?? [], place);
  function openDetails(place: PlaceItem, row: string, activityId?: string, photo?: Box) {
    const flies = !!photo && photo.width > 0 && !reduceMotion && !!data;
    selectPlace(place);
    setFlight(flies ? { row, from: photo } : undefined);
    if (flies) {
      stay.current = true;
      handTrip(api, id, data);
    }
    router.push({
      pathname: "/trip/[id]/place",
      params: {
        id,
        placeId: place.id,
        ...(place.id.startsWith("poi:") || place.id.startsWith("search:") ? { q: place.name } : {}),
        ...(activityId ? { activityId } : {}),
        ...(flies ? { via: "photo" } : {}),
      },
    });
  }
  const behind = useAnimatedStyle(() => ({ transform: [{ scale: listScale(open.get(), pull.get()) }] }));

  async function runSearch(next: PoiQuery) {
    if (!data) return;
    search.current?.abort();
    const request = new AbortController();
    search.current = request;
    lastSearch.current = JSON.stringify(next);
    setSearching(true);
    setResults(undefined);
    setError(undefined);
    setMoved(undefined);
    setLimit(PAGE);
    try {
      const response = await api.trips.poiSearch(id, { limit: 40, ...next }, request.signal);
      if (request.signal.aborted) return;
      setResults({
        items: response.data.map(fromPoi),
        warnings: response.meta.warnings ?? [],
        truncated: response.meta.bbox_truncated,
        note: response.meta.status === "ERROR" && !response.data.length ? "Nguồn địa điểm cho nhóm này chưa sẵn sàng. Thử nhóm khác hoặc tự thêm địa điểm." : undefined,
      });
      setSelected(undefined);
      setFitKey((value) => value + 1);
    } catch (cause) {
      if (request.signal.aborted) return;
      // Older servers only offer text search through /travel/places.
      if (cause instanceof ApiError && cause.status === 404 && next.q) {
        try {
          const legacy = await api.trips.searchPlaces(id, next.q, request.signal);
          if (request.signal.aborted) return;
          setResults({
            mock: legacy.meta.is_mock,
            warnings: legacy.meta.warnings ?? [],
            items: legacy.data.map((p) => ({
              id: "search:" + p.id,
              name: p.name,
              address: p.address,
              latitude: p.coordinates.latitude,
              longitude: p.coordinates.longitude,
              icon: "📍",
              source: "Dịch vụ địa điểm",
              attribution: legacy.meta.attribution ?? [],
            })),
          });
          setFitKey((value) => value + 1);
          return;
        } catch (legacyCause) {
          if (!request.signal.aborted) setError(errorMessage(legacyCause) + " Bạn vẫn có thể tự nhập địa điểm.");
          return;
        }
      }
      if (cause instanceof ApiError && cause.status === 404) {
        setResults({ items: [], warnings: [], note: "Máy chủ này chỉ hỗ trợ tìm theo tên. Nhập tên địa điểm rồi bấm Tìm." });
        return;
      }
      setError(errorMessage(cause) + " Bạn vẫn có thể tự nhập địa điểm.");
    } finally {
      if (!request.signal.aborted) setSearching(false);
    }
  }
  const textQuery = (q: string, category: PoiCategory): PoiQuery => ({ q, category, latitude: center.latitude, longitude: center.longitude });
  const nearbyQuery = (category: PoiCategory): PoiQuery => ({ category, latitude: center.latitude, longitude: center.longitude, radius_m: 5000 });
  function searchText() {
    const q = query.trim();
    if (!q || q.length > 200) {
      setError("Nhập tên địa điểm từ 1 đến 200 ký tự.");
      return;
    }
    setTab("explore");
    void runSearch(textQuery(q, group));
  }
  // Results follow the text as it is typed (debounced), so the map fills in while typing.
  const typed = query.trim();
  useEffect(() => {
    if (tab !== "explore" || typed.length < 2 || typed.length > 200) return;
    const next = textQuery(typed, group);
    if (lastSearch.current === JSON.stringify(next)) return;
    const timer = setTimeout(() => void runSearch(next), 380);
    return () => clearTimeout(timer);
  });
  function openExplore() {
    setTab("explore");
    setSelected(undefined);
    if (!results && !searching) void runSearch(nearbyQuery(group));
    else setFitKey((value) => value + 1);
  }

  async function saveShared(place: PlaceItem, quiet = false) {
    if (!canWrite || !data || !sharedWrites) return;
    const existing = sharedMatch(place);
    if (existing) return existing;
    const version = data.plan.plan_version;
    const result = await command.run({ place, version }, (key) => storeLocation(api.trips, id, place, version, key));
    if (result) {
      if (!quiet) toast.success(`Đã lưu “${place.name}” cho cả nhóm.`);
      await resource.reload();
    }
    return result;
  }
  function customize(place: PlaceItem, chosenDay?: string, locationId?: string) {
    router.push({
      pathname: "/trip/[id]/activity",
      params: {
        id,
        title: place.name,
        note: place.address,
        ...(locationId ? { locationId } : {}),
        ...(place.activityType ? { activityType: formActivityType(place.activityType) } : {}),
        ...(place.durationMin ? { duration: String(place.durationMin) } : {}),
        ...(chosenDay ? { day: chosenDay } : {}),
      },
    });
  }
  /** One step from the map to the plan: save the place if needed, then create the activity. */
  async function quickAdd(place: PlaceItem, chosenDay: string, slot?: { starts_at: string; ends_at: string }) {
    if (!canWrite || !data || quick.busy) return false;
    const result = await quick.run({ place: place.id, chosenDay, slot }, async (key) => {
      let intent = pendingAdd;
      if (!intent) {
        const location = sharedMatch(place) ?? (sharedWrites ? await saveShared(place, true) : undefined);
        if (sharedWrites && !location) throw new Error("Chưa lưu được địa điểm. Hãy kiểm tra rồi thử lại.");
        const latest = await api.trips.plan(id);
        const input: ActivityInput = {
          title: place.name.trim().slice(0, 255),
          activity_type: place.activityType ? formActivityType(place.activityType) : "SIGHTSEEING",
          description: place.address.trim() || null,
          public_description: null,
          selected_location_id: location?.id ?? null,
          position: latest.activities.length,
          expected_plan_version: latest.plan_version,
          ...(slot ? { starts_at: slot.starts_at, ends_at: slot.ends_at } : { starts_at: null, ends_at: null, scheduled_date: chosenDay === "unscheduled" ? null : chosenDay }),
        };
        const where = chosenDay === "unscheduled" ? "mục Chưa xếp lịch" : `Ngày ${days.indexOf(chosenDay) + 1}${slot ? ` · ${timeLabel(slot.starts_at, data.trip.timezone)}` : ""}`;
        intent = { input, key, where };
        setPendingAdd(intent);
      }
      // Polling can move the suggested slot and plan version after a lost success.
      // Retry the frozen request even when the displayed plan has already advanced.
      try {
        await api.trips.saveActivity(id, undefined, intent.input, intent.key);
      } catch (cause) {
        if (cause instanceof ApiError && [400, 401, 403, 404, 409, 422].includes(cause.status)) {
          setPendingAdd(undefined);
          await resource.reload();
        }
        throw cause;
      }
      setPendingAdd(undefined);
      toast.success(`Đã thêm “${intent.input.title}” vào ${intent.where}.`, { action: { label: "Xem", onPress: () => switchTripSection(id, "places", "itinerary") } });
      await resource.reload();
      return true;
    });
    return !!result;
  }
  async function addManual() {
    if (!sharedWrites || !editable) return;
    if (!placeName.trim()) {
      setManualError("Nhập tên địa điểm.");
      return;
    }
    const lat = latitude.trim() ? Number(latitude) : null;
    const lon = longitude.trim() ? Number(longitude) : null;
    if ((latitude.trim() || longitude.trim()) && !validCoordinates(lat, lon)) {
      setManualError("Nhập đủ vĩ độ (-90 đến 90) và kinh độ (-180 đến 180), hoặc để trống cả hai.");
      return;
    }
    const place: PlaceItem = { id: "manual", name: placeName.trim(), address: address.trim(), latitude: lat, longitude: lon, source: "Tự nhập", attribution: [] };
    if (await saveShared(place)) {
      setManual(false);
      setPlaceName("");
      setAddress("");
      setLatitude("");
      setLongitude("");
      setTab("saved");
    }
  }
  async function directions(place: PlaceItem) {
    try {
      await openURL(
        `https://www.google.com/maps/dir/?api=1&destination=${place.latitude},${place.longitude}${mode === "WALKING" ? "&travelmode=walking" : mode === "CYCLING" ? "&travelmode=bicycling" : ""}`,
      );
    } catch {
      setError("Chưa thể mở chỉ đường trên thiết bị này.");
    }
  }

  const unplaced = plan && trip && routeDay ? plan.activities.filter((a) => activityDay(a, trip.timezone) === routeDay && !stops.some((s) => s.activity.id === a.id)) : [];
  const stopKey = `${routeDay}|${mode}|` + stops.map((s) => `${s.place.latitude},${s.place.longitude}`).join(";");
  const needsRoute = tab === "route" && stops.length > 1 && route?.key !== stopKey;
  useEffect(() => {
    if (!needsRoute) return;
    const coords = stopKey
      .split("|")[2]
      .split(";")
      .map((pair) => {
        const [lat, lon] = pair.split(",").map(Number);
        return { latitude: lat, longitude: lon };
      });
    const request = new AbortController();
    const fallback = straightLine(coords);
    const straight = (): RouteState => ({
      key: stopKey,
      line: { geometry: fallback.geometry, estimated: true },
      distance: fallback.distance_m,
      duration: fallback.distance_m / SPEED[mode],
      basis: "straight",
      attribution: [],
    });
    const finish = (value: RouteState) => {
      if (request.signal.aborted) return;
      setRoute(value);
      setFitKey((current) => current + 1);
    };
    (async () => {
      try {
        const response = await api.trips.route(coords, mode, request.signal);
        if (!response.data) return finish(straight());
        // A car-profile answer for walking/cycling: road path, time from distance.
        const carOnly = mode !== "DRIVING" && response.meta.warnings?.includes("ESTIMATED_BY_CAR_PROFILE");
        return finish({
          key: stopKey,
          line: { geometry: response.data.geometry, estimated: false },
          distance: response.data.distance_m,
          duration: carOnly ? response.data.distance_m / SPEED[mode] : response.data.duration_seconds,
          basis: carOnly ? "car-estimate" : "road",
          attribution: response.meta.attribution ?? [],
        });
      } catch {
        if (request.signal.aborted) return;
        // No walking/cycling server: follow the road network by car and estimate the time.
        if (mode !== "DRIVING") {
          try {
            const car = await api.trips.route(coords, "DRIVING", request.signal);
            if (car.data)
              return finish({
                key: stopKey,
                line: { geometry: car.data.geometry, estimated: false },
                distance: car.data.distance_m,
                duration: car.data.distance_m / SPEED[mode],
                basis: "car-estimate",
                attribution: car.meta.attribution ?? [],
              });
          } catch {
            // Fall through to the straight line.
          }
        }
        finish(straight());
      }
    })();
    return () => request.abort();
  }, [needsRoute, stopKey, mode, api]);
  const activeRoute = tab === "route" && stops.length > 1 && route?.key === stopKey ? route : undefined;

  type Row = { place: PlaceItem; tone: "saved" | "result" | "stop"; marker?: string; meta?: string; activity?: Activity };
  const listed: Row[] = useMemo(
    () =>
      tab === "saved"
        ? savedPlaces.map((place, index) => {
            const count = (plan?.activities ?? []).filter((a) => a.selected_location_id === place.id).length;
            return { place, tone: "saved" as const, marker: String(index + 1), meta: count ? `Đã gắn với ${count} hoạt động` : "Chưa gắn với hoạt động nào" };
          })
        : tab === "explore"
          ? (results?.items ?? []).map((place) => ({ place, tone: "result" as const }))
          : stops.map((stop, index) => ({
              place: stop.place,
              tone: "stop" as const,
              marker: String(index + 1),
              activity: stop.activity,
              meta: stop.activity.title + (stop.activity.starts_at ? ` · ${timeLabel(stop.activity.starts_at, trip!.timezone)}` : ""),
            })),
    [tab, savedPlaces, plan?.activities, results, stops, trip],
  );
  const points: MapPoint[] = useMemo(
    () =>
      listed.flatMap(({ place, tone, marker, activity }) => {
        const at = coordsOf(place);
        return at ? [{ id: activity?.id ?? place.id, name: place.name, ...at, tone, label: marker ?? place.icon }] : [];
      }),
    [listed],
  );
  // The tapped place comes first in the list, right under the map.
  const ordered = selected && tab !== "route" ? [...listed.filter((row) => row.place.id === selected), ...listed.filter((row) => row.place.id !== selected)] : listed;
  const shown = tab === "explore" ? ordered.slice(0, limit) : ordered;
  const credits = tab === "explore" ? [...new Set((results?.items ?? []).map((item) => item.source).filter(Boolean))] : [];
  const switchTab = (next: Tab) => {
    if (next === tab) return;
    if (next === "explore") {
      openExplore();
      return;
    }
    setTab(next);
    setSelected(undefined);
    setFitKey((value) => value + 1);
  };
  const marked = selected ? listed.find((row) => (row.activity?.id ?? row.place.id) === selected) : undefined;
  const back = () => (router.canGoBack() ? router.back() : switchTripSection(id, "places", "overview"));

  if (!data || !plan || !trip)
    return (
      <Screen>
        <TopBar title="Bản đồ chuyến đi" onBack={back} />
        <ResourceState loading={resource.loading} error={resource.error} hasData={false} onRetry={() => void resource.reload()} />
        <TripTabBar visible={resource.loading ? null : false} />
      </Screen>
    );

  const page = (
    <>
      <View style={{ height: mapHeight }} className="bg-primary-soft">
        {showMap ? (
          <TripMap
            points={points}
            selectedId={selected}
            onSelect={setSelected}
            route={activeRoute?.line}
            mapType={mapType}
            fitKey={`${tab}:${routeDay}:${fitKey}`}
            onUserMove={tab === "explore" ? setMoved : undefined}
            onTilesUnavailable={() => {
              setMoved(undefined);
              setTilesUnavailable(true);
            }}
            height={mapHeight}
          />
        ) : (
          <View className="flex-1 items-center justify-end gap-2 px-5 pb-8">
            <Text accessibilityLiveRegion="polite" className="text-center font-sans text-sm text-ink">
              Không tải được bản đồ. Bạn vẫn có thể tìm và lưu địa điểm từ danh sách.
            </Text>
            <Button label="Tải lại bản đồ" size="sm" variant="secondary" block={false} onPress={() => setTilesUnavailable(false)} />
          </View>
        )}
        <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 10, left: 16, right: 16, gap: 8, zIndex: 500 }}>
          <View className="flex-row items-center gap-2">
            <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={back} style={shadowCard} className="h-12 w-12 items-center justify-center rounded-full border border-border bg-surface">
              <ChevronLeft size={22} color={colors.ink} />
            </Pressable>
            <View style={shadowCard} className="h-12 flex-1 flex-row items-center gap-2 rounded-full border border-border bg-surface pl-4 pr-1.5">
              <Search size={18} color={colors.mutedForeground} />
              <TextInput
                accessibilityLabel="Khám phá địa điểm"
                value={query}
                onChangeText={(value) => {
                  search.current?.abort();
                  lastSearch.current = "";
                  setSearching(false);
                  setResults(undefined);
                  setQuery(value);
                  if (value.trim()) setTab("explore");
                }}
                placeholder="Tìm địa điểm"
                placeholderTextColor={colors.mutedForeground}
                maxLength={200}
                returnKeyType="search"
                onSubmitEditing={searchText}
                autoCorrect={false}
                className="min-w-0 flex-1 py-2 font-sans text-[15px] text-foreground"
                style={Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : undefined}
              />
              {!!query && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Xoá từ khoá"
                  hitSlop={8}
                  onPress={() => {
                    setQuery("");
                    void runSearch(nearbyQuery(group));
                  }}
                  className="h-7 w-7 items-center justify-center rounded-full bg-surface-muted"
                >
                  <X size={14} color={colors.mutedForeground} />
                </Pressable>
              )}
              {!!query && <Button label="Tìm" size="sm" block={false} loading={searching} accessibilityLabel="Tìm địa điểm" onPress={searchText} />}
            </View>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
            {POI_GROUPS.map((item) => (
              <MapChip
                key={item.value}
                label={item.label}
                selected={tab === "explore" && group === item.value}
                onPress={() => {
                  setGroup(item.value);
                  setTab("explore");
                  void runSearch(typed ? textQuery(typed, item.value) : nearbyQuery(item.value));
                }}
              />
            ))}
          </ScrollView>
        </View>
        {showMap && (
          <View pointerEvents="box-none" style={{ position: "absolute", bottom: 34, left: 16, right: Platform.OS === "web" ? 58 : 16, zIndex: 500 }} className="flex-row items-end justify-between">
            <View className="flex-row gap-1.5">
              <MapChip label="Số" a11y="Bản đồ số" selected={mapType === "standard"} onPress={() => setMapType("standard")} />
              <MapChip label="Giấy" a11y="Bản đồ giấy" selected={mapType === "paper"} onPress={() => setMapType("paper")} />
            </View>
            {!!points.length && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hiện toàn bộ điểm trên bản đồ"
                onPress={() => setFitKey((value) => value + 1)}
                style={shadowCard}
                className="h-11 w-11 items-center justify-center rounded-full border border-border bg-surface"
              >
                <LocateFixed size={20} color={colors.ink} />
              </Pressable>
            )}
          </View>
        )}
        {showMap && marked && !searching && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Chi tiết ${marked.place.name}`}
            onPress={() => openDetails(marked.place, marked.activity?.id ?? marked.place.id, marked.activity?.id)}
            style={[shadowCard, { position: "absolute", bottom: 90, alignSelf: "center", maxWidth: "85%", zIndex: 500 }]}
            className="flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2.5"
          >
            <Text numberOfLines={1} className="flex-shrink font-sans-bold text-[13px] text-ink">
              {marked.place.name}
            </Text>
            <Text className="font-sans-bold text-[13px] text-primary">Xem ›</Text>
          </Pressable>
        )}
        {showMap && tab === "explore" && moved && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              // Viewport search replaces the text search, including its pending debounce.
              setQuery("");
              void runSearch({ bbox: regionBbox(moved), category: group, limit: 150 });
            }}
            style={[shadowCard, { position: "absolute", top: insets.top + 118, alignSelf: "center", zIndex: 501 }]}
            className="rounded-full border border-border bg-surface px-3.5 py-2"
          >
            <Text className="font-sans-bold text-[13px] text-primary">Tìm trong khu vực này</Text>
          </Pressable>
        )}
        {showMap && searching && (
          <View pointerEvents="none" style={{ position: "absolute", top: insets.top + 118, alignSelf: "center", zIndex: 501 }} className="flex-row items-center gap-2 rounded-full bg-ink/80 px-3 py-1.5">
            <ActivityIndicator size="small" color="#fff" />
            <Text className="font-sans-bold text-[12px] text-white">Đang tìm…</Text>
          </View>
        )}
      </View>

      {/* The map stays still; the sheet below it flies in. */}
      <ArrivalProvider value={arrival}>
        <View className="-mt-5 gap-3.5 rounded-t-[28px] bg-background px-5 pt-2.5">
          <View className="h-[5px] w-11 self-center rounded-full bg-surface-sunken" />
          <FlyIn>
            <View className="gap-0.5">
              <Heading level={2}>{tab === "route" && routeDay ? `Ngày ${days.indexOf(routeDay) + 1} · ${stops.length} điểm dừng` : tab === "saved" ? "Địa điểm của nhóm" : "Khám phá quanh đây"}</Heading>
              <Text className="font-sans text-[13px] text-muted-foreground">
                {tab === "route"
                  ? activeRoute
                    ? `${distanceLabel(activeRoute.distance)}${activeRoute.duration ? ` · ${durationLabel(activeRoute.duration / 60)}` : ""}`
                    : stops.length > 1
                      ? "Đang tính lộ trình…"
                      : "Theo thứ tự lộ trình"
                  : tab === "saved"
                    ? `${savedPlaces.length} địa điểm · ${trip.name}`
                    : results && !searching && results.items.length
                      ? `${results.items.length} địa điểm ${typed ? `cho “${typed}”` : "quanh địa điểm của nhóm"}${results.truncated ? " · phóng to để xem đủ" : ""}`
                      : "Gợi ý trong khung bản đồ"}
              </Text>
            </View>
          </FlyIn>

          <FlyIn>
            <Segmented
              label="Danh sách địa điểm"
              options={[
                { value: "saved", label: `Đã lưu · ${savedPlaces.length}` },
                { value: "explore", label: "Quanh đây" },
                { value: "route", label: "Lộ trình" },
              ]}
              value={tab}
              onChange={switchTab}
            />
          </FlyIn>

          {tab === "saved" && editable && sharedWrites && (
            <FlyIn>
              <Button
                label="Tự thêm địa điểm"
                icon={Plus}
                variant="secondary"
                size="sm"
                block={false}
                disabled={!canWrite}
                onPress={() => {
                  setManualError(undefined);
                  setManual(true);
                }}
              />
            </FlyIn>
          )}
          {!sharedWrites && <Text className="font-sans text-[13px] text-muted-foreground">Máy chủ chưa hỗ trợ lưu địa điểm cho nhóm. Bạn vẫn có thể tìm và thêm hoạt động.</Text>}

          {tab === "route" && (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerStyle={{ gap: 6, paddingHorizontal: 20 }}>
                {days.map((value, index) => (
                  <Pressable
                    key={value}
                    accessibilityRole="tab"
                    accessibilityLabel={`Ngày ${index + 1} · ${calendarLabel(value)}`}
                    accessibilityState={{ selected: routeDay === value }}
                    onPress={() => {
                      setDay(value);
                      setSelected(undefined);
                    }}
                    className={cn("h-9 justify-center rounded-full border px-3.5", routeDay === value ? "border-primary bg-primary" : "border-border bg-surface")}
                  >
                    <Text className={cn("font-sans-semibold text-[13px]", routeDay === value ? "text-primary-foreground" : "text-ink")}>
                      Ngày {index + 1} · {value.slice(8)}/{value.slice(5, 7)}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <View accessibilityRole="tablist" className="flex-row gap-1.5">
                {MODES.map(({ value, label, icon: Glyph }) => {
                  const on = mode === value;
                  return (
                    <Pressable
                      key={value}
                      accessibilityRole="tab"
                      accessibilityLabel={label}
                      accessibilityState={{ selected: on }}
                      onPress={() => setMode(value)}
                      className={cn("h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-full border", on ? "border-primary bg-primary-soft" : "border-border bg-surface")}
                    >
                      <Glyph size={16} color={on ? colors.primarySoftForeground : colors.mutedForeground} />
                      <Text numberOfLines={1} className={cn("font-sans-semibold text-[13px]", on ? "text-primary-soft-foreground" : "text-foreground")}>
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          {error && (
            <Callout icon={CircleAlert} tone="danger" live>
              {error}
            </Callout>
          )}
          {command.error && !adding && !deleting && !manual && (
            <>
              <Callout icon={CircleAlert} tone="danger" live>
                {command.error}
              </Callout>
              <Button
                label="Tải lại địa điểm của nhóm"
                variant="secondary"
                size="md"
                onPress={() => {
                  command.clearError();
                  void resource.reload();
                }}
              />
            </>
          )}
          {tab === "explore" && results?.mock && <Callout icon={Info}>Kết quả từ nguồn dữ liệu mô phỏng của môi trường thử nghiệm.</Callout>}
          {tab === "explore" &&
            results?.warnings.map((warning) =>
              travelWarnings[warning] ? (
                <Text key={warning} className="font-sans text-[13px] text-muted-foreground">
                  {travelWarnings[warning]}
                </Text>
              ) : null,
            )}
          {tab === "explore" && results?.note && <Callout icon={Info}>{results.note}</Callout>}

          <FlyIn>
            <View className="gap-2.5">
              {shown.map(({ place, tone, marker, meta, activity }) => {
                const savedRow = tab === "saved" ? plan.selected_locations.find((p) => p.id === place.id) : sharedMatch(place);
                const hasCoords = !!coordsOf(place);
                const row = activity?.id ?? place.id;
                return (
                  <PlaceCard
                    key={row}
                    row={row}
                    place={place}
                    tone={tone}
                    marker={marker}
                    selected={selected === row}
                    meta={tab === "explore" ? (savedRow ? "✓ Đã lưu cho nhóm" : undefined) : meta}
                    onPress={(photo) => openDetails(place, row, activity?.id, photo)}
                  >
                    {editable && tab !== "route" && (
                      <Button
                        label="Thêm vào lịch"
                        accessibilityLabel={`Thêm hoạt động tại ${place.name}`}
                        icon={CalendarPlus}
                        size="sm"
                        block={false}
                        disabled={!canWrite}
                        onPress={() => {
                          command.clearError();
                          setError(undefined);
                          quick.clearError();
                          setAdding(place);
                        }}
                      />
                    )}
                    {editable && sharedWrites && tab === "explore" && !savedRow && (
                      <Button label="Lưu cho nhóm" accessibilityLabel={`Lưu ${place.name} cho nhóm`} size="sm" variant="secondary" block={false} disabled={!canWrite} onPress={() => void saveShared(place)} />
                    )}
                    {hasCoords && tab !== "route" && (
                      <Button label="Chỉ đường" accessibilityLabel={`Chỉ đường tới ${place.name}`} icon={Navigation} size="sm" variant="ghost" block={false} onPress={() => void directions(place)} />
                    )}
                    {editable && sharedWrites && tab === "saved" && !activitiesAt(place.id).length && (
                      <Button label="Xoá" accessibilityLabel={`Xoá ${place.name} khỏi nhóm`} icon={Trash2} size="sm" variant="ghost" block={false} disabled={!canWrite} onPress={() => setDeleting(place)} />
                    )}
                  </PlaceCard>
                );
              })}
            </View>
          </FlyIn>
          {tab === "explore" && ordered.length > shown.length && (
            <Button label={`Xem thêm ${Math.min(PAGE, ordered.length - shown.length)} địa điểm`} variant="ghost" size="md" onPress={() => setLimit((value) => value + PAGE)} />
          )}

          {tab === "saved" && !savedPlaces.length && (
            <FlyIn>
              <EmptyState scene="day" title="Chưa có điểm dừng" body="Mở Quanh đây để tìm nơi muốn đến rồi lưu cho cả nhóm.">
                <Button label="Khám phá quanh đây" size="md" block={false} className="self-center" onPress={openExplore} />
              </EmptyState>
            </FlyIn>
          )}
          {tab === "explore" && !searching && results && !results.items.length && !results.note && (
            <EmptyState scene="search" title="Thử một ý tưởng khác nhé" body="Đổi nhóm địa điểm, tìm theo tên hoặc kéo bản đồ rồi bấm “Tìm trong khu vực này”." />
          )}
          {tab === "route" && stops.length < 2 && (
            <EmptyState
              scene="day"
              title={stops.length ? "Cần thêm một điểm dừng" : "Ngày này chưa có điểm dừng"}
              body="Lộ trình nối các hoạt động trong ngày đã gắn địa điểm. Thêm địa điểm vào lịch trình từ tab Đã lưu hoặc Quanh đây."
            />
          )}
          {tab === "route" && unplaced.length > 0 && (
            <View className="flex-row items-start gap-1.5">
              <X size={13} color={colors.mutedForeground} />
              <Text className="flex-1 font-sans text-[12px] leading-[17px] text-muted-foreground">Chưa có trên lộ trình (chưa gắn địa điểm): {unplaced.map((a) => a.title).join(", ")}.</Text>
            </View>
          )}
          {tab === "route" && activeRoute && (
            <View className="gap-1">
              <Text className="font-sans text-[12px] leading-[17px] text-muted-foreground">
                {activeRoute.basis === "straight"
                  ? "Đường chim bay (nét đứt) · chưa có dữ liệu chỉ đường, khoảng cách thực tế sẽ dài hơn."
                  : activeRoute.basis === "car-estimate"
                    ? `Theo đường xe chạy qua ${stops.length} điểm · thời gian ${mode === "WALKING" ? "đi bộ" : "đạp xe"} ước tính theo quãng đường.`
                    : `Theo đường ${mode === "WALKING" ? "đi bộ" : mode === "CYCLING" ? "xe đạp" : "xe chạy"} thực tế qua ${stops.length} điểm.`}
              </Text>
              {activeRoute.attribution.length > 0 && (
                <View className="flex-row flex-wrap gap-x-2.5">
                  {activeRoute.attribution.map((item) =>
                    item.url ? (
                      <Text key={item.text} accessibilityRole="link" onPress={() => void openURL(item.url!).catch(() => {})} className="font-sans text-[11px] text-primary underline">
                        {item.text}
                      </Text>
                    ) : (
                      <Text key={item.text} className="font-sans text-[11px] text-muted-foreground">
                        {item.text}
                      </Text>
                    ),
                  )}
                </View>
              )}
            </View>
          )}
          {credits.length > 0 && <Text className="text-center font-sans text-[11px] leading-[15px] text-muted-foreground">Dữ liệu địa điểm: {credits.join(" · ")}</Text>}
        </View>
      </ArrivalProvider>
    </>
  );
  const scroller = (
    <Animated.ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      overScrollMode={flight ? "never" : undefined}
      onScroll={follow}
      contentContainerStyle={{ paddingBottom: TRIP_BAR_SPACE + insets.bottom + 28 }}
      refreshControl={flight ? undefined : <RefreshControl refreshing={resource.loading} onRefresh={() => void resource.reload()} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      {flight ? <PulledPage pull={flight}>{page}</PulledPage> : page}
    </Animated.ScrollView>
  );
  return (
    <Animated.View
      accessibilityElementsHidden={!focused}
      importantForAccessibility={focused ? "auto" : "no-hide-descendants"}
      aria-hidden={!focused}
      style={[{ flex: 1, backgroundColor: colors.background, transformOrigin: "50% 60%" }, behind]}
    >
      {flight ? <PullFrame pull={flight}>{scroller}</PullFrame> : scroller}
      <TripTabBar />

      <QuickAddSheet
        place={adding}
        trip={trip}
        plan={plan}
        days={days}
        defaultDay={tab === "route" ? routeDay : undefined}
        busy={command.busy || quick.busy}
        retry={pendingAdd ? `${pendingAdd.input.title} · ${pendingAdd.where}` : undefined}
        error={quick.error ?? command.error ?? undefined}
        onClose={() => {
          if (!command.busy && !quick.busy) {
            if (pendingAdd) void resource.reload();
            command.clearError();
            setAdding(undefined);
          }
        }}
        onReview={() => {
          setAdding(undefined);
          setPendingAdd(undefined);
          quick.clearError();
          switchTripSection(id, "places", "itinerary");
        }}
        onConfirm={async (chosenDay, slot) => {
          if (adding && (await quickAdd(adding, chosenDay, slot))) setAdding(undefined);
        }}
        onCustomize={(chosenDay) => {
          const place = adding!;
          setAdding(undefined);
          customize(place, chosenDay, sharedMatch(place)?.id);
        }}
      />
      <Sheet
        open={!!deleting}
        title="Xoá địa điểm khỏi nhóm?"
        description={`${deleting?.name ?? ""} sẽ bị xoá khỏi danh sách chung. Địa điểm đang gắn với hoạt động phải được gỡ khỏi hoạt động trước.`}
        onClose={() => {
          if (!command.busy) setDeleting(undefined);
        }}
        footer={
          <>
            <Button
              label="Xác nhận xoá địa điểm"
              variant="danger"
              icon={Trash2}
              loading={command.busy}
              disabled={!canWrite}
              onPress={() =>
                void (async () => {
                  if (!deleting || !canWrite) return;
                  const result = await command.run({ remove: deleting.id, version: plan.plan_version }, (key) => api.trips.removeLocation(id, deleting.id, plan.plan_version, key));
                  if (result) {
                    toast.success(`Đã xoá “${deleting.name}” khỏi nhóm.`);
                    setDeleting(undefined);
                    await resource.reload();
                  }
                })()
              }
            />
            <Button label="Giữ lại" variant="ghost" disabled={command.busy} onPress={() => setDeleting(undefined)} />
          </>
        }
      >
        {command.error ? (
          <Callout icon={CircleAlert} tone="danger" live>
            {command.error}
          </Callout>
        ) : (
          <View />
        )}
      </Sheet>
      <Sheet
        open={manual}
        title="Địa điểm của nhóm"
        description="Địa điểm được lưu vào kế hoạch chung. Toạ độ không bắt buộc; cần đủ hai toạ độ để hiện trên bản đồ."
        onClose={() => {
          if (!command.busy) setManual(false);
        }}
        footer={<Button label="Lưu địa điểm cho nhóm" disabled={!canWrite} loading={command.busy} onPress={() => void addManual()} />}
      >
        {command.error && (
          <Callout icon={CircleAlert} tone="danger" live>
            {command.error}
          </Callout>
        )}
        <TextField label="Tên địa điểm" value={placeName} onChangeText={setPlaceName} maxLength={200} editable={!command.busy} />
        <TextField label="Địa chỉ" value={address} onChangeText={setAddress} maxLength={500} editable={!command.busy} />
        <View className="flex-row gap-3">
          <TextField className="flex-1" label="Vĩ độ" value={latitude} onChangeText={setLatitude} placeholder="16.0544" maxLength={20} editable={!command.busy} />
          <TextField className="flex-1" label="Kinh độ" value={longitude} onChangeText={setLongitude} placeholder="108.2022" maxLength={20} editable={!command.busy} />
        </View>
        {manualError && (
          <Callout icon={CircleAlert} tone="danger" live>
            {manualError}
          </Callout>
        )}
      </Sheet>
    </Animated.View>
  );
}

/**
 * Add a place to the plan without leaving the map: pick a day, take the suggested slot
 * (after the day's last timed activity plus travel) or leave the time open.
 */
function QuickAddSheet({
  place,
  trip,
  plan,
  days,
  defaultDay,
  busy,
  retry,
  onReview,
  error,
  onClose,
  onConfirm,
  onCustomize,
}: {
  place?: PlaceItem;
  trip: Trip;
  plan: Plan;
  days: string[];
  defaultDay?: string;
  busy: boolean;
  retry?: string;
  onReview(): void;
  error?: string;
  onClose(): void;
  onConfirm(day: string, slot?: { starts_at: string; ends_at: string }): Promise<void>;
  onCustomize(day: string): void;
}) {
  const [picked, setPicked] = useState<string>();
  const [timing, setTiming] = useState<"slot" | "open">("slot");
  const firstFree = days.find((value) => !plan.activities.some((a) => activityDay(a, trip.timezone) === value)) ?? days[0];
  const chosen = picked ?? defaultDay ?? firstFree ?? "unscheduled";
  const places = new Map(
    plan.selected_locations.flatMap((item) => {
      const lat = Number(item.latitude);
      const lon = Number(item.longitude);
      return item.latitude !== null && item.longitude !== null && Number.isFinite(lat) && Number.isFinite(lon) ? [[item.id, { latitude: lat, longitude: lon }] as const] : [];
    }),
  );
  const minutes = place?.durationMin ?? activityMinutes({ activity_type: place?.activityType ? formActivityType(place.activityType) : "SIGHTSEEING", starts_at: null, ends_at: null });
  const slot =
    place && chosen !== "unscheduled"
      ? nextSlot({ day: chosen, timezone: trip.timezone, activities: plan.activities, placeOf: (key) => (key ? places.get(key) : undefined), place: coordsOf(place), minutes })
      : undefined;
  const dayCount = (value: string) => plan.activities.filter((a) => activityDay(a, trip.timezone) === value).length;
  const useSlot = timing === "slot" && !!slot;
  const option = (on: boolean) => cn("gap-0.5 rounded-lg border-2 p-3", on ? "border-primary bg-primary-soft/50" : "border-border bg-surface");
  return (
    <Sheet
      open={!!place}
      title={retry ? "Kiểm tra lần thêm trước" : "Thêm vào lịch trình"}
      description={retry ?? (place ? [place.name, place.categoryLabel, durationLabel(minutes)].filter(Boolean).join(" · ") : undefined)}
      onClose={() => {
        setPicked(undefined);
        setTiming("slot");
        onClose();
      }}
      footer={
        retry ? <>
          <Button label="Gửi lại yêu cầu cũ" loading={busy} onPress={() => void onConfirm(chosen)} />
          <Button label="Mở lịch trình để kiểm tra" disabled={busy} variant="outline" onPress={onReview} />
        </> : <>
          <Button
            label={chosen === "unscheduled" ? "Thêm vào Chưa xếp lịch" : `Thêm vào Ngày ${days.indexOf(chosen) + 1}${useSlot ? ` · ${slot!.label.slice(0, 5)}` : ""}`}
            loading={busy}
            onPress={() => void onConfirm(chosen, useSlot ? slot : undefined)}
          />
          <Button label="Tuỳ chỉnh chi tiết" variant="ghost" disabled={busy} onPress={() => onCustomize(chosen)} />
        </>
      }
    >
      {retry ? (
        <Callout tone="warning">{error ?? "Đang xử lý lần thêm trước. Hãy kiểm tra lịch trình trước khi thêm hoạt động khác."}</Callout>
      ) : place ? (
        <>
          <View className="gap-2">
            <Eyebrow>Ngày</Eyebrow>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {[...days, "unscheduled"].map((value, index) => {
                const on = chosen === value;
                const loose = value === "unscheduled";
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityLabel={loose ? "Chưa xếp ngày" : `Ngày ${index + 1}, ${calendarLabel(value)}, ${dayCount(value)} hoạt động`}
                    accessibilityState={{ checked: on }}
                    onPress={() => setPicked(value)}
                    className={cn("min-w-[84px] gap-0.5 rounded-lg border px-3 py-2", on ? "border-primary bg-primary" : "border-border bg-surface")}
                  >
                    <Text className={cn("font-sans-bold text-[14px]", on ? "text-primary-foreground" : "text-ink")}>{loose ? "Chưa xếp" : `Ngày ${index + 1}`}</Text>
                    <Text className={cn("font-sans text-[11px]", on ? "text-primary-foreground/80" : "text-muted-foreground")}>
                      {loose ? "quyết sau" : `${value.slice(8)}/${value.slice(5, 7)} · ${dayCount(value)} hđ`}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
          {chosen !== "unscheduled" && (
            <View className="gap-2">
              <Eyebrow>Giờ</Eyebrow>
              {slot ? (
                <Pressable accessibilityRole="radio" accessibilityLabel={`Khung giờ gợi ý ${slot.label}`} accessibilityState={{ checked: timing === "slot" }} onPress={() => setTiming("slot")} className={option(timing === "slot")}>
                  <Text className="font-sans-extrabold text-[16px] text-ink">{slot.label}</Text>
                  <Text className="font-sans text-[13px] text-muted-foreground">Gợi ý sau hoạt động có giờ cuối cùng của ngày, đã tính đường đi.</Text>
                </Pressable>
              ) : (
                <Text className="font-sans text-[13px] text-muted-foreground">Ngày này đã kín đến tối; hoạt động sẽ ở mục “Linh hoạt trong ngày”.</Text>
              )}
              <Pressable accessibilityRole="radio" accessibilityLabel="Chưa định giờ" accessibilityState={{ checked: !useSlot }} onPress={() => setTiming("open")} className={option(!useSlot)}>
                <Text className="font-sans-extrabold text-[16px] text-ink">Chưa định giờ</Text>
                <Text className="font-sans text-[13px] text-muted-foreground">Vào nhóm “Linh hoạt trong ngày”; dùng “Tự xếp” trong Lịch trình sau.</Text>
              </Pressable>
            </View>
          )}
          {error && (
            <Callout icon={CircleAlert} tone="danger" live>
              {error}
            </Callout>
          )}
        </>
      ) : (
        <View />
      )}
    </Sheet>
  );
}
