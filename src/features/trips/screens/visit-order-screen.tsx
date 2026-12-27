import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { useCommand } from "@/shared/hooks/use-command";
import { Button, Callout, Card, CheckRow, Chip, DateTimeField, EmptyState, ResourceState, Screen, Segmented, Switch, Text, TextField, TopBar, toast } from "@/shared/ui";
import { CircleAlert, Info, Route } from "@/shared/ui/brand-lucide";
import { cn } from "@/shared/ui/cn";
import { Disclosure } from "@/shared/ui/disclosure";
import { useTrip } from "../hooks/use-trip";
import { changesPlan, defaultHours, visitChoices, visitError, visitNotes, visitRequest, visitRows, type ApplyMode, type VisitForm, type VisitPreview } from "../model/visit-order";
import type { Activity, Plan, RouteMode, Trip } from "../types";
import { calendarLabel, dateKey, timeLabel, tripDays } from "../utils";

const MODES: { value: RouteMode; label: string }[] = [
  { value: "DRIVING", label: "Xe máy, ô tô" },
  { value: "WALKING", label: "Đi bộ" },
  { value: "CYCLING", label: "Xe đạp" },
];
const CHANGES: { value: ApplyMode; label: string }[] = [
  { value: "ORDER_AND_TIME", label: "Thứ tự và giờ" },
  { value: "ORDER_ONLY", label: "Chỉ thứ tự" },
];

/** Suggested visiting order of one day: choose, look at the proposal, then apply it or leave the plan alone. */
export default function VisitOrderScreen() {
  const resource = useTrip();
  const { data } = resource;
  if (!data)
    return (
      <Screen>
        <TopBar title="Gợi ý thứ tự ghé thăm" />
        <ResourceState loading={resource.loading} error={resource.error} hasData={false} onRetry={() => void resource.reload()} />
      </Screen>
    );
  return <VisitOrder resource={resource} trip={data.trip} plan={data.plan} />;
}

function newForm(day: string, plan: Plan, trip: Trip): VisitForm {
  return { day, ...defaultHours(plan, day, trip), mode: "DRIVING", applyMode: "ORDER_AND_TIME", retime: false, picked: visitChoices(plan, day, trip.timezone).today.map((item) => item.id), minutes: {} };
}

function VisitOrder({ resource, trip, plan }: { resource: ReturnType<typeof useTrip>; trip: Trip; plan: Plan }) {
  const { api, id } = resource;
  const { day: linked } = useLocalSearchParams<{ day?: string }>();
  const days = tripDays(trip);
  const [form, setForm] = useState<VisitForm>(() => {
    const today = dateKey(new Date().toISOString(), trip.timezone);
    return newForm(days.find((day) => day === linked) ?? days.find((day) => day === today) ?? days[0], plan, trip);
  });
  const [preview, setPreview] = useState<VisitPreview>();
  const [issue, setIssue] = useState<string>();
  // After a lost answer the plan may already hold the change: only the same request may be sent again.
  const [uncertain, setUncertain] = useState(false);
  const command = useCommand();
  const { today, loose } = visitChoices(plan, form.day, trip.timezone);
  const change = (next: Partial<VisitForm>) => {
    setForm((old) => ({ ...old, ...next }));
    setIssue(undefined);
  };
  const canEdit = plan.permissions.can_edit;

  async function look() {
    const result = visitRequest(form, plan, trip);
    if ("issue" in result) return setIssue(result.issue);
    setIssue(undefined);
    setUncertain(false);
    const value = await command.run({ preview: result.request }, () =>
      api.trips.previewVisitOrder(id, result.request).catch((cause: unknown) => {
        setIssue(visitError(cause));
        throw cause;
      }),
    );
    if (value) setPreview(value);
    else void resource.refresh();
  }

  async function apply(current: VisitPreview) {
    setIssue(undefined);
    const input = { item_ids: current.apply_groups.map((group) => group.item_id), expected_plan_version: current.base_plan_version };
    const done = await command.run({ apply: current.id, input }, (key) =>
      api.trips.applyVisitOrder(current.id, input, key).catch((cause: unknown) => {
        const status = (cause as { status?: number }).status ?? 0;
        setUncertain(status < 400 || status >= 500);
        setIssue(visitError(cause));
        throw cause;
      }),
    );
    if (!done) return void resource.refresh();
    toast.success("Lịch trình đã theo thứ tự mới.", { title: "Đã áp dụng" });
    void resource.refresh();
    leave();
  }
  const leave = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/trip/[id]/itinerary", params: { id } }));

  if (preview) {
    const stale = !uncertain && preview.base_plan_version !== plan.plan_version;
    const useful = changesPlan(preview);
    const rows = visitRows(preview, plan, trip.timezone);
    const notes = visitNotes(preview);
    const out = rows.filter((row) => row.tone === "out").length;
    const back = () => {
      setPreview(undefined);
      setIssue(undefined);
      setUncertain(false);
    };
    return (
      <Screen
        footer={
          <>
            {(issue || stale) && (
              <Callout icon={CircleAlert} tone={stale ? "warning" : "danger"} live>
                {stale ? "Lịch trình vừa thay đổi. Hãy xem đề xuất mới." : issue!}
              </Callout>
            )}
            {stale ? (
              <Button label="Xem đề xuất mới" icon={Route} loading={command.busy} onPress={() => void look()} />
            ) : (
              canEdit && useful && <Button label="Áp dụng cho lịch trình" loading={command.busy} disabled={!preview.applicable || !preview.can_apply} onPress={() => void apply(preview)} />
            )}
            <Button label="Chỉnh lựa chọn" variant="ghost" size="md" disabled={command.busy} onPress={back} />
          </>
        }
      >
        <TopBar title="Thứ tự đề xuất" subtitle={calendarLabel(preview.day_results[0].scheduled_date)} onBack={back} />
        {!canEdit && <Callout icon={Info}>Bạn đang xem đề xuất. Người có quyền chỉnh sửa lịch trình mới áp dụng được.</Callout>}
        {!useful && <Callout icon={Info}>{out ? "Chưa có thay đổi nào áp dụng được. Xem lý do ở từng hoạt động." : "Thứ tự hiện tại đã hợp lý, không cần đổi."}</Callout>}
        {preview.scope.apply_mode === "ORDER_ONLY" && useful && <Text size="sm" tone="muted">Giờ dưới đây chỉ để tham khảo. Khi áp dụng, app chỉ đổi thứ tự.</Text>}
        <Card className="gap-4 p-4">
          {rows.map((row, index) => (
            <View key={row.id} accessible className="flex-row items-start gap-3">
              <View className={cn("h-7 w-7 items-center justify-center rounded-full", row.tone === "out" ? "bg-warning-soft" : "bg-primary-soft")}>
                <Text size="sm" weight="bold" tone={row.tone === "out" ? "warning" : "primary"}>{row.tone === "out" ? "–" : String(index + 1)}</Text>
              </View>
              <View className="flex-1 gap-0.5">
                <Text weight="bold">{row.title}</Text>
                {row.time && (
                  <Text size="sm">
                    {row.time}
                    {row.oldTime && <Text size="sm" tone="muted">{`  (trước là ${row.oldTime})`}</Text>}
                  </Text>
                )}
                {row.note && <Text size="sm" tone={row.tone === "out" || row.tone === "check" ? "warning" : "muted"}>{row.note}</Text>}
              </View>
            </View>
          ))}
        </Card>
        {notes.length > 0 && <Disclosure title="Lưu ý khi xem đề xuất" points={notes} />}
        <Text size="xs" tone="muted">{`Đề xuất dùng được đến ${timeLabel(preview.expires_at, trip.timezone)}.`}</Text>
      </Screen>
    );
  }

  const row = (item: Activity) => {
    const checked = form.picked.includes(item.id);
    return (
      <View key={item.id} className="gap-2">
        <CheckRow
          label={item.starts_at ? `${item.title} · ${timeLabel(item.starts_at, trip.timezone)}${item.ends_at ? `–${timeLabel(item.ends_at, trip.timezone)}` : ""}` : item.title}
          checked={checked}
          disabled={command.busy}
          onChange={(on) => change({ picked: on ? [...form.picked, item.id] : form.picked.filter((value) => value !== item.id) })}
        />
        {checked && !item.starts_at && (
          <View className="pl-9">
            <TextField
              label={`Thời lượng ghé ${item.title}, tính bằng phút`}
              hideLabel
              placeholder="Ở lại bao lâu? (phút)"
              keyboardType="number-pad"
              maxLength={4}
              editable={!command.busy}
              value={form.minutes[item.id] ?? ""}
              onChangeText={(value) => change({ minutes: { ...form.minutes, [item.id]: value.replace(/\D/g, "") } })}
            />
          </View>
        )}
      </View>
    );
  };
  const placing = form.applyMode === "ORDER_AND_TIME";
  return (
    <Screen
      onRefresh={resource.reload}
      refreshing={resource.loading}
      footer={
        <>
          {issue && (
            <Callout icon={CircleAlert} tone="danger" live>
              {issue}
            </Callout>
          )}
          <Button label={command.busy ? "Đang tìm thứ tự" : "Xem đề xuất"} icon={Route} loading={command.busy} disabled={!today.length && !(placing && loose.length)} onPress={() => void look()} />
        </>
      }
    >
      <TopBar title="Gợi ý thứ tự ghé thăm" subtitle={trip.name} />
      <Text tone="muted">Wolfari xem khoảng cách, giờ mở cửa và giờ rảnh rồi đề xuất thứ tự. Lịch chỉ thay đổi khi bạn bấm Áp dụng.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingVertical: 2 }}>
        {days.map((day, index) => (
          <Chip
            key={day}
            label={`Ngày ${index + 1} · ${calendarLabel(day).slice(0, 5)}`}
            selected={day === form.day}
            onPress={() => {
              if (command.busy || day === form.day) return;
              setIssue(undefined);
              setForm({ ...newForm(day, plan, trip), mode: form.mode, applyMode: form.applyMode, retime: form.retime });
            }}
          />
        ))}
      </ScrollView>

      {!today.length && !loose.length ? (
        <EmptyState scene="ideas" title="Ngày này chưa có hoạt động" body="Thêm ít nhất hai hoạt động rồi quay lại để xếp thứ tự." />
      ) : (
        <>
          <Card className="gap-3 p-4">
            <Text weight="bold">Hoạt động muốn xếp</Text>
            {today.map(row)}
            {!today.length && <Text size="sm" tone="muted">Ngày này chưa có hoạt động nào.</Text>}
            {placing && loose.length > 0 && (
              <>
                <Text size="sm" weight="bold" tone="muted">Chưa xếp ngày</Text>
                {loose.map(row)}
              </>
            )}
          </Card>
          <Card className="gap-4 p-4">
            <View className="flex-row gap-3">
              <View className="flex-1">
                <DateTimeField label="Bắt đầu từ" mode="time" value={form.from} disabled={command.busy} onChange={(from) => change({ from })} />
              </View>
              <View className="flex-1">
                <DateTimeField label="Đến" mode="time" value={form.to} disabled={command.busy} onChange={(to) => change({ to })} />
              </View>
            </View>
            <View className="gap-2">
              <Text size="sm" weight="semibold">Di chuyển bằng</Text>
              <Segmented label="Di chuyển bằng" options={MODES} value={form.mode} onChange={(mode) => change({ mode })} />
            </View>
            <View className="gap-2">
              <Text size="sm" weight="semibold">Thay đổi</Text>
              <Segmented label="Thay đổi" options={CHANGES} value={form.applyMode} onChange={(applyMode) => change({ applyMode })} />
            </View>
            {placing && (
              <View className="flex-row items-center gap-3">
                <View className="flex-1 gap-0.5">
                  <Text weight="semibold">Cho đổi giờ đã đặt</Text>
                  <Text size="sm" tone="muted">Tắt để giữ nguyên giờ của những hoạt động đã có giờ.</Text>
                </View>
                <Switch label="Cho đổi giờ đã đặt" value={form.retime} disabled={command.busy} onValueChange={(retime) => change({ retime })} />
              </View>
            )}
          </Card>
        </>
      )}
    </Screen>
  );
}
