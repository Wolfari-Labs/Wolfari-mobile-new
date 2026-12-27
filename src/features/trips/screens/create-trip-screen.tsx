import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowRight, Building2, ChevronRight, Landmark, Minus, Mountain, PartyPopper, Plus, Sparkles, Tag, Umbrella, UtensilsCrossed, Waves, X, type LucideIcon } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { BackHandler, Keyboard, Pressable, View } from "react-native";

import { CalendarDays, Camera, Car, CircleAlert, Compass, MapPin } from "@/shared/ui/brand-lucide";
import { useSession } from "@/features/auth/session/session-provider";
import { useOpenedBy, usePageOpener } from "@/features/shell/page-opener";
import { errorMessage } from "@/shared/api/errors";
import { useApi } from "@/shared/api/use-api";
import { withImageForm } from "@/shared/files/upload-part";
import { useResource } from "@/shared/hooks/use-resource";
import { randomUUID } from "@/shared/operations/operation-id";
import { useLocalDraft } from "@/shared/storage/use-local-draft";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button, Callout, Card, Chip, FlyIn, Heading, IconButton, LinkText, ResourceState, Screen, Sheet, Text, TextField, toast, useRiseArrival } from "@/shared/ui";
import { photos } from "@/shared/ui/brand";
import { Disclosure } from "@/shared/ui/disclosure";
import { MoneyField } from "@/shared/ui/money-field";
import { cn } from "@/shared/ui/cn";
import { Press } from "@/shared/ui/press";
import { coverBody, coverProblem } from "../components/trip-cover";
import { TripDatesSheet } from "../components/trip-dates-sheet";
import { useCreateTripRequest } from "../hooks/use-create-trip-request";
import { copiedTripId, copyOf, copyPlan, moveDay, sampleDays, sampleSource, tripLength, tripSource } from "../model/copy-plan";
import { rangeLabel } from "../model/date-drag";
import { emptyCreateDraft, isCreateDraft, money, moneyLabel, type CreateDraft } from "../model/local-parity";
import { isSampleId, sampleIds, sampleTrip } from "../model/sample-trips";
import { TIMEZONES } from "../model/timezones";
import { coverPhoto } from "../model/trip-display";
import type { Trip } from "../types";
import { calendarLabel, localTimestamp, parseDate } from "../utils";

const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";
const DESTINATIONS = ["Đà Lạt", "Đà Nẵng", "Hội An", "Phú Quốc", "Hà Giang", "Ninh Bình", "Hạ Long", "Huế"];
// The server has no style field: the chosen labels open the note every member sees ("Phong cách: …").
const STYLES: { key: string; label: string; icon: LucideIcon }[] = [
  { key: "explore", label: "Khám phá", icon: Compass },
  { key: "relax", label: "Nghỉ dưỡng", icon: Umbrella },
  { key: "food", label: "Ẩm thực", icon: UtensilsCrossed },
  { key: "culture", label: "Văn hóa", icon: Landmark },
  { key: "beach", label: "Biển", icon: Waves },
  { key: "nature", label: "Thiên nhiên", icon: Mountain },
  { key: "city", label: "Thành phố", icon: Building2 },
  { key: "roadtrip", label: "Phượt", icon: Car },
  { key: "party", label: "Vui chơi", icon: PartyPopper },
];

/** `copy` names a trip to duplicate; otherwise the form starts blank, from a draft or from an idea. */
export default function CreateTripScreen() {
  const { copy } = useLocalSearchParams<{ copy?: string }>();
  return copy ? <CopyTripScreen id={copy} /> : <NewTripScreen />;
}

function CopyTripScreen({ id }: { id: string }) {
  const api = useApi();
  const { profile } = useSession();
  const draft = useLocalDraft("copy-trip", id, isCreateDraft);
  const resource = useResource(useCallback((signal: AbortSignal) => api.trips.get(id, signal), [api, id]));
  const trip = resource.data;
  if (!trip || !draft.ready)
    return (
      <Screen>
        <Header title="Nhân bản chuyến đi" />
        <ResourceState loading={resource.loading} error={resource.error} hasData={!!trip} onRetry={() => void resource.reload()} />
      </Screen>
    );
  const initial: CreateDraft = {
    ...emptyCreateDraft,
    name: `${trip.name.slice(0, 180)} (bản sao)`,
    description: (trip.description ?? "").slice(0, 4700),
    budget: trip.budget_amount ?? "",
    timezone: trip.timezone,
    template: copyOf(trip.id),
  };
  return <CreateTripForm key={`${profile?.id}:${id}`} initial={initial} draft={draft} original={trip} />;
}

function NewTripScreen() {
  const { idea, start, end } = useLocalSearchParams<{ idea?: string; start?: string; end?: string }>();
  const { profile } = useSession();
  const draft = useLocalDraft("new-trip", "create", isCreateDraft);
  if (!draft.ready)
    return (
      <Screen>
        <Header />
        <Callout tone={draft.error ? "danger" : "neutral"}>{draft.error ?? "Đang khôi phục bản nháp…"}</Callout>
        {draft.error && <Button label="Xóa bản nháp không đọc được" variant="outline" loading={draft.busy} onPress={() => void draft.clear()} />}
      </Screen>
    );
  return <CreateTripForm key={profile?.id} initial={draft.value ?? { ...emptyCreateDraft, name: idea ?? "", start: start ?? "", end: end ?? "" }} draft={draft} />;
}

function Header({ title = "Chuyến đi mới" }: { title?: string }) {
  const viaPlus = useOpenedBy("plus");
  const { close } = usePageOpener();
  const leave = useCallback(() => {
    const go = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/trips"));
    if (viaPlus) close("plus", go);
    else go();
  }, [close, viaPlus]);
  useEffect(() => {
    if (!viaPlus) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      leave();
      return true;
    });
    return () => back.remove();
  }, [leave, viaPlus]);
  return (
    <View className="min-h-12 flex-row items-center gap-3">
      <IconButton icon={X} label="Đóng" onPress={leave} />
      <Text weight="extrabold" size="lg" className="flex-1 text-center text-ink">
        {title}
      </Text>
      <View className="w-11" />
    </View>
  );
}

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <View className="gap-0.5">
      <Heading level={3}>{title}</Heading>
      {hint && <Text size="sm" tone="muted">{hint}</Text>}
    </View>
  );
}

function CreateTripForm({ initial, draft, original }: { initial: CreateDraft; draft: ReturnType<typeof useLocalDraft<CreateDraft>>; original?: Trip }) {
  const api = useApi();
  const { colors } = useTheme();
  const command = useCreateTripRequest();
  const viaPlus = useOpenedBy("plus");
  const arrival = useRiseArrival(usePageOpener().rise);
  const [form, setForm] = useState(initial);
  const [validation, setValidation] = useState<string>();
  const [cover, setCover] = useState<ImagePicker.ImagePickerAsset>();
  const [picking, setPicking] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [datesOpen, setDatesOpen] = useState(false);
  const [timezoneOpen, setTimezoneOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const busy = !command.ready || command.busy || draft.busy || !!command.pending || uploading || copying;

  const first = parseDate(form.start);
  const last = parseDate(form.end);
  const datesLabel = first && last ? rangeLabel(first, last) : "";
  const timezone = form.timezone ?? DEFAULT_TIMEZONE;
  const timezoneLabel = TIMEZONES.find((item) => item.value === timezone)?.label ?? timezone;
  const sample = isSampleId(form.template) ? sampleTrip(form.template) : undefined;
  // A copied itinerary needs at least as many days as it plans.
  const planned = original ? tripLength(original) : sampleDays(form.template);
  const styleKeys = form.style.split(",").filter(Boolean);
  const memberCount = Math.max(1, Number(form.members) || 1);
  const budgetValue = money(form.budget);
  const perPerson = budgetValue ? Math.floor(budgetValue / memberCount) : 0;
  const hasDraft = !!(draft.value || cover || form.name || form.start || form.end || form.description || form.budget || form.destination || form.style);
  const previewSource = cover ? { uri: cover.uri } : photos[coverPhoto({ id: form.name || "new", name: form.name, description: form.destination ? `Điểm đến: ${form.destination}` : null })];

  const update = (key: keyof CreateDraft, value: string) => {
    if (busy) return;
    setForm((old) => ({ ...old, [key]: value }));
    setValidation(undefined);
  };

  /** A sample brings its days and, while the trip has no name of its own, its name. */
  function pickSample(template: string) {
    if (busy) return;
    const days = sampleDays(template);
    setForm((old) => {
      const name = !old.name.trim() || old.name === sample?.title ? (isSampleId(template) ? sampleTrip(template).title : "") : old.name;
      const from = parseDate(old.start), to = parseDate(old.end);
      const needed = from && days ? moveDay(from, days - 1) : undefined;
      return { ...old, template, name, ...(needed && (!to || to < needed) ? { end: calendarLabel(needed) } : {}) };
    });
    setValidation(undefined);
  }

  function validate() {
    const name = form.name.trim();
    if (!name || name.length > 200) return void setValidation("Đặt tên cho chuyến đi (tối đa 200 ký tự).");
    const first = parseDate(form.start),
      last = parseDate(form.end);
    if (!first || !last) return void setValidation("Chọn ngày đi và ngày về.");
    if (last < first) return void setValidation("Ngày về cần bằng hoặc sau ngày đi.");
    if (planned && last < moveDay(first, planned - 1)) return void setValidation(`Cần ít nhất ${planned} ngày để chép đủ lịch trình.`);
    if (form.budget && !budgetValue) return void setValidation("Ngân sách là số tiền VND lớn hơn 0, tối đa 12 chữ số.");
    const startAt = localTimestamp(first, "00:00", timezone),
      // A trip made on the web runs to midnight; its copy must hold activities up to then too.
      endAt = original ? localTimestamp(moveDay(last, 1), "00:00", timezone) : localTimestamp(last, "23:59", timezone);
    if (!startAt || !endAt) return void setValidation("Múi giờ chưa hợp lệ. Hãy chọn lại múi giờ của chuyến đi.");
    return { name, start_at: startAt, end_at: endAt, timezone };
  }

  async function submit() {
    if (busy) return;
    const info = validate();
    if (!info) return;
    const styleNames = STYLES.filter((item) => styleKeys.includes(item.key))
      .map((item) => item.label)
      .join(", ");
    const description = [form.destination.trim() && `Điểm đến: ${form.destination.trim()}`, styleNames && `Phong cách: ${styleNames}`, form.description.trim()]
      .filter(Boolean)
      .join("\n")
      .slice(0, 5000);
    setSubmitting(true);
    try {
      const tripId = await command.start({ ...info, ...(description ? { description } : {}), ...(budgetValue ? { budget_amount: String(budgetValue) } : {}) }, form.template);
      if (tripId) await finish(tripId, form.template);
    } finally {
      setSubmitting(false);
    }
  }

  /** Continues where an earlier attempt stopped; false when something is still missing. */
  async function copyInto(tripId: string, template: string) {
    setCopying(true);
    setCopyError(undefined);
    try {
      const from = copiedTripId(template);
      const target = await api.trips.get(tripId);
      const source = from ? tripSource(...(await Promise.all([api.trips.get(from), api.trips.plan(from)]))) : sampleSource(template);
      if (!source) return true;
      await copyPlan(api.trips, target, source, randomUUID, async (dressCodeId) => {
        const photo = await api.trips.dressCodeImage(from!, dressCodeId);
        return (await withImageForm(photo, (body) => api.trips.uploadDressCodeImage(tripId, body))).image_id;
      });
      // The old cover is a nicety: the trip is complete without it.
      if (from && !cover && !target.cover_image_available)
        await api.trips
          .get(from)
          .then(async (old) => old.cover_image_available && withImageForm(await api.trips.cover(from), (body) => api.trips.uploadCover(tripId, body)))
          .catch(() => undefined);
      return true;
    } catch (cause) {
      setCopyError(errorMessage(cause));
      return false;
    } finally {
      setCopying(false);
    }
  }

  async function finish(tripId: string, template?: string) {
    if (template && template !== "blank" && !(await copyInto(tripId, template))) return;
    // The trip exists already; a failed cover upload must never block opening it.
    let coverFailed = false;
    if (cover) {
      setUploading(true);
      try {
        await api.trips.uploadCover(tripId, coverBody(cover));
      } catch {
        coverFailed = true;
      } finally {
        setUploading(false);
      }
    }
    if ((await draft.clear()) && (await command.acknowledge())) {
      if (coverFailed) toast.warning("Chuyến đi đã tạo xong. Bạn có thể đổi ảnh bìa trong cài đặt.", { title: "Ảnh bìa chưa tải lên được" });
      else toast.success("Mời bạn bè để cùng lên kế hoạch nhé.", { title: `${form.name.trim() || "Chuyến đi"} đã sẵn sàng` });
      router.replace({ pathname: "/trip/[id]", params: { id: tripId } });
    } else setValidation("Chuyến đi đã được tạo. Hãy mở lại danh sách chuyến đi; không tạo thêm chuyến mới.");
  }

  async function chooseCover() {
    if (busy || picking) return;
    setPicking(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsEditing: true, aspect: [16, 10] });
      if (result.canceled) return;
      const asset = result.assets[0];
      const problem = coverProblem(asset);
      if (problem) return setValidation(problem);
      setValidation(undefined);
      setCover(asset);
    } catch {
      setValidation("Không mở được thư viện ảnh. Hãy thử lại.");
    } finally {
      setPicking(false);
    }
  }

  async function discardDraft() {
    if (!(await draft.clear())) return;
    setForm({ ...emptyCreateDraft });
    setCover(undefined);
    setValidation(undefined);
    setDiscardOpen(false);
  }

  // A request saved by an earlier visit: finish it instead of creating a duplicate trip.
  if (!command.ready || (command.pending && !submitting)) {
    const pending = command.pending;
    return (
      <Screen>
        <Header />
        <Heading>{pending?.tripId && pending.template ? "Đã tạo chuyến, chưa chép xong lịch trình" : pending?.tripId ? "Chuyến đi đã được tạo" : "Tiếp tục yêu cầu tạo chuyến đi"}</Heading>
        {command.error && (
          <Callout icon={CircleAlert} tone="danger" live>
            {command.error}
          </Callout>
        )}
        {validation && <Callout tone="warning">{validation}</Callout>}
        {copyError && (
          <Callout icon={CircleAlert} tone="danger" live>
            {copyError}
          </Callout>
        )}
        {!command.ready ? (
          <Button label="Thử đọc lại yêu cầu" loading={command.busy} onPress={() => void command.load()} />
        ) : (
          <Card className="gap-3 p-4">
            <Text weight="bold" size="lg">
              {pending!.input.name}
            </Text>
            <Text tone="muted">
              {pending!.tripId && pending!.template ? "Các mục đã chép vẫn còn trong chuyến. Chép tiếp chỉ thêm phần còn thiếu, không tạo trùng." : pending!.tripId ? "Yêu cầu đã hoàn tất. Mở chuyến đi để tiếp tục." : "Yêu cầu trước chưa có kết quả. Gửi lại đúng yêu cầu này để kiểm tra; app sẽ không tạo chuyến đi trùng."}
            </Text>
            <Button
              label={pending!.tripId ? (pending!.template ? "Chép tiếp" : "Mở chuyến đi") : "Gửi lại yêu cầu đã lưu"}
              loading={command.busy || draft.busy || uploading || copying}
              onPress={() =>
                void (async () => {
                  const tripId = await command.retry();
                  if (tripId) await finish(tripId, pending!.template);
                })()
              }
            />
            {!!pending!.tripId && !!pending!.template && <Button label="Mở chuyến đi" variant="outline" disabled={command.busy || draft.busy || uploading || copying} onPress={() => void finish(pending!.tripId!)} />}
          </Card>
        )}
      </Screen>
    );
  }

  return (
    <Screen
      gap={20}
      arrival={viaPlus ? arrival : undefined}
      footer={
        <>
          <Button label={copying ? "Đang chép lịch trình…" : uploading ? "Đang tải ảnh bìa…" : original ? "Nhân bản" : "Tạo chuyến đi"} icon={ArrowRight} loading={command.busy || uploading || copying} disabled={busy || picking} onPress={() => void submit()} />
          {!original && <View className="flex-row justify-center gap-6">
            <LinkText label="Lưu nháp" disabled={busy || picking} onPress={() => void draft.save(form).then((ok) => ok && toast.pill("Đã lưu bản nháp trên thiết bị"))} />
            {hasDraft && <LinkText label="Bỏ nháp" disabled={busy || picking} onPress={() => setDiscardOpen(true)} />}
          </View>}
        </>
      }
    >
      <Header title={original && "Nhân bản chuyến đi"} />
      {original && (
        <Callout tone="primary">
          {`Chép lịch trình, địa điểm, hành lý và trang phục từ “${original.name}”. Thành viên, quỹ, mục đã đánh dấu xong, lời nhắc và bình chọn không được chép. Chọn ngày đi mới, mọi ngày tự dời theo.`}
        </Callout>
      )}

      {/* Cover: the destination photo until the user picks their own. */}
      <FlyIn>
        <View className="overflow-hidden rounded-card bg-surface-muted" style={{ aspectRatio: 16 / 10 }}>
          <Image source={previewSource} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={150} accessibilityLabel="Ảnh bìa chuyến đi" />
          <View className="absolute inset-x-0 bottom-0 flex-row items-end justify-between gap-3 bg-black/35 p-4">
            <View className="flex-1">
              <Text weight="extrabold" size="lg" tone="inverse" numberOfLines={1}>
                {form.name.trim() || form.destination.trim() || "Chuyến đi của nhóm"}
              </Text>
              <Text size="sm" tone="inverse" className="opacity-90">
                {form.start && form.end ? `${form.start} → ${form.end}` : "Chọn ngày để bắt đầu"}
              </Text>
            </View>
            <Press
              accessibilityRole="button"
              accessibilityLabel={cover ? "Đổi ảnh bìa" : "Chọn ảnh bìa (JPG/PNG, tối đa 5 MB)"}
              disabled={busy || picking}
              onPress={() => void chooseCover()}
              face="h-10 flex-row items-center gap-2 rounded-full bg-white px-4"
            >
              <Camera size={16} color={colors.ink} />
              <Text size="sm" weight="semibold" className="text-ink">
                {picking ? "Đang mở…" : cover ? "Đổi ảnh" : "Ảnh bìa"}
              </Text>
            </Press>
          </View>
          {cover && (
            <View className="absolute right-3 top-3">
              <IconButton icon={X} label="Bỏ ảnh đã chọn" size={36} onPress={() => setCover(undefined)} />
            </View>
          )}
        </View>
      </FlyIn>

      {validation && (
        <Callout icon={CircleAlert} tone="danger" live>
          {validation}
        </Callout>
      )}
      {command.error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {command.error}
        </Callout>
      )}
      {draft.error && <Callout tone="warning">{draft.error}</Callout>}

      <FlyIn>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={first && last ? `Ngày đi, ${datesLabel}` : "Ngày đi, chưa chọn"}
          accessibilityHint="Mở lịch để chọn ngày đi và ngày về"
          disabled={busy}
          onPress={() => {
            Keyboard.dismiss();
            setDatesOpen(true);
          }}
          className={cn("min-h-[68px] flex-row items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 active:opacity-80", busy && "opacity-50")}
        >
          <CalendarDays size={26} color={colors.primary} />
          <View className="flex-1">
            <Text size="sm" tone="muted">
              Ngày đi
            </Text>
            <Text weight="semibold" tone={first && last ? undefined : "muted"}>
              {first && last ? datesLabel : "Chọn ngày đi và ngày về"}
            </Text>
          </View>
          <ChevronRight size={19} color={colors.mutedForeground} />
        </Pressable>
      </FlyIn>

      {!original && (
        <FlyIn>
          <View className="gap-3">
            <SectionTitle title="Bắt đầu từ mẫu" hint="Có sẵn hoạt động theo ngày, chỉnh lại được sau" />
            <View className="flex-row flex-wrap gap-2">
              <Chip label="Chuyến trống" selected={!sample} onPress={() => pickSample("blank")} />
              {sampleIds.map((id) => (
                <Chip key={id} label={sampleTrip(id).title} selected={form.template === id} onPress={() => pickSample(id)} />
              ))}
            </View>
            {sample && <Text size="sm" tone="muted">{`${sample.days.length} ngày · ${sample.days.flat().length} điểm dừng\n${sample.route}`}</Text>}
          </View>
        </FlyIn>
      )}

      <FlyIn>
        <TextField label="Tên chuyến đi" icon={Tag} value={form.name} onChangeText={(value) => update("name", value)} placeholder="Ví dụ: Đà Lạt cuối tuần" maxLength={200} editable={!busy} />
      </FlyIn>

      <FlyIn>
        <View className="gap-3">
          <SectionTitle title="Đi đâu?" />
          <TextField label="Điểm đến chính" hideLabel icon={MapPin} value={form.destination} onChangeText={(value) => update("destination", value)} placeholder="Thành phố, tỉnh hoặc vùng" maxLength={120} editable={!busy} />
          <View className="flex-row flex-wrap gap-2">
            {DESTINATIONS.map((city) => (
              <Chip key={city} label={city} selected={form.destination.trim() === city} onPress={() => update("destination", form.destination.trim() === city ? "" : city)} />
            ))}
          </View>
        </View>
      </FlyIn>

      <FlyIn>
        <View className="gap-3">
          <SectionTitle title="Kiểu chuyến đi" hint="Chọn nhiều, Wolfari dựa vào đây để gợi ý" />
          <View className="flex-row flex-wrap gap-2.5">
            {STYLES.map(({ key, label, icon: Glyph }) => {
              const checked = styleKeys.includes(key);
              return (
                <Pressable
                  key={key}
                  accessibilityRole="checkbox"
                  accessibilityLabel={label}
                  accessibilityState={{ checked, disabled: busy }}
                  disabled={busy}
                  onPress={() => update("style", (checked ? styleKeys.filter((item) => item !== key) : [...styleKeys, key]).join(","))}
                  style={{ width: "31%" }}
                  className={cn("items-center gap-2 overflow-hidden rounded-xl border bg-surface pb-3 active:opacity-80", checked ? "border-primary" : "border-border")}
                >
                  <View className={cn("h-14 w-full items-center justify-center", checked ? "bg-primary" : "bg-primary-soft")}>
                    <Glyph size={24} color={checked ? colors.primaryForeground : colors.primarySoftForeground} strokeWidth={2} />
                  </View>
                  <Text size="sm" weight="semibold" className={checked ? "text-primary" : "text-ink"}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </FlyIn>

      <FlyIn>
        <View className="gap-3">
          <SectionTitle title="Ai đi cùng?" hint="Ước tính để chia ngân sách — mời bạn bè sau khi tạo" />
          <Card className="flex-row items-center gap-3 p-3">
            <IconButton icon={Minus} label="Bớt một người" disabled={busy || memberCount <= 1} onPress={() => update("members", String(memberCount - 1))} />
            <View className="flex-1 items-center">
              <Text weight="extrabold" size="lg" className="text-ink">{`${memberCount} người`}</Text>
            </View>
            <IconButton icon={Plus} label="Thêm một người" disabled={busy || memberCount >= 50} onPress={() => update("members", String(memberCount + 1))} />
          </Card>
        </View>
      </FlyIn>

      <FlyIn>
        <View className="gap-3">
          <SectionTitle title="Ngân sách" hint="Không bắt buộc — tổng dự kiến của cả nhóm" />
          <MoneyField label="Ngân sách dự kiến (VND)" hideLabel value={form.budget} onChangeText={(value) => update("budget", value)} maxDigits={12} editable={!busy} />
          {!!budgetValue && <Text size="sm" tone="muted">{`≈ ${moneyLabel(perPerson)} mỗi người · ${memberCount} người`}</Text>}
        </View>
      </FlyIn>

      <FlyIn>
        <TextField label="Lời nhắn cho nhóm" value={form.description} onChangeText={(value) => update("description", value)} multiline maxLength={4700} editable={!busy} placeholder="Không bắt buộc" />
      </FlyIn>

      <FlyIn>
        <Disclosure title={`Múi giờ: ${timezoneLabel}`}>
          <Button label="Đổi múi giờ" size="sm" variant="outline" disabled={busy} onPress={() => setTimezoneOpen(true)} />
        </Disclosure>
      </FlyIn>

      <FlyIn>
        <Callout icon={Sparkles} tone="sun">
          Sau khi tạo, bạn có thể mời bạn đồng hành, thêm điểm đến và nhận gợi ý hành lý, trang phục.
        </Callout>
      </FlyIn>

      <TripDatesSheet
        open={datesOpen}
        first={first && last ? first : undefined}
        last={first && last ? last : undefined}
        onClose={() => setDatesOpen(false)}
        onChoose={(from, to) => {
          const needed = planned ? moveDay(from, planned - 1) : to;
          update("start", calendarLabel(from));
          update("end", calendarLabel(to < needed ? needed : to));
        }}
      />

      <Sheet open={timezoneOpen} onClose={() => setTimezoneOpen(false)} title="Múi giờ chuyến đi">
        <View className="flex-row flex-wrap gap-2">
          {TIMEZONES.map((item) => (
            <Chip
              key={item.value}
              label={item.label}
              selected={item.value === timezone}
              onPress={() => {
                update("timezone", item.value);
                setTimezoneOpen(false);
              }}
            />
          ))}
        </View>
      </Sheet>

      <Sheet
        open={discardOpen}
        onClose={() => !draft.busy && setDiscardOpen(false)}
        title="Bỏ bản nháp?"
        description="Thông tin đang nhập và bản nháp trên thiết bị sẽ bị xóa."
        footer={<Button label="Bỏ bản nháp" variant="danger" loading={draft.busy} onPress={() => void discardDraft()} />}
      >
        <Text tone="muted">Không khôi phục lại được sau khi xóa.</Text>
      </Sheet>
    </Screen>
  );
}
