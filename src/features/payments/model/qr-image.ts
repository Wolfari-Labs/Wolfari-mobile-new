import { scanFromURLAsync } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { qrArea } from "./qr-area";

/**
 * Reads a QR code from a picture on the device (a screenshot of a bank app's "receive money" QR,
 * a photo of a printed one). The image is decoded on the device and never uploaded.
 * Returns the QR text and, when requested, image data for local text recognition.
 * Cancelling the picker returns undefined.
 */
export async function readQrFromImage(includePhoto = false): Promise<{ data: string; image?: string; qr?: number[] } | undefined> {
  let picked: ImagePicker.ImagePickerResult;
  try {
    picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsEditing: false, allowsMultipleSelection: false, base64: includePhoto });
  } catch {
    throw new Error("Không mở được thư viện ảnh. Hãy kiểm tra quyền truy cập ảnh rồi thử lại.");
  }
  if (picked.canceled || !picked.assets[0]) return undefined;
  const asset = picked.assets[0];
  const uri = asset.uri;
  let codes: { data: string; bounds?: { origin: { x: number; y: number }; size: { width: number; height: number } } }[];
  try {
    codes = await scanFromURLAsync(uri, ["qr"]);
  } catch {
    throw new Error("Không đọc được ảnh này. Hãy chọn ảnh chụp màn hình mã QR rõ nét.");
  } finally {
    if (uri.startsWith("blob:")) URL.revokeObjectURL(uri);
  }
  const code = codes.find(item => item.data?.trim());
  if (!code) throw new Error("Không tìm thấy mã QR trong ảnh. Hãy chọn ảnh có mã QR rõ, không bị cắt hay che.");
  if (includePhoto && new Set(codes.filter(item => item.data?.trim()).map(item => item.data)).size > 1)
    throw new Error("Ảnh có nhiều mã QR. Hãy cắt ảnh để chỉ còn một mã và tên chủ tài khoản.");
  const bytes = asset.base64;
  const mime = bytes?.startsWith('/9j/') ? 'jpeg' : bytes?.startsWith('iVBOR') ? 'png' : bytes?.startsWith('UklGR') ? 'webp' : undefined;
  const image = mime && bytes && bytes.length <= 16_000_000 && asset.width * asset.height <= 24_000_000
    ? `data:image/${mime};base64,${bytes}` : undefined;
  return { data: code.data, image, qr: image ? qrArea(code.bounds, asset.width, asset.height, Platform.OS) : undefined };
}

