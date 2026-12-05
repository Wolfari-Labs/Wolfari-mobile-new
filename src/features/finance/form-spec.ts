import type { PaymentQr } from "@/features/payments/model/payment-qr";
import type { OperationCommand } from "@/shared/operations/controller";

/** Declarative description of a finance sheet: the UI renders it, `build` turns values into a command. */
export type FormValues = Record<string, string>;
export type SummaryRow = { label: string; value: string; bank?: boolean; stacked?: boolean };
export type FinanceFormSpec = {
  title: string; description: string; initial?: FormValues; destructive?: boolean;
  review?: boolean; submitLabel?: string;
  /** Key facts shown as a card above a short note, for one-tap confirmations. */
  summary?: SummaryRow[];
  /** Full-page expense entry instead of the generic sheet. */
  expense?: { available: string; recorder: string };
  fields?: { key: string; label: string; numeric?: boolean; money?: boolean; multiline?: boolean; max?: number;
    mode?: "date" | "time";
    options?: { value: string; label: string }[]; multiple?: boolean }[];
  receipt?: { fundId: string; field: "receipt_object_key" | "evidence_object_key" };
  /** Optional on-device VietQR reader that pre-fills fields; `fill` throws a user-facing message on mismatch. */
  scan?: { label: string; fill(payment: PaymentQr): FormValues };
  build(values: FormValues): OperationCommand;
};
