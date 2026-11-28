/** One dispatcher "Murojaatlar" list built from service tickets, disputes and driver corrections.
 * Records are never merged destructively: a dispute mirrored into a ticket (ticket.dispute_id) appears once, as the ticket. */
export type CaseStatus = "new" | "in_review" | "resolved";
export type CaseType = "ticket" | "dispute" | "correction";
export type CaseItem = { key: string; type: CaseType; id: string; status: CaseStatus; created_at: string; household_id: string | null; route_id: string | null; category?: string };
export type TicketIn = { id: string; status: string; created_at: string; household_id: string; route_id: string | null; dispute_id: string | null; category: string };
export type DisputeIn = { id: string; status: string; created_at: string; household_id: string };
export type CorrectionIn = { id: string; status: string; created_at: string };

const ticketStatus = (s: string): CaseStatus => (s === "resolved" ? "resolved" : s === "new" ? "new" : "in_review");
const disputeStatus = (s: string): CaseStatus => (s === "resolved" ? "resolved" : s === "open" ? "new" : "in_review");
const correctionStatus = (s: string): CaseStatus => (s === "pending_review" ? "new" : "resolved");

export function buildCases(tickets: TicketIn[], disputes: DisputeIn[], corrections: CorrectionIn[]): CaseItem[] {
  const mirrored = new Set(tickets.map((t) => t.dispute_id).filter((x): x is string => !!x));
  const out: CaseItem[] = [
    ...tickets.map((t) => ({ key: `t-${t.id}`, type: (t.dispute_id ? "dispute" : "ticket") as CaseType, id: t.id, status: ticketStatus(t.status), created_at: t.created_at, household_id: t.household_id, route_id: t.route_id, category: t.dispute_id ? "dispute" : t.category })),
    ...disputes.filter((d) => !mirrored.has(d.id)).map((d) => ({ key: `d-${d.id}`, type: "dispute" as CaseType, id: d.id, status: disputeStatus(d.status), created_at: d.created_at, household_id: d.household_id, route_id: null, category: "dispute" })),
    ...corrections.map((c) => ({ key: `c-${c.id}`, type: "correction" as CaseType, id: c.id, status: correctionStatus(c.status), created_at: c.created_at, household_id: null, route_id: null })),
  ];
  return out.sort((a, b) => b.created_at.localeCompare(a.created_at));
}
/** "Murojaatlar" summary count: unresolved household complaints and disputes, each issue once. */
export const openComplaintCount = (cases: CaseItem[]) => cases.filter((c) => c.type !== "correction" && c.status !== "resolved").length;
