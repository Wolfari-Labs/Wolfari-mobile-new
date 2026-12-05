import { router } from "expo-router";
import { Backpack, Bell, CalendarDays, CheckCheck, CircleAlert, CircleCheck, Plane, Settings2, Ticket, Wallet } from "lucide-react-native";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { useSession } from "@/features/auth/session/session-provider";
import { TAB_BAR_SPACE } from "@/features/shell/tab-bar";
import { errorMessage } from "@/shared/api/errors";
import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button, Callout, Chip, IconButton, IconTile, ResourceState, Screen, Wolfi } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import type { AppNotification } from "./api";
import { markAllNotificationsRead } from "./inbox";
import { notificationGroup, notificationLook, notificationTime } from "./notification-display";
import { openNotification } from "./open-notification";

const ICONS = { ticket: Ticket, backpack: Backpack, plane: Plane, wallet: Wallet, calendar: CalendarDays, bell: Bell };
const GROUPS = ["Hôm nay", "Tuần này", "Trước đó"] as const;

type Filter = "all" | "unread";

export default function NotificationsScreen() {
  const { profile } = useSession();
  const [filter, setFilter] = useState<Filter>("all");
  return <Inbox key={`${profile?.id}:${filter}`} filter={filter} setFilter={setFilter} />;
}

function Row({ item, disabled, onPress }: { item: AppNotification; disabled: boolean; onPress: () => void }) {
  const { icon, tone } = notificationLook(item.type);
  const unread = !item.read_at;
  const body = item.type === "TRIP_INVITATION" ? "Mở để xem lời mời đang chờ và trả lời." : item.body;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[item.title, body, notificationTime(item.created_at), unread ? "chưa đọc" : undefined].filter(Boolean).join(", ")}
      disabled={disabled}
      onPress={onPress}
      className={cn("flex-row gap-3 px-4 py-3.5 active:bg-surface-muted", unread && "bg-primary-soft/45")}
    >
      <IconTile icon={ICONS[icon]} tone={tone} size={40} round />
      <View className="flex-1 gap-1">
        <Text className="font-sans-bold text-[14px] leading-[20px] text-foreground">{item.title}</Text>
        {!!body && <Text className="font-sans text-[14px] leading-[20px] text-foreground">{body}</Text>}
        <Text className="font-sans text-[12px] text-muted-foreground">{notificationTime(item.created_at)}</Text>
      </View>
      {unread && <View className="mt-1.5 h-2 w-2 rounded-full bg-primary" />}
    </Pressable>
  );
}

function Inbox({ filter, setFilter }: { filter: Filter; setFilter: (value: Filter) => void }) {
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
  const unreadCount = unread.data?.items.filter((item) => item.status !== "CANCELLED" && !item.read_at).length;
  const unreadLabel = unreadCount === undefined ? undefined : `${unreadCount}${unread.data?.next_cursor ? "+" : ""}`;
  const items = (resource.data?.items ?? []).filter((item) => item.status !== "CANCELLED");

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
    if (!item.read_at) {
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

  async function readAll() {
    if (reading.current) return;
    const controller = new AbortController();
    reading.current = controller;
    setBusy(true);
    setError(undefined);
    setSuccess(undefined);
    try {
      await markAllNotificationsRead(api.notifications, controller.signal);
      if (!controller.signal.aborted) setSuccess("Đã đánh dấu các thông báo là đã đọc.");
    } catch (cause) {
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
    <Screen
      gap={14}
      bottomInset={TAB_BAR_SPACE}
      refreshing={resource.loading && !!resource.data}
      onRefresh={() => {
        void resource.reload();
        void unread.reload();
      }}
    >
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

      <View className="flex-row gap-2">
        <Chip label="Tất cả" selected={filter === "all"} onPress={() => setFilter("all")} />
        <Chip label="Chưa đọc" selected={filter === "unread"} count={unreadCount ? unreadLabel : undefined} onPress={() => setFilter("unread")} />
      </View>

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

      {resource.data && !items.length && (
        <View className="items-center gap-2.5 rounded-xl border-2 border-dashed border-border px-6 py-9">
          <Wolfi pose="sleep" size={130} />
          <Text accessibilityRole="header" className="text-center font-sans-extrabold text-[20px] tracking-[-0.4px] text-ink">
            {filter === "unread" ? "Đã đọc hết" : "Chưa có thông báo"}
          </Text>
          <Text className="max-w-[290px] text-center font-sans text-[15px] leading-[22px] text-muted-foreground">
            Lời mời và cập nhật từ nhóm sẽ xuất hiện ở đây.
          </Text>
        </View>
      )}

      {GROUPS.map((group) => {
        const rows = items.filter((item) => notificationGroup(item.created_at) === group);
        if (!rows.length) return null;
        return (
          <View key={group} className="gap-2">
            <Text accessibilityRole="header" className="px-1 font-sans-extrabold text-[11px] uppercase tracking-[1.3px] text-muted-foreground">
              {group}
            </Text>
            <View className="overflow-hidden rounded-card border border-border bg-surface">
              {rows.map((item, index) => (
                <Fragment key={item.id}>
                  {index > 0 && <View className="h-px bg-border" />}
                  <Row item={item} disabled={busy} onPress={() => void open(item)} />
                </Fragment>
              ))}
            </View>
          </View>
        );
      })}

      {!!resource.data?.next_cursor && (
        <Button label="Xem thêm" variant="outline" size="md" block={false} className="self-center" loading={more} disabled={busy} onPress={() => void loadMore()} />
      )}
    </Screen>
  );
}
