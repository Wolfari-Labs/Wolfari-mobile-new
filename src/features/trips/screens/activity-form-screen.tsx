import { router, useLocalSearchParams } from "expo-router";
import { Check, ChevronDown } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { CircleAlert, MapPin, RefreshCw, SlidersHorizontal } from "@/shared/ui/brand-lucide";
import { useCommand } from "@/shared/hooks/use-command";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button, Callout, Chip, DateTimeField, EmptyState, Eyebrow, ResourceState, Screen, Segmented, Sheet, Switch, TextField, toast, TopBar } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import { DayChips, shiftTime } from "../components/activity-schedule-sheet";
import { PlaceNumber } from "../components/activity-row";
import { useTrip } from "../hooks/use-trip";
import { timeConflicts } from "../model/day-plan";
import type { Activity } from "../types";
import { activityDay, dateKey, localTimestamp, timeLabel, tripDays } from "../utils";

const UNSCHEDULED = "unscheduled";
const TRANSPORT = ["Đi bộ", "Xe đạp", "Xe máy", "Ô tô", "Phương tiện công cộng"];
const transportLine = /^Di chuyển: (Đi bộ|Xe đạp|Xe máy|Ô tô|Phương tiện công cộng)(?: · (\d{1,3}) phút)?(?:\n|$)/;
const TYPES = [
  { value: "SIGHTSEEING", label: "Tham quan" },
  { value: "MEAL", label: "Ăn uống" },
  { value: "TRANSPORT", label: "Di chuyển" },
  { value: "OTHER", label: "Khác" },
];

function close(id: string) {
  if (router.canGoBack()) router.back();
  else router.replace({ pathname: "/trip/[id]/itinerary", params: { id } });
}

export default function ActivityFormScreen() {
  const resource = useTrip();
  const [edition, setEdition] = useState(0);
  const { activityId } = useLocalSearchParams<{ activityId?: string }>();
  const title = activityId ? "Sửa hoạt động" : "Thêm hoạt động";
  if (!resource.data)
    return (
      <Screen>
        <TopBar title={title} close onBack={() => close(resource.id)} />
        <ResourceState loading={resource.loading} error={resource.error} hasData={false} onRetry={() => void resource.reload()} />
      </Screen>
    );
  const activity = resource.data.plan.activities.find((item) => item.id === activityId);
  if ((activityId && !activity) || !resource.data.plan.permissions.can_edit)
    return (
      <Screen>
        <TopBar title={title} close onBack={() => close(resource.id)} />
        <EmptyState
          scene={activityId && !activity ? "lost" : "day"}
          title={activityId && !activity ? "Hoạt động không còn trong lịch" : "Kế hoạch của nhóm"}
          body={activityId && !activity ? "Có thể một thành viên đã gỡ hoạt động này. Hãy quay lại lịch trình mới nhất." : "Bạn chưa có quyền chỉnh sửa lịch trình này."}
        >
          <Button label="Về lịch trình" variant="secondary" onPress={() => close(resource.id)} />
        </EmptyState>
      </Screen>
    );
  return <ActivityForm key={`${activityId ?? "new"}:${edition}`} resource={resource} activity={activity} onUseLatest={() => setEdition((value) => value + 1)} />;
}

function ActivityForm({ resource, activity, onUseLatest }: { resource: ReturnType<typeof useTrip>; activity?: Activity; onUseLatest(): void }) {
  const { colors } = useTheme();
  const { data, api, id } = resource;
  const { trip, plan } = data!;
  const days = tripDays(trip);
  const [baseVersion] = useState(plan.plan_version);
  const stale = baseVersion !== plan.plan_version;
  const params = useLocalSearchParams<{ day?: string; start?: string; title?: string; note?: string; locationId?: string; activityType?: string; duration?: string }>();
  const visitMinutes = Number(params.duration);
  const firstStart = params.start && /^([01]\d|2[0-3]):[0-5]\d$/.test(params.start) ? params.start : "08:00";
  const command = useCommand();
  const [name, setName] = useState(activity?.title ?? params.title ?? "");
  const initialNote = activity?.description ?? params.note ?? "";
  const transport = initialNote.match(transportLine);
  const [note, setNote] = useState(initialNote.slice(transport?.[0].length ?? 0));
  const [vehicle, setVehicle] = useState(transport?.[1] ?? "");
  const [minutes, setMinutes] = useState(transport?.[2] ?? "");
  const [publicNote, setPublicNote] = useState(activity?.public_description ?? "");
  const [location, setLocation] = useState(activity?.selected_location_id ?? plan.selected_locations.find((place) => place.id === params.locationId)?.id ?? "");
  const [type, setType] = useState(activity?.activity_type ?? (params.activityType && /^[A-Z_]{1,40}$/.test(params.activityType) ? params.activityType : "SIGHTSEEING"));
  const initialDay = activity
    ? (activityDay(activity, trip.timezone) ?? UNSCHEDULED)
    : params.day === UNSCHEDULED
      ? UNSCHEDULED
      : params.day && days.includes(params.day)
        ? params.day
        : days[0];
  const [day, setDay] = useState(initialDay);
  const [timed, setTimed] = useState(activity ? !!activity.starts_at : initialDay !== UNSCHEDULED);
  const [start, setStart] = useState(activity?.starts_at ? timeLabel(activity.starts_at, trip.timezone) : firstStart);
  const [end, setEnd] = useState(
    activity?.ends_at
      ? timeLabel(activity.ends_at, trip.timezone)
      : Number.isInteger(visitMinutes) && visitMinutes > 0 && visitMinutes < 16 * 60
        ? shiftTime(firstStart, visitMinutes)
        : shiftTime(firstStart, 60),
  );
  // Until the end is picked by hand, it follows the start and keeps the activity's length.
  const [endTouched, setEndTouched] = useState(!!activity?.ends_at);
  const [overnight, setOvernight] = useState(!!activity?.starts_at && !!activity.ends_at && dateKey(activity.starts_at, trip.timezone) !== dateKey(activity.ends_at, trip.timezone));
  const [endDay, setEndDay] = useState(activity?.ends_at ? dateKey(activity.ends_at, trip.timezone) : initialDay);
  const [more, setMore] = useState(overnight || !!publicNote || !!vehicle);
  const [placePicker, setPlacePicker] = useState(false);
  const [replaceDraft, setReplaceDraft] = useState(false);
  const [validation, setValidation] = useState<string>();
  const mode = day === UNSCHEDULED ? "unscheduled" : timed ? "timed" : "day";
  const starts_at = mode === "timed" ? localTimestamp(day, start, trip.timezone) : undefined;
  const ends_at = mode === "timed" ? localTimestamp(overnight ? endDay : day, end, trip.timezone) : undefined;
  const clash =
    starts_at && ends_at
      ? timeConflicts(
          [
            { id: "__draft", title: name, starts_at, ends_at },
            ...plan.activities.filter((item) => item.id !== activity?.id && activityDay(item, trip.timezone) === day),
          ],
          trip.timezone,
        ).get("__draft")
      : undefined;
  const placeIndex = plan.selected_locations.findIndex((place) => place.id === location);

  async function submit() {
    if (stale || resource.loading || resource.error || command.busy) return;
    if (!name.trim() || name.trim().length > 255) return setValidation("Tên hoạt động cần từ 1 đến 255 ký tự.");
    if (mode === "timed" && (!starts_at || !ends_at || ends_at <= starts_at)) return setValidation("Nhập giờ hợp lệ. Giờ kết thúc phải sau giờ bắt đầu.");
    if (starts_at && ends_at && (starts_at < trip.start_at || ends_at > trip.end_at)) return setValidation("Hoạt động cần nằm trong thời gian của chuyến đi.");
    setValidation(undefined);
    const description = [vehicle && `Di chuyển: ${vehicle}${Number(minutes) ? ` · ${Number(minutes)} phút` : ""}`, note.trim()].filter(Boolean).join("\n") || null;
    if ((description?.length ?? 0) > 5000) return setValidation("Ghi chú và thông tin di chuyển tối đa 5.000 ký tự.");
    const input = {
      title: name.trim(),
      description,
      public_description: publicNote.trim() || null,
      activity_type: type,
      starts_at: starts_at ?? null,
      ends_at: ends_at ?? null,
      // Timed writes omit the date: the server clears it with the timestamp pair.
      // Day-only sends both timestamps null; unscheduled clears the date explicitly.
      ...(mode === "timed" ? {} : { scheduled_date: mode === "day" ? day : null }),
      selected_location_id: location || null,
      position: activity?.position ?? plan.activities.length,
      expected_plan_version: baseVersion,
    };
    const result = await command.run({ activityId: activity?.id, ...input }, (key) => api.trips.saveActivity(id, activity?.id, input, key));
    if (!result) return;
    const where = mode === "unscheduled" ? "mục Chưa xếp lịch" : `Ngày ${days.indexOf(day) + 1}`;
    toast.success(activity ? `Đã lưu “${input.title}”.` : `Đã thêm “${input.title}” vào ${where}.`, {
      action: activity ? undefined : { label: "Xem", onPress: () => router.navigate({ pathname: "/trip/[id]/itinerary", params: { id, day } }) },
    });
    close(id);
  }

  return (
    <Screen
      gap={18}
      footer={
        <Button
          label={activity ? "Lưu thay đổi" : "Lưu hoạt động"}
          icon={Check}
          loading={command.busy}
          disabled={stale || resource.loading || !!resource.error}
          onPress={() => void submit()}
        />
      }
    >
      <TopBar title={activity ? "Sửa hoạt động" : "Thêm hoạt động"} subtitle={trip.name} close onBack={() => close(id)} />
      {stale && (
        <>
          <Callout icon={RefreshCw} tone="warning">
            Kế hoạch đã thay đổi. Bản bạn đang sửa được giữ để đối chiếu và chưa thể lưu. Dùng bản mới của nhóm rồi chỉnh sửa lại để tránh ghi đè.
          </Callout>
          <Button label="Dùng bản mới của nhóm" variant="secondary" size="md" disabled={resource.loading || !!resource.error} onPress={() => setReplaceDraft(true)} />
        </>
      )}
      {resource.error && (
        <Callout icon={CircleAlert} tone="danger">
          {resource.error}
        </Callout>
      )}

      <TextField label="Tên hoạt động" value={name} onChangeText={setName} maxLength={255} placeholder="Ví dụ: Ăn trưa ở chợ" editable={!command.busy} />

      <View className="gap-2">
        <Text className="font-sans-semibold text-[14px] text-foreground">Ngày</Text>
        <DayChips
          days={days}
          value={day}
          onChange={(value) => {
            setDay(value);
            if (!overnight || endDay < value) setEndDay(value);
          }}
        />
      </View>

      {mode !== "unscheduled" && (
        <Segmented
          label="Kiểu thời gian"
          options={[
            { value: "timed", label: "Có giờ" },
            { value: "day", label: "Chưa định giờ" },
          ]}
          value={timed ? "timed" : "day"}
          onChange={(value) => setTimed(value === "timed")}
        />
      )}
      {mode === "timed" && (
        <View className="gap-2.5">
          <View className="flex-row gap-3">
            <View className="flex-1">
              <DateTimeField
                label="Bắt đầu"
                mode="time"
                value={start}
                onChange={(value) => {
                  if (!endTouched && !overnight) {
                    const [sh, sm] = start.split(":").map(Number);
                    const [eh, em] = end.split(":").map(Number);
                    const length = eh * 60 + em - (sh * 60 + sm);
                    setEnd(shiftTime(value, length > 0 ? length : 60));
                  }
                  setStart(value);
                }}
                disabled={command.busy}
              />
            </View>
            <View className="flex-1">
              <DateTimeField
                label="Kết thúc"
                mode="time"
                value={end}
                onChange={(value) => {
                  setEnd(value);
                  setEndTouched(true);
                }}
                disabled={command.busy}
              />
            </View>
          </View>
          {clash && (
            <View className="flex-row items-start gap-1.5 rounded-md bg-warning-soft px-3 py-2">
              <CircleAlert size={14} color={colors.warning} />
              <Text className="flex-1 font-sans-medium text-[12px] leading-[17px] text-warning">{clash}</Text>
            </View>
          )}
        </View>
      )}
      {mode === "unscheduled" && <Text className="-mt-2 font-sans text-[13px] text-muted-foreground">Hoạt động nằm trong mục Chưa xếp lịch cho tới khi nhóm chọn ngày.</Text>}

      {plan.selected_locations.length > 0 && (
        <View className="gap-1.5">
          <Text className="font-sans-semibold text-[14px] text-foreground">Địa điểm</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Địa điểm: ${placeIndex >= 0 ? plan.selected_locations[placeIndex].name : "chưa gắn"}`}
            disabled={command.busy}
            onPress={() => setPlacePicker(true)}
            className="h-12 flex-row items-center gap-2.5 rounded-md border border-input bg-surface px-3.5 active:border-primary"
          >
            {placeIndex >= 0 ? <PlaceNumber number={placeIndex + 1} size={18} /> : <MapPin size={18} color={colors.mutedForeground} />}
            <Text numberOfLines={1} className={cn("flex-1 font-sans text-[16px]", placeIndex >= 0 ? "text-foreground" : "text-muted-foreground")}>
              {placeIndex >= 0 ? [plan.selected_locations[placeIndex].name, plan.selected_locations[placeIndex].address].filter(Boolean).join(", ") : "Không gắn địa điểm"}
            </Text>
            <ChevronDown size={18} color={colors.mutedForeground} />
          </Pressable>
        </View>
      )}

      <TextField label="Ghi chú" value={note} onChangeText={setNote} placeholder="Mang gì, đặt chỗ ở đâu…" multiline maxLength={5000} editable={!command.busy} />

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: more }}
        onPress={() => setMore((value) => !value)}
        className="flex-row items-center gap-2 self-start rounded-full px-1 py-1 active:opacity-70"
      >
        <SlidersHorizontal size={16} color={colors.primary} />
        <Text className="font-sans-semibold text-[14px] text-primary">{more ? "Ẩn tuỳ chọn" : "Tuỳ chọn thêm"}</Text>
      </Pressable>

      {more && (
        <View className="gap-[18px]">
          {mode === "timed" && (
            <View className="gap-2.5">
              <Switch label="Kết thúc vào ngày khác" value={overnight} onValueChange={(value) => { if (value) setEndDay(day); setOvernight(value); }} disabled={command.busy} />
              {overnight && <DayChips days={days.filter((value) => value >= day)} value={endDay} onChange={setEndDay} unscheduled={false} />}
            </View>
          )}
          <View className="gap-2">
            <Eyebrow>Loại hoạt động</Eyebrow>
            <View className="flex-row flex-wrap gap-2">
              {[...TYPES, ...(TYPES.some((item) => item.value === type) ? [] : [{ value: type, label: "Loại khác" }])].map((item) => (
                <Chip key={item.value} label={item.label} selected={type === item.value} onPress={() => setType(item.value)} />
              ))}
            </View>
          </View>
          <View className="gap-2">
            <Eyebrow>Di chuyển tới đây</Eyebrow>
            <View className="flex-row flex-wrap gap-2">
              {["", ...TRANSPORT].map((item) => (
                <Chip key={item || "none"} label={item || "Chưa chọn"} selected={vehicle === item} onPress={() => setVehicle(item)} />
              ))}
            </View>
            {!!vehicle && (
              <TextField label="Thời gian dự kiến (phút)" inputMode="numeric" keyboardType="number-pad" value={minutes} maxLength={3} onChangeText={(value) => setMinutes(value.replace(/\D/g, ""))} placeholder="Không bắt buộc" />
            )}
          </View>
          <TextField label="Giới thiệu công khai" hint="Hiện khi chia sẻ kế hoạch ra ngoài nhóm." value={publicNote} onChangeText={setPublicNote} multiline maxLength={5000} editable={!command.busy} />
        </View>
      )}

      {validation && (
        <Callout icon={CircleAlert} tone="danger" live>
          {validation}
        </Callout>
      )}
      {command.error && (
        <>
          <Callout icon={CircleAlert} tone="danger" live>
            {command.error}
          </Callout>
          <Button label="Tải kế hoạch mới nhất" variant="secondary" size="md" onPress={() => void resource.reload()} />
        </>
      )}

      <Sheet open={placePicker} title="Gắn với địa điểm của nhóm" onClose={() => setPlacePicker(false)}>
        <View accessibilityRole="radiogroup" className="gap-1">
          {[{ id: "", name: "Không gắn địa điểm", address: null }, ...plan.selected_locations].map((place, index) => {
            const on = location === place.id;
            return (
              <Pressable
                key={place.id || "none"}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  setLocation(place.id);
                  setPlacePicker(false);
                }}
                className={cn("flex-row items-center gap-3 rounded-lg px-3 py-3", on ? "bg-primary-soft" : "active:bg-surface-muted")}
              >
                {index ? <PlaceNumber number={index} size={24} /> : <MapPin size={22} color={colors.mutedForeground} />}
                <View className="flex-1">
                  <Text className="font-sans-semibold text-[15px] text-ink">{place.name}</Text>
                  {!!place.address && <Text numberOfLines={1} className="font-sans text-[12px] text-muted-foreground">{place.address}</Text>}
                </View>
                {on && <Check size={18} color={colors.primary} />}
              </Pressable>
            );
          })}
        </View>
      </Sheet>
      <Sheet
        open={replaceDraft}
        title="Thay bản đang chỉnh sửa?"
        description="Các thay đổi chưa lưu trong biểu mẫu này sẽ được thay bằng nội dung mới nhất vừa tải từ nhóm."
        onClose={() => setReplaceDraft(false)}
        footer={<Button label="Dùng bản mới và chỉnh sửa lại" disabled={resource.loading || !!resource.error} onPress={onUseLatest} />}
      >
        <View />
      </Sheet>
    </Screen>
  );
}
