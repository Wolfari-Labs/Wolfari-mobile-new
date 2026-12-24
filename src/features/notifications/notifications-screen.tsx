import { router } from "expo-router";
import { CheckCheck } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CircleAlert, CircleCheck, Settings2 } from "@/shared/ui/brand-lucide";
import { useSession } from "@/features/auth/session/session-provider";
import { TAB_BAR_SPACE } from "@/features/shell/tab-bar";
import { errorMessage } from "@/shared/api/errors";
import { useApi } from "@/shared/api/use-api";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button, Callout, Chip, EmptyState, FlyIn, IconButton, ResourceState, Screen, toast, useTabArrival } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import type { AppNotification } from "./api";
import { useHiddenNotifications } from "./hidden-notifications";
import { markAllNotificationsRead } from "./inbox";
import { notificationGroup } from "./notification-display";
import { NotificationRow } from "./notification-row";
import { openNotification } from "./open-notification";
import type { Route } from "./read-all-flight";
import { ReadingPlane } from "./reading-plane";

const GROUPS = ["Hôm nay", "Tuần này", "Trước đó"] as const;

type Filter = "all" | "unread";

export default function NotificationsScreen() {
  const { profile } = useSession();
  const [filter, setFilter] = useState<Filter>("all");
  return <Inbox key={`${profile?.id}:${filter}`} userId={profile?.id} filter={filter} setFilter={setFilter} />;
}

type Flight = { route: Route; rows: { id: string; middle: number }[]; done: () => void };

function Inbox({ userId, filter, setFilter }: { userId?: string; filter: Filter; setFilter: (value: Filter) => void }) {
  const api = useApi();
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<string>();
  const [error, setError] = useState<string>();
  const [more, setMore] = useState(false);
  const reading = useRef<AbortController | null>(null);
  useEffect(() => () => reading.current?.abort(), []);

  const resource = useResource(
    useCallback((signal: AbortSignal) => api.notifications.list({ unread: filter === "unread" ? true : undefined, signal }), [api, filter]),
  );
  const unread = useResource(useCallback((signal: AbortSignal) => api.notifications.list({ unread: true, limit: 50, signal }), [api]));
  const { hidden, hide, show } = useHiddenNotifications(userId);
  /** Marked here before the server's list says so. */
  const [read, setRead] = useState<ReadonlySet<string>>(new Set());
  const markSeen = (ids: string[], seen = true) =>
    setRead((old) => {
      const next = new Set(old);
      ids.forEach((id) => (seen ? next.add(id) : next.delete(id)));
      return next;
    });
  const [returning, setReturning] = useState<string>();
  const [flight, setFlight] = useState<Flight>();
  const page = useRef<ComponentRef<typeof View>>(null);
  const rowViews = useRef(new Map<string, ComponentRef<typeof View>>());
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useAccessibilityPreferences();
  const isUnread = (item: AppNotification) => !item.read_at && !read.has(item.id);
  const unreadCount = unread.data?.items.filter((item) => item.status !== "CANCELLED" && isUnread(item)).length;
  const unreadLabel = unreadCount === undefined ? undefined : `${unreadCount}${unread.data?.next_cursor ? "+" : ""}`;
  const items = (resource.data?.items ?? []).filter((item) => item.status !== "CANCELLED" && !hidden?.includes(item.id));
  const ready = !!resource.data && !!hidden;
  const arrival = useTabArrival(2, ready);

  async function loadMore() {
    const cursor = resource.data?.next_cursor;
    if (!cursor || more) return;
    setMore(true);
    setError(undefined);
    try {
      const page = await api.notifications.list({ cursor, unread: filter === "unread" ? true : undefined });
      resource.setData((old) =>
        old ? { items: [...old.items, ...page.items.filter((item) => !old.items.some((existing) => existing.id === item.id))], next_cursor: page.next_cursor } : page,
      );
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setMore(false);
    }
  }

  async function open(item: AppNotification) {
    setError(undefined);
    if (isUnread(item)) {
      try {
        await api.notifications.markRead(item.id);
      } catch (cause) {
        setError(errorMessage(cause));
      }
    }
    openNotification({ type: item.type, trip_id: item.trip_id });
    void resource.reload();
    void unread.reload();
  }

  async function markRead(item: AppNotification) {
    if (!isUnread(item)) return true;
    setError(undefined);
    markSeen([item.id]);
    try {
      await api.notifications.markRead(item.id);
      return true;
    } catch (cause) {
      markSeen([item.id], false);
      setError(errorMessage(cause));
      return false;
    }
  }

  /** The server keeps every notification; a hidden one is read there and gone from this device. */
  function sweepAway(item: AppNotification) {
    setReturning(undefined);
    hide(item.id);
    void markRead(item);
    toast.pill("Đã ẩn trên máy này", {
      action: {
        label: "Hoàn tác",
        onPress: () => {
          setReturning(item.id);
          show(item.id);
        },
      },
    });
  }

  /** Sends the plane down the rows on screen; resolves when it has left. */
  async function flyOverRows() {
    const measure = (view: ComponentRef<typeof View>) =>
      new Promise<{ y: number; height: number }>((resolve) => view.measureInWindow((_x, y, _width, size) => resolve({ y, height: size })));
    if (reduceMotion || !page.current) return;
    const base = await measure(page.current);
    const floor = height - TAB_BAR_SPACE - insets.bottom;
    const rows = (await Promise.all([...rowViews.current].map(async ([id, view]) => ({ id, ...(await measure(view)) }))))
      .filter((row) => row.y + row.height / 2 > insets.top && row.y + row.height / 2 < floor)
      .sort((a, b) => a.y - b.y);
    const first = rows[0], last = rows.at(-1);
    if (!first || !last) return;
    const route = { top: Math.max(insets.top + 16, first.y - 10) - base.y, bottom: Math.min(floor, last.y + last.height + 20) - base.y, width };
    await new Promise<void>((done) => setFlight({ route, rows: rows.map((row) => ({ id: row.id, middle: row.y + row.height / 2 - base.y })), done }));
    setFlight(undefined);
  }

  async function readAll() {
    if (reading.current) return;
    const controller = new AbortController();
    reading.current = controller;
    setBusy(true);
    setError(undefined);
    setSuccess(undefined);
    try {
      const flown = flyOverRows();
      const marked = markAllNotificationsRead(api.notifications, controller.signal);
      await Promise.all([marked, flown]);
      markSeen(items.map((item) => item.id));
      if (!controller.signal.aborted) setSuccess("Đã đánh dấu các thông báo là đã đọc.");
    } catch (cause) {
      setFlight(undefined);
      setRead(new Set());
      if (!controller.signal.aborted) setError(errorMessage(cause));
    } finally {
      reading.current = null;
      if (!controller.signal.aborted) {
        setBusy(false);
        await Promise.all([resource.reload(), unread.reload()]);
      }
    }
  }

  return (
    <View ref={page} collapsable={false} className="flex-1">
      <Screen
        gap={14}
        bottomInset={TAB_BAR_SPACE}
        arrival={arrival}
        refreshing={resource.loading && !!resource.data}
        onRefresh={() => {
          void resource.reload();
          void unread.reload();
        }}
      >
        <FlyIn>
          <View className="flex-row items-end gap-3">
            <View className="flex-1 gap-1">
              <Text accessibilityRole="header" className="font-sans-extrabold text-[28px] leading-[32px] tracking-[-0.8px] text-ink">
                Thông báo
              </Text>
              {unreadLabel !== undefined && (
                <Text className="font-sans text-[13px] text-muted-foreground">
                  {unreadCount ? `${unreadLabel} thông báo chưa đọc` : "Bạn đã đọc hết"}
                </Text>
              )}
            </View>
            {!!unreadCount && (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void readAll()}
                className={cn("h-9 flex-row items-center gap-1.5 rounded-full px-3 active:bg-primary-soft", busy && "opacity-50")}
              >
                <CheckCheck size={16} color={colors.primary} />
                <Text className="font-sans-semibold text-[14px] text-primary">Đọc hết</Text>
              </Pressable>
            )}
            <IconButton icon={Settings2} label="Cài đặt thông báo" size={40} onPress={() => router.push("/notification-settings")} />
          </View>
        </FlyIn>

        <FlyIn>
          <View className="flex-row gap-2">
            <Chip label="Tất cả" selected={filter === "all"} onPress={() => setFilter("all")} />
            <Chip label="Chưa đọc" selected={filter === "unread"} count={unreadCount ? unreadLabel : undefined} onPress={() => setFilter("unread")} />
          </View>
        </FlyIn>

        {error && (
          <Callout icon={CircleAlert} tone="danger" live>
            {error}
          </Callout>
        )}
        {success && (
          <Callout icon={CircleCheck} tone="success" live>
            {success}
          </Callout>
        )}
        <ResourceState loading={resource.loading} error={resource.error} hasData={!!resource.data} onRetry={() => void resource.reload()} />

        {ready && !items.length && (
          <FlyIn late>
            <EmptyState
              scene="quiet"
              title={filter === "unread" ? "Bạn đã đọc hết rồi" : "Chưa có thông báo"}
              body={filter === "unread" ? "Khi chuyến đi có tin mới, Wolfari sẽ báo bạn ngay." : "Lời mời và cập nhật từ nhóm sẽ xuất hiện ở đây."}
            />
          </FlyIn>
        )}

        {ready && GROUPS.map((group) => {
          const rows = items.filter((item) => notificationGroup(item.created_at) === group);
          if (!rows.length) return null;
          return (
            <FlyIn key={group} late>
              <View className="gap-2">
                <Text accessibilityRole="header" className="px-1 font-sans-extrabold text-[11px] uppercase tracking-[1.3px] text-muted-foreground">
                  {group}
                </Text>
                <View className="-mb-2">
                  {rows.map((item) => (
                    <NotificationRow
                      key={item.id}
                      item={item}
                      unread={isUnread(item)}
                      disabled={busy}
                      returning={returning === item.id}
                      rowRef={(view) => {
                        if (view) rowViews.current.set(item.id, view);
                        else rowViews.current.delete(item.id);
                      }}
                      onPress={() => void open(item)}
                      onRead={() => void markRead(item)}
                      onHide={() => sweepAway(item)}
                    />
                  ))}
                </View>
              </View>
            </FlyIn>
          );
        })}

        {!!resource.data?.next_cursor && (
          <Button label="Xem thêm" variant="outline" size="md" block={false} className="self-center" loading={more} disabled={busy} onPress={() => void loadMore()} />
        )}
      </Screen>
      {flight && (
        <ReadingPlane
          route={flight.route}
          rows={flight.rows.map((row) => row.middle)}
          onPass={(count) => markSeen(flight.rows.slice(0, count).map((row) => row.id))}
          onDone={flight.done}
        />
      )}
    </View>
  );
}
