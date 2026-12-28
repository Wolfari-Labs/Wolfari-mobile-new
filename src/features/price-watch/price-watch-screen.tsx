import { useLocalSearchParams } from "expo-router";
import { ArrowRight, BellOff, Plus, Square } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Keyboard, ScrollView, View } from "react-native";

import { BellRing, CircleAlert, Pencil } from "@/shared/ui/brand-lucide";
import { useSession } from "@/features/auth/session/session-provider";
import { errorMessage } from "@/shared/api/errors";
import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { Button, Callout, Chip, DateTimeField, EmptyState, IconButton, ResourceState, Screen, Segmented, Sheet, Text, TextField, TopBar } from "@/shared/ui";
import { Disclosure } from "@/shared/ui/disclosure";
import { MoneyField } from "@/shared/ui/money-field";
import { money, moneyLabel, statusLabel } from "@/features/finance/extended-model";
import { historyTimeLabel } from "@/features/finance/history-labels";
import { useFinanceCommand } from "@/features/finance/use-finance-command";
import { collectPages } from "@/features/trips/api/pagination";
import { calendarLabel, dateKey } from "@/features/trips/utils";
import {
  capabilityLimitLabel,
  checkCapabilities,
  formCapabilities,
  LIVE_SOURCE_CAPABILITIES,
  localWatchValues,
  QUICK_AIRPORTS,
  WATCH_TIMEZONE,
  watchFormDates,
  watchInput,
  type PriceWatchCapabilities,
  type Watch,
} from "./api";
import { watchStatusReason } from "./labels";
import { PriceBoard } from "./price-board";

const CABINS = [
  { value: "ECONOMY", label: "Phổ thông" },
  { value: "PREMIUM_ECONOMY", label: "PT đặc biệt" },
  { value: "BUSINESS", label: "Thương gia" },
  { value: "FIRST", label: "Hạng nhất" },
];
const JOURNEYS = [
  { value: "ONE_WAY" as const, label: "Một chiều" },
  { value: "ROUND_TRIP" as const, label: "Khứ hồi" },
];

const route = (watch: Watch) => `${watch.normalized_query.origin} → ${watch.normalized_query.destination}`;

/** Flight price watches for the trip: each person sets their own threshold and gets an alert below it. */
export default function PriceWatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useSession();
  return <WatchWorkspace key={`${profile?.id}:${id}`} id={id} userId={profile?.id ?? ""} />;
}

function WatchWorkspace({ id, userId }: { id: string; userId: string }) {
  const api = useApi();
  const trip = useResource(useCallback((signal: AbortSignal) => api.trips.get(id, signal), [api, id]), !!id && !!userId);
  const list = useResource(useCallback((signal: AbortSignal) => collectPages((cursor) => api.priceWatch.list(id, cursor, signal), signal), [api, id]), !!trip.data);
  // Until the server answers the form offers only what both real sources accept.
  const sources = useResource(useCallback((signal: AbortSignal) => api.priceWatch.capabilities(signal), [api]), !!trip.data);
  const caps = sources.data ?? LIVE_SOURCE_CAPABILITIES;
  const sourceUnavailable = sources.data?.available === false;
  const [editing, setEditing] = useState<{ watch?: Watch }>();
  const [reviewedKey, setReviewedKey] = useState<string>();
  const [stopping, setStopping] = useState<Watch>();
  const [selectedId, setSelectedId] = useState<string>();
  const [draft, setDraft] = useState<{ key: string; value: string }>();
  const [error, setError] = useState<string>();
  const reloadTrip = trip.reload;
  const reloadList = list.reload;
  const refresh = useCallback(async () => {
    await reloadTrip();
    return reloadList();
  }, [reloadTrip, reloadList]);
  const command = useFinanceCommand(userId, id, "watch", refresh);

  const rank = (w: Watch) => (w.status === "ACTIVE" ? 0 : w.status === "PAUSED" ? 1 : 4) + (w.user_id === userId ? 0 : 2);
  const watches = [...(list.data ?? [])].sort((a, b) => rank(a) - rank(b));
  const writable = !!trip.data && !trip.data.current_membership.left_at && trip.data.lifecycle !== "ARCHIVED" && !trip.error && !list.error && !list.loading;
  const selected = watches.find((w) => w.id === selectedId) ?? watches[0];
  const own = selected?.user_id === userId;
  const live = !!selected && ["ACTIVE", "PAUSED"].includes(selected.status);
  const editable = live && own && writable && !command.blocked;
  const draftKey = selected && `${selected.id}:${selected.threshold_price}`;
  const threshold = draft && draft.key === draftKey ? draft.value : (selected?.threshold_price ?? "");
  const canCreate = writable && !command.blocked && !sourceUnavailable;

  async function saveThreshold() {
    if (!selected || !editable) return;
    setError(undefined);
    try {
      const result = await command.send({
        label: "Lưu ngưỡng giá", method: "PATCH", path: `/price-watches/${selected.id}`,
        body: { threshold_price: money(threshold), expected_version: selected.version },
      });
      if (result && "formError" in result) throw result.formError;
    } catch (cause) {
      setError(errorMessage(cause, "Không lưu được ngưỡng giá."));
    }
  }

  const toggle = (watch: Watch) => {
    const action = watch.status === "ACTIVE" ? "pause" : "resume";
    void command.send({ label: action === "pause" ? "Tạm dừng theo dõi" : "Tiếp tục theo dõi", method: "POST", path: `/price-watches/${watch.id}/${action}`, body: { expected_version: watch.version } });
  };

  return (
    <Screen
      onRefresh={refresh}
      refreshing={list.loading && !!list.data}
      footer={
        selected ? (
          live && own ? (
            <Button
              label="Lưu ngưỡng giá"
              loading={command.busy}
              disabled={!editable || !threshold || threshold === selected.threshold_price}
              onPress={() => {
                Keyboard.dismiss();
                void saveThreshold();
              }}
            />
          ) : undefined
        ) : list.data ? (
          <Button label="Tạo theo dõi giá" icon={Plus} disabled={!canCreate} onPress={() => setEditing({})} />
        ) : undefined
      }
    >
      <TopBar title="Theo dõi giá vé" subtitle={trip.data?.name} right={selected ? <IconButton icon={Plus} label="Tạo theo dõi giá" variant="primary" disabled={!canCreate} onPress={() => setEditing({})} /> : undefined} />
      <ResourceState loading={trip.loading} error={trip.error} hasData={!!trip.data} onRetry={() => void trip.reload()} />
      <ResourceState loading={list.loading} error={list.error} hasData={!!list.data} onRetry={() => void list.reload()} />
      {command.message && <Callout tone="warning">{command.message}</Callout>}
      {command.pending && (
        <View className="gap-2">
          <Callout tone="warning">
            {`Chưa rõ kết quả “${command.pending.label}”. Tải lại danh sách để đối chiếu hoặc gửi lại đúng yêu cầu cũ.`}
          </Callout>
          <Button label="Tải lại để đối chiếu" size="md" variant="outline" disabled={command.busy || list.loading} onPress={async () => {
            const key = command.pending?.key;
            if (await refresh()) setReviewedKey(key);
          }} />
          <Button label="Gửi lại yêu cầu cũ" size="md" variant="secondary" loading={command.busy} disabled={list.loading} onPress={() => void command.retry()} />
          {reviewedKey === command.pending.key && list.data && !list.error && (
            <Button label="Đã đối chiếu, đóng yêu cầu" size="md" variant="ghost" disabled={command.busy || list.loading} onPress={() => void command.acknowledgeWatch()} />
          )}
        </View>
      )}
      {error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {error}
        </Callout>
      )}
      {sourceUnavailable && <Callout tone="warning">Máy chủ chưa bật nguồn giá vé nên chưa tạo được theo dõi mới.</Callout>}

      {watches.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5 grow-0" contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
          {watches.map((w) => (
            <Chip
              key={w.id}
              selected={w.id === selected?.id}
              onPress={() => {
                setSelectedId(w.id);
                setError(undefined);
              }}
              label={`${route(w)} · ${calendarLabel(dateKey(w.normalized_query.departure_at, w.normalized_query.departure_timezone ?? WATCH_TIMEZONE)).slice(0, 5)}${w.status === "ACTIVE" ? "" : ` · ${statusLabel[w.status]}`}`}
            />
          ))}
        </ScrollView>
      )}

      {list.data && !selected && (
        <EmptyState scene="price" title="Chưa theo dõi chặng bay nào" body="Tạo theo dõi giá để nhận báo khi vé rẻ hơn ngưỡng của bạn.">
          <Button label="Tạo theo dõi giá" icon={Plus} disabled={!canCreate} onPress={() => setEditing({})} />
        </EmptyState>
      )}

      {selected && (
        <>
          <PriceBoard
            key={`${selected.id}:${selected.version}`}
            watch={selected}
            own={own}
            limit={threshold}
            onLimit={editable && draftKey ? (value) => setDraft({ key: draftKey, value }) : undefined}
          />
          {selected.status_reason && <Callout tone="warning">{watchStatusReason(selected.status_reason)}</Callout>}

          {live && own ? (
            <>
              <MoneyField
                label="Báo tôi khi giá thấp hơn (VND)"
                value={threshold}
                onChangeText={(value) => draftKey && setDraft({ key: draftKey, value })}
                maxDigits={15}
                editable={editable}
              />
              <Button
                label={selected.status === "ACTIVE" ? "Tạm dừng thông báo" : "Bật lại thông báo"}
                icon={selected.status === "ACTIVE" ? BellOff : BellRing}
                variant="outline"
                size="md"
                disabled={!editable}
                loading={command.busy}
                onPress={() => toggle(selected)}
              />
            </>
          ) : (
            <Text tone="muted">{`Báo khi giá thấp hơn ${moneyLabel(selected.threshold_price)}`}</Text>
          )}

          <Disclosure
            title="Chi tiết chuyến bay"
            points={[
              selected.normalized_query.journey_type === "ROUND_TRIP" ? `Khứ hồi, về ${selected.normalized_query.return_date ? calendarLabel(selected.normalized_query.return_date) : ""}` : "Một chiều",
              ...(selected.last_alert_at && selected.last_alert_price ? [`Cảnh báo gần nhất: ${moneyLabel(selected.last_alert_price)} lúc ${historyTimeLabel(selected.last_alert_at)}`] : []),
              `Theo dõi đến ${historyTimeLabel(selected.expires_at)}`,
            ]}
          />

          {live && (own || trip.data?.current_membership.role === "OWNER") && (
            <View className="flex-row gap-2">
              {own && <Button label="Sửa" icon={Pencil} size="md" variant="secondary" className="flex-1" disabled={!editable} onPress={() => setEditing({ watch: selected })} />}
              <Button label="Dừng theo dõi" icon={Square} size="md" variant="dangerSoft" className="flex-1" disabled={command.blocked || !writable} onPress={() => setStopping(selected)} />
            </View>
          )}
        </>
      )}

      <Disclosure title="Về giá hiển thị" points={["Giá tham khảo có thể thay đổi khi đặt vé.", "Mỗi người tự đặt ngưỡng riêng.", "Bạn nhận cảnh báo khi có giá mới thấp hơn ngưỡng."]} />

      {editing && (
        <WatchSheet
          watch={editing.watch}
          caps={formCapabilities(caps, editing.watch)}
          airports={caps.airports}
          busy={command.busy}
          onClose={() => setEditing(undefined)}
          onSubmit={async (values, limits) => {
            const input = watchInput(localWatchValues(values, values.departure_timezone));
            if (limits) checkCapabilities(input, limits);
            const w = editing.watch;
            const result = await command.send({
              label: w ? "Sửa theo dõi giá" : "Tạo theo dõi giá",
              method: w ? "PATCH" : "POST",
              path: w ? `/price-watches/${w.id}` : `/trips/${id}/price-watches`,
              body: { ...input, ...(w ? { provider: w.normalized_query.provider, expected_version: w.version } : {}) },
            });
            if (result && "formError" in result) throw result.formError;
            const row = result?.done && "result" in result ? result.result : undefined;
            if (!w && row && typeof row === "object" && "id" in row && typeof row.id === "string") setSelectedId(row.id);
            setEditing(undefined);
          }}
        />
      )}

      <Sheet
        open={!!stopping}
        onClose={() => !command.busy && setStopping(undefined)}
        title="Dừng theo dõi?"
        description={stopping ? `Chặng ${route(stopping)} sẽ ngừng được kiểm tra giá. Muốn nhận cảnh báo lại cần tạo theo dõi mới.` : undefined}
        footer={
          <Button
            label="Dừng theo dõi"
            variant="danger"
            loading={command.busy}
            onPress={() =>
              void (async () => {
                if (!stopping) return;
                await command.send({ label: "Dừng theo dõi", path: `/price-watches/${stopping.id}`, method: "DELETE", body: { expected_version: stopping.version } });
                setStopping(undefined);
              })()
            }
          />
        }
      >
        <Text tone="muted">Lịch sử giá đã ghi vẫn được giữ.</Text>
      </Sheet>
    </Screen>
  );
}

function WatchSheet({
  watch,
  caps,
  airports,
  busy,
  onClose,
  onSubmit,
}: {
  watch?: Watch;
  caps: PriceWatchCapabilities | null;
  airports?: PriceWatchCapabilities["airports"];
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: Record<string, string>, caps: PriceWatchCapabilities | null) => Promise<void>;
}) {
  const q = watch?.normalized_query;
  const dates = watchFormDates(watch);
  const journeys = caps ? JOURNEYS.filter((j) => caps.journey_types.includes(j.value)) : JOURNEYS;
  const cabins = caps ? CABINS.filter((c) => caps.cabin_classes.includes(c.value)) : CABINS;
  const [values, setValues] = useState<Record<string, string>>({
    origin: q?.origin ?? "",
    destination: q?.destination ?? "",
    departure_date: dates.departure_date,
    departure_time: dates.departure_time,
    return_date: dates.return_date,
    journey_type: journeys.find((j) => j.value === q?.journey_type)?.value ?? journeys[0]?.value ?? "ONE_WAY",
    adults: String(q?.passengers.adults ?? caps?.passengers.adults.min ?? 1),
    children: String(q?.passengers.children ?? 0),
    infants: String(q?.passengers.infants ?? 0),
    cabin_class: cabins.find((c) => c.value === (q?.cabin_class ?? "ECONOMY"))?.value ?? cabins[0]?.value ?? "",
    threshold_price: watch?.threshold_price ?? "",
  });
  const [error, setError] = useState<string>();
  const set = (key: string, value: string) => {
    setValues((old) => ({ ...old, [key]: value }));
    setError(undefined);
  };
  const zone = airports?.find((airport) => airport.code === values.origin.trim().toUpperCase())?.timezone
    ?? (q?.origin === values.origin ? q?.departure_timezone : undefined)
    ?? WATCH_TIMEZONE;
  const limit = caps && capabilityLimitLabel(caps);
  const fixed = (key: "adults" | "children" | "infants") => !!caps && caps.passengers[key].min === caps.passengers[key].max;

  async function submit() {
    try {
      await onSubmit({ ...values, departure_timezone: zone }, caps);
    } catch (cause) {
      setError(errorMessage(cause, "Kiểm tra lại thông tin chuyến bay."));
    }
  }

  return (
    <Sheet
      open
      onClose={() => !busy && onClose()}
      title={watch ? "Sửa theo dõi giá" : "Tạo theo dõi giá"}
      description={`Giờ khởi hành theo ${zone === WATCH_TIMEZONE ? "giờ Việt Nam" : zone}.${limit ? ` Nguồn giá hiện chỉ theo dõi ${limit}.` : ""}`}
      footer={<Button label={watch ? "Lưu thay đổi" : "Bắt đầu theo dõi"} icon={ArrowRight} loading={busy} onPress={() => void submit()} />}
    >
      {error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {error}
        </Callout>
      )}
      <View className="flex-row gap-3">
        <TextField label="Sân bay đi" value={values.origin} onChangeText={(value) => set("origin", value.toUpperCase())} placeholder="SGN" autoCapitalize="characters" maxLength={3} className="flex-1" />
        <TextField label="Sân bay đến" value={values.destination} onChangeText={(value) => set("destination", value.toUpperCase())} placeholder="DAD" autoCapitalize="characters" maxLength={3} className="flex-1" />
      </View>
      <View className="flex-row flex-wrap gap-2">
        {QUICK_AIRPORTS.map((code) => (
          <Chip key={code} label={code} onPress={() => (!values.origin ? set("origin", code) : set("destination", code))} />
        ))}
      </View>
      {journeys.length > 1 && <Segmented label="Hành trình" options={journeys} value={values.journey_type as "ONE_WAY" | "ROUND_TRIP"} onChange={(value) => set("journey_type", value)} />}
      <View className="flex-row gap-3">
        <View className="flex-1">
          <DateTimeField label="Ngày bay" value={values.departure_date} onChange={(value) => set("departure_date", value)} />
        </View>
        <View className="flex-1">
          <DateTimeField label="Giờ bay" mode="time" value={values.departure_time} onChange={(value) => set("departure_time", value)} />
        </View>
      </View>
      {values.journey_type === "ROUND_TRIP" && <DateTimeField label="Ngày về" value={values.return_date} minimum={values.departure_date || undefined} onChange={(value) => set("return_date", value)} />}
      <View className="flex-row gap-3">
        {!fixed("adults") && <TextField label="Người lớn" value={values.adults} onChangeText={(value) => set("adults", value)} keyboardType="number-pad" className="flex-1" />}
        {!fixed("children") && <TextField label="Trẻ em" value={values.children} onChangeText={(value) => set("children", value)} keyboardType="number-pad" className="flex-1" />}
        {!fixed("infants") && <TextField label="Em bé" value={values.infants} onChangeText={(value) => set("infants", value)} keyboardType="number-pad" className="flex-1" />}
      </View>
      {cabins.length > 1 && (
        <View className="flex-row flex-wrap gap-2">
          {cabins.map((cabin) => (
            <Chip key={cabin.value} label={cabin.label} selected={values.cabin_class === cabin.value} onPress={() => set("cabin_class", cabin.value)} />
          ))}
        </View>
      )}
      <MoneyField label="Báo tôi khi giá thấp hơn (VND)" value={values.threshold_price} onChangeText={(value) => set("threshold_price", value)} maxDigits={15} />
    </Sheet>
  );
}
