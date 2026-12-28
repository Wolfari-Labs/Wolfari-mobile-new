import { router } from "expo-router";
import { X } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";

import { BellRing, CircleAlert, Search } from "@/shared/ui/brand-lucide";
import type { PersonalReminder } from "@/features/notifications/api";
import { errorMessage } from "@/shared/api/errors";
import { useCommand } from "@/shared/hooks/use-command";
import { useResource } from "@/shared/hooks/use-resource";
import { Badge, Button, Callout, Card, Chip, DateTimeField, IconTile, ResourceState, Screen, Segmented, Sheet, Text, TextField, TopBar, toast, type Tone } from "@/shared/ui";
import { Disclosure } from "@/shared/ui/disclosure";
import { useTrip } from "../hooks/use-trip";
import { defaultReminderTime, reminderInput, reminderPresets, reminderSources, type ReminderSource } from "../model/reminders";
import { dateLabel, timeLabel } from "../utils";

const PAGE = 8;
const STATUS: Record<PersonalReminder["status"], { label: string; tone: Tone }> = {
  PENDING: { label: "Chờ đến giờ", tone: "info" },
  PROCESSING: { label: "Đang xử lý", tone: "warning" },
  SENT: { label: "Đã gửi", tone: "success" },
  CANCELLED: { label: "Đã hủy", tone: "neutral" },
  FAILED: { label: "Chưa gửi được", tone: "danger" },
};

/** Personal reminders for one trip: what is scheduled first, then a short pick → one-tap time. */
export default function RemindersScreen() {
  const trip = useTrip();
  const { api, id, data } = trip;
  const reminders = useResource(useCallback((signal: AbortSignal) => api.notifications.reminders(id, signal), [api, id]));
  const command = useCommand();
  const [type, setType] = useState<"ACTIVITY" | "PACKING">("ACTIVITY");
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [preset, setPreset] = useState("custom");
  const [error, setError] = useState<string>();
  const [cancelling, setCancelling] = useState<PersonalReminder>();
  const [shown, setShown] = useState(PAGE);

  const tz = data?.trip.timezone ?? "Asia/Ho_Chi_Minh";
  const sources = data ? reminderSources(data.plan) : [];
  const available = sources.filter((item) => item.type === type);
  const search = query.trim().toLocaleLowerCase("vi");
  const visible = available.filter((item) => item.label.toLocaleLowerCase("vi").includes(search));
  const source = available.find((item) => item.id === selected);
  const presets = source ? reminderPresets(source, tz) : [];
  const archived = data?.trip.lifecycle === "ARCHIVED";
  const enabled = !!data && !archived && !trip.loading && !trip.error;

  const labelOf = (row: PersonalReminder) =>
    row.source_type === "PACKING"
      ? (data?.plan.packing_items.find((item) => item.id === row.source_id)?.name ?? "Nhắc hành lý")
      : (data?.plan.activities.find((item) => item.id === row.source_id)?.title ?? "Nhắc hoạt động");
  const rows = [...(reminders.data ?? [])].sort((a, b) => Date.parse(a.remind_at) - Date.parse(b.remind_at));
  const upcoming = rows.filter((row) => row.status === "PENDING" || row.status === "PROCESSING");
  const past = rows.filter((row) => !upcoming.includes(row)).reverse();

  function clearFeedback() {
    setError(undefined);
    command.clearError();
  }
  function choose(item: ReminderSource) {
    setSelected(item.id);
    const options = reminderPresets(item, tz);
    const pick = options.find((option) => option.key === "1h") ?? options[0];
    const value = pick ? { date: pick.date, time: pick.time } : defaultReminderTime(item, tz);
    setPreset(pick?.key ?? "custom");
    setDate(value.date);
    setTime(value.time);
    clearFeedback();
  }

  async function create() {
    if (!enabled || !data || command.busy) return;
    clearFeedback();
    try {
      const input = reminderInput(source, date, time, data.trip.timezone);
      const result = await command.run(input, (key) => api.notifications.createReminder(id, input, key));
      if (result) {
        setSelected("");
        toast.success(`Sẽ nhắc bạn lúc ${time} · ${date}.`, { title: "Đã lưu lịch nhắc" });
        await reminders.reload();
      }
    } catch (cause) {
      setError(errorMessage(cause, "Kiểm tra giờ nhắc."));
    }
  }

  async function cancel(row: PersonalReminder) {
    clearFeedback();
    const result = await command.run({ cancel: row.id }, () => api.notifications.cancelReminder(id, row.id));
    setCancelling(undefined);
    if (result) {
      toast.info("Đã hủy lịch nhắc.");
      await reminders.reload();
    }
  }

  const packing = type === "PACKING";
  const page = visible.slice(0, shown);
  const groups = [...new Set(page.map((item) => dateLabel(item.at, tz)))];

  return (
    <Screen
      onRefresh={() => Promise.all([trip.reload(), reminders.reload()])}
      refreshing={(trip.loading && !!data) || (reminders.loading && !!reminders.data)}
    >
      <TopBar title="Lịch nhắc của tôi" subtitle={data?.trip.name} />
      <ResourceState loading={trip.loading} error={trip.error} hasData={!!data} onRetry={() => void trip.reload()} />

      <Card className="flex-row items-center gap-3 p-4">
        <IconTile icon={BellRing} tone="primary" size={46} />
        <View className="flex-1 gap-0.5">
          <Text weight="bold">{upcoming.length ? `${upcoming.length} lịch nhắc đang chờ` : "Chưa có lịch nhắc nào chờ"}</Text>
          <Text size="sm" tone="muted">
            Chỉ mình bạn nhận được các lịch nhắc này.
          </Text>
        </View>
      </Card>

      <ResourceState loading={reminders.loading} error={reminders.error} hasData={!!reminders.data} onRetry={() => void reminders.reload()} />
      {upcoming.map((row) => (
        <ReminderRow key={row.id} row={row} label={labelOf(row)} tz={tz} busy={command.busy} onCancel={() => setCancelling(row)} />
      ))}

      {archived && <Callout tone="neutral">Chuyến đi đã lưu trữ. Bạn vẫn xem lại được các lịch nhắc đã đặt.</Callout>}

      {data && !archived && (
        <Card className="gap-4 p-4">
          <Text weight="extrabold" size="lg" accessibilityRole="header" className="text-ink">
            Đặt lịch nhắc mới
          </Text>
          <Segmented
            label="Loại lịch nhắc"
            options={[
              { value: "ACTIVITY", label: "Hoạt động" },
              { value: "PACKING", label: "Hành lý" },
            ]}
            value={type}
            onChange={(value) => {
              if (command.busy || value === type) return;
              setType(value);
              setShown(PAGE);
              setSelected("");
              clearFeedback();
            }}
          />
          {source ? (
            <>
              <View className="flex-row items-center gap-3 rounded-lg bg-primary-soft p-3.5">
                <View className="flex-1 gap-0.5">
                  <Text weight="bold">{source.label}</Text>
                  <Text size="sm" tone="muted">{`${source.type === "PACKING" ? "Hạn chuẩn bị" : "Bắt đầu"} ${timeLabel(source.at, tz)} · ${dateLabel(source.at, tz)}`}</Text>
                </View>
                <Button label="Đổi" size="sm" variant="ghost" disabled={command.busy} onPress={() => setSelected("")} />
              </View>
              <Text size="xs" weight="extrabold" tone="muted" className="uppercase tracking-[1.3px]">
                Nhắc tôi
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {presets.map((option) => (
                  <Chip
                    key={option.key}
                    label={`${option.label} · ${option.time}`}
                    selected={preset === option.key}
                    onPress={() => {
                      setPreset(option.key);
                      setDate(option.date);
                      setTime(option.time);
                      clearFeedback();
                    }}
                  />
                ))}
                <Chip label="Tùy chỉnh" selected={preset === "custom"} onPress={() => setPreset("custom")} />
              </View>
              {preset === "custom" ? (
                <View className="flex-row gap-3">
                  <View className="flex-1">
                    <DateTimeField label="Ngày nhắc" value={date} onChange={setDate} disabled={command.busy} />
                  </View>
                  <View className="flex-1">
                    <DateTimeField label="Giờ nhắc" mode="time" value={time} onChange={setTime} disabled={command.busy} />
                  </View>
                </View>
              ) : (
                <Text size="sm" tone="muted">{`Nhắc lúc ${time} · ${date}`}</Text>
              )}
              {(error || command.error) && (
                <Callout icon={CircleAlert} tone="danger" live>
                  {error ?? command.error}
                </Callout>
              )}
              <Button label="Lưu lịch nhắc" icon={BellRing} disabled={!enabled} loading={command.busy} onPress={() => void create()} />
            </>
          ) : available.length ? (
            <>
              <TextField
                label={packing ? "Tìm vật dụng" : "Tìm hoạt động"}
                hideLabel
                placeholder={packing ? "Tìm vật dụng" : "Tìm hoạt động"}
                icon={Search}
                value={query}
                onChangeText={(value) => {
                  setQuery(value);
                  setShown(PAGE);
                }}
                right={query ? <Button label="Xóa" size="sm" variant="ghost" icon={X} onPress={() => setQuery("")} /> : undefined}
                maxLength={200}
              />
              {!visible.length && <Text tone="muted">{`Không tìm thấy ${packing ? "vật dụng" : "hoạt động"} phù hợp.`}</Text>}
              {groups.map((group) => (
                <View key={group} className="gap-1.5">
                  <Text size="sm" weight="bold" tone="muted">
                    {group}
                  </Text>
                  {page
                    .filter((item) => dateLabel(item.at, tz) === group)
                    .map((item) => (
                      <Pressable
                        key={item.id}
                        accessibilityRole="button"
                        accessibilityLabel={item.label}
                        accessibilityHint={`${timeLabel(item.at, tz)}. Chọn để đặt giờ nhắc`}
                        disabled={command.busy}
                        onPress={() => choose(item)}
                        className="min-h-12 flex-row items-center gap-3 rounded-lg bg-surface-muted px-3.5 py-2.5 active:opacity-70"
                      >
                        <Text weight="bold" tone="primary" className="min-w-12">
                          {timeLabel(item.at, tz)}
                        </Text>
                        <Text numberOfLines={2} className="flex-1">
                          {item.label}
                        </Text>
                        <Text weight="bold" tone="primary">
                          +
                        </Text>
                      </Pressable>
                    ))}
                </View>
              ))}
              {visible.length > shown && <Button label={`Xem thêm ${Math.min(PAGE, visible.length - shown)} mục`} size="sm" variant="ghost" onPress={() => setShown((value) => value + PAGE)} />}
            </>
          ) : (
            <View className="items-start gap-2 rounded-lg bg-surface-muted p-3.5">
              <Text weight="bold">{packing ? "Chưa có vật dụng cần nhắc" : "Chưa có hoạt động sắp tới"}</Text>
              <Text size="sm" tone="muted">
                {packing ? "Đặt hạn chuẩn bị cho vật dụng để nhắc được." : "Thêm giờ bắt đầu cho hoạt động để nhắc được."}
              </Text>
              <Button label={packing ? "Mở hành lý" : "Mở lịch trình"} size="sm" variant="outline" onPress={() => router.push({ pathname: packing ? "/trip/[id]/packing" : "/trip/[id]/itinerary", params: { id } })} />
            </View>
          )}
        </Card>
      )}

      {past.length > 0 && (
        <>
          <Text size="xs" weight="extrabold" tone="muted" className="mt-1 px-1 uppercase tracking-[1.3px]">
            Đã qua hoặc đã hủy
          </Text>
          {past.map((row) => (
            <ReminderRow key={row.id} row={row} label={labelOf(row)} tz={tz} busy={command.busy} />
          ))}
        </>
      )}
      <Sheet
        open={!!cancelling}
        title="Hủy lịch nhắc?"
        onClose={() => !command.busy && setCancelling(undefined)}
        footer={<>
          <Button label="Hủy lịch nhắc" variant="danger" loading={command.busy} onPress={() => cancelling && void cancel(cancelling)} />
          <Button label="Giữ lại" variant="outline" disabled={command.busy} onPress={() => setCancelling(undefined)} />
        </>}
      >
        {cancelling && <Text>{`Bạn sẽ không nhận được lời nhắc “${labelOf(cancelling)}” vào ${timeLabel(cancelling.remind_at, tz)} ngày ${dateLabel(cancelling.remind_at, tz)}.`}</Text>}
      </Sheet>
      <Disclosure
        title="Khi kế hoạch thay đổi"
        points={["Lịch nhắc tự hủy khi mục đã hoàn thành, đổi giờ, chuyến đi được lưu trữ hoặc bạn rời nhóm.", "“Đã gửi” nghĩa là thông báo đã vào hộp thư; push phụ thuộc cài đặt thiết bị."]}
      />
    </Screen>
  );
}

function ReminderRow({ row, label, tz, busy, onCancel }: { row: PersonalReminder; label: string; tz: string; busy: boolean; onCancel?: () => void }) {
  const status = STATUS[row.status];
  const live = row.status === "PENDING" || row.status === "PROCESSING";
  return (
    <Card className={live ? "flex-row items-center gap-3 p-3.5" : "flex-row items-center gap-3 p-3.5 opacity-75"}>
      <View className="w-14 items-center rounded-lg bg-surface-muted py-1.5">
        <Text weight="extrabold" className={live ? "text-primary" : "text-muted-foreground"}>
          {timeLabel(row.remind_at, tz)}
        </Text>
        <Text size="xs" tone="muted">
          {dateLabel(row.remind_at, tz).slice(0, 5)}
        </Text>
      </View>
      <View className="flex-1 items-start gap-1">
        <Text weight="bold" numberOfLines={2}>
          {label}
        </Text>
        <Badge label={status.label} tone={status.tone} />
      </View>
      {onCancel && live && <Button label="Hủy" size="sm" variant="ghost" disabled={busy} accessibilityLabel={`Hủy lịch nhắc ${label}`} onPress={onCancel} />}
    </Card>
  );
}
