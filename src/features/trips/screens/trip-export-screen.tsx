import * as Clipboard from "expo-clipboard";
import { Check, Copy, FileText, X } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { CalendarPlus, CircleAlert, CircleCheck, Eye, Share2 } from "@/shared/ui/brand-lucide";
import { errorMessage } from "@/shared/api/errors";
import { presentPrivateFile } from "@/shared/files/private-file";
import { Button, Callout, Card, Heading, Icon, ListGroup, ListRow, ResourceState, Screen, Text, TopBar, toast } from "@/shared/ui";
import { useTrip } from "../hooks/use-trip";
import { planCalendar, planText } from "../model/share-plan";
import { tripPeriod } from "../utils";

type Task = "share" | "preview" | "calendar" | "copy";

function Included({ text, hidden = false }: { text: string; hidden?: boolean }) {
  return (
    <View className="flex-row items-center gap-2.5">
      <View className={hidden ? "h-6 w-6 items-center justify-center rounded-full bg-danger-soft" : "h-6 w-6 items-center justify-center rounded-full bg-success-soft"}>
        <Icon as={hidden ? X : Check} size={13} tone={hidden ? "danger" : "success"} strokeWidth={3} />
      </View>
      <Text size="sm" weight="semibold" tone={hidden ? "muted" : "default"} className="flex-1">
        {text}
      </Text>
    </View>
  );
}

/** Share the plan: a PDF for everyone, a text copy for chat apps, and a calendar file. */
export default function TripExportScreen() {
  const resource = useTrip();
  const { api, id, data } = resource;
  const [task, setTask] = useState<Task>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const ready = !!data && !resource.loading && !resource.error;
  const locked = !ready || !!task;

  async function run(next: Task, work: () => Promise<string | undefined>) {
    if (locked) return;
    setTask(next);
    setError(undefined);
    setNotice(undefined);
    try {
      setNotice(await work());
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setTask(undefined);
    }
  }

  const pdf = (mode: "share" | "preview") =>
    run(mode, async () => {
      const preparing = toast.loading("Sẽ mở ngay khi xong.", { title: "Đang chuẩn bị PDF" });
      const file = await api.request<Blob>(`/trips/${encodeURIComponent(id)}/plan.pdf`, { responseType: "blob" }).finally(() => toast.dismiss(preparing));
      if (file.type !== "application/pdf") throw Error("Máy chủ chưa trả kế hoạch PDF hợp lệ.");
      await presentPrivateFile(file, `wolfari-plan-${data!.trip.name}.pdf`, mode);
      return mode === "preview" ? "Đã mở bản xem trước." : "Đã mở tùy chọn chia sẻ. Chọn ứng dụng hoặc nơi lưu.";
    });
  const copy = () =>
    run("copy", async () => {
      await Clipboard.setStringAsync(planText(data!.trip, data!.plan));
      toast.pill("Đã sao chép lịch trình");
      return undefined;
    });
  const calendar = () =>
    run("calendar", async () => {
      const ics = planCalendar(data!.trip, data!.plan);
      if (!ics) throw Error("Chưa có hoạt động nào được xếp ngày.");
      await presentPrivateFile(new Blob([ics], { type: "text/calendar" }), `wolfari-plan-${data!.trip.name}.ics`);
      return "Đã mở tệp lịch. Chọn ứng dụng lịch để thêm.";
    });

  return (
    <Screen
      onRefresh={() => void resource.reload()}
      refreshing={resource.loading && !!data}
      footer={<Button label="Chia sẻ kế hoạch PDF" icon={Share2} loading={task === "share"} disabled={locked && task !== "share"} onPress={() => void pdf("share")} />}
    >
      <TopBar title="Xuất & chia sẻ" subtitle={data?.trip.name} />
      <View className="gap-1">
        <Heading>Chia sẻ hành trình</Heading>
        <Text tone="muted">Gửi kế hoạch đẹp cho bạn bè và gia đình.</Text>
      </View>
      <ResourceState loading={resource.loading} error={resource.error} hasData={!!data} onRetry={() => void resource.reload()} />
      {error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {error}
        </Callout>
      )}
      {notice && (
        <Callout icon={CircleCheck} tone="success" live>
          {notice}
        </Callout>
      )}

      {data && (
        <>
          <Card className="gap-3 p-4">
            <Text weight="bold">Bản kế hoạch</Text>
            <Text size="sm" tone="muted" numberOfLines={1}>{`${data.trip.name} · ${tripPeriod(data.trip).label}`}</Text>
            <View className="flex-row gap-2">
              <Button label="Xem trước" icon={Eye} variant="outline" size="md" className="flex-1" loading={task === "preview"} disabled={locked} onPress={() => void pdf("preview")} />
              <Button label="Sao chép chữ" icon={Copy} variant="outline" size="md" className="flex-1" loading={task === "copy"} disabled={locked} onPress={() => void copy()} />
            </View>
          </Card>

          <Card className="gap-2.5 p-4">
            <Text weight="bold">Nội dung được chia sẻ</Text>
            <Included text="Lịch trình và địa điểm" />
            <Included text="Dress code và hành lý chung" />
            <Included hidden text="Quỹ nhóm và thông tin riêng của thành viên" />
          </Card>

          <ListGroup title="Mang kế hoạch theo bạn">
            <ListRow icon={FileText} tone="primary" title="Lưu bản PDF" subtitle="Lịch trình, địa điểm và hành lý" disabled={locked} onPress={() => void pdf("share")} />
            <ListRow icon={CalendarPlus} tone="info" title="Thêm vào lịch" subtitle="Đưa các hoạt động vào ứng dụng Lịch" disabled={locked} onPress={() => void calendar()} />
          </ListGroup>
        </>
      )}
    </Screen>
  );
}
