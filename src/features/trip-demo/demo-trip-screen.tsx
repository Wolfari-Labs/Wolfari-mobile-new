import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Check, Plus, RotateCcw, Sparkles, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { CalendarDays, CircleAlert, MapPin, Pencil, Shirt, Users, Wallet } from "@/shared/ui/brand-lucide";
import { useTheme } from "@/shared/theme/theme-provider";
import { Avatar, AvatarStack, Badge, Button, Callout, Card, Checkbox, Chip, IconButton, IconTile, ListGroup, ListRow, Screen, Segmented, Sheet, Text, TextField, toast, TopBar } from "@/shared/ui";
import { photos } from "@/shared/ui/brand";
import { MoneyField } from "@/shared/ui/money-field";
import { categories, demoActivities, demoDays, demoMembers, formatMoney, fundTotals, palettes, type DemoEntry, type EntryKind, type TripDetails } from "./model";
import { useTripDemo } from "./provider";

type Tab = "plan" | "packing" | "dress" | "fund";
const TABS: { value: Tab; label: string }[] = [
  { value: "plan", label: "Lịch trình" },
  { value: "packing", label: "Hành lý" },
  { value: "dress", label: "Trang phục" },
  { value: "fund", label: "Quỹ" },
];

const memberName = (id: string) => demoMembers.find((member) => member.id === id)?.name ?? "Chưa giao";
const COVERS: { value: TripDetails["cover"]; label: string; source: (typeof photos)[keyof typeof photos] }[] = [
  { value: "coast", label: "Biển", source: photos.danang },
  { value: "dalat", label: "Đà Lạt", source: photos.dalat },
  { value: "tripCover", label: "Cả nhóm", source: photos.friends },
];
const STYLES: { value: TripDetails["style"]; label: string }[] = [
  { value: "explore", label: "Khám phá" },
  { value: "relax", label: "Nghỉ dưỡng" },
  { value: "food", label: "Ẩm thực" },
];
const coverOf = (cover: TripDetails["cover"]) => (COVERS.find((item) => item.value === cover) ?? COVERS[0]).source;
const KIND_LABEL: Record<DemoEntry["kind"], string> = { contribution: "Góp quỹ", expense: "Chi quỹ", refund: "Hoàn tiền", outside: "Tự trả" };

/** A sandbox trip: every feature with sample data, nothing reaches the server. */
export default function DemoTripScreen() {
  const { state, send } = useTripDemo();
  const [tab, setTab] = useState<Tab>("plan");
  const [resetOpen, setResetOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const { details } = state;

  return (
    <Screen
      gap={16}
      footer={<Button label="Tạo chuyến đi của riêng bạn" icon={Sparkles} block onPress={() => router.push("/create-trip")} />}
    >
      <TopBar title="Chuyến đi mẫu" right={<IconButton icon={RotateCcw} label="Làm mới bản mẫu" variant="ghost" onPress={() => setResetOpen(true)} />} />
      <Callout icon={Sparkles} tone="info">
        Đây là dữ liệu minh họa. Bạn cứ thử thoải mái — không có gì được lưu hay gửi đi.
      </Callout>

      <View className="h-44 overflow-hidden rounded-xl">
        <Image source={coverOf(details.cover)} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
        <LinearGradient colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.65)"]} style={StyleSheet.absoluteFill} />
        <View className="absolute right-3 top-3">
          <IconButton icon={Pencil} label="Sửa thông tin chuyến mẫu" variant="outline" size={40} onPress={() => setEditOpen(true)} />
        </View>
        <View className="flex-1 justify-end gap-1 p-4">
          <Text weight="extrabold" className="text-[22px] text-white" numberOfLines={2}>
            {details.name}
          </Text>
          <View className="flex-row items-center gap-1.5">
            <MapPin size={14} color="#fff" />
            <Text size="sm" className="text-white/90">
              {details.destination} · {demoDays[0]} – {demoDays[demoDays.length - 1]}
            </Text>
          </View>
        </View>
      </View>

      <View className="flex-row items-center gap-3">
        <AvatarStack names={demoMembers.map((member) => member.name)} />
        <Text size="sm" tone="muted" className="flex-1">
          {details.travelers} người dự kiến · Ngân sách {formatMoney(details.budget)}
        </Text>
      </View>
      {!!details.description && <Text tone="muted">{details.description}</Text>}

      <Segmented label="Phần của chuyến đi mẫu" options={TABS} value={tab} onChange={setTab} />

      {tab === "plan" && <PlanTab />}
      {tab === "packing" && <PackingTab />}
      {tab === "dress" && <DressTab />}
      {tab === "fund" && <FundTab />}

      {editOpen && <DetailsSheet onClose={() => setEditOpen(false)} />}

      <Sheet
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Làm mới chuyến đi mẫu?"
        description="Mọi thay đổi bạn vừa thử sẽ được xóa và dữ liệu minh họa trở về như ban đầu."
        footer={
          <>
            <Button
              label="Làm mới"
              icon={RotateCcw}
              onPress={() => {
                send({ type: "reset" });
                setResetOpen(false);
                toast.info("Đã làm mới chuyến đi mẫu.");
              }}
            />
            <Button label="Huỷ" variant="ghost" onPress={() => setResetOpen(false)} />
          </>
        }
      >
        <View />
      </Sheet>
    </Screen>
  );
}

function DetailsSheet({ onClose }: { onClose(): void }) {
  const { state, send } = useTripDemo();
  const [form, setForm] = useState(state.details);
  const [error, setError] = useState<string>();
  const set = <K extends keyof TripDetails>(key: K, value: TripDetails[K]) => setForm((old) => ({ ...old, [key]: value }));
  function save() {
    const problem = send({ type: "details", value: form });
    if (problem) {
      setError(problem);
      return;
    }
    toast.success("Đã cập nhật chuyến đi mẫu.");
    onClose();
  }
  return (
    <Sheet open onClose={onClose} title="Sửa chuyến đi mẫu" footer={<Button label="Lưu thay đổi" icon={Check} onPress={save} />}>
      <Text size="sm" weight="bold">
        Ảnh bìa
      </Text>
      <View className="flex-row gap-2">
        {COVERS.map((cover) => {
          const on = cover.value === form.cover;
          return (
            <Pressable
              key={cover.value}
              accessibilityRole="radio"
              accessibilityLabel={`Ảnh bìa ${cover.label}`}
              accessibilityState={{ checked: on }}
              onPress={() => set("cover", cover.value)}
              className={on ? "h-16 flex-1 overflow-hidden rounded-lg border-2 border-primary" : "h-16 flex-1 overflow-hidden rounded-lg border border-border opacity-70"}
            >
              <Image source={cover.source} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
            </Pressable>
          );
        })}
      </View>
      <TextField label="Tên chuyến đi" value={form.name} onChangeText={(value) => set("name", value)} maxLength={200} />
      <TextField label="Điểm đến" icon={MapPin} value={form.destination} onChangeText={(value) => set("destination", value)} maxLength={200} />
      <Text size="sm" weight="bold">
        Phong cách
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {STYLES.map((item) => (
          <Chip key={item.value} label={item.label} selected={item.value === form.style} onPress={() => set("style", item.value)} />
        ))}
      </View>
      <MoneyField label="Ngân sách" value={form.budget} onChangeText={(value) => set("budget", value)} maxDigits={12} />
      <TextField label="Số người dự kiến" icon={Users} value={form.travelers} onChangeText={(value) => set("travelers", value.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={2} />
      <TextField label="Lời nhắn cho nhóm" value={form.description} onChangeText={(value) => set("description", value)} maxLength={1000} multiline />
      {error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {error}
        </Callout>
      )}
    </Sheet>
  );
}

function PlanTab() {
  return (
    <View className="gap-3">
      {demoDays.map((day, index) => (
        <ListGroup key={day} title={`Ngày ${index + 1} · ${day}`}>
          {demoActivities
            .filter((activity) => activity.day === day)
            .map((activity) => (
              <ListRow key={activity.id} icon={CalendarDays} tone="primary" title={activity.title} subtitle="Hoạt động minh họa" />
            ))}
        </ListGroup>
      ))}
      <Text size="xs" tone="muted" className="text-center">
        Trong chuyến đi thật, bạn thêm hoạt động từ bản đồ, sắp xếp giờ và nhận nhắc lịch.
      </Text>
    </View>
  );
}

function PackingTab() {
  const { state, send, nextId } = useTripDemo();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState(categories[0]);
  const [assignee, setAssignee] = useState<string>(demoMembers[0].id);
  const [error, setError] = useState<string>();
  const done = state.packing.filter((item) => item.done).length;
  const total = state.packing.length;

  function add() {
    const problem = send({
      type: "packing.save",
      value: { id: nextId(), name, quantity: "1", unit: "món", category, assignee, note: "", done: false },
    });
    if (problem) {
      setError(problem);
      return;
    }
    setOpen(false);
    setName("");
    setError(undefined);
  }

  return (
    <View className="gap-3">
      <Card className="gap-2 p-4">
        <View className="flex-row items-center justify-between">
          <Text weight="bold">Đã chuẩn bị</Text>
          <Text weight="bold" tone="primary">
            {done}/{total}
          </Text>
        </View>
        <View className="h-2 overflow-hidden rounded-full bg-surface-muted">
          <View className="h-2 rounded-full bg-primary" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
        </View>
      </Card>
      {categories
        .filter((name) => state.packing.some((item) => item.category === name))
        .map((name) => (
          <ListGroup key={name} title={name}>
            {state.packing
              .filter((item) => item.category === name)
              .map((item) => (
                <ListRow
                  key={item.id}
                  title={item.name}
                  subtitle={`${item.quantity} ${item.unit} · ${memberName(item.assignee)}`}
                  right={
                    <View className="flex-row items-center gap-1">
                      <Checkbox checked={item.done} label={`Đã chuẩn bị ${item.name}`} onChange={() => send({ type: "packing.toggle", id: item.id })} round />
                      <IconButton icon={X} label={`Xóa ${item.name}`} variant="ghost" size={36} onPress={() => send({ type: "packing.delete", id: item.id })} />
                    </View>
                  }
                />
              ))}
          </ListGroup>
        ))}
      <Button label="Thêm món" icon={Plus} variant="secondary" onPress={() => setOpen(true)} />

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Thêm món hành lý"
        footer={<Button label="Thêm vào danh sách" icon={Plus} disabled={!name.trim()} onPress={add} />}
      >
        <TextField label="Tên món" value={name} onChangeText={setName} maxLength={200} placeholder="VD: Kính râm" autoFocus />
        <Text size="sm" weight="bold">
          Nhóm
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {categories.map((item) => (
            <Chip key={item} label={item} selected={item === category} onPress={() => setCategory(item)} />
          ))}
        </View>
        <Text size="sm" weight="bold">
          Ai mang
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {demoMembers.map((member) => (
            <Chip key={member.id} label={member.name} selected={member.id === assignee} onPress={() => setAssignee(member.id)} />
          ))}
        </View>
        {error && (
          <Callout icon={CircleAlert} tone="danger" live>
            {error}
          </Callout>
        )}
      </Sheet>
    </View>
  );
}

function DressTab() {
  const { state } = useTripDemo();
  return (
    <View className="gap-3">
      {state.dress.map((item) => {
        const palette = palettes.find((entry) => entry.id === item.palette);
        const where =
          item.scope === "DAY" ? `Ngày ${item.day}` : item.scope === "ACTIVITY" ? demoActivities.find((activity) => activity.id === item.activity)?.title ?? "Hoạt động" : "Cả chuyến";
        return (
          <Card key={item.id} className="gap-3 p-4">
            <View className="flex-row items-center gap-3">
              <IconTile icon={Shirt} tone="accent" />
              <View className="min-w-0 flex-1">
                <Text weight="bold">{item.label}</Text>
                <Text size="sm" tone="muted">
                  {where}
                </Text>
              </View>
            </View>
            {palette && (
              <View className="flex-row items-center gap-2">
                {palette.colors.map((color) => (
                  <View key={color} className="h-8 w-8 rounded-full border border-border" style={{ backgroundColor: color }} />
                ))}
                <Text size="sm" tone="muted" className="ml-1">
                  {palette.name}
                </Text>
              </View>
            )}
            <Text>{item.description}</Text>
          </Card>
        );
      })}
      <Text size="xs" tone="muted" className="text-center">
        Trong chuyến đi thật, cả nhóm thấy gợi ý theo thời tiết và có thể đính kèm ảnh tham khảo.
      </Text>
    </View>
  );
}

const KINDS: { value: EntryKind; label: string; category: string }[] = [
  { value: "contribution", label: "Góp quỹ", category: "Góp quỹ" },
  { value: "expense", label: "Chi quỹ", category: "Chi tiêu" },
  { value: "refund", label: "Hoàn tiền", category: "Hoàn tiền" },
  { value: "outside", label: "Tự trả", category: "Chi ngoài quỹ" },
];
const todayKey = () => new Date().toISOString().slice(0, 10);

function EntrySheet({ onClose }: { onClose(): void }) {
  const { send, nextId } = useTripDemo();
  const [kind, setKind] = useState<EntryKind>("expense");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [member, setMember] = useState<string>(demoMembers[0].id);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  function add() {
    const look = KINDS.find((item) => item.value === kind)!;
    const problem = send({ type: "entry.add", value: { id: nextId(), kind, title, amount, member, category: look.category, date: todayKey(), note, status: "PENDING" } });
    if (problem) {
      setError(problem);
      return;
    }
    toast.success("Đã thêm khoản mẫu, đang chờ người giữ quỹ xác nhận.");
    onClose();
  }
  return (
    <Sheet open onClose={onClose} title="Thêm khoản quỹ mẫu" description="Khoản mới ở trạng thái chờ, giống quỹ thật." footer={<Button label="Thêm khoản" icon={Plus} disabled={!title.trim() || !amount} onPress={add} />}>
      <View className="flex-row flex-wrap gap-2">
        {KINDS.map((item) => (
          <Chip key={item.value} label={item.label} selected={item.value === kind} onPress={() => setKind(item.value)} />
        ))}
      </View>
      <TextField label="Nội dung" value={title} onChangeText={setTitle} maxLength={200} placeholder="VD: Ăn tối hải sản" />
      <MoneyField label="Số tiền" value={amount} onChangeText={setAmount} maxDigits={12} />
      <Text size="sm" weight="bold">
        {kind === "contribution" ? "Ai góp" : kind === "refund" ? "Hoàn cho ai" : "Ai trả"}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {demoMembers.map((item) => (
          <Chip key={item.id} label={item.name} selected={item.id === member} onPress={() => setMember(item.id)} />
        ))}
      </View>
      <TextField label="Ghi chú" value={note} onChangeText={setNote} maxLength={500} />
      {error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {error}
        </Callout>
      )}
    </Sheet>
  );
}

function FundTab() {
  const { state, send } = useTripDemo();
  const [adding, setAdding] = useState(false);
  const { colors } = useTheme();
  const totals = fundTotals(state.entries);
  const [error, setError] = useState<string>();
  const pending = state.entries.filter((entry) => entry.status === "PENDING");
  const settled = state.entries.filter((entry) => entry.status !== "PENDING");

  function resolve(id: string, type: "entry.confirm" | "entry.cancel") {
    const problem = send({ type, id });
    setError(problem);
    if (!problem) toast.success(type === "entry.confirm" ? "Đã xác nhận khoản mẫu." : "Đã hủy khoản mẫu.");
  }

  return (
    <View className="gap-3">
      <Card className="gap-3 p-4">
        <View className="flex-row items-center gap-3">
          <IconTile icon={Wallet} tone="success" />
          <View className="flex-1">
            <Text size="sm" tone="muted">
              Số dư khả dụng
            </Text>
            <Text weight="extrabold" className="text-[24px] text-ink">
              {formatMoney(totals.available)}
            </Text>
          </View>
          <Avatar name={demoMembers[0].name} size={36} />
        </View>
        <View className="flex-row flex-wrap gap-2">
          <Badge label={`Đã góp ${formatMoney(totals.contributed)}`} tone="success" />
          <Badge label={`Đã chi ${formatMoney(totals.spent)}`} tone="neutral" />
          {totals.reserved > 0 && <Badge label={`Giữ hoàn ${formatMoney(totals.reserved)}`} tone="warning" />}
          {totals.outside > 0 && <Badge label={`Tự trả ${formatMoney(totals.outside)}`} tone="info" />}
        </View>
        <View className="flex-row items-center gap-1.5">
          <Users size={14} color={colors.mutedForeground} />
          <Text size="xs" tone="muted">
            {demoMembers[0].name} đang giữ quỹ
          </Text>
        </View>
      </Card>

      {error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {error}
        </Callout>
      )}

      <Button label="Thêm khoản" icon={Plus} variant="secondary" onPress={() => setAdding(true)} />
      {adding && <EntrySheet onClose={() => setAdding(false)} />}

      {pending.length > 0 && (
        <ListGroup title="Chờ xác nhận" footer="Người giữ quỹ xác nhận khi đã nhận hoặc đã chi tiền thật.">
          {pending.map((entry) => (
            <ListRow
              key={entry.id}
              title={entry.title}
              subtitle={`${KIND_LABEL[entry.kind]} · ${formatMoney(entry.amount)} · ${memberName(entry.member)}`}
              right={
                <View className="flex-row gap-1">
                  <IconButton icon={Check} label={`Xác nhận ${entry.title}`} variant="primary" size={36} onPress={() => resolve(entry.id, "entry.confirm")} />
                  <IconButton icon={X} label={`Hủy ${entry.title}`} variant="outline" size={36} onPress={() => resolve(entry.id, "entry.cancel")} />
                </View>
              }
            />
          ))}
        </ListGroup>
      )}

      <ListGroup title="Sổ quỹ">
        {settled.map((entry) => (
          <ListRow
            key={entry.id}
            title={entry.title}
            subtitle={`${entry.status === "CANCELLED" ? "Đã hủy · " : ""}${KIND_LABEL[entry.kind]} · ${memberName(entry.member)} · ${entry.date.split("-").reverse().join("/")}`}
            value={`${entry.kind === "contribution" ? "+" : "−"}${formatMoney(entry.amount)}`}
          />
        ))}
      </ListGroup>

      <ListGroup title="Lịch sử">
        {state.history.slice(0, 6).map((item) => (
          <ListRow key={item.id} title={item.text} />
        ))}
      </ListGroup>
    </View>
  );
}
