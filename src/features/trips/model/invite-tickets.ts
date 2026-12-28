import type { Invitation, InvitationResult } from "../types";

export function isActiveLink(item: Invitation) {
  return item.invitation_type === "LINK" && item.status === "PENDING" &&
    Date.parse(item.expires_at) > Date.now() && (item.use_count ?? 0) < (item.max_uses ?? 1);
}

/** Do not display a stale response from another trip or an earlier selection. */
export function isCurrentTicket(ticket: InvitationResult, tripId: string, invitationId: string) {
  const { invitation, join_code, share_link } = ticket;
  return invitation.trip_id === tripId && invitation.id === invitationId &&
    isActiveLink(invitation) && !!join_code && !!share_link && share_link.endsWith(`#code=${join_code}`);
}
