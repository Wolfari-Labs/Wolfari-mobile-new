export function notificationDestination(data?: Record<string, unknown>) {
  const type = typeof data?.type === "string" ? data.type : "";
  const id = typeof data?.trip_id === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(data.trip_id) ? data.trip_id : undefined;
  if (type === "TRIP_INVITATION") return { screen: "invitation" as const };
  if (!id) return { screen: "notifications" as const };
  if (type === "INVITATION_ACCEPTED") return { screen: "members" as const, tripId: id };
  const target = data?.target && typeof data.target === "object" ? (data.target as Record<string, unknown>) : undefined;
  if (type.startsWith("HOLDER_HANDOVER")) return { screen: "fund-manage" as const, tripId: id, section: "handovers" as const };
  // A newer fund notification this app does not know by name.
  if (target?.screen === "FUND_MANAGEMENT") return { screen: "fund-manage" as const, tripId: id, section: target.resource_type === "HANDOVER" ? "handovers" as const : undefined };
  const screen = type === "PACKING_REMINDER" ? "packing" : type === "ACTIVITY_REMINDER" ? "itinerary" : /CONTRIBUTION|TRANSFER|CLOSURE|REFUND|FINANCE_CLOSED/.test(type) ? "fund" : type.startsWith("PRICE_") ? "price" : "overview";
  return { screen, tripId: id };
}
