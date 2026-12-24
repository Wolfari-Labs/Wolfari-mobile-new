import { MonitorSmartphone, ShieldCheck, Smartphone } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Platform, View } from "react-native";

import { CircleAlert, LogOut } from "@/shared/ui/brand-lucide";
import { collectPages } from "@/features/trips/api/pagination";
import { dateLabel } from "@/features/trips/utils";
import { useApi } from "@/shared/api/use-api";
import { useCommand } from "@/shared/hooks/use-command";
import { useResource } from "@/shared/hooks/use-resource";
import { relativeTime, timeLeft } from "@/shared/relative-time";
import { Badge, Button, Callout, EmptyState, IconTile, ListGroup, ListRow, ResourceState, Screen, Sheet, Text, toast, TopBar } from "@/shared/ui";
import { useSession } from "../session/session-provider";

type DeviceSession = { id: string; created_at: string; last_used_at: string | null; expires_at: string };

const THIS_DEVICE = Platform.OS === "web" ? "Trình duyệt này" : Platform.OS === "ios" ? "Thiết bị iOS này" : "Thiết bị Android này";

/** Where this account is signed in. This device is listed first; others can be signed out one by one or together. */
export default function SessionsScreen() {
  const api = useApi();
  const command = useCommand();
  const { currentSessionId } = useSession();
  const [selected, setSelected] = useState<DeviceSession | "others">();
  const resource = useResource(
    useCallback(
      (signal: AbortSignal) =>
        collectPages<DeviceSession>(
          (cursor) => api.request(`/me/sessions?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { signal }),
          signal,
        ),
      [api],
    ),
  );
  const currentId = currentSessionId();
  const current = resource.data?.find((session) => session.id === currentId);
  const others = (resource.data ?? []).filter((session) => session.id !== currentId);

  async function revoke() {
    if (!selected) return;
    const targets = selected === "others" ? others : [selected];
    const result = await command.run({ revoke: targets.map((item) => item.id) }, async () => {
      for (const target of targets) await api.request(`/me/sessions/${encodeURIComponent(target.id)}`, { method: "DELETE" });
      return true;
    });
    if (result) {
      setSelected(undefined);
      toast.success(targets.length > 1 ? `Đã đăng xuất ${targets.length} thiết bị khác.` : "Đã đăng xuất thiết bị đó.");
    }
    await resource.reload();
  }

  function ask(target: DeviceSession | "others") {
    command.clearError();
    setSelected(target);
  }

  return (
    <Screen gap={18} refreshing={resource.loading && !!resource.data} onRefresh={() => void resource.reload()}>
      <TopBar title="Phiên đăng nhập" />
      <View className="flex-row items-center gap-3.5 rounded-xl bg-surface-muted p-4">
        <IconTile icon={MonitorSmartphone} tone="info" size={44} />
        <View className="min-w-0 flex-1 gap-0.5">
          <Text weight="bold">{resource.data ? `Đang đăng nhập trên ${resource.data.length} thiết bị` : "Kiểm tra nơi đang đăng nhập"}</Text>
          <Text size="sm" tone="muted">
            Thấy thiết bị lạ? Đăng xuất nó rồi đổi mật khẩu.
          </Text>
        </View>
      </View>

      <ResourceState loading={resource.loading} error={resource.error} hasData={!!resource.data} onRetry={() => void resource.reload()} />

      {current && (
        <ListGroup title="Thiết bị này">
          <ListRow
            icon={Smartphone}
            tone="success"
            title={THIS_DEVICE}
            subtitle={`Đăng nhập ${dateLabel(current.created_at)} · Hết hạn ${timeLeft(current.expires_at)}`}
            right={<Badge label="Đang dùng" tone="success" icon={ShieldCheck} />}
          />
        </ListGroup>
      )}

      {others.length > 0 && (
        <ListGroup title={current ? "Thiết bị khác" : "Các phiên"} footer="Đăng xuất từ xa có hiệu lực ngay ở lần thiết bị đó gọi máy chủ.">
          {others.map((session) => (
            <ListRow
              key={session.id}
              icon={MonitorSmartphone}
              tone="neutral"
              title={`Hoạt động ${relativeTime(session.last_used_at ?? session.created_at)}`}
              subtitle={`Đăng nhập ${dateLabel(session.created_at)} · ${timeLeft(session.expires_at)}`}
              right={
                <Button
                  label="Đăng xuất"
                  accessibilityLabel={`Đăng xuất phiên đăng nhập ${dateLabel(session.created_at)}`}
                  variant="ghost"
                  size="sm"
                  onPress={() => ask(session)}
                />
              }
            />
          ))}
        </ListGroup>
      )}

      {current && others.length > 1 && <Button label={`Đăng xuất ${others.length} thiết bị khác`} variant="dangerSoft" icon={LogOut} onPress={() => ask("others")} />}

      {resource.data && !resource.data.length && (
        <EmptyState icon={MonitorSmartphone} title="Không có phiên hoạt động" body="Kéo xuống để tải lại trạng thái mới nhất." />
      )}
      {resource.data && current && !others.length && (
        <Text size="sm" tone="muted" className="text-center">
          Chỉ có thiết bị này đang đăng nhập.
        </Text>
      )}

      <Sheet
        open={!!selected}
        onClose={() => {
          if (!command.busy) setSelected(undefined);
        }}
        title={selected === "others" ? "Đăng xuất các thiết bị khác?" : "Đăng xuất thiết bị này từ xa?"}
        description={
          selected === "others"
            ? `${others.length} thiết bị sẽ mất quyền truy cập và phải đăng nhập lại. Thiết bị bạn đang dùng giữ nguyên.`
            : current
              ? "Thiết bị đó sẽ mất quyền truy cập và phải đăng nhập lại."
              : "Phiên này sẽ mất quyền truy cập. Nếu là phiên bạn đang dùng, bạn sẽ cần đăng nhập lại."
        }
        footer={
          <>
            <Button label="Xác nhận đăng xuất" variant="danger" icon={LogOut} loading={command.busy} onPress={() => void revoke()} />
            <Button label="Huỷ" variant="ghost" disabled={command.busy} onPress={() => setSelected(undefined)} />
          </>
        }
      >
        {command.error ? (
          <Callout icon={CircleAlert} tone="danger" live>
            {command.error}
          </Callout>
        ) : (
          <View />
        )}
      </Sheet>
    </Screen>
  );
}
