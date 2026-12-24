import { router, useLocalSearchParams } from "expo-router";
import { ArrowUpDown, Plus, Sparkles } from "lucide-react-native";
import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { AccessibilityInfo, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, withSpring, withTiming } from "react-native-reanimated";

import { CircleAlert, Pencil, Route, Trash2 } from "@/shared/ui/brand-lucide";
import { useCommand } from "@/shared/hooks/use-command";
import { useTheme } from "@/shared/theme/theme-provider";
import { Badge, Button, Callout, EmptyScene, EmptyState, Eyebrow, FlyIn, Heading, IconButton, Sheet, toast } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import { ActivityOrderList, type DragStatus } from "../components/activity-order-list";
import { ActivityRow, type StopPlace } from "../components/activity-row";
import { ActivityScheduleSheet } from "../components/activity-schedule-sheet";
import { DayWeather } from "../components/day-weather";
import { TripPage } from "../components/trip-page";
import { useItineraryEditor } from "../hooks/use-itinerary-editor";
import { useTrip } from "../hooks/use-trip";
import { dayHours, dayTitle, hoursLabel, LONG_DAY_HOURS, timeConflicts, weekdayShort } from "../model/day-plan";
import type { DropTarget } from "../model/order-drag";
import type { Activity, Plan, Trip } from "../types";
import { activityDay, calendarLabel, dateLabel, sortedActivities, timeLabel, tripDays } from "../utils";

const UNSCHEDULED = "unscheduled";

/** Open on the first day that has plans, so a fresh trip never looks empty. */
function firstBusyDay(trip: Trip, plan: Plan, days: string[]) {
  const used = new Set(plan.activities.map((a) => activityDay(a, trip.timezone) ?? UNSCHEDULED));
  return days.find((day) => used.has(day)) ?? (used.has(UNSCHEDULED) ? UNSCHEDULED : days[0]);
}

function dayItems(trip: Trip, plan: Plan, day: string) {
  return sortedActivities(plan.activities.filter((a) => (day === UNSCHEDULED ? !activityDay(a, trip.timezone) : activityDay(a, trip.timezone) === day)));
}

/** One day card. `hot` while an activity is held over it or has just dropped into it. */
function DayChip({ hot, chipRef, children }: { hot: boolean; chipRef: (view: ComponentRef<typeof View> | null) => void; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const { colors } = useTheme();
  const swell = useAnimatedStyle(() => {
    const scale = hot ? 1.14 : 1;
    return { transform: [{ scale: reduceMotion ? withTiming(scale, { duration: 0 }) : withSpring(scale, { damping: 14, stiffness: 260 }) }] };
  });
  return (
    <View ref={chipRef} collapsable={false} style={hot && { zIndex: 1 }}>
      <Animated.View style={[{ flexGrow: 1 }, swell]}>
        {children}
        {hot && <View pointerEvents="none" style={{ borderColor: colors.sun, backgroundColor: `${colors.sun}2e` }} className="absolute inset-0 rounded-lg border-2" />}
      </Animated.View>
    </View>
  );
}

/** Day cards in a row (web-new itinerary day picker): "Ngày 2 / 13 / CN", with a warning count. */
function DayPicker({ trip, plan, days, value, onChange, countOn, hot, chips }: {
  trip: Trip;
  plan: Plan;
  days: string[];
  value: string;
  onChange: (day: string) => void;
  /** Staged activities per day, shown instead of the weekday while arranging. */
  countOn?: (day: string) => number;
  hot?: string;
  chips: RefObject<Map<string, ComponentRef<typeof View>>>;
}) {
  const { colors } = useTheme();
  const loose = countOn ? countOn(UNSCHEDULED) : dayItems(trip, plan, UNSCHEDULED).length;
  const keep = (day: string) => (view: ComponentRef<typeof View> | null) => {
    if (view) chips.current.set(day, view);
    else chips.current.delete(day);
  };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5 -my-1.5" contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingVertical: 10 }}>
      {days.map((day, index) => {
        const on = day === value;
        const warnings = timeConflicts(dayItems(trip, plan, day), trip.timezone).size;
        return (
          <DayChip key={day} hot={hot === day} chipRef={keep(day)}>
            <Pressable
              accessibilityRole="tab"
              accessibilityLabel={`Ngày ${index + 1}, ${calendarLabel(day)}${countOn ? `, ${countOn(day)} hoạt động` : warnings ? `, ${warnings} cảnh báo` : ""}`}
              accessibilityState={{ selected: on }}
              onPress={() => onChange(day)}
              className={cn("w-16 items-center gap-0.5 rounded-lg border py-2", on ? "border-primary bg-primary" : "border-border bg-surface active:bg-surface-muted")}
            >
              <Text className={cn("font-sans-bold text-[10px] uppercase tracking-[0.8px]", on ? "text-primary-foreground/80" : "text-muted-foreground")}>Ngày {index + 1}</Text>
              <Text className={cn("font-sans-extrabold text-[20px] leading-[22px]", on ? "text-primary-foreground" : "text-ink")}>{Number(day.slice(8))}</Text>
              <Text className={cn("font-sans text-[11px]", on ? "text-primary-foreground/80" : "text-muted-foreground")}>{countOn ? `${countOn(day)} việc` : weekdayShort(day)}</Text>
              {warnings > 0 && !countOn && (
                <View style={{ borderColor: colors.background }} className="absolute -right-1 -top-1 h-[18px] w-[18px] items-center justify-center rounded-full border-2 bg-warning">
                  <Text className="font-sans-extrabold text-[10px] text-white">{warnings}</Text>
                </View>
              )}
            </Pressable>
          </DayChip>
        );
      })}
      <DayChip hot={hot === UNSCHEDULED} chipRef={keep(UNSCHEDULED)}>
        <Pressable
          accessibilityRole="tab"
          accessibilityLabel={`Chưa xếp lịch, ${loose} hoạt động`}
          accessibilityState={{ selected: value === UNSCHEDULED }}
          onPress={() => onChange(UNSCHEDULED)}
          className={cn(
            "w-16 flex-1 items-center justify-center rounded-lg border border-dashed",
            value === UNSCHEDULED ? "border-primary bg-primary-soft" : "border-input active:bg-surface-muted",
          )}
        >
          <Text className={cn("text-center font-sans-bold text-[11px] leading-[15px]", value === UNSCHEDULED ? "text-primary-soft-foreground" : "text-muted-foreground")}>
            {"Chưa xếp\n"}
            {loose}
          </Text>
        </Pressable>
      </DayChip>
    </ScrollView>
  );
}

export default function ItineraryScreen() {
  const { colors } = useTheme();
  const [editing, setEditing] = useState(false);
  // While editing, the editor's own versioned session owns the plan.
  const resource = useTrip(editing);
  const command = useCommand();
  const { data, api, id } = resource;
  const { day: linkedDay } = useLocalSearchParams<{ day?: string }>();
  const [day, setDay] = useState<string>();
  const [selectedId, setSelectedId] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [togglingId, setTogglingId] = useState<string>();
  const [dragStatus, setDragStatus] = useState<DragStatus>();
  const chips = useRef(new Map<string, ComponentRef<typeof View>>());
  /** The day an activity has just dropped into, lit for a moment. */
  const [landedOn, setLandedOn] = useState<string>();
  useEffect(() => {
    if (!landedOn) return;
    const timer = setTimeout(() => setLandedOn(undefined), 420);
    return () => clearTimeout(timer);
  }, [landedOn]);
  // Auto-arrange asked for from view mode; applied once the editor session holds the plan.
  const pendingAuto = useRef<"times" | "route">(undefined);
  const trip = data?.trip;
  const plan = data?.plan;
  const days = trip ? tripDays(trip) : [];
  const activeDay =
    day ?? (linkedDay && (days.includes(linkedDay) || linkedDay === UNSCHEDULED) ? linkedDay : undefined) ?? (trip && plan ? firstBusyDay(trip, plan, days) : undefined) ?? UNSCHEDULED;
  const editor = useItineraryEditor({
    tripId: id,
    trip,
    plan,
    active: editing,
    day: activeDay,
    onDay: setDay,
    onExit: async (saved) => {
      if (saved) {
        await resource.reload();
        toast.success(saved);
      }
      setDragStatus(undefined);
      setEditing(false);
    },
  });
  const selected = editing ? undefined : plan?.activities.find((a) => a.id === selectedId);
  const canArrange = !!plan?.permissions.can_edit && plan.activities.length > 0;

  function arrange(kind: "times" | "route") {
    const result = editor.autoArrange(kind);
    if (result.ok) toast.success(result.message, { title: kind === "route" ? "Đã tối ưu lộ trình" : "Đã xếp khung giờ" });
    else toast.warning(result.message, { title: "Chưa sắp xếp được" });
  }
  useEffect(() => {
    const kind = pendingAuto.current;
    if (!editing || !kind || !editor.state.plan || editor.locked) return;
    pendingAuto.current = undefined;
    arrange(kind);
  });
  function startEditing(auto?: "times" | "route") {
    if (auto) pendingAuto.current = auto;
    if (command.busy || !canArrange || editing) return;
    setSelectedId(undefined);
    editor.start();
    setEditing(true);
  }
  async function complete(activity: Activity) {
    if (!plan) return;
    setTogglingId(activity.id);
    const result = await command.run({ action: "completion", id: activity.id, version: plan.plan_version, status: activity.status }, (key) =>
      api.trips.complete(id, activity, plan.plan_version, key),
    );
    setTogglingId(undefined);
    if (result) {
      await resource.reload();
      setSelectedId(undefined);
    } else if (!selectedId) toast.error("Tải bản mới rồi thử lại nhé.", { title: "Chưa cập nhật được", action: { label: "Tải lại", onPress: () => void resource.reload() } });
  }
  async function remove(activity: Activity) {
    if (!plan) return;
    const result = await command.run({ action: "delete", id: activity.id, version: plan.plan_version }, (key) => api.trips.removeActivity(id, activity.id, plan.plan_version, key));
    if (result) {
      setSelectedId(undefined);
      setConfirmDelete(false);
      toast.success(`Đã xoá “${activity.title}” khỏi lịch trình.`);
      await resource.reload();
    }
  }
  const placeOf = (activity: Activity): StopPlace | undefined => {
    const places = plan?.selected_locations ?? [];
    const index = places.findIndex((place) => place.id === activity.selected_location_id);
    return index < 0 ? undefined : { number: index + 1, name: places[index].name };
  };
  const labelOf = (value: string) => (value === UNSCHEDULED ? "mục Chưa xếp lịch" : `ngày ${value.slice(8)}/${value.slice(5, 7)}`);
  const dayLabel = labelOf(activeDay);
  const measureDays = () =>
    Promise.all(
      [...chips.current].filter(([value]) => value !== activeDay).map(
        ([value, view]) => new Promise<DropTarget>((resolve) => view.measureInWindow((x, y, width, height) => resolve({ day: value, x, y, width, height }))),
      ),
    );
  function sendToDay(activityId: string, target: string) {
    const title = editor.activities.find((item) => item.id === activityId)?.title;
    const problem = editor.sendToDay(activityId, target);
    if (problem) return void toast.warning(problem, { title: "Chưa dời được" });
    setLandedOn(target);
    AccessibilityInfo.announceForAccessibility(`Đã chuyển ${title} sang ${labelOf(target)}. Chưa lưu cho nhóm.`);
  }
  function dragHint() {
    if (!dragStatus) return "Giữ thẻ hoặc kéo ⋮⋮ để đổi thứ tự. Thả lên một ngày khác để dời ngày.";
    if (dragStatus.day) return `Thả để dời sang ${labelOf(dragStatus.day)} · Chưa lưu`;
    const at = editor.activities[dragStatus.position - 1]?.starts_at;
    return at && trip ? `Sẽ bắt đầu lúc ${timeLabel(at, trip.timezone)} · Chưa lưu` : `Thả vào vị trí ${dragStatus.position} / ${dragStatus.total} · Chưa lưu`;
  }
  const draft = editor.state;
  const openAdd = () => router.push({ pathname: "/trip/[id]/activity", params: { id, day: activeDay } });

  const editFooter = editor.discard ? (
    <>
      <Text className="text-center font-sans-bold text-[16px] text-ink">Bỏ các thay đổi?</Text>
      <Text className="text-center font-sans text-[13px] leading-[19px] text-muted-foreground">
        {draft.uncertain
          ? "Yêu cầu lưu có thể đã tới máy chủ. Khi mở lại, app sẽ tải trạng thái mới nhất; hãy kiểm tra trước khi sửa tiếp."
          : "Thứ tự và giờ chưa lưu sẽ bị bỏ. Kế hoạch của nhóm không thay đổi."}
      </Text>
      <View className="flex-row gap-2.5">
        <Button label="Tiếp tục sắp xếp" variant="outline" block={false} className="flex-1" onPress={editor.keepEditing} />
        <Button label="Bỏ thay đổi" variant="danger" block={false} className="flex-1" onPress={editor.discardDraft} />
      </View>
    </>
  ) : (
    <View className="flex-row gap-2.5">
      <Button label="Huỷ" variant="outline" block={false} disabled={editor.busy || editor.isDragging} className="min-w-24" onPress={editor.close} />
      <Button
        label={draft.uncertain ? "Thử lưu lại" : "Lưu thứ tự cho nhóm"}
        block={false}
        className="flex-1"
        loading={editor.busy}
        disabled={editor.isDragging || draft.loading || draft.conflict || !draft.plan?.permissions.can_edit || !editor.dirty}
        onPress={() => void editor.save()}
      />
    </View>
  );

  return (
    <TripPage resource={resource} section="itinerary" gap={14} scrollEnabled={!editor.isDragging} footer={editing ? editFooter : undefined}>
      {({ trip, plan }) => {
        const activities = dayItems(trip, plan, activeDay);
        const conflicts = timeConflicts(activities, trip.timezone);
        const hours = activeDay === UNSCHEDULED ? 0 : dayHours(activities);
        const index = days.indexOf(activeDay);
        const timed = activeDay === UNSCHEDULED ? activities : activities.filter((a) => a.starts_at);
        const loose = activeDay === UNSCHEDULED ? [] : activities.filter((a) => !a.starts_at);
        const row = (activity: Activity) => (
          <ActivityRow
            key={activity.id}
            activity={activity}
            timezone={trip.timezone}
            place={placeOf(activity)}
            warning={conflicts.get(activity.id)}
            toggling={togglingId === activity.id}
            onToggle={plan.permissions.can_complete && !command.busy ? () => void complete(activity) : undefined}
            onLongPress={canArrange && !command.busy ? () => startEditing() : undefined}
            onPress={() => {
              command.clearError();
              setConfirmDelete(false);
              setSelectedId(activity.id);
            }}
          />
        );
        return (
          <>
            {editing ? (
              <View className="min-h-14 flex-row items-center gap-2.5 rounded-full bg-primary-soft px-2.5">
                <View className="h-9 w-9 items-center justify-center rounded-full bg-surface">
                  <Pencil size={17} color={colors.primary} />
                </View>
                <Text numberOfLines={2} className="flex-1 font-sans-bold text-[15px] text-ink">
                  Đang sắp xếp {dayLabel}
                </Text>
                <Badge label={draft.plan ? (editor.dirty ? "Chưa lưu" : "Đã đồng bộ") : "Đang tải"} tone={editor.dirty ? "warning" : "primary"} />
              </View>
            ) : (
              <FlyIn>
                <View className="flex-row items-center gap-2">
                  <Heading level={2} numberOfLines={1} className="flex-1">
                    Lịch trình
                  </Heading>
                  {canArrange && activeDay !== UNSCHEDULED && activities.length > 0 && (
                    <IconButton icon={Sparkles} label="Tự xếp giờ" accessibilityHint="Mở chế độ sắp xếp với khung giờ gợi ý; chỉ lưu khi bạn bấm Lưu" size={36} disabled={command.busy} onPress={() => startEditing("times")} />
                  )}
                  {canArrange && <Button label="Sắp xếp" icon={ArrowUpDown} variant="outline" size="sm" block={false} disabled={command.busy} onPress={() => startEditing()} />}
                  {plan.permissions.can_edit && <IconButton icon={Plus} label="Thêm hoạt động" variant="primary" size={36} onPress={openAdd} />}
                </View>
              </FlyIn>
            )}

            <FlyIn>
              <DayPicker
                trip={trip}
                plan={plan}
                days={days}
                value={activeDay}
                countOn={editing && draft.plan ? editor.countOn : undefined}
                hot={dragStatus?.day ?? landedOn}
                chips={chips}
                onChange={(value) => {
                  if (!editor.isDragging) setDay(value);
                }}
              />
            </FlyIn>

            {!editing && activeDay !== UNSCHEDULED && <DayWeather api={api} trip={trip} plan={plan} day={activeDay} />}

            {editing ? (
              <>
                <Text accessibilityLiveRegion="polite" className="font-sans text-[13px] text-muted-foreground">
                  {dragHint()}
                </Text>
                {activeDay !== UNSCHEDULED && editor.activities.length > 0 && (
                  <View className="flex-row flex-wrap gap-2">
                    <Button label="Tự xếp giờ" icon={Sparkles} variant="secondary" size="sm" block={false} disabled={editor.locked || editor.isDragging} onPress={() => arrange("times")} />
                    {editor.activities.length > 2 && (
                      <Button label="Lộ trình ngắn nhất" icon={Route} variant="secondary" size="sm" block={false} disabled={editor.locked || editor.isDragging} onPress={() => arrange("route")} />
                    )}
                  </View>
                )}
                {draft.plan && !draft.plan.permissions.can_edit && <Callout tone="warning">Bạn chỉ có quyền xem. Người tổ chức quản lý quyền chỉnh sửa của nhóm.</Callout>}
                {editor.activities.length ? (
                  <ActivityOrderList
                    activities={editor.activities}
                    timezone={trip.timezone}
                    clearedTimeIds={editor.clearedTimeIds}
                    changedTimeIds={editor.changedTimeIds}
                    placeOf={placeOf}
                    disabled={editor.locked}
                    onEditTime={(activity) => editor.setScheduleTarget(activity)}
                    onDragging={editor.onDragging}
                    measureDays={measureDays}
                    onSendToDay={sendToDay}
                    onStatus={setDragStatus}
                    onChange={editor.reorderDay}
                  />
                ) : (
                  <EmptyState scene="day" title="Ngày này còn trống" body={`Chạm “Đổi” ở một hoạt động ngày khác để chuyển nó sang ${dayLabel}.`} />
                )}
                {editor.clearedTimeIds.size > 0 && (
                  <Text accessibilityLiveRegion="polite" className="font-sans text-[13px] leading-[19px] text-warning">
                    Giờ gạch ngang sẽ bị bỏ khi lưu vì không còn đúng thứ tự ({editor.clearedTimeIds.size} hoạt động, vẫn giữ ngày). Chạm “Đổi” để đặt lại.
                  </Text>
                )}
                {editor.timeError && (
                  <Callout icon={CircleAlert} tone="danger" live>
                    {editor.timeError}
                  </Callout>
                )}
                {draft.error && (
                  <Callout icon={CircleAlert} tone="danger" live>
                    {draft.error}
                  </Callout>
                )}
                {(draft.conflict || (draft.error && !draft.uncertain)) && (
                  <Button label="Bỏ bản nháp, tải bản mới" variant="secondary" size="md" disabled={editor.busy || draft.loading || editor.isDragging} onPress={editor.reloadLatest} />
                )}
                {editor.scheduleTarget && (
                  <ActivityScheduleSheet
                    key={editor.scheduleTarget.id}
                    activity={editor.scheduleTarget}
                    trip={trip}
                    onApply={(value) => editor.applySchedule(editor.scheduleTarget!, value)}
                    onClose={() => editor.setScheduleTarget(undefined)}
                  />
                )}
              </>
            ) : (
              <FlyIn>
                <View className="rounded-[20px] border border-border bg-surface p-3">
                  <View className="flex-row items-center gap-3 px-1.5 pb-2 pt-1">
                    <View className="w-12 items-center rounded-md bg-primary-soft py-1.5">
                      {activeDay === UNSCHEDULED ? (
                        <Text className="font-sans-extrabold text-[18px] leading-[20px] text-primary-soft-foreground">?</Text>
                      ) : (
                        <>
                          <Text className="font-sans-bold text-[9px] uppercase tracking-[0.8px] text-primary-soft-foreground">Ngày</Text>
                          <Text className="font-sans-extrabold text-[18px] leading-[20px] text-primary-soft-foreground">{index + 1}</Text>
                        </>
                      )}
                    </View>
                    <View className="flex-1">
                      <Text accessibilityRole="header" className="font-sans-bold text-[15px] text-ink">
                        {activeDay === UNSCHEDULED ? "Chưa xếp lịch" : dayTitle(activeDay)}
                      </Text>
                      <Text className="font-sans text-[12px] text-muted-foreground">
                        {activities.length} hoạt động{activeDay === UNSCHEDULED ? " chờ chọn ngày" : ""}
                      </Text>
                    </View>
                    {conflicts.size > 0 && <Badge label={`${conflicts.size} cảnh báo`} tone="warning" icon={CircleAlert} />}
                  </View>
                  {hours > LONG_DAY_HOURS && (
                    <View className="mx-1.5 mb-1.5 flex-row items-center gap-1.5 rounded-md bg-warning-soft px-3 py-2">
                      <CircleAlert size={14} color={colors.warning} />
                      <Text className="flex-1 font-sans-medium text-[12px] text-warning">Ngày dài {hoursLabel(hours)}, cân nhắc bớt một hoạt động.</Text>
                    </View>
                  )}
                  {timed.map(row)}
                  {loose.length > 0 && (
                    <View className="mt-1.5 gap-0.5 rounded-lg border border-dashed border-border p-1.5">
                      <View className="flex-row items-center gap-2 px-2 pt-1">
                        <Eyebrow className="flex-1">Linh hoạt trong ngày</Eyebrow>
                        <Text className="font-sans text-[11px] text-muted-foreground">chưa định giờ</Text>
                      </View>
                      {loose.map(row)}
                      {canArrange && <Text className="px-2 pb-1 font-sans text-[12px] leading-[17px] text-muted-foreground">Bấm “Tự xếp” để gợi ý giờ theo thứ tự, thời gian di chuyển và nghỉ trưa.</Text>}
                    </View>
                  )}
                  {!activities.length && (
                    <View className="items-center gap-2 px-4 py-6">
                      <EmptyScene name="day" size={168} />
                      <Text className="text-center font-sans-bold text-[16px] text-ink">Chừa chỗ cho điều thú vị</Text>
                      <Text className="text-center font-sans text-[14px] leading-[20px] text-muted-foreground">
                        {activeDay === UNSCHEDULED ? "Các hoạt động chưa chọn ngày sẽ xuất hiện ở đây." : "Ngày này chưa có hoạt động. Cùng nhóm thêm một trải nghiệm nhé."}
                      </Text>
                    </View>
                  )}
                  {plan.permissions.can_edit && (
                    <Pressable accessibilityRole="button" onPress={openAdd} className="mt-1 flex-row items-center gap-2 rounded-md px-3 py-2.5 active:bg-primary-soft">
                      <Plus size={16} color={colors.primary} />
                      <Text className="font-sans-semibold text-[14px] text-primary">Thêm hoạt động</Text>
                    </Pressable>
                  )}
                </View>
              </FlyIn>
            )}

            {!editing && command.error && !selected && (
              <Callout icon={CircleAlert} tone="danger" live>
                {command.error}
              </Callout>
            )}
            {!editing && activities.length > 0 && (
              <FlyIn>
                <Text className="text-center font-sans text-[12px] text-muted-foreground">Giờ theo múi giờ chuyến đi ({trip.timezone}).</Text>
              </FlyIn>
            )}
            {!plan.permissions.can_edit && !editing && <Text className="font-sans text-[13px] text-muted-foreground">Bạn có thể xem kế hoạch. Người tổ chức quản lý quyền chỉnh sửa của nhóm.</Text>}

            <Sheet
              open={!!selected}
              title={confirmDelete ? "Xoá hoạt động?" : (selected?.title ?? "Hoạt động")}
              description={
                selected
                  ? selected.starts_at
                    ? `${dateLabel(selected.starts_at, trip.timezone)} · ${timeLabel(selected.starts_at, trip.timezone)}${selected.ends_at ? ` – ${timeLabel(selected.ends_at, trip.timezone)}` : ""}`
                    : selected.scheduled_date
                      ? `${calendarLabel(selected.scheduled_date)} · Trong ngày, chưa định giờ`
                      : "Chưa xếp lịch"
                  : undefined
              }
              onClose={() => {
                if (!command.busy) setSelectedId(undefined);
              }}
              footer={
                selected &&
                (confirmDelete ? (
                  <>
                    <Button label="Xác nhận xoá hoạt động" icon={Trash2} variant="danger" loading={command.busy} onPress={() => void remove(selected)} />
                    <Button label="Giữ lại" variant="ghost" disabled={command.busy} onPress={() => setConfirmDelete(false)} />
                  </>
                ) : (
                  <>
                    {plan.permissions.can_complete && (
                      <Button label={selected.status === "COMPLETED" ? "Đánh dấu chưa hoàn thành" : "Đánh dấu hoàn thành"} loading={command.busy} onPress={() => void complete(selected)} />
                    )}
                    {plan.permissions.can_edit && (
                      <View className="flex-row gap-2.5">
                        <Button
                          label="Chỉnh sửa"
                          icon={Pencil}
                          variant="outline"
                          block={false}
                          className="flex-1"
                          disabled={command.busy}
                          onPress={() => {
                            setSelectedId(undefined);
                            router.push({ pathname: "/trip/[id]/activity", params: { id, activityId: selected.id } });
                          }}
                        />
                        <Button label="Xoá" icon={Trash2} variant="dangerSoft" block={false} className="flex-1" disabled={command.busy} onPress={() => setConfirmDelete(true)} />
                      </View>
                    )}
                  </>
                ))
              }
            >
              {selected ? (
                <View className="gap-3">
                  {confirmDelete ? (
                    <Text className="font-sans text-[15px] leading-[22px] text-foreground">Hoạt động sẽ được gỡ khỏi lịch trình của cả nhóm.</Text>
                  ) : (
                    <>
                      {placeOf(selected) && <Text className="font-sans-semibold text-[14px] text-foreground">Địa điểm: {placeOf(selected)!.name}</Text>}
                      <Text className="font-sans text-[15px] leading-[22px] text-foreground">{selected.description || "Chưa có ghi chú cho hoạt động này."}</Text>
                    </>
                  )}
                  {command.error && (
                    <>
                      <Callout icon={CircleAlert} tone="danger" live>
                        {command.error}
                      </Callout>
                      <Button label="Tải kế hoạch mới nhất" variant="secondary" size="md" onPress={() => void resource.reload()} />
                    </>
                  )}
                </View>
              ) : (
                <View />
              )}
            </Sheet>
          </>
        );
      }}
    </TripPage>
  );
}
