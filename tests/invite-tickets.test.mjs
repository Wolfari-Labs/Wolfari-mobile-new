import assert from "node:assert/strict";
import test from "node:test";
import { createTripsApi } from "../src/features/trips/api/trips.api.ts";
import { isActiveLink, isCurrentTicket } from "../src/features/trips/model/invite-tickets.ts";

const invitation = { id: "one", trip_id: "trip", invitation_type: "LINK", status: "PENDING", version: 2,
  expires_at: new Date(Date.now() + 60000).toISOString(), max_uses: 20, use_count: 1, can_view_ticket: true };
const ticket = { invitation, join_code: "ABCD-EFGH", share_link: "https://example.test/invitations#code=ABCD-EFGH" };

test("a fresh client can reopen an owner ticket by id, then replace just that link atomically", async () => {
  const calls = [];
  const api = createTripsApi({ request: async (path, options) => { calls.push({ path, ...options }); return ticket; } });
  const signal = new AbortController().signal;
  const current = await api.invitationTicket("trip", "one", signal);
  assert.equal(isCurrentTicket(current, "trip", "one"), true);
  assert.deepEqual(calls[0], { path: "/trips/trip/invitations/one/ticket", signal });
  await api.inviteLink({ id:"trip", membership_revision: 3 }, "same-key", 20, current.invitation);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].body, { invitation_type: "LINK", expected_membership_revision: 3,
    max_uses: 20, replaces_invitation_id: "one", expected_invitation_version: 2 });
  assert.equal(calls[1].headers["Idempotency-Key"], "same-key");
});

test("do not show expired, exhausted, wrong, email or revoked tickets", () => {
  assert.equal(isCurrentTicket(ticket, "other", "one"), false);
  assert.equal(isCurrentTicket(ticket, "trip", "other"), false);
  assert.equal(isCurrentTicket({ ...ticket, join_code: "OTHER" }, "trip", "one"), false);
  for (const change of [{status:"REVOKED"}, {invitation_type:"EMAIL"}, {use_count:20}, {expires_at:"2000-01-01"}]) {
    assert.equal(isActiveLink({ ...invitation, ...change }), false);
    assert.equal(isCurrentTicket({ ...ticket, invitation: { ...invitation, ...change } }, "trip", "one"), false);
  }
});
