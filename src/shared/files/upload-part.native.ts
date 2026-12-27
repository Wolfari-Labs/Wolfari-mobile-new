import { File, Paths } from "expo-file-system";
import { randomUUID } from "../operations/operation-id";
import { blobDataUrl } from "./private-file-model";

/** Runs `send` with a form holding a downloaded image; React Native uploads files by local address. */
export async function withImageForm<T>(blob: Blob, send: (body: FormData) => Promise<T>): Promise<T> {
  const type = blob.type === "image/png" ? "image/png" : "image/jpeg";
  const file = new File(Paths.cache, `wolfari-copy-${randomUUID()}.${type === "image/png" ? "png" : "jpg"}`);
  try {
    const data = await blobDataUrl(blob);
    await file.write(data.slice(data.indexOf(",") + 1), { encoding: "base64" });
    const body = new FormData();
    body.append("file", { uri: file.uri, type, name: file.name } as unknown as Blob);
    return await send(body);
  } finally {
    try { await file.delete(); } catch { /* The OS clears its cache itself. */ }
  }
}
