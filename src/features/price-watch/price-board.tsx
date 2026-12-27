import { ChevronDown, ChevronUp, Minus, Plus, TrendingDown, TrendingUp } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Easing, ReduceMotion, useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Line, Path, Rect } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { moneyLabel, statusLabel } from "@/features/finance/extended-model";
import { historyTimeLabel } from "@/features/finance/history-labels";
import { PLANE_PATH } from "@/features/shell/plane-path";
import { dateKey } from "@/features/trips/utils";
import { useApi } from "@/shared/api/use-api";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { Badge, Card, Icon, IconButton, ResourceState, Text } from "@/shared/ui";
import { BellRing } from "@/shared/ui/brand-lucide";
import { WATCH_TIMEZONE, type Observation, type Watch } from "./api";
import { freshnessLabel, priceKindLabel } from "./labels";
import {
  barX,
  BOTTOM,
  CHART_HEIGHT,
  isBelow,
  kLabel,
  limitAt,
  limitY,
  positionAt,
  priceScale,
  priceY,
  ridePath,
  ridePose,
  stepLimit,
  type Scale,
} from "./price-chart";
import { seriesChange, weekSeries } from "./series";

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** Fixed: the line of the plane and the alert limit read on both themes. */
const ROUTE_COLOR = "#f7b52c";
const LIMIT_COLOR = "#e8652b";
/** The route card stays deep teal on both themes: it carries white text. */
const ROUTE_CARD = "#0f3a45";
const BAR_GAP = 0.62;
const TAG = { width: 78, height: 26 };

const passengers = (p: { adults: number; children: number; infants: number }) =>
  [`${p.adults} người lớn`, p.children > 0 && `${p.children} trẻ em`, p.infants > 0 && `${p.infants} em bé`].filter(Boolean).join(", ");
const dayOf = (o: Observation) => dateKey(o.observed_at, WATCH_TIMEZONE);
const shortDay = (o: Observation) => {
  const [, month, day] = dayOf(o).split("-");
  return `${day}/${month}`;
};

/**
 * The route of a watch and its prices. A finger slides the plane along the price line to read any
 * day; the orange limit can be dragged or stepped with − / +. Once today's price is below it, the
 * plane on the route card lands and the bell rings.
 */
export function PriceBoard({ watch, own, limit, onLimit }: {
  watch: Watch;
  own: boolean;
  /** The limit being edited, in VND digits. */
  limit: string;
  onLimit?: (digits: string) => void;
}) {
  const api = useApi();
  const observations = useResource(useCallback((signal: AbortSignal) => api.priceWatch.observations(watch.id, null, signal), [api, watch.id]));
  const items = observations.data?.items ?? [];
  const series = weekSeries(items).slice(-24);
  const latest = [...items].sort((a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at))[0];
  const today = latest ? Number(latest.price) : undefined;
  const value = Number(limit) || 0;
  const below = today !== undefined && isBelow(today, value);
  const q = watch.normalized_query;

  return (
    <>
      <View className="gap-3 rounded-card p-5" style={styles.route}>
        <View className="flex-row items-center gap-2">
          <Text weight="extrabold" tone="inverse" className="text-[28px]">{q.origin}</Text>
          <RouteArc landed={below} />
          <Text weight="extrabold" tone="inverse" className="text-[28px]">{q.destination}</Text>
        </View>
        <Text size="sm" tone="inverse" className="opacity-80">
          {`${historyTimeLabel(q.departure_at, q.departure_timezone ?? WATCH_TIMEZONE)} · ${passengers(q.passengers)}`}
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {below && watch.status === "ACTIVE" ? (
            <Badge label="Đã dưới mức báo" tone="sun" />
          ) : (
            <Badge label={statusLabel[watch.status] ?? watch.status} tone={watch.status === "ACTIVE" ? "success" : "neutral"} />
          )}
          {!own && <Badge label="Của thành viên khác" tone="info" />}
        </View>
      </View>

      {observations.loading && !observations.data ? (
        <ResourceState loading error={undefined} hasData={false} onRetry={() => undefined} />
      ) : observations.error ? (
        <ResourceState loading={false} error={observations.error} hasData={false} onRetry={() => void observations.reload()} />
      ) : (
        <PriceCard series={series} latest={latest} stale={!!observations.data?.stale} saved={Number(watch.threshold_price)} limit={value} below={below} onLimit={onLimit} />
      )}
    </>
  );
}

/** The dotted arc between the two airports; the plane waits halfway and lands when the price is right. */
function RouteArc({ landed }: { landed: boolean }) {
  const { reduceMotion } = useAccessibilityPreferences();
  const [width, setWidth] = useState(0);
  const hop = useSharedValue(landed ? 1 : 0.5);
  const box = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    hop.set(withTiming(landed ? 1 : 0.5, { duration: reduceMotion ? 0 : 800, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.Never }));
  }, [landed, reduceMotion, hop]);
  const plane = useAnimatedStyle(() => {
    const w = box.get();
    const t = hop.get();
    // M4 34 Q w/2 4 w-4 34
    const x = (1 - t) * (1 - t) * 4 + 2 * (1 - t) * t * (w / 2) + t * t * (w - 4);
    const y = (1 - t) * (1 - t) * 34 + 2 * (1 - t) * t * 4 + t * t * 34;
    const dx = 2 * (1 - t) * (w / 2 - 4) + 2 * t * (w - 4 - w / 2);
    const dy = 2 * (1 - t) * (4 - 34) + 2 * t * (34 - 4);
    return { opacity: w ? 1 : 0, transform: [{ translateX: x - 11 }, { translateY: y - 11 }, { rotate: `${(Math.atan2(dy, dx) * 180) / Math.PI}deg` }] };
  });
  return (
    <View
      className="h-11 flex-1"
      onLayout={(event) => {
        setWidth(event.nativeEvent.layout.width);
        box.set(event.nativeEvent.layout.width);
      }}
    >
      {width > 0 && (
        <Svg width={width} height={44} pointerEvents="none">
          <Path d={`M4 34Q${width / 2} 4 ${width - 4} 34`} stroke="#ffffff" strokeOpacity={0.45} strokeWidth={2} strokeDasharray="2 6" strokeLinecap="round" fill="none" />
        </Svg>
      )}
      <Animated.View pointerEvents="none" style={[styles.routePlane, plane]}>
        <Svg width={22} height={22} viewBox="0 0 48 48">
          <Path d={PLANE_PATH} fill="#ffffff" />
        </Svg>
      </Animated.View>
    </View>
  );
}

function PriceCard({ series, latest, stale, saved, limit, below, onLimit }: {
  series: Observation[];
  latest?: Observation;
  stale: boolean;
  /** The saved limit: the chart keeps its scale while a new one is dragged. */
  saved: number;
  limit: number;
  below: boolean;
  onLimit?: (digits: string) => void;
}) {
  const [active, setActive] = useState<number>();
  const prices = series.map((o) => Number(o.price));
  const shown = active !== undefined ? series[active] : undefined;
  const change = seriesChange(series);
  const days = new Set(series.map(dayOf)).size === series.length;
  const unit = days ? "ngày" : "lần kiểm tra";
  const count = prices.filter((price) => isBelow(price, limit)).length;
  const pick = active !== undefined && shown ? Math.round(((prices[active] - prices[0]) / prices[0]) * 100) : 0;
  const pickLabel = (o: Observation) => (days ? `Ngày ${shortDay(o)}` : `${shortDay(o)} ${historyTimeLabel(o.observed_at, WATCH_TIMEZONE).slice(-5)}`);

  return (
    <Card className="gap-3 p-4">
      <View className="flex-row items-end gap-3">
        <View className="flex-1 gap-0.5">
          <Text size="xs" weight="extrabold" tone="muted" className="uppercase tracking-[1.3px]">
            {shown ? pickLabel(shown) : "Giá mới nhất"}
          </Text>
          <Text weight="extrabold" className="text-[26px] tracking-[-0.5px] text-ink">
            {shown ? moneyLabel(shown.price) : latest ? moneyLabel(latest.price) : "Chưa có giá"}
          </Text>
        </View>
        {shown ? (
          <Text size="sm" weight="bold" tone={active === 0 ? "muted" : pick <= 0 ? "success" : "danger"}>
            {active === 0 ? "Ngày đầu theo dõi" : `${pick > 0 ? "+" : ""}${pick}% so với ${shortDay(series[0])}`}
          </Text>
        ) : (
          change !== undefined && (
            <View className="flex-row items-center gap-1">
              <Icon as={change <= 0 ? TrendingDown : TrendingUp} size={16} tone={change <= 0 ? "success" : "danger"} />
              <Text size="sm" weight="bold" tone={change <= 0 ? "success" : "danger"}>{`${change > 0 ? "+" : ""}${change}% / 7 ngày`}</Text>
            </View>
          )
        )}
      </View>

      {series.length > 1 && <PriceChart series={series} prices={prices} saved={saved} limit={limit} active={active} onActive={setActive} onLimit={onLimit} />}

      {onLimit && limit > 0 && (
        <View className="flex-row items-center gap-3">
          <IconButton icon={Minus} label="Giảm mức báo 50.000 ₫" size={36} disabled={limit <= 50_000} onPress={() => onLimit(String(stepLimit(limit, -1)))} />
          <View className="flex-1 items-center">
            <Text size="xs" tone="muted">Mức báo giá</Text>
            <Text weight="extrabold" style={{ color: LIMIT_COLOR }}>{moneyLabel(String(limit))}</Text>
          </View>
          <IconButton icon={Plus} label="Tăng mức báo 50.000 ₫" size={36} onPress={() => onLimit(String(stepLimit(limit, 1)))} />
        </View>
      )}

      {latest && limit > 0 && <LimitNote below={below} today={latest.price} count={count} total={prices.length} unit={unit} />}

      <Text size="xs" tone="muted">
        {[latest ? priceKindLabel(latest.provider) : undefined, latest ? freshnessLabel(latest.fare_metadata) : undefined, stale ? "có thể đã cũ" : undefined].filter(Boolean).join(" · ") || "Hệ thống sẽ kiểm tra giá định kỳ."}
      </Text>
    </Card>
  );
}

/** What the limit means for the prices seen. The bell rings when today's price falls under it. */
function LimitNote({ below, today, count, total, unit }: { below: boolean; today: string; count: number; total: number; unit: string }) {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const ring = useSharedValue(1.3);
  const was = useRef(below);
  useEffect(() => {
    if (below && !was.current && !reduceMotion) {
      ring.set(0);
      ring.set(withTiming(1.3, { duration: 1300, easing: Easing.linear, reduceMotion: ReduceMotion.Never }));
    }
    was.current = below;
  }, [below, reduceMotion, ring]);
  const bell = useAnimatedStyle(() => {
    const t = ring.get();
    return { transform: [{ rotate: `${t >= 1.3 ? 0 : Math.sin(t * 24) * 20 * (1 - t / 1.3)}deg` }] };
  });
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: below ? colors.sunSoft : colors.primarySoft }} className="flex-row items-center gap-2.5 rounded-[14px] px-3 py-2.5">
      <Animated.View style={bell}>
        <BellRing size={18} color={below ? colors.sunSoftForeground : colors.primarySoftForeground} />
      </Animated.View>
      <Text size="sm" weight="semibold" style={{ color: below ? colors.sunSoftForeground : colors.primarySoftForeground }} className="flex-1">
        {below
          ? `Giá hôm nay ${moneyLabel(today)} đã thấp hơn mức này. Nên xem vé ngay.`
          : count
            ? `Có ${count}/${total} ${unit} giá thấp hơn mức này.`
            : `Chưa ${unit} nào thấp hơn. Giá hôm nay ${moneyLabel(today)} vẫn cao hơn mức này.`}
      </Text>
    </View>
  );
}

function PriceChart({ series, prices, saved, limit, active, onActive, onLimit }: {
  series: Observation[];
  prices: number[];
  saved: number;
  limit: number;
  active?: number;
  onActive: (index: number | undefined) => void;
  onLimit?: (digits: string) => void;
}) {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const [width, setWidth] = useState(0);
  const count = prices.length;
  const scale: Scale = useMemo(() => priceScale(prices, saved), [prices, saved]);
  const box = useSharedValue(0);
  const position = useSharedValue(count - 1);
  const lifted = useSharedValue(0);
  const shownIndex = useSharedValue(-1);
  const limitPx = limitY(limit || saved, scale);
  const lineY = useSharedValue(limitPx);
  const dragFrom = useSharedValue(0);
  const dragged = useSharedValue(0);
  useEffect(() => {
    lineY.set(limitPx);
  }, [limitPx, lineY]);

  const latest = useRef({ onActive, onLimit });
  useEffect(() => {
    latest.current = { onActive, onLimit };
  }, [onActive, onLimit]);

  // RNGH registers these callbacks during render, but only invokes them for events.
  /* eslint-disable react-hooks/refs */
  const scrub = useMemo(() => {
    const show = (index: number) => latest.current.onActive(index < 0 ? undefined : index);
    const glide = reduceMotion ? 0 : 650;
    return Gesture.Pan()
      .maxPointers(1)
      .activeOffsetX([-8, 8])
      .failOffsetY([-12, 12])
      .onStart((event) => {
        lifted.set(withTiming(1, { duration: 120, reduceMotion: ReduceMotion.Never }));
        position.set(positionAt(event.x, count, box.get()));
      })
      .onUpdate((event) => {
        position.set(positionAt(event.x, count, box.get()));
        const index = Math.round(position.get());
        if (index !== shownIndex.get()) {
          shownIndex.set(index);
          scheduleOnRN(show, index);
        }
      })
      .onFinalize(() => {
        lifted.set(withTiming(0, { duration: 160, reduceMotion: ReduceMotion.Never }));
        position.set(withTiming(count - 1, { duration: glide, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.Never }));
        shownIndex.set(-1);
        scheduleOnRN(show, -1);
      });
  }, [count, reduceMotion, box, lifted, position, shownIndex]);

  const canDrag = !!onLimit;
  const drag = useMemo(() => {
    const set = (price: number) => latest.current.onLimit?.(String(price));
    return Gesture.Pan()
      .enabled(canDrag)
      .maxPointers(1)
      .minDistance(2)
      .onStart(() => {
        dragFrom.set(lineY.get());
      })
      .onUpdate((event) => {
        const price = limitAt(dragFrom.get() + event.translationY, scale);
        if (price !== dragged.get()) {
          dragged.set(price);
          scheduleOnRN(set, price);
        }
      })
      .onFinalize(() => {
        dragged.set(0);
      });
  }, [canDrag, scale, lineY, dragFrom, dragged]);
  /* eslint-enable react-hooks/refs */

  const ride = useAnimatedProps(() => ({ d: box.get() ? ridePath(prices, position.get(), scale, box.get()) : "M0 0" }));
  const plane = useAnimatedStyle(() => {
    const pose = ridePose(prices, position.get(), scale, box.get());
    return {
      opacity: box.get() ? 1 : 0,
      transform: [{ translateX: pose.x - 17 }, { translateY: pose.y - 17 }, { scale: 1 + 0.14 * lifted.get() }],
    };
  });
  const tilt = useAnimatedStyle(() => ({ transform: [{ rotate: `${ridePose(prices, position.get(), scale, box.get()).angle}deg` }] }));
  const stem = useAnimatedStyle(() => {
    const pose = ridePose(prices, position.get(), scale, box.get());
    return { opacity: lifted.get() * 0.5, transform: [{ translateX: pose.x - 1 }, { translateY: pose.y + 17 }], height: Math.max(0, BOTTOM - pose.y - 17) };
  });

  const bar = Math.min(27, (width / count) * BAR_GAP);
  const step = (direction: -1 | 1) => {
    const index = Math.max(0, Math.min(count - 1, (active ?? count - 1) + direction));
    position.set(index);
    onActive(index === count - 1 && active === undefined ? undefined : index);
  };

  return (
    <View>
      <GestureDetector gesture={scrub} touchAction="pan-y" userSelect="none">
        <View
          collapsable={false}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`Giá ${count} lần gần nhất, từ ${moneyLabel(String(Math.min(...prices)))} đến ${moneyLabel(String(Math.max(...prices)))}. Vuốt lên hoặc xuống để xem từng ngày.`}
          accessibilityValue={{ text: active !== undefined ? `${shortDay(series[active])}: ${moneyLabel(series[active].price)}` : `Mới nhất: ${moneyLabel(series[count - 1].price)}` }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(event) => step(event.nativeEvent.actionName === "increment" ? 1 : -1)}
          onLayout={(event) => {
            setWidth(event.nativeEvent.layout.width);
            box.set(event.nativeEvent.layout.width);
          }}
          style={{ height: CHART_HEIGHT }}
        >
          {width > 0 && (
            <Svg width={width} height={CHART_HEIGHT} pointerEvents="none">
              {prices.map((price, index) => {
                const top = Math.min(BOTTOM - 6, priceY(price, scale));
                const low = isBelow(price, limit);
                return (
                  <Rect
                    key={series[index].id}
                    x={barX(index, count, width) - bar / 2}
                    y={top}
                    width={bar}
                    height={BOTTOM - top + 8}
                    rx={Math.min(7, bar / 2)}
                    fill={low ? colors.success : colors.primary}
                    fillOpacity={low ? 1 : index === active ? 0.75 : 0.34}
                  />
                );
              })}
              <Rect x={0} y={BOTTOM} width={width} height={CHART_HEIGHT - BOTTOM} fill={colors.surface} />
              <AnimatedPath animatedProps={ride} stroke={ROUTE_COLOR} strokeWidth={3.5} strokeDasharray="1 8" strokeLinecap="round" fill="none" />
              {limit > 0 && <Line x1={0} x2={width} y1={limitPx} y2={limitPx} stroke={LIMIT_COLOR} strokeWidth={2.5} strokeDasharray="7 6" />}
            </Svg>
          )}
          <Animated.View pointerEvents="none" style={[styles.stem, { backgroundColor: colors.primary }, stem]} />
          <Animated.View pointerEvents="none" style={[styles.plane, { backgroundColor: colors.surface, borderColor: colors.primary }, plane]}>
            <Animated.View style={tilt}>
              <Svg width={20} height={20} viewBox="0 0 48 48">
                <Path d={PLANE_PATH} fill={colors.primary} />
              </Svg>
            </Animated.View>
          </Animated.View>
        </View>
      </GestureDetector>
      {limit > 0 && (
        <GestureDetector gesture={drag} touchAction="none" userSelect="none">
          <View
            collapsable={false}
            accessible={false}
            hitSlop={{ top: 13, bottom: 13, left: 4, right: 12 }}
            style={[styles.tag, { top: limitPx - TAG.height / 2, backgroundColor: LIMIT_COLOR }, onLimit ? styles.grab : null]}
          >
            {onLimit && (
              <View>
                <ChevronUp size={10} color="#ffffff" strokeWidth={3} />
                <ChevronDown size={10} color="#ffffff" strokeWidth={3} style={{ marginTop: -3 }} />
              </View>
            )}
            <Text size="xs" weight="extrabold" style={{ color: "#ffffff" }}>{kLabel(limit)}</Text>
          </View>
        </GestureDetector>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  route: { backgroundColor: ROUTE_CARD, borderColor: ROUTE_CARD },
  routePlane: { position: "absolute", left: 0, top: 0, width: 22, height: 22 },
  plane: { position: "absolute", left: 0, top: 0, width: 34, height: 34, borderRadius: 17, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  stem: { position: "absolute", left: 0, top: 0, width: 2 },
  tag: { position: "absolute", left: 0, height: TAG.height, minWidth: 58, flexDirection: "row", alignItems: "center", gap: 3, borderRadius: 13, paddingHorizontal: 8 },
  grab: { cursor: "grab" } as object,
});
