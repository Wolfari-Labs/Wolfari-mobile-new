import type { OperationCommand } from "../../shared/operations/controller";
import type { Closure, Fund, HolderHandover } from "./types";

/** `undefined` means "not read", so it never replaces what the page shows. */
export type FundReading = { fund: Fund | null | undefined; handovers?: HolderHandover[]; closures?: Closure[] };
/** Reads a list again in place; true once fresh data is shown. `restart` drops a read already on its way. */
export type Refresh = (restart?: boolean) => Promise<boolean>;
export type FundSyncView = {
  /** False while a write is under way or the page is loading. */
  allowed: boolean;
  shown: FundReading;
  read(signal: AbortSignal): Promise<FundReading>;
  show(next: Pick<FundReading, "fund" | "handovers">): void;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Keeps an open fund page current. Handover steps do not advance `finance_version`, so whole
 * readings are compared. Lists that follow are read again after a change, until that succeeds.
 */
export function createFundSync() {
  let flight: AbortController | undefined;
  let revision = 0;
  let closures: string | undefined;
  const followers = new Map<Refresh, { done: number; flying: number }>();
  async function catchUp() {
    await Promise.all([...followers].map(async ([refresh, state]) => {
      if (state.done >= revision || state.flying === revision) return;
      const target = state.flying = revision;
      const fresh = await refresh(true).catch(() => false);
      if (fresh) state.done = Math.max(state.done, target);
      if (state.flying === target) state.flying = 0;
    }));
  }
  return {
    follow(refresh: Refresh) {
      followers.set(refresh, { done: revision, flying: 0 });
      return () => { followers.delete(refresh); };
    },
    /** The page itself just read the fund again; `fresh` lists were read with it. */
    moved(fresh: Refresh[] = []) {
      revision++;
      for (const refresh of fresh) { const state = followers.get(refresh); if (state) state.done = revision; }
      return catchUp();
    },
    pause() { flight?.abort(); flight = undefined; },
    async tick(view: () => FundSyncView) {
      if (flight || !view().allowed) return;
      const controller = flight = new AbortController();
      try {
        const next = await view().read(controller.signal);
        const { allowed, shown, show } = view();
        // A write that began meanwhile makes this reading old.
        if (controller.signal.aborted || !allowed) return;
        if (next.fund && shown.fund && next.fund.finance_version < shown.fund.finance_version) return;
        // A fund never goes away: "none" over a shown one is a lost membership, left to the next full load.
        const fundMoved = (next.fund || (next.fund === null && !shown.fund)) && !same(next.fund, shown.fund);
        const handoversMoved = next.handovers !== undefined && !same(next.handovers, shown.handovers);
        const mark = next.closures && JSON.stringify(next.closures);
        const closuresMoved = mark !== undefined && mark !== closures;
        closures = mark;
        if (fundMoved || handoversMoved) show({ fund: fundMoved ? next.fund : undefined, handovers: handoversMoved ? next.handovers : undefined });
        if (fundMoved || handoversMoved || closuresMoved) revision++;
      } catch {
        // Offline or refused: the page keeps its data and the next tick tries again.
        if (controller.signal.aborted) return;
      } finally {
        if (flight === controller) flight = undefined;
      }
      await catchUp();
    },
  };
}

export const LOOK_AGAIN = "Số liệu vừa thay đổi sau khi bạn mở biểu mẫu. Đóng biểu mẫu, xem lại số mới rồi thực hiện lại.";

/**
 * A form stays open while the fund moves under it. Unrelated changes only advance the fund version,
 * so the command takes the new one. If what the person looked at changed, they must look again.
 */
export function rebaseCommand(command: OperationCommand, seen?: Fund, now?: Fund, rows: { id: string; version: number }[] = []): OperationCommand {
  const { expected_finance_version: base, expected_version: rowVersion, expected_snapshot_finance_version: snapshot } = command.body;
  const parts = command.path.split("/");
  if (typeof rowVersion === "number" && rows.some((row) => parts.includes(encodeURIComponent(row.id)) && row.version > rowVersion)) throw new Error(LOOK_AGAIN);
  if (!seen || !now || base !== seen.finance_version || now.finance_version === base) return command;
  const unrelated = seen.id === now.id && seen.holder_user_id === now.holder_user_id && seen.status === now.status && snapshot === undefined
    // The row's own version guards its figures; a new record has none; a budget is compared itself.
    && (typeof rowVersion === "number" || /\/(contribution-requests|expenses|refunds|notes)$/.test(command.path)
      || (command.path.endsWith("/budget") && seen.budget_amount === now.budget_amount));
  if (!unrelated) throw new Error(LOOK_AGAIN);
  return { ...command, body: { ...command.body, expected_finance_version: now.finance_version } };
}
