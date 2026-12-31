export type User = { email: string; roles: string[] };
export type Equipment = { id: string; assetTag: string; name: string; category: string; description: string; maxLoanHours: number; nextAvailableAt: string | null; overdue: boolean; checkedOut: boolean; inMaintenance: boolean };
export type Reservation = { id: string; equipmentId: string; assetTag: string; equipmentName: string; startAt: string; endAt: string; status: "CONFIRMED" | "CHECKED_OUT" | "RETURNED" | "CANCELLED"; purpose: string | null; overdue: boolean; overdueMinutes: number; maintenanceConflict: boolean; mine?: boolean; borrower?: { displayName: string; email: string } };
export type Maintenance = { id: string; equipmentId: string; startAt: string; endAt: string; reason: string; status: string; assetTag?: string };
export type Calendar = { reservations: Reservation[]; maintenance: Maintenance[] };
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public nextAvailableAt?: string | null, public overdue?: boolean) { super(message); }
}
function csrfCookie() { return document.cookie.split("; ").find(c => c.startsWith("XSRF-TOKEN="))?.split("=").slice(1).join("="); }
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.method && !["GET", "HEAD", "OPTIONS"].includes(init.method.toUpperCase())) {
    // Authentication clears the previous token, so refresh before every mutation.
    const tokenResponse = await fetch("/api/v1/auth/csrf", { credentials: "same-origin", cache: "no-store" });
    if (!tokenResponse.ok) throw new Error("Could not establish a secure session. Please refresh.");
    const token = csrfCookie();
    if (!token) throw new Error("CSRF cookie is unavailable. Allow cookies and refresh.");
    headers.set("X-XSRF-TOKEN", decodeURIComponent(token));
    if (typeof init.body === "string" && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`/api/v1${path}`, { ...init, headers, credentials: "same-origin", cache: "no-store" });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ code: "REQUEST_FAILED", message: "The request failed. Please try again." }));
    throw new ApiError(response.status, error.code, error.message ?? error.code, error.nextAvailableAt, error.overdue);
  }
  return response.status === 204 ? undefined as T : response.json();
}
export const stamp = (value: string) => new Date(value).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
export function localInput(date: Date) { return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
export function overdueDuration(minutes: number) { return `${Math.floor(minutes / 60)}h ${minutes % 60}m overdue`; }
