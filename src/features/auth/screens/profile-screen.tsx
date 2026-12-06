import Constants from "expo-constants";
import { router } from "expo-router";
import { Bell, Camera, CircleAlert, Compass, KeyRound, LogOut, Mail, MonitorSmartphone, Moon, ShieldCheck, Smartphone, Sun, Ticket, UserRound, type LucideIcon } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { unregisterPushDevice } from "@/features/notifications/push";
import { TAB_BAR_SPACE } from "@/features/shell/tab-bar";
import { collectPages } from "@/features/trips/api/pagination";
import { pendingInvitation } from "@/features/trips/pending-invitation";
import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme, type ThemePreference } from "@/shared/theme/theme-provider";
import { Badge, Button, Callout, ListGroup, ListRow, Screen, Sheet } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import { ProfileAvatar } from "../components/profile-avatar";
import { useSession } from "../session/session-provider";

const THEMES: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "Sáng", icon: Sun },
  { value: "dark", label: "Tối", icon: Moon },
  { value: "system", label: "Theo máy", icon: Smartphone },
];

function ThemePicker() {
  const { preference, setPreference, colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Giao diện" className="flex-row gap-2 px-4 pb-4 pt-1">
      {THEMES.map(({ value, label, icon: Glyph }) => {
        const on = preference === value;
        return (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: on }}
            onPress={() => setPreference(value)}
            className={cn("h-16 flex-1 items-center justify-center gap-1 rounded-lg", on ? "border-2 border-primary bg-primary-soft" : "border border-border bg-surface")}
          >
            <Glyph size={18} color={on ? colors.primarySoftForeground : colors.foreground} />
            <Text className={cn("font-sans-semibold text-[13px]", on ? "text-primary-soft-foreground" : "text-foreground")}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function ProfileScreen() {
  const { profile, signOut } = useSession();
  const { colors } = useTheme();
  const api = useApi();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const unread = useResource(
    useCallback(async (signal: AbortSignal) => {
      const page = await api.notifications.list({ unread: true, limit: 50, signal });
      return page.items.filter((item) => item.status !== "CANCELLED" && !item.read_at).length;
    }, [api]),
    !!profile,
  );
  const sessions = useResource(
    useCallback(
      (signal: AbortSignal) =>
        collectPages<{ id: string }>((cursor) => api.request(`/me/sessions?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { signal }), signal),
      [api],
    ),
    !!profile,
  );
  const verified = !!profile?.email_verified_at;

  async function logout() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      pendingInvitation.set(undefined);
      if (profile?.id) await unregisterPushDevice(api.notifications, profile.id);
      await signOut();
      setConfirm(false);
      router.replace("/");
    } catch {
      setError("Chưa xác nhận được đăng xuất. Kiểm tra kết nối rồi thử lại; phiên trên máy chủ có thể vẫn còn hiệu lực.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      gap={18}
      bottomInset={TAB_BAR_SPACE}
      refreshing={(unread.loading || sessions.loading) && !!unread.data}
      onRefresh={() => {
        void unread.reload();
        void sessions.reload();
      }}
    >
      <Text accessibilityRole="header" className="font-sans-extrabold text-[28px] leading-[32px] tracking-[-0.8px] text-ink">
        Tài khoản
      </Text>

      <View className="flex-row items-center gap-4 rounded-xl bg-surface-muted p-[18px]">
        <Pressable accessibilityRole="button" accessibilityLabel="Đổi ảnh đại diện và thông tin cá nhân" onPress={() => router.push("/edit-profile")}>
          <View className="rounded-full border-4 border-primary-soft">
            <ProfileAvatar profile={profile} size={76} ring={false} />
          </View>
          <View className="absolute -bottom-1 -right-1 h-[34px] w-[34px] items-center justify-center rounded-full border-4 border-surface-muted bg-primary">
            <Camera size={14} color={colors.primaryForeground} />
          </View>
        </Pressable>
        <View className="flex-1 gap-1">
          <Text numberOfLines={2} className="font-sans-extrabold text-[20px] tracking-[-0.4px] text-ink">
            {profile?.full_name}
          </Text>
          <Text numberOfLines={1} className="font-sans text-[13px] text-muted-foreground">
            {profile?.email}
          </Text>
          {verified ? (
            <Badge label="Đã xác minh" tone="success" icon={ShieldCheck} />
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Chưa xác minh email, xác minh ngay" onPress={() => router.push("/verify-email")} className="self-start">
              <Badge label="Chưa xác minh email" tone="warning" icon={CircleAlert} />
            </Pressable>
          )}
        </View>
      </View>

      <ListGroup title="Tài khoản">
        <ListRow icon={UserRound} tone="primary" title="Thông tin cá nhân" subtitle="Tên hiển thị, ảnh đại diện" onPress={() => router.push("/edit-profile")} />
        {!verified && <ListRow icon={Mail} tone="warning" title="Xác minh email" subtitle="Cần để nhận lời mời và khôi phục mật khẩu" onPress={() => router.push("/verify-email")} />}
        <ListRow icon={KeyRound} tone="sun" title="Đổi mật khẩu" onPress={() => router.push("/change-password")} />
        <ListRow
          icon={MonitorSmartphone}
          tone="info"
          title="Phiên đăng nhập"
          value={sessions.data ? `${sessions.data.length} thiết bị` : undefined}
          onPress={() => router.push("/sessions")}
        />
      </ListGroup>

      <ListGroup title="Thông báo & lời mời">
        <ListRow icon={Bell} tone="primary" title="Hộp thông báo" badge={unread.data ?? 0} onPress={() => router.navigate("/(tabs)/notifications")} />
        <ListRow icon={ShieldCheck} tone="accent" title="Cài đặt thông báo" subtitle="Đẩy và email theo từng loại" onPress={() => router.push("/notification-settings")} />
        <ListRow icon={Ticket} tone="sun" title="Tham gia bằng mã mời" subtitle="Nhập mã 8 ký tự hoặc mở lời mời" onPress={() => router.push("/invitation")} />
      </ListGroup>

      <View className="gap-2">
        <Text accessibilityRole="header" className="px-1 font-sans-extrabold text-[11px] uppercase tracking-[1.3px] text-muted-foreground">
          Giao diện
        </Text>
        <View className="overflow-hidden rounded-xl border border-border bg-surface">
          <ListRow icon={Sun} tone="sun" title="Chủ đề" subtitle="Đổi ngay trên máy này" />
          <ThemePicker />
        </View>
      </View>

      <ListGroup title="Khác" footer={`Wolfari ${Constants.expoConfig?.version ?? "1.0.0"} · Cùng nhau, đi xa hơn.`}>
        <ListRow icon={Compass} tone="accent" title="Xem chuyến đi mẫu" subtitle="Thử mọi tính năng với dữ liệu minh họa" onPress={() => router.push("/demo-trip")} />
        <ListRow
          icon={LogOut}
          title="Đăng xuất"
          danger
          onPress={() => {
            setError(undefined);
            setConfirm(true);
          }}
        />
      </ListGroup>

      <Sheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Đăng xuất khỏi Wolfari?"
        description="Bạn có thể đăng nhập lại bất cứ lúc nào. Thiết bị này sẽ ngừng nhận thông báo đẩy."
        footer={
          <>
            <Button label="Đăng xuất" variant="danger" icon={LogOut} loading={busy} onPress={() => void logout()} />
            <Button label="Ở lại" variant="ghost" disabled={busy} onPress={() => setConfirm(false)} />
          </>
        }
      >
        {error ? (
          <Callout icon={CircleAlert} tone="danger" live>
            {error}
          </Callout>
        ) : (
          <View />
        )}
      </Sheet>
    </Screen>
  );
}
