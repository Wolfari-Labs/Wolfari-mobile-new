import { Plus, Sparkles } from "lucide-react-native";
import { useMemo, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";

import { CircleAlert, Trash2 } from "@/shared/ui/brand-lucide";
import { useCommand } from "@/shared/hooks/use-command";
import { Badge, Button, Callout, Card, Chip, EmptyState, Icon, IconButton, ResourceState, Screen, Segmented, Sheet, Text, TextField, TopBar, toast } from "@/shared/ui";
import { DressReferenceImage } from "../components/dress-reference-image";
import { DressVotes } from "../components/dress-votes";
import { useTrip } from "../hooks/use-trip";
import { dressCodeForm, dressCodeInput, dressDayLabel, dressScopeLabel, dressScopes, DRESS_LABEL_MAX, type DressCodeForm } from "../model/dress-code";
import { dressPalette, dressRegion, dressSuggestions, dressSuggestionText, dressWeather, dressWeatherOptions } from "../model/dress-suggestions";
import { destinationOf } from "../model/trip-display";
import type { DressCode } from "../types";
import { sortedActivities, tripDays } from "../utils";

const SCOPE_ORDER = { TRIP: 0, DAY: 1, ACTIVITY: 2 } as const;

/** Dress codes for the trip, a day or one activity, with colour palettes and climate suggestions. */
export default function DressCodeScreen() {
  const resource = useTrip();
  const { data, api, id } = resource;
  const [editing, setEditing] = useState<DressCodeForm>();
  const trip = data?.trip;
  const plan = data?.plan;
  const canEdit = !!plan?.permissions.can_edit && !resource.loading && !resource.error;
  const days = useMemo(() => (trip ? tripDays(trip) : []), [trip]);
  const activities = useMemo(() => sortedActivities(plan?.activities ?? []), [plan]);

  const codes = useMemo(
    () => [...(plan?.dress_codes ?? [])].sort((a, b) => SCOPE_ORDER[a.scope_type] - SCOPE_ORDER[b.scope_type] || (a.plan_date ?? "").localeCompare(b.plan_date ?? "") || a.label.localeCompare(b.label, "vi")),
    [plan],
  );

  // Climate suggestion from the destination and the month the trip starts.
  const suggestion = useMemo(() => {
    if (!trip || !plan) return undefined;
    const texts = [trip.name, destinationOf(trip) ?? "", ...plan.selected_locations.map((place) => `${place.name} ${place.address ?? ""}`)];
    const latitude = plan.selected_locations.map((place) => Number(place.latitude)).find((value) => Number.isFinite(value) && value !== 0);
    const region = dressRegion(texts, latitude);
    const month = Number(days[0]?.slice(5, 7)) || new Date().getMonth() + 1;
    const weather = dressWeather(region, month);
    return { weather, items: dressSuggestions(weather, texts) };
  }, [trip, plan, days]);

  const openNew = (preset?: { label: string; description: string }) => {
    const form = dressCodeForm(undefined, days, activities);
    setEditing(preset ? { ...form, label: preset.label, description: preset.description } : form);
  };

  return (
    <Screen onRefresh={resource.reload} refreshing={resource.loading && !!data}>
      <TopBar title="Dress code" subtitle={trip?.name} right={canEdit ? <IconButton icon={Plus} label="Thêm dress code" variant="primary" onPress={() => openNew()} /> : undefined} />
      <ResourceState loading={resource.loading} error={resource.error} hasData={!!data} onRetry={() => void resource.reload()} />

      {data && <DressVotes api={api} tripId={id} timezone={data.trip.timezone} plan={data.plan} />}

      {data && !codes.length && (
        <EmptyState scene="shirt" title="Cả nhóm mặc gì?" body="Thống nhất trang phục cho cả chuyến, từng ngày hay một hoạt động — để ảnh chụp chung thật đẹp.">
          {canEdit && <Button label="Thêm dress code" icon={Plus} onPress={() => openNew()} />}
        </EmptyState>
      )}

      {codes.map((code) => (
        <DressCard
          key={code.id}
          code={code}
          scope={dressScopeLabel(code, activities)}
          canEdit={canEdit}
          onEdit={() => setEditing(dressCodeForm(code, days, activities))}
          image={code.reference_image_available ? <DressReferenceImage api={api} tripId={id} dressCodeId={code.id} label={code.label} /> : undefined}
        />
      ))}

      {data && suggestion && suggestion.items.length > 0 && (
        <View className="gap-3">
          <View className="flex-row items-center gap-2 px-1">
            <Icon as={Sparkles} size={16} tone="primary" />
            <Text size="xs" weight="extrabold" tone="muted" className="flex-1 uppercase tracking-[1.3px]">
              {`Gợi ý · ${dressWeatherOptions.find((option) => option.value === suggestion.weather)?.label ?? ""}`}
            </Text>
          </View>
          {suggestion.items.map((item) => (
            <Card key={item.id} className="gap-3 p-4">
              <Text weight="bold">{item.label}</Text>
              <View className="flex-row flex-wrap gap-2">
                {item.colors.map((swatch) => (
                  <View key={swatch.hex} className="flex-row items-center gap-1.5 rounded-full bg-surface-muted py-1 pl-1 pr-2.5">
                    <View style={{ backgroundColor: swatch.hex }} className="h-5 w-5 rounded-full border border-border" />
                    <Text size="xs" weight="semibold">
                      {swatch.name}
                    </Text>
                  </View>
                ))}
              </View>
              <Text size="sm" tone="muted">
                {item.advice}
              </Text>
              {canEdit && <Button label="Dùng gợi ý này" size="sm" variant="secondary" onPress={() => openNew({ label: item.label.slice(0, DRESS_LABEL_MAX), description: dressSuggestionText(item) })} />}
            </Card>
          ))}
        </View>
      )}

      {editing && data && <DressSheet key={editing.id ?? "new"} initial={editing} days={days} activities={activities} resource={resource} onClose={() => setEditing(undefined)} />}
    </Screen>
  );
}

function DressCard({ code, scope, canEdit, onEdit, image }: { code: DressCode; scope: string; canEdit: boolean; onEdit: () => void; image?: ReactNode }) {
  const { colors, rest } = dressPalette(code.description);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${code.label}, ${scope}`} disabled={!canEdit} onPress={onEdit} className="active:opacity-80">
      <Card className="gap-3 p-4">
        {image}
        <View className="flex-row items-start gap-3">
          <Text weight="extrabold" size="lg" className="flex-1 text-ink">
            {code.label}
          </Text>
          <Badge label={scope} tone={code.scope_type === "TRIP" ? "primary" : code.scope_type === "DAY" ? "sun" : "accent"} />
        </View>
        {colors.length > 0 && (
          <View className="flex-row gap-1.5">
            {colors.map((swatch) => (
              <View key={swatch.hex} accessibilityLabel={swatch.name} style={{ backgroundColor: swatch.hex }} className="h-7 w-7 rounded-full border-2 border-surface" />
            ))}
          </View>
        )}
        {!!rest.trim() && (
          <Text size="sm" tone="muted">
            {rest.trim()}
          </Text>
        )}
      </Card>
    </Pressable>
  );
}

function DressSheet({
  initial,
  days,
  activities,
  resource,
  onClose,
}: {
  initial: DressCodeForm;
  days: string[];
  activities: ReturnType<typeof sortedActivities>;
  resource: ReturnType<typeof useTrip>;
  onClose: () => void;
}) {
  const { data, api, id } = resource;
  const command = useCommand();
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof DressCodeForm>(key: K, value: DressCodeForm[K]) => {
    setForm((old) => ({ ...old, [key]: value }));
    setError(undefined);
  };

  async function save() {
    if (!data) return;
    const built = dressCodeInput(form, { planVersion: data.plan.plan_version, days, activities });
    if ("error" in built) return setError(built.error);
    const result = await command.run({ id: form.id, ...built.input }, (key) => api.trips.saveDressCode(id, form.id, built.input, key));
    if (!result) return;
    await resource.reload();
    toast.success(form.id ? "Đã lưu dress code." : "Đã thêm dress code.");
    onClose();
  }

  async function remove() {
    if (!data || !form.id) return;
    const codeId = form.id;
    const result = await command.run({ remove: codeId, version: data.plan.plan_version }, (key) => api.trips.removeDressCode(id, codeId, data.plan.plan_version, key));
    if (!result) return;
    await resource.reload();
    toast.success("Đã xóa dress code.");
    onClose();
  }

  return (
    <Sheet
      open
      onClose={() => !command.busy && onClose()}
      title={form.id ? "Sửa dress code" : "Thêm dress code"}
      footer={
        confirmDelete ? (
          <>
            <Button label="Xóa dress code này" variant="danger" loading={command.busy} onPress={() => void remove()} />
            <Button label="Giữ lại" variant="outline" disabled={command.busy} onPress={() => setConfirmDelete(false)} />
          </>
        ) : (
          <>
            <Button label={form.id ? "Lưu thay đổi" : "Thêm dress code"} loading={command.busy} onPress={() => void save()} />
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
      <TextField label="Tên dress code" value={form.label} onChangeText={(value) => set("label", value)} maxLength={DRESS_LABEL_MAX} placeholder="Ví dụ: Trắng – be đi biển" />
      <Segmented label="Áp dụng cho" options={dressScopes} value={form.scope} onChange={(value) => set("scope", value)} />
      {form.scope === "DAY" && (
        <View className="flex-row flex-wrap gap-2">
          {days.map((day, index) => (
            <Chip key={day} label={`Ngày ${index + 1} · ${dressDayLabel(day)}`} selected={form.date === day} onPress={() => set("date", day)} />
          ))}
        </View>
      )}
      {form.scope === "ACTIVITY" &&
        (activities.length ? (
          <View className="flex-row flex-wrap gap-2">
            {activities.map((activity) => (
              <Chip key={activity.id} label={activity.title} selected={form.activity === activity.id} onPress={() => set("activity", activity.id)} />
            ))}
          </View>
        ) : (
          <Callout tone="warning">Chưa có hoạt động nào. Thêm hoạt động vào lịch trình trước.</Callout>
        ))}
      <TextField label="Mô tả" value={form.description} onChangeText={(value) => set("description", value)} multiline maxLength={10000} placeholder="Tông màu, kiểu dáng, phụ kiện…" />
    </Sheet>
  );
}
