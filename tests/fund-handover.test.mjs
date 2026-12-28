import assert from "node:assert/strict";
import test from "node:test";
import { canCancelHandover, confirmationOutstanding, handoverActionLabel, handoverActions, handoverMoneyRows, handoverStory, pastHandoverTitle, splitHandovers } from "../src/features/finance/handover.ts";
import { contributionActionLabels, contributionForm, handoverActionForm } from "../src/features/finance/forms.ts";
import { contributionRequestBlock, holderChangedNotice, instructionStopped, previousHolderQuestion } from "../src/features/finance/model.ts";
import { createFinanceApi } from "../src/features/finance/api.ts";
import { historyActionLabel } from "../src/features/finance/history-labels.ts";
import { notificationDestination } from "../src/features/notifications/destination.ts";
import { notificationLook } from "../src/features/notifications/notification-display.ts";
import { ApiError } from "../src/shared/api/api-client.ts";
import { errorMessage } from "../src/shared/api/errors.ts";

const fund = { id: "f1", holder_user_id: "lan", finance_version: 7 };
const snapshot = { current_balance: "1000000", available_balance: "800000", reserved_refund: "200000" };
const row = (extra = {}) => ({ id: "h1", version: 2, old_holder_user_id: "lan", new_holder_user_id: "binh", status: "ACCEPTED", snapshot_stale: false, snapshot_finance_version: 7, snapshot, old_holder_confirmed_at: null, new_holder_confirmed_at: null, confirmation_outstanding: false, ...extra });
const owner = { userId: "chi", owner: true }, old = { userId: "lan", owner: false }, next = { userId: "binh", owner: false }, other = { userId: "dung", owner: false };
const names = { lan: "Lan", binh: "Bình", chi: "Chi", dung: "Dũng" };
const whoFor = (self) => (id) => (id === self ? "Bạn" : names[id]);
const labels = (value, viewer) => handoverActions(value, viewer).map((action) => handoverActionLabel(value, action, viewer));

test("before anyone confirms, Owner and both Holders can stop the handover, each under their own label", () => {
  const nominated = row({ status: "NOMINATED", snapshot: null });
  assert.deepEqual(labels(nominated, owner), ["Rút đề cử"]);
  assert.deepEqual(labels(nominated, old), ["Huỷ bàn giao"]);
  assert.deepEqual(labels(nominated, next), ["Đồng ý nhận giữ quỹ", "Từ chối nhận quỹ"]);
  assert.deepEqual(labels(row(), owner), ["Huỷ bàn giao"]);
  assert.deepEqual(labels(row(), old), ["Xác nhận đã bàn giao tiền", "Huỷ bàn giao"]);
  assert.deepEqual(labels(row(), next), ["Xác nhận đã nhận đủ tiền", "Từ chối nhận quỹ"]);
  for (const value of [nominated, row()]) assert.deepEqual(handoverActions(value, other), []);
  // Owner and party in one person: still a single stop button.
  assert.deepEqual(labels(nominated, { userId: "lan", owner: true }), ["Rút đề cử"]);
});

test("once a side has confirmed nobody can cancel; only the two Holders can dispute", () => {
  const gave = row({ old_holder_confirmed_at: "now", confirmation_outstanding: true });
  const got = row({ new_holder_confirmed_at: "now", confirmation_outstanding: true });
  for (const value of [gave, got]) {
    for (const viewer of [owner, old, next, other, { userId: "lan", owner: true }]) assert.equal(canCancelHandover(value, viewer), false);
    assert.deepEqual(handoverActions(value, owner), []);
  }
  assert.deepEqual(labels(gave, old), ["Rút lại xác nhận"]);
  assert.deepEqual(labels(gave, next), ["Xác nhận đã nhận đủ tiền", "Tôi chưa nhận được tiền"]);
  assert.deepEqual(labels(got, old), ["Xác nhận đã bàn giao tiền", "Tôi chưa giao tiền"]);
  assert.deepEqual(labels(got, next), ["Rút lại xác nhận"]);
});

test("a stale or refreshed snapshot does not lift the block while a confirmation is outstanding", () => {
  const stale = row({ snapshot_stale: true, confirmation_outstanding: true });
  assert.deepEqual(handoverActions(stale, owner), ["refresh-snapshot"]);
  assert.deepEqual(handoverActions(stale, next), ["refresh-snapshot", "dispute"]);
  const refreshed = row({ confirmation_outstanding: true });
  assert.deepEqual(handoverActions(refreshed, owner), []);
  assert.deepEqual(labels(refreshed, old), ["Xác nhận đã bàn giao tiền", "Tôi chưa giao tiền"]);
  assert.deepEqual(labels(refreshed, next), ["Xác nhận đã nhận đủ tiền", "Tôi chưa nhận được tiền"]);
  // After a dispute cancelling is possible again.
  assert.equal(canCancelHandover(row(), next), true);
});

test("an older server without the flag falls back to the confirmation times, and closed rows offer nothing", () => {
  assert.equal(confirmationOutstanding(row({ confirmation_outstanding: undefined, old_holder_confirmed_at: "now" })), true);
  assert.equal(confirmationOutstanding(row({ confirmation_outstanding: undefined })), false);
  for (const status of ["COMPLETED", "CANCELLED"]) for (const viewer of [owner, old, next])
    assert.deepEqual(handoverActions(row({ status, old_holder_confirmed_at: "now", new_holder_confirmed_at: "now" }), viewer), []);
});

test("dispute sends a reason and both versions", () => {
  const form = handoverActionForm(fund, row({ old_holder_confirmed_at: "now", confirmation_outstanding: true }), "dispute", whoFor("binh"), next);
  assert.equal(form.title, "Tôi chưa nhận được tiền");
  assert.throws(() => form.build({}));
  const command = form.build({ reason: "Chưa thấy tiền" });
  assert.equal(command.path, "/holder-handovers/h1/dispute");
  assert.deepEqual(command.body, { expected_finance_version: 7, expected_version: 2, reason: "Chưa thấy tiền" });
});

test("the open handover reads from the viewer's side; finished ones are history", () => {
  const gave = row({ old_holder_confirmed_at: "now" });
  assert.equal(handoverStory(gave, whoFor("lan"), "lan").text, "Bạn đang bàn giao cho Bình. Bạn đã báo giao tiền, đang chờ Bình xác nhận.");
  assert.equal(handoverStory(gave, whoFor("binh"), "binh").text, "Lan đang bàn giao cho bạn. Lan đã báo giao tiền, đang chờ bạn xác nhận đã nhận đủ.");
  assert.equal(handoverStory(gave, whoFor("chi"), "chi").text, "Lan đang bàn giao cho Bình. Lan đã báo giao tiền, đang chờ Bình xác nhận.");
  assert.match(handoverStory(row({ status: "NOMINATED" }), whoFor("binh"), "binh").text, /Lan sẽ bàn giao quỹ cho bạn\. Đến lượt bạn/);
  assert.match(handoverStory(gave, whoFor("binh"), "binh").duty, /Lan vẫn là người giữ quỹ/);
  assert.match(handoverStory(gave, whoFor("lan"), "lan").duty, /bạn vẫn là người giữ quỹ/);
  const done = row({ id: "h0", status: "COMPLETED" }), stopped = row({ id: "h2", status: "CANCELLED" });
  const { active, past } = splitHandovers([stopped, gave, done]);
  assert.equal(active, gave);
  assert.deepEqual(past, [stopped, done]);
  assert.equal(splitHandovers([done]).active, undefined);
  assert.equal(pastHandoverTitle(done, whoFor("binh")), "Lan đã bàn giao quỹ cho bạn");
  assert.equal(pastHandoverTitle(stopped, whoFor("chi")), "Đã huỷ bàn giao từ Lan sang Bình");
});

test("the money to hand over leaves out refunds already paid and names reported transfers", () => {
  assert.deepEqual(handoverMoneyRows({ snapshot }), [{ label: "Tiền cần bàn giao", value: "1.000.000 ₫" }]);
  const split = { ...snapshot, cash_to_hand_over: "800000", reported_refund_amount: "200000", reported_contribution_amount: "50000" };
  assert.deepEqual(handoverMoneyRows({ snapshot: split }).map((item) => item.value), ["800.000 ₫", "1.000.000 ₫", "−200.000 ₫", "50.000 ₫"]);
  assert.equal(handoverMoneyRows({ snapshot: { ...split, reported_refund_amount: "0", reported_contribution_amount: "0" } }).length, 1);
  const form = handoverActionForm(fund, row({ snapshot: split }), "confirm", whoFor("binh"), next);
  assert.match(form.description, /đã nhận 800\.000 ₫ từ Lan/);
  assert.equal(form.summary[0].value, "800.000 ₫");
});

test("an invalid handover amount from the server is refused, an absent one is accepted", async () => {
  const api = (extra) => createFinanceApi({ request: async () => ({ items: [{ ...row(), fund_id: "f1", snapshot: { ...snapshot, ...extra } }] }) });
  assert.equal((await api({}).handovers("f1")).length, 1);
  await assert.rejects(api({ cash_to_hand_over: "-5" }).handovers("f1"));
});

test("contribution buttons and explanations say when to use them", () => {
  const item = { id: "c1", version: 1, amount: "100000", member_user_id: "dung", status: "PENDING" };
  const said = (action) => { const form = contributionForm(fund, item, action); return [form.title, form.description]; };
  assert.deepEqual(said("reverse"), ["Huỷ xác nhận đã nhận", "Dùng khi bạn bấm Đã nhận nhầm."]);
  assert.deepEqual(said("reissue"), ["Cấp mã mới", "Dùng khi thành viên chưa chuyển tiền và mã cũ không còn dùng được."]);
  assert.deepEqual(said("waive"), ["Miễn khoản góp", "Dùng khi người này không cần đóng khoản này nữa."]);
  assert.deepEqual(said("cancel"), ["Huỷ khoản góp", "Dùng khi khoản thu được tạo nhầm."]);
  // The texts name these two buttons, so they must exist under these names.
  assert.equal(contributionActionLabels["report-transfer"], "Tôi đã chuyển");
  assert.equal(contributionActionLabels["confirm-received"], "Đã nhận");
  assert.equal(historyActionLabel("REVERSE_CONTRIBUTION"), "Huỷ xác nhận đã nhận");
  assert.equal(historyActionLabel("DISPUTE_HOLDER_HANDOVER"), "Báo sai xác nhận bàn giao");
});

test("after a holder change the member and the new holder are told what to do, and an open QR stops", () => {
  const item = { member_user_id: "dung", amount: "100000", status: "PENDING", instruction_valid: false, instruction_invalid_reason: "DESTINATION_HOLDER_CHANGED", recipient_holder_user_id: "lan" };
  const text = "Người giữ quỹ đã đổi. Nếu bạn đã chuyển cho Lan, hãy bấm Tôi đã chuyển. Nếu chưa, hãy chờ mã mới.";
  assert.equal(holderChangedNotice(item, whoFor("dung")), text);
  assert.equal(instructionStopped(item, whoFor("dung")), text);
  assert.equal(holderChangedNotice({ ...item, instruction_valid: true }, whoFor("dung")), undefined);
  assert.equal(instructionStopped({ ...item, instruction_valid: undefined }, whoFor("dung")), undefined);
  assert.ok(instructionStopped({ ...item, status: "CONFIRMED" }, whoFor("dung")));
  const sent = { ...item, id: "c1", version: 1, status: "TRANSFER_REPORTED", previous_holder_confirmation_required: true };
  assert.equal(previousHolderQuestion(sent, whoFor("binh")), "Dũng đã chuyển 100.000 ₫ cho Lan. Bạn đã nhận lại chưa?");
  assert.equal(contributionForm(fund, sent, "confirm-received", whoFor("binh")).description, previousHolderQuestion(sent, whoFor("binh")));
});

test("a blocked contribution round says why, and an older server blocks nothing", () => {
  const viewer = { is_owner: true, is_holder: false, can_create_contribution_request: false };
  assert.match(contributionRequestBlock({ ...fund, viewer }, [row()]), /Đang bàn giao quỹ/);
  assert.match(contributionRequestBlock({ ...fund, viewer }, [row({ status: "NOMINATED" })]), /tài khoản nhận tiền/);
  assert.equal(contributionRequestBlock({ ...fund, viewer: { ...viewer, can_create_contribution_request: true } }, [row()]), undefined);
  assert.equal(contributionRequestBlock(fund, [row()]), undefined);
});

test("handover notifications open the handover panel with the fund icon", () => {
  const trip_id = "20000000-0000-4000-8000-000000000001";
  for (const type of ["HOLDER_HANDOVER_REQUESTED", "HOLDER_HANDOVER_UPDATED"]) {
    assert.deepEqual(notificationDestination({ type, trip_id }), { screen: "fund-manage", tripId: trip_id, section: "handovers" });
    assert.equal(notificationDestination({ type, trip_id: "../x" }).screen, "notifications");
    assert.equal(notificationLook(type).icon, "fund");
  }
  assert.equal(notificationDestination({ type: "NEW_KIND", trip_id, target: { screen: "FUND_MANAGEMENT", resource_type: null } }).screen, "fund-manage");
  assert.equal(notificationDestination({ type: "NEW_KIND", trip_id, target: "FUND_MANAGEMENT" }).screen, "overview");
});

test("conflict reasons read as sentences; an unknown one keeps the general message", () => {
  const say = (reason, code = "STATE_CONFLICT") => errorMessage(new ApiError(code, "x", 409, false, undefined, reason));
  const general = say(undefined);
  const reasons = ["HANDOVER_IN_PROGRESS", "HANDOVER_CONFIRMED", "CLOSURE_PENDING", "OPERATION_IN_PROGRESS", "OPERATION_NEEDS_REVIEW", "TRIP_ARCHIVED", "DESTINATION_HOLDER_CHANGED", "PREVIOUS_HOLDER_CONFIRMATION_REQUIRED"];
  assert.equal(new Set(reasons.map((reason) => say(reason))).size, reasons.length);
  for (const reason of reasons) { assert.notEqual(say(reason), general); assert.doesNotMatch(say(reason), /[A-Z]_[A-Z]/); }
  assert.equal(say("SOMETHING_NEW"), general);
  assert.equal(say("toString"), general);
});
