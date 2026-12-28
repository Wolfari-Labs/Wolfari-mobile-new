import { money } from "./model.ts";
import type { HolderHandover } from "./types";

export type HandoverViewer = { userId: string; owner: boolean };
export type HandoverAction = "accept" | "refresh-snapshot" | "confirm" | "dispute" | "cancel";
type Namer = (userId: string) => string;

export const HANDOVER_CANCEL_BLOCKED = "Đã có người xác nhận giao/nhận tiền nên không huỷ ngang được.";

const isOpen = (row: HolderHandover) => row.status === "NOMINATED" || row.status === "ACCEPTED";
const isOld = (row: HolderHandover, userId?: string) => row.old_holder_user_id === userId;
const isNew = (row: HolderHandover, userId?: string) => row.new_holder_user_id === userId;

/** Someone said money moved and nobody disputed it. A stale or refreshed snapshot hides who, not that. */
export function confirmationOutstanding(row: HolderHandover) {
  return row.status === "ACCEPTED" && (row.confirmation_outstanding ?? !!(row.old_holder_confirmed_at || row.new_holder_confirmed_at));
}

/** The one rule for stopping a handover: Owner and both Holders, until either side has confirmed. */
export function canCancelHandover(row: HolderHandover, viewer: HandoverViewer) {
  return isOpen(row) && !confirmationOutstanding(row) && (viewer.owner || isOld(row, viewer.userId) || isNew(row, viewer.userId));
}

export function handoverActions(row: HolderHandover, viewer: HandoverViewer): HandoverAction[] {
  if (!isOpen(row)) return [];
  const old = isOld(row, viewer.userId), next = isNew(row, viewer.userId);
  const actions: HandoverAction[] = [];
  if (row.status === "NOMINATED" && next) actions.push("accept");
  if (row.status === "ACCEPTED") {
    if (row.snapshot_stale) {
      if (viewer.owner || old || next) actions.push("refresh-snapshot");
    } else if ((old && !row.old_holder_confirmed_at) || (next && !row.new_holder_confirmed_at)) actions.push("confirm");
    if ((old || next) && confirmationOutstanding(row)) actions.push("dispute");
  }
  if (canCancelHandover(row, viewer)) actions.push("cancel");
  return actions;
}

export function handoverActionLabel(row: HolderHandover, action: HandoverAction, viewer?: Partial<HandoverViewer>) {
  const old = isOld(row, viewer?.userId), next = isNew(row, viewer?.userId);
  if (action === "accept") return "Đồng ý nhận giữ quỹ";
  if (action === "refresh-snapshot") return "Cập nhật bản chốt";
  if (action === "confirm") return old ? "Xác nhận đã bàn giao tiền" : "Xác nhận đã nhận đủ tiền";
  if (action === "dispute") {
    if ((old && row.old_holder_confirmed_at) || (next && row.new_holder_confirmed_at)) return "Rút lại xác nhận";
    return old ? "Tôi chưa giao tiền" : "Tôi chưa nhận được tiền";
  }
  if (next) return "Từ chối nhận quỹ";
  return row.status === "NOMINATED" && viewer?.owner ? "Rút đề cử" : "Huỷ bàn giao";
}

/** The open handover is the current state; everything else is history. */
export function splitHandovers(rows: HolderHandover[]) {
  return { active: rows.find(isOpen), past: rows.filter((row) => !isOpen(row)) };
}

/** Who gives to whom and whose turn it is, from the viewer's side, and who answers for the money until then. */
export function handoverStory(row: HolderHandover, who: Namer, userId: string) {
  const old = isOld(row, userId), next = isNew(row, userId);
  const giver = who(row.old_holder_user_id), taker = who(row.new_holder_user_id);
  const duty = `Đến khi bàn giao hoàn tất, ${old ? "bạn" : giver} vẫn là người giữ quỹ và chịu trách nhiệm về tiền quỹ.`;
  if (row.status === "NOMINATED") {
    const text = next ? `${giver} sẽ bàn giao quỹ cho bạn. Đến lượt bạn: đồng ý hoặc từ chối.`
      : `${old ? "Bạn" : giver} sẽ bàn giao quỹ cho ${taker}. Đang chờ ${taker} đồng ý.`;
    return { text, duty };
  }
  const head = old ? `Bạn đang bàn giao cho ${taker}.` : next ? `${giver} đang bàn giao cho bạn.` : `${giver} đang bàn giao cho ${taker}.`;
  const gave = !!row.old_holder_confirmed_at, got = !!row.new_holder_confirmed_at;
  let turn: string;
  if (row.snapshot_stale) turn = "Số liệu quỹ đã đổi, cần cập nhật bản chốt rồi hai bên xác nhận lại.";
  else if (gave) turn = old ? `Bạn đã báo giao tiền, đang chờ ${taker} xác nhận.`
    : next ? `${giver} đã báo giao tiền, đang chờ bạn xác nhận đã nhận đủ.` : `${giver} đã báo giao tiền, đang chờ ${taker} xác nhận.`;
  else if (got) turn = next ? `Bạn đã báo nhận đủ tiền, đang chờ ${giver} xác nhận đã giao.`
    : old ? `${taker} đã báo nhận đủ tiền, đang chờ bạn xác nhận đã giao.` : `${taker} đã báo nhận đủ tiền, đang chờ ${giver} xác nhận.`;
  else turn = old ? "Đến lượt bạn: giao tiền xong thì xác nhận." : next ? `Đang chờ ${giver} giao tiền. Nhận đủ rồi bạn hãy xác nhận.` : "Đang chờ hai bên giao nhận tiền và xác nhận.";
  return { text: `${head} ${turn}`, duty };
}

export function pastHandoverTitle(row: HolderHandover, who: Namer) {
  const inline = (userId: string) => who(userId).replace(/^Bạn$/, "bạn");
  return row.status === "COMPLETED"
    ? `${who(row.old_holder_user_id)} đã bàn giao quỹ cho ${inline(row.new_holder_user_id)}`
    : `Đã huỷ bàn giao từ ${inline(row.old_holder_user_id)} sang ${inline(row.new_holder_user_id)}`;
}

/** Cash that really changes hands. Snapshots from before the split only know the ledger balance. */
export function handoverCash(row: Pick<HolderHandover, "snapshot">) {
  return row.snapshot ? row.snapshot.cash_to_hand_over ?? row.snapshot.current_balance : undefined;
}
export function handoverMoneyRows(row: Pick<HolderHandover, "snapshot">) {
  const cash = handoverCash(row), snapshot = row.snapshot;
  if (!snapshot || cash === undefined) return [];
  const some = (value?: string | null): value is string => !!value && value !== "0";
  return [
    { label: "Tiền cần bàn giao", value: money(cash) },
    ...(some(snapshot.reported_refund_amount)
      ? [{ label: "Số dư sổ quỹ", value: money(snapshot.current_balance) }, { label: "Đã hoàn, chờ người nhận xác nhận", value: `−${money(snapshot.reported_refund_amount)}` }] : []),
    ...(some(snapshot.reported_contribution_amount)
      ? [{ label: "Thành viên báo đã chuyển (chưa tính vào quỹ)", value: money(snapshot.reported_contribution_amount) }] : []),
  ];
}
