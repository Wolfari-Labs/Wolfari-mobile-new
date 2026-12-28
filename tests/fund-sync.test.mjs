import assert from "node:assert/strict";
import test from "node:test";
import { createFundSync, rebaseCommand } from "../src/features/finance/fund-sync.ts";
import { financeCommands as commands } from "../src/features/finance/api.ts";

const fund = { id: "f1", holder_user_id: "an", status: "OPEN", budget_amount: "500", current_balance: "100", finance_version: 7 };
const handover = { id: "h1", version: 1, status: "NOMINATED" };

function page(server) {
  const view = {
    allowed: true, reads: 0, shows: 0, shown: { fund, handovers: [handover] },
    async read(signal) { view.reads++; return server(signal); },
    show(next) {
      view.shows++;
      view.shown = { fund: next.fund ?? view.shown.fund, handovers: next.handovers ?? view.shown.handovers };
    },
  };
  return view;
}

test("a handover step refreshes the lists although the fund version did not move", async () => {
  let handovers = [handover];
  const view = page(() => ({ fund: { ...fund }, handovers }));
  const sync = createFundSync();
  let lists = 0;
  sync.follow(async () => { lists++; return true; });
  await sync.tick(() => view);
  assert.deepEqual([view.shows, lists], [0, 0], "nothing changed, nothing redrawn");
  handovers = [{ ...handover, version: 2, status: "ACCEPTED" }];
  await sync.tick(() => view);
  assert.deepEqual([view.shows, lists], [1, 1]);
  assert.equal(view.shown.handovers[0].status, "ACCEPTED");
  await sync.tick(() => view);
  assert.deepEqual([view.shows, lists], [1, 1]);
});

test("a list that could not be read is tried again at the next tick", async () => {
  const view = page(() => ({ fund: { ...fund, finance_version: 8 } }));
  const sync = createFundSync();
  let calls = 0;
  sync.follow(async () => ++calls > 1);
  await sync.tick(() => view);
  await sync.tick(() => view);
  await sync.tick(() => view);
  assert.equal(calls, 2);
});

test("nothing is read during a write, and a reading overtaken by one is dropped", async () => {
  let release;
  const view = page(() => new Promise((resolve) => { release = () => resolve({ fund: { ...fund, finance_version: 8 } }); }));
  const sync = createFundSync();
  view.allowed = false;
  await sync.tick(() => view);
  assert.equal(view.reads, 0);
  view.allowed = true;
  const running = sync.tick(() => view);
  await sync.tick(() => view);
  assert.equal(view.reads, 1, "one reading at a time");
  sync.pause();
  release();
  await running;
  assert.equal(view.shows, 0);
});

test("an older or failed reading never replaces the page; a missing handover list keeps the shown one", async () => {
  let answer = () => ({ fund: { ...fund, finance_version: 6 } });
  const view = page(() => answer());
  const sync = createFundSync();
  await sync.tick(() => view);
  answer = () => { throw new Error("offline"); };
  await sync.tick(() => view);
  assert.equal(view.shows, 0);
  answer = () => ({ fund: { ...fund, finance_version: 8 }, handovers: undefined });
  await sync.tick(() => view);
  assert.equal(view.shown.fund.finance_version, 8);
  assert.deepEqual(view.shown.handovers, [handover]);
  answer = () => ({ fund: null });
  await sync.tick(() => view);
  assert.equal(view.shown.fund.finance_version, 8);
});

test("closure confirmations are followed while closing; the page's own reload skips what it just read", async () => {
  let closures = [{ id: "c", confirmations: [] }];
  const view = page(() => ({ fund, handovers: [handover], closures }));
  const sync = createFundSync();
  let own = 0, other = 0;
  const mine = async () => { own++; return true; };
  sync.follow(mine);
  const stop = sync.follow(async () => { other++; return true; });
  await sync.tick(() => view);
  await sync.tick(() => view);
  assert.equal(own, 1);
  closures = [{ id: "c", confirmations: [{ user_id: "an" }] }];
  await sync.tick(() => view);
  assert.equal(own, 2);
  await sync.moved([mine]);
  assert.deepEqual([own, other], [2, 3]);
  stop();
  await sync.moved();
  assert.deepEqual([own, other], [3, 3]);
});

test("an open form follows unrelated changes but never approves figures the person did not see", () => {
  const now = { ...fund, finance_version: 9, current_balance: "300" };
  const row = { id: "row/1", version: 2 };
  const confirm = commands.contribution(fund, row, "confirm-received");
  assert.deepEqual(rebaseCommand(confirm, fund, now, [row]).body, { expected_finance_version: 9, expected_version: 2 });
  assert.equal(confirm.body.expected_finance_version, 7, "the original command is not changed");
  assert.equal(rebaseCommand(confirm, fund, fund, [row]), confirm);
  assert.throws(() => rebaseCommand(confirm, fund, now, [{ ...row, version: 3 }]), /xem lại/);
  assert.throws(() => rebaseCommand(confirm, fund, { ...now, holder_user_id: "binh" }, [row]), /xem lại/);
  assert.throws(() => rebaseCommand(confirm, fund, { ...now, status: "CLOSING" }, [row]), /xem lại/);

  const step = { id: "h1", version: 2, snapshot_finance_version: 7 };
  assert.throws(() => rebaseCommand(commands.handoverAction(fund, step, "confirm"), fund, now, [step]), /xem lại/);
  assert.equal(rebaseCommand(commands.handoverAction(fund, step, "cancel", "x"), fund, now, [step]).body.expected_finance_version, 9);
  assert.throws(() => rebaseCommand(commands.closure(fund), fund, now), /xem lại/);

  assert.equal(rebaseCommand(commands.expense(fund, { title: "Ăn", amount: "10" }), fund, now).body.expected_finance_version, 9);
  assert.equal(rebaseCommand(commands.budget(fund, "900"), fund, now).body.expected_finance_version, 9);
  assert.throws(() => rebaseCommand(commands.budget(fund, "900"), fund, { ...now, budget_amount: "600" }), /xem lại/);
});
