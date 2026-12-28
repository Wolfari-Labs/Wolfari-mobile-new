import { Image } from "expo-image";
import { Check } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { ApiError } from "@/shared/api/api-client";
import type { useApi } from "@/shared/api/use-api";
import { blobDataUrl } from "@/shared/files/private-file-model";
import { useCommand } from "@/shared/hooks/use-command";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { Badge, Button, Callout, Card, Text, toast } from "@/shared/ui";
import { CircleAlert, Shirt } from "@/shared/ui/brand-lucide";
import { cn } from "@/shared/ui/cn";
import { ballots, isOpen, latestRound, ruleName, savedChoices, scopeVersion, selectionsOf, timeLeft, voteAnswers, voteScope, winningBallots, type Ballot, type Choice, type Proposal, type VoteState } from "../model/dress-vote";
import { dateLabel, timeLabel } from "../utils";

type Api = ReturnType<typeof useApi>;
const REFRESH_MS = 10_000;

/** Group outfit votes: running ones to vote on, and what the group settled. Nothing when there are none. */
export function DressVotes({ api, tripId, timezone, plan }: { api: Api; tripId: string; timezone: string; /** Read again whenever the page has a new plan, so pulling it down refreshes the votes too. */ plan: unknown }) {
  // An older server has no votes at all; that is not an error to show.
  const resource = useResource(
    useCallback(
      (signal: AbortSignal) =>
        api.dressVotes.state(tripId, signal).catch((cause: unknown) => {
          if (cause instanceof ApiError && cause.status === 404) return null;
          throw cause;
        }),
      [api, tripId],
    ),
  );
  const { data: state, refresh } = resource;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    void refresh();
  }, [plan, refresh]);
  const running = state?.proposals.filter((item) => item.status === "VOTING" || item.status === "CLOSED") ?? [];
  const live = running.some((item) => latestRound(item)?.status === "OPEN");
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      void refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [live, refresh]);

  if (resource.error && !state)
    return (
      <Card className="gap-3 p-4">
        <Text weight="bold">Chưa tải được bình chọn trang phục</Text>
        <Text size="sm" tone="muted">{resource.error}</Text>
        <Button label="Thử lại" size="sm" variant="secondary" loading={resource.loading} onPress={() => void resource.reload()} />
      </Card>
    );
  if (!state) return null;
  const settled = state.decisions.filter((item) => item.active);
  if (!running.length && !settled.length) return null;
  return (
    <View className="gap-3">
      {running.map((proposal) => (
        <VoteCard key={`${proposal.id}:${latestRound(proposal)?.id}`} api={api} tripId={tripId} timezone={timezone} proposal={proposal} state={state} now={now} reload={resource.refresh} />
      ))}
      {settled.length > 0 && (
        <Card className="gap-3 p-4">
          <Text weight="bold">Nhóm đã chốt</Text>
          {settled.map((decision) => {
            const proposal = state.proposals.find((item) => item.id === decision.proposal_id);
            const values = (["GARMENT", "COLOR"] as const).flatMap((attribute) => {
              const rule = decision.values[attribute];
              return rule && rule.mode !== "INHERIT" ? [ruleName(attribute, rule)] : [];
            });
            const color = decision.values.COLOR;
            return (
              <View key={decision.id} accessible className="flex-row items-center gap-3">
                <Swatch hex={color?.mode === "FIXED" ? color.primary_color.hex : undefined} size={28} />
                <View className="flex-1">
                  <Text weight="semibold">{values.join(" · ") || "Tự do"}</Text>
                  {proposal && <Text size="sm" tone="muted">{voteScope(proposal, state)}</Text>}
                </View>
              </View>
            );
          })}
        </Card>
      )}
    </View>
  );
}

function VoteCard({ api, tripId, timezone, proposal, state, now, reload }: { api: Api; tripId: string; timezone: string; proposal: Proposal; state: VoteState; now: number; reload: () => Promise<unknown> }) {
  const command = useCommand();
  const [picked, setPicked] = useState<Record<string, string>>({});
  const round = latestRound(proposal);
  if (!round) return null;
  const open = isOpen(round, now);
  const list = ballots(proposal, round);
  const saved = list ? savedChoices(list, round) : {};
  const mine = { ...saved, ...picked };
  const answers = list && voteAnswers(list, mine, round);
  const changed = !!answers?.some((answer) => answer.option_id !== round.my_answers[answer.attribute]);
  const canVote = open && round.eligible !== false && state.permissions.can_vote;
  const voted = Object.keys(saved).length > 0;
  const winning = state.permissions.can_confirm ? winningBallots(proposal, now) : undefined;
  const electorate = proposal.replacement_vote?.eligible_voter_count ?? round.eligible_voter_count;

  async function send(kind: "vote" | "decide", intent: unknown, work: (key: string) => Promise<unknown>, done: string) {
    const result = await command.run({ kind, intent, version: state.plan_version }, async (key) => {
      await work(key);
      return true;
    });
    // Also after a refusal: the vote may have closed or the plan moved on, so show what is true now.
    await reload();
    if (!result) return;
    setPicked({});
    toast.success(done);
  }
  const selections = winning && selectionsOf(winning, picked);

  return (
    <Card className="gap-3 p-4">
      <View className="flex-row items-start gap-3">
        <View className="flex-1 gap-0.5">
          <Text weight="extrabold" size="lg" className="text-ink">{proposal.title}</Text>
          <Text size="sm" tone="muted">{voteScope(proposal, state)}</Text>
        </View>
        <Badge label={open ? timeLeft(round.closes_at, now) : "Đã hết giờ"} tone={open ? "sun" : "neutral"} />
      </View>
      {!!proposal.instruction?.trim() && <Text size="sm">{proposal.instruction.trim()}</Text>}
      <Text size="sm" tone="muted">
        {`${round.completed_member_count}/${round.eligible_voter_count} người đã bỏ phiếu · ${open ? "đóng" : "đã đóng"} lúc ${timeLabel(round.closes_at, timezone)}, ${dateLabel(round.closes_at, timezone)}`}
      </Text>

      {!list && (
        <Callout icon={CircleAlert} tone="danger">
          Phương án chưa đủ kiểu trang phục và màu. Kéo xuống để tải lại.
        </Callout>
      )}
      {(winning ?? list)?.map((ballot) => (
        <BallotGroup key={ballot.key} api={api} tripId={tripId} ballot={ballot} selected={winning && ballot.choices.length === 1 ? ballot.choices[0].id : winning ? picked[ballot.key] : mine[ballot.key]} electorate={electorate} disabled={command.busy || (winning ? ballot.choices.length === 1 : !canVote)} onPick={(id) => setPicked((old) => ({ ...old, [ballot.key]: id }))} />
      ))}

      {command.error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {command.error}
        </Callout>
      )}
      {open && round.eligible === false && <Text size="sm" tone="muted">Bạn vào nhóm sau khi mở bình chọn nên lượt này chỉ xem được.</Text>}
      {canVote && !winning && (
        <Button
          label={voted ? (changed ? "Đổi phiếu" : "Đã bỏ phiếu") : "Bỏ phiếu"}
          loading={command.busy}
          disabled={!changed}
          onPress={() => void send("vote", { round: round.id, answers }, (key) => api.dressVotes.vote(tripId, round.id, answers!, state.plan_version, key), voted ? "Đã đổi phiếu của bạn." : "Đã ghi phiếu của bạn.")}
        />
      )}
      {winning && (
        <>
          {winning.some((ballot) => ballot.choices.length > 1) && <Text size="sm" tone="muted">Có phương án bằng phiếu. Chọn một để chốt.</Text>}
          <Button
            label="Chốt trang phục"
            loading={command.busy}
            disabled={!selections}
            onPress={() =>
              void send(
                "decide",
                { proposal: proposal.id, selections },
                (key) => api.dressVotes.decide(tripId, { proposal_id: proposal.id, selections: selections!, expected_scope_version: scopeVersion(state, proposal.scope_key) }, state.plan_version, key),
                "Đã chốt trang phục cho nhóm.",
              )
            }
          />
        </>
      )}
      {!open && !winning && <Text size="sm" tone="muted">{state.permissions.can_confirm ? "Chưa có phương án đủ phiếu. Mở lượt mới trên web." : "Đang chờ trưởng nhóm chốt kết quả."}</Text>}
    </Card>
  );
}

function BallotGroup({ api, tripId, ballot, selected, electorate, disabled, onPick }: { api: Api; tripId: string; ballot: Ballot; selected?: string; electorate: number; disabled: boolean; onPick: (id: string) => void }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={ballot.title} className="gap-2">
      <Text size="sm" weight="bold">{ballot.title}</Text>
      {ballot.choices.map((choice) => {
        const checked = selected === choice.id;
        const share = electorate > 0 ? Math.min(100, Math.round((choice.votes / electorate) * 100)) : 0;
        return (
          <Pressable
            key={choice.id}
            accessibilityRole="radio"
            accessibilityLabel={`${choice.label}, ${choice.votes} phiếu`}
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={() => onPick(choice.id)}
            className={cn("min-h-[64px] flex-row items-center gap-3 rounded-xl border bg-surface p-2.5 active:opacity-80", checked ? "border-primary" : "border-border")}
          >
            {ballot.key === "COLOR" ? <Swatch hex={choice.hex} size={44} /> : <ChoicePhoto api={api} tripId={tripId} choice={choice} />}
            <View className="flex-1 gap-1.5">
              <View className="flex-row items-center gap-1.5">
                {ballot.key === "OUTFIT" && <Swatch hex={choice.hex} size={16} />}
                <Text weight="semibold" className="flex-1">{choice.label}</Text>
              </View>
              <View className="flex-row items-center gap-2">
                <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
                  <View style={{ width: `${share}%` }} className="h-full rounded-full bg-primary" />
                </View>
                <Text size="xs" weight="semibold" tone="muted">{`${choice.votes} phiếu`}</Text>
              </View>
            </View>
            <View className={cn("h-6 w-6 items-center justify-center rounded-full border", checked ? "border-primary bg-primary" : "border-border")}>{checked && <Check size={14} color={colors.primaryForeground} strokeWidth={3} />}</View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A colour; without one, two halves say "any colour". */
function Swatch({ hex, size }: { hex?: string; size: number }) {
  return (
    <View style={{ width: size, height: size, backgroundColor: hex ?? "#F4C95D" }} className="overflow-hidden rounded-full border border-border">
      {!hex && <View style={{ width: size / 2, height: size, backgroundColor: "#7CB7D6" }} />}
    </View>
  );
}

function ChoicePhoto({ api, tripId, choice }: { api: Api; tripId: string; choice: Choice }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const { mediaId } = choice;
  const media = useResource(
    useCallback(async (signal: AbortSignal) => blobDataUrl(await api.dressVotes.media(tripId, mediaId!, signal)), [api, tripId, mediaId]),
    !!mediaId,
  );
  const uri = media.data ?? (mediaId ? undefined : choice.imageUrl);
  return (
    <View className="h-14 w-14 items-center justify-center overflow-hidden rounded-lg bg-surface-muted">
      {uri && !failed ? (
        <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy={mediaId ? "none" : "memory-disk"} accessible={false} onError={() => setFailed(true)} />
      ) : (
        <Shirt size={24} color={colors.mutedForeground} />
      )}
    </View>
  );
}
