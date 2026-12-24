import { Image } from "expo-image";
import { Check } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { Search } from "@/shared/ui/brand-lucide";
import { useTheme } from "@/shared/theme/theme-provider";
import { TextField } from "@/shared/ui/field";
import { cn } from "@/shared/ui/cn";
import { bankDisplayName } from "../bank-names";
import { resolveVietQrBank, VIETQR_BANKS } from "../vietqr-banks";

const popular = ["VCB", "TCB", "MB", "ACB", "BIDV", "ICB", "VPB", "TPB", "STB", "VIB"];
const searchable = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/gi, "d").toLowerCase();
const banks = VIETQR_BANKS.filter((bank) => !["momo", "MVAS", "ZALOPAY"].includes(bank.code)).sort((a, b) => {
  const first = popular.indexOf(a.code), second = popular.indexOf(b.code);
  return (first < 0 ? 100 : first) - (second < 0 ? 100 : second) || bankDisplayName(a.code).localeCompare(bankDisplayName(b.code), "vi");
});

const logoFile: Record<string, string> = { STB: "SACOMBANK", CBB: "VCBNeo", LPB: "LPBANK", PVDB: "PVCB%20Pay", KBHN: "KB", KBHCM: "KB" };
const compactNames: Record<string, string> = { TIMO: "Timo", CAKE: "CAKE", VCCB: "BVBank", Ubank: "Ubank", KBHN: "KB Hà Nội", KBHCM: "KB TP.HCM" };
export const bankShortName = (code: string) => compactNames[code] ?? bankDisplayName(code).split(" · ")[0]!;
const logoOf = (code: string) => `https://cdn.vietqr.io/img/${logoFile[code] ?? code}.png`;

/** Logo + short name, for review summaries. */
export function BankInline({ value }: { value: string }) {
  const bank = resolveVietQrBank(value);
  if (!bank) return <Text className="font-sans-bold text-[15px] text-ink">{value || "Để trống"}</Text>;
  return (
    <View className="flex-row items-center gap-2">
      <Image source={{ uri: logoOf(bank.code) }} style={{ width: 40, height: 22 }} contentFit="contain" accessible={false} />
      <Text className="font-sans-bold text-[15px] text-ink">{bankShortName(bank.code)}</Text>
    </View>
  );
}

function BankRow({ code, selected, disabled, onPress }: { code: string; selected: boolean; disabled?: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={bankShortName(code)}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled || !onPress}
      onPress={onPress}
      className={cn("min-h-12 flex-row items-center gap-3 rounded-[14px] border px-3 active:opacity-70", selected ? "border-primary bg-primary-soft" : "border-border bg-surface")}
    >
      <Image source={{ uri: logoOf(code) }} style={{ width: 52, height: 30 }} contentFit="contain" accessible={false} />
      <Text className="flex-1 font-sans-semibold text-[15px] text-foreground">{bankShortName(code)}</Text>
      {selected && <Check size={18} color={colors.primary} strokeWidth={2.6} />}
    </Pressable>
  );
}

export function BankPicker({ value, onChange, disabled, fromQr = false }: { value: string; onChange(value: string): void; disabled: boolean; fromQr?: boolean }) {
  const [query, setQuery] = useState("");
  const selected = resolveVietQrBank(value);
  const results = banks.filter((bank) => searchable(`${bankShortName(bank.code)} ${bankDisplayName(bank.code)} ${bank.code} ${bank.bin}`).includes(searchable(query.trim())));
  // The chosen bank stays on top so it is visible without scrolling the list.
  const visible = !query.trim() && selected ? [selected, ...results.filter((bank) => bank.code !== selected.code)] : results;
  return (
    <View className="gap-2">
      <Text className="font-sans-semibold text-[14px] text-foreground">Ngân hàng nhận</Text>
      {fromQr && selected ? (
        <BankRow code={selected.code} selected />
      ) : (
        <>
          <TextField label="Tìm ngân hàng" hideLabel icon={Search} placeholder="Tìm tên hoặc mã ngân hàng" value={query} onChangeText={setQuery} editable={!disabled} autoCorrect={false} />
          {results.length ? (
            <View style={{ maxHeight: 300 }} className="overflow-hidden rounded-xl border border-border bg-surface-muted">
              <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" accessibilityRole="radiogroup" accessibilityLabel="Chọn ngân hàng nhận" contentContainerStyle={{ gap: 6, padding: 6 }}>
                {visible.map((bank) => (
                  <BankRow key={bank.code} code={bank.code} selected={selected?.code === bank.code} disabled={disabled} onPress={() => onChange(bank.code)} />
                ))}
              </ScrollView>
            </View>
          ) : (
            <Text className="font-sans text-[13px] text-muted-foreground">Không tìm thấy ngân hàng. Thử tên khác hoặc mã ngân hàng.</Text>
          )}
        </>
      )}
    </View>
  );
}
