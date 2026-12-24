import { CameraView, useCameraPermissions } from "expo-camera";
import { File } from "expo-file-system";
import { Flashlight } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { Camera, CircleAlert, ImageUp } from "@/shared/ui/brand-lucide";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button } from "@/shared/ui/button";
import { Callout } from "@/shared/ui/callout";
import { parsePaymentQr } from "../model/payment-qr";
import { readQrFromImage } from "../model/qr-image";

/** Live QR scanner with a fallback for a QR saved as a picture (`allowImage`, on by default). */
export function PaymentQrCamera({ onScan, allowImage = true, readPrintedName = false }: {
  onScan: (data: string, image?: string, qr?: number[]) => void;
  allowImage?: boolean;
  readPrintedName?: boolean;
}) {
  const { colors } = useTheme();
  // Read permissions explicitly so browser/native failures have a recoverable UI.
  const [permission, requestPermission, getPermission] = useCameraPermissions({ get: false });
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [torch, setTorch] = useState(false);
  const [picking, setPicking] = useState(false);
  const [imageError, setImageError] = useState<string>();
  const scanned = useRef(false);
  const accepting = useRef(false);
  const mounted = useRef(false);
  const camera = useRef<CameraView>(null);

  useEffect(() => {
    mounted.current = true;
    let revision = 0;
    const refresh = async () => {
      const request = ++revision;
      try {
        await getPermission();
        if (mounted.current && request === revision && AppState.currentState === "active") {
          accepting.current = true;
          setActive(true);
        }
      } catch {
        if (mounted.current && request === revision) setError("Không đọc được quyền camera. Bạn có thể thử cấp quyền hoặc chọn ảnh QR trong máy.");
      }
    };
    void refresh();
    const subscription = AppState.addEventListener("change", (state) => {
      accepting.current = false;
      setActive(false);
      setTorch(false);
      if (state === "active") void refresh();
      else revision++;
    });
    return () => {
      mounted.current = false;
      accepting.current = false;
      revision++;
      subscription.remove();
    };
  }, [getPermission]);

  const allowCamera = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await requestPermission();
      if (mounted.current && AppState.currentState === "active") {
        accepting.current = true;
        setActive(true);
      }
    } catch {
      setError("Không thể xin quyền camera. Hãy kiểm tra cài đặt hoặc chọn ảnh QR trong máy.");
    } finally {
      setBusy(false);
    }
  };
  const scan = useCallback(async ({ data }: { data: string }) => {
    // A synchronous lock keeps repeated camera frames from accepting two payments.
    if (!mounted.current || !accepting.current || scanned.current || AppState.currentState !== "active") return;
    scanned.current = true;
    accepting.current = false;
    let image: string | undefined;
    const result = readPrintedName && parsePaymentQr(data);
    if (result && result.ok && !result.payment.recipientLabel?.trim()) {
      try {
        const photo = await camera.current?.takePictureAsync({ base64: true, quality: 0.5, shutterSound: false });
        if (photo?.base64 && photo.base64.length <= 16_000_000 && photo.width * photo.height <= 24_000_000)
          image = photo.base64.startsWith("data:image/") ? photo.base64 : `data:image/jpeg;base64,${photo.base64}`;
        if (photo?.uri.startsWith("file://")) new File(photo.uri).delete();
      } catch { /* The VietQR still reads when its surrounding photo is unavailable. */ }
    }
    if (mounted.current) { setTorch(false); onScan(data, image); }
  }, [onScan, readPrintedName]);

  const pickImage = async () => {
    if (picking) return;
    setPicking(true);
    setImageError(undefined);
    try {
      const photo = await readQrFromImage(readPrintedName);
      if (!photo || !mounted.current || scanned.current) return;
      scanned.current = true;
      accepting.current = false;
      setTorch(false);
      onScan(photo.data, photo.image, photo.qr);
    } catch (cause) {
      if (mounted.current) setImageError(cause instanceof Error ? cause.message : "Không đọc được ảnh QR.");
    } finally {
      if (mounted.current) setPicking(false);
    }
  };

  return (
    <View className="gap-3">
      {error && <Callout icon={CircleAlert} tone="danger" live>{error}</Callout>}
      {!permission && !error && <ActivityIndicator accessibilityLabel="Đang kiểm tra quyền camera" color={colors.primary} />}
      {!permission?.granted ? (
        <View className="items-center gap-2.5 rounded-card bg-surface-muted p-5">
          <View className="mb-1 h-16 w-16 items-center justify-center rounded-[20px] bg-primary">
            <Camera size={28} color={colors.primaryForeground} />
          </View>
          <Text className="font-sans-bold text-[17px] text-ink">Quét mã bằng camera</Text>
          <Text className="text-center font-sans text-[13px] leading-[19px] text-muted-foreground">
            {readPrintedName ? "Đưa cả mã QR và tên chủ tài khoản vào khung để Wolfari đọc ngay trên máy." : "Wolfari chỉ đọc mã QR trên máy, không chụp, lưu ảnh hay ghi âm."}
          </Text>
          {Platform.OS === "web" && (
            <Text className="text-center font-sans text-[13px] leading-[19px] text-muted-foreground">
              Camera trình duyệt cần HTTPS hoặc localhost. Nếu đã chặn, hãy cho phép camera trong cài đặt trang web.
            </Text>
          )}
          {permission?.canAskAgain === false && Platform.OS !== "web" ? (
            <Button label="Mở cài đặt camera" size="md" onPress={() => void Linking.openSettings().catch(() => setError("Không mở được cài đặt. Hãy vào Cài đặt thiết bị → Wolfari → Camera."))} />
          ) : (
            <Button label="Cho phép camera" size="md" loading={busy} onPress={() => void allowCamera()} />
          )}
        </View>
      ) : error ? (
        <Button
          label="Thử lại camera"
          size="md"
          onPress={() => {
            setError(undefined);
            setTorch(false);
            accepting.current = active && AppState.currentState === "active";
          }}
        />
      ) : active ? (
        <View style={styles.preview}>
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing="back"
            autofocus="on"
            enableTorch={torch}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={scan}
            onMountError={() => {
              accepting.current = false;
              setTorch(false);
              setError("Không mở được camera. Hãy đóng ứng dụng đang dùng camera, kiểm tra quyền rồi thử lại.");
            }}
          />
          <ScanFrame />
          <View pointerEvents="none" style={styles.caption}>
            <Text style={styles.captionText}>{readPrintedName ? "Giữ cả mã QR và tên trong khung" : "Đưa mã VietQR vào giữa khung"}</Text>
          </View>
          {Platform.OS !== "web" && (
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel="Đèn pin"
              accessibilityState={{ checked: torch }}
              onPress={() => setTorch((value) => !value)}
              style={[styles.torch, torch && { backgroundColor: colors.sun }]}
            >
              <Flashlight size={22} color={torch ? "#1b1f24" : "#ffffff"} />
            </Pressable>
          )}
        </View>
      ) : (
        <View style={[styles.preview, { backgroundColor: "#24313a" }]}>
          <Text style={styles.captionText}>Camera đang tạm dừng</Text>
        </View>
      )}
      {imageError && <Callout icon={CircleAlert} tone="danger" live>{imageError}</Callout>}
      {allowImage && <Button label="Chọn ảnh QR có sẵn trong máy" icon={ImageUp} size="md" variant="outline" loading={picking} onPress={() => void pickImage()} />}
    </View>
  );
}

/** Four corner brackets and, unless Reduce Motion is on, one slow scan line. */
function ScanFrame() {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const line = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    line.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(line);
  }, [line, reduceMotion]);
  const lineStyle = useAnimatedStyle(() => ({ top: `${6 + line.get() * 88}%` }));
  return (
    <View pointerEvents="none" style={styles.frame}>
      {(["tl", "tr", "bl", "br"] as const).map((corner) => <View key={corner} style={[styles.corner, styles[corner]]} />)}
      {!reduceMotion && <Animated.View style={[styles.line, { backgroundColor: colors.sun }, lineStyle]} />}
    </View>
  );
}

const C = 34, B = 4;
const styles = StyleSheet.create({
  preview: { width: "100%", aspectRatio: 0.86, maxHeight: 440, backgroundColor: "#0b1a20", borderRadius: 24, borderCurve: "continuous", overflow: "hidden", alignItems: "center", justifyContent: "center" },
  frame: { width: "70%", aspectRatio: 1, marginBottom: 28 },
  corner: { position: "absolute", width: C, height: C, borderColor: "#ffffff" },
  tl: { top: 0, left: 0, borderTopWidth: B, borderLeftWidth: B, borderTopLeftRadius: 18 },
  tr: { top: 0, right: 0, borderTopWidth: B, borderRightWidth: B, borderTopRightRadius: 18 },
  bl: { bottom: 0, left: 0, borderBottomWidth: B, borderLeftWidth: B, borderBottomLeftRadius: 18 },
  br: { bottom: 0, right: 0, borderBottomWidth: B, borderRightWidth: B, borderBottomRightRadius: 18 },
  line: { position: "absolute", left: "8%", right: "8%", height: 3, borderRadius: 2 },
  caption: { position: "absolute", bottom: 18, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.55)" },
  captionText: { fontFamily: "BeVietnamPro_700Bold", fontSize: 13, lineHeight: 18, color: "#ffffff" },
  torch: { position: "absolute", top: 14, right: 14, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.5)" },
});
