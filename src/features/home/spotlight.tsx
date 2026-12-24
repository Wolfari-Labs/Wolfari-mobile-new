import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { mix, part } from "@/features/shell/model/page-flight";
import { openTrip } from "@/features/trips/components/trip-card";
import { TripCover } from "@/features/trips/components/trip-cover";
import { countdown, countdownLabel, destinationOf, moneyShort, shortRange, statusLook, ticketDates } from "@/features/trips/model/trip-display";
import type { Trip } from "@/features/trips/types";
import { useTheme } from "@/shared/theme/theme-provider";
import { radii } from "@/shared/theme/tokens";
import { Backpack, Route, Users, Wallet } from "@/shared/ui/brand-lucide";
import { BAR_HEIGHT, BAR_TOP, heroPose } from "./hero-motion";

const INK = "#0f3a45";
/** A name on two lines is too tall for the folded cover; a one-line copy takes its place there. */
const ONE_LINE = 50;

function GlassButton({ icon: Glyph, label, href }: { icon: LucideIcon; label: string; href: Href }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push(href)}
      className="h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/30 active:opacity-70"
    >
      <Glyph size={18} color="#fff" />
    </Pressable>
  );
}

function Cell({ label, value, unit, note, border }: { label: string; value: string; unit?: string; note: string; border: string }) {
  return (
    <View className={`w-1/2 gap-1.5 p-3 ${border}`} style={{ borderStyle: "dashed", borderColor: "rgba(15,58,69,0.15)" }}>
      <Text style={{ color: "rgba(15,58,69,0.6)" }} className="font-sans-extrabold text-[10px] uppercase tracking-[1.6px]">
        {label}
      </Text>
      <View className="flex-row items-baseline gap-1.5">
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: INK }} className="font-sans-extrabold text-[26px] leading-[30px] tracking-[-0.8px]">
          {value}
        </Text>
        {unit && <Text style={{ color: INK }} className="font-sans-bold text-[13px]">{unit}</Text>}
      </View>
      <Text numberOfLines={1} style={{ color: INK }} className="font-sans-semibold text-[12px]">
        {note}
      </Text>
    </View>
  );
}

/**
 * Web-new TripSpotlight: full-bleed cover, quick links, and a ticket with the key facts. While the
 * page scrolls it stops under the status bar and folds into a bar with the name and the countdown.
 */
export function Spotlight({ trip, scrollY, place, motion }: {
  trip: Trip;
  scrollY: SharedValue<number>;
  /** Top of this block in the page. */
  place: SharedValue<number>;
  /** False: a still cover that scrolls away like any other block. */
  motion: boolean;
}) {
  const { colors } = useTheme();
  const stop = useSafeAreaInsets().top + BAR_TOP;
  const look = statusLook[trip.lifecycle];
  const left = countdown(trip);
  const leftLabel = countdownLabel(left);
  const dates = ticketDates(trip);
  const destination = destinationOf(trip);
  const id = trip.id;
  const size = useSharedValue(440);
  const nameTop = useSharedValue(0);
  const [longName, setLongName] = useState(false);
  const [folded, setFolded] = useState(false);

  const pose = useDerivedValue(() => heroPose(motion ? scrollY.get() : 0, place.get() - stop, size.get()));
  useAnimatedReaction(
    () => pose.get().p > 0.55,
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(setFolded, now);
    },
  );
  const whole = useAnimatedStyle(() => ({ transform: [{ translateY: pose.get().whole }] }));
  const inside = useAnimatedStyle(() => ({ transform: [{ translateY: pose.get().inside }] }));
  const shadow = useAnimatedStyle(() => ({ opacity: pose.get().details, transform: [{ translateY: pose.get().whole }] }));
  /** Hides the page between the status bar and the folded cover. */
  const mask = useAnimatedStyle(() => {
    const scroll = motion ? scrollY.get() : 0;
    const start = place.get() - stop;
    return { opacity: part(scroll, start * 0.35, start), transform: [{ translateY: scroll - place.get() }] };
  });
  const picture = useAnimatedStyle(() => ({ transform: [{ translateY: -0.35 * pose.get().p * size.get() }] }));
  const tint = useAnimatedStyle(() => ({ opacity: pose.get().tint }));
  const links = useAnimatedStyle(() => ({ opacity: pose.get().links }));
  const name = useAnimatedStyle(() => {
    const { name: t, p } = pose.get();
    return {
      opacity: longName ? 1 - part(p, 0.6, 0.8) : 1,
      transform: [{ translateY: mix(0, 12 - nameTop.get(), t) }, { scale: mix(1, 0.56, t) }],
    };
  });
  const ticket = useAnimatedStyle(() => {
    const { ticket: opacity, p } = pose.get();
    return { opacity, transform: [{ translateY: -120 * p }, { scale: 1 - 0.12 * p }] };
  });
  const details = useAnimatedStyle(() => ({ opacity: pose.get().details }));

  return (
    <View>
      {motion && (
        <>
          <Animated.View pointerEvents="none" style={[{ position: "absolute", left: -20, right: -20, top: 0, height: stop + BAR_HEIGHT * 0.6 }, mask]}>
            <LinearGradient colors={[colors.background, colors.background, `${colors.background}00`]} locations={[0, 0.8, 1]} style={StyleSheet.absoluteFill} />
          </Animated.View>
          <Animated.View pointerEvents="none" style={[styles.shadow, shadow]} />
        </>
      )}
      <Animated.View
        accessibilityLabel={`${look.label}: ${trip.name}`}
        onLayout={(event) => size.set(event.nativeEvent.layout.height)}
        style={[styles.cover, whole]}
      >
        <Animated.View style={[styles.cover, { minHeight: 440, backgroundColor: INK }, inside]}>
          <Animated.View style={[StyleSheet.absoluteFill, picture]}>
            <TripCover trip={trip} style={StyleSheet.absoluteFill} />
          </Animated.View>
          <LinearGradient colors={["rgba(0,0,0,0.35)", "rgba(0,0,0,0)", "rgba(0,0,0,0.55)"]} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(12,117,96,0.22)" }]} />
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: INK }, tint]} />
          <View className="min-h-[440px] flex-1 gap-3.5 p-4">
            <Animated.View style={[styles.links, links]}>
              <View className="h-[30px] flex-row items-center gap-1.5 rounded-full bg-white/90 px-3">
                <View className="h-[7px] w-[7px] rounded-full" style={{ backgroundColor: trip.lifecycle === "ONGOING" ? "#e8743b" : "#0c7560" }} />
                <Text style={{ color: INK }} className="font-sans-bold text-[12px]">
                  {look.label}
                </Text>
              </View>
              <View className="flex-1" />
              <GlassButton icon={Route} label="Lịch trình" href={{ pathname: "/trip/[id]/itinerary", params: { id } }} />
              <GlassButton icon={Users} label="Bạn đồng hành" href={{ pathname: "/trip/[id]/members", params: { id } }} />
              <GlassButton icon={Wallet} label="Quỹ chung" href={{ pathname: "/trip/[id]/fund", params: { id } }} />
              <GlassButton icon={Backpack} label="Hành lý" href={{ pathname: "/trip/[id]/packing", params: { id } }} />
            </Animated.View>
            <Animated.View
              style={[{ marginTop: "auto", transformOrigin: "top left" }, name]}
              onLayout={(event) => {
                nameTop.set(event.nativeEvent.layout.y);
                setLongName(event.nativeEvent.layout.height > ONE_LINE);
              }}
            >
              <Pressable accessibilityRole="link" onPress={() => openTrip(id)}>
                <Text className="font-sans-extrabold text-[36px] leading-[38px] tracking-[-1.4px] text-white">{trip.name}</Text>
              </Pressable>
            </Animated.View>
            <Animated.View style={[styles.ticket, ticket]}>
              <Cell label="Ngày đi" value={dates.range} note={dates.month} border="border-b border-r" />
              {left.kind === "ongoing" ? (
                <Cell label="Hôm nay là" value={`Ngày ${left.day}`} note={`trên ${left.total} ngày`} border="border-b" />
              ) : left.kind === "upcoming" && left.days > 0 ? (
                <Cell label="Khởi hành sau" value={String(left.days)} unit="ngày" note={shortRange(trip)} border="border-b" />
              ) : (
                <Cell label="Khởi hành" value="Hôm nay" note={shortRange(trip)} border="border-b" />
              )}
              <Cell label="Điểm đến" value={destination ?? "—"} note={destination ? "theo kế hoạch" : "Chưa chọn"} border="border-r" />
              <Cell label="Ngân sách" value={trip.budget_amount ? moneyShort(trip.budget_amount) : "—"} note={trip.budget_amount ? "dự kiến" : "Chưa đặt"} border="" />
            </Animated.View>
          </View>
          {motion && (
            <Animated.View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              aria-hidden
              style={[styles.details, details]}
            >
              <View className="flex-1">
                <Text numberOfLines={1} style={{ opacity: longName ? 1 : 0 }} className="font-sans-extrabold text-[18px] leading-[24px] tracking-[-0.4px] text-white">
                  {trip.name}
                </Text>
                <Text numberOfLines={1} className="font-sans text-[13px] leading-[20px] text-white">
                  {shortRange(trip)}
                </Text>
              </View>
              {leftLabel && (
                <View className="h-[30px] justify-center rounded-full bg-white/95 px-3">
                  <Text style={{ color: "#0a5a4a" }} className="font-sans-bold text-[13px]">
                    {leftLabel}
                  </Text>
                </View>
              )}
            </Animated.View>
          )}
          {/* The links have faded out here: the whole bar opens the trip, as its name does. */}
          {folded && (
            <Pressable
              accessible={false}
              tabIndex={-1}
              aria-hidden
              importantForAccessibility="no"
              onPress={() => openTrip(id)}
              style={{ position: "absolute", left: 0, right: 0, top: 0, height: BAR_HEIGHT }}
            />
          )}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { overflow: "hidden", borderRadius: radii.spotlight },
  links: { flexDirection: "row", alignItems: "center", gap: 8 },
  ticket: { flexDirection: "row", flexWrap: "wrap", borderRadius: radii.card, backgroundColor: "rgba(255,255,255,0.85)" },
  details: { position: "absolute", left: 0, right: 0, top: 0, height: BAR_HEIGHT, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 16, paddingRight: 14 },
  shadow: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: BAR_HEIGHT,
    borderRadius: radii.spotlight,
    backgroundColor: INK,
    boxShadow: "0 10px 24px rgba(15,58,69,0.26)",
  },
});
