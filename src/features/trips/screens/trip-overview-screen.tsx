import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { ChevronRight, Plus, Sun, type LucideIcon } from "lucide-react-native";
import { useCallback, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { Backpack, CircleAlert, Clock, Map, Users, Wallet } from "@/shared/ui/brand-lucide";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { BrandIcon, Button, Callout, EmptyScene, Eyebrow, FlyIn, IconTile, type Tone } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import { PlaceNumber } from "../components/activity-row";
import { WEATHER_MOODS } from "../components/day-weather";
import { TripCover } from "../components/trip-cover";
import { TripPage } from "../components/trip-page";
import { switchTripSection } from "../components/trip-navigation";
import { useTrip } from "../hooks/use-trip";
import { timeConflicts, weekdayShort } from "../model/day-plan";
import { dayPoint, weatherMood } from "../model/suggestions";
import { countdown, countdownLabel, moneyShort } from "../model/trip-display";
import { tripFacts } from "../model/trip-facts";
import type { Activity, Plan, Trip } from "../types";
import { activityDay, dateKey, sortedActivities, timeLabel, tripDays } from "../utils";

function Section({ children, className }: { children: ReactNode; className?: string }) {
  return <View className={cn("rounded-card border border-border bg-surface p-4", className)}>{children}</View>;
}

function Pill({ children }: { children: ReactNode }) {
  return <View className="h-6 flex-row items-center gap-1 rounded-full bg-black/45 px-2.5">{children}</View>;
}

/** Up to three activities still ahead: today's and later ones, or the trip's first ones before it starts. */
function nextUp(trip: Trip, plan: Plan, now = new Date()) {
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

/** An empty plan starts with one question per part of the day; each opens the form at that hour. */
const DAY_IDEAS = [
  { when: "Sáng", question: "Ăn sáng ở đâu?", icon: "food", start: "08:00", type: "MEAL" },
  { when: "Chiều", question: "Ghé chơi chỗ nào?", icon: "camera", start: "14:00", type: "SIGHTSEEING" },
  { when: "Tối", question: "Tối nay làm gì?", icon: "moon", start: "19:00", type: "OTHER" },
] as const;

function NextActivities({ trip, plan }: { trip: Trip; plan: Plan }) {
  const { colors } = useTheme();
  const items = nextUp(trip, plan);
  const days = tripDays(trip);
  const placeOf = (activity: Activity) => {
    const index = plan.selected_locations.findIndex((place) => place.id === activity.selected_location_id);
    return index < 0 ? undefined : { number: index + 1, name: plan.selected_locations[index].name };
  };
  const open = () => switchTripSection(trip.id, "overview", "itinerary");
  // The first day still ahead, or the first day once the trip is over.
  const ideaDay = days.find((day) => day >= dateKey(new Date().toISOString(), trip.timezone)) ?? days[0];
  const add = (params: { day?: string; start?: string; activityType?: string }) =>
    router.push({ pathname: "/trip/[id]/activity", params: { id: trip.id, ...params } });
  return (
    <Section>
      <View className="mb-2 flex-row items-center">
        <Eyebrow className="flex-1">Tiếp theo</Eyebrow>
        <Pressable accessibilityRole="link" onPress={open} hitSlop={8}>
          <Text className="font-sans-semibold text-[13px] text-primary">Lịch trình</Text>
        </Pressable>
      </View>
      {items.map((activity) => {
        const day = activityDay(activity, trip.timezone);
        const place = placeOf(activity);
        const when = activity.starts_at ? timeLabel(activity.starts_at, trip.timezone) : "Trong ngày";
        const dayLabel = day ? `N${days.indexOf(day) + 1}` : "";
        return (
          <Pressable
            key={activity.id}
            accessibilityRole="button"
            accessibilityLabel={[activity.title, dayLabel && `ngày ${days.indexOf(day!) + 1}`, when, place?.name].filter(Boolean).join(", ")}
            onPress={open}
            className="flex-row items-center gap-3 py-2 active:opacity-70"
          >
            <View className="w-11">
              <Text className="font-sans-bold text-[12px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                {when}
              </Text>
              <Text className="font-sans text-[11px] text-muted-foreground">{dayLabel}</Text>
            </View>
            <View className="flex-1 gap-0.5">
              <Text numberOfLines={1} className="font-sans-semibold text-[15px] text-ink">
                {activity.title}
              </Text>
              {place && (
                <View className="flex-row items-center gap-1">
                  <PlaceNumber number={place.number} />
                  <Text numberOfLines={1} className="flex-shrink font-sans text-[12px] text-muted-foreground">
                    {place.name}
                  </Text>
                </View>
              )}
            </View>
          </Pressable>
        );
      })}
      {!items.length && (
        <View className="flex-row items-center gap-4 py-1.5">
          <EmptyScene name={plan.activities.length ? "done" : "next"} size={132} />
          <View className="min-w-0 flex-1 gap-1">
            <Text className="font-sans-extrabold text-[17px] leading-[22px] text-ink">{plan.activities.length ? "Đã đi hết lịch trình" : "Ngày đầu tiên, nhiều mong đợi"}</Text>
            <Text className="font-sans text-[13px] leading-[19px] text-muted-foreground">
              {plan.activities.length ? "Xem lại những nơi cả nhóm đã ghé." : "Thêm vài điểm dừng để cả nhóm cùng chuẩn bị."}
            </Text>
          </View>
        </View>
      )}
      {!plan.activities.length && plan.permissions.can_edit && (
        <View className="mt-3 gap-3">
          {DAY_IDEAS.map((idea, index) => (
            <Pressable
              key={idea.start}
              accessibilityRole="button"
              accessibilityLabel={`${idea.question} Thêm hoạt động buổi ${idea.when.toLowerCase()}`}
              onPress={() => add({ day: ideaDay, start: idea.start, activityType: idea.type })}
              className="min-h-12 flex-row items-center gap-3 active:opacity-70"
            >
              {index < DAY_IDEAS.length - 1 && <View className="absolute left-[20px] top-[45px] h-[18px] border-l-2 border-dashed border-border" />}
              <View className="h-[42px] w-[42px] items-center justify-center rounded-[14px] border border-dashed border-input bg-surface-muted">
                <BrandIcon name={idea.icon} size={22} />
              </View>
              <View className="min-w-0 flex-1">
                <Text className="font-sans-bold text-[12px] text-muted-foreground">{idea.when}</Text>
                <Text className="font-sans-bold text-[14px] text-ink">{idea.question}</Text>
              </View>
              <View className="h-11 w-11 items-center justify-center rounded-full bg-surface-muted">
                <Plus size={18} color={colors.primary} strokeWidth={2.6} />
              </View>
            </Pressable>
          ))}
          <Button label="Thêm hoạt động" icon={Plus} className="mt-1.5" onPress={() => add({})} />
        </View>
      )}
    </Section>
  );
}

/** Four days of forecast from today (or the first day), each at that day's first located stop. */
function TripWeather({ trip, plan, api }: { trip: Trip; plan: Plan; api: ReturnType<typeof useTrip>["api"] }) {
  const { colors } = useTheme();
  const today = dateKey(new Date().toISOString(), trip.timezone);
  const days = tripDays(trip).filter((day) => day >= today).slice(0, 4);
  const points = days.map((day) => ({ day, point: dayPoint(plan, day, trip.timezone) }));
  const key = points.map(({ day, point }) => `${day}:${point ? `${point.latitude},${point.longitude}` : ""}`).join("|");
  const weather = useResource(
    useCallback(
      (signal: AbortSignal) =>
        Promise.all(points.map(({ day, point }) => (point ? api.trips.weather(point, day, signal).then((result) => ({ day, data: result.data, meta: result.meta })).catch(() => ({ day, data: null, meta: undefined })) : Promise.resolve({ day, data: null, meta: undefined })))),
      // The key carries every day and point; the arrays are rebuilt on each render.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [api, key],
    ),
    points.some(({ point }) => point),
  );
  if (!points.some(({ point }) => point)) return null;
  const known = weather.data?.filter((item) => item.data) ?? [];
  const place = tripFacts(trip.description).destination;
  return (
    <FlyIn>
      <Section>
        <View className="mb-3 flex-row items-center gap-2">
          <Sun size={16} color={colors.mutedForeground} />
          <Eyebrow className="flex-1">Dự báo thời tiết</Eyebrow>
          {place && <Text className="font-sans text-[11px] text-muted-foreground">{place}</Text>}
        </View>
        {weather.loading && !weather.data ? (
          <Text className="font-sans text-[13px] text-muted-foreground">Đang xem thời tiết…</Text>
        ) : known.length ? (
          <View className="flex-row gap-1">
            {known.map(({ day, data }, index) => {
              const on = index === 0 && day === today;
              const Glyph = WEATHER_MOODS[weatherMood(data!)].icon;
              const [, , date] = day.split("-");
              return (
                <View
                  key={day}
                  accessible
                  accessibilityLabel={`${weekdayShort(day)} ${Number(date)}: cao ${Math.round(data!.temperature_max_c ?? 0)} độ, thấp ${Math.round(data!.temperature_min_c ?? 0)} độ${data!.rain_probability !== null ? `, mưa ${Math.round(data!.rain_probability * 100)}%` : ""}`}
                  className={cn("flex-1 items-center gap-1 rounded-lg px-0.5 py-2.5", on && "bg-primary-soft")}
                >
                  <Text className={cn("font-sans-semibold text-[11px]", on ? "text-primary-soft-foreground" : "text-muted-foreground")}>
                    {weekdayShort(day)} {Number(date)}
                  </Text>
                  <Glyph size={22} color={on ? colors.primarySoftForeground : colors.foreground} />
                  <Text className={cn("font-sans-extrabold text-[14px]", on ? "text-primary-soft-foreground" : "text-foreground")}>
                    {data!.temperature_max_c !== null ? `${Math.round(data!.temperature_max_c)}°` : "–"}
                  </Text>
                  <Text className="font-sans text-[11px] text-muted-foreground">{data!.temperature_min_c !== null ? `${Math.round(data!.temperature_min_c)}°` : ""}</Text>
                  {data!.rain_probability !== null && <Text className="font-sans-semibold text-[10px] text-info">{Math.round(data!.rain_probability * 100)}%</Text>}
                </View>
              );
            })}
          </View>
        ) : null}
        <Text className="mt-2.5 font-sans text-[11px] leading-[15px] text-muted-foreground">
          Dự báo có trong 16 ngày tới.{known[0]?.meta ? ` Thời tiết: ${known[0].meta.is_mock ? "Dữ liệu mẫu" : known[0].meta.provider === "OPEN_METEO" ? "Open-Meteo" : known[0].meta.provider}` : ""}
        </Text>
      </Section>
    </FlyIn>
  );
}

function SummaryCard({ icon, tone, title, value, sub, extra, onPress }: { icon: LucideIcon; tone: Tone; title: string; value: string; sub: string; extra?: ReactNode; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${value}, ${sub}`}
      onPress={onPress}
      className="flex-1 gap-2 rounded-card border border-border bg-surface p-4 active:bg-surface-muted"
    >
      <View className="flex-row items-center gap-2">
        <IconTile icon={icon} tone={tone} size={32} />
        <Text numberOfLines={1} className="flex-1 font-sans-bold text-[13px] text-muted-foreground">
          {title}
        </Text>
        <ChevronRight size={16} color={colors.mutedForeground} />
      </View>
      <Text numberOfLines={1} className="font-sans-extrabold text-[22px] tracking-[-0.4px] text-ink">
        {value}
      </Text>
      <Text numberOfLines={2} className="font-sans text-[12px] leading-[16px] text-muted-foreground">
        {sub}
      </Text>
      {extra}
    </Pressable>
  );
}

function Summary({ trip, plan, api }: { trip: Trip; plan: Plan; api: ReturnType<typeof useTrip>["api"] }) {
  const members = useResource(useCallback((signal: AbortSignal) => api.trips.members(trip.id, undefined, signal), [api, trip.id]));
  const done = plan.packing_items.filter((item) => item.status === "COMPLETED").length;
  const total = plan.packing_items.length;
  const go = (pathname: "/trip/[id]/packing" | "/trip/[id]/members") => router.push({ pathname, params: { id: trip.id } });
  const memberCount = members.data?.items.filter((member) => !member.left_at).length;
  return (
    <View className="gap-3">
      <View className="flex-row gap-3">
        <SummaryCard
          icon={Wallet}
          tone="primary"
          title="Quỹ chung"
          value={trip.budget_amount ? moneyShort(trip.budget_amount) : "Quỹ nhóm"}
          sub={trip.budget_amount ? "Ngân sách dự kiến" : "Xem đóng góp và số dư"}
          onPress={() => switchTripSection(trip.id, "overview", "fund")}
        />
        <SummaryCard
          icon={Backpack}
          tone="sun"
          title="Hành lý"
          value={total ? `${done}/${total}` : "Chưa có"}
          sub={total ? (done === total ? "Đã đủ đồ" : "món đã xếp") : "Thêm đồ cần mang theo"}
          extra={
            total ? (
              <View className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                <View style={{ width: `${(done / total) * 100}%` }} className="h-full rounded-full bg-primary" />
              </View>
            ) : undefined
          }
          onPress={() => go("/trip/[id]/packing")}
        />
      </View>
      <View className="flex-row gap-3">
        <SummaryCard icon={Users} tone="info" title="Thành viên" value={memberCount === undefined ? "–" : String(memberCount)} sub="Bạn đồng hành và lời mời" onPress={() => go("/trip/[id]/members")} />
        <SummaryCard
          icon={Map}
          tone="accent"
          title="Bản đồ"
          value={String(plan.selected_locations.length)}
          sub="điểm đã lưu"
          onPress={() => switchTripSection(trip.id, "overview", "places")}
        />
      </View>
    </View>
  );
}

export default function TripOverviewScreen() {
  const resource = useTrip();
  const { cover } = useLocalSearchParams<{ cover?: string }>();
  return (
    <TripPage resource={resource} section="overview" gap={14}>
      {({ trip, plan }) => {
        const left = countdownLabel(countdown(trip));
        const facts = tripFacts(trip.description);
        const days = tripDays(trip);
        const conflictDays = days.filter((day) => timeConflicts(plan.activities.filter((activity) => activityDay(activity, trip.timezone) === day), trip.timezone).size > 0);
        const conflicts = days.reduce((sum, day) => sum + timeConflicts(plan.activities.filter((activity) => activityDay(activity, trip.timezone) === day), trip.timezone).size, 0);
        return (
          <>
            <FlyIn>
              <View className="h-[180px] overflow-hidden rounded-card bg-surface-muted">
                <TripCover trip={trip} style={{ position: "absolute", inset: 0 }} />
                <LinearGradient colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.6)"]} locations={[0.35, 1]} style={{ position: "absolute", inset: 0 }} />
                <View className="absolute bottom-3 left-3.5 flex-row gap-1.5">
                  {left && (
                    <Pill>
                      <Clock size={11} color="#fff" strokeWidth={2.4} />
                      <Text className="font-sans-bold text-[11px] text-white">{left}</Text>
                    </Pill>
                  )}
                  {!!facts.destination && (
                    <Pill>
                      <Text className="font-sans-bold text-[11px] text-white">{facts.destination}</Text>
                    </Pill>
                  )}
                </View>
              </View>
            </FlyIn>
            {cover === "failed" && !trip.cover_image_available && (
              <Callout icon={CircleAlert} tone="warning">
                Chuyến đi đã tạo nhưng ảnh bìa chưa tải lên được. Vào Cài đặt → Chỉnh sửa thông tin để thử lại.
              </Callout>
            )}
            {!!facts.note && (
              <FlyIn>
                <Section className="gap-1 bg-surface-muted">
                  <Eyebrow>Lời nhắn cho nhóm</Eyebrow>
                  <Text className="font-sans text-[15px] leading-[22px] text-foreground">{facts.note}</Text>
                </Section>
              </FlyIn>
            )}
            <FlyIn>
              <NextActivities trip={trip} plan={plan} />
            </FlyIn>
            <TripWeather trip={trip} plan={plan} api={resource.api} />
            <FlyIn>
              <Summary trip={trip} plan={plan} api={resource.api} />
            </FlyIn>
            {conflicts > 0 && (
              <FlyIn>
                <Pressable accessibilityRole="link" onPress={() => switchTripSection(trip.id, "overview", "itinerary")}>
                  <Callout icon={CircleAlert} tone="warning">
                    {`${conflicts} cảnh báo lịch trình · ${conflictDays.map((day) => `Ngày ${days.indexOf(day) + 1}`).join(", ")} có hoạt động trùng giờ. Xem ngay`}
                  </Callout>
                </Pressable>
              </FlyIn>
            )}
          </>
        );
      }}
    </TripPage>
  );
}
