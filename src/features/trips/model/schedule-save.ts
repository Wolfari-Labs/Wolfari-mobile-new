import type { Activity, ActivityInput } from "../types";
import { scheduleInput, withoutTime, type ScheduleDraft } from "./schedule-draft.ts";

type Revision = { plan_version: number };
type Step = (version: number, key: string) => Promise<Revision>;

/** Freeze the entire edit, including one idempotency key per request. A lost reply
 * resumes at that exact request, never at the latest version of somebody else's plan. */
export function scheduleSave(input: {
  activities: Activity[];
  drafts: Record<string, ScheduleDraft>;
  clear: Set<string>;
  timezone: string;
  order?: string[];
  version: number;
  uuid(): string;
  update(id: string, body: ActivityInput, key: string): Promise<Revision>;
  reorder(ids: string[], version: number, key: string): Promise<Revision>;
}) {
  const steps: Step[] = [];
  for (const [id, draft] of Object.entries(input.drafts)) {
    const activity = input.activities.find((item) => item.id === id);
    if (!activity) throw new Error("Hoạt động không còn trong kế hoạch. Hãy tải bản mới.");
    const target = input.clear.has(id) ? withoutTime(draft, input.timezone) : draft;
    const body = scheduleInput(activity, target, input.version);
    steps.push((version, key) => input.update(id, { ...body, expected_plan_version: version }, key));
  }
  // The versioned order endpoint clears any remaining backwards times in its transaction.
  if (input.order) {
    const ids = [...input.order];
    steps.push((version, key) => input.reorder(ids, version, key));
  }
  const keys = steps.map(() => input.uuid());
  let version = input.version, completed = 0, sending = false;
  return {
    get completed() { return completed; },
    total: steps.length,
    async resume() {
      if (sending) return false;
      sending = true;
      try {
        while (completed < steps.length) {
          const result = await steps[completed](version, keys[completed]);
          if (!Number.isSafeInteger(result.plan_version) || result.plan_version < version)
            throw new Error("Máy chủ chưa trả phiên bản kế hoạch hợp lệ.");
          version = result.plan_version;
          completed++;
        }
        return true;
      } finally { sending = false; }
    },
  };
}
