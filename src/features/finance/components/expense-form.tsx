import { Image } from "expo-image";
import { X } from "lucide-react-native";
import { Keyboard, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { CircleAlert, Info, UserRound } from "@/shared/ui/brand-lucide";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button } from "@/shared/ui/button";
import { Callout } from "@/shared/ui/callout";
import { Chip } from "@/shared/ui/choice";
import { DateTimeField } from "@/shared/ui/date-time/field";
import { TextField } from "@/shared/ui/field";
import { groupMoney, moneyDigits, moneyWords } from "@/shared/ui/money-input";
import { Screen } from "@/shared/ui/screen";
import { TopBar } from "@/shared/ui/top-bar";
import { EXPENSE_CATEGORIES } from "../expense-categories";
import { money } from "../model";
import { ReceiptPick } from "./sheet-parts";

/** Full-screen expense entry (web ExpenseDialog). State, validation and upload stay in FinanceForm. */
export function ExpenseForm({ title, values, set, available, recorder, error, disabled, photo, onChoosePhoto, onRemovePhoto, onSubmit, onClose }: {
  title: string;
  values: Record<string, string>;
  set: (key: string, value: string) => void;
  available: string;
  recorder: string;
  error?: string;
  disabled: boolean;
  photo?: string;
  onChoosePhoto: () => void;
  onRemovePhoto: () => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const { reduceMotion } = useAccessibilityPreferences();
  const amount = /^\d{1,19}$/.test(values.amount ?? "") ? BigInt(values.amount) : 0n;
  const left = BigInt(available) - amount;
  const custom = values.category && !EXPENSE_CATEGORIES.some((name) => name === values.category) ? [values.category] : [];
  const words = moneyWords(values.amount ?? "");
  return (
    <Modal visible animationType={reduceMotion ? "none" : "slide"} onRequestClose={onClose} statusBarTranslucent>
      <View style={theme.vars} className="flex-1 bg-background">
        <Screen
          footer={
            <View className="flex-row gap-3">
              <Button label="Hủy" variant="outline" block={false} className="w-[110px]" disabled={disabled} onPress={onClose} />
              <Button label="Lưu khoản chi" block={false} className="flex-1" loading={disabled} onPress={() => { Keyboard.dismiss(); onSubmit(); }} />
            </View>
          }
        >
          <TopBar title={title} close onBack={onClose} />
          <View className="items-center gap-1 overflow-hidden rounded-card border border-border bg-surface px-4 pb-4 pt-5">
            <Text className="font-sans-semibold text-[13px] text-muted-foreground">Số tiền</Text>
            <View className="flex-row items-baseline justify-center gap-1">
              <TextInput
                accessibilityLabel="Số tiền (VND)"
                value={groupMoney(values.amount ?? "")}
                onChangeText={(text) => set("amount", moneyDigits(text, 19))}
                keyboardType="number-pad"
                inputMode="numeric"
                placeholder="0"
                placeholderTextColor={colors.input}
                editable={!disabled}
                maxLength={25}
                className="min-w-[60px] text-center font-sans-extrabold text-[36px] text-ink"
                style={{ fontVariant: ["tabular-nums"] }}
              />
              <Text className="font-sans-bold text-[22px] text-muted-foreground">₫</Text>
            </View>
            <Text className="min-h-[18px] font-sans-medium text-[12px] text-primary">{words ? `≈ ${words} đồng` : ""}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" className="-mx-4 mt-2 self-stretch" contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
              {[...EXPENSE_CATEGORIES, ...custom].map((name) => (
                <Chip key={name} label={name} selected={values.category === name} onPress={disabled ? undefined : () => set("category", values.category === name ? "" : name)} />
              ))}
            </ScrollView>
          </View>
          {error && <Callout icon={CircleAlert} tone="danger" live>{error}</Callout>}
          <TextField label="Nội dung chi" value={values.title ?? ""} onChangeText={(value) => set("title", value)} maxLength={200} placeholder="Ví dụ: Bữa trưa của cả nhóm" editable={!disabled} />
          <DateTimeField label="Ngày chi" value={values.date ?? ""} onChange={(value) => set("date", value)} disabled={disabled} />
          <View className="gap-1.5">
            <Text className="font-sans-semibold text-[14px] text-foreground">Người ghi nhận</Text>
            <View className="h-12 flex-row items-center gap-2 rounded-md border border-border bg-surface-muted px-3.5">
              <UserRound size={18} color={colors.mutedForeground} />
              <Text className="flex-1 font-sans text-[16px] text-foreground">{recorder}</Text>
            </View>
          </View>
          {photo ? (
            <View>
              <Image source={{ uri: photo }} style={{ width: "100%", height: 200, borderRadius: 16 }} contentFit="cover" cachePolicy="none" accessibilityLabel="Ảnh hóa đơn đã chọn" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Bỏ ảnh đã chọn"
                disabled={disabled}
                onPress={onRemovePhoto}
                className="absolute right-2 top-2 h-9 w-9 items-center justify-center rounded-full bg-black/55"
              >
                <X size={18} color="#ffffff" />
              </Pressable>
              <Button label="Đổi ảnh hóa đơn" size="sm" variant="ghost" className="mt-1" disabled={disabled} onPress={onChoosePhoto} />
            </View>
          ) : (
            <ReceiptPick title="Thêm ảnh hóa đơn" disabled={disabled} onPress={onChoosePhoto} />
          )}
          <View className={left < 0n ? "flex-row items-center gap-2.5 rounded-[14px] bg-danger-soft px-3.5 py-3" : "flex-row items-center gap-2.5 rounded-[14px] bg-primary-soft px-3.5 py-3"}>
            <Info size={18} color={left < 0n ? colors.danger : colors.primary} />
            <Text className={left < 0n ? "flex-1 font-sans-semibold text-[13px] leading-[19px] text-danger" : "flex-1 font-sans-semibold text-[13px] leading-[19px] text-primary-soft-foreground"}>
              {left < 0n
                ? `Quỹ khả dụng ${money(available)} · còn thiếu ${money(String(-left))}`
                : `Chi từ quỹ ${money(String(amount))} · khả dụng sau khi duyệt ${money(String(left))}`}
            </Text>
          </View>
          <Text className="px-1 font-sans text-[13px] leading-[19px] text-muted-foreground">
            Khoản chi được lưu nháp. Quỹ chỉ trừ tiền khi người giữ quỹ xác nhận đã chi.
          </Text>
        </Screen>
      </View>
    </Modal>
  );
}
