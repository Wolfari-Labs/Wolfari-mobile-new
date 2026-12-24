import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { openURL } from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { Check, ChevronLeft, Navigation } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CalendarDays, CalendarPlus, CircleAlert, Clock, Compass, Heart, MapPin, Pencil, Shirt } from "@/shared/ui/brand-lucide";
import { useApi } from "@/shared/api/use-api";
import { useCommand } from "@/shared/hooks/use-command";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button, Callout, EmptyState, Eyebrow, IconButton, ResourceState, Screen, TopBar } from "@/shared/ui";
import { PlaceNumber } from "../components/activity-row";
import { usePlaceSelection } from "../components/place-selection";
import { useTrip } from "../hooks/use-trip";
import { centerOf, durationLabel, formActivityType } from "../model/place";
import { coordsOf, fromPoi, fromSaved, matchingLocation, storeLocation, type PlaceItem } from "../model/place-item";
import { activityDay, calendarLabel, sortedActivities, timeLabel, tripDays } from "../utils";

function usePlaceLookup(
  id: string,
  placeId: string | undefined,
  searchName: string | undefined,
  providerId: string | null | undefined,
  latitude: number | undefined,
  longitude: number | undefined,
  enabled: boolean,
) {
  const api = useApi();
  return useResource(
    useCallback(
      async (signal: AbortSignal): Promise<PlaceItem | undefined> => {
        if (!searchName || !placeId) return;
        if (providerId || placeId.startsWith("poi:")) {
          const result = await api.trips.poiSearch(id, { q: searchName, category: "all", latitude, longitude, limit: 40 }, signal);
          const poi = result.data.find((p) => (providerId ? p.id === providerId : "poi:" + p.id === placeId));
          return poi && fromPoi(poi);
        }
        const result = await api.trips.searchPlaces(id, searchName, signal);
        const item = result.data.find((p) => "search:" + p.id === placeId);
        if (item) return { id: placeId, name: item.name, address: item.address, ...item.coordinates, attribution: result.meta.attribution ?? [], source: "Dịch vụ địa điểm" };
      },
      [api, id, placeId, searchName, providerId, latitude, longitude],
    ),
    enabled,
  );
}

export default function PlaceDetailScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { placeId, activityId, q } = useLocalSearchParams<{ placeId?: string; activityId?: string; q?: string }>();
  const resource = useTrip();
  const { id, data, api } = resource;
  const command = useCommand();
  const { place: selected } = usePlaceSelection();
  const cached = selected?.id === placeId ? selected : undefined;
  const savedById = data?.plan.selected_locations.find((p) => p.id === placeId);
  const providerId = savedById?.provider_place_id;
  const searchName = savedById?.name ?? q;
  const center = savedById ? coordsOf(fromSaved(savedById)) : centerOf((data?.plan.selected_locations ?? []).flatMap((p) => coordsOf(fromSaved(p)) ?? []));
  const needsSearch = !!q && !cached && !!data && (placeId?.startsWith("poi:") || placeId?.startsWith("search:")) === true;
  const lookup = usePlaceLookup(id, placeId, searchName, providerId, center?.latitude, center?.longitude, needsSearch || !!providerId);
  // Keep the group's saved identity/address while enriching it with its provider's photo and tips.
  const place = savedById ? { ...lookup.data, ...fromSaved(savedById) } : (cached ?? lookup.data);
  const saved = place && data && matchingLocation(data.plan.selected_locations, place);
  const savedIndex = saved && data ? data.plan.selected_locations.findIndex((item) => item.id === saved.id) : -1;
  const activities = saved && data ? sortedActivities(data.plan.activities.filter((a) => a.selected_location_id === saved.id)) : [];
  const activity = activities.find((a) => a.id === activityId) ?? activities[0];
  const trip = data?.trip;
  const days = trip ? tripDays(trip) : [];
  const day = activity && trip ? activityDay(activity, trip.timezone) : undefined;
  const writable = !!data?.plan.permissions.can_edit && !resource.loading && !resource.error && !command.busy;
  const [linkError, setLinkError] = useState<string>();
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/trip/[id]/places", params: { id } }));

  async function save() {
    if (saved || !place || !data?.plan.capabilities?.locations_write || !writable) return saved;
    const version = data.plan.plan_version;
    const added = await command.run({ placeId, version }, (key) => storeLocation(api.trips, id, place, version, key));
    if (added) await resource.reload();
    return added;
  }
  async function add() {
    if (!place || !writable) return;
    const location = saved ?? (await save());
    if (!location && data?.plan.capabilities?.locations_write) return;
    router.push({
      pathname: "/trip/[id]/activity",
      params: {
        id,
        title: place.name,
        note: place.address,
        ...(location ? { locationId: location.id } : {}),
        ...(place.durationMin ? { duration: String(place.durationMin) } : {}),
        ...(place.activityType ? { activityType: formActivityType(place.activityType) } : {}),
      },
    });
  }

  if (!data || !place || !trip)
    return (
      <Screen>
        <TopBar title="Chi tiết địa điểm" onBack={back} />
        <ResourceState loading={resource.loading} error={resource.error} hasData={!!data} onRetry={() => void resource.reload()} />
        {needsSearch && <ResourceState loading={lookup.loading} error={lookup.error} hasData={!!lookup.data} onRetry={() => void lookup.reload()} />}
        {data && !lookup.loading && !lookup.error && (
          <EmptyState scene="search" title="Chưa tìm thấy địa điểm" body="Mở bản đồ để chọn lại địa điểm của chuyến đi.">
            <Button label="Về bản đồ" variant="secondary" onPress={back} />
          </EmptyState>
        )}
      </Screen>
    );

  const facts = [
    { icon: Clock, label: "Thời gian gợi ý", value: durationLabel(place.durationMin) ? `Nên dành ${durationLabel(place.durationMin).replace("~", "khoảng ")}` : undefined },
    { icon: Compass, label: "Loại hình", value: place.categoryLabel },
    { icon: Shirt, label: "Trang phục gợi ý", value: place.dressHint },
  ].filter((fact) => fact.value);
  const hasCoords = place.latitude !== null && place.longitude !== null;
  return (
    <Screen
      gap={16}
      footer={
        activity ? (
          <View className="flex-row gap-2.5">
            {data.plan.permissions.can_edit && (
              <Button
                label="Chỉnh sửa"
                icon={Pencil}
                variant="outline"
                block={false}
                className="flex-1"
                disabled={!writable}
                onPress={() => router.push({ pathname: "/trip/[id]/activity", params: { id, activityId: activity.id } })}
              />
            )}
            <Button
              label="Lịch trình"
              icon={CalendarDays}
              block={false}
              className="flex-1"
              onPress={() => router.navigate({ pathname: "/trip/[id]/itinerary", params: { id, day: day ?? "unscheduled" } })}
            />
          </View>
        ) : data.plan.permissions.can_edit ? (
          <Button label="Thêm vào lịch trình" icon={CalendarPlus} disabled={!writable} loading={command.busy} onPress={() => void add()} />
        ) : undefined
      }
    >
      <View style={{ marginTop: -(insets.top + 12) }} className="-mx-5 h-[300px] overflow-hidden bg-primary-soft">
        {place.photo ? (
          <Image source={{ uri: place.photo.fullUri ?? place.photo.uri }} style={{ position: "absolute", inset: 0 }} contentFit="cover" accessibilityLabel={"Ảnh " + place.name} />
        ) : (
          <View className="flex-1 items-center justify-center">
            <MapPin size={88} color={colors.primary} />
          </View>
        )}
        <LinearGradient colors={["rgba(0,0,0,0.25)", "rgba(0,0,0,0.05)", "rgba(0,0,0,0.78)"]} locations={[0, 0.45, 1]} style={{ position: "absolute", inset: 0 }} />
        <View style={{ top: insets.top + 10 }} className="absolute left-4 right-4 flex-row justify-between">
          <IconButton icon={ChevronLeft} label="Quay lại" onPress={back} />
          {saved ? (
            <View accessible accessibilityLabel="Đã lưu cho nhóm" className="h-11 flex-row items-center gap-1.5 rounded-full bg-surface px-3.5">
              <Check size={16} color={colors.success} />
              <Text className="font-sans-semibold text-[13px] text-success">Đã lưu cho nhóm</Text>
            </View>
          ) : (
            data.plan.capabilities?.locations_write && data.plan.permissions.can_edit && <IconButton icon={Heart} label="Lưu địa điểm cho nhóm" disabled={!writable} onPress={() => void save()} />
          )}
        </View>
        <View className="absolute bottom-0 left-0 right-0 gap-1 p-5">
          <View className="flex-row items-center gap-2">
            {savedIndex >= 0 && <PlaceNumber number={savedIndex + 1} size={28} />}
            <Text accessibilityRole="header" className="flex-1 font-sans-extrabold text-[24px] leading-[29px] tracking-[-0.5px] text-white">
              {place.name}
            </Text>
          </View>
          {!!place.address && <Text className="font-sans text-[13px] text-white/85">{place.address}</Text>}
          {place.photo && (
            <Text accessibilityRole="link" onPress={() => void openURL(place.photo!.sourceUrl).catch(() => setLinkError("Chưa thể mở nguồn."))} className="font-sans text-[10px] text-white/70">
              Ảnh: {place.photo.attribution}
            </Text>
          )}
        </View>
      </View>

      <View className="gap-4">
        {facts.length > 0 && (
          <View className="gap-2.5 rounded-card border border-border bg-surface p-4">
            {facts.map(({ icon: Glyph, label, value }) => (
              <View key={label} accessible accessibilityLabel={`${label}: ${value}`} className="flex-row items-center gap-2.5">
                <Glyph size={16} color={colors.mutedForeground} />
                <Text className="flex-1 font-sans text-[14px] text-foreground">{value}</Text>
              </View>
            ))}
          </View>
        )}
        {!!activity?.public_description && (
          <View className="gap-1.5">
            <Eyebrow>Giới thiệu</Eyebrow>
            <Text className="font-sans text-[15px] leading-[22px] text-foreground">{activity.public_description}</Text>
          </View>
        )}
        {activities.length > 0 && (
          <View className="gap-2">
            <Eyebrow>Trong lịch trình</Eyebrow>
            {activities.map((item) => {
              const date = activityDay(item, trip.timezone);
              const index = date ? days.indexOf(date) : -1;
              return (
                <View key={item.id} className="flex-row items-center gap-2">
                  <CalendarDays size={16} color={colors.mutedForeground} />
                  <Text className="font-sans-semibold text-[14px] text-ink">{date ? (index >= 0 ? `Ngày ${index + 1}` : calendarLabel(date)) : "Chưa xếp"}</Text>
                  <Text numberOfLines={1} className="flex-1 font-sans text-[14px] text-muted-foreground">
                    {item.title}
                  </Text>
                  {item.starts_at && <Text className="font-sans text-[12px] text-muted-foreground">{timeLabel(item.starts_at, trip.timezone)}</Text>}
                </View>
              );
            })}
          </View>
        )}
        {hasCoords && (
          <Button
            label="Chỉ đường"
            icon={Navigation}
            variant="secondary"
            size="md"
            onPress={() => void openURL(`https://www.google.com/maps/dir/?api=1&destination=${place.latitude},${place.longitude}`).catch(() => setLinkError("Chưa thể mở chỉ đường."))}
          />
        )}
        <View className="gap-1">
          <Text className="font-sans text-[12px] text-muted-foreground">Nguồn địa điểm · {place.source}</Text>
          {place.attribution.map(({ text, url }) => (
            <Text key={text} accessibilityRole="link" onPress={() => void openURL(url).catch(() => setLinkError("Chưa thể mở nguồn."))} className="font-sans text-[12px] text-primary underline">
              {text}
            </Text>
          ))}
        </View>
        {(linkError || command.error || resource.error) && (
          <Callout icon={CircleAlert} tone="danger" live>
            {linkError || command.error || resource.error!}
          </Callout>
        )}
      </View>
    </Screen>
  );
}
