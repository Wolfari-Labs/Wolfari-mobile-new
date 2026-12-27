import { vietnameseOutfitName } from "./outfit-names.ts";

/** Group outfit votes: the part of the dresscode v2 contract the phone reads. */
export type Attribute = "COLOR" | "GARMENT";
export type Answer = { attribute: Attribute; option_id: string };
type Rule =
  | { mode: "FIXED"; primary_color: { hex: string; name_vi: string } }
  | { mode: "REQUIRED" | "RECOMMENDED"; name: string }
  | { mode: "FREE" | "INHERIT" };
type Option = {
  id: string;
  /** A colour and a garment with the same id are one choice. */
  combination_id?: string | null;
  label: string;
  value: Rule;
  media_ids?: string[];
  reference_image?: { url: string | null; usage_status: string } | null;
};
export type Question = { attribute: Attribute; options: Option[] };
type Tally = { counts: Record<string, number>; total_votes: number };
export type Round = {
  id: string;
  status: "OPEN" | "CLOSED" | "CANCELLED";
  attributes: Attribute[];
  closes_at: string;
  eligible_voter_count: number;
  completed_member_count: number;
  eligible?: boolean;
  my_answers: Partial<Record<Attribute, string>>;
  tally: Partial<Record<Attribute, Tally>>;
  questions?: Question[];
};
export type Proposal = {
  id: string;
  title: string;
  instruction?: string | null;
  scope_key: string;
  scope_type: "TRIP" | "DAY" | "SESSION" | "ACTIVITY";
  target_id?: string | null;
  plan_date?: string | null;
  session?: "MORNING" | "AFTERNOON" | "EVENING" | null;
  required_attributes: Attribute[];
  status: "DRAFT" | "VOTING" | "CLOSED" | "CONFIRMED" | "CANCELLED";
  questions: Question[];
  rounds: Round[];
  ready_results: Partial<Record<Attribute, Tally>>;
  base_decision_id?: string | null;
  can_confirm?: boolean;
  replacement_vote?: {
    deadline_at: string | null;
    deadline_reached: boolean;
    eligible_voter_count: number;
    has_majority: boolean;
    required_votes: number;
    support_count: number;
    majority_option_ids: Partial<Record<Attribute, string[]>>;
  };
};
export type Decision = { id: string; proposal_id: string; scope_key: string; scope_version: number; active: boolean; values: Partial<Record<Attribute, Rule>> };
export type VoteState = {
  schema_version: 2;
  plan_version: number;
  permissions: { can_edit: boolean; can_confirm: boolean; can_vote: boolean };
  activities: { id: string; title: string }[];
  proposals: Proposal[];
  decisions: Decision[];
};

/** One thing to tap. A combined outfit answers both attributes at once. */
export type Choice = { id: string; label: string; hex?: string; mediaId?: string; imageUrl?: string; answers: Answer[]; votes: number };
export type Ballot = { key: "OUTFIT" | Attribute; title: string; choices: Choice[] };

const garmentName = (rule: Rule) => ("name" in rule ? vietnameseOutfitName(rule.name) : "Tự do");
const colorName = (rule: Rule) => (rule.mode === "FIXED" ? rule.primary_color.name_vi || rule.primary_color.hex : "Màu tự do");
export const ruleName = (attribute: Attribute, rule: Rule) => (attribute === "COLOR" ? colorName(rule) : garmentName(rule));
const hexOf = (rule: Rule) => (rule.mode === "FIXED" && /^#[\da-f]{6}$/i.test(rule.primary_color.hex) ? rule.primary_color.hex : undefined);
function photoOf(option: Option) {
  const image = option.reference_image;
  return { mediaId: option.media_ids?.[0], imageUrl: image?.usage_status === "REFERENCE_ONLY" && image.url?.startsWith("https://") ? image.url : undefined };
}

export const latestRound = (proposal: Proposal) => proposal.rounds.filter((round) => round.status !== "CANCELLED").at(-1);
export const isOpen = (round: Round | undefined, now: number): round is Round => round?.status === "OPEN" && Date.parse(round.closes_at) > now;

const isPaired = (questions: Question[]) => questions.some((question) => question.options.some((option) => option.combination_id != null));

/**
 * What to choose from in this round. An outfit whose colour and garment do not pair up exactly is an
 * incomplete ballot: undefined, never a guess.
 */
export function ballots(proposal: Proposal, round: Round): Ballot[] | undefined {
  const questions = round.questions ?? proposal.questions;
  const find = (attribute: Attribute) => questions.find((question) => question.attribute === attribute)?.options ?? [];
  const votes = (attribute: Attribute, id: string) => (proposal.ready_results[attribute] ?? round.tally[attribute])?.counts[id] ?? 0;
  if (isPaired(questions)) {
    const colors = find("COLOR"), garments = find("GARMENT");
    const ids = new Set(colors.map((option) => option.combination_id));
    if (!colors.length || colors.length !== garments.length || ids.size !== colors.length || ids.has(null) || ids.has(undefined)) return;
    const choices: Choice[] = [];
    for (const color of colors) {
      const garment = garments.filter((option) => option.combination_id === color.combination_id);
      if (garment.length !== 1) return;
      choices.push({
        id: color.combination_id!,
        label: `${garmentName(garment[0].value)} · ${colorName(color.value)}`,
        hex: hexOf(color.value),
        ...photoOf(garment[0]),
        answers: [
          { attribute: "COLOR", option_id: color.id },
          { attribute: "GARMENT", option_id: garment[0].id },
        ],
        votes: votes("COLOR", color.id),
      });
    }
    // A round may ask about one half only; the choice is still the whole outfit.
    return [{ key: "OUTFIT", title: "Phương án trang phục", choices }];
  }
  const result: Ballot[] = round.attributes.map((attribute) => ({
    key: attribute,
    title: attribute === "COLOR" ? "Màu" : "Kiểu trang phục",
    choices: find(attribute).map((option) => ({
      id: option.id,
      label: ruleName(attribute, option.value),
      hex: attribute === "COLOR" ? hexOf(option.value) : undefined,
      ...(attribute === "GARMENT" ? photoOf(option) : {}),
      answers: [{ attribute, option_id: option.id }],
      votes: votes(attribute, option.id),
    })),
  }));
  return result.length && result.every((ballot) => ballot.choices.length) ? result : undefined;
}

/** My saved choice in each ballot. */
export function savedChoices(list: Ballot[], round: Round): Record<string, string> {
  return Object.fromEntries(
    list.flatMap((ballot) => {
      const mine = ballot.choices.find((choice) => choice.answers.filter((answer) => round.attributes.includes(answer.attribute)).every((answer) => round.my_answers[answer.attribute] === answer.option_id));
      return mine ? [[ballot.key, mine.id]] : [];
    }),
  );
}

/** The answers to send, or undefined until every question of the round has one. */
export function voteAnswers(list: Ballot[], picked: Record<string, string>, round: Round): Answer[] | undefined {
  const answers = list.flatMap((ballot) => ballot.choices.find((choice) => choice.id === picked[ballot.key])?.answers ?? []).filter((answer) => round.attributes.includes(answer.attribute));
  return round.attributes.length && round.attributes.every((attribute) => answers.some((answer) => answer.attribute === attribute)) ? answers : undefined;
}

const isReplacement = (proposal: Proposal) => !!(proposal.base_decision_id || proposal.replacement_vote);

/** Early when everyone voted, except a vote replacing a settled outfit: that waits for its deadline. */
export function canEnd(proposal: Proposal, round: Round, now: number) {
  if (round.status === "CANCELLED") return false;
  if (isReplacement(proposal)) {
    const deadline = Date.parse(proposal.replacement_vote?.deadline_at ?? round.closes_at);
    return Number.isFinite(deadline) && now >= deadline;
  }
  return round.status === "CLOSED" || Date.parse(round.closes_at) <= now || (round.eligible_voter_count > 0 && round.completed_member_count === round.eligible_voter_count);
}

function winners(proposal: Proposal, round: Round, attribute: Attribute): string[] {
  if (isReplacement(proposal)) {
    const vote = proposal.replacement_vote;
    return vote?.deadline_reached && vote.has_majority && vote.required_votes === Math.floor(vote.eligible_voter_count / 2) + 1 && vote.support_count >= vote.required_votes ? (vote.majority_option_ids[attribute] ?? []) : [];
  }
  const lead = (tally: Tally | undefined) => {
    const most = Math.max(0, ...Object.values(tally?.counts ?? {}));
    return tally && tally.total_votes > 0 && most > 0 ? Object.keys(tally.counts).filter((id) => tally.counts[id] === most) : [];
  };
  const ready = lead(proposal.ready_results[attribute]);
  return ready.length ? ready : lead(round.tally[attribute]);
}

/**
 * What the trip owner may settle on: for each ballot, the choices that won (more than one is a tie
 * the owner breaks). Undefined while the vote runs, or when some part has no winner.
 */
export function winningBallots(proposal: Proposal, now: number): Ballot[] | undefined {
  const round = latestRound(proposal);
  if (!round || proposal.can_confirm === false || ["DRAFT", "CONFIRMED", "CANCELLED"].includes(proposal.status) || !canEnd(proposal, round, now)) return;
  const questions = round.questions ?? proposal.questions;
  // Attributes settled in an earlier round are part of the same final decision.
  const list = ballots(proposal, { ...round, questions: isPaired(questions) ? questions : proposal.questions, attributes: proposal.required_attributes });
  const left = list?.map((ballot) => ({
    ...ballot,
    choices: ballot.choices.filter((choice) => choice.answers.every((answer) => winners(proposal, round, answer.attribute).includes(answer.option_id))),
  }));
  return left?.every((ballot) => ballot.choices.length) ? left : undefined;
}

export function selectionsOf(list: Ballot[], picked: Record<string, string>): Partial<Record<Attribute, string>> | undefined {
  const chosen = list.map((ballot) => (ballot.choices.length === 1 ? ballot.choices[0] : ballot.choices.find((choice) => choice.id === picked[ballot.key])));
  if (chosen.some((choice) => !choice)) return;
  return Object.fromEntries(chosen.flatMap((choice) => choice!.answers.map((answer) => [answer.attribute, answer.option_id])));
}

export const scopeVersion = (state: VoteState, key: string) => Math.max(0, ...state.decisions.filter((item) => item.scope_key === key).map((item) => item.scope_version));

const SESSIONS = { MORNING: "buổi sáng", AFTERNOON: "buổi chiều", EVENING: "buổi tối" };
export function voteScope(proposal: Proposal, state: VoteState) {
  if (proposal.scope_type === "ACTIVITY") return state.activities.find((item) => item.id === proposal.target_id)?.title ?? "Một hoạt động";
  if (proposal.scope_type === "TRIP") return "Cả chuyến";
  const day = proposal.plan_date ? `Ngày ${proposal.plan_date.slice(8, 10)}/${proposal.plan_date.slice(5, 7)}` : "Một ngày";
  return proposal.session ? `${day}, ${SESSIONS[proposal.session]}` : day;
}

export function timeLeft(closesAt: string, now: number) {
  const minutes = Math.ceil((Date.parse(closesAt) - now) / 60_000);
  if (minutes <= 0) return "Đã hết giờ";
  if (minutes < 60) return `Còn ${minutes} phút`;
  if (minutes < 48 * 60) return `Còn ${Math.floor(minutes / 60)} giờ`;
  return `Còn ${Math.floor(minutes / 1440)} ngày`;
}
