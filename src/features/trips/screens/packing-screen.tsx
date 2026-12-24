import { router } from "expo-router";
import { Plus, Sparkles } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { CircleAlert, Trash2 } from "@/shared/ui/brand-lucide";
import { useSession } from "@/features/auth/session/session-provider";
import { useCommand } from "@/shared/hooks/use-command";
import { useResource } from "@/shared/hooks/use-resource";
import { Badge, Button, Callout, Checkbox, Chip, DateTimeField, EmptyState, IconButton, ResourceState, Screen, Segmented, Sheet, Text, TextField, TopBar, toast } from "@/shared/ui";
import { collectPages } from "../api/pagination";
import { useTrip } from "../hooks/use-trip";
import { memberName } from "../model/member-name";
import { categoryIcon, categoryOrder, packingForm, packingInput, PACKING_UNITS, quantityLabel, tripCategories, type PackingForm } from "../model/packing";
import type { Membership, PackingItem } from "../types";
import { dateLabel } from "../utils";

type Filter = "all" | "todo" | "done" | "mine";

/** Group packing list: who brings what, ticked off together (web-new packing page). */
export default function PackingScreen() {
  const resource = useTrip();
  const { data, id, api } = resource;
  const { profile } = useSession();
  const command = useCommand();
  const members = useResource(useCallback((signal: AbortSignal) => collectPages((cursor) => api.trips.members(id, cursor, signal), signal), [api, id]));
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<PackingForm>();

  const plan = data?.plan;
  const trip = data?.trip;
  const items = useMemo(() => plan?.packing_items ?? [], [plan]);
  const canEdit = !!plan?.permissions.can_edit && !resource.loading && !resource.error;
  const canComplete = !!(plan?.permissions.can_complete ?? plan?.permissions.can_edit) && !resource.loading && !resource.error;
  const myMember = members.data?.find((member) => member.user_id === profile?.id);
  const done = items.filter((item) => item.status === "COMPLETED").length;
  const nameOf = (memberId: string | null) => {
    const member = members.data?.find((item) => item.id === memberId);
    return member ? (member.user_id === profile?.id ? "Bạn" : memberName(member)) : undefined;
  };

  const groups = useMemo(() => {
    const shown = items.filter((item) =>
      filter === "todo" ? item.status === "TODO" : filter === "done" ? item.status === "COMPLETED" : filter === "mine" ? !!myMember && item.assigned_member_id === myMember.id : true,
    );
    const byCategory = new Map<string, PackingItem[]>();
    for (const item of shown) {
      const key = item.category || "Khác";
      byCategory.set(key, [...(byCategory.get(key) ?? []), item]);
    }
    return [...byCategory.entries()].sort(([a], [b]) => categoryOrder(a, b));
  }, [items, filter, myMember]);

  async function toggle(item: PackingItem) {
    if (!plan || !canComplete || command.busy) return;
    const result = await command.run({ id: item.id, status: item.status, version: plan.plan_version }, (key) => api.trips.completePacking(id, item, plan.plan_version, key));
    if (result) await resource.reload();
    else toast.error("Tải lại danh sách rồi thử lại nhé.", { title: "Chưa cập nhật được", action: { label: "Tải lại", onPress: () => void resource.reload() } });
  }

  const openNew = () => trip && setEditing(packingForm(undefined, trip.timezone));
  const openItem = (item: PackingItem) => trip && setEditing(packingForm(item, trip.timezone));

  return (
    <Screen
      onRefresh={() => {
        void resource.reload();
        void members.reload();
      }}
      refreshing={resource.loading && !!data}
      footer={canEdit && items.length > 0 ? <Button label="Thêm vật dụng" icon={Plus} disabled={!members.data} onPress={openNew} /> : undefined}
    >
      <TopBar title="Hành lý" subtitle={trip?.name} right={canEdit ? <IconButton icon={Plus} label="Thêm vật dụng" variant="primary" disabled={!members.data} onPress={openNew} /> : undefined} />
      <ResourceState loading={resource.loading} error={resource.error} hasData={!!data} onRetry={() => void resource.reload()} />
      <ResourceState loading={members.loading} error={members.error} hasData={!!members.data} onRetry={() => void members.reload()} />

      {data && items.length > 0 && (
        <View accessible accessibilityLabel={`Đã xếp ${done} trên ${items.length} món`} className="gap-2 rounded-card bg-sun-soft p-4">
          <Text size="xs" weight="extrabold" className="uppercase tracking-[1.3px] text-sun-soft-foreground">
            Hành lý của nhóm
          </Text>
          <Text weight="extrabold" className="text-[26px] tracking-[-0.5px] text-ink">{`${done}/${items.length} món đã xếp`}</Text>
          <View className="h-2 overflow-hidden rounded-full bg-surface">
            <View style={{ width: `${(done / items.length) * 100}%` }} className="h-full rounded-full bg-primary" />
          </View>
        </View>
      )}

      {command.error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {command.error}
        </Callout>
      )}

      {data && items.length > 0 && (
        <Segmented
          label="Lọc hành lý"
          options={[
            { value: "all", label: "Tất cả" },
            { value: "todo", label: "Chưa xếp" },
            { value: "done", label: "Đã xếp" },
            ...(myMember ? [{ value: "mine" as const, label: "Của tôi" }] : []),
          ]}
          value={filter}
          onChange={setFilter}
        />
      )}

      {data && !items.length && (
        <EmptyState scene="packing" title="Chưa có gì trong vali" body="Thêm từng món, phân công ai mang gì, hoặc lấy gợi ý theo lịch trình và thời tiết.">
          {canEdit && <Button label="Thêm vật dụng" icon={Plus} disabled={!members.data} onPress={openNew} />}
          <Button label="Xem gợi ý" icon={Sparkles} variant="secondary" onPress={() => router.push({ pathname: "/trip/[id]/suggestions", params: { id } })} />
        </EmptyState>
      )}

      {groups.map(([category, rows]) => (
        <View key={category} className="gap-2">
          <Text size="xs" weight="extrabold" tone="muted" className="px-1 uppercase tracking-[1.3px]">
            {`${categoryIcon(category)}  ${category} · ${rows.filter((row) => row.status === "COMPLETED").length}/${rows.length}`}
          </Text>
          <View className="overflow-hidden rounded-xl border border-border bg-surface">
            {rows.map((item, index) => {
              const checked = item.status === "COMPLETED";
              const owner = nameOf(item.assigned_member_id);
              return (
                <View key={item.id} className={index > 0 ? "border-t border-border" : undefined}>
                  <View className="min-h-[60px] flex-row items-center gap-3 px-4 py-2.5">
                    <Checkbox checked={checked} label={`${checked ? "Bỏ đánh dấu" : "Đánh dấu đã xếp"} ${item.name}`} onChange={() => void toggle(item)} round />
                    <Pressable accessibilityRole="button" accessibilityLabel={`Sửa ${item.name}`} disabled={!canEdit} onPress={() => openItem(item)} className="flex-1 gap-0.5 active:opacity-70">
                      <Text weight="semibold" className={checked ? "text-muted-foreground line-through" : "text-ink"} numberOfLines={2}>
                        {item.name}
                      </Text>
                      <Text size="sm" tone="muted" numberOfLines={1}>
                        {[quantityLabel(item.quantity, item.unit), item.due_at && trip ? `hạn ${dateLabel(item.due_at, trip.timezone)}` : undefined, item.note].filter(Boolean).join(" · ")}
                      </Text>
                    </Pressable>
                    {owner && <Badge label={owner} tone={owner === "Bạn" ? "primary" : "neutral"} />}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ))}

      {data && items.length > 0 && !groups.length && <Text tone="muted" className="text-center">Không có món nào khớp bộ lọc.</Text>}

      {editing && data && members.data && (
        <PackingSheet
          key={editing.id ?? "new"}
          initial={editing}
          members={members.data.filter((member) => !member.left_at)}
          selfUserId={profile?.id}
          categories={tripCategories(items)}
          onClose={() => setEditing(undefined)}
          resource={resource}
        />
      )}
    </Screen>
  );
}

function PackingSheet({
  initial,
  members,
  selfUserId,
  categories,
  onClose,
  resource,
}: {
  initial: PackingForm;
  members: Membership[];
  selfUserId?: string;
  categories: string[];
  onClose: () => void;
  resource: ReturnType<typeof useTrip>;
}) {
  const { data, api, id } = resource;
  const command = useCommand();
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (key: keyof PackingForm, value: string) => {
    setForm((old) => ({ ...old, [key]: value }));
    setError(undefined);
  };

  async function save() {
    if (!data) return;
    let input;
    try {
      input = packingInput(form, { members, timezone: data.trip.timezone, planVersion: data.plan.plan_version });
    } catch (cause) {
      return setError((cause as Error).message);
    }
    const result = await command.run({ itemId: form.id, ...input }, (key) => api.trips.savePacking(id, form.id, input, key));
    if (!result) return;
    await resource.reload();
    toast.success(form.id ? "Đã lưu vật dụng." : `Đã thêm ${input.name}.`);
    onClose();
  }

  async function remove() {
    if (!data || !form.id) return;
    const itemId = form.id;
    const result = await command.run({ remove: itemId, base: data.plan.plan_version }, (key) => api.trips.removePacking(id, itemId, data.plan.plan_version, key));
    if (!result) return;
    await resource.reload();
    toast.success("Đã xóa vật dụng.");
    onClose();
  }

  return (
    <Sheet
      open
      onClose={() => !command.busy && onClose()}
      title={form.id ? "Sửa vật dụng" : "Thêm vật dụng"}
      footer={
        confirmDelete ? (
          <>
            <Button label="Xóa vật dụng này" variant="danger" loading={command.busy} onPress={() => void remove()} />
            <Button label="Giữ lại" variant="outline" disabled={command.busy} onPress={() => setConfirmDelete(false)} />
          </>
        ) : (
          <>
            <Button label={form.id ? "Lưu thay đổi" : "Thêm vào hành lý"} loading={command.busy} onPress={() => void save()} />
            {form.id && <Button label="Xóa" icon={Trash2} variant="dangerSoft" disabled={command.busy} onPress={() => setConfirmDelete(true)} />}
          </>
        )
      }
    >
      {(error || command.error) && (
        <Callout icon={CircleAlert} tone="danger" live>
          {error ?? command.error}
        </Callout>
      )}
      <TextField label="Tên vật dụng" value={form.name} onChangeText={(value) => set("name", value)} placeholder="Ví dụ: Kem chống nắng" maxLength={200} autoFocus={!form.id} />
      <View className="flex-row gap-3">
        <TextField label="Số lượng" value={form.quantity} onChangeText={(value) => set("quantity", value)} keyboardType="decimal-pad" className="w-28" />
        <TextField label="Đơn vị" value={form.unit} onChangeText={(value) => set("unit", value)} maxLength={30} className="flex-1" />
      </View>
      <View className="flex-row flex-wrap gap-2">
        {PACKING_UNITS.map((unit) => (
          <Chip key={unit} label={unit} selected={form.unit === unit} onPress={() => set("unit", unit)} />
        ))}
      </View>
      <View className="gap-2">
        <Text weight="semibold" size="sm">
          Danh mục
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {categories.map((category) => (
            <Chip key={category} label={`${categoryIcon(category)} ${category}`} selected={form.category === category} onPress={() => set("category", category)} />
          ))}
        </View>
      </View>
      <View className="gap-2">
        <Text weight="semibold" size="sm">
          Ai mang?
        </Text>
        <View className="flex-row flex-wrap gap-2">
          <Chip label="Chưa phân công" selected={!form.assignee} onPress={() => set("assignee", "")} />
          {members.map((member) => (
            <Chip key={member.id} label={memberName(member, selfUserId)} selected={form.assignee === member.id} onPress={() => set("assignee", member.id)} />
          ))}
        </View>
      </View>
      <DateTimeField label="Hạn chuẩn bị (không bắt buộc)" value={form.due} onChange={(value) => set("due", value)} />
      {!!form.due && <Button label="Bỏ hạn chuẩn bị" size="sm" variant="ghost" onPress={() => set("due", "")} />}
      <TextField label="Ghi chú" value={form.note} onChangeText={(value) => set("note", value)} multiline maxLength={5000} placeholder="Không bắt buộc" />
    </Sheet>
  );
}
