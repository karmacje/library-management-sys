export type MembershipData = {
  members: { id: string; email: string; role: "admin" | "staff" }[];
  invitations: { id: string; email: string; status: "pending" | "accepted" | "cancelled"; delivery: "sending" | "sent" | "failed" | "existing-account"; expires_at: string }[];
};
