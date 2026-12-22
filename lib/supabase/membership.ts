import "server-only";
import { AccessError } from "./route-client";

export function uuid(value: unknown): string {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new AccessError(400, "invalid-input", "Choose a valid invitation or member.");
  return value;
}
export function membershipError(error: { code?: string } | null) {
  if (!error) return;
  if (error.code === "42501") throw new AccessError(403, "access-denied", "Access denied. Your role or invitation may have changed. Refresh and try again.");
  if (error.code === "23505") throw new AccessError(409, "already-invited", "This account already has access or a pending invitation. Review the list before inviting again.");
  if (error.code === "22023") throw new AccessError(400, "invalid-input", "The requested membership change is not valid.");
  throw new Error("Membership operation unavailable");
}
