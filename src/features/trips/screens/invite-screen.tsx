import * as Clipboard from "expo-clipboard";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { Check, Copy } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Share, View } from "react-native";

import { CircleAlert, CircleCheck, Mail, RefreshCw, Share2, Ticket } from "@/shared/ui/brand-lucide";
import { useCommand } from "@/shared/hooks/use-command";
import { Badge, Button, Callout, Card, EmptyScene, EmptyState, Heading, ResourceState, Screen, Segmented, Text, TextField, TopBar, toast } from "@/shared/ui";
import { useResource } from "@/shared/hooks/use-resource";
import { collectPages } from "../api/pagination";
import { isActiveLink, isCurrentTicket } from "../model/invite-tickets";
import { InviteQr } from "../components/invite-qr";
import { useTrip } from "../hooks/use-trip";
import { GROUP_LINK_USES, invitationUsesLabel } from "../model/invitation-labels";
import { inviteMessage } from "../model/invite-message";
import type { InvitationResult } from "../types";
import { dateLabel } from "../utils";

const STEPS = [
  "Gửi mã qua Zalo, Messenger, tin nhắn — hoặc cho bạn quét QR ngay tại chỗ.",
  "Bạn bè mở liên kết, quét QR, hoặc vào Wolfari → Tham gia bằng mã mời.",
  "Khi có người nhận lời, bạn nhận thông báo và thấy họ trong Bạn đồng hành.",
];

function Steps() {
  return (
    <View className="gap-3">
      {STEPS.map((step, index) => (
        <View key={step} className="flex-row items-start gap-3">
          <View className="h-6 w-6 items-center justify-center rounded-full bg-primary">
            <Text size="xs" weight="bold" tone="inverse">
              {index + 1}
            </Text>
          </View>
          <Text size="sm" tone="muted" className="flex-1">
            {step}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Invite people: a group code (with QR) like a chat group link, or a single email invitation. */
export default function InviteScreen() {
  const resource = useTrip();
  const { data, api, id } = resource;
  const command = useCommand();
  const [kind, setKind] = useState<"LINK" | "EMAIL">("LINK");
  const [audience, setAudience] = useState<"GROUP" | "ONE">("GROUP");
  const [email, setEmail] = useState("");
  const [validation, setValidation] = useState<string>();
  const [confirmReplace, setConfirmReplace] = useState(false);
  const { ticketId } = useLocalSearchParams<{ ticketId?: string }>();
  const [viewing, setViewing] = useState<string | undefined>(ticketId);
  const [created, setCreated] = useState<InvitationResult>();
  const [copied, setCopied] = useState(false);
  const [shareError, setShareError] = useState<string>();
  const archived = data?.trip.lifecycle === "ARCHIVED";
  // Only the Owner invites (SRS FR-TR03); the server decides through can_invite.
  const allowed = !!data && !archived && (data.trip.permissions.can_invite ?? data.trip.current_membership.role === "OWNER");
  const uses = audience === "GROUP" ? GROUP_LINK_USES : 1;
  const writable = allowed && !resource.loading && !resource.error;
  const links = useResource(useCallback(async (signal: AbortSignal) => {
    const items = await collectPages((cursor) => api.trips.invitations(id, cursor, signal), signal);
    return items.filter(isActiveLink);
  }, [api, id]), allowed && !created && kind === "LINK");
  const selected = links.data?.find((item) => item.id === viewing);
  const check = useResource(useCallback(async (signal: AbortSignal) => {
    if (!viewing) return;
    const ticket = await api.trips.invitationTicket(id, viewing, signal);
    if (isCurrentTicket(ticket, id, viewing)) return ticket;
  }, [api, id, viewing]), allowed && !!selected?.can_view_ticket);
  const legacy = !!selected && !links.loading && !links.error && !selected.can_view_ticket;
  const result: InvitationResult | undefined = viewing
    ? legacy ? { invitation: selected }
      : !links.loading && !links.error && !check.loading && !check.error && selected && check.data?.invitation.id === viewing ? check.data : undefined
    : created;
  const code = result?.join_code;

  async function copy() {
    if (!code) return;
    await Clipboard.setStringAsync(code);
    setCopied(true);
    toast.pill("Đã sao chép mã mời");
  }

  async function share() {
    if (!data || !result || !code) return;
    setShareError(undefined);
    const message = inviteMessage({ tripName: data.trip.name, code, expiresLabel: dateLabel(result.invitation.expires_at), link: result.share_link, maxUses: result.invitation.max_uses });
    try {
      await Share.share({ message, title: `Lời mời: ${data.trip.name}` });
    } catch {
      setShareError("Thiết bị này chưa mở được bảng chia sẻ. Hãy sao chép mã và gửi cho bạn bè.");
    }
  }

  async function submit() {
    if (!data || !writable) return;
    const address = email.trim().toLowerCase();
    if (kind === "EMAIL" && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 255)) {
      setValidation("Vui lòng nhập địa chỉ email hợp lệ.");
      return;
    }
    setValidation(undefined);
    const response = await command.run(
      { kind, email: kind === "EMAIL" ? address : undefined, uses: kind === "LINK" ? uses : undefined, revision: data.trip.membership_revision },
      (key) => (kind === "EMAIL" ? api.trips.invite(data.trip, address, key) : api.trips.inviteLink(data.trip, key, uses)),
    );
    if (response) showCreated(response);
  }

  function showCreated(next: InvitationResult) {
    reset();
    if (next.invitation.can_view_ticket) {
      // Resolve through the same owner read after creation, retry, and returning to this screen.
      setViewing(next.invitation.id);
      void links.reload();
    } else setCreated(next);
  }

  async function regenerate() {
    if (!data || !result || !writable) return;
    const old = result.invitation;
    // Joining changes both the membership revision and the invitation version.
    const [fresh, activeLinks] = await Promise.all([
      resource.reload(),
      collectPages((cursor) => api.trips.invitations(id, cursor)).catch(() => undefined),
    ]);
    if (!fresh || !activeLinks) {
      toast.error("Chưa tải được thông tin nhóm. Hãy thử lại.");
      return;
    }
    const current = activeLinks.find((entry) => entry.id === old.id);
    if (!current || current.invitation_type !== "LINK" || current.status === "REVOKED") {
      reset();
      void links.reload();
      toast.info("Mã này đã được thu hồi. Hãy kiểm tra các mã hiện có.");
      return;
    }
    const replacement = isActiveLink(current) ? current : undefined;
    const keepUses = (old.max_uses ?? 1) > 1 ? GROUP_LINK_USES : 1;
    const next = await command.run(
      { kind: "LINK", replaces: replacement?.id, version: current.version, uses: keepUses, revision: fresh.trip.membership_revision },
      (key) => api.trips.inviteLink(fresh.trip, key, keepUses, replacement),
    );
    if (next) showCreated(next);
  }

  function reset() {
    command.clearError();
    setConfirmReplace(false);
    setViewing(undefined);
    setCreated(undefined);
    setEmail("");
    setCopied(false);
    setShareError(undefined);
  }

  return (
    <Screen
      refreshing={resource.loading && !!data}
      onRefresh={() => Promise.all([resource.reload(), links.reload(), check.reload()])}
      footer={
        allowed && !result && !viewing ? (
          <Button label={kind === "EMAIL" ? "Gửi lời mời" : "Tạo mã mời"} icon={kind === "EMAIL" ? Mail : Ticket} loading={command.busy} disabled={!writable} onPress={() => void submit()} />
        ) : undefined
      }
    >
      <TopBar title="Mời bạn đồng hành" subtitle={data?.trip.name} />
      <ResourceState loading={resource.loading} error={resource.error} hasData={!!data} onRetry={() => void resource.reload()} />

      {data && !allowed && (
        <EmptyState
          scene={archived ? "done" : "invite"}
          title={archived ? "Chuyến đi đã lưu trữ" : "Chỉ trưởng nhóm mời được"}
          body={archived ? "Không thể tạo lời mời cho chuyến đi đã lưu trữ. Bạn vẫn xem được danh sách thành viên." : "Hãy nhờ trưởng nhóm gửi mã hoặc lời mời cho bạn bè của bạn."}
        >
          <Button label="Xem bạn đồng hành" variant="secondary" onPress={() => router.replace({ pathname: "/trip/[id]/members", params: { id } })} />
        </EmptyState>
      )}

      {data && allowed && (
        <>
          <View className="flex-row items-center gap-3">
            <View className="flex-1 gap-1">
              <Heading>Đi cùng nhau, vui hơn nhiều!</Heading>
              <Text tone="muted">{`Mời bạn bè cùng lên kế hoạch cho ${data.trip.name}.`}</Text>
            </View>
            <EmptyScene name="invite" size={116} on="background" />
          </View>

          {command.error && (
            <View className="gap-2">
              <Callout icon={CircleAlert} tone="danger" live>
                {command.error}
              </Callout>
              <Button label="Cập nhật thông tin nhóm" size="sm" variant="outline" onPress={() => { void resource.reload(); void links.reload(); void check.reload(); }} />
            </View>
          )}

          {viewing && !result ? (
            <>
              <ResourceState loading={links.loading || check.loading} error={links.error ?? check.error} hasData={false} onRetry={() => void (links.error ? links.reload() : check.reload())} />
              {!links.loading && !links.error && !check.loading && !check.error && <Callout tone="warning">Phiếu mời không còn khả dụng.</Callout>}
              <Button label="Quay lại" variant="outline" onPress={reset} />
            </>
          ) : result && (legacy || confirmReplace) ? (
            <Card className="gap-4 p-4">
              {legacy && <Text>Mã này được tạo trước khi có tính năng xem lại.</Text>}
              <Text>Mã và link cũ sẽ ngừng hoạt động.</Text>
              <Button label="Xác nhận tạo mã mới" loading={command.busy} disabled={!writable} onPress={() => void regenerate()} />
              <Button label="Hủy" variant="outline" disabled={command.busy} onPress={() => legacy ? reset() : setConfirmReplace(false)} />
            </Card>
          ) : result ? (
            <>
              <Callout icon={CircleCheck} tone="success" live>
                {result.invitation.email ? `Đã mời ${result.invitation.email}.` : `Hết hạn ${dateLabel(result.invitation.expires_at)}.`}
              </Callout>
              {code ? (
                <Card className="gap-4 border-2 border-dashed border-primary p-5">
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Text weight="bold" className="flex-1">
                      Mã mời
                    </Text>
                    <Badge label={invitationUsesLabel(result.invitation)} tone="info" />
                  </View>
                  <Text selectable accessibilityLabel={`Mã mời ${code.split("").join(" ")}`} className="rounded-md bg-primary-soft py-3.5 text-center font-sans-extrabold text-[30px] tracking-[4px] text-ink">
                    {code}
                  </Text>
                  {/* Any phone camera opens the web invitation page (https) carrying the code. */}
                  <InviteQr value={result.share_link ?? Linking.createURL("/invitation", { queryParams: { code } })} label={`Mã QR lời mời ${code}`} />
                  <View className="flex-row gap-2">
                    <Button label="Chia sẻ" icon={Share2} className="flex-1" onPress={() => void share()} />
                    <Button label={copied ? "Đã chép" : "Sao chép"} icon={copied ? Check : Copy} variant="outline" className="flex-1" onPress={() => void copy()} />
                  </View>
                  {shareError && (
                    <Callout icon={CircleAlert} tone="warning">
                      {shareError}
                    </Callout>
                  )}
                  <Steps />
                </Card>
              ) : (
                result.invitation.invitation_type === "LINK" && <Callout tone="warning">Không thể xem lại mã mời này.</Callout>
              )}
              {result.invitation.invitation_type === "LINK" && (
                <Button label="Tạo mã mới" icon={RefreshCw} variant="outline" disabled={!writable || command.busy} onPress={() => setConfirmReplace(true)} />
              )}
              <Button label={code ? "Ẩn phiếu mời" : "Mời thêm người khác"} variant="secondary" disabled={command.busy} onPress={reset} />
              <Button label="Xem bạn đồng hành" variant="link" onPress={() => router.replace({ pathname: "/trip/[id]/members", params: { id } })} />
            </>
          ) : (
            <>
              <Segmented
                label="Cách mời"
                options={[
                  { value: "LINK", label: "Bằng mã mời" },
                  { value: "EMAIL", label: "Qua email" },
                ]}
                value={kind}
                onChange={(value) => {
                  if (command.busy) return;
                  setKind(value);
                  setValidation(undefined);
                }}
              />
              {kind === "EMAIL" ? (
                <TextField
                  label="Email người được mời"
                  icon={Mail}
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    setValidation(undefined);
                  }}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                  placeholder="email@example.com"
                  editable={!command.busy}
                  error={validation}
                  hint="Wolfari gửi email kèm liên kết. Người nhận đăng nhập bằng đúng email này để nhận lời."
                />
              ) : (
                <Card className="gap-4 p-4">
                  <ResourceState loading={links.loading} error={links.error} hasData={!!links.data} onRetry={() => void links.reload()} />
                  {links.data?.map((entry) => (
                    <Button key={entry.id} label={`${entry.can_view_ticket ? "Xem lại mã mời" : "Tạo mã mới"} · ••••-${entry.code_hint ?? "••••"}`}
                      icon={Ticket} variant="outline" disabled={!writable || command.busy || links.loading} onPress={() => setViewing(entry.id)} />
                  ))}
                  <Segmented
                    label="Ai dùng mã"
                    options={[
                      { value: "GROUP", label: `Cả nhóm (tối đa ${GROUP_LINK_USES})` },
                      { value: "ONE", label: "Một người" },
                    ]}
                    value={audience}
                    onChange={(value) => !command.busy && setAudience(value)}
                  />
                  <Text size="sm" tone="muted">
                    {audience === "GROUP"
                      ? "Dùng chung link hoặc mã đến khi hết hạn hoặc bị thu hồi."
                      : "Chỉ người đầu tiên dùng link hoặc mã được tham gia."}
                  </Text>
                  <Steps />
                </Card>
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
