import { router } from "expo-router";
import { Archive, ArrowDownUp, Check, ChevronDown, ChevronUp, CircleAlert, Compass, LayoutGrid, List, Plus, Search, X } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { TAB_BAR_SPACE } from "@/features/shell/tab-bar";
import { errorMessage } from "@/shared/api/errors";
import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button, Callout, Chip, ResourceState, Screen, Sheet, TextField, Wolfi } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import { TripCard, TripRow } from "../components/trip-card";
import { queryTrips, type TripSort } from "../model/trip-list-query";
import type { Lifecycle, Trip } from "../types";

type Filter = "ALL" | Exclude<Lifecycle, "ARCHIVED">;
const FILTERS: { value: Filter; label: string }[] = [
  { value: "ALL", label: "Tất cả" },
  { value: "UPCOMING", label: "Sắp tới" },
  { value: "ONGOING", label: "Đang diễn ra" },
  { value: "COMPLETED", label: "Đã đi xong" },
];
const SORTS: { value: TripSort; label: string }[] = [
  { value: "default", label: "Mặc định" },
  { value: "asc", label: "Ngày khởi hành sớm nhất" },
  { value: "desc", label: "Ngày khởi hành muộn nhất" },
];

function ViewToggle({ value, onChange }: { value: "card" | "row"; onChange: (v: "card" | "row") => void }) {
  const { colors } = useTheme();
  const option = (mode: "card" | "row", Glyph: typeof List, label: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: value === mode }}
      onPress={() => onChange(mode)}
      className={cn("h-8 w-9 items-center justify-center rounded-full", value === mode && "bg-surface")}
    >
      <Glyph size={16} color={value === mode ? colors.ink : colors.mutedForeground} />
    </Pressable>
  );
  return (
    <View accessibilityLabel="Kiểu hiển thị" className="flex-row rounded-full bg-surface-muted p-[3px]">
      {option("card", LayoutGrid, "Dạng thẻ")}
      {option("row", List, "Dạng danh sách")}
    </View>
  );
}

function EmptyTrips() {
  return (
    <View className="items-center gap-3.5 rounded-xl border-2 border-dashed border-border px-6 py-9">
      <Wolfi pose="sleep" size={150} label="Wolfi đang ngủ chờ chuyến đi mới" />
      <Text accessibilityRole="header" className="text-center font-sans-extrabold text-[20px] tracking-[-0.4px] text-ink">
        Chưa có chuyến đi nào
      </Text>
      <Text className="max-w-[290px] text-center font-sans text-[15px] leading-[22px] text-muted-foreground">
        Tạo chuyến đầu tiên rồi rủ bạn bè vào cùng lên kế hoạch, hoặc xem thử một chuyến đi mẫu.
      </Text>
      <View className="mt-1 gap-2.5 self-stretch">
        <Button label="Tạo chuyến đi" icon={Plus} onPress={() => router.push("/create-trip")} />
        <Button label="Xem chuyến đi mẫu" variant="secondary" icon={Compass} onPress={() => router.push("/demo-trip")} />
      </View>
    </View>
  );
}

export default function MyTripsScreen() {
  const api = useApi();
  const { colors } = useTheme();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<TripSort>("default");
  const [view, setView] = useState<"card" | "row">("card");
  const [sorting, setSorting] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const generation = useRef(0);
  const resource = useResource(
    useCallback(
      (signal: AbortSignal) => {
        generation.current++;
        return api.trips.list(undefined, undefined, signal);
      },
      [api],
    ),
  );
  const [more, setMore] = useState(false);
  const [moreError, setMoreError] = useState<string>();
  const locked = useRef(false);

  async function loadMore() {
    if (!resource.data?.next_cursor || locked.current || resource.loading) return;
    locked.current = true;
    setMore(true);
    setMoreError(undefined);
    const requested = generation.current;
    try {
      const page = await api.trips.list(undefined, resource.data.next_cursor);
      if (generation.current === requested)
        resource.setData((old) =>
          old ? { items: [...old.items, ...page.items.filter((item) => !old.items.some((existing) => existing.id === item.id))], next_cursor: page.next_cursor } : page,
        );
    } catch (cause) {
      if (generation.current === requested) setMoreError(errorMessage(cause));
    } finally {
      locked.current = false;
      setMore(false);
    }
  }

  const searching = query.trim().length > 0;
  const nextCursor = resource.data?.next_cursor;
  const latestLoadMore = useRef(loadMore);
  useEffect(() => {
    latestLoadMore.current = loadMore;
  });
  // A search covers every trip: keep fetching the remaining pages (debounced while typing).
  useEffect(() => {
    if (!searching || !nextCursor || resource.loading || moreError) return;
    const timer = setTimeout(() => void latestLoadMore.current(), 400);
    return () => clearTimeout(timer);
  }, [searching, nextCursor, resource.loading, moreError]);

  const items = resource.data?.items ?? [];
  const plus = nextCursor ? "+" : "";
  const active = items.filter((trip) => trip.lifecycle !== "ARCHIVED");
  const archived = queryTrips(items.filter((trip) => trip.lifecycle === "ARCHIVED"), "ALL", query, sort);
  const visible = queryTrips(active, filter, query, sort);
  const count = (value: Filter) => (value === "ALL" ? active.length : active.filter((trip) => trip.lifecycle === value).length);
  const ahead = active.filter((trip) => trip.lifecycle === "UPCOMING" || trip.lifecycle === "ONGOING").length;
  const renderTrip = (trip: Trip) => (view === "card" ? <TripCard key={trip.id} trip={trip} /> : <TripRow key={trip.id} trip={trip} />);

  return (
    <Screen
      gap={14}
      bottomInset={TAB_BAR_SPACE}
      refreshing={resource.loading && !!resource.data}
      onRefresh={() => {
        setMoreError(undefined);
        void resource.reload();
      }}
    >
      <View className="flex-row items-end gap-3">
        <View className="flex-1 gap-1">
          <Text accessibilityRole="header" className="font-sans-extrabold text-[26px] leading-[30px] tracking-[-0.8px] text-ink">
            Chuyến đi
          </Text>
          {resource.data && (
            <Text className="font-sans text-[13px] text-muted-foreground">
              {active.length}
              {plus} chuyến · {ahead}
              {plus} sắp tới
            </Text>
          )}
        </View>
        <ViewToggle value={view} onChange={setView} />
      </View>

      <TextField
        label="Tìm chuyến đi"
        icon={Search}
        placeholder="Tìm chuyến đi, điểm đến…"
        value={query}
        onChangeText={setQuery}
        maxLength={200}
        returnKeyType="search"
        hideLabel
        right={
          <>
            {searching && (
              <Pressable accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm" hitSlop={10} onPress={() => setQuery("")}>
                <X size={18} color={colors.mutedForeground} />
              </Pressable>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel="Sắp xếp chuyến đi" hitSlop={10} onPress={() => setSorting(true)}>
              <ArrowDownUp size={18} color={sort === "default" ? colors.mutedForeground : colors.primary} />
            </Pressable>
          </>
        }
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5 grow-0" contentContainerClassName="gap-2 px-5">
        {FILTERS.map(({ value, label }) => (
          <Chip key={value} label={label} selected={filter === value} count={resource.data ? `${count(value)}${plus}` : undefined} onPress={() => setFilter(value)} />
        ))}
      </ScrollView>

      <ResourceState loading={resource.loading} error={resource.error} hasData={!!resource.data} onRetry={() => void resource.reload()} />

      {resource.data && !items.length && <EmptyTrips />}

      {resource.data && items.length > 0 && (
        <>
          {searching && (
            <Text className="font-sans text-[13px] text-muted-foreground">
              {visible.length + archived.length}
              {plus} kết quả{nextCursor ? " · đang tìm thêm…" : ""}
            </Text>
          )}
          {visible.map(renderTrip)}
          {!visible.length && (
            <View className="items-center gap-2 rounded-xl border-2 border-dashed border-border px-6 py-8">
              <Wolfi pose="surprised" size={110} />
              <Text className="text-center font-sans-semibold text-[15px] text-ink">Không có chuyến phù hợp</Text>
              <Text className="text-center font-sans text-[13px] text-muted-foreground">Thử đổi từ khóa hoặc bộ lọc.</Text>
            </View>
          )}

          {moreError && (
            <Callout icon={CircleAlert} tone="danger" live>
              {moreError}
            </Callout>
          )}
          {nextCursor && (!searching || moreError) && (
            <Button label="Xem thêm chuyến đi" variant="outline" size="md" loading={more} onPress={() => void loadMore()} />
          )}

          {!searching && filter === "ALL" && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tạo chuyến đi mới"
              onPress={() => router.push("/create-trip")}
              className="items-center gap-2.5 rounded-xl border-2 border-dashed border-border p-7 active:opacity-80"
            >
              <View className="h-[52px] w-[52px] items-center justify-center rounded-full bg-primary-soft">
                <Plus size={24} color={colors.primary} />
              </View>
              <Text className="font-sans-bold text-[15px] text-primary">Tạo chuyến đi mới</Text>
            </Pressable>
          )}

          {archived.length > 0 && filter === "ALL" && (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showArchived }}
                onPress={() => setShowArchived(!showArchived)}
                className="h-11 flex-row items-center gap-2 px-1"
              >
                <Archive size={18} color={colors.mutedForeground} />
                <Text className="flex-1 font-sans-bold text-[14px] text-muted-foreground">
                  Đã lưu trữ ({archived.length}
                  {plus})
                </Text>
                {showArchived ? <ChevronUp size={18} color={colors.mutedForeground} /> : <ChevronDown size={18} color={colors.mutedForeground} />}
              </Pressable>
              {showArchived && archived.map((trip) => <TripRow key={trip.id} trip={trip} />)}
            </>
          )}
        </>
      )}

      <Sheet open={sorting} onClose={() => setSorting(false)} title="Sắp xếp chuyến đi">
        <View accessibilityRole="radiogroup" className="gap-2">
          {SORTS.map(({ value, label }) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: sort === value }}
              onPress={() => {
                setSort(value);
                setSorting(false);
              }}
              className={cn("min-h-12 flex-row items-center rounded-lg border px-4", sort === value ? "border-primary bg-primary-soft" : "border-border bg-surface")}
            >
              <Text className={cn("flex-1 font-sans-semibold text-[15px]", sort === value ? "text-primary-soft-foreground" : "text-foreground")}>{label}</Text>
              {sort === value && <Check size={18} color={colors.primary} />}
            </Pressable>
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
