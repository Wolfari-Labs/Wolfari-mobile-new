import type { ImagePickerAsset } from "expo-image-picker";

export function pickedImageForm(asset: ImagePickerAsset): FormData {
  if (!asset.file) throw new Error("Không đọc được ảnh đã chọn. Hãy chọn lại.");
  const body = new FormData();
  body.append("file", asset.file);
  return body;
}

/** Runs `send` with a form holding a downloaded image. */
export async function withImageForm<T>(blob: Blob, send: (body: FormData) => Promise<T>): Promise<T> {
  const body = new FormData();
  body.append("file", blob, blob.type === "image/png" ? "image.png" : "image.jpg");
  return send(body);
}
