import { type LucideIcon } from "lucide-react-native";

import { BedDouble, CarFront, Ticket, Utensils, Wallet } from "@/shared/ui/brand-lucide";
import type { Tone } from "@/shared/ui/badge";
import { expenseBadge } from "../expense-categories";
import { statusLabels } from "../model";

/** Badge tone for every finance status the server returns. */
const STATUS_TONE: Record<string, Tone> = {
  OPEN: "primary", CLOSING: "warning", CLOSED: "neutral",
  PENDING: "warning", TRANSFER_REPORTED: "info", CONFIRMED: "success", WAIVED: "neutral",
  CANCELLED: "neutral", REVERSED: "info", DRAFT: "neutral", SUBMITTED: "warning", REJECTED: "danger",
  HOLDER_REPORTED: "info", PENDING_CONFIRMATIONS: "warning", COMPLETED: "success",
};

/** Shorter labels for list rows; the long ones stay in statusLabels for sheets. */
const SHORT: Record<string, string> = {
  PENDING: "Chưa góp", TRANSFER_REPORTED: "Đã báo chuyển", CONFIRMED: "Đã xác nhận", DRAFT: "Nháp",
  SUBMITTED: "Chờ duyệt", HOLDER_REPORTED: "Đã báo hoàn",
};

export function statusLook(status: string, short = true): { label: string; tone: Tone } {
  return { label: (short && SHORT[status]) || statusLabels[status] || status, tone: STATUS_TONE[status] ?? "neutral" };
}

const ICONS: Record<ReturnType<typeof expenseBadge>["icon"], [LucideIcon, Tone]> = {
  car: [CarFront, "info"],
  bag: [BedDouble, "primary"],
  cup: [Utensils, "accent"],
  ticket: [Ticket, "sun"],
  wallet: [Wallet, "success"],
};

/** Icon and tone for an expense category (free-text categories fall back by keyword). */
export function categoryLook(category: string | null, title = ""): { icon: LucideIcon; tone: Tone; label: string } {
  const [icon, tone] = ICONS[expenseBadge(category, title).icon];
  return { icon, tone, label: category?.trim() || "Khác" };
}
