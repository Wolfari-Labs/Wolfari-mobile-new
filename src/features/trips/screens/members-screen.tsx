import { router } from "expo-router";
import { ShieldCheck, UserMinus, UserPlus } from "lucide-react-native";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { CircleAlert, LogOut, Mail, RefreshCw, Ticket, Users, Wallet } from "@/shared/ui/brand-lucide";
import { useSession } from "@/features/auth/session/session-provider";
import { useCommand } from "@/shared/hooks/use-command";
import { useResource } from "@/shared/hooks/use-resource";
import { operationCommitted } from "@/shared/operations/controller";
import { OperationBanner } from "@/shared/operations/operation-banner";
import { useTripOperation } from "@/shared/operations/use-trip-operation";
import {
  Avatar,
  AvatarStack,
  Badge,
  Button,
  Callout,
  Card,
  Divider,
  EmptyState,
  Heading,
  IconButton,
  IconTile,
  ListGroup,
  ListRow,
  ResourceState,
  Screen,
  Segmented,
  Sheet,
  Text,
  TextField,
  TopBar,
  toast,
} from "@/shared/ui";
import { collectPages } from "../api/pagination";
import { isActiveLink } from "../model/invite-tickets";
import { useTrip } from "../hooks/use-trip";
import { invitationUsesLabel } from "../model/invitation-labels";
import { memberName } from "../model/member-name";
import { departureBlockerLines } from "../membership-operation";
import type { Invitation, Membership } from "../types";
import { dateLabel } from "../utils";

type InvitationAction = { invitation: Invitation; action: "resend" | "revoke" };
type MemberAction = { member?: Membership };

const invitationTitle = (invitation: Invitation) =>
  invitation.email ?? (invitation.code_hint ? `Mã mời ••••-${invitation.code_hint}` : "Lời mời bằng mã");

/** Bạn đồng hành: who is in the trip, pending invitations, and leaving or removing someone. */
export default function MembersScreen() {
  const resource = useTrip();
  const { api, id, data } = resource;
  const { profile } = useSession();
  const command = useCommand();
  const operation = useTripOperation(id);
  const [includeLeft, setIncludeLeft] = useState(false);
  const [invitationAction, setInvitationAction] = useState<InvitationAction>();
  const [memberAction, setMemberAction] = useState<MemberAction>();
  const [reason, setReason] = useState("");

  const trip = data?.trip;
  const owner = trip?.current_membership.role === "OWNER";
  const archived = trip?.lifecycle === "ARCHIVED";
  const ready = !!data && !resource.loading && !resource.error;
  // Only the Owner invites (SRS FR-TR03); older servers omit can_invite.
  const inviter = !!trip && !archived && (trip.permissions.can_invite ?? owner);
  const seesInvitations = !!trip && (owner || trip.permissions.can_invite === true);

  const members = useResource(
    useCallback((signal: AbortSignal) => collectPages((cursor) => api.trips.members(id, cursor, signal, includeLeft), signal), [api, id, includeLeft]),
  );
  const invitations = useResource(
    useCallback((signal: AbortSignal) => collectPages((cursor) => api.trips.invitations(id, cursor, signal), signal), [api, id]),
    seesInvitations,
  );
  const pending = invitations.data?.filter((item) => item.status === "PENDING") ?? [];
  const active = members.data?.filter((member) => !member.left_at) ?? [];

  const canManageInvitation = (invitation: Invitation) =>
    ready && !archived && (owner || (inviter && !!profile?.id && invitation.invited_by_user_id === profile.id));

  const reload = () => Promise.all([resource.reload(), members.reload(), seesInvitations && invitations.reload()]);

  async function manageInvitation() {
    if (!invitationAction || !canManageInvitation(invitationAction.invitation)) return;
    const { invitation, action } = invitationAction;
    const result = await command.run({ id: invitation.id, action, version: invitation.version }, (key) => api.trips.manageInvitation(id, invitation, action, key));
    if (!result) return;
    setInvitationAction(undefined);
    toast.success(action === "revoke" ? "Đã thu hồi lời mời." : "Đã gửi lại lời mời.");
    await invitations.reload();
  }

  const target = memberAction?.member;
  const targetId = target?.id;
  const leaving = !!memberAction && !target;
  // Only explains in advance; without an answer the sheet keeps its general note and the server decides.
  const departure = useResource(
    useCallback((signal: AbortSignal) => api.trips.departurePreview(id, targetId, signal), [api, id, targetId]),
    !!memberAction,
  );
  const blockers = departureBlockerLines(departure.data);
  const validReason = !!reason.trim() && reason.trim().length <= 1000;
  const memberActionAllowed = ready && !archived && !operation.locked && (target ? owner && !target.left_at && target.role === "MEMBER" : !owner);

  async function submitMemberAction() {
    if (!memberAction || !trip || !memberActionAllowed || !validReason) return;
    const memberId = target?.id;
    setMemberAction(undefined);
    await operation.run({
      kind: memberId ? "remove" : "leave",
      title: memberId ? `Xóa ${memberName(target!)} khỏi chuyến đi` : "Rời chuyến đi",
      targetId: memberId,
      method: memberId ? "DELETE" : "POST",
      path: memberId ? `/trips/${encodeURIComponent(id)}/members/${encodeURIComponent(memberId)}` : `/trips/${encodeURIComponent(id)}/leave`,
      body: { reason: reason.trim(), expected_membership_revision: trip.membership_revision },
    });
    setReason("");
  }

  async function finishOperation() {
    const done = operation.pending;
    if (operationCommitted(done) && done?.kind === "leave") {
      router.dismissTo("/(tabs)/trips");
      return;
    }
    void reload();
  }

  const openInvite = () => router.push({ pathname: "/trip/[id]/invite", params: { id } });

  return (
    <Screen onRefresh={reload} refreshing={members.loading && !!members.data}>
      <TopBar
        title="Bạn đồng hành"
        subtitle={trip?.name}
        right={inviter && ready ? <IconButton icon={UserPlus} label="Mời bạn đồng hành" variant="primary" onPress={openInvite} /> : undefined}
      />
      <ResourceState loading={resource.loading} error={resource.error} hasData={!!data} onRetry={() => void resource.reload()} />

      {data && (
        <>
          <Card className="flex-row items-center gap-4 p-4">
            <View className="flex-1 gap-1">
              <Text size="xs" weight="extrabold" tone="muted" className="uppercase tracking-[1.2px]">
                Cả nhóm
              </Text>
              <Heading level={2}>{members.data ? `${active.length} người đang đi cùng` : "Đang tải nhóm…"}</Heading>
              {pending.length > 0 && <Text size="sm" tone="muted">{`${pending.length} lời mời đang chờ phản hồi`}</Text>}
            </View>
            {active.length > 0 && <AvatarStack names={active.map((member) => (member.user_id === profile?.id ? profile.full_name : memberName(member)))} size={34} />}
          </Card>

          {inviter && ready && (
            <Button label="Mời bạn bè tham gia" icon={UserPlus} onPress={openInvite} block />
          )}

          <OperationBanner operation={operation} onFinish={finishOperation} finishLabel={operationCommitted(operation.pending) ? "Hoàn tất" : "Tải lại thông tin nhóm"} />

          <Segmented
            label="Hiển thị thành viên"
            options={[
              { value: "active", label: "Đang tham gia" },
              { value: "all", label: "Cả lịch sử" },
            ]}
            value={includeLeft ? "all" : "active"}
            onChange={(value) => setIncludeLeft(value === "all")}
          />

          <ResourceState loading={members.loading} error={members.error} hasData={!!members.data} onRetry={() => void members.reload()} />

          {members.data && members.data.length > 0 && (
            <Card className="overflow-hidden p-0">
              {members.data.map((member, index) => {
                const self = member.user_id === profile?.id;
                const name = self ? profile!.full_name : memberName(member);
                const removable = owner && ready && !archived && member.role === "MEMBER" && !member.left_at;
                return (
                  <View key={member.id}>
                    {index > 0 && <Divider inset={72} />}
                    <View className="min-h-[72px] flex-row items-center gap-3 px-4 py-3">
                      <Avatar name={name} size={44} />
                      <View className="flex-1 gap-0.5">
                        <Text weight="bold" numberOfLines={1}>
                          {self ? `${name} · Bạn` : name}
                        </Text>
                        <Text size="sm" tone="muted" numberOfLines={2}>
                          {`Tham gia ${dateLabel(member.joined_at)}${member.left_at ? ` · Đã rời ${dateLabel(member.left_at)}` : ""}`}
                        </Text>
                      </View>
                      {member.role === "OWNER" ? (
                        <Badge label="Trưởng nhóm" tone="sun" icon={ShieldCheck} />
                      ) : member.left_at ? (
                        <Badge label="Đã rời" tone="neutral" />
                      ) : removable ? (
                        <IconButton
                          icon={UserMinus}
                          label={`Xóa ${name} khỏi nhóm`}
                          variant="ghost"
                          size={40}
                          onPress={() => {
                            setReason("");
                            setMemberAction({ member });
                          }}
                        />
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </Card>
          )}
          {members.data && !members.data.length && <EmptyState icon={Users} title="Chưa có thành viên" body="Kéo xuống để tải lại danh sách người tham gia." />}

          {seesInvitations && <ResourceState loading={invitations.loading} error={invitations.error} hasData={!!invitations.data} onRetry={() => void invitations.reload()} />}
          {seesInvitations && invitations.data && !pending.length && (
            <Text size="sm" tone="muted" className="px-1">
              Không có lời mời nào đang chờ phản hồi.
            </Text>
          )}
          {seesInvitations && pending.length > 0 && (
            <ListGroup title={`Đang chờ phản hồi · ${pending.length}`}>
              {pending.map((invitation) => (
                <View key={invitation.id} className="gap-3 px-4 py-3">
                  <View className="flex-row items-center gap-3">
                    <IconTile icon={invitation.invitation_type === "EMAIL" ? Mail : Ticket} tone="info" size={40} round />
                    <View className="flex-1 gap-0.5">
                      <Text weight="bold" numberOfLines={1}>
                        {invitationTitle(invitation)}
                      </Text>
                      <Text size="sm" tone="muted">
                        {`${invitation.invitation_type === "LINK" ? `${invitationUsesLabel(invitation)} · ` : ""}Hết hạn ${dateLabel(invitation.expires_at)}`}
                      </Text>
                      {!owner && invitation.invited_by_user_id === profile?.id && <Text size="xs" tone="muted">Lời mời do bạn tạo</Text>}
                    </View>
                  </View>
                  {canManageInvitation(invitation) && (
                    <View className="flex-row gap-2">
                      {isActiveLink(invitation) && (
                        <Button label={invitation.can_view_ticket ? "Xem lại mã mời" : "Tạo mã mới"} icon={Ticket} variant="outline" size="sm" disabled={command.busy}
                          onPress={() => router.push({ pathname: "/trip/[id]/invite", params: { id, ticketId: invitation.id } })} />
                      )}
                      {invitation.invitation_type === "EMAIL" && (
                        <Button
                          label="Gửi lại"
                          icon={RefreshCw}
                          size="sm"
                          variant="outline"
                          disabled={command.busy}
                          onPress={() => {
                            command.clearError();
                            setInvitationAction({ invitation, action: "resend" });
                          }}
                        />
                      )}
                      <Button
                        label="Thu hồi"
                        size="sm"
                        variant="dangerSoft"
                        disabled={command.busy}
                        onPress={() => {
                          command.clearError();
                          setInvitationAction({ invitation, action: "revoke" });
                        }}
                      />
                    </View>
                  )}
                </View>
              ))}
            </ListGroup>
          )}

          <ListGroup title="Nhóm">
            <ListRow icon={Wallet} tone="primary" title="Quỹ & nghĩa vụ" subtitle="Cần xử lý trước khi rời hoặc xóa thành viên" chevron onPress={() => router.push({ pathname: "/trip/[id]/fund", params: { id } })} />
            {owner && <ListRow icon={ShieldCheck} tone="info" title="Quyền của nhóm" subtitle="Ai có thể chỉnh sửa kế hoạch" chevron onPress={() => router.push({ pathname: "/trip/[id]/settings", params: { id } })} />}
            {!owner && !archived && (
              <ListRow
                icon={LogOut}
                danger
                title="Rời chuyến đi"
                disabled={!ready || operation.locked}
                onPress={() => {
                  setReason("");
                  setMemberAction({});
                }}
              />
            )}
          </ListGroup>
        </>
      )}

      <Sheet
        open={!!invitationAction}
        onClose={() => !command.busy && setInvitationAction(undefined)}
        title={invitationAction?.action === "resend" ? "Gửi lại lời mời?" : "Thu hồi lời mời?"}
        description={invitationAction ? invitationTitle(invitationAction.invitation) : undefined}
        footer={
          <Button
            label={invitationAction?.action === "resend" ? "Gửi lại lời mời" : "Xác nhận thu hồi"}
            variant={invitationAction?.action === "revoke" ? "danger" : "primary"}
            loading={command.busy}
            disabled={!invitationAction || !canManageInvitation(invitationAction.invitation)}
            onPress={() => void manageInvitation()}
          />
        }
      >
        <Text tone="muted">
          {invitationAction?.action === "revoke" ? "Mã hoặc liên kết này sẽ không còn dùng để tham gia chuyến đi." : "Một email mời mới sẽ được gửi tới địa chỉ này."}
        </Text>
        {command.error && (
          <Callout icon={CircleAlert} tone="danger" live>
            {command.error}
          </Callout>
        )}
      </Sheet>

      <Sheet
        open={!!memberAction}
        onClose={() => setMemberAction(undefined)}
        title={leaving ? "Rời chuyến đi?" : `Xóa ${target ? memberName(target) : "thành viên"}?`}
        description={leaving ? "Bạn sẽ mất quyền xem kế hoạch, hành lý và quỹ của nhóm." : "Thành viên sẽ mất quyền truy cập chuyến đi sau khi thao tác hoàn tất."}
        footer={
          <Button
            label={leaving ? "Rời chuyến đi" : "Xóa khỏi nhóm"}
            variant="danger"
            disabled={!memberActionAllowed || !validReason}
            loading={operation.busy}
            onPress={() => void submitMemberAction()}
          />
        }
      >
        <Callout icon={Wallet} tone="warning">
          Người giữ quỹ cần bàn giao hoặc chốt quỹ trước. Khoản góp chưa chuyển đủ điều kiện được miễn; lịch sử thu chi được giữ lại.
        </Callout>
        {blockers.length > 0 && (
          <Callout icon={CircleAlert} tone="danger" live>
            {blockers.join("\n")}
          </Callout>
        )}
        <TextField label="Lý do" value={reason} onChangeText={setReason} maxLength={1000} multiline placeholder="Ví dụ: Bận việc, không đi được nữa" />
      </Sheet>
    </Screen>
  );
}
