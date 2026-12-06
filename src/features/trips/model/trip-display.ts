import type { Lifecycle, Trip } from "../types";
import { dateKey, lastTripDay } from "../utils.ts";
import { tripFacts } from "./trip-facts.ts";

type Dated = Pick<Trip, "start_at" | "end_at" | "timezone">;

/** Status wording and badge tone, as on web-new trip cards. */
export const statusLook: Record<Lifecycle, { label: string; tone: "primary" | "accent" | "neutral" }> = {
  UPCOMING: { label: "Sắp tới", tone: "primary" },
  ONGOING: { label: "Đang diễn ra", tone: "accent" },
  COMPLETED: { label: "Đã đi xong", tone: "neutral" },
  ARCHIVED: { label: "Lưu trữ", tone: "neutral" },
};

const dayNumber = (key: string) => Date.parse(`${key}T12:00:00Z`) / 86_400_000;
const dm = (key: string) => {
  const [, month, day] = key.split("-").map(Number);
  return { day, month };
};

/** Trip-local first and last calendar day (YYYY-MM-DD). */
export function tripSpan(trip: Dated) {
  const first = dateKey(trip.start_at, trip.timezone);
  const last = lastTripDay(trip);
  return { first, last, days: Math.round(dayNumber(last) - dayNumber(first)) + 1 };
}

/** "12 – 15/12", "30/1 – 3/2", or "12/12" for a one-day trip. */
export function shortRange(trip: Dated) {
  const { first, last } = tripSpan(trip);
  const a = dm(first);
  const b = dm(last);
  if (first === last) return `${a.day}/${a.month}`;
  if (a.month === b.month && first.slice(0, 4) === last.slice(0, 4)) return `${a.day} – ${b.day}/${b.month}`;
  return `${a.day}/${a.month} – ${b.day}/${b.month}`;
}

/** "12 → 15" and "Tháng 12, 2026" for the spotlight ticket. */
export function ticketDates(trip: Dated) {
  const { first, last } = tripSpan(trip);
  const a = dm(first);
  const b = dm(last);
  const sameMonth = a.month === b.month && first.slice(0, 4) === last.slice(0, 4);
  return {
    range: first === last ? `${a.day}` : sameMonth ? `${a.day} → ${b.day}` : `${a.day}/${a.month} → ${b.day}/${b.month}`,
    month: sameMonth ? `Tháng ${a.month}, ${first.slice(0, 4)}` : `${first.slice(0, 4)}`,
  };
}

export type Countdown = { kind: "upcoming"; days: number } | { kind: "ongoing"; day: number; total: number } | { kind: "done" };

/** Days until departure, or which day of the trip it is, in the trip's own timezone. */
export function countdown(trip: Dated & Pick<Trip, "lifecycle">, now = new Date()): Countdown {
  const { first, days } = tripSpan(trip);
  const today = dateKey(now.toISOString(), trip.timezone);
  const offset = Math.round(dayNumber(today) - dayNumber(first));
  if (trip.lifecycle === "UPCOMING") return { kind: "upcoming", days: Math.max(0, -offset) };
  if (trip.lifecycle === "ONGOING") return { kind: "ongoing", day: Math.min(days, Math.max(1, offset + 1)), total: days };
  return { kind: "done" };
}

export function countdownLabel(value: Countdown): string | undefined {
  if (value.kind === "upcoming") return value.days === 0 ? "Khởi hành hôm nay" : value.days === 1 ? "Khởi hành ngày mai" : `Còn ${value.days} ngày`;
  if (value.kind === "ongoing") return `Ngày ${value.day}/${value.total}`;
  return undefined;
}

const toNumber = (amount: string | number | null | undefined) => {
  const value = typeof amount === "number" ? amount : Number(amount ?? Number.NaN);
  return Number.isFinite(value) ? value : undefined;
};

/** "12.500.000 ₫" */
export function money(amount: string | number) {
  return `${new Intl.NumberFormat("vi-VN").format(toNumber(amount) ?? 0)} ₫`;
}

/** Compact VND as on cards: "950 k", "9,6 tr", "1,2 tỷ". */
export function moneyShort(amount: string | number) {
  const value = toNumber(amount) ?? 0;
  const one = (n: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(n);
  if (Math.abs(value) >= 1e9) return `${one(value / 1e9)} tỷ`;
  if (Math.abs(value) >= 1e6) return `${one(value / 1e6)} tr`;
  if (Math.abs(value) >= 1e3) return `${Math.round(value / 1e3)} k`;
  return new Intl.NumberFormat("vi-VN").format(value);
}

/** Sum of the planned budgets that are set; undefined when none is. */
export function budgetTotal(trips: Pick<Trip, "budget_amount">[]) {
  const values = trips.map((trip) => toNumber(trip.budget_amount)).filter((v): v is number => v !== undefined);
  return values.length ? values.reduce((a, b) => a + b, 0) : undefined;
}

export function destinationOf(trip: Pick<Trip, "description">) {
  return tripFacts(trip.description).destination;
}

const PLACES = [
  ["dalat", /da lat|lam dong/],
  ["hoian", /hoi an|quang nam/],
  ["danang", /da nang|ba na/],
  ["halong", /ha long|quang ninh|cat ba/],
  ["hagiang", /ha giang|cao bang|sapa|sa pa/],
  ["ninhbinh", /ninh binh|trang an|tam coc/],
  ["hue", /\bhue\b/],
  ["phuquoc", /phu quoc|kien giang|con dao|nha trang|quy nhon|mui ne|phan thiet/],
  ["hanoi", /ha noi|hanoi/],
] as const;
const FALLBACKS = ["dalatStreet", "hoianStreet", "friends", "danang", "ninhbinh"] as const;
export type CoverPhoto = (typeof PLACES)[number][0] | (typeof FALLBACKS)[number];

const plain = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase();

/** Stock photo for a trip without a cover: matched on name/destination, else a stable pick by id. */
export function coverPhoto(trip: Pick<Trip, "id" | "name" | "description">): CoverPhoto {
  const text = plain(`${trip.name} ${destinationOf(trip) ?? ""}`);
  const match = PLACES.find(([, pattern]) => pattern.test(text));
  if (match) return match[0];
  let hash = 0;
  for (const ch of trip.id) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return FALLBACKS[Math.abs(hash) % FALLBACKS.length];
}

/** The trip that matters now: the one under way, else the next to depart. */
export function currentTrip<T extends Pick<Trip, "lifecycle" | "start_at" | "id">>(trips: T[]): T | undefined {
  const ongoing = trips.find((trip) => trip.lifecycle === "ONGOING");
  if (ongoing) return ongoing;
  return trips
    .filter((trip) => trip.lifecycle === "UPCOMING")
    .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at) || a.id.localeCompare(b.id))[0];
}

export function greeting(now = new Date()) {
  const hour = now.getHours();
  return hour < 11 ? "Chào buổi sáng" : hour < 14 ? "Chào buổi trưa" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";
}
