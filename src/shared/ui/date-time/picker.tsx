import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Button, IconButton } from "../button";
import { cn } from "../cn";
import { Sheet } from "../sheet";
import { Eyebrow, Heading } from "../text";
import type { DateTimePickerDialogProps } from "./picker.types";
import { minimumPickerDate, monthCells, pickerText, pickerValue } from "./values";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const pad = (value: number) => String(value).padStart(2, "0");

/** Web picker: a month grid for dates, hour and minute chips for times. */
export function DateTimePickerDialog(props: DateTimePickerDialogProps) {
  return (
    <Sheet open={props.visible} title={props.title} onClose={props.onClose}>
      {props.visible ? props.mode === "date" ? <CalendarPicker {...props} /> : <TimePicker {...props} /> : <View />}
    </Sheet>
  );
}

function CalendarPicker({ value, minimum, onConfirm, onClose }: DateTimePickerDialogProps) {
  const selected = pickerValue(value, "date");
  const [month, setMonth] = useState({ year: selected.getUTCFullYear(), month: selected.getUTCMonth() });
  const floor = minimumPickerDate(minimum);
  const today = pickerValue("", "date");
  const shift = (step: number) =>
    setMonth(({ year, month: current }) => {
      const next = new Date(Date.UTC(year, current + step, 1));
      return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
    });
  const choose = (date: Date) => {
    onConfirm(pickerText(date, "date"));
    onClose();
  };
  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-2">
        <IconButton icon={ChevronLeft} label="Tháng trước" onPress={() => shift(-1)} />
        <Heading level={3} className="flex-1 text-center">
          Tháng {month.month + 1}, {month.year}
        </Heading>
        <IconButton icon={ChevronRight} label="Tháng sau" onPress={() => shift(1)} />
      </View>
      <View className="flex-row flex-wrap">
        {WEEKDAYS.map((day) => (
          <Text key={day} style={{ width: `${100 / 7}%` }} className="h-7 text-center font-sans-bold text-[12px] text-muted-foreground">
            {day}
          </Text>
        ))}
        {monthCells(month.year, month.month).map((day, index) => {
          if (!day) return <View key={`pad-${index}`} style={{ width: `${100 / 7}%`, aspectRatio: 1 }} />;
          const date = new Date(Date.UTC(month.year, month.month, day, 12));
          const label = pickerText(date, "date");
          const disabled = !!floor && date < floor;
          const active = !!value && label === pickerText(selected, "date");
          const isToday = label === pickerText(today, "date");
          return (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ disabled, selected: active }}
              disabled={disabled}
              onPress={() => choose(date)}
              style={{ width: `${100 / 7}%`, aspectRatio: 1 }}
              className={cn(
                "items-center justify-center rounded-full active:bg-primary-soft",
                isToday && "border-[1.5px] border-primary",
                active && "bg-primary",
                disabled && "opacity-30",
              )}
            >
              <Text className={cn("font-sans-bold text-[15px]", active ? "text-primary-foreground" : "text-foreground")}>{day}</Text>
            </Pressable>
          );
        })}
      </View>
      {(!floor || today >= floor) && <Button label="Hôm nay" variant="secondary" size="md" onPress={() => choose(today)} />}
    </View>
  );
}

function TimePicker({ value, onConfirm, onClose }: DateTimePickerDialogProps) {
  const initial = pickerValue(value, "time");
  const [hour, setHour] = useState(initial.getUTCHours());
  const [minute, setMinute] = useState(initial.getUTCMinutes());
  const minutes = [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), minute])].sort((a, b) => a - b);
  return (
    <View className="gap-3">
      <Heading level={1} className="text-center">
        {pad(hour)}:{pad(minute)}
      </Heading>
      <Eyebrow>Giờ</Eyebrow>
      <View className="flex-row flex-wrap gap-2">
        {HOURS.map((item) => (
          <TimeChip key={item} label={pad(item)} a11y={`${pad(item)} giờ`} active={item === hour} onPress={() => setHour(item)} />
        ))}
      </View>
      <Eyebrow>Phút</Eyebrow>
      <View className="flex-row flex-wrap gap-2">
        {minutes.map((item) => (
          <TimeChip key={item} label={pad(item)} a11y={`${pad(item)} phút`} active={item === minute} onPress={() => setMinute(item)} />
        ))}
      </View>
      <Button
        label="Xong"
        onPress={() => {
          onConfirm(`${pad(hour)}:${pad(minute)}`);
          onClose();
        }}
      />
    </View>
  );
}

function TimeChip({ label, a11y, active, onPress }: { label: string; a11y: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      className={cn("h-11 min-w-12 items-center justify-center rounded-full px-2.5", active ? "bg-primary" : "bg-surface-muted active:bg-primary-soft")}
    >
      <Text className={cn("font-sans-bold text-[15px]", active ? "text-primary-foreground" : "text-foreground")}>{label}</Text>
    </Pressable>
  );
}
