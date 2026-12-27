import { fileKind, type SavedFile } from "./saved-files-model";

/** In a browser the download itself is the copy; the app keeps none. */
export const KEEPS_FILES = false;

export async function listSavedFiles(_userId: string, _tripId: string): Promise<SavedFile[]> {
  return [];
}

export async function saveFile(_userId: string, _tripId: string, name: string, content: Uint8Array | Blob): Promise<SavedFile> {
  const blob = content instanceof Blob ? content : new Blob([content as Uint8Array<ArrayBuffer>], { type: fileKind(name)?.type });
  return { uri: URL.createObjectURL(blob), name, createdAt: Date.now(), size: blob.size };
}

export async function shareSavedFile(file: SavedFile) {
  const anchor = document.createElement("a");
  anchor.href = file.uri;
  anchor.download = file.name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(file.uri), 60_000);
}

export async function removeSavedFile(_file: SavedFile) {}
