import { ApiError, type ApiClient } from "../../../shared/api/api-client.ts";
import type { Answer, Attribute, VoteState } from "../model/dress-vote";

/** Group outfit votes (dresscode schema 2). Votes are made on the web; phones vote and settle them. */
export function createDressVotesApi(client: ApiClient) {
  const base = (tripId: string) => `/trips/${encodeURIComponent(tripId)}/dresscode`;
  return {
    async state(tripId: string, signal?: AbortSignal): Promise<VoteState> {
      const value = await client.request<VoteState>(`${base(tripId)}?schema_version=2`, { signal });
      if (value?.schema_version !== 2 || !value.permissions || !Array.isArray(value.proposals) || !Array.isArray(value.decisions) || !Number.isInteger(value.plan_version))
        throw new ApiError("INVALID_RESPONSE", "Unexpected dresscode response");
      return {
        ...value,
        activities: value.activities ?? [],
        proposals: value.proposals.map((item) => ({ ...item, rounds: item.rounds ?? [], ready_results: item.ready_results ?? {} })),
      };
    },
    vote: (tripId: string, pollId: string, answers: Answer[], version: number, key: string) =>
      client.request<unknown>(`${base(tripId)}/polls/${encodeURIComponent(pollId)}/vote`, {
        method: "PUT",
        headers: { "Idempotency-Key": key },
        body: { schema_version: 2, expected_plan_version: version, answers },
      }),
    decide: (tripId: string, input: { proposal_id: string; selections: Partial<Record<Attribute, string>>; expected_scope_version: number }, version: number, key: string) =>
      client.request<unknown>(`${base(tripId)}/decisions`, {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: { schema_version: 2, expected_plan_version: version, ...input, direct: false },
      }),
    media: (tripId: string, mediaId: string, signal?: AbortSignal) => client.request<Blob>(`${base(tripId)}/media/${encodeURIComponent(mediaId)}`, { responseType: "blob", signal }),
  };
}
