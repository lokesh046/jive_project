import type { AdminEvent, ContactInput, ContactMessage, EventInput, EventItem } from "../types";

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function describe(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => {
        const field = Array.isArray(d?.loc) ? String(d.loc[d.loc.length - 1]).replace(/_/g, " ") : "";
        const msg = String(d?.msg ?? "invalid").replace(/^Value error, /, "");
        return field ? `${field}: ${msg}` : msg;
      })
      .join(" · ");
  }
  return "Something went wrong";
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      credentials: "include",
      ...init,
      headers: init.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...init.headers },
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Please try again.");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, describe(data?.detail));
  return data as T;
}

export type EventWhen = "upcoming" | "past" | "all";

// Share simultaneous reads from the home programme and the next-event portal.
const pendingEvents = new Map<EventWhen, Promise<EventItem[]>>();
function listEvents(when: EventWhen = "upcoming") {
  const pending = pendingEvents.get(when);
  if (pending) return pending;
  const result = request<EventItem[]>(`/events?when=${when}`).finally(() => pendingEvents.delete(when));
  pendingEvents.set(when, result);
  return result;
}

/** Tell the server a visitor pressed "Get tickets". Fire-and-forget: it must never slow down or break the
 *  link, and it counts once per visitor session for each event so repeat clicks don't inflate the number. */
export function trackTicketClick(slug: string): void {
  const key = `jive-ticket-click:${slug}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch { /* storage blocked: count it anyway */ }
  fetch(`${BASE}/api/events/${encodeURIComponent(slug)}/click`, { method: "POST", keepalive: true, credentials: "omit" }).catch(() => {});
}

export const api = {
  listEvents,
  getEvent: (slug: string) => request<EventItem>(`/events/${encodeURIComponent(slug)}`),

  heroImages: () => request<{ images: string[] }>("/site/hero-images"),
  adminHeroImages: () => request<{ images: string[] }>("/admin/site/hero-images"),
  adminSetHeroImages: (images: string[]) =>
    request<{ images: string[] }>("/admin/site/hero-images", { method: "PUT", body: JSON.stringify({ images }) }),

  contactCategories: () => request<{ categories: string[] }>("/contact/categories"),
  sendContact: (body: ContactInput) => request<{ ok: boolean }>("/contact", { method: "POST", body: JSON.stringify(body) }),
  adminContactCategories: () => request<{ categories: string[] }>("/admin/contact/categories"),
  adminSetContactCategories: (categories: string[]) =>
    request<{ categories: string[] }>("/admin/contact/categories", { method: "PUT", body: JSON.stringify({ categories }) }),
  adminContactMessages: () => request<ContactMessage[]>("/admin/contact/messages"),
  adminDeleteContactMessage: (id: number) => request<void>(`/admin/contact/messages/${id}`, { method: "DELETE" }),

  me: () => request<{ email: string }>("/auth/me"),
  googleLogin: (credential: string) =>
    request<{ email: string }>("/auth/google", { method: "POST", body: JSON.stringify({ credential }) }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),

  adminList: () => request<AdminEvent[]>("/admin/events"),
  adminGet: (id: number) => request<AdminEvent>(`/admin/events/${id}`),
  adminCreate: (body: EventInput) => request<AdminEvent>("/admin/events", { method: "POST", body: JSON.stringify(body) }),
  adminUpdate: (id: number, body: Partial<EventInput>) =>
    request<AdminEvent>(`/admin/events/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  adminDelete: (id: number) => request<void>(`/admin/events/${id}`, { method: "DELETE" }),
  upload: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<{ url: string }>("/admin/upload", { method: "POST", body: fd });
  },
};
