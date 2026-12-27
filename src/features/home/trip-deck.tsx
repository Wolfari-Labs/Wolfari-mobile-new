import { openURL } from "expo-linking";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ChevronRight, Navigation, Plus } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import type { Box } from "@/features/shell/model/page-flight";
import { useCardFlight } from "@/features/trips/components/trip-card";
import { TripCoverImage } from "@/features/trips/components/trip-cover";
import { nextNote, type NextNote } from "@/features/trips/model/next-up";
import { countdown, countdownLabel, destinationOf, shortRange } from "@/features/trips/model/trip-display";
import type { Trip } from "@/features/trips/types";
import { useApi } from "@/shared/api/use-api";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { radii } from "@/shared/theme/tokens";
import { toast } from "@/shared/ui";
import { Press } from "@/shared/ui/press";
import { DECK_DEPTH, DECK_PEEK, DECK_SPRING, DECK_STEP, deckLift, deckPose, dragDeck, settleDeck } from "./deck-motion";

const INK = "#0f3a45";
const PHOTO = 240;
/** The plane leaves from the round button under the photo. */
const FLIGHT = { radius: radii.spotlight, plane: (photo: Box) => ({ x: photo.x + photo.width - 38, y: photo.y + photo.height + 45 }) };

/**
 * The trips ahead as a pile: a swipe sends the top card off to the left and the next one comes up,
 * as far as the finger has moved. `front` is the card on top, `at` where the pile is right now.
 */
export function TripDeck({ trips, front, at, onFront, onLeave }: {
  trips: Trip[];
  front: number;
  at: SharedValue<number>;
  onFront: (index: number) => void;
  /** A page opens over this one. */
  onLeave: () => void;
}) {
  const { width: page, fontScale } = useWindowDimensions();
  const { reduceMotion } = useAccessibilityPreferences();
  const count = trips.length;
  const from = useSharedValue(0);
  const width = useSharedValue(page - 40);
  const swept = useRef(false);
  const goal = useRef(front);
  const foot = Math.round(30 + 60 * Math.max(1, fontScale));

  // Chosen from the list below the pile: the same spring as a released swipe.
  useEffect(() => {
    if (goal.current === front) return;
    goal.current = front;
    at.set(reduceMotion ? front : withSpring(front, { ...DECK_SPRING, reduceMotion: ReduceMotion.Never }));
  }, [at, front, reduceMotion]);

  // RNGH registers these callbacks during render, but only invokes them for events.
  /* eslint-disable react-hooks/refs */
  const gesture = useMemo(() => {
    const started = () => {
      swept.current = true;
    };
    // A browser still reports a click on the card when the pointer lifts.
    const ended = () => setTimeout(() => (swept.current = false), 60);
    const land = (index: number) => {
      goal.current = index;
      onFront(index);
    };
    return Gesture.Pan()
      .enabled(count > 1)
      .maxPointers(1)
      .activeOffsetX([-10, 10])
      .failOffsetY([-12, 12])
      .onStart(() => {
        from.set(at.get());
        scheduleOnRN(started);
      })
      .onUpdate((event) => {
        at.set(dragDeck(from.get(), event.translationX, count));
      })
      .onEnd((event) => {
        const next = settleDeck(at.get(), from.get(), event.velocityX, count);
        at.set(reduceMotion ? next : withSpring(next, { ...DECK_SPRING, velocity: -event.velocityX / DECK_STEP, reduceMotion: ReduceMotion.Never }));
        scheduleOnRN(land, next);
      })
      .onFinalize(() => {
        scheduleOnRN(ended);
      });
  }, [at, count, from, onFront, reduceMotion]);
  /* eslint-enable react-hooks/refs */

  const step = (by: number) => onFront(Math.max(0, Math.min(count - 1, front + by)));
  return (
    <GestureDetector gesture={gesture} touchAction="pan-y" userSelect="none">
      <View
        collapsable={false}
        onLayout={(event) => {
          if (event.nativeEvent.layout.width > 0) width.set(event.nativeEvent.layout.width);
        }}
        style={{ height: PHOTO + foot + Math.ceil(DECK_PEEK * Math.min(DECK_DEPTH, count - 1)) }}
      >
        {/* The top card is drawn last. */}
        {trips
          .map((trip, index) => (
            <DeckCard
              key={trip.id}
              trip={trip}
              index={index}
              at={at}
              width={width}
              foot={foot}
              top={index === front}
              near={Math.abs(index - front) <= 1}
              place={count > 1 ? `Chuyến ${index + 1} trên ${count}` : undefined}
              onStep={step}
              onPress={(open) => {
                if (swept.current) return;
                onLeave();
                open();
              }}
            />
          ))
          .reverse()}
      </View>
    </GestureDetector>
  );
}

/** What comes next in the trip, read once its card is on top or right beside it, and kept fresh after that. */
function useNextNote(trip: Trip, near: boolean) {
  const api = useApi();
  const [wanted, setWanted] = useState(near);
  if (near && !wanted) setWanted(true);
  const stay = useRef(false);
  const plan = useResource(useCallback((signal: AbortSignal) => api.trips.plan(trip.id, signal), [api, trip.id]), wanted, stay);
  // The card stays in sight under every page it opens, so its lines are updated in place.
  useEffect(() => {
    stay.current = true;
  });
  const note: NextNote | undefined = plan.data
    ? nextNote(trip, plan.data)
    : plan.error
      ? { when: "Lịch trình", title: "Mở để xem", action: { kind: "itinerary" } }
      : undefined;
  return note;
}

const ACTIONS = {
  directions: { label: "Chỉ đường", icon: Navigation },
  add: { label: "Thêm hoạt động", icon: Plus },
  itinerary: { label: "Xem lịch trình", icon: ChevronRight },
};

function DeckCard({ trip, index, at, width, foot, top, near, place, onStep, onPress }: {
  trip: Trip;
  index: number;
  at: SharedValue<number>;
  width: SharedValue<number>;
  /** Height of the white part under the photo. */
  foot: number;
  top: boolean;
  near: boolean;
  /** "Chuyến 2 trên 3", for a screen reader. */
  place?: string;
  onStep: (by: number) => void;
  onPress: (open: () => void) => void;
}) {
  const { colors } = useTheme();
  const { cover, photo, open } = useCardFlight(trip, FLIGHT);
  const note = useNextNote(trip, near);
  const left = countdown(trip);
  const pill = left.kind === "ongoing" ? `Hôm nay là ngày ${left.day} trên ${left.total}` : countdownLabel(left);
  const destination = destinationOf(trip);
  const params = { id: trip.id };
  const itinerary = () => router.push({ pathname: "/trip/[id]/itinerary", params });
  const act = () => {
    const action = note?.action;
    if (action?.kind === "directions") {
      openURL(`https://www.google.com/maps/dir/?api=1&destination=${action.latitude},${action.longitude}`).catch(() => toast.error("Chưa thể mở chỉ đường."));
    } else if (action?.kind === "add") onPress(() => router.push({ pathname: "/trip/[id]/activity", params }));
    else onPress(itinerary);
  };
  const { label, icon: Glyph } = ACTIONS[note?.action.kind ?? "itinerary"];

  const card = useAnimatedStyle(() => {
    const { x, y, angle, scale, seen } = deckPose(index, at.get(), width.get());
    return { opacity: seen ? 1 : 0, transform: [{ translateX: x }, { translateY: y }, { rotate: `${angle}deg` }, { scale }] };
  });
  const picture = useAnimatedStyle(() => ({ transform: [{ translateX: deckPose(index, at.get(), width.get()).photo }] }));
  const words = useAnimatedStyle(() => ({ transform: [{ translateX: deckPose(index, at.get(), width.get()).words }] }));
  const lifted = useAnimatedStyle(() => ({ opacity: deckLift(index, at.get()) }));
  const shade = useAnimatedStyle(() => ({ opacity: deckPose(index, at.get(), width.get()).shade }));

  return (
    <Animated.View
      pointerEvents={top ? "auto" : "none"}
      accessibilityElementsHidden={!top}
      importantForAccessibility={top ? "auto" : "no-hide-descendants"}
      aria-hidden={!top}
      style={[styles.card, { height: PHOTO + foot }, card]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shadow, lifted]} />
      <View style={[styles.face, { backgroundColor: colors.surface }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[trip.name, pill, shortRange(trip), destination, place].filter(Boolean).join(", ")}
          accessibilityActions={place ? [{ name: "increment", label: "Chuyến sau" }, { name: "decrement", label: "Chuyến trước" }] : undefined}
          onAccessibilityAction={(event) => onStep(event.nativeEvent.actionName === "increment" ? 1 : -1)}
          disabled={!top}
          onPress={() => onPress(open)}
        >
          <View ref={photo} collapsable={false} style={styles.photo}>
            <Animated.View style={[styles.picture, picture]}>
              <TripCoverImage trip={trip} cover={cover} style={StyleSheet.absoluteFill} />
            </Animated.View>
            <LinearGradient colors={["rgba(8,32,38,0.34)", "rgba(8,32,38,0)", "rgba(8,32,38,0.78)"]} locations={[0, 0.34, 1]} style={StyleSheet.absoluteFill} />
            {pill && (
              <View style={styles.pill}>
                <Text style={{ color: INK }} className="font-sans-bold text-[13px]">
                  {pill}
                </Text>
              </View>
            )}
            <Animated.View style={[styles.words, words]}>
              <Text numberOfLines={2} className="font-sans-extrabold text-[27px] leading-[34px] tracking-[-0.4px] text-white">
                {trip.name}
              </Text>
              <Text numberOfLines={1} className="font-sans-medium text-[14px] leading-[20px] text-white">
                {[shortRange(trip), destination].filter(Boolean).join(" · ")}
              </Text>
            </Animated.View>
          </View>
        </Pressable>
        <View style={[styles.foot, { height: foot, borderColor: colors.border }]} className="flex-row items-center gap-3 pl-[18px] pr-3.5">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={note ? [note.when, note.title, note.note].filter(Boolean).join(", ") : "Xem lịch trình"}
            disabled={!top}
            onPress={() => onPress(itinerary)}
            className="flex-1 active:opacity-70"
          >
            {note ? (
              <>
                <Text numberOfLines={1} className="font-sans-semibold text-[13px] leading-[18px] text-primary-soft-foreground">
                  {note.when}
                </Text>
                <Text numberOfLines={1} className="font-sans-bold text-[16px] leading-[23px] text-ink">
                  {note.title}
                </Text>
                {!!note.note && (
                  <Text numberOfLines={1} className="font-sans text-[13px] leading-[18px] text-muted-foreground">
                    {note.note}
                  </Text>
                )}
              </>
            ) : (
              <View className="gap-2.5">
                <View className="h-2.5 w-24 rounded-full bg-surface-sunken" />
                <View className="h-3.5 w-44 rounded-full bg-surface-sunken" />
              </View>
            )}
          </Pressable>
          <Press
            accessibilityRole="button"
            accessibilityLabel={label}
            disabled={!top}
            onPress={act}
            face="h-12 w-12 items-center justify-center rounded-full bg-primary-soft"
          >
            <Glyph size={21} color={colors.primarySoftForeground} />
          </Press>
        </View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: INK }, shade]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { position: "absolute", left: 0, right: 0, top: 0, transformOrigin: "50% 100%" },
  face: { flex: 1, overflow: "hidden", borderRadius: radii.spotlight },
  shadow: { borderRadius: radii.spotlight, backgroundColor: INK, boxShadow: "0 12px 28px rgba(15,58,69,0.28)" },
  photo: { height: PHOTO, overflow: "hidden", backgroundColor: "#12323a" },
  foot: { borderWidth: 1, borderTopWidth: 0, borderBottomLeftRadius: radii.spotlight, borderBottomRightRadius: radii.spotlight },
  picture: { position: "absolute", left: -30, right: -30, top: 0, bottom: 0 },
  pill: { position: "absolute", left: 16, top: 16, height: 30, justifyContent: "center", borderRadius: 15, backgroundColor: "#fff", paddingHorizontal: 12 },
  words: { position: "absolute", left: 18, right: 18, bottom: 16, gap: 2 },
});
