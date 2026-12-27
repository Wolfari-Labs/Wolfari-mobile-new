import * as Clipboard from "expo-clipboard";
import { Check, Copy, FileSpreadsheet, FileText, X } from "lucide-react-native";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { CalendarPlus, CircleAlert, CircleCheck, Eye, Share2, Trash2 } from "@/shared/ui/brand-lucide";
import { useSession } from "@/features/auth/session/session-provider";
import { errorMessage } from "@/shared/api/errors";
import { presentPrivateFile } from "@/shared/files/private-file";
import { KEEPS_FILES, listSavedFiles, removeSavedFile, saveFile, shareSavedFile } from "@/shared/files/saved-files";
import { MAX_SAVED, planFileName, sizeLabel, type SavedFile } from "@/shared/files/saved-files-model";
import { workbook } from "@/shared/files/xlsx";
import { useResource } from "@/shared/hooks/use-resource";
import { Button, Callout, Card, Heading, Icon, IconButton, ListGroup, ListRow, ResourceState, Screen, Text, TopBar, toast } from "@/shared/ui";
import { collectPages } from "../api/pagination";
import { useTrip } from "../hooks/use-trip";
import { memberName } from "../model/member-name";
import { planSheets } from "../model/plan-sheets";
import { planCalendar, planText } from "../model/share-plan";
import { dateLabel, timeLabel, tripPeriod } from "../utils";

type Task = "share" | "preview" | "xlsx" | "calendar" | "copy" | `file:${string}`;

/** Saved times are shown on the phone's own clock. */
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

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

/** Share the plan: PDF or Excel, a text copy for chat apps, a calendar file, and the files made before. */
export default function TripExportScreen() {
  const resource = useTrip();
  const { api, id, data } = resource;
  const userId = useSession().profile?.id;
  const files = useResource(useCallback(async () => (userId ? listSavedFiles(userId, id) : []), [userId, id]), KEEPS_FILES);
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
      if (mode === "share") return keepAndShare(planFileName(data!.trip.name, "pdf"), file);
      await presentPrivateFile(file, `wolfari-plan-${data!.trip.name}.pdf`, mode);
      return "Đã mở bản xem trước.";
    });
  const xlsx = () =>
    run("xlsx", async () => {
      // The newest plan, not the one this page happened to load.
      const [plan, members] = await Promise.all([
        api.trips.plan(id),
        // Names are a nicety: without them the file is still complete.
        collectPages((cursor) => api.trips.members(id, cursor)).catch(() => []),
      ]);
      const names = new Map(members.map((member) => [member.id, memberName(member)]));
      return keepAndShare(planFileName(data!.trip.name, "xlsx"), workbook(planSheets(data!.trip, plan, (member) => names.get(member) ?? "Thành viên")));
    });
  async function keepAndShare(name: string, content: Uint8Array | Blob) {
    const saved = await saveFile(userId!, id, name, content);
    void files.refresh();
    await shareSavedFile(saved);
    return KEEPS_FILES ? "Đã mở tùy chọn chia sẻ. File cũng được giữ ở cuối trang này." : "Đã tải file.";
  }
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
      onRefresh={resource.reload}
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
            <ListRow icon={FileSpreadsheet} tone="success" title="Lưu bản Excel" subtitle="Bốn trang tính để chỉnh sửa và tính toán" disabled={locked} onPress={() => void xlsx()} />
            <ListRow icon={CalendarPlus} tone="info" title="Thêm vào lịch" subtitle="Đưa các hoạt động vào ứng dụng Lịch" disabled={locked} onPress={() => void calendar()} />
          </ListGroup>

          {KEEPS_FILES && (
            <SavedFiles
              files={files.data ?? []}
              disabled={!!task}
              onShare={(file) =>
                void run(`file:${file.uri}`, async () => {
                  await shareSavedFile(file);
                  return undefined;
                })
              }
              onRemove={(file) =>
                void run(`file:${file.uri}`, async () => {
                  await removeSavedFile(file);
                  await files.refresh();
                  return "Đã xóa file khỏi điện thoại này.";
                })
              }
            />
          )}
        </>
      )}
    </Screen>
  );
}

function SavedFiles({ files, disabled, onShare, onRemove }: { files: SavedFile[]; disabled: boolean; onShare: (file: SavedFile) => void; onRemove: (file: SavedFile) => void }) {
  return (
    <Card className="gap-3 p-4">
      <View className="gap-0.5">
        <Text weight="bold">File đã xuất</Text>
        <Text size="sm" tone="muted">{`Giữ trong app trên điện thoại này, tối đa ${MAX_SAVED} file mới nhất.`}</Text>
      </View>
      {!files.length && <Text size="sm" tone="muted">Chưa có file nào. Bản PDF hoặc Excel bạn lưu sẽ nằm ở đây.</Text>}
      {files.map((file) => {
        const created = new Date(file.createdAt).toISOString();
        return (
          <View key={file.uri} className="min-h-12 flex-row items-center gap-3">
            <Icon as={file.name.endsWith(".xlsx") ? FileSpreadsheet : FileText} size={20} tone="mutedForeground" />
            <View className="flex-1">
              <Text weight="semibold" size="sm" numberOfLines={1}>{file.name}</Text>
              <Text size="xs" tone="muted">{`${timeLabel(created, ZONE)}, ${dateLabel(created, ZONE)} · ${sizeLabel(file.size)}`}</Text>
            </View>
            <IconButton icon={Share2} label={`Chia sẻ ${file.name}`} disabled={disabled} onPress={() => onShare(file)} />
            <IconButton icon={Trash2} label={`Xóa ${file.name}`} disabled={disabled} onPress={() => onRemove(file)} />
          </View>
        );
      })}
    </Card>
  );
}
