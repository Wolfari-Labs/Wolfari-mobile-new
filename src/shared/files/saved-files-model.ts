export type SavedFile = { uri: string; name: string; createdAt: number; size: number };
/** The newest files stay; an older one leaves when a new one comes in. */
export const MAX_SAVED = 20;

const KINDS = {
  pdf: { type: "application/pdf", uti: "com.adobe.pdf" },
  xlsx: { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", uti: "org.openxmlformats.spreadsheetml.sheet" },
} as const;
export type SavedKind = keyof typeof KINDS;
export const fileKind = (name: string) => KINDS[(/\.([a-z]+)$/.exec(name)?.[1] ?? "") as SavedKind] as (typeof KINDS)[SavedKind] | undefined;

/** `wolfari-da-nang-hoi-an.xlsx`: the trip name without accents, safe on every system. */
export function planFileName(tripName: string, kind: SavedKind) {
  const slug = tripName
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return `wolfari-${slug || "ke-hoach"}.${kind}`;
}

/** The moment of saving is part of the stored name, so the list survives without an index. */
export const savedName = (name: string, createdAt: number) => `${createdAt}_${name}`;
export function savedFile(uri: string, stored: string, size: number): SavedFile | undefined {
  const match = /^(\d{13})_(wolfari-[a-z0-9-]+\.(?:pdf|xlsx))$/.exec(decodeURIComponent(stored));
  return match ? { uri, name: match[2], createdAt: Number(match[1]), size } : undefined;
}
export const surplus = (files: SavedFile[]) => [...files].sort((a, b) => b.createdAt - a.createdAt).slice(MAX_SAVED);
export const sizeLabel = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`);
