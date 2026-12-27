import { router } from "expo-router";
import { Mountain, type LucideIcon } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { Pressable, ScrollView, StyleSheet, Text as RNText, useWindowDimensions, View, type ScrollViewInstance } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Easing, ReduceMotion, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { Coffee, Utensils } from "@/shared/ui/brand-lucide";
import { PromptLink } from "@/features/auth/components/auth-parts";
import { whenUncovered } from "@/features/shell/brand-splash";
import { part } from "@/features/shell/model/page-flight";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { Avatar, Badge, BrushTitle, Button, Card, Eyebrow, Hand, IconTile, Logo, Polaroid, Reveal, Tape, Text, photos, type Tone } from "@/shared/ui";
import { dragStep, firstStroke, INTRO_MS, noteWriting, settleStep, STEP_SPRING, STEPS } from "./intro-steps";
import { StepButton, StepTrack } from "./step-controls";
import { DayRow, Drift, Drop, FundBar, FundTotal, PopIn, StepsProvider } from "./step-layers";

const LAST = STEPS - 1;
/** Row of the progress bar, and the most the footer takes: button, second line, paddings. */
const HEADER = 44;
const FOOTER = 146;
const TITLE = 36;

function Paper({ children, rotate }: { children: React.ReactNode; rotate: number }) {
  return (
    <View
      style={{
        transform: [{ rotate: `${rotate}deg` }],
        shadowColor: "#1f1b14",
        shadowOpacity: 0.14,
        shadowRadius: 17,
        shadowOffset: { width: 0, height: 14 },
        elevation: 6,
      }}
      className="bg-white p-3.5"
    >
      <Tape />
      {children}
    </View>
  );
}

type PageProps = { ink: SharedValue<number>; intro: SharedValue<number> };

function Welcome({ ink, intro }: PageProps) {
  const { colors } = useTheme();
  const written = useDerivedValue(() => noteWriting(intro.get()));
  return (
    <>
      <View className="mt-4 gap-1">
        <Logo size={40} />
        {/* The padding keeps the tilted ends of the note inside the window that uncovers it. */}
        <Drift step={0} by={0.2} style={{ marginLeft: 44, marginVertical: -8, alignSelf: "flex-start" }}>
          <Reveal progress={written} style={{ padding: 8 }}>
            <Hand size={22} rotate={-2}>
              lên kế hoạch cùng nhau
            </Hand>
          </Reveal>
        </Drift>
      </View>
      <View className="-mx-5 h-[380px]">
        <Svg width="100%" height={380} viewBox="0 0 390 380" preserveAspectRatio="none" style={{ position: "absolute" }}>
          <Path d="M-10 290 C 80 310, 140 240, 200 250 S 330 190, 400 110" fill="none" stroke={colors.ink} strokeOpacity={0.35} strokeWidth={1.6} strokeDasharray="6 7" />
        </Svg>
        <Drift step={0} by={0.12} style={{ position: "absolute", left: 18, top: 18 }}>
          <Drop index={0}>
            <Polaroid source={photos.dalat} label="Đồi thông Đà Lạt" caption="Cuối tuần ở Đà Lạt" width={176} height={120} rotate={-4} />
          </Drop>
        </Drift>
        <Drift step={0} by={0.42} style={{ position: "absolute", right: 16, top: 0 }}>
          <Drop index={1}>
            <Polaroid source={photos.hoian} label="Phố cổ Hội An" caption="Phố cổ lên đèn" width={168} height={116} rotate={3} />
          </Drop>
        </Drift>
        <Drift step={0} by={0.26} style={{ position: "absolute", left: "28%", top: 196 }}>
          <Drop index={2}>
            <Polaroid source={photos.halong} label="Vịnh Hạ Long" caption="Một ngày trên vịnh" width={176} height={120} rotate={-1} />
          </Drop>
        </Drift>
      </View>
      <BrushTitle lead="Lên kế hoạch, rủ bạn," mark="đi thôi!" size={TITLE} ink={ink} />
      <Text size="lg" tone="muted">
        Trợ thủ cho cả nhóm, từ ý tưởng đầu tiên đến tấm ảnh cuối cùng.
      </Text>
    </>
  );
}

function Stop({ time, name, meta, icon, tone }: { time: string; name: string; meta: string; icon: LucideIcon; tone: Tone }) {
  return (
    <View className="flex-row items-center gap-2.5">
      <RNText className="w-[46px] font-sans-bold text-[14px] text-foreground">{time}</RNText>
      <IconTile icon={icon} tone={tone} size={34} round />
      <View className="flex-1">
        <RNText className="font-sans-bold text-[15px] text-foreground">{name}</RNText>
        <RNText className="font-sans text-[13px] text-muted-foreground">{meta}</RNText>
      </View>
    </View>
  );
}

function Itinerary({ ink }: PageProps) {
  return (
    <>
      <BrushTitle lead={"Từng ngày,\n"} mark="rõ ràng." size={TITLE} ink={ink} style={{ marginTop: 16 }} />
      <Text size="lg" tone="muted">
        Điểm dừng, chỗ ở và hoạt động – sắp theo từng giờ, tính sẵn thời gian di chuyển.
      </Text>
      <View className="mt-6" accessible accessibilityLabel="Ví dụ lịch trình một ngày ở Đà Lạt">
        <Drift step={1} by={0.2}>
          <Paper rotate={-1.5}>
            <Card flat className="gap-3 p-4">
              <View className="flex-row items-center">
                <RNText className="font-display text-[22px] text-ink">Đà Lạt</RNText>
                <Eyebrow className="ml-auto text-accent-soft-foreground">Thứ bảy 12/12</Eyebrow>
              </View>
              <DayRow index={0}>
                <Stop time="07:30" name="Cà phê Túi Mơ To" meta="Trại Mát · 45 phút" icon={Coffee} tone="sun" />
              </DayRow>
              <DayRow index={1}>
                <RNText className="ml-[60px] border-l-2 border-dotted border-input pl-3.5 font-sans-semibold text-[12px] text-muted-foreground">12 phút xe máy</RNText>
              </DayRow>
              <DayRow index={2}>
                <Stop time="09:00" name="Đồi chè Cầu Đất" meta="Xuân Trường · 2 giờ" icon={Mountain} tone="primary" />
              </DayRow>
              <DayRow index={3}>
                <Stop time="12:30" name="Lẩu gà lá é" meta="Phường 3 · 1 giờ" icon={Utensils} tone="accent" />
              </DayRow>
            </Card>
            <Hand tone="ink" size={20} rotate={-2} style={{ textAlign: "center", marginTop: 8 }}>
              ngày 1, Đà Lạt
            </Hand>
          </Paper>
        </Drift>
      </View>
      <Drift step={1} by={0.5} style={{ alignSelf: "flex-end", marginTop: 4 }}>
        <Hand size={22} rotate={-4}>
          còn trống? thêm ý tưởng!
        </Hand>
      </Drift>
    </>
  );
}

function PayRow({ index, name, amount, paid }: { index: number; name: string; amount: string; paid: boolean }) {
  return (
    <View className="flex-row items-center gap-2.5">
      <Avatar name={name} size={32} />
      <RNText className="flex-1 font-sans-semibold text-[15px] text-foreground">{name}</RNText>
      <RNText className="font-sans-bold text-[14px] text-foreground">{amount}</RNText>
      <PopIn index={index}>
        <Badge label={paid ? "Đã góp" : "Chờ"} tone={paid ? "success" : "sun"} />
      </PopIn>
    </View>
  );
}

function Fund({ ink }: PageProps) {
  return (
    <>
      <View className="mt-2" accessible accessibilityLabel="Ví dụ quỹ nhóm: đã thu 10 triệu trên 12,5 triệu dự kiến">
        <View className="mb-5 flex-row items-end justify-between px-2">
          <Drift step={2} by={0.6} style={{ alignItems: "center", gap: 4 }}>
            <Avatar name="Lan" size={60} />
            <Hand size={20} rotate={-6}>
              đã góp!
            </Hand>
          </Drift>
          <Drift step={2} by={0.3} style={{ alignItems: "center", gap: 4 }}>
            <Avatar name="Tuấn" size={56} />
            <Hand size={20} rotate={4}>
              +1
            </Hand>
          </Drift>
        </View>
        <Drift step={2} by={0.16}>
          <Paper rotate={1.2}>
            <Card flat className="gap-3 p-4">
              <Eyebrow>Quỹ Đà Lạt mùa sương</Eyebrow>
              <FundTotal total={10_000_000} />
              <Text size="sm" tone="muted">
                đã thu / 12.500.000 ₫ dự kiến
              </Text>
              <FundBar />
              <PayRow index={0} name="Minh Anh" amount="2,5 tr" paid />
              <PayRow index={1} name="Lan" amount="2,5 tr" paid />
              <PayRow index={2} name="Hải" amount="2,5 tr" paid={false} />
            </Card>
          </Paper>
        </Drift>
        <Drift step={2} by={0.45} style={{ alignSelf: "flex-end", marginTop: 10, marginRight: 8 }}>
          <Hand size={20} rotate={-3}>
            mình chuyển liền
          </Hand>
        </Drift>
      </View>
      <BrushTitle lead="Chung quỹ," mark="chẳng lăn tăn." size={TITLE} ink={ink} style={{ marginTop: 8 }} />
      <Text size="lg" tone="muted">
        Gọi góp, ghi chi và chốt sổ – ai cũng thấy rõ từng đồng.
      </Text>
    </>
  );
}

const PAGES = [Welcome, Itinerary, Fund];

/** One page of the pager: it stands beside the others and scrolls by itself on short phones. */
function Page({ index, near, p, width, children }: PropsWithChildren<{ index: number; near: number; p: SharedValue<number>; width: number }>) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const shown = near === index;
  useEffect(() => {
    if (shown) return;
    // Back at its top for the next visit, once it is out of sight.
    const timer = setTimeout(() => scroll.current?.scrollTo({ y: 0, animated: false }), 500);
    return () => clearTimeout(timer);
  }, [shown]);
  const place = useAnimatedStyle(() => {
    const off = index - p.get();
    return { opacity: Math.abs(off) < 1 ? 1 : 0, transform: [{ translateX: off * width }] };
  });
  return (
    <Animated.View
      pointerEvents={shown ? "auto" : "none"}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
      aria-hidden={!shown}
      style={[StyleSheet.absoluteFill, place]}
    >
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 16, paddingHorizontal: 20, paddingTop: insets.top + 12 + HEADER + 16, paddingBottom: FOOTER + insets.bottom + 16 }}
      >
        {children}
      </ScrollView>
    </Animated.View>
  );
}

/** First run for guests: three short pages to swipe through, then sign-up or the sample trip. */
export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { reduceMotion, motionReady } = useAccessibilityPreferences();
  const p = useSharedValue(0);
  const start = useSharedValue(0);
  const intro = useSharedValue(0);
  const inks = [useSharedValue(0), useSharedValue(0), useSharedValue(0)];
  const [firstInk, secondInk, lastInk] = inks;
  /** The page that fills more than half of the screen. */
  const [near, setNear] = useState(0);
  const dragged = useRef(false);

  useEffect(() => {
    if (!motionReady) return;
    if (reduceMotion) {
      intro.set(INTRO_MS);
      return;
    }
    return whenUncovered(() => intro.set(withTiming(INTRO_MS, { duration: INTRO_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never })));
  }, [intro, motionReady, reduceMotion]);

  useAnimatedReaction(
    () => Math.max(0, Math.min(LAST, Math.round(p.get()))),
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(setNear, now);
    },
  );
  useAnimatedReaction(
    () => firstStroke(intro.get()),
    (painted, before) => {
      if (painted !== before) firstInk.set(painted);
    },
  );
  // A page that comes back into sight has its stroke painted again on arrival.
  useAnimatedReaction(
    () => [firstInk, secondInk, lastInk].map((_, index) => {
      const off = Math.abs(p.get() - index);
      return off >= 1 ? "out" : off < 0.05 ? "here" : "passing";
    }),
    (places, before) => {
      places.forEach((place, index) => {
        if (!before || place === before[index]) return;
        const ink = [firstInk, secondInk, lastInk][index];
        if (reduceMotion) ink.set(1);
        else if (place === "out") ink.set(0);
        else if (place === "here" && ink.get() === 0) ink.set(withTiming(1, { duration: 460, easing: Easing.bezier(0.5, 0.05, 0.2, 1), reduceMotion: ReduceMotion.Never }));
      });
    },
    [reduceMotion],
  );

  const go = (to: number) => {
    // A browser still reports a click on the button under the pointer when a swipe ends on it.
    if (dragged.current) return;
    if (to > LAST) router.push("/sign-up");
    else p.set(reduceMotion ? to : withSpring(to, { ...STEP_SPRING, reduceMotion: ReduceMotion.Never }));
  };

  // RNGH registers these callbacks during render, but only invokes them for events.
  /* eslint-disable react-hooks/refs */
  const swipe = useMemo(() => {
    const hold = () => {
      dragged.current = true;
    };
    const release = () => setTimeout(() => {
      dragged.current = false;
    }, 60);
    return Gesture.Pan()
      .maxPointers(1)
      .activeOffsetX([-10, 10])
      .failOffsetY([-14, 14])
      .onStart((event) => {
        // Counted from here, so the page does not jump by the distance it took to recognise the swipe.
        start.set(p.get() + event.translationX / width);
        scheduleOnRN(hold);
      })
      .onUpdate((event) => {
        p.set(dragStep(start.get() - event.translationX / width));
      })
      .onEnd((event) => {
        const speed = -event.velocityX / width;
        const to = settleStep(p.get(), speed);
        p.set(reduceMotion ? to : withSpring(to, { ...STEP_SPRING, velocity: speed, reduceMotion: ReduceMotion.Never }));
        scheduleOnRN(release);
      });
  }, [p, reduceMotion, start, width]);
  /* eslint-enable react-hooks/refs */

  const footer = useAnimatedStyle(() => ({ height: 44 + 8 * part(p.get(), LAST - 1, LAST) }));
  // The two lines take turns: one has faded out by the time the other starts to show.
  const line = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.abs(p.get() - (LAST - 0.5)) * 2) }));
  return (
    <GestureDetector gesture={swipe} touchAction="pan-y">
      <View className="flex-1 overflow-hidden bg-background">
        <StepsProvider value={{ p, intro, width }}>
          {PAGES.map((Content, index) => (
            <Page key={index} index={index} near={near} p={p} width={width}>
              <Content ink={inks[index]} intro={intro} />
              {index > 0 && (
                <Pressable accessibilityRole="button" disabled={near !== index} onPress={() => go(index - 1)} className="min-h-11 items-center justify-center active:opacity-70">
                  <RNText className="font-sans-semibold text-[14px] text-muted-foreground">Quay lại bước trước</RNText>
                </Pressable>
              )}
            </Page>
          ))}
        </StepsProvider>
        <View style={{ paddingTop: insets.top + 12 }} className="absolute left-0 right-0 top-0 bg-background px-5">
          <StepTrack p={p} width={width - 40} near={near} onSkip={() => router.push("/sign-up")} />
        </View>
        <View style={{ paddingBottom: insets.bottom + 16 }} className="absolute bottom-0 left-0 right-0 gap-2.5 border-t border-border bg-background px-5 pt-4">
          <StepButton p={p} near={near} onPress={() => go(near + 1)} />
          <Animated.View style={footer}>
            <Animated.View style={line}>
              {near === LAST ? (
                <Button label="Khám phá chuyến đi mẫu" variant="ghost" onPress={() => router.push("/demo-trip")} />
              ) : (
                <PromptLink question="Đã có tài khoản?" action="Đăng nhập" onPress={() => router.push("/sign-in")} />
              )}
            </Animated.View>
          </Animated.View>
        </View>
      </View>
    </GestureDetector>
  );
}
