import { router } from "expo-router";
import { Download, Plane, Sparkles } from "lucide-react-native";
import { Text, View } from "react-native";

import { Backpack, BellRing, CalendarRange, Compass, Route, Shirt, SlidersHorizontal, Users, Wallet } from "@/shared/ui/brand-lucide";
import { FlyIn, Heading, ListGroup, ListRow } from "@/shared/ui";
import { TripPage } from "../components/trip-page";
import { switchTripSection } from "../components/trip-navigation";
import { useTrip } from "../hooks/use-trip";
import { timeConflicts } from "../model/day-plan";
import { activityDay, tripDays } from "../utils";

const PAGES = {
  packing: "/trip/[id]/packing",
  reminders: "/trip/[id]/reminders",
  members: "/trip/[id]/members",
  suggestions: "/trip/[id]/suggestions",
  "visit-order": "/trip/[id]/visit-order",
  "dress-code": "/trip/[id]/dress-code",
  "price-watch": "/trip/[id]/price-watch",
  export: "/trip/[id]/export",
  settings: "/trip/[id]/settings",
} as const;

/** Everything in the trip (web-new trip tools hub), grouped the way the group plans. */
export default function TripToolsScreen() {
  const resource = useTrip();
  const { id } = resource;
  const go = (page: keyof typeof PAGES) => router.push({ pathname: PAGES[page], params: { id } });
  return (
    <TripPage resource={resource} section="tools" gap={18}>
      {({ trip, plan }) => {
        const done = plan.packing_items.filter((item) => item.status === "COMPLETED").length;
        const total = plan.packing_items.length;
        const warnings = tripDays(trip).reduce(
          (sum, day) => sum + timeConflicts(plan.activities.filter((activity) => activityDay(activity, trip.timezone) === day), trip.timezone).size,
          0,
        );
        return (
          <>
            <FlyIn>
              <Heading level={2}>Mọi thứ trong chuyến đi</Heading>
            </FlyIn>
            {total > 0 && (
              <FlyIn>
                <View accessible accessibilityLabel={`Hành lý của nhóm: ${done} trên ${total} món`} className="gap-2 rounded-card bg-sun-soft p-4">
                  <Text className="font-sans-extrabold text-[11px] uppercase tracking-[1.3px] text-sun-soft-foreground">Hành lý của nhóm</Text>
                  <Text className="font-sans-extrabold text-[24px] tracking-[-0.5px] text-ink">
                    {done}/{total} món
                  </Text>
                  <View className="h-2 overflow-hidden rounded-full bg-surface">
                    <View style={{ width: `${(done / total) * 100}%` }} className="h-full rounded-full bg-primary" />
                  </View>
                </View>
              </FlyIn>
            )}
            <FlyIn>
              <ListGroup title="Lên kế hoạch">
                <ListRow icon={CalendarRange} tone="primary" title="Lịch trình" subtitle={warnings ? `${warnings} cảnh báo trùng giờ` : undefined} badge={warnings} onPress={() => switchTripSection(id, "tools", "itinerary")} />
                <ListRow icon={Backpack} tone="sun" title="Hành lý" value={total ? `${total - done} món chưa xếp` : undefined} onPress={() => go("packing")} />
                <ListRow icon={BellRing} tone="info" title="Lịch nhắc của tôi" onPress={() => go("reminders")} />
              </ListGroup>
            </FlyIn>
            <FlyIn>
              <ListGroup title="Cùng nhau">
                <ListRow icon={Users} tone="info" title="Thành viên" subtitle="Bạn đồng hành và lời mời" onPress={() => go("members")} />
                <ListRow icon={Wallet} tone="primary" title="Quỹ chung" subtitle="Đóng góp, chi tiêu và số dư" onPress={() => switchTripSection(id, "tools", "fund")} />
              </ListGroup>
            </FlyIn>
            <FlyIn>
              <ListGroup title="Khám phá">
                <ListRow icon={Compass} tone="accent" title="Khám phá & bản đồ" onPress={() => switchTripSection(id, "tools", "places")} />
                <ListRow icon={Sparkles} tone="sun" title="Gợi ý cho chuyến đi" subtitle="Hành lý và trang phục theo lịch trình, thời tiết" onPress={() => go("suggestions")} />
                <ListRow icon={Route} tone="primary" title="Gợi ý thứ tự ghé thăm" subtitle="Xếp lại một ngày cho đỡ đi vòng" onPress={() => go("visit-order")} />
              </ListGroup>
            </FlyIn>
            <FlyIn>
              <ListGroup title="Tiện ích trên điện thoại">
                <ListRow icon={Shirt} tone="accent" title="Dress code" value={plan.dress_codes.length ? `${plan.dress_codes.length} gợi ý` : undefined} onPress={() => go("dress-code")} />
                <ListRow icon={Plane} tone="info" title="Theo dõi giá vé" subtitle="Chặng bay và ngưỡng báo giá" onPress={() => go("price-watch")} />
                <ListRow icon={Download} tone="primary" title="Xuất & chia sẻ" subtitle="PDF, Excel và file lịch" onPress={() => go("export")} />
              </ListGroup>
            </FlyIn>
            <FlyIn>
              <ListGroup title="Chuyến đi">
                <ListRow icon={SlidersHorizontal} tone="neutral" title="Cài đặt chuyến đi" onPress={() => go("settings")} />
              </ListGroup>
            </FlyIn>
          </>
        );
      }}
    </TripPage>
  );
}
