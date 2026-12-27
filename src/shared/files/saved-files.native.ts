import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { blobDataUrl } from "./private-file-model";
import { fileKind, savedFile, savedName, surplus, type SavedFile } from "./saved-files-model";

/** Files the app keeps. They live in its private document folder, one folder per person and trip. */
export const KEEPS_FILES = true;
const folder = (userId: string, tripId?: string) => new Directory(Paths.document, "wolfari-exports", userId, ...(tripId ? [tripId] : []));

function read(directory: Directory): SavedFile[] {
  if (!directory.exists) return [];
  return directory.list().flatMap((item) => {
    if (item instanceof Directory) return read(item);
    const file = savedFile(item.uri, item.name, item.size ?? 0);
    return file ? [file] : [];
  });
}

/** This person's files of one trip, newest first. */
export async function listSavedFiles(userId: string, tripId: string): Promise<SavedFile[]> {
  return read(folder(userId, tripId)).sort((a, b) => b.createdAt - a.createdAt);
}

/** Keeps a file, letting the oldest ones go, and returns it. */
export async function saveFile(userId: string, tripId: string, name: string, content: Uint8Array | Blob): Promise<SavedFile> {
  const directory = folder(userId, tripId);
  directory.create({ intermediates: true, idempotent: true });
  const createdAt = Date.now();
  const file = new File(directory, savedName(name, createdAt));
  try {
    if (content instanceof Uint8Array) await file.write(content);
    else {
      const data = await blobDataUrl(content);
      await file.write(data.slice(data.indexOf(",") + 1), { encoding: "base64" });
    }
  } catch (cause) {
    // Never leave half a file in the list.
    if (file.exists) file.delete();
    throw cause;
  }
  for (const old of surplus(read(folder(userId)))) new File(old.uri).delete();
  return { uri: file.uri, name, createdAt, size: file.size ?? 0 };
}

export async function shareSavedFile(file: SavedFile) {
  const kind = fileKind(file.name);
  if (!kind || !(await Sharing.isAvailableAsync())) throw Error("Thiết bị chưa có ứng dụng mở/chia sẻ định dạng này.");
  await Sharing.shareAsync(file.uri, { mimeType: kind.type, UTI: kind.uti, dialogTitle: file.name });
}

export async function removeSavedFile(file: SavedFile) {
  const stored = new File(file.uri);
  if (stored.exists) stored.delete();
}
