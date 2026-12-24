import { Handshake, Plane, Smartphone, type LucideIcon } from "lucide-react-native";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { Bell, Briefcase, CalendarDays, CircleAlert, Mail, PiggyBank, Ticket } from "@/shared/ui/brand-lucide";
import { useSession } from "@/features/auth/session/session-provider";
import { errorMessage } from "@/shared/api/errors";
import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { Button, Callout, Card, IconTile, ListGroup, ListRow, ResourceState, Screen, Switch, Text, toast, TopBar, type Tone } from "@/shared/ui";
import { notificationGroups, type GroupOverride, type NotificationGroup, type NotificationPreferences } from "./api";
import { pushSupported, registerPushDevice, type PushStatus } from "./push";

const GROUPS: Record<NotificationGroup, { label: string; hint: string; icon: LucideIcon; tone: Tone }> = {
  INVITATION: { label: "Lời mời chuyến đi", hint: "Khi ai đó mời bạn hoặc phản hồi lời mời", icon: Ticket, tone: "sun" },
  PLAN: { label: "Lịch trình", hint: "Hoạt động mới, đổi giờ và nhắc lịch", icon: CalendarDays, tone: "primary" },
  PACKING: { label: "Hành lý", hint: "Món được giao cho bạn và nhắc chuẩn bị", icon: Briefcase, tone: "accent" },
  CONTRIBUTION: { label: "Đóng góp quỹ", hint: "Yêu cầu góp, xác nhận đã nhận", icon: PiggyBank, tone: "success" },
  CLOSURE: { label: "Chốt quỹ", hint: "Quyết toán và hoàn tiền cuối chuyến", icon: Handshake, tone: "info" },
  PRICE: { label: "Theo dõi giá vé", hint: "Giá xuống dưới ngưỡng bạn đặt", icon: Plane, tone: "warning" },
};

const PUSH_MESSAGES: Partial<Record<PushStatus, { tone: "success" | "danger"; text: string }>> = {
  registered: { tone: "success", text: "Đã đăng ký máy này để nhận thông báo đẩy." },
  denied: { tone: "danger", text: "Bạn chưa cho phép thông báo. Mở Cài đặt của điện thoại → Wolfari → Thông báo để bật." },
  error: { tone: "danger", text: "Chưa đăng ký được thông báo đẩy. Kiểm tra kết nối rồi thử lại." },
};

export default function NotificationPreferencesScreen() {
  const api = useApi();
  const { profile, getSessionSnapshot } = useSession();
  const [push, setPush] = useState<PushStatus>();
  const resource = useResource(useCallback((signal: AbortSignal) => api.notifications.preferences(signal), [api]));
  // Local edits belong to the server snapshot they started from; a fresh load replaces them.
  const [edit, setEdit] = useState<{ base: NotificationPreferences | undefined; value: NotificationPreferences }>();
  const draft = edit && edit.base === resource.data ? edit.value : resource.data;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const dirty = !!edit && edit.base === resource.data;

  const change = (patch: Partial<NotificationPreferences>) => {
    if (draft) setEdit({ base: resource.data, value: { ...draft, ...patch } });
  };
  const groupOn = (group: NotificationGroup, channel: keyof GroupOverride) => draft?.group_overrides[group]?.[channel] ?? true;
  // Store only "off" overrides; an empty group object is rejected by the backend.
  function setGroup(group: NotificationGroup, channel: keyof GroupOverride, on: boolean) {
    if (!draft) return;
    const overrides = { ...draft.group_overrides };
    const rest: GroupOverride = { ...overrides[group] };
    if (on) delete rest[channel];
    else rest[channel] = false;
    if (Object.keys(rest).length) overrides[group] = rest;
    else delete overrides[group];
    change({ group_overrides: overrides });
  }
  async function enablePush() {
    if (!profile?.id) return;
    const status = await registerPushDevice(api.notifications, profile.id, true, () => getSessionSnapshot().profile?.id === profile.id);
    setPush(status);
    if (status === "registered" && draft && !draft.push_enabled) change({ push_enabled: true });
  }
  async function save() {
    if (!draft || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const next = await api.notifications.updatePreferences(draft);
      resource.setData(next);
      setEdit(undefined);
      toast.success("Đã lưu cài đặt thông báo.");
    } catch (cause) {
      setError(errorMessage(cause));
      await resource.reload();
    } finally {
      setBusy(false);
    }
  }

  const pushMessage = push && PUSH_MESSAGES[push];

  return (
    <Screen
      gap={18}
      refreshing={resource.loading && !!resource.data}
      onRefresh={() => void resource.reload()}
      footer={draft ? <Button label={dirty ? "Lưu cài đặt" : "Đã lưu"} block loading={busy} disabled={!dirty} onPress={() => void save()} /> : undefined}
    >
      <TopBar title="Cài đặt thông báo" />
      <Text tone="muted">Chọn loại thông báo bạn muốn nhận qua thông báo đẩy và email. Mục Thông báo trong app luôn có đủ cập nhật.</Text>
      <ResourceState loading={resource.loading} error={resource.error} hasData={!!resource.data} onRetry={() => void resource.reload()} />
      {error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {error}
        </Callout>
      )}
      {draft && (
        <>
          <ListGroup title="Kênh nhận">
            <ListRow
              icon={Smartphone}
              tone="primary"
              title="Thông báo đẩy"
              subtitle="Trên điện thoại này"
              right={<Switch label="Thông báo đẩy" value={draft.push_enabled} disabled={busy} onValueChange={(value) => change({ push_enabled: value })} />}
            />
            <ListRow
              icon={Mail}
              tone="accent"
              title="Email"
              subtitle={profile?.email}
              right={<Switch label="Thông báo qua email" value={draft.email_enabled} disabled={busy} onValueChange={(value) => change({ email_enabled: value })} />}
            />
          </ListGroup>

          {pushSupported() ? (
            <Button label="Cho phép thông báo trên máy này" variant="secondary" icon={Bell} disabled={busy} onPress={() => void enablePush()} />
          ) : (
            <Callout icon={Bell} tone="info">
              Phiên bản đang dùng chưa hỗ trợ thông báo đẩy. Bạn vẫn xem được các cập nhật trong hộp thông báo.
            </Callout>
          )}
          {pushMessage && (
            <Callout icon={pushMessage.tone === "success" ? Bell : CircleAlert} tone={pushMessage.tone} live>
              {pushMessage.text}
            </Callout>
          )}

          <Text size="xs" weight="bold" tone="muted" className="px-1 uppercase tracking-[1.3px]">
            Theo loại
          </Text>
          {notificationGroups.map((group) => {
            const look = GROUPS[group];
            return (
              <Card key={group} className="gap-3 p-4">
                <View className="flex-row items-center gap-3">
                  <IconTile icon={look.icon} tone={look.tone} />
                  <View className="min-w-0 flex-1">
                    <Text weight="bold">{look.label}</Text>
                    <Text size="sm" tone="muted">
                      {look.hint}
                    </Text>
                  </View>
                </View>
                <View className="flex-row gap-3">
                  <ChannelToggle label="Đẩy" a11y={`${look.label}: thông báo đẩy`} value={draft.push_enabled && groupOn(group, "push")} disabled={busy || !draft.push_enabled} onChange={(value) => setGroup(group, "push", value)} />
                  <ChannelToggle label="Email" a11y={`${look.label}: email`} value={draft.email_enabled && groupOn(group, "email")} disabled={busy || !draft.email_enabled} onChange={(value) => setGroup(group, "email", value)} />
                </View>
              </Card>
            );
          })}
        </>
      )}
    </Screen>
  );
}

function ChannelToggle({ label, a11y, value, disabled, onChange }: { label: string; a11y: string; value: boolean; disabled?: boolean; onChange(value: boolean): void }) {
  return (
    <View className="flex-1 flex-row items-center justify-between rounded-lg bg-surface-muted px-3 py-1.5">
      <Text size="sm" weight="semibold" tone={disabled ? "muted" : undefined}>
        {label}
      </Text>
      <Switch label={a11y} value={value} disabled={disabled} onValueChange={onChange} />
    </View>
  );
}
