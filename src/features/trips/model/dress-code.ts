import type { Activity, DressCode, DressCodeInput, DressProposal } from "../types";

/** Simple garment drafts only. Complex proposals must keep every option, pairing and attachment. */
export type DressScope = DressCode["scope_type"];
export type DressCodeForm = {
  id?: string;
  version?: number;
  optionId?: string;
  garment: string;
  mode: "RECOMMENDED" | "REQUIRED";
  label: string;
  scope: DressScope;
  date: string;
  activity: string;
  description: string;
};

export const DRESS_LABEL_MAX = 100;
export const DRESS_TEXT_MAX = 10_000;
export const dressScopes: { value: DressScope; label: string }[] = [
  { value: "TRIP", label: "Cả chuyến" },
  { value: "DAY", label: "Theo ngày" },
  { value: "ACTIVITY", label: "Hoạt động" },
];

export function simpleGarment(proposal: DressProposal) {
  const [question] = proposal.questions;
  if (proposal.scope_type === "SESSION" || proposal.selection_mode !== "ALL" ||
      proposal.questions.length !== 1 || question.attribute !== "GARMENT" || question.options.length !== 1) return;
  const [option] = question.options;
  if (option.outfit_id || option.combination_id || option.media_ids?.length || option.description ||
      option.value.accepted_variants?.length || !option.value.name || option.value.name !== option.label ||
      !["REQUIRED", "RECOMMENDED"].includes(option.value.mode)) return;
  return option;
}

export function dressCodeForm(code: DressProposal | undefined, days: string[], activities: Pick<Activity, "id">[]): DressCodeForm {
  const option = code && simpleGarment(code);
  if (code && (!option || code.content_locked || code.status !== "DRAFT"))
    throw Error("Không thể sửa đề xuất này trong biểu mẫu đơn giản.");
  return {
    ...(code && { id: code.id, version: code.version, optionId: option?.id }),
    label: code?.title ?? "",
    garment: option?.label ?? "",
    mode: option?.value.mode === "REQUIRED" ? "REQUIRED" : "RECOMMENDED",
    scope: code?.scope_type === "SESSION" ? "TRIP" : code?.scope_type ?? "TRIP",
    date: code?.plan_date ?? days[0] ?? "",
    activity: code?.target_id ?? activities[0]?.id ?? "",
    description: code?.instruction ?? "",
  };
}

/** Returns the request body, or a Vietnamese message naming the field to fix. */
export function dressCodeInput(
  form: DressCodeForm,
  context: { planVersion: number; days: string[]; activities: Pick<Activity, "id">[] },
): { input: DressCodeInput } | { error: string } {
  const label = form.label.trim(), description = form.description.trim();
  if (!label) return { error: "Nhập tên dress code." };
  if ([...label].length > DRESS_LABEL_MAX) return { error: `Tên dress code tối đa ${DRESS_LABEL_MAX} ký tự.` };
  if ([...description].length > DRESS_TEXT_MAX) return { error: "Mô tả quá dài." };
  if (form.scope === "DAY" && !context.days.includes(form.date)) return { error: "Chọn một ngày trong chuyến đi." };
  if (form.scope === "ACTIVITY" && !context.activities.some(item => item.id === form.activity))
    return { error: "Chọn một hoạt động hiện có; thêm hoạt động trước nếu danh sách trống." };
  const garment = form.garment.trim();
  if (!garment || [...garment].length > 100) return { error: "Nhập trang phục từ 1 đến 100 ký tự." };
  if (form.id && (!form.version || !form.optionId)) return { error: "Tải lại bản nháp trước khi sửa." };
  return {
    input: {
      schema_version: 2, scope_type: form.scope, selection_mode: "ALL", activity_ids: [],
      ...(form.scope === "DAY" && { plan_date: form.date }),
      ...(form.scope === "ACTIVITY" && { target_id: form.activity }),
      title: label, instruction: description || null, expected_plan_version: context.planVersion,
      ...(form.id && { expected_version: form.version }),
      required_attributes: ["GARMENT"],
      questions: [{ attribute: "GARMENT", options: [{
        ...(form.optionId && { id: form.optionId }), label: garment,
        value: { mode: form.mode, name: garment, accepted_variants: [] },
      }] }],
    },
  };
}

export function dressScopeLabel(code: Pick<DressCode, "scope_type" | "plan_date" | "activity_id">, activities: Pick<Activity, "id" | "title">[]) {
  if (code.scope_type === "TRIP") return "Cả hành trình";
  if (code.scope_type === "DAY") return code.plan_date ? `Ngày ${code.plan_date.slice(8, 10)}/${code.plan_date.slice(5, 7)}` : "Ngày chưa xác định";
  return activities.find(item => item.id === code.activity_id)?.title ?? "Hoạt động không còn trong kế hoạch";
}

export function dressDayLabel(day: string) {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}
