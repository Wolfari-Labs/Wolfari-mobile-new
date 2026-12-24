import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";

import { useTheme } from "@/shared/theme/theme-provider";
import { fonts } from "@/shared/theme/tokens";
import { IconButton, Text, type Tone } from "@/shared/ui";
import { TONES } from "@/shared/ui/badge";
import { cn } from "@/shared/ui/cn";
import { bandShare } from "./flip";
import { HOLIDAY_NAMES, isWeekend, monthGrid, type CalendarTrip, type Day, type Holiday } from "./model";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
/** Header, weekday row and six weeks of 48 points, inside 16 of padding. */
export const PAGE_HEIGHT = 388;
/** Solid fill per tone (the badge palette's foreground colour). */
export const SOLID: Record<Tone, "primary" | "accent" | "info" | "sun" | "success" | "warning" | "danger" | "mutedForeground"> = {
  primary: "primary", accent: "accent", info: "info", sun: "sun", success: "success", warning: "warning", danger: "danger", neutral: "mutedForeground",
};

/** One page of the pad: a month with its trips as bands and holidays as dots. */
export function MonthPage({ year, month, band, top, byDay, holidays, anchor, today, onTurn, onChoose }: {
  year: number;
  month: number;
  band: SharedValue<number>;
  top: boolean;
  byDay: Map<Day, CalendarTrip[]>;
  holidays: Map<Day, Holiday>;
  anchor: Day | null;
  today: Day;
  onTurn: (step: number) => void;
  onChoose: (day: Day) => void;
}) {
  const weeks = monthGrid(year, month);
  // Bands grow row after row, counting only the weeks that have a trip.
  let tripRows = 0;
  const rowOf = weeks.map((week) => (week.some((day) => day && byDay.has(day)) ? tripRows++ : 0));
  return (
    <View style={styles.page} className="gap-2 p-4">
      <View className="flex-row items-center">
        <IconButton icon={ChevronLeft} label="Tháng trước" variant="ghost" size={36} disabled={!top} onPress={() => onTurn(-1)} />
        <Text weight="bold" size="lg" className="flex-1 text-center capitalize">
          Tháng {month + 1}, {year}
        </Text>
        <IconButton icon={ChevronRight} label="Tháng sau" variant="ghost" size={36} disabled={!top} onPress={() => onTurn(1)} />
      </View>
      <View className="flex-row">
        {WEEKDAYS.map((label, index) => (
          <Text key={label} size="xs" weight="bold" tone={index >= 5 ? "danger" : "muted"} className="flex-1 text-center">
            {label}
          </Text>
        ))}
      </View>
      {weeks.map((week, row) => (
        <View key={row} className="flex-row">
          {week.map((day, column) =>
            day ? (
              <DayCell
                key={day}
                day={day}
                month={month}
                column={column}
                row={rowOf[row]}
                band={band}
                trip={byDay.get(day)?.[0]}
                holiday={holidays.get(day)}
                picked={anchor === day}
                isToday={day === today}
                anchored={anchor !== null}
                onChoose={onChoose}
              />
            ) : (
              <View key={column} className="h-12 flex-1" />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

function DayCell({ day, month, column, row, band, trip, holiday, picked, isToday, anchored, onChoose }: {
  day: Day;
  month: number;
  column: number;
  row: number;
  band: SharedValue<number>;
  trip?: CalendarTrip;
  holiday?: Holiday;
  picked: boolean;
  isToday: boolean;
  anchored: boolean;
  onChoose: (day: Day) => void;
}) {
  const { colors } = useTheme();
  const tone = trip ? TONES[trip.tone] : undefined;
  const startsHere = trip && (trip.first === day || column === 0);
  const endsHere = trip && (trip.last === day || column === 6);
  const plain = holiday || isWeekend(day) ? colors.danger : colors.foreground;
  const onBand = trip ? (trip.tone === "sun" ? colors.ink : "#ffffff") : plain;
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: trip ? bandShare(band.get(), row, column) : 0 }] }));
  const ink = useAnimatedStyle(() => ({ color: trip && bandShare(band.get(), row, column) > 0.5 ? onBand : plain }));
  const label = [
    `${Number(day.slice(8))} tháng ${month + 1}`,
    trip ? trip.trip.name : undefined,
    holiday ? HOLIDAY_NAMES[holiday.id] : undefined,
    isToday ? "hôm nay" : undefined,
  ].filter(Boolean).join(", ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={trip ? "Mở chuyến đi" : anchored ? "Chọn làm ngày cuối" : "Chọn làm ngày đầu của chuyến mới"}
      onPress={() => onChoose(day)}
      className="h-12 flex-1 justify-center"
    >
      <View
        className={cn("mx-0 h-9 items-center justify-center overflow-hidden", startsHere && "ml-0.5 rounded-l-full", endsHere && "mr-0.5 rounded-r-full", !trip && "mx-0.5 rounded-full")}
        style={{
          backgroundColor: picked && !trip ? colors.primarySoft : undefined,
          borderWidth: isToday || picked ? 2 : 0,
          borderColor: picked ? colors.primary : colors.foreground,
        }}
      >
        {trip && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.band, { backgroundColor: colors[SOLID[trip.tone]] }, fill]} />}
        <Animated.Text style={[styles.number, { fontFamily: trip || isToday ? fonts.bold : fonts.regular }, ink]}>{Number(day.slice(8))}</Animated.Text>
      </View>
      {holiday && <View className="absolute bottom-0.5 h-1 w-1 self-center rounded-full" style={{ backgroundColor: tone ? colors[tone[1]] : colors.danger }} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { height: PAGE_HEIGHT },
  band: { transformOrigin: "left" },
  number: { fontSize: 13, lineHeight: 19 },
});
