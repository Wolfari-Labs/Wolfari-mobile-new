import { router } from "expo-router";
import { Plus, Sparkles } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";

import { CircleAlert, Trash2 } from "@/shared/ui/brand-lucide";
import { useSession } from "@/features/auth/session/session-provider";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useCommand } from "@/shared/hooks/use-command";
import { useResource } from "@/shared/hooks/use-resource";
import { Badge, Button, Callout, Chip, DateTimeField, EmptyState, IconButton, ResourceState, Screen, Segmented, Sheet, Text, TextField, TopBar, toast } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import { collectPages } from "../api/pagination";
import { PackingAvatar } from "../components/packing-avatar";
import { FlyingDot, Fold, FoldBox, PackedCard, PackingCheck, PackingName, RollingNumber, type DotFlight, type ViewRef } from "../components/packing-motion";
import { useTrip } from "../hooks/use-trip";
import { memberName } from "../model/member-name";
import { categoryIcon, categoryOrder, packingForm, packingInput, packingRows, PACKING_UNITS, quantityLabel, tripCategories, type PackingForm } from "../model/packing";
import type { Membership, PackingItem } from "../types";
import { dateLabel } from "../utils";

type Filter = "all" | "todo" | "done" | "mine";
type Point = { x: number; y: number; width: number; height: number };

const place = (view: ViewRef) => new Promise<Point>((resolve) => view.measureInWindow((x, y, width, height) => resolve({ x, y, width, height })));
/** How long an item that no longer fits the filter stays, so its tick is seen. */
const LINGER = 520;

/** Group packing list: who brings what, ticked off together (web-new packing page). */
export default function PackingScreen() {
  const resource = useTrip();
  const { data, id, api } = resource;
  const { profile } = useSession();
  const command = useCommand();
  const members = useResource(useCallback((signal: AbortSignal) => collectPages((cursor) => api.trips.members(id, cursor, signal), signal), [api, id]));
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<{ form: PackingForm; taken: Set<string | null> }>();

  const plan = data?.plan;
  const trip = data?.trip;
  const items = useMemo(() => plan?.packing_items ?? [], [plan]);
  const canEdit = !!plan?.permissions.can_edit && !resource.loading && !resource.error;
  const canComplete = !!(plan?.permissions.can_complete ?? plan?.permissions.can_edit) && !resource.loading && !resource.error;
  const myMember = members.data?.find((member) => member.user_id === profile?.id);
  const allowed = (item: PackingItem) => item.can_change_completion ??
    (!!plan?.permissions.can_edit || !item.assigned_member_id || item.assigned_member_id === myMember?.id);
  /** What was tapped but is not saved yet: shown at once, and sent to the server one by one. */
  const [wanted, setWanted] = useState<Record<string, boolean>>({});
  const [sending, setSending] = useState(false);
  const [lingering, setLingering] = useState<Record<string, number>>({});
  /** Dots on their way to the bar; one without a route is still being measured. */
  const [flights, setFlights] = useState<(Partial<DotFlight> & { id: number; item: string })[]>([]);
  const flown = useRef(0);
  const page = useRef<ViewRef>(null);
  const bar = useRef<ViewRef>(null);
  const boxes = useRef(new Map<string, ViewRef>());
  const { reduceMotion } = useAccessibilityPreferences();
  const { height: pageHeight } = useWindowDimensions();
  const packed = (item: PackingItem) => wanted[item.id] ?? item.status === "COMPLETED";
  const done = items.filter(packed).length;
  const landed = Math.max(0, done - flights.length);
  const byMember = useMemo(() => new Map(members.data?.map((member) => [member.id, member])), [members.data]);
  const carrier = (item: PackingItem) => {
    const member = item.assigned_member_id ? byMember.get(item.assigned_member_id) : undefined;
    const self = !!member && member.user_id === profile?.id;
    const name = self ? profile.full_name : member ? memberName(member) : "Bạn đồng hành";
    return { item, member, name, label: self ? "Bạn" : name };
  };

  const groups = useMemo(() => {
    const byCategory = new Map<string, PackingItem[]>();
    for (const item of items) {
      const key = item.category || "Khác";
      if (!byCategory.has(key)) byCategory.set(key, []);
      byCategory.get(key)!.push(item);
    }
    return [...byCategory.entries()].sort(([a], [b]) => categoryOrder(a, b))
      .map(([category, entries]) => ({ category, entries, rows: packingRows(entries) }));
  }, [items]);
  const fits = (item: PackingItem) =>
    filter === "todo" ? !packed(item) : filter === "done" ? packed(item) : filter === "mine" ? !!myMember && item.assigned_member_id === myMember.id : true;
  const shown = (item: PackingItem) => !!lingering[item.id] || fits(item);

  async function send(item: PackingItem) {
    if (!plan) return;
    // The previous tick may have refreshed a reassignment while this one was queued.
    if (!allowed(item)) {
      setWanted((old) => {
        const { [item.id]: _cancelled, ...rest } = old;
        return rest;
      });
      setFlights((old) => old.filter((flight) => flight.item !== item.id));
      toast.info("Phân công đã đổi. Bạn không còn quyền đánh dấu vật dụng này.");
      return;
    }
    setSending(true);
    const result = await command.run({ id: item.id, status: item.status, version: plan.plan_version }, (key) => api.trips.completePacking(id, item, plan.plan_version, key));
    const fresh = result && (await resource.reload());
    setSending(false);
    if (fresh) {
      // Another tap may have come in while this one was saved.
      const saved = item.status !== "COMPLETED";
      setWanted((old) => {
        if (old[item.id] !== saved) return old;
        const { [item.id]: _saved, ...rest } = old;
        return rest;
      });
      return;
    }
    setWanted({});
    setFlights([]);
    if (!result) toast.error("Tải lại danh sách rồi thử lại nhé.", { title: "Chưa cập nhật được", action: { label: "Tải lại", onPress: () => void resource.reload() } });
  }
  // Every save needs the plan version the one before it returned, so they go one at a time.
  const next = items.find((item) => wanted[item.id] !== undefined && wanted[item.id] !== (item.status === "COMPLETED"));
  const ready = !!next && canComplete && !sending && !command.busy;
  useEffect(() => {
    if (ready && next) void send(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one send for each item and state
  }, [ready, next?.id, next?.status]);

  const land = useCallback((flight: number) => setFlights((old) => old.filter((item) => item.id !== flight)), []);
  async function fly(itemId: string, count: number) {
    const box = boxes.current.get(itemId);
    if (reduceMotion || !box || !bar.current || !page.current) return;
    const flight = ++flown.current;
    // The count waits for the dot from the first moment.
    setFlights((old) => [...old, { id: flight, item: itemId }]);
    const [root, start, end] = await Promise.all([place(page.current), place(box), place(bar.current)]);
    // Nothing to fly to while the bar is scrolled out of sight.
    if (!end.width || end.y < root.y + 24 || end.y > root.y + pageHeight) return land(flight);
    const route = {
      id: flight,
      item: itemId,
      from: { x: start.x + start.width / 2 - root.x, y: start.y + start.height / 2 - root.y },
      to: { x: end.x + (end.width * Math.min(1, count / items.length)) - root.x, y: end.y + end.height / 2 - root.y },
    };
    setFlights((old) => old.map((item) => (item.id === flight ? route : item)));
  }

  function toggle(item: PackingItem) {
    if (!plan || !(canComplete || sending) || !allowed(item)) return;
    const to = !packed(item);
    if (to) void fly(item.id, done + 1);
    else setFlights((old) => old.filter((flight) => flight.item !== item.id));
    setWanted((old) => ({ ...old, [item.id]: to }));
    setLingering((old) => ({ ...old, [item.id]: (old[item.id] ?? 0) + 1 }));
    setTimeout(
      () =>
        setLingering((old) => {
          const { [item.id]: count = 0, ...rest } = old;
          return count > 1 ? { ...rest, [item.id]: count - 1 } : rest;
        }),
      LINGER,
    );
  }

  const openNew = () => trip && setEditing({ form: packingForm(undefined, trip.timezone), taken: new Set() });
  function openItem(item: PackingItem, row: PackingItem[]) {
    if (!trip) return;
    // Additional IDs create new copies. Never resubmit another carrier's existing copy.
    const taken = new Set(row.filter((other) => other.id !== item.id).map((other) => other.assigned_member_id));
    setEditing({ form: packingForm(item, trip.timezone), taken });
  }

  function check(item: PackingItem, owner?: string) {
    const checked = packed(item);
    return (
      <PackingCheck
        disabled={!(canComplete || sending) || !allowed(item)}
        checked={checked}
        label={`${checked ? "Bỏ đánh dấu" : "Đánh dấu đã xếp"} ${item.name}${owner ? ` · ${owner}` : ""}`}
        boxRef={(view) => {
          if (view) boxes.current.set(item.id, view);
          else boxes.current.delete(item.id);
        }}
        onPress={() => toggle(item)}
      />
    );
  }

  return (
    <View ref={page} collapsable={false} className="flex-1">
      <Screen
        onRefresh={() => Promise.all([resource.reload(), members.reload()])}
        refreshing={resource.loading && !!data}
        footer={canEdit && items.length > 0 ? <Button label="Thêm vật dụng" icon={Plus} disabled={!members.data} onPress={openNew} /> : undefined}
      >
        <TopBar title="Hành lý" subtitle={trip?.name} right={canEdit ? <IconButton icon={Plus} label="Thêm vật dụng" variant="primary" disabled={!members.data} onPress={openNew} /> : undefined} />
        <ResourceState loading={resource.loading} error={resource.error} hasData={!!data} onRetry={() => void resource.reload()} />
        <ResourceState loading={members.loading} error={members.error} hasData={!!members.data} onRetry={() => void members.reload()} />

        {data && items.length > 0 && (
          <PackedCard
            done={done}
            landed={landed}
            total={items.length}
            barRef={(view) => {
              bar.current = view;
            }}
          />
        )}

        {command.error && (
          <Callout icon={CircleAlert} tone="danger" live>
            {command.error}
          </Callout>
        )}

        {data && items.length > 0 && (
          <Segmented
            glide
            label="Lọc hành lý"
            options={[
              { value: "all", label: "Tất cả" },
              { value: "todo", label: "Chưa xếp" },
              { value: "done", label: "Đã xếp" },
              ...(myMember ? [{ value: "mine" as const, label: "Của tôi" }] : []),
            ]}
            value={filter}
            onChange={(value) => {
              setLingering({});
              setFilter(value);
            }}
          />
        )}

        {data && !items.length && (
          <EmptyState scene="packing" title="Chưa có gì trong vali" body="Thêm từng món, phân công ai mang gì, hoặc lấy gợi ý theo lịch trình và thời tiết.">
            {canEdit && <Button label="Thêm vật dụng" icon={Plus} disabled={!members.data} onPress={openNew} />}
            <Button label="Xem gợi ý" icon={Sparkles} variant="secondary" onPress={() => router.push({ pathname: "/trip/[id]/suggestions", params: { id } })} />
          </EmptyState>
        )}

        {groups.length > 0 && (
          // The room between two groups belongs to the fold of the lower one.
          <View className="-mt-4">
            {groups.map(({ category, entries, rows }) => {
              const first = rows.find((row) => row.some(shown));
              const count = entries.filter(packed).length;
              return (
                <View key={category}>
                  <Fold open={!!first}>
                    <View accessible accessibilityLabel={`${category}, đã xếp ${count} trên ${entries.length}`} className="flex-row items-center px-1 pb-2 pt-4">
                      <Text size="xs" weight="extrabold" tone="muted" className="leading-[16px] uppercase tracking-[1.3px]">{`${categoryIcon(category)}  ${category} · `}</Text>
                      <RollingNumber value={count} height={16}>
                        {(value) => (
                          <Text size="xs" weight="extrabold" tone="muted" className="leading-[16px] tracking-[1.3px]">
                            {value}
                          </Text>
                        )}
                      </RollingNumber>
                      <Text size="xs" weight="extrabold" tone="muted" className="leading-[16px] tracking-[1.3px]">{`/${entries.length}`}</Text>
                    </View>
                  </Fold>
                  <FoldBox open={!!first}>
                    {rows.map((row) => {
                      const visible = row.filter(shown);
                      // Keep content mounted while Fold animates the last assignment away.
                      const displayed = visible.length ? visible : row;
                      const item = displayed[0];
                      const multi = displayed.length > 1;
                      const owners = displayed.map(carrier);
                      const details = (
                        <>
                          <PackingName name={item.name} packed={displayed.every(packed)} />
                          <Text size="sm" tone="muted" numberOfLines={1}>
                            {[quantityLabel(item.quantity, item.unit), item.due_at && trip ? `hạn ${dateLabel(item.due_at, trip.timezone)}` : undefined, item.note].filter(Boolean).join(" · ")}
                          </Text>
                        </>
                      );
                      return (
                        <Fold key={row[0].id} open={visible.length > 0}>
                          <View className={cn("min-h-[61px] flex-row items-center gap-3 border-t px-4", multi ? "py-1" : "py-2.5", (first ?? rows[0]) !== row ? "border-border" : "border-transparent")}>
                            {multi ? (
                              <>
                                <View className="min-w-0 flex-1 gap-0.5">
                                  {details}
                                  <Text size="xs" weight="semibold" tone="muted" numberOfLines={1}>
                                    {owners.map(({ label }) => label).join(", ")}
                                  </Text>
                                </View>
                                <ScrollView horizontal alwaysBounceHorizontal={false} style={{ flexGrow: 0, maxWidth: "50%" }}>
                                  {owners.map(({ item: copy, member, name, label }) => (
                                    <View key={copy.id} className="w-11 items-center">
                                      <Pressable
                                        accessibilityRole={canEdit ? "button" : "image"}
                                        accessibilityLabel={canEdit ? `Sửa ${copy.name} · ${label}` : label}
                                        disabled={!canEdit}
                                        onPress={() => openItem(copy, row)}
                                        className="h-11 w-11 items-center justify-center active:opacity-70"
                                      >
                                        <PackingAvatar member={member} name={name} />
                                      </Pressable>
                                      <View className={cn("h-11 w-11 items-center justify-center", !allowed(copy) && "opacity-50")}>
                                        {check(copy, label)}
                                      </View>
                                    </View>
                                  ))}
                                </ScrollView>
                              </>
                            ) : (
                              <>
                                {check(item)}
                                <Pressable accessibilityRole="button" accessibilityLabel={`Sửa ${item.name}`} disabled={!canEdit} onPress={() => openItem(item, row)} className="flex-1 gap-0.5 active:opacity-70">
                                  {details}
                                </Pressable>
                                {owners[0].member && <Badge label={owners[0].label} tone={owners[0].label === "Bạn" ? "primary" : "neutral"} />}
                              </>
                            )}
                          </View>
                        </Fold>
                      );
                    })}
                  </FoldBox>
                </View>
              );
            })}
          </View>
        )}

        {data && items.length > 0 && !items.some(shown) && <Text tone="muted" className="text-center">Không có món nào khớp bộ lọc.</Text>}

        {editing && data && members.data && (
          <PackingSheet
            key={editing.form.id ?? "new"}
            initial={editing.form}
            members={members.data.filter((member) => !member.left_at && !editing.taken.has(member.id))}
            selfUserId={profile?.id}
            categories={tripCategories(items)}
            onClose={() => setEditing(undefined)}
            resource={resource}
          />
        )}
      </Screen>
      <View pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill}>
        {flights.map(({ id: flight, from, to }) => from && to && (
          <FlyingDot key={flight} id={flight} from={from} to={to} onLand={land} />
        ))}
      </View>
    </View>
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
  const [baseVersion] = useState(data?.plan.plan_version);
  const stale = !!form.id && baseVersion !== data?.plan.plan_version;
  const blocked = stale || resource.loading || !!resource.error || !data?.plan.permissions.can_edit;
  const [error, setError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const selected = form.assignee ? [form.assignee, ...(form.additional ?? [])] : [];
  const all = members.length > 0 && members.every(({ id }) => selected.includes(id));
  function assign(ids: string[]) {
    const original = initial.assignee;
    const primary = ids.includes(original) ? original : (ids[0] ?? "");
    setForm((old) => ({ ...old, assignee: primary, additional: ids.filter((id) => id !== primary) }));
    setError(undefined);
  }
  const set = (key: Exclude<keyof PackingForm, "additional">, value: string) => {
    setForm((old) => ({ ...old, [key]: value }));
    setError(undefined);
  };

  async function save() {
    if (!data || blocked) return;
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
    if (!data || !form.id || blocked) return;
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
        stale ? (
          <>
            <Callout tone="warning">Kế hoạch đã thay đổi khi bạn đang sửa. Đóng bản nháp và mở lại vật dụng để kiểm tra thông tin mới.</Callout>
            <Button label="Đóng bản nháp" variant="outline" disabled={command.busy} onPress={onClose} />
          </>
        ) : confirmDelete ? (
          <>
            <Button label="Xóa vật dụng này" variant="danger" disabled={blocked} loading={command.busy} onPress={() => void remove()} />
            <Button label="Giữ lại" variant="outline" disabled={command.busy} onPress={() => setConfirmDelete(false)} />
          </>
        ) : (
          <>
            <Button label={form.id ? "Lưu thay đổi" : "Thêm vào hành lý"} disabled={blocked} loading={command.busy} onPress={() => void save()} />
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
          <Chip label="Chưa phân công" selected={!selected.length} onPress={() => assign([])} />
          {!!members.length && <Chip label="Chọn tất cả" selected={all} onPress={() => assign(all ? [] : members.map(({ id }) => id))} />}
          {members.map((member) => (
            <Chip key={member.id} label={memberName(member, selfUserId)} selected={selected.includes(member.id)}
              onPress={() => assign(selected.includes(member.id) ? selected.filter((id) => id !== member.id) : [...selected, member.id])} />
          ))}
        </View>
      </View>
      <DateTimeField label="Hạn chuẩn bị (không bắt buộc)" value={form.due} onChange={(value) => set("due", value)} />
      {!!form.due && <Button label="Bỏ hạn chuẩn bị" size="sm" variant="ghost" onPress={() => set("due", "")} />}
      <TextField label="Ghi chú" value={form.note} onChangeText={(value) => set("note", value)} multiline maxLength={5000} placeholder="Không bắt buộc" />
    </Sheet>
  );
}
