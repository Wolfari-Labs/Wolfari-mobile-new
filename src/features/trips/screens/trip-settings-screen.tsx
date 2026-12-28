import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { Archive, ArchiveRestore, Copy, Crown, Download, ShieldCheck, Tag, UserPlus } from "lucide-react-native";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { BellRing, CircleAlert, ImagePlus, Pencil, Trash2, Users, Wallet } from "@/shared/ui/brand-lucide";
import { useSession } from "@/features/auth/session/session-provider";
import { ApiError } from "@/shared/api/api-client";
import { useCommand } from "@/shared/hooks/use-command";
import { useResource } from "@/shared/hooks/use-resource";
import { operationCommitted } from "@/shared/operations/controller";
import { OperationBanner } from "@/shared/operations/operation-banner";
import { useTripOperation } from "@/shared/operations/use-trip-operation";
import { Button, Callout, Card, Checkbox, Chip, DateTimeField, ListGroup, ListRow, ResourceState, Screen, Segmented, Sheet, Text, TextField, TopBar, toast } from "@/shared/ui";
import { Disclosure } from "@/shared/ui/disclosure";
import { MoneyField } from "@/shared/ui/money-field";
import { collectPages } from "../api/pagination";
import { coverBody, coverProblem, TripCover } from "../components/trip-cover";
import { useTrip } from "../hooks/use-trip";
import { matchesTripName, money } from "../model/local-parity";
import { memberName } from "../model/member-name";
import { TIMEZONES } from "../model/timezones";
import type { PlanPolicy, Trip } from "../types";
import { calendarLabel, dateKey, lastTripDay, localTimestamp, parseDate } from "../utils";

type Action = "ARCHIVE" | "REOPEN" | "TRANSFER" | "DELETE";
const ACTIONS: Record<Action, { title: string; details: string[] }> = {
  ARCHIVE: { title: "Lưu trữ chuyến đi", details: ["Kế hoạch chuyển sang chỉ xem cho mọi người.", "Có thể mở lại bất cứ lúc nào.", "Cần quỹ nhóm đã đóng."] },
  REOPEN: { title: "Mở lại chuyến đi", details: ["Thành viên lại có thể sửa theo quyền đã đặt.", "Lịch sử và quỹ giữ nguyên."] },
  TRANSFER: { title: "Chuyển trưởng nhóm", details: ["Bạn trở thành thành viên thường.", "Hoàn tất bàn giao hoặc phiên chốt quỹ đang chờ trước khi chuyển.", "Các lời mời cũ sẽ bị thu hồi."] },
  DELETE: { title: "Xóa chuyến đi", details: ["Không hoàn tác được trong ứng dụng.", "Lịch sử tài chính và kiểm toán được giữ ở máy chủ.", "Cần quỹ nhóm đã đóng."] },
};
const POLICIES: { value: PlanPolicy; label: string }[] = [
  { value: "OWNER_ONLY", label: "Trưởng nhóm" },
  { value: "ALL_MEMBERS", label: "Cả nhóm" },
  { value: "SELECTED_MEMBERS", label: "Người được chọn" },
];

const period = (trip: Trip) => {
  const first = dateKey(trip.start_at, trip.timezone),
    last = lastTripDay(trip);
  return first === last ? calendarLabel(last) : `${calendarLabel(first)} – ${calendarLabel(last)}`;
};

/** Trip settings: details, who may edit the plan, and archive / transfer / delete (owner). */
export default function TripSettingsScreen() {
  const resource = useTrip();
  const { data, api, id } = resource;
  const { profile } = useSession();
  const command = useCommand();
  const operation = useTripOperation(id);
  const owner = data?.trip.current_membership.role === "OWNER";
  const archived = data?.trip.lifecycle === "ARCHIVED";
  const policy = useResource(useCallback((signal: AbortSignal) => api.trips.getPolicy(id, signal), [api, id]), !!owner);
  const members = useResource(useCallback((signal: AbortSignal) => collectPages((cursor) => api.trips.members(id, cursor, signal), signal), [api, id]));
  const fund = useResource(useCallback((signal: AbortSignal) => api.finance.fund(id, signal), [api, id]));
  const [editing, setEditing] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [action, setAction] = useState<Action>();

  const active = members.data?.filter((member) => !member.left_at) ?? [];
  const currentPolicy = policy.data?.policy ?? data?.trip.plan_edit_policy;
  const holderId = fund.data?.holder_user_id;
  const holder = holderId ? (holderId === profile?.id ? "Bạn" : memberName(members.data?.find((member) => member.user_id === holderId) ?? { user_id: holderId, display_name: null })) : undefined;
  const ready = !!data && !resource.loading && !resource.error;
  const go = (pathname: "/trip/[id]/members" | "/trip/[id]/invite" | "/trip/[id]/export" | "/trip/[id]/fund" | "/trip/[id]/reminders") => router.push({ pathname, params: { id } });

  async function finishOperation() {
    const done = operation.pending;
    if (operationCommitted(done) && done?.targetId === "DELETE") return router.dismissTo("/(tabs)/trips");
    await Promise.all([resource.reload(), members.reload(), fund.reload()]);
  }

  return (
    <Screen
      onRefresh={() => Promise.all([resource.reload(), members.reload(), fund.reload(), owner && policy.reload()])}
      refreshing={resource.loading && !!data}
    >
      <TopBar title="Cài đặt chuyến đi" />
      <ResourceState loading={resource.loading} error={resource.error} hasData={!!data} onRetry={() => void resource.reload()} />
      <OperationBanner operation={operation} onFinish={finishOperation} finishLabel={operationCommitted(operation.pending) ? "Hoàn tất" : "Tải lại dữ liệu"} />

      {data && (
        <>
          <Card className="flex-row items-center gap-3 p-3">
            <TripCover trip={data.trip} style={{ width: 64, height: 64, borderRadius: 16 }} />
            <View className="flex-1 gap-0.5">
              <Text weight="extrabold" size="lg" numberOfLines={2} className="text-ink">
                {data.trip.name}
              </Text>
              <Text size="sm" tone="muted">{`${period(data.trip)}${members.data ? ` · ${active.length} người` : ""}${archived ? " · Đã lưu trữ" : ""}`}</Text>
            </View>
            {data.trip.permissions.can_update && !archived && <Button label="Sửa" icon={Pencil} size="sm" variant="secondary" disabled={!ready} onPress={() => setEditing(true)} />}
          </Card>

          <ListGroup title="Quyền trong nhóm">
            <ListRow
              icon={ShieldCheck}
              tone="info"
              title="Ai được sửa kế hoạch"
              subtitle={currentPolicy ? POLICIES.find((item) => item.value === currentPolicy)?.label : undefined}
              onPress={owner && !archived ? () => setPolicyOpen(true) : undefined}
              disabled={!ready || (owner && !policy.data)}
            />
            <ListRow icon={Wallet} tone="primary" title="Người giữ quỹ" subtitle={holder ?? (fund.loading ? "Đang tải…" : fund.error ? "Chưa tải được quỹ" : "Chưa mở quỹ nhóm")} onPress={() => go("/trip/[id]/fund")} />
          </ListGroup>

          <ListGroup title="Nhóm và kế hoạch">
            <ListRow icon={Users} tone="info" title="Bạn đồng hành" subtitle="Thành viên và lời mời" onPress={() => go("/trip/[id]/members")} />
            {!archived && <ListRow icon={UserPlus} tone="accent" title="Mời bạn bè" subtitle="Mã mời, QR hoặc email" onPress={() => go("/trip/[id]/invite")} />}
            <ListRow icon={BellRing} tone="sun" title="Lịch nhắc của tôi" onPress={() => go("/trip/[id]/reminders")} />
            <ListRow icon={Download} tone="primary" title="Xuất & chia sẻ" subtitle="PDF, Excel và file lịch" onPress={() => go("/trip/[id]/export")} />
            <ListRow icon={Copy} tone="accent" title="Nhân bản chuyến đi" subtitle="Dùng lại kế hoạch này cho ngày khác" onPress={() => router.push({ pathname: "/create-trip", params: { copy: id } })} />
          </ListGroup>

          {owner && (
            <ListGroup title="Quản lý chuyến đi">
              {archived ? (
                <ListRow icon={ArchiveRestore} tone="success" title="Mở lại chuyến đi" subtitle="Cho nhóm tiếp tục chỉnh sửa" disabled={operation.locked} onPress={() => setAction("REOPEN")} />
              ) : (
                <>
                  <ListRow icon={Archive} tone="neutral" title="Lưu trữ chuyến đi" subtitle="Giữ lại kỷ niệm sau hành trình" disabled={operation.locked} onPress={() => setAction("ARCHIVE")} />
                  <ListRow icon={Crown} tone="sun" title="Chuyển trưởng nhóm" subtitle="Giao quyền tổ chức cho người khác" disabled={operation.locked} onPress={() => setAction("TRANSFER")} />
                </>
              )}
              <ListRow icon={Trash2} danger title="Xóa chuyến đi" subtitle="Không thể hoàn tác" disabled={operation.locked} onPress={() => setAction("DELETE")} />
            </ListGroup>
          )}
          {!owner && <Text size="sm" tone="muted" className="px-1 text-center">Chỉ trưởng nhóm lưu trữ, chuyển quyền hoặc xóa được chuyến đi.</Text>}
        </>
      )}

      {editing && data && <EditTripSheet resource={resource} onClose={() => setEditing(false)} />}
      {policyOpen && data && policy.data && (
        <PolicySheet
          trip={data.trip}
          initial={policy.data.policy}
          initialEditors={policy.data.editor_member_ids}
          revision={policy.data.membership_revision}
          members={active.filter((member) => member.role !== "OWNER")}
          command={command}
          onSave={async (choice, editors) => {
            const result = await command.run({ policy: choice, editors, revision: policy.data!.membership_revision }, (key) =>
              api.trips.policy({ ...data.trip, membership_revision: policy.data!.membership_revision }, choice, editors, key),
            );
            if (!result) return;
            setPolicyOpen(false);
            toast.success("Đã cập nhật quyền sửa kế hoạch.");
            await Promise.all([resource.reload(), policy.reload()]);
          }}
          onClose={() => setPolicyOpen(false)}
        />
      )}
      {action && data && (
        <ActionSheet
          action={action}
          trip={data.trip}
          candidates={active.filter((member) => member.role !== "OWNER")}
          busy={operation.busy}
          locked={operation.locked}
          onClose={() => setAction(undefined)}
          onConfirm={async (reason, target) => {
            const suffix = action === "DELETE" ? "" : action === "TRANSFER" ? "/ownership" : action === "REOPEN" ? "/reopen" : "/archive";
            setAction(undefined);
            await operation.run({
              kind: "trip",
              title: ACTIONS[action].title,
              targetId: action,
              method: action === "DELETE" ? "DELETE" : "POST",
              path: `/trips/${encodeURIComponent(id)}${suffix}`,
              body: {
                reason,
                expected_plan_version: data.trip.plan_version,
                expected_membership_revision: data.trip.membership_revision,
                expected_export_revision: data.trip.export_revision,
                ...(action === "TRANSFER" ? { new_owner_member_id: target } : {}),
              },
            });
          }}
        />
      )}
    </Screen>
  );
}

function PolicySheet({
  initial,
  initialEditors,
  members,
  command,
  onSave,
  onClose,
}: {
  trip: Trip;
  initial: PlanPolicy;
  initialEditors: string[];
  revision: number;
  members: { id: string; user_id: string; display_name?: string | null }[];
  command: ReturnType<typeof useCommand>;
  onSave: (policy: PlanPolicy, editors: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState(initial);
  const [editors, setEditors] = useState(initialEditors.filter((editor) => members.some((member) => member.id === editor)));
  return (
    <Sheet
      open
      onClose={() => !command.busy && onClose()}
      title="Ai được sửa kế hoạch?"
      description="Trưởng nhóm luôn sửa được lịch trình, hành lý và dress code."
      footer={<Button label="Lưu quyền" loading={command.busy} onPress={() => void onSave(choice, choice === "SELECTED_MEMBERS" ? editors : [])} />}
    >
      <Segmented label="Quyền sửa kế hoạch" options={POLICIES} value={choice} onChange={setChoice} />
      {choice === "SELECTED_MEMBERS" && (
        <View className="gap-1">
          {members.map((member) => {
            const checked = editors.includes(member.id);
            return (
              <View key={member.id} className="min-h-12 flex-row items-center gap-3">
                <Checkbox checked={checked} label={`Cho phép ${memberName(member)} sửa`} onChange={() => setEditors((old) => (checked ? old.filter((value) => value !== member.id) : [...old, member.id]))} />
                <Text className="flex-1">{memberName(member)}</Text>
              </View>
            );
          })}
          {!members.length && <Text tone="muted">Nhóm chưa có thành viên nào khác.</Text>}
        </View>
      )}
      {command.error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {command.error}
        </Callout>
      )}
    </Sheet>
  );
}

function ActionSheet({
  action,
  trip,
  candidates,
  busy,
  locked,
  onClose,
  onConfirm,
}: {
  action: Action;
  trip: Trip;
  candidates: { id: string; user_id: string; display_name?: string | null }[];
  busy: boolean;
  locked: boolean;
  onClose: () => void;
  onConfirm: (reason: string, target?: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [target, setTarget] = useState("");
  const [name, setName] = useState("");
  const info = ACTIONS[action];
  const effectiveReason = reason.trim() || (action === "DELETE" ? "Xóa chuyến đi" : "");
  const allowed = !locked && !!effectiveReason && effectiveReason.length <= 1000 && (action !== "TRANSFER" || candidates.some((member) => member.id === target)) && (action !== "DELETE" || matchesTripName(name, trip.name));
  return (
    <Sheet
      open
      onClose={() => !busy && onClose()}
      title={`${info.title}?`}
      footer={<Button label={info.title} variant={action === "DELETE" ? "danger" : "primary"} loading={busy} disabled={!allowed} onPress={() => void onConfirm(effectiveReason, target || undefined)} />}
    >
      <View className="gap-1.5 rounded-lg bg-surface-muted p-3.5">
        {info.details.map((line) => (
          <Text key={line} size="sm" tone="muted">{`• ${line}`}</Text>
        ))}
      </View>
      {action === "TRANSFER" && (
        <View className="gap-2">
          <Text weight="semibold" size="sm">
            Trưởng nhóm mới
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {candidates.map((member) => (
              <Chip key={member.id} label={memberName(member)} selected={target === member.id} onPress={() => setTarget(member.id)} />
            ))}
          </View>
          {!candidates.length && <Text size="sm" tone="muted">Cần ít nhất một thành viên khác đang tham gia.</Text>}
        </View>
      )}
      {action === "DELETE" && <TextField label={`Nhập tên chuyến đi để xóa “${trip.name}”`} value={name} onChangeText={setName} placeholder={trip.name} autoCorrect={false} />}
      <TextField label="Lý do" value={reason} onChangeText={setReason} multiline maxLength={1000} placeholder={action === "DELETE" ? "Xóa chuyến đi" : "Ví dụ: chuyến đi đã kết thúc"} />
    </Sheet>
  );
}

const RANGE_CONFLICT = "Một số hoạt động hoặc dress code theo ngày đang nằm ngoài khoảng ngày mới. Hãy dời chúng vào trong khoảng ngày mới rồi đổi ngày lại.";

function EditTripSheet({ resource, onClose }: { resource: ReturnType<typeof useTrip>; onClose: () => void }) {
  const base = resource.data!.trip;
  const command = useCommand();
  const firstDay = calendarLabel(dateKey(base.start_at, base.timezone));
  const lastDay = calendarLabel(lastTripDay(base));
  const [name, setName] = useState(base.name);
  const [description, setDescription] = useState(base.description ?? "");
  const [start, setStart] = useState(firstDay);
  const [end, setEnd] = useState(lastDay);
  const [timezone, setTimezone] = useState(base.timezone);
  const [budget, setBudget] = useState(base.budget_amount ?? "");
  const [cover, setCover] = useState<ImagePicker.ImagePickerAsset | null>();
  const [validation, setValidation] = useState<string>();
  const zones = TIMEZONES.some((item) => item.value === base.timezone) ? TIMEZONES : [{ value: base.timezone, label: base.timezone }, ...TIMEZONES];

  async function chooseCover() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsEditing: true, aspect: [16, 10] });
      if (result.canceled) return;
      const problem = coverProblem(result.assets[0]);
      if (problem) return setValidation(problem);
      setValidation(undefined);
      setCover(result.assets[0]);
    } catch {
      setValidation("Không mở được thư viện ảnh. Hãy thử lại.");
    }
  }

  async function save() {
    if (command.busy) return;
    if (!name.trim() || name.trim().length > 200) return setValidation("Tên chuyến đi cần từ 1 đến 200 ký tự.");
    const first = parseDate(start),
      last = parseDate(end);
    if (!first || !last) return setValidation("Chọn ngày đi và ngày về hợp lệ.");
    if (last < first) return setValidation("Ngày về cần bằng hoặc sau ngày đi.");
    if (budget && !money(budget)) return setValidation("Ngân sách là số nguyên VND lớn hơn 0, tối đa 12 chữ số.");
    const zoneChanged = timezone !== base.timezone;
    // Only send what changed, so a trip that starts at a set hour keeps it unless its day changes.
    const startAt = zoneChanged || start !== firstDay ? localTimestamp(first, "00:00", timezone) : undefined;
    const endAt = zoneChanged || end !== lastDay ? localTimestamp(last, "23:59", timezone) : undefined;
    if ((zoneChanged || start !== firstDay) && !startAt) return setValidation("Ngày đi chưa hợp lệ với múi giờ đã chọn.");
    if ((zoneChanged || end !== lastDay) && !endAt) return setValidation("Ngày về chưa hợp lệ với múi giờ đã chọn.");
    setValidation(undefined);
    const nextBudget = budget ? String(money(budget)) : null;
    const input = {
      name: name.trim(),
      description: description.trim() || null,
      ...(startAt ? { start_at: startAt } : {}),
      ...(endAt ? { end_at: endAt } : {}),
      ...(zoneChanged ? { timezone } : {}),
      ...(nextBudget !== (base.budget_amount ?? null) ? { budget_amount: nextBudget } : {}),
    };
    const result = await command.run({ ...input, cover: cover === undefined ? "keep" : (cover?.uri ?? "remove"), version: base.plan_version, revision: base.export_revision }, async (key) => {
      try {
        await resource.api.trips.update(base, input, key);
      } catch (cause) {
        if (cause instanceof ApiError && cause.code === "STATE_CONFLICT" && (startAt || endAt)) throw new Error(RANGE_CONFLICT);
        throw cause;
      }
      // Cover changes follow the metadata write; a failure here leaves the saved fields intact.
      try {
        if (cover) await resource.api.trips.uploadCover(base.id, coverBody(cover));
        else if (cover === null) await resource.api.trips.removeCover(base.id);
      } catch {
        throw new Error("Đã lưu thông tin chuyến đi nhưng chưa cập nhật được ảnh bìa. Hãy thử đổi ảnh lại.");
      }
      return true;
    });
    if (!result) return;
    await resource.reload();
    toast.success("Đã lưu thông tin chuyến đi.");
    onClose();
  }

  return (
    <Sheet open onClose={() => !command.busy && onClose()} title="Sửa thông tin chuyến đi" footer={<Button label="Lưu thay đổi" loading={command.busy} onPress={() => void save()} />}>
      {(validation || command.error) && (
        <Callout icon={CircleAlert} tone="danger" live>
          {validation ?? command.error}
        </Callout>
      )}
      <View className="flex-row flex-wrap items-center gap-2">
        <Button label={cover ? "Đã chọn ảnh mới" : base.cover_image_available ? "Đổi ảnh bìa" : "Thêm ảnh bìa"} icon={ImagePlus} size="sm" variant="outline" disabled={command.busy} onPress={() => void chooseCover()} />
        {(cover || (base.cover_image_available && cover !== null)) && <Button label="Gỡ ảnh bìa" size="sm" variant="ghost" disabled={command.busy} onPress={() => setCover(base.cover_image_available ? null : undefined)} />}
        {cover === null && <Text size="sm" tone="muted">Ảnh bìa sẽ được gỡ khi lưu.</Text>}
      </View>
      <TextField label="Tên chuyến đi" icon={Tag} value={name} onChangeText={setName} maxLength={200} editable={!command.busy} />
      <View className="flex-row gap-3">
        <View className="flex-1">
          <DateTimeField
            label="Ngày đi"
            value={start}
            disabled={command.busy}
            onChange={(value) => {
              setStart(value);
              const a = parseDate(value),
                b = parseDate(end);
              if (a && b && b < a) setEnd(value);
            }}
          />
        </View>
        <View className="flex-1">
          <DateTimeField label="Ngày về" value={end} minimum={parseDate(start) ? start : undefined} disabled={command.busy} onChange={setEnd} />
        </View>
      </View>
      <Text size="sm" tone="muted">
        Hoạt động đã xếp lịch phải nằm trong khoảng ngày mới.
      </Text>
      <MoneyField label="Ngân sách dự kiến (VND)" value={budget} onChangeText={setBudget} maxDigits={12} editable={!command.busy} />
      <TextField label="Mô tả cho nhóm" value={description} onChangeText={setDescription} multiline maxLength={5000} editable={!command.busy} />
      <Disclosure title={`Múi giờ: ${zones.find((zone) => zone.value === timezone)?.label ?? timezone}`}>
        <View className="flex-row flex-wrap gap-2">
          {zones.map((zone) => (
            <Chip key={zone.value} label={zone.label} selected={zone.value === timezone} onPress={() => !command.busy && setTimezone(zone.value)} />
          ))}
        </View>
      </Disclosure>
    </Sheet>
  );
}
