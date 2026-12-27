import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { Check, X } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";

import { Camera, CircleAlert, Info } from "@/shared/ui/brand-lucide";
import type { PaymentQr } from "@/features/payments/model/payment-qr";
import { errorMessage } from "@/shared/api/errors";
import { useApi } from "@/shared/api/use-api";
import type { OperationCommand } from "@/shared/operations/controller";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button } from "@/shared/ui/button";
import { Callout } from "@/shared/ui/callout";
import { cn } from "@/shared/ui/cn";
import { DateTimeField } from "@/shared/ui/date-time/field";
import { TextField } from "@/shared/ui/field";
import { MONEY_PRESETS, MoneyField } from "@/shared/ui/money-field";
import { Sheet } from "@/shared/ui/sheet";
import type { FinanceFormSpec, FormValues, SummaryRow } from "../form-spec";
import { money } from "../model";
import { BankInline, BankPicker } from "./bank-picker";
import { ExpenseForm } from "./expense-form";
import { QrFill } from "./qr-fill";
import { InfoCard, ReceiptPick } from "./sheet-parts";

function moneyPreview(raw?: string): string | undefined {
  const clean = raw?.trim() ?? "";
  if (!/^\d{1,19}$/.test(clean)) return undefined;
  return money(clean.replace(/^0+/, "") || "0");
}

/** Drops hints in brackets ("Số tiền (VND)" → "Số tiền") for the review card. */
const shortLabel = (label: string) => label.replace(/\s*\(.*\)\s*$/, "") || label;
const initialOf = (label: string) => (label.trim().split(/\s+/).pop()?.[0] ?? "?").toUpperCase();

/**
 * Renders a declarative finance form (see form-spec): fields, then a review card, then the write.
 * A spec with `expense` opens the full-screen expense entry instead.
 */
export function FinanceForm({ spec, busy, onSubmit, onClose }: {
  spec: FinanceFormSpec;
  busy: boolean;
  onSubmit: (command: OperationCommand) => Promise<boolean>;
  onClose(): void;
}) {
  const { colors } = useTheme();
  const api = useApi();
  const [values, setValues] = useState<FormValues>(spec.initial ?? {});
  const [error, setError] = useState<string>();
  const [prepared, setPrepared] = useState<OperationCommand>();
  const [working, setWorking] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [filled, setFilled] = useState<"qr" | "photo">();
  /** The holder's name is still being read from the picture; the rest of the form is usable. */
  const [naming, setNaming] = useState(false);
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset>();
  const assetRef = useRef<ImagePicker.ImagePickerAsset | undefined>(undefined);
  const active = useRef(true), lock = useRef(false), uploaded = useRef<string | undefined>(undefined);
  const disabled = busy || working;
  const review = spec.review ?? !!spec.fields?.length;
  // The QR reader sits right above the bank fields it fills.
  const scanAt = spec.scan ? (spec.fields ?? []).findIndex((field) => field.key === "bank_code") : -2;
  const fillFromQr = useCallback((payment: PaymentQr) => {
    try {
      const next = spec.scan!.fill(payment);
      setValues((current) => ({ ...current, account_name: "", ...next }));
      setFilled("qr");
      setError(undefined);
    } catch (cause) { return errorMessage(cause); }
  }, [spec.scan]);
  const latest = useRef(values);
  useEffect(() => { latest.current = values; }, [values]);
  // Never over a name typed meanwhile, or for an account that was replaced.
  const fillName = useCallback((name: string, account: string) => {
    if (latest.current.account_number !== account || latest.current.account_name?.trim()) return;
    setValues((current) => ({ ...current, account_name: name }));
    setFilled("photo");
  }, []);
  const scanBlock = spec.scan && (
    <QrFill
      disabled={disabled}
      onBusy={setScanning}
      onRead={fillFromQr}
      onName={fillName}
      onNaming={setNaming}
      result={filled && (
        <>
          <InfoCard rows={[
            { label: "Ngân hàng", value: <BankInline value={values.bank_code ?? ""} /> },
            { label: "Số tài khoản", value: values.account_number ?? "" },
          ]} />
          <Button
            label="Nhập tài khoản khác"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onPress={() => {
              setFilled(undefined);
              setError(undefined);
              setValues((current) => ({ ...current, bank_code: "", account_number: "", account_name: "" }));
            }}
          />
        </>
      )}
    />
  );
  const release = (asset?: ImagePicker.ImagePickerAsset) => {
    if (Platform.OS === "web" && asset?.uri.startsWith("blob:")) URL.revokeObjectURL(asset.uri);
  };
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; release(assetRef.current); };
  }, []);
  const set = (key: string, value: string) => setValues((current) => ({
    ...current,
    ...((key === "account_number" || key === "bank_code") && value !== current[key] ? { account_name: "" } : {}),
    [key]: value,
  }));
  async function choose() {
    if (lock.current || disabled) return;
    lock.current = true; setWorking(true); setError(undefined);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsEditing: false });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!active.current) { release(asset); return; }
      if (!asset.mimeType || !["image/jpeg", "image/png"].includes(asset.mimeType) || (asset.fileSize ?? asset.file?.size ?? 0) > 10 * 1024 * 1024 || asset.width * asset.height > 10_000_000) {
        release(asset);
        throw new Error("Chọn JPEG/PNG tối đa 10 MiB và 10 triệu pixel. Máy chủ sẽ kiểm tra lại nội dung ảnh.");
      }
      release(assetRef.current); assetRef.current = asset; uploaded.current = undefined; setPhoto(asset);
    } catch (cause) { if (active.current) setError(errorMessage(cause)); }
    finally { lock.current = false; if (active.current) setWorking(false); }
  }
  async function prepare() {
    if (lock.current || disabled) return;
    lock.current = true; setWorking(true); setError(undefined);
    try {
      // Validate every business field before uploading a temporary private file.
      const command = spec.build(values);
      if (photo && spec.receipt) {
        if (!uploaded.current) {
          const form = new FormData();
          if (Platform.OS === "web") {
            if (!photo.file) throw new Error("Không đọc được ảnh. Hãy chọn lại.");
            form.append("file", photo.file);
          } else form.append("file", { uri: photo.uri, type: photo.mimeType, name: photo.mimeType === "image/png" ? "receipt.png" : "receipt.jpg" } as unknown as Blob);
          uploaded.current = (await api.finance.uploadReceipt(spec.receipt.fundId, form)).object_key;
        }
        command.body[spec.receipt.field] = uploaded.current;
      }
      if (active.current) {
        if (!review) {
          if (await onSubmit({ ...command, title: spec.title }) && active.current) onClose();
        } else setPrepared({ ...command, title: spec.title });
      }
    } catch (cause) { if (active.current) setError(errorMessage(cause)); }
    finally { lock.current = false; if (active.current) setWorking(false); }
  }
  async function submit() {
    if (!prepared || lock.current || disabled) return;
    lock.current = true; setWorking(true);
    try { if (await onSubmit(prepared)) onClose(); }
    finally { lock.current = false; if (active.current) setWorking(false); }
  }
  const removePhoto = () => { release(assetRef.current); assetRef.current = undefined; uploaded.current = undefined; setPhoto(undefined); };
  const close = () => { if (!disabled) onClose(); };

  if (spec.expense)
    return (
      <ExpenseForm
        title={spec.title}
        values={values}
        set={set}
        available={spec.expense.available}
        recorder={spec.expense.recorder}
        error={error}
        disabled={disabled}
        photo={photo?.uri}
        onChoosePhoto={() => void choose()}
        onRemovePhoto={removePhoto}
        onSubmit={() => void prepare()}
        onClose={close}
      />
    );

  const reviewRows: SummaryRow[] = prepared
    ? (spec.fields ?? []).flatMap((field) => {
        const raw = values[field.key] ?? "";
        const value = field.options
          ? field.options.filter((option) => raw.split(",").includes(option.value)).map((option) => option.label).join(" · ")
          : field.money ? moneyPreview(raw) ?? raw.trim() : raw.trim();
        return value ? [{ label: shortLabel(field.label), value, bank: field.key === "bank_code", stacked: !!(field.multiline || field.multiple) }] : [];
      })
    : [];
  const summary = (rows: SummaryRow[]) => <InfoCard rows={rows.map((row) => ({ label: row.label, stacked: row.stacked, value: row.bank ? <BankInline value={row.value} /> : row.value }))} />;
  const note = (text: string) =>
    text.trim() ? (
      <View className="flex-row items-start gap-2 px-1">
        <Info size={16} color={colors.mutedForeground} />
        <Text className="flex-1 font-sans text-[13px] leading-[19px] text-muted-foreground">{text}</Text>
      </View>
    ) : null;
  const variant = spec.destructive ? "danger" : "primary";

  return (
    <Sheet
      open
      title={prepared ? "Kiểm tra lại" : spec.title}
      onClose={close}
      footer={
        prepared ? (
          <>
            <Button label="Xác nhận thực hiện" variant={variant} loading={disabled} onPress={() => void submit()} />
            <Button label="Quay lại chỉnh sửa" size="md" variant="ghost" disabled={disabled} onPress={() => setPrepared(undefined)} />
          </>
        ) : (
          <Button label={review ? "Tiếp tục" : spec.submitLabel ?? spec.title} variant={variant} loading={disabled} disabled={scanning} onPress={() => void prepare()} />
        )
      }
    >
      {prepared ? (
        <>
          {summary(reviewRows)}
          {note(spec.description)}
        </>
      ) : !review && spec.summary ? (
        <>
          {summary(spec.summary)}
          {note(spec.description)}
        </>
      ) : (
        !!spec.description && <Text className="font-sans text-[15px] leading-[22px] text-muted-foreground">{spec.description}</Text>
      )}
      {error && <Callout icon={CircleAlert} tone="danger" live>{error}</Callout>}
      {!prepared && scanAt < 0 && scanBlock}
      {!prepared &&
        spec.fields?.map((field, index) => filled && field.key === "account_number" ? null : (
          <View key={field.key} className="gap-3">
            {index === scanAt && scanBlock}
            {field.options ? (
              <View className="gap-2" accessibilityRole={field.multiple ? undefined : "radiogroup"}>
                <Text className="font-sans-semibold text-[14px] text-foreground">{field.label}</Text>
                {!field.options.length && (
                  <Callout tone="warning">Chưa có lựa chọn hợp lệ. Kiểm tra thành viên hoặc xác nhận tài khoản nhận trước.</Callout>
                )}
                {field.options.map((option) => {
                  const selected = (values[field.key] ?? "").split(",").includes(option.value);
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole={field.multiple ? "checkbox" : "radio"}
                      accessibilityLabel={`${field.label}: ${option.label}`}
                      accessibilityState={{ checked: selected, disabled }}
                      disabled={disabled}
                      onPress={() => {
                        const current = (values[field.key] ?? "").split(",").filter(Boolean);
                        set(field.key, field.multiple ? (selected ? current.filter((value) => value !== option.value) : [...current, option.value]).join(",") : option.value);
                      }}
                      className={cn("min-h-14 flex-row items-center gap-3 rounded-[16px] border px-3 py-2.5 active:opacity-70", selected ? "border-primary bg-primary-soft" : "border-border bg-surface")}
                    >
                      <View className={cn("h-9 w-9 items-center justify-center rounded-full", selected ? "bg-primary" : "bg-surface-muted")}>
                        <Text className={cn("font-sans-bold text-[14px]", selected ? "text-white" : "text-primary")}>{initialOf(option.label)}</Text>
                      </View>
                      <Text numberOfLines={2} className="flex-1 font-sans-medium text-[15px] text-foreground">{option.label}</Text>
                      <View className={cn("h-6 w-6 items-center justify-center border-2", field.multiple ? "rounded-[7px]" : "rounded-full", selected ? "border-primary bg-primary" : "border-input")}>
                        {selected && <Check size={14} color={colors.primaryForeground} strokeWidth={3} />}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : field.key === "bank_code" ? (
              filled ? null : <BankPicker value={values[field.key] ?? ""} onChange={(value) => set(field.key, value)} disabled={disabled || scanning} />
            ) : field.mode ? (
              <DateTimeField mode={field.mode} label={field.label} value={values[field.key] ?? ""} onChange={(value) => set(field.key, value)} disabled={disabled} />
            ) : field.money ? (
              <MoneyField label={field.label} value={values[field.key] ?? ""} onChangeText={(value) => set(field.key, value)} maxDigits={field.max ?? 19} editable={!disabled} presets={MONEY_PRESETS} />
            ) : (
              <View className="gap-1.5">
                <TextField
                  label={field.label}
                  value={values[field.key] ?? ""}
                  onChangeText={(value) => set(field.key, field.numeric ? value.replace(/\D/g, "") : value)}
                  keyboardType={field.numeric ? "phone-pad" : "default"}
                  autoCapitalize="none"
                  maxLength={field.max ?? 1024}
                  multiline={field.multiline}
                  editable={!disabled && !(scanning && ["account_number", "account_name"].includes(field.key))}
                />
                {field.key === "account_name" && filled && (!values.account_name || filled === "photo") && (
                  <Text accessibilityLiveRegion="polite" className="px-1 font-sans text-[12px] text-muted-foreground">
                    {!values.account_name && naming ? "Đang đọc tên trên ảnh… Bạn cũng có thể tự nhập." : !values.account_name ? "Chưa đọc được tên. Nhập tên như trong app ngân hàng." : "Tên gợi ý từ chữ trên ảnh, hãy kiểm tra lại."}
                  </Text>
                )}
              </View>
            )}
          </View>
        ))}
      {photo && (
        <Image source={{ uri: photo.uri }} style={{ width: "100%", height: 180, borderRadius: 16 }} contentFit="cover" cachePolicy="none" accessibilityLabel="Ảnh chứng từ đã chọn" />
      )}
      {!prepared && spec.receipt && (
        photo ? (
          <View className="flex-row flex-wrap gap-2">
            <Button label="Đổi ảnh chứng từ" icon={Camera} size="sm" variant="outline" disabled={disabled} onPress={() => void choose()} />
            <Button label="Bỏ ảnh đã chọn" icon={X} size="sm" variant="ghost" disabled={disabled} onPress={removePhoto} />
          </View>
        ) : (
          <ReceiptPick disabled={disabled} onPress={() => void choose()} />
        )
      )}
    </Sheet>
  );
}
