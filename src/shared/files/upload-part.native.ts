import { File } from "expo-file-system";
import type { ImagePickerAsset } from "expo-image-picker";

// Expo fetch reads bytes from File. A plain URI descriptor has no bytes() method.
export function pickedImageForm(asset: ImagePickerAsset): FormData {
  const file = new File(asset.uri);
  if (!file.exists || !file.size) throw new Error("Không đọc được ảnh đã chọn. Hãy chọn lại.");
  const body = new FormData();
  body.append("file", file);
  return body;
}

export async function withImageForm<T>(blob: Blob, send: (body: FormData) => Promise<T>): Promise<T> {
  const body = new FormData();
  body.append("file", blob, blob.type === "image/png" ? "image.png" : "image.jpg");
  return send(body);
}
