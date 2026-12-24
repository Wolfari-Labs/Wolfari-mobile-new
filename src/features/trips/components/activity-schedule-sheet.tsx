import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { CircleAlert } from "@/shared/ui/brand-lucide";
import { Button, Callout, DateTimeField, Eyebrow, Segmented, Sheet } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import { scheduleDay, UNSCHEDULED, type ScheduleDraft } from "../model/schedule-draft";
import type { Activity, Trip } from "../types";
import { localTimestamp, timeLabel, tripDays } from "../utils";

const HOUR = 3_600_000;
const shortDay = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`;

/** "HH:mm" moved by some minutes, wrapping past midnight. */
export function shiftTime(time: string, minutes: number) {
  const [hours, mins] = time.split(":").map(Number);
  const total = (((hours * 60 + mins + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Day chips shared by the schedule sheet and the activity form: "N2 · 13/12". */
export function DayChips({ days, value, onChange, unscheduled = true }: { days: string[]; value: string; onChange: (day: string) => void; unscheduled?: boolean }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
      {[...days, ...(unscheduled ? [UNSCHEDULED] : [])].map((day, index) => {
        const on = day === value;
        const label = day === UNSCHEDULED ? "Chưa xếp" : `N${index + 1} · ${shortDay(day)}`;
        return (
          <Pressable
            key={day}
            accessibilityRole="radio"
            accessibilityLabel={day === UNSCHEDULED ? "Chưa xếp lịch" : `Ngày ${index + 1}, ${shortDay(day)}`}
            accessibilityState={{ checked: on }}
            onPress={() => onChange(day)}
            className={cn("h-10 justify-center rounded-full border px-4", on ? "border-primary bg-primary" : "border-border bg-surface active:bg-surface-muted")}
          >
            <Text className={cn("font-sans-semibold text-[14px]", on ? "text-primary-foreground" : "text-foreground")}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Day + time for one activity, staged in the itinerary editor and saved with the order. */
export function ActivityScheduleSheet({ activity, trip, onApply, onClose }: { activity: Activity; trip: Trip; onApply: (draft: ScheduleDraft) => string | undefined; onClose: () => void }) {
  const days = tripDays(trip);
  const duration = activity.starts_at && activity.ends_at ? Date.parse(activity.ends_at) - Date.parse(activity.starts_at) : HOUR;
  const [day, setDay] = useState(scheduleDay(activity, trip.timezone));
  const [mode, setMode] = useState<"timed" | "day">(activity.starts_at ? "timed" : "day");
  const [start, setStart] = useState(activity.starts_at ? timeLabel(activity.starts_at, trip.timezone) : "08:00");
  const [end, setEnd] = useState(activity.ends_at ? timeLabel(activity.ends_at, trip.timezone) : shiftTime("08:00", 60));
  // Until the end is edited, keep the original length (also for overnight activities).
  const [endTouched, setEndTouched] = useState(false);
  const [error, setError] = useState<string>();

  function apply() {
    let draft: ScheduleDraft;
    if (day === UNSCHEDULED) draft = { kind: "unscheduled" };
    else if (mode === "day") draft = { kind: "day", date: day };
    else {
      const startsAt = localTimestamp(day, start, trip.timezone);
      const endsAt = endTouched ? localTimestamp(day, end, trip.timezone) : startsAt && new Date(Date.parse(startsAt) + Math.max(duration, 60_000)).toISOString();
      if (!startsAt || !endsAt) return setError("Chọn giờ hợp lệ theo dạng HH:mm.");
      if (Date.parse(endsAt) <= Date.parse(startsAt)) return setError("Giờ kết thúc phải sau giờ bắt đầu. Hoạt động qua đêm hãy sửa trong form hoạt động.");
      if (Date.parse(startsAt) < Date.parse(trip.start_at) || Date.parse(endsAt) > Date.parse(trip.end_at)) return setError("Thời gian cần nằm trong lịch của chuyến đi.");
      draft = { kind: "timed", starts_at: startsAt, ends_at: endsAt };
    }
    const problem = onApply(draft);
    if (problem) setError(problem);
    else onClose();
  }

  return (
    <Sheet
      open
      title={`Lịch · ${activity.title}`}
      description={`Chỉ lưu khi bạn bấm “Lưu thứ tự cho nhóm”. Giờ theo ${trip.timezone}.`}
      onClose={onClose}
      footer={<Button label="Áp dụng" onPress={apply} />}
    >
      <View className="gap-2">
        <Eyebrow>Ngày</Eyebrow>
        <DayChips
          days={days}
          value={day}
          onChange={(value) => {
            setDay(value);
            setError(undefined);
          }}
        />
      </View>
      {day === UNSCHEDULED ? (
        <Text className="font-sans text-[14px] text-muted-foreground">Hoạt động sẽ nằm trong mục Chưa xếp lịch, chưa gắn ngày và giờ.</Text>
      ) : (
        <>
          <Segmented
            label="Kiểu thời gian"
            options={[
              { value: "timed", label: "Có giờ" },
              { value: "day", label: "Chưa định giờ" },
            ]}
            value={mode}
            onChange={(value) => {
              setMode(value);
              setError(undefined);
            }}
          />
          {mode === "timed" ? (
            <View className="flex-row gap-3">
              <View className="flex-1">
                <DateTimeField
                  label="Bắt đầu"
                  mode="time"
                  value={start}
                  onChange={(value) => {
                    setStart(value);
                    setError(undefined);
                    if (!endTouched && /^\d{2}:\d{2}$/.test(value)) setEnd(shiftTime(value, Math.round(Math.max(duration, 60_000) / 60_000)));
                  }}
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
                    setError(undefined);
                  }}
                />
              </View>
            </View>
          ) : (
            <Text className="font-sans text-[14px] text-muted-foreground">Diễn ra trong ngày {shortDay(day)}, chưa chốt giờ.</Text>
          )}
        </>
      )}
      {error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {error}
        </Callout>
      )}
    </Sheet>
  );
}
