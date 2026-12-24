import { router } from "expo-router";
import { ChevronLeft, ChevronRight, PartyPopper, X } from "lucide-react-native";
import { useCallback, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { CalendarPlus } from "@/shared/ui/brand-lucide";
import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button, Card, Chip, IconButton, ResourceState, Screen, Text, TopBar } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import type { Trip } from "@/features/trips/types";
import { FlipPad } from "./flip-pad";
import { fromIndex, monthIndex } from "./flip";
import { MonthPage, PAGE_HEIGHT, SOLID } from "./month-page";
import { dayCount, daysAway, hasLunarDates, holidayBlocks, holidayMap, HOLIDAY_NAMES, toDay, tripDayMap, tripsInYear, type Day } from "./model";

const MONTHS = Array.from({ length: 12 }, (_, index) => `Th${index + 1}`);

const dm = (day: Day) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const dmy = (day: Day) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;

async function loadTrips(api: ReturnType<typeof useApi>, signal: AbortSignal) {
  const items: Trip[] = [];
  let cursor: string | undefined;
  // A person rarely has more than a few pages of trips; stop at five to keep the screen quick.
  for (let page = 0; page < 5; page += 1) {
    const result = await api.trips.list(undefined, cursor, signal);
    items.push(...result.items);
    if (!result.next_cursor) return { items, partial: false };
    cursor = result.next_cursor;
  }
  return { items, partial: true };
}

export default function CalendarScreen() {
  const api = useApi();
  const { colors } = useTheme();
  const resource = useResource(useCallback((signal: AbortSignal) => loadTrips(api, signal), [api]));
  const [today] = useState(() => toDay(new Date()));
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [month, setMonth] = useState(() => Number(today.slice(5, 7)) - 1);
  const [anchor, setAnchor] = useState<Day | null>(null);
  const [turn, setTurn] = useState<{ index: number; at: number }>();
  const [held, setHeld] = useState(false);
  const dragging = useRef(false);

  const trips = resource.data?.items;
  const entries = useMemo(() => tripsInYear(trips ?? [], year), [trips, year]);
  const byDay = useMemo(() => tripDayMap(entries), [entries]);
  const holidays = useMemo(() => holidayMap(year), [year]);
  const blocks = useMemo(() => holidayBlocks(year), [year]);
  // The pages next to this month may fall in the year before or after.
  const pageData = (pageYear: number) =>
    pageYear === year ? { byDay, holidays } : { byDay: tripDayMap(tripsInYear(trips ?? [], pageYear)), holidays: holidayMap(pageYear) };
  const holidayDays = [...holidays.keys()].filter((day) => day.startsWith(`${year}-`)).length;
  const upcomingBlocks = blocks.filter((block) => block.to >= today);
  const monthTrips = entries.filter((entry) => entry.first.slice(0, 7) <= `${year}-${String(month + 1).padStart(2, "0")}` && entry.last.slice(0, 7) >= `${year}-${String(month + 1).padStart(2, "0")}`);

  function changeYear(next: number) {
    setYear(next);
    setAnchor(null);
    setMonth(next === thisYear ? Number(today.slice(5, 7)) - 1 : 0);
  }
  /** Arrows and chips next to the current month turn the page; farther ones jump. */
  function goTo(next: number) {
    const current = monthIndex(year, month);
    if (Math.abs(next - current) === 1) setTurn((old) => ({ index: next, at: (old?.at ?? 0) + 1 }));
    else {
      const at = fromIndex(next);
      setYear(at.year);
      setMonth(at.month);
    }
  }
  const turnBy = (step: number) => goTo(monthIndex(year, month) + step);
  function choose(day: Day) {
    if (dragging.current) return;
    const covering = byDay.get(day);
    if (anchor === null) {
      if (covering?.[0]) {
        router.push({ pathname: "/trip/[id]", params: { id: covering[0].trip.id } });
        return;
      }
      setAnchor(day);
      return;
    }
    const [first, last] = day < anchor ? [day, anchor] : [anchor, day];
    setAnchor(null);
    router.push({ pathname: "/create-trip", params: { start: dmy(first), end: dmy(last) } });
  }
  function planBlock(from: Day, to: Day) {
    router.push({ pathname: "/create-trip", params: { start: dmy(from), end: dmy(to) } });
  }

  return (
    <Screen gap={16} scrollEnabled={!held} refreshing={resource.loading && !!resource.data} onRefresh={() => void resource.reload()}>
      <TopBar title="Lịch chuyến đi" subtitle="Chuyến đi và ngày nghỉ lễ trong năm" />
      <ResourceState loading={resource.loading} error={resource.error} hasData={!!resource.data} onRetry={() => void resource.reload()} />

      <Card className="gap-3 p-4">
        <View className="flex-row items-center justify-between">
          <IconButton icon={ChevronLeft} label="Năm trước" variant="ghost" onPress={() => changeYear(year - 1)} />
          <Text weight="extrabold" className="text-[26px] text-ink" style={{ fontVariant: ["tabular-nums"] }}>
            {year}
          </Text>
          <IconButton icon={ChevronRight} label="Năm sau" variant="ghost" onPress={() => changeYear(year + 1)} />
        </View>
        <View className="flex-row rounded-lg bg-surface-muted py-3">
          {[
            { label: "Chuyến đi", value: entries.length },
            { label: "Ngày đi", value: daysAway(byDay, year) },
            { label: "Ngày lễ", value: holidayDays },
          ].map((stat, index) => (
            <View key={stat.label} className={cn("flex-1 items-center", index > 0 && "border-l border-border")}>
              <Text weight="extrabold" size="lg" className="text-ink">
                {stat.value}
              </Text>
              <Text size="xs" tone="muted">
                {stat.label}
              </Text>
            </View>
          ))}
        </View>
        {year !== thisYear && <Button label="Về năm nay" variant="outline" size="sm" onPress={() => changeYear(thisYear)} />}
        {resource.data?.partial && (
          <Text size="xs" tone="muted">
            Đang hiển thị các chuyến gần đây nhất.
          </Text>
        )}
      </Card>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" className="-mx-1 grow-0">
        {MONTHS.map((label, index) => (
          <Chip key={label} label={label} selected={index === month} onPress={() => goTo(monthIndex(year, index))} />
        ))}
      </ScrollView>

      <FlipPad
        index={monthIndex(year, month)}
        height={PAGE_HEIGHT}
        turnTo={turn}
        onHold={setHeld}
        draggingRef={dragging}
        onIndex={(next) => {
          const at = fromIndex(next);
          setYear(at.year);
          setMonth(at.month);
        }}
        page={(at, band, top) => {
          const page = fromIndex(at);
          const data = pageData(page.year);
          return (
            <MonthPage
              year={page.year}
              month={page.month}
              band={band}
              top={top}
              byDay={data.byDay}
              holidays={data.holidays}
              anchor={anchor}
              today={today}
              onTurn={(step) => turnBy(step)}
              onChoose={choose}
            />
          );
        }}
      />
      {anchor ? (
        <View className="flex-row items-center gap-2 rounded-lg bg-primary-soft px-3 py-2">
          <Text size="sm" className="flex-1 text-primary-soft-foreground">
            Bắt đầu {dm(anchor)} — chọn ngày cuối để tạo chuyến đi.
          </Text>
          <IconButton icon={X} label="Bỏ chọn" variant="ghost" size={36} onPress={() => setAnchor(null)} />
        </View>
      ) : (
        <Text size="xs" tone="muted" className="text-center">
          Vuốt tờ lịch lên để lật sang tháng sau, xuống để về tháng trước. Chạm một ngày trống rồi chạm ngày kết thúc để lên chuyến mới. Chấm đỏ là ngày lễ.
        </Text>
      )}

      {monthTrips.length > 0 && (
        <View className="gap-2">
          <Text size="xs" weight="bold" tone="muted" className="px-1 uppercase tracking-[1.3px]">
            Trong tháng {month + 1}
          </Text>
          {monthTrips.map((entry) => (
            <Pressable
              key={entry.trip.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: "/trip/[id]", params: { id: entry.trip.id } })}
              className="flex-row items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 active:opacity-80"
            >
              <View className="h-3 w-3 rounded-full" style={{ backgroundColor: colors[SOLID[entry.tone]] }} />
              <Text weight="semibold" numberOfLines={1} className="flex-1">
                {entry.trip.name}
              </Text>
              <Text size="sm" tone="muted">
                {dm(entry.first)} – {dm(entry.last)} · {dayCount(entry.first, entry.last)} ngày
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      <View className="gap-2">
        <Text size="xs" weight="bold" tone="muted" className="px-1 uppercase tracking-[1.3px]">
          Kỳ nghỉ lễ {year}
        </Text>
        {!hasLunarDates(year) && (
          <Text size="xs" tone="muted">
            Chưa có lịch âm cho năm này nên Tết và Giỗ Tổ chưa hiện.
          </Text>
        )}
        {(year === thisYear ? upcomingBlocks : blocks).map((block) => {
          const length = dayCount(block.from, block.to);
          const free = !byDay.has(block.first);
          return (
            <Card key={block.first} className="flex-row items-center gap-3 p-4">
              <View className="h-11 w-11 items-center justify-center rounded-lg bg-danger-soft">
                <PartyPopper size={20} color={colors.danger} />
              </View>
              <View className="min-w-0 flex-1">
                <Text weight="bold" numberOfLines={1}>
                  {block.ids.map((id) => HOLIDAY_NAMES[id]).join(" · ")}
                </Text>
                <Text size="sm" tone="muted">
                  {block.from === block.to ? dm(block.from) : `${dm(block.from)} – ${dm(block.to)}`} · nghỉ {length} ngày
                </Text>
              </View>
              {free && block.to >= today && (
                <IconButton icon={CalendarPlus} label={`Lên chuyến đi dịp ${HOLIDAY_NAMES[block.ids[0]]}`} variant="outline" size={40} onPress={() => planBlock(block.from, block.to)} />
              )}
            </Card>
          );
        })}
        {year === thisYear && !upcomingBlocks.length && (
          <Text size="sm" tone="muted">
            Đã qua hết các kỳ nghỉ lễ năm nay.
          </Text>
        )}
      </View>
    </Screen>
  );
}
