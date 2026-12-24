import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, View } from "react-native";

import { CircleAlert, Info, RefreshCw } from "@/shared/ui/brand-lucide";
import { ApiError } from "@/shared/api/api-client";
import { errorMessage } from "@/shared/api/errors";
import { useResource } from "@/shared/hooks/use-resource";
import { randomUUID } from "@/shared/operations/operation-id";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button, Callout, Checkbox, EmptyScene, EmptyState, Screen, Segmented, Text, TopBar, toast } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import { useTrip } from "../hooks/use-trip";
import { appliedMessage, initialSelection, itemContext, itemTitle, sourceLine, warningLabel } from "../model/suggestions";
import type { Recommendation, RecommendationItem, RecommendationType } from "../types";

import { dressCodeForm, type DressCodeForm } from "../model/dress-code";
import { sortedActivities, tripDays } from "../utils";
import { DressSheet } from "./dress-code-screen";

const TYPES: { value: RecommendationType; label: string }[] = [
  { value: "ALL", label: "Tất cả" },
  { value: "PACKING", label: "Hành lý" },
  { value: "DRESS_CODE", label: "Dress code" },
];

/** FR-DS01 / FR-DS03: preview packing and dress-code suggestions, then add the chosen ones. */
export default function SuggestionsScreen() {
  const { colors } = useTheme();
  const { type: linked } = useLocalSearchParams<{ type?: string }>();
  const [type, setType] = useState<RecommendationType>(TYPES.some((item) => item.value === linked) ? (linked as RecommendationType) : "ALL");
  const trip = useTrip(true);
  const { data, api, id } = trip;
  const preview = useResource(useCallback((signal: AbortSignal) => api.trips.previewRecommendation(id, { type }, signal), [api, id, type]));
  const [draft, setDraft] = useState<DressCodeForm>();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<"apply" | "ignore">();
  const [failure, setFailure] = useState<{ message: string; stale: boolean }>();
  const attempt = useRef<{ intent: string; key: string } | null>(null);
  const rec = preview.data;

  // A new preview resets the ticks (adjusting state while rendering, not in an effect).
  const [shown, setShown] = useState<Recommendation>();
  if (rec !== shown) {
    setShown(rec);
    setFailure(undefined);
    setSelected(rec ? initialSelection(rec) : new Set());
  }

  const canEdit = !!data?.plan.permissions.can_edit;
  const canApply = canEdit && !!rec?.can_apply && rec.status === "PREVIEWED";
  const toggle = (item: RecommendationItem) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  const leave = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/trip/[id]", params: { id } }));

  async function apply(recommendation: Recommendation) {
    if (busy || !selected.size) return;
    const item_ids = recommendation.items.filter((item) => item.kind === "PACKING" && selected.has(item.id)).map((item) => item.id);
    if (!item_ids.length) return;
    const intent = JSON.stringify([recommendation.id, item_ids]);
    // A lost response is retried with the same key, so the server applies it once.
    if (attempt.current?.intent !== intent) attempt.current = { intent, key: randomUUID() };
    setBusy("apply");
    setFailure(undefined);
    try {
      const result = await api.trips.applyRecommendation(recommendation.id, { item_ids, expected_plan_version: recommendation.base_plan_version }, attempt.current.key);
      attempt.current = null;
      toast.success(appliedMessage(result), { title: "Đã cập nhật chuyến đi" });
      void trip.reload();
      leave();
    } catch (cause) {
      const stale = cause instanceof ApiError && cause.status === 409;
      if (cause instanceof ApiError && cause.status >= 400 && cause.status < 500) attempt.current = null;
      setFailure({ stale, message: stale ? "Lịch trình hoặc danh sách vừa thay đổi, hoặc gợi ý đã quá 30 phút. Tạo gợi ý mới để xem lại." : errorMessage(cause) });
    } finally {
      setBusy(undefined);
    }
  }

  async function ignore(recommendation: Recommendation) {
    if (busy) return;
    setBusy("ignore");
    try {
      await api.trips.ignoreRecommendation(recommendation.id);
    } catch {
      // Ignoring only tidies the server record; an unanswered preview expires by itself.
    } finally {
      setBusy(undefined);
      leave();
    }
  }

  const packing = rec?.items.filter((item) => item.kind === "PACKING") ?? [];
  const dress = rec?.items.filter((item) => item.kind === "DRESS_CODE") ?? [];
  const count = rec ? rec.items.filter((item) => selected.has(item.id)).length : 0;
  const activities = data?.plan.activities ?? [];

  return (
    <Screen
      onRefresh={() => void preview.reload()}
      refreshing={preview.loading && !!rec}
      footer={
        rec && packing.length > 0 ? (
          <>
            {failure && (
              <Callout icon={CircleAlert} tone="danger" live>
                {failure.message}
              </Callout>
            )}
            {failure?.stale ? (
              <Button label="Tạo gợi ý mới" icon={RefreshCw} onPress={() => void preview.reload()} />
            ) : (
              <Button label={count ? `Thêm ${count} mục đã chọn` : "Chọn mục muốn thêm"} loading={busy === "apply"} disabled={!canApply || !count || busy === "ignore"} onPress={() => void apply(rec)} />
            )}
            {canApply && <Button label="Bỏ qua lần này" variant="ghost" size="md" loading={busy === "ignore"} disabled={busy === "apply"} onPress={() => void ignore(rec)} />}
          </>
        ) : undefined
      }
    >
      <TopBar title="Gợi ý cho chuyến đi" subtitle={data?.trip.name} />
      <Text tone="muted">Wolfari xem lịch trình và dự báo thời tiết rồi gợi ý. Bạn có thể thêm hành lý vào kế hoạch và soạn riêng đề xuất trang phục.</Text>
      <Segmented label="Loại gợi ý" options={TYPES} value={type} onChange={setType} />
      {trip.error && !data && (
        <Callout icon={CircleAlert} tone="danger">
          {trip.error}
        </Callout>
      )}

      {preview.loading && !rec && (
        <View accessibilityRole="progressbar" accessibilityLabel="Đang tạo gợi ý" className="items-center gap-3 py-8">
          <EmptyScene name="ideas" on="background" />
          <ActivityIndicator color={colors.primary} />
          <Text weight="semibold" tone="muted">
            Đang xem thời tiết và lịch trình…
          </Text>
        </View>
      )}

      {preview.error && !rec && (
        <EmptyState scene="offline" title="Chưa tạo được gợi ý" body={`${preview.error} Lịch trình và hành lý của nhóm không bị ảnh hưởng.`}>
          <Button label="Thử lại" variant="secondary" onPress={() => void preview.reload()} />
        </EmptyState>
      )}

      {rec && (
        <>
          {data && !canEdit && <Callout icon={Info}>Bạn đang xem gợi ý. Người có quyền chỉnh sửa lịch trình mới thêm được vào chuyến đi.</Callout>}
          {rec.warnings.map((code) => warningLabel(code) && (
            <Callout key={code} tone="warning">
              {warningLabel(code)!}
            </Callout>
          ))}
          {rec.items.length === 0 ? (
            <EmptyState scene="ideas" title="Chưa có gợi ý mới" body="Hành lý và trang phục của nhóm đã khớp với lịch trình và thời tiết hiện tại." />
          ) : (
            <>
              {packing.length > 0 && <Group title="Hành lý" items={packing} selected={selected} disabled={!canApply} onToggle={toggle} activities={activities} />}
              {dress.length > 0 && <Text weight="extrabold" size="lg">Đề xuất trang phục</Text>}
              {dress.map(item => (
                <View key={item.id} className="gap-2 rounded-xl border border-border bg-surface p-4">
                  <Text weight="bold">{itemTitle(item)}</Text>
                  <Text size="sm" tone="muted">{itemContext(item, activities)}</Text>
                  {item.reasons.map(reason => <Text key={reason} size="sm">{reason}</Text>)}
                  {canEdit && data && item.dress_code && <Button label="Soạn đề xuất" size="sm" variant="secondary" onPress={() => {
                    const code = item.dress_code!;
                    const form = dressCodeForm(undefined, tripDays(data.trip), activities);
                    setDraft({ ...form, label: code.label, description: code.description ?? "",
                      ...(code.activity_id && { scope: "ACTIVITY" as const, activity: code.activity_id }) });
                  }} />}
                </View>
              ))}
              {draft && data && <DressSheet initial={draft} resource={trip} days={tripDays(data.trip)}
                activities={sortedActivities(activities)} planVersion={data.plan.plan_version}
                onClose={() => setDraft(undefined)} onSaved={async () => { await trip.reload(); await preview.reload(); }} />}
            </>
          )}
          {rec.sources.length > 0 && (
            <View className="gap-2 pt-1">
              {rec.sources.map((source, index) => (
                <View key={`${source.provider}-${index}`} className="gap-0.5">
                  <Text size="xs" weight="bold" tone={source.stale || source.is_mock ? "warning" : "muted"}>{`Thời tiết: ${sourceLine(source, data?.trip.timezone ?? "Asia/Ho_Chi_Minh")}`}</Text>
                  {source.attribution.map((credit) => (
                    <Text key={credit.url} size="xs" weight="bold" tone="primary" accessibilityRole="link" className="underline" onPress={() => void Linking.openURL(credit.url).catch(() => undefined)}>
                      {credit.text}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

function Group({ title, items, selected, disabled, onToggle, activities }: { title: string; items: RecommendationItem[]; selected: Set<string>; disabled: boolean; onToggle: (item: RecommendationItem) => void; activities: { id: string; title: string }[] }) {
  return (
    <View className="gap-2.5">
      <Text weight="extrabold" size="lg" accessibilityRole="header" className="mt-1 text-ink">
        {title}
      </Text>
      {items.map((item) => {
        const checked = selected.has(item.id);
        const name = itemTitle(item);
        const context = itemContext(item, activities);
        const note = item.warnings.map(warningLabel).find(Boolean);
        return (
          <Pressable
            key={item.id}
            accessibilityRole="checkbox"
            accessibilityLabel={name}
            accessibilityHint={item.reasons.join(". ")}
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={() => onToggle(item)}
            className={cn("flex-row items-start gap-3 rounded-xl border bg-surface p-3.5 active:opacity-80", checked ? "border-primary" : "border-border", disabled && "opacity-70")}
          >
            <View pointerEvents="none">
              <Checkbox checked={checked} label={name} onChange={() => undefined} />
            </View>
            <View className="flex-1 gap-1">
              <Text weight="bold">{name}</Text>
              {context && (
                <Text size="xs" weight="bold" tone="primary">
                  {context}
                </Text>
              )}
              {item.reasons.map((reason) => (
                <Text key={reason} size="sm">{`• ${reason}`}</Text>
              ))}
              {note && (
                <Text size="xs" weight="bold" tone="warning">
                  {note}
                </Text>
              )}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
