import { router } from "expo-router";
import { Mountain, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text as RNText, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { Coffee, Utensils } from "@/shared/ui/brand-lucide";
import { PromptLink } from "@/features/auth/components/auth-parts";
import { useTheme } from "@/shared/theme/theme-provider";
import { Avatar, Badge, Button, Card, Display, Eyebrow, Hand, IconTile, Logo, Mark, Polaroid, Screen, StepDots, Tape, Text, photos, type Tone } from "@/shared/ui";

const STEPS = 3;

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

function Welcome() {
  const { colors } = useTheme();
  return (
    <>
      <View className="mt-4 gap-1">
        <Logo size={40} />
        <Hand size={22} rotate={-2} style={{ marginLeft: 52 }}>
          lên kế hoạch cùng nhau
        </Hand>
      </View>
      <View className="-mx-5 h-[380px]">
        <Svg width="100%" height={380} viewBox="0 0 390 380" preserveAspectRatio="none" style={{ position: "absolute" }}>
          <Path d="M-10 290 C 80 310, 140 240, 200 250 S 330 190, 400 110" fill="none" stroke={colors.ink} strokeOpacity={0.35} strokeWidth={1.6} strokeDasharray="6 7" />
        </Svg>
        <Polaroid source={photos.dalat} label="Đồi thông Đà Lạt" caption="Cuối tuần ở Đà Lạt" width={176} height={120} rotate={-4} style={{ position: "absolute", left: 18, top: 18 }} />
        <Polaroid source={photos.hoian} label="Phố cổ Hội An" caption="Phố cổ lên đèn" width={168} height={116} rotate={3} style={{ position: "absolute", right: 16, top: 0 }} />
        <Polaroid source={photos.halong} label="Vịnh Hạ Long" caption="Một ngày trên vịnh" width={176} height={120} rotate={-1} style={{ position: "absolute", left: "28%", top: 196 }} />
      </View>
      <Display className="text-[36px] leading-[40px]">
        Lên kế hoạch, rủ bạn, <Mark>đi thôi!</Mark>
      </Display>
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

function Itinerary() {
  return (
    <>
      <Display className="mt-4 text-[36px] leading-[40px]">
        Từng ngày, <Mark>rõ ràng.</Mark>
      </Display>
      <Text size="lg" tone="muted">
        Điểm dừng, chỗ ở và hoạt động – sắp theo từng giờ, tính sẵn thời gian di chuyển.
      </Text>
      <View className="mt-6" accessible accessibilityLabel="Ví dụ lịch trình một ngày ở Đà Lạt">
        <Paper rotate={-1.5}>
          <Card flat className="gap-3 p-4">
            <View className="flex-row items-center">
              <RNText className="font-display text-[22px] text-ink">Đà Lạt</RNText>
              <Eyebrow className="ml-auto text-accent-soft-foreground">Thứ bảy 12/12</Eyebrow>
            </View>
            <Stop time="07:30" name="Cà phê Túi Mơ To" meta="Trại Mát · 45 phút" icon={Coffee} tone="sun" />
            <RNText className="ml-[60px] border-l-2 border-dotted border-input pl-3.5 font-sans-semibold text-[12px] text-muted-foreground">12 phút xe máy</RNText>
            <Stop time="09:00" name="Đồi chè Cầu Đất" meta="Xuân Trường · 2 giờ" icon={Mountain} tone="primary" />
            <Stop time="12:30" name="Lẩu gà lá é" meta="Phường 3 · 1 giờ" icon={Utensils} tone="accent" />
          </Card>
          <Hand tone="ink" size={20} rotate={-2} style={{ textAlign: "center", marginTop: 8 }}>
            ngày 1, Đà Lạt
          </Hand>
        </Paper>
      </View>
      <Hand size={22} rotate={-4} style={{ alignSelf: "flex-end", marginTop: 4 }}>
        còn trống? thêm ý tưởng!
      </Hand>
    </>
  );
}

function PayRow({ name, amount, paid }: { name: string; amount: string; paid: boolean }) {
  return (
    <View className="flex-row items-center gap-2.5">
      <Avatar name={name} size={32} />
      <RNText className="flex-1 font-sans-semibold text-[15px] text-foreground">{name}</RNText>
      <RNText className="font-sans-bold text-[14px] text-foreground">{amount}</RNText>
      <Badge label={paid ? "Đã góp" : "Chờ"} tone={paid ? "success" : "sun"} />
    </View>
  );
}

function Fund() {
  return (
    <>
      <View className="mt-2" accessible accessibilityLabel="Ví dụ quỹ nhóm: đã thu 10 triệu trên 12,5 triệu dự kiến">
        <View className="mb-5 flex-row items-end justify-between px-2">
          <View className="items-center gap-1">
            <Avatar name="Lan" size={60} />
            <Hand size={20} rotate={-6}>
              đã góp!
            </Hand>
          </View>
          <View className="items-center gap-1">
            <Avatar name="Tuấn" size={56} />
            <Hand size={20} rotate={4}>
              +1
            </Hand>
          </View>
        </View>
        <Paper rotate={1.2}>
          <Card flat className="gap-3 p-4">
            <Eyebrow>Quỹ Đà Lạt mùa sương</Eyebrow>
            <RNText className="font-display text-[28px] text-ink">10.000.000 ₫</RNText>
            <Text size="sm" tone="muted">
              đã thu / 12.500.000 ₫ dự kiến
            </Text>
            <View className="h-2 overflow-hidden rounded-full bg-surface-sunken">
              <View className="h-full w-4/5 rounded-full bg-primary" />
            </View>
            <PayRow name="Minh Anh" amount="2,5 tr" paid />
            <PayRow name="Lan" amount="2,5 tr" paid />
            <PayRow name="Hải" amount="2,5 tr" paid={false} />
          </Card>
        </Paper>
        <Hand size={20} rotate={-3} style={{ alignSelf: "flex-end", marginTop: 10, marginRight: 8 }}>
          mình chuyển liền
        </Hand>
      </View>
      <Display className="mt-2 text-[36px] leading-[40px]">
        Chung quỹ, <Mark>chẳng lăn tăn.</Mark>
      </Display>
      <Text size="lg" tone="muted">
        Gọi góp, ghi chi và chốt sổ – ai cũng thấy rõ từng đồng.
      </Text>
    </>
  );
}

/** First run for guests: three short pages, then sign-up or the sample trip. */
export default function OnboardingScreen() {
  const [step, setStep] = useState(0);
  const last = step === STEPS - 1;
  return (
    <Screen
      gap={16}
      footer={
        last ? (
          <>
            <Button label="Tạo tài khoản" onPress={() => router.push("/sign-up")} />
            <Button label="Khám phá chuyến đi mẫu" variant="ghost" onPress={() => router.push("/demo-trip")} />
          </>
        ) : (
          <>
            <Button label={step === 0 ? "Bắt đầu" : "Tiếp tục"} onPress={() => setStep(step + 1)} />
            <PromptLink question="Đã có tài khoản?" action="Đăng nhập" onPress={() => router.push("/sign-in")} />
          </>
        )
      }
    >
      <View className="min-h-11 flex-row items-center gap-3">
        <StepDots index={step} count={STEPS} />
        {step > 0 && (
          <Pressable accessibilityRole="button" onPress={() => router.push("/sign-up")} hitSlop={10} className="min-h-11 justify-center active:opacity-70">
            <RNText className="font-sans-semibold text-[15px] text-muted-foreground">Bỏ qua</RNText>
          </Pressable>
        )}
      </View>
      {step === 0 ? <Welcome /> : step === 1 ? <Itinerary /> : <Fund />}
      {step > 0 && (
        <Pressable accessibilityRole="button" onPress={() => setStep(step - 1)} className="min-h-11 items-center justify-center active:opacity-70">
          <RNText className="font-sans-semibold text-[14px] text-muted-foreground">Quay lại bước trước</RNText>
        </Pressable>
      )}
    </Screen>
  );
}
