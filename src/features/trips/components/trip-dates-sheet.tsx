import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { Easing, FadeInLeft, FadeInRight, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { addDays, holidayMap, monthGrid, toDay, type Day } from "@/features/calendar/model";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { fonts } from "@/shared/theme/tokens";
import { Button, IconButton, Sheet } from "@/shared/ui";
import { Press } from "@/shared/ui/press";
import { dateUnder, dayIdeas, dragDays, NO_DAYS, rangeWords, touchDay, weekBand, type DayIdea, type DayRange } from "../model/date-drag";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const WEEKS = 6;
const SWEEP_MS = 60;

/**
 * Both dates of a trip in one go: put a finger on the first day and drag to the last, or tap one
 * after the other (also across months). Days are YYYY-MM-DD.
 */
export function TripDatesSheet({ open, first, last, onClose, onChoose }: {
  open: boolean;
  first?: Day;
  last?: Day;
  onClose: () => void;
  onChoose: (first: Day, last: Day) => void;
}) {
  const [today] = useState(() => toDay(new Date()));
  const [range, setRange] = useState<DayRange>(NO_DAYS);
  const [month, setMonth] = useState({ index: 0, step: 0 });
  const [seeded, setSeeded] = useState(false);
  const size = useSharedValue(1);
  const words = rangeWords(range);
  // Start from the dates of the form each time the sheet opens.
  if (open && !seeded) {
    setSeeded(true);
    setRange(first && last ? { first, last, done: true } : NO_DAYS);
    setMonth({ index: monthOf(first ?? today), step: 0 });
  } else if (!open && seeded) setSeeded(false);

  const pop = useAnimatedStyle(() => ({ transform: [{ scale: size.get() }] }));
  const finished = useCallback(() => {
    size.set(withSequence(withTiming(1.03, { duration: 110 }), withSpring(1, { stiffness: 260, damping: 16, mass: 1 })));
  }, [size]);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={words.title}
      description={words.detail}
      footer={
        <Animated.View style={pop}>
          <Button
            label={words.action}
            disabled={!range.first}
            onPress={() => {
              if (!range.first || !range.last) return;
              onChoose(range.first, range.last);
              onClose();
            }}
          />
        </Animated.View>
      }
    >
      {open && <Picker today={today} range={range} onRange={setRange} month={month} onMonth={setMonth} onFinished={finished} />}
    </Sheet>
  );
}

const monthOf = (day: Day) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;

type Month = { index: number; /** Which way the page came: 1 from the right, -1 from the left. */ step: number };

function Picker({ today, range, onRange, month, onMonth, onFinished }: {
  today: Day;
  range: DayRange;
  onRange: (range: DayRange) => void;
  month: Month;
  onMonth: (month: Month) => void;
  onFinished: () => void;
}) {
  const { colors } = useTheme();
  const { width: page, height: screen } = useWindowDimensions();
  const [width, setWidth] = useState(page - 40);
  const row = screen < 700 ? 40 : 46;
  const year = Math.floor(month.index / 12);
  const weeks = useMemo(() => monthGrid(year, month.index % 12), [year, month.index]);
  const holidays = useMemo(() => holidayMap(year), [year]);
  const ideas = useMemo(() => dayIdeas(today), [today]);
  const sweep = useRef<ReturnType<typeof setInterval>>(undefined);
  const stopSweep = useCallback(() => clearInterval(sweep.current), []);
  useEffect(() => stopSweep, [stopSweep]);

  const turn = (step: number) => onMonth({ index: month.index + step, step });
  /** The days of an idea fill in one after another, as if dragged. */
  const take = (idea: DayIdea) => {
    stopSweep();
    const index = monthOf(idea.first);
    if (index !== month.index) onMonth({ index, step: Math.sign(index - month.index) });
    let day = idea.first;
    onRange({ first: day, last: day, done: false });
    sweep.current = setInterval(() => {
      day = addDays(day, 1);
      const done = day >= idea.last;
      onRange({ first: idea.first, last: day, done });
      if (!done) return;
      stopSweep();
      onFinished();
    }, SWEEP_MS);
  };

  return (
    <View className="gap-3">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5 grow-0" contentContainerClassName="gap-2 px-5">
        {ideas.map((idea) => (
          <Press key={idea.label} accessibilityRole="button" onPress={() => take(idea)} face="h-11 justify-center rounded-full bg-surface-muted px-4">
            <Text className="font-sans-semibold text-[14px] text-ink">{idea.label}</Text>
          </Press>
        ))}
      </ScrollView>
      <View className="flex-row items-center">
        <IconButton icon={ChevronLeft} label="Tháng trước" variant="ghost" onPress={() => turn(-1)} />
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" className="flex-1 text-center font-sans-bold text-[17px] text-ink">
          Tháng {(month.index % 12) + 1}, {year}
        </Text>
        <IconButton icon={ChevronRight} label="Tháng sau" variant="ghost" onPress={() => turn(1)} />
      </View>
      <View>
        <View className="flex-row pb-1" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {WEEKDAYS.map((label, index) => (
            <Text key={label} style={{ color: index > 4 ? colors.danger : colors.mutedForeground }} className="flex-1 text-center font-sans-semibold text-[12px]">
              {label}
            </Text>
          ))}
        </View>
        {/* A native Modal is a window of its own, where gestures need their own root. */}
        <View
          style={{ height: row * WEEKS, overflow: "hidden" }}
          onLayout={(event) => {
            if (event.nativeEvent.layout.width > 0) setWidth(event.nativeEvent.layout.width);
          }}
        >
          <GestureHandlerRootView>
            <Animated.View key={month.index} entering={month.step > 0 ? FadeInRight.duration(240) : month.step < 0 ? FadeInLeft.duration(240) : undefined}>
              <MonthDays weeks={weeks} row={row} width={width} range={range} today={today} isHoliday={(day) => holidays.has(day)} onTouch={stopSweep} onRange={onRange} onFinished={onFinished} />
            </Animated.View>
          </GestureHandlerRootView>
        </View>
      </View>
    </View>
  );
}

function MonthDays({ weeks, row, width, range, today, isHoliday, onTouch, onRange, onFinished }: {
  weeks: (Day | null)[][];
  row: number;
  width: number;
  range: DayRange;
  today: Day;
  isHoliday: (day: Day) => boolean;
  onTouch: () => void;
  onRange: (range: DayRange) => void;
  onFinished: () => void;
}) {
  const under = useSharedValue(0);
  const lead = weeks[0].indexOf(weeks[0].find((day) => !!day) ?? null);
  const length = weeks.flat().filter(Boolean).length;
  const prefix = weeks[1][0]!.slice(0, 8);
  /** The day the finger came down on, while it is down. */
  const start = useRef<Day>(undefined);
  const now = useRef(range);
  /** A finger is, or was just, on the days: a browser still reports a click when it lifts. */
  const touched = useRef(false);
  const latest = useRef({ onTouch, onRange, onFinished });
  useEffect(() => {
    now.current = range;
    latest.current = { onTouch, onRange, onFinished };
  });

  const change = useCallback((next: DayRange) => {
    now.current = next;
    latest.current.onRange(next);
    if (next.done) latest.current.onFinished();
  }, []);
  const press = useCallback((day: Day) => change(touchDay(now.current, day)), [change]);

  // RNGH registers these callbacks during render, but only invokes them for events.
  /* eslint-disable react-hooks/refs */
  const gesture = useMemo(() => {
    const day = (date: number) => `${prefix}${String(date).padStart(2, "0")}`;
    const down = (date: number) => {
      touched.current = true;
      latest.current.onTouch();
      press(day(date));
      // The way back was tapped: this touch is over.
      start.current = now.current.done ? undefined : day(date);
    };
    const move = (date: number) => {
      if (start.current) change(dragDays(start.current, day(date)));
    };
    const up = () => {
      setTimeout(() => {
        if (!start.current) touched.current = false;
      }, 400);
      const { first, last } = now.current;
      if (start.current && first !== last) change({ first, last, done: true });
      start.current = undefined;
    };
    return Gesture.Pan()
      .maxPointers(1)
      .minDistance(0)
      .shouldCancelWhenOutside(false)
      .onBegin((event) => {
        const date = dateUnder(event.x, event.y, width, row, lead, length);
        under.set(date);
        if (date) scheduleOnRN(down, date);
      })
      .onUpdate((event) => {
        const date = dateUnder(event.x, event.y, width, row, lead, length);
        if (!date || date === under.get()) return;
        under.set(date);
        scheduleOnRN(move, date);
      })
      .onFinalize(() => {
        scheduleOnRN(up);
      });
  }, [change, lead, length, prefix, press, row, under, width]);
  /* eslint-enable react-hooks/refs */

  // From a screen reader or the keyboard; a finger is already dealt with above.
  const activate = useCallback(
    (day: Day) => {
      if (!touched.current) press(day);
    },
    [press],
  );

  return (
    <GestureDetector gesture={gesture} touchAction="none" userSelect="none">
      <View collapsable={false}>
        {weeks.map((week, index) => {
          const band = weekBand(week, range);
          return (
            <View key={index} style={{ height: row }} className="flex-row">
              <Band cell={width / 7} row={row} from={band?.from} to={band?.to} opens={!!band?.opens} closes={!!band?.closes} fromLeft={!band?.opens} />
              {week.map((day, column) =>
                day ? (
                  <DayCell
                    key={day}
                    day={day}
                    row={row}
                    end={day === range.first || day === range.last}
                    inside={!!range.first && !!range.last && day >= range.first && day <= range.last}
                    red={column > 4 || isHoliday(day)}
                    past={day < today}
                    today={day === today}
                    onPress={activate}
                  />
                ) : (
                  <View key={column} className="flex-1" />
                ),
              )}
            </View>
          );
        })}
      </View>
    </GestureDetector>
  );
}

/** The days of the trip in one week: it stretches after the finger. */
function Band({ cell, row, from, to, opens, closes, fromLeft }: {
  cell: number;
  row: number;
  from?: number;
  to?: number;
  opens: boolean;
  closes: boolean;
  fromLeft: boolean;
}) {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const left = useSharedValue(0);
  const right = useSharedValue(0);
  const shown = useRef(false);
  useEffect(() => {
    if (from === undefined || to === undefined) {
      shown.current = false;
      left.set(0);
      right.set(0);
      return;
    }
    const start = from * cell + (opens ? 3 : 0);
    const end = (to + 1) * cell - (closes ? 3 : 0);
    if (!shown.current) {
      left.set(fromLeft ? 0 : start);
      right.set(fromLeft ? 0 : start + row - 6);
    }
    shown.current = true;
    const glide = { duration: reduceMotion ? 0 : 170, easing: Easing.out(Easing.cubic) };
    left.set(withTiming(start, glide));
    right.set(withTiming(end, glide));
  }, [cell, closes, from, fromLeft, left, opens, reduceMotion, right, row, to]);
  const place = useAnimatedStyle(() => ({ left: left.get(), width: Math.max(0, right.get() - left.get()) }));
  const round = (row - 6) / 2;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.band,
        {
          height: row - 6,
          backgroundColor: colors.primarySoft,
          borderTopLeftRadius: opens ? round : 0,
          borderBottomLeftRadius: opens ? round : 0,
          borderTopRightRadius: closes ? round : 0,
          borderBottomRightRadius: closes ? round : 0,
        },
        place,
      ]}
    />
  );
}

const DayCell = memo(function DayCell({ day, row, end, inside, red, past, today, onPress }: {
  day: Day;
  row: number;
  /** First or last day of the trip. */
  end: boolean;
  inside: boolean;
  red: boolean;
  past: boolean;
  today: boolean;
  onPress: (day: Day) => void;
}) {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const dot = useSharedValue(end ? 1 : 0);
  const hop = useSharedValue(0);
  const was = useRef({ end, inside });
  useEffect(() => {
    const before = was.current;
    was.current = { end, inside };
    if (end !== before.end) dot.set(reduceMotion ? Number(end) : end ? withSpring(1, { stiffness: 420, damping: 22, mass: 1 }) : withTiming(0, { duration: 120 }));
    if (inside && !before.inside && !reduceMotion) hop.set(withSequence(withTiming(-5, { duration: 110 }), withTiming(0, { duration: 190 })));
  }, [dot, end, hop, inside, reduceMotion]);
  const size = row - 6;
  const circle = useAnimatedStyle(() => ({ opacity: dot.get() > 0.02 ? 1 : 0, transform: [{ scale: dot.get() }] }));
  const number = useAnimatedStyle(() => ({ transform: [{ translateY: hop.get() }] }));
  const [year, month, date] = day.split("-").map(Number);
  const color = end ? colors.primaryForeground : red ? colors.danger : colors.foreground;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${date} tháng ${month}, ${year}${today ? ", hôm nay" : ""}`}
      accessibilityState={{ selected: inside }}
      onPress={() => onPress(day)}
      style={{ height: row }}
      className="flex-1 items-center justify-center"
    >
      <Animated.View style={[styles.dot, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.primary }, circle]} />
      <Animated.Text style={[styles.number, { color, opacity: past && !end ? 0.45 : 1 }, number]}>{date}</Animated.Text>
      {today && !end && <View style={[styles.today, { backgroundColor: colors.primary }]} />}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  band: { position: "absolute", top: 3 },
  dot: { position: "absolute" },
  number: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, fontVariant: ["tabular-nums"] },
  today: { position: "absolute", bottom: 5, width: 5, height: 5, borderRadius: 3 },
});
