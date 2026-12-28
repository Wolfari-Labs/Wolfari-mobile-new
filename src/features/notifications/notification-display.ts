/** How an inbox item looks: an icon name and a soft tone, picked from its type. */
export type NotificationLook = { icon: "invitation" | "packing" | "price" | "fund" | "closure" | "plan" | "bell"; tone: "sun" | "accent" | "info" | "primary" };

export function notificationLook(type: string): NotificationLook {
  if (type === "TRIP_INVITATION" || type.includes("INVITATION")) return { icon: "invitation", tone: "sun" };
  if (type.includes("PACKING")) return { icon: "packing", tone: "accent" };
  if (type.startsWith("PRICE_")) return { icon: "price", tone: "info" };
  if (type.includes("CLOSURE")) return { icon: "closure", tone: "primary" };
  if (/CONTRIBUTION|TRANSFER|REFUND|FINANCE|EXPENSE|HANDOVER/.test(type)) return { icon: "fund", tone: "primary" };
  if (/PLAN|ACTIVITY|ITINERARY|REMINDER/.test(type)) return { icon: "plan", tone: "info" };
  return { icon: "bell", tone: "primary" };
}

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** "Hôm nay", "Tuần này" (last 7 days) or "Trước đó", in the device's local days. */
export function notificationGroup(value: string, now = new Date()): "Hôm nay" | "Tuần này" | "Trước đó" {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Trước đó";
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  return days <= 0 ? "Hôm nay" : days < 7 ? "Tuần này" : "Trước đó";
}

const WEEKDAYS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** "Vừa xong", "10 phút trước", "3 giờ trước", "Hôm qua", "Thứ Hai", then dd/mm/yyyy. */
export function notificationTime(value: string, now = new Date()) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days <= 0) {
    const minutes = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 60_000));
    if (minutes < 1) return "Vừa xong";
    return minutes < 60 ? `${minutes} phút trước` : `${Math.floor(minutes / 60)} giờ trước`;
  }
  if (days === 1) return "Hôm qua";
  if (days < 7) return WEEKDAYS[date.getDay()];
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
}
