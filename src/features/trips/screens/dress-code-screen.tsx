import { Plus, Sparkles } from "lucide-react-native";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { View } from "react-native";

import { useResource } from "@/shared/hooks/use-resource";
import { CircleAlert } from "@/shared/ui/brand-lucide";
import { useCommand } from "@/shared/hooks/use-command";
import { Badge, Button, Callout, Card, Chip, EmptyState, Icon, IconButton, ResourceState, Screen, Segmented, Sheet, Text, TextField, TopBar, toast } from "@/shared/ui";
import { DressReferenceImage } from "../components/dress-reference-image";
import { DressVotes } from "../components/dress-votes";
import { useTrip } from "../hooks/use-trip";
import { dressCodeForm, dressCodeInput, dressDayLabel, dressScopeLabel, dressScopes, simpleGarment, DRESS_LABEL_MAX, type DressCodeForm } from "../model/dress-code";
import { dressPalette, dressRegion, dressSuggestions, dressSuggestionText, dressWeather, dressWeatherOptions } from "../model/dress-suggestions";
import { destinationOf } from "../model/trip-display";
import type { DressCode, DressProposal } from "../types";
import { sortedActivities, tripDays } from "../utils";

function hasBallot(proposal: DressProposal) {
  if (proposal.status !== "VOTING" && proposal.status !== "CLOSED") return false;
  return "rounds" in proposal && Array.isArray(proposal.rounds) && proposal.rounds.some(round => round.status !== "CANCELLED");
}

const SCOPE_ORDER = { TRIP: 0, DAY: 1, ACTIVITY: 2 } as const;

/** Dress codes for the trip, a day or one activity, with colour palettes and climate suggestions. */
export default function DressCodeScreen() {
  const [editing, setEditing] = useState<DressCodeForm>();
  const [action, setAction] = useState<{ proposal: DressProposal; kind: "confirm" | "cancel" | "delete" }>();
  const resource = useTrip(!!editing || !!action);
  const { data, api, id } = resource;
  const trip = data?.trip;
  const plan = data?.plan;
  const version = plan?.plan_version;
  const workflow = useResource(useCallback((signal: AbortSignal) => {
    void version;
    return api.trips.dressWorkspace(id, signal);
  }, [api, id, version]), !!plan);
  const state = workflow.data;
  const showVotes = state && (state.proposals.some(hasBallot) || state.decisions.some(decision => decision.active));
  const command = useCommand();
  const canEdit = !!state?.permissions.can_edit && !resource.loading && !resource.error && !workflow.error && !workflow.loading;
  const reload = async () => { await Promise.all([resource.reload(), workflow.reload()]); };
  async function execute() {
    if (!state || !action || !canEdit) return;
    const { proposal, kind } = action;
    const option = simpleGarment(proposal);
    const current = state.decisions.filter(d => d.scope_key === proposal.scope_key).at(-1);
    const result = await command.run({ kind, id: proposal.id, version: state.plan_version }, key => {
      if (kind === "confirm" && option && proposal.can_confirm && state.permissions.can_confirm)
        return api.trips.confirmDressCode(id, proposal.id, option.id, current?.scope_version ?? 0, state.plan_version, key);
      if (kind === "cancel") return api.trips.cancelDressCode(id, proposal.id, state.plan_version, key);
      if (kind === "delete") return api.trips.removeDressCode(id, proposal.id, state.plan_version, key);
      throw Error("Tải lại đề xuất để kiểm tra quyền chốt.");
    });
    if (result) {
      setAction(undefined);
      await reload();
    }
  }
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
    <Screen onRefresh={reload} refreshing={(resource.loading || workflow.loading) && !!data}>
      <TopBar title="Dress code" subtitle={trip?.name} right={canEdit ? <IconButton icon={Plus} label="Thêm dress code" variant="primary" onPress={() => openNew()} /> : undefined} />
      <ResourceState loading={resource.loading} error={resource.error} hasData={!!data} onRetry={() => void resource.reload()} />

      {plan && <ResourceState loading={workflow.loading} error={workflow.error} hasData={!!state} onRetry={() => void workflow.reload()} />}
      {data && showVotes && <DressVotes api={api} tripId={id} timezone={data.trip.timezone} plan={data.plan} />}
      {state && !codes.length && !state.proposals.length && !showVotes && (
        <EmptyState scene="shirt" title="Cả nhóm mặc gì?" body="Thống nhất trang phục cho cả chuyến, từng ngày hay một hoạt động — để ảnh chụp chung thật đẹp.">
          {canEdit && <Button label="Thêm dress code" icon={Plus} onPress={() => openNew()} />}
        </EmptyState>
      )}

      {state?.proposals.map(proposal => {
        // DressVotes already renders each poll with its choices and voting controls.
        if (hasBallot(proposal)) return null;
        const option = simpleGarment(proposal);
        const draft = canEdit && !!option && proposal.status === "DRAFT" && !proposal.content_locked;
        const active = state.decisions.some(d => d.proposal_id === proposal.id && d.active);
        const status = { DRAFT: "Bản nháp", VOTING: "Đang bình chọn", CLOSED: "Đã đóng bình chọn", CONFIRMED: active ? "Đã chốt" : "Đã thay thế", CANCELLED: "Đã hủy" }[proposal.status];
        const scope = proposal.scope_type === "SESSION" ? "Theo buổi" : dressScopeLabel({
          scope_type: proposal.scope_type, activity_id: proposal.target_id, plan_date: proposal.plan_date,
        }, activities);
        const ask = (kind: "confirm" | "cancel" | "delete") => { command.clearError(); setAction({ kind, proposal }); };
        return (
          <Card key={proposal.id} className="gap-3 p-4">
            <View className="flex-row items-center justify-between gap-2">
              <Text weight="extrabold" size="lg" className="flex-1">{proposal.title}</Text>
              <Badge label={status} tone={active ? "primary" : "sun"} />
            </View>
            <Text size="sm" tone="muted">{scope}</Text>
            {proposal.questions.map(question => (
              <Text key={question.attribute} weight="semibold">
                {question.attribute === "COLOR" ? "Màu" : "Trang phục"} · {question.options.map(item => item.label).join(" / ")}
              </Text>
            ))}
            {option && <Text size="sm">{option.value.mode === "REQUIRED" ? "Bắt buộc" : "Khuyến khích"}</Text>}
            {!!proposal.instruction && <Text size="sm" tone="muted">{proposal.instruction}</Text>}
            {!option && <Text size="sm" tone="muted">Mở Wolfari trên web để xem đầy đủ và quản lý các lựa chọn này.</Text>}
            {draft && <Button label="Sửa bản nháp" size="sm" variant="secondary" onPress={() => setEditing(dressCodeForm(proposal, days, activities))} />}
            {draft && proposal.can_confirm && state.permissions.can_confirm && <Button label="Chốt trang phục" size="sm" onPress={() => ask("confirm")} />}
            {draft && <Button label="Hủy bản nháp" size="sm" variant="dangerSoft" onPress={() => ask("cancel")} />}
            {canEdit && option && proposal.status === "CANCELLED" && <Button label="Xóa đề xuất đã hủy" size="sm" variant="dangerSoft" onPress={() => ask("delete")} />}
          </Card>
        );
      })}
      {action && (
        <Sheet open title={action.kind === "confirm" ? "Chốt trang phục cho nhóm?" : action.kind === "cancel" ? "Hủy bản nháp?" : "Xóa đề xuất đã hủy?"}
          onClose={() => !command.busy && setAction(undefined)}
          footer={<Button label="Xác nhận" variant={action.kind === "confirm" ? "primary" : "danger"} loading={command.busy} onPress={() => void execute()} />}>
          <Text weight="bold">{action.proposal.title}</Text>
          {action.kind === "confirm" && <Text>Chốt trực tiếp lựa chọn “{simpleGarment(action.proposal)?.label}” cho phạm vi này. Quy định trang phục trước đó trong cùng phạm vi có thể thay đổi.</Text>}
          {command.error && <Callout tone="danger">{command.error}</Callout>}
        </Sheet>
      )}
      {!!codes.length && <Text weight="bold">Trang phục từ kế hoạch cũ · Chỉ xem</Text>}
      {codes.map((code) => (
        <DressCard
          key={code.id}
          code={code}
          scope={dressScopeLabel(code, activities)}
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

      {editing && data && state && <DressSheet planVersion={state.plan_version} onSaved={reload} key={editing.id ?? "new"} initial={editing} days={days} activities={activities} resource={resource} onClose={() => setEditing(undefined)} />}
    </Screen>
  );
}

function DressCard({ code, scope, image }: { code: DressCode; scope: string; image?: ReactNode }) {
  const { colors, rest } = dressPalette(code.description);
  return (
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
  );
}

export function DressSheet({
  planVersion,
  onSaved,
  initial,
  days,
  activities,
  resource,
  onClose,
}: {
  planVersion: number;
  onSaved: () => Promise<void>;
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
  const set = <K extends keyof DressCodeForm>(key: K, value: DressCodeForm[K]) => {
    setForm((old) => ({ ...old, [key]: value }));
    setError(undefined);
  };

  async function save() {
    if (!data) return;
    const built = dressCodeInput(form, { planVersion, days, activities });
    if ("error" in built) return setError(built.error);
    const result = await command.run({ id: form.id, ...built.input }, (key) => api.trips.saveDressCode(id, form.id, built.input, key));
    if (!result) return;
    toast.success(form.id ? "Đã lưu bản nháp." : "Đã thêm đề xuất trang phục.");
    onClose();
    await onSaved();
  }

  return (
    <Sheet
      open
      onClose={() => !command.busy && onClose()}
      title={form.id ? "Sửa đề xuất trang phục" : "Đề xuất trang phục"}
      footer={<Button label="Lưu bản nháp" loading={command.busy} onPress={() => void save()} />}
    >
      {(error || command.error) && (
        <Callout icon={CircleAlert} tone="danger" live>
          {error ?? command.error}
        </Callout>
      )}
      <TextField label="Tên dress code" value={form.label} onChangeText={(value) => set("label", value)} maxLength={DRESS_LABEL_MAX} placeholder="Ví dụ: Trắng – be đi biển" />
      <TextField label="Trang phục" value={form.garment} onChangeText={value => set("garment", value)} maxLength={100} placeholder="Ví dụ: Áo sơ mi trắng" />
      <Segmented label="Mức áp dụng" options={[{ value: "RECOMMENDED", label: "Khuyến khích" }, { value: "REQUIRED", label: "Bắt buộc" }]} value={form.mode} onChange={value => set("mode", value)} />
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
