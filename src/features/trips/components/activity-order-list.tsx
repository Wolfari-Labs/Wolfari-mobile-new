import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type PropsWithChildren } from "react";
import { useIsFocused } from "expo-router";
import {
  AccessibilityInfo,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

import { useTheme } from "@/shared/theme/theme-provider";
import type { Activity } from "../types";
import { moveItem } from "../order-session";
import { activityTimeLabel } from "../utils";
import { ActivityText, ActivityTime, type StopPlace } from "./activity-row";
import { ActivityDragHandle, ActivityHoldArea } from "./activity-drag-handle";
import {
  dragPosition,
  orderFrames,
  settleOffset,
  shiftFor,
  sideways,
  slotShift,
  targetAt,
  ORDER_LIST_PADDING,
  ORDER_ROW_GAP,
  type DropTarget,
  type OrderFrame,
} from "../model/order-drag";

export type DragStatus = { position: number; total: number; /** The other day the card is held over. */ day?: string } | undefined;

type Props = {
  activities: Activity[];
  timezone: string;
  clearedTimeIds: ReadonlySet<string>;
  changedTimeIds?: ReadonlySet<string>;
  onEditTime?: (activity: Activity) => void;
  /** The numbered place of an activity, as on the map. */
  placeOf?: (activity: Activity) => StopPlace | undefined;
  disabled: boolean;
  onChange: (ids: string[]) => void;
  onDragging: (dragging: boolean) => void;
  /** Where the other days are on screen; a card dropped there moves to that day. */
  measureDays?: () => Promise<DropTarget[]>;
  onSendToDay?: (id: string, day: string) => void;
  /** Live drop position while dragging, for the screen's status line. */
  onStatus?: (status: DragStatus) => void;
};

const SHIFT_MS = 170;
const SETTLE_MS = 150;
const SEND_MS = 380;
/** The column of times, left of the cards. */
const TIME_WIDTH = 56;

/** Where the lifted card is: in the list, held over another day, or flying into it. */
const LISTED = 0;
const OVER_DAY = 1;
const SENT = 2;

type Motion = {
  activeIndex: SharedValue<number>;
  targetIndex: SharedValue<number>;
  shiftSize: SharedValue<number>;
  heights: SharedValue<number[]>;
  translation: SharedValue<number>;
  translationX: SharedValue<number>;
  stage: SharedValue<number>;
  /** Brings the small card under the finger while it is held over a day. */
  leanX: SharedValue<number>;
  leanY: SharedValue<number>;
};

/** A time stays in its place while the cards change order beside it. */
function TimeSlot({ index, activeIndex, targetIndex, shiftSize, heights, stage, children }: PropsWithChildren<{ index: number } & Pick<Motion, "activeIndex" | "targetIndex" | "shiftSize" | "heights" | "stage">>) {
  const reduceMotion = useReducedMotion();
  const style = useAnimatedStyle(() => {
    const from = activeIndex.get();
    if (from < 0) return { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] };
    const duration = reduceMotion ? 0 : SHIFT_MS;
    const to = targetIndex.get();
    // A card held over another day takes its own time along.
    const leaving = stage.get() !== LISTED;
    const y = leaving ? shiftFor(index, from, to, shiftSize.get()) : slotShift(index, from, to, heights.get());
    return {
      opacity: withTiming(leaving && index === from ? 0 : 1, { duration }),
      transform: [{ translateY: withTiming(y, { duration }) }, { scale: withTiming(!leaving && index === to ? 1.1 : 1, { duration }) }],
    };
  });
  return <Animated.View style={[styles.time, style]}>{children}</Animated.View>;
}

function OrderCard({ id, index, lifted, activeIndex, targetIndex, shiftSize, translation, translationX, stage, leanX, leanY, children }: PropsWithChildren<
  { id: string; index: number; lifted: boolean } & Omit<Motion, "heights">
>) {
  const reduceMotion = useReducedMotion();
  const { colors } = useTheme();
  // Every card keeps one animated style and is explicitly reset when no drag is active.
  // Removing a Reanimated style does not undo its last native transform.
  const animatedStyle = useAnimatedStyle(() => {
    const from = activeIndex.get();
    if (from < 0) return { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }, { rotate: "0deg" }] };
    const quick = { duration: reduceMotion ? 0 : 150 };
    if (index === from) {
      const now = stage.get();
      const tilt = reduceMotion ? 0 : now === LISTED ? -1.2 : -3;
      return {
        opacity: now === SENT ? withDelay(reduceMotion ? 0 : 100, withTiming(0, { duration: reduceMotion ? 0 : SEND_MS - 100 })) : 1,
        transform: [
          { translateX: translationX.get() + leanX.get() },
          { translateY: translation.get() + leanY.get() },
          {
            scale:
              now === SENT
                ? withTiming(0.1, { duration: reduceMotion ? 0 : SEND_MS, easing: Easing.bezier(0.5, 0, 0.8, 0.4) })
                : withTiming(now === OVER_DAY ? 0.55 : 1.04, quick),
          },
          { rotate: withTiming(`${tilt}deg`, quick) },
        ],
      };
    }
    const shift = shiftFor(index, from, targetIndex.get(), shiftSize.get());
    return { opacity: 1, transform: [{ translateX: 0 }, { translateY: withTiming(shift, { duration: reduceMotion ? 0 : SHIFT_MS }) }, { scale: 1 }, { rotate: "0deg" }] };
  });
  return (
    <Animated.View testID={`order-row-${id}`} style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }, lifted && styles.lifted, animatedStyle]}>
      {children}
    </Animated.View>
  );
}

export function ActivityOrderList({
  activities,
  timezone,
  clearedTimeIds,
  changedTimeIds,
  onEditTime,
  placeOf,
  disabled,
  onChange,
  onDragging,
  measureDays,
  onSendToDay,
  onStatus,
}: Props) {
  const { height, width, fontScale } = useWindowDimensions();
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const frames = useRef(new Map<string, OrderFrame>());
  const rows = useRef(new Map<string, ComponentRef<typeof View>>());
  const drag = useRef<{
    id: string;
    from: number;
    to: number;
    items: Activity[];
    frames: Map<string, OrderFrame>;
    settling?: boolean;
    /** The other days, once measured, and where the middle of the lifted card started. */
    targets: DropTarget[];
    center?: { x: number; y: number };
    over?: DropTarget;
  } | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pendingReset = useRef(false);
  const [activeId, setActiveId] = useState<string>();
  const [measuredIds, setMeasuredIds] = useState<string[]>([]);
  const activeIndex = useSharedValue(-1);
  const targetIndex = useSharedValue(-1);
  const shiftSize = useSharedValue(0);
  const translation = useSharedValue(0);
  const translationX = useSharedValue(0);
  const heights = useSharedValue<number[]>([]);
  const stage = useSharedValue(LISTED);
  const leanX = useSharedValue(0);
  const leanY = useSharedValue(0);
  const locked = disabled || !foreground || !focused;
  const callbacks = useRef({ onChange, onDragging, onStatus, onSendToDay });
  useEffect(() => {
    callbacks.current = { onChange, onDragging, onStatus, onSendToDay };
  }, [onChange, onDragging, onStatus, onSendToDay]);

  const resetMotion = useCallback(() => {
    pendingReset.current = false;
    activeIndex.set(-1);
    targetIndex.set(-1);
    translation.set(0);
    translationX.set(0);
    stage.set(LISTED);
    leanX.set(0);
    leanY.set(0);
  }, [activeIndex, leanX, leanY, stage, targetIndex, translation, translationX]);

  /** Ends a drag. A commit glides the card into its slot first, then applies the order. */
  const finish = useCallback(
    (commit: boolean) => {
      const current = drag.current;
      if (!current || current.settling) return;
      const over = commit ? current.over : undefined;
      const moved = commit && !over && current.to !== current.from;
      const done = () => {
        drag.current = null;
        setActiveId(undefined);
        callbacks.current.onStatus?.(undefined);
        callbacks.current.onDragging(false);
        if (over) {
          pendingReset.current = true;
          callbacks.current.onSendToDay?.(current.id, over.day);
          setTimeout(() => {
            if (pendingReset.current) resetMotion();
          }, 120);
        } else if (moved) {
          // Keep the shifted layout until the reordered rows render, so nothing flickers.
          pendingReset.current = true;
          callbacks.current.onChange(moveItem(current.items, current.from, current.to).map((item) => item.id));
          AccessibilityInfo.announceForAccessibility(
            `Đã chuyển ${current.items[current.from].title} tới vị trí ${current.to + 1}. Chưa lưu cho nhóm.`,
          );
          setTimeout(() => {
            if (pendingReset.current) resetMotion();
          }, 120);
        } else resetMotion();
      };
      if (!commit) {
        done();
        return;
      }
      current.settling = true;
      if (over && current.center) {
        // Into the day it was dropped on.
        const ms = reduceMotion ? 0 : SEND_MS;
        const fly = { duration: ms, easing: Easing.bezier(0.5, 0, 0.8, 0.4) };
        stage.set(SENT);
        leanX.set(withTiming(0, fly));
        leanY.set(withTiming(0, fly));
        translationX.set(withTiming(over.x + over.width / 2 - current.center.x, fly));
        translation.set(withTiming(over.y + over.height / 2 - current.center.y, fly));
        settle.current = setTimeout(done, ms);
        return;
      }
      const ids = current.items.map((item) => item.id);
      const target = moved ? settleOffset(ids, current.frames, current.from, current.to) : 0;
      const duration = reduceMotion ? 0 : SETTLE_MS;
      translation.set(withTiming(target, { duration }));
      translationX.set(withTiming(0, { duration }));
      if (!duration) done();
      else settle.current = setTimeout(done, duration);
    },
    [leanX, leanY, reduceMotion, resetMotion, stage, translation, translationX],
  );
  const itemKey = activities.map((item) => item.id).join(",");
  useLayoutEffect(() => {
    if (pendingReset.current) resetMotion();
  }, [itemKey, resetMotion]);
  const cancel = useCallback(() => {
    const current = drag.current;
    if (!current) return;
    clearTimeout(settle.current);
    current.settling = false;
    finish(false);
  }, [finish]);
  useEffect(() => {
    if (locked) cancel();
  }, [locked, cancel]);
  useEffect(() => {
    cancel();
  }, [height, width, fontScale, itemKey, cancel]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") cancel();
      setForeground(state === "active");
    });
    return () => subscription.remove();
  }, [cancel]);
  useEffect(
    () => () => {
      clearTimeout(settle.current);
      callbacks.current.onDragging(false);
    },
    [],
  );

  function update(move: { dx: number; dy: number; x: number; y: number }) {
    const current = drag.current;
    if (!current || current.settling) return;
    const position = dragPosition(current.items.map((item) => item.id), current.frames, current.id, move.dy);
    if (!position) return;
    const over = targetAt(current.targets, move.x, move.y);
    // Over another day the rest of this one closes up.
    const to = over ? current.items.length - 1 : position.index;
    if (current.to !== to || current.over !== over) {
      current.to = to;
      current.over = over;
      targetIndex.set(to);
      stage.set(over ? OVER_DAY : LISTED);
      const quick = { duration: reduceMotion ? 0 : 150 };
      // Just below the finger, so the name of the day stays readable.
      leanX.set(withTiming(over && current.center ? move.x - current.center.x - sideways(move.dx) : 0, quick));
      leanY.set(withTiming(over ? 34 : 0, quick));
      callbacks.current.onStatus?.({ position: to + 1, total: current.items.length, day: over?.day });
    }
    // With days to drop on, the card may leave the list upwards.
    const free = current.targets.length > 0;
    translation.set(free ? Math.min(position.translation, move.dy) : position.translation);
    translationX.set(free ? sideways(move.dx) : 0);
  }
  function begin(id: string) {
    if (locked || drag.current || AppState.currentState !== "active") return false;
    const from = activities.findIndex((item) => item.id === id);
    // A keyed row can move without another layout event on web. Rebuild
    // positions from the current order and measured heights before EVERY drag.
    const orderedFrames = orderFrames(activities.map((item) => item.id), frames.current);
    if (from < 0 || !orderedFrames) return false;
    drag.current = {
      id,
      from,
      to: from,
      items: [...activities],
      frames: orderedFrames,
      targets: [],
    };
    const held = drag.current;
    rows.current.get(id)?.measureInWindow((x, y, rowWidth, rowHeight) => {
      held.center = { x: x + (rowWidth + TIME_WIDTH) / 2, y: y + rowHeight / 2 };
    });
    void measureDays?.().then((targets) => {
      held.targets = targets;
    });
    heights.set(activities.map((item) => orderedFrames.get(item.id)?.height ?? 0));
    stage.set(LISTED);
    translationX.set(0);
    leanX.set(0);
    leanY.set(0);
    shiftSize.set((orderedFrames.get(id)?.height ?? 0) + ORDER_ROW_GAP);
    targetIndex.set(from);
    translation.set(0);
    activeIndex.set(from);
    setActiveId(id);
    callbacks.current.onStatus?.({ position: from + 1, total: activities.length });
    callbacks.current.onDragging(true);
    return true;
  }
  function step(index: number, direction: -1 | 1) {
    if (locked || drag.current) return;
    onChange(moveItem(activities, index, index + direction).map((item) => item.id));
    AccessibilityInfo.announceForAccessibility(
      `Đã chuyển ${activities[index].title} tới vị trí ${index + direction + 1}. Chưa lưu cho nhóm.`,
    );
  }

  const ready = activities.every((item) => measuredIds.includes(item.id));
  return (
    <View testID="activity-order-list" style={styles.list}>
      {activities.map((activity, index) => {
        const lifted = activeId === activity.id;
        const otherActive = !!activeId && !lifted;
        const cleared = clearedTimeIds.has(activity.id);
        const changed = changedTimeIds?.has(activity.id);
        const timeLabel = activityTimeLabel(activity, timezone);
        const dragProps = {
          disabled: locked || otherActive || !ready,
          onBegin: () => begin(activity.id),
          onMove: update,
          onEnd: finish,
        };
        const time = <ActivityTime label={timeLabel} tone={cleared ? "cleared" : changed ? "changed" : "default"} />;
        return (
          <View
            key={activity.id}
            ref={(view) => {
              if (view) rows.current.set(activity.id, view);
              else rows.current.delete(activity.id);
            }}
            collapsable={false}
            style={[styles.row, lifted && styles.above]}
            onLayout={(event) => {
              const previous = frames.current.get(activity.id);
              if (drag.current && previous && previous.height !== event.nativeEvent.layout.height) cancel();
              frames.current.set(activity.id, event.nativeEvent.layout);
              setMeasuredIds((ids) => (ids.includes(activity.id) ? ids : [...ids, activity.id]));
            }}
          >
            <TimeSlot index={index} activeIndex={activeIndex} targetIndex={targetIndex} shiftSize={shiftSize} heights={heights} stage={stage}>
              {onEditTime ? (
                <Pressable
                  cssInterop={false}
                  accessibilityRole="button"
                  accessibilityLabel={`Đổi lịch ${activity.title}, ${timeLabel}${cleared ? ", giờ sẽ bị bỏ khi lưu" : ""}`}
                  disabled={locked || !!activeId}
                  accessibilityState={{ disabled: locked || !!activeId }}
                  hitSlop={6}
                  onPress={() => onEditTime(activity)}
                  style={({ pressed }) => [styles.timeButton, pressed && { opacity: 0.6 }]}
                >
                  {time}
                  <Text className="font-sans-semibold text-[11px] text-primary underline">Đổi</Text>
                </Pressable>
              ) : (
                time
              )}
            </TimeSlot>
            <OrderCard
              id={activity.id}
              index={index}
              lifted={lifted}
              activeIndex={activeIndex}
              targetIndex={targetIndex}
              shiftSize={shiftSize}
              translation={translation}
              translationX={translationX}
              stage={stage}
              leanX={leanX}
              leanY={leanY}
            >
              <ActivityHoldArea {...dragProps}>
                <View style={styles.body}>
                  <ActivityText activity={activity} place={placeOf?.(activity)} />
                </View>
              </ActivityHoldArea>
              <ActivityDragHandle
                label={activity.title}
                active={lifted}
                canMoveUp={index > 0}
                canMoveDown={index < activities.length - 1}
                onStep={(direction) => step(index, direction)}
                {...dragProps}
              />
            </OrderCard>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: ORDER_ROW_GAP, padding: ORDER_LIST_PADDING, marginVertical: 6 },
  row: { flexDirection: "row", alignItems: "stretch" },
  /** Over the other rows while its card is lifted. */
  above: { zIndex: 10, elevation: 10 },
  time: { width: TIME_WIDTH, paddingTop: 12, paddingLeft: 2, transformOrigin: "left center" },
  card: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "stretch", gap: 4, paddingRight: 4, borderRadius: 16, borderWidth: 1 },
  lifted: { boxShadow: "0 14px 28px rgba(15,58,69,0.2)" },
  timeButton: { position: "relative" },
  body: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 12, paddingLeft: 12 },
});
