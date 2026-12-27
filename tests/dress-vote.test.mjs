import assert from "node:assert/strict";
import test from "node:test";
import { createDressVotesApi } from "../src/features/trips/api/dress-votes.api.ts";
import { ballots, canEnd, isOpen, savedChoices, selectionsOf, timeLeft, voteAnswers, winningBallots } from "../src/features/trips/model/dress-vote.ts";

const NOW = Date.parse("2027-01-01T00:00:00Z");
const color = (id, combination_id, hex = "#ffffff") => ({ id, combination_id, label: id, value: { mode: "FIXED", primary_color: { hex, name_vi: `màu ${id}` } } });
const garment = (id, combination_id) => ({ id, combination_id, label: id, value: { mode: "REQUIRED", name: "Casual" }, media_ids: ["m"] });
const paired = [
  { attribute: "COLOR", options: [color("c1", "x"), color("c2", "y")] },
  { attribute: "GARMENT", options: [garment("g2", "y"), garment("g1", "x")] },
];
const tally = (counts) => ({ counts, total_votes: Object.values(counts).reduce((a, b) => a + b, 0) });
const round = (extra) => ({ id: "r", status: "OPEN", attributes: ["COLOR", "GARMENT"], closes_at: "2027-01-02T00:00:00Z", eligible_voter_count: 3, completed_member_count: 1, my_answers: {}, tally: {}, ...extra });
const proposal = (questions, last, extra) => ({ id: "p", status: "VOTING", scope_key: "TRIP", scope_type: "TRIP", required_attributes: ["COLOR", "GARMENT"], questions, rounds: [last], ready_results: {}, ...extra });

test("an outfit is one choice that answers colour and garment together", () => {
  const r = round({ my_answers: { COLOR: "c2", GARMENT: "g2" }, tally: { COLOR: tally({ c1: 1, c2: 2 }) } });
  const list = ballots(proposal(paired, r), r);
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].choices.map((x) => [x.id, x.votes, x.label]), [["x", 1, "Dạo phố năng động · màu c1"], ["y", 2, "Dạo phố năng động · màu c2"]]);
  assert.deepEqual(savedChoices(list, r), { OUTFIT: "y" });
  assert.deepEqual(voteAnswers(list, { OUTFIT: "x" }, r), [{ attribute: "COLOR", option_id: "c1" }, { attribute: "GARMENT", option_id: "g1" }]);
  assert.equal(voteAnswers(list, {}, r), undefined);
});

test("a ballot whose halves do not pair up is never guessed", () => {
  const broken = [paired[0], { attribute: "GARMENT", options: [garment("g1", "x"), garment("g2", "x")] }];
  assert.equal(ballots(proposal(broken, round()), round()), undefined);
});

test("separate questions all need an answer", () => {
  const separate = [{ attribute: "COLOR", options: [color("c1"), color("c2")] }, { attribute: "GARMENT", options: [garment("g1")] }];
  const list = ballots(proposal(separate, round()), round());
  assert.deepEqual(list.map((x) => x.key), ["COLOR", "GARMENT"]);
  assert.equal(voteAnswers(list, { COLOR: "c1" }, round()), undefined);
  assert.equal(voteAnswers(list, { COLOR: "c1", GARMENT: "g1" }, round()).length, 2);
});

test("the owner settles only on winners, and breaks a tie", () => {
  const votes = (counts, garments) => ({ tally: { COLOR: tally(counts), GARMENT: tally(garments) }, completed_member_count: 3 });
  assert.equal(winningBallots(proposal(paired, round({ tally: { COLOR: tally({ c1: 1 }) } })), NOW), undefined);
  const won = winningBallots(proposal(paired, round(votes({ c1: 1, c2: 2 }, { g1: 1, g2: 2 }))), NOW);
  assert.deepEqual(selectionsOf(won, {}), { COLOR: "c2", GARMENT: "g2" });
  const tie = winningBallots(proposal(paired, round(votes({ c1: 1, c2: 1 }, { g1: 1, g2: 1 }))), NOW);
  assert.equal(selectionsOf(tie, {}), undefined);
  assert.deepEqual(selectionsOf(tie, { OUTFIT: "x" }), { COLOR: "c1", GARMENT: "g1" });
  assert.equal(winningBallots(proposal(paired, round({ status: "CLOSED" })), NOW), undefined, "nobody voted");
});

test("replacing a settled outfit waits for the deadline and needs a majority", () => {
  const vote = { deadline_at: "2027-01-02T00:00:00Z", deadline_reached: false, eligible_voter_count: 3, has_majority: false, required_votes: 2, support_count: 0, majority_option_ids: {} };
  const full = round({ completed_member_count: 3 });
  assert.equal(canEnd(proposal(paired, full, { replacement_vote: vote }), full, NOW), false);
  const later = NOW + 2 * 86_400_000;
  assert.equal(winningBallots(proposal(paired, full, { replacement_vote: { ...vote, deadline_reached: true } }), later), undefined);
  const majority = { ...vote, deadline_reached: true, has_majority: true, support_count: 2, majority_option_ids: { COLOR: ["c1"], GARMENT: ["g1"] } };
  assert.equal(winningBallots(proposal(paired, full, { replacement_vote: majority }), later)[0].choices[0].id, "x");
});

test("time left and the exact vote request", async () => {
  assert.equal(isOpen(round(), NOW), true);
  assert.equal(isOpen(round({ closes_at: "2026-12-31T23:59:59Z" }), NOW), false);
  assert.equal(timeLeft("2027-01-01T00:20:00Z", NOW), "Còn 20 phút");
  assert.equal(timeLeft("2027-01-02T00:00:00Z", NOW), "Còn 24 giờ");
  let sent;
  const api = createDressVotesApi({ request: async (path, options) => { sent = { path, ...options }; } });
  await api.vote("t", "poll", [{ attribute: "COLOR", option_id: "c1" }], 7, "key");
  assert.deepEqual(sent, { path: "/trips/t/dresscode/polls/poll/vote", method: "PUT", headers: { "Idempotency-Key": "key" }, body: { schema_version: 2, expected_plan_version: 7, answers: [{ attribute: "COLOR", option_id: "c1" }] } });
});
