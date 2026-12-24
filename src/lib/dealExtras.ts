/**
 * Types and calls for the 23 Dec 2026 additions: internal files on quotations and PIs, internal PI notes, the team's reminders and the
 * relative time of the "Viewed" marker. The API decides everything (jm-masala-crm-api: attachment.service.ts, order-note.service.ts,
 * reminder.service.ts, link-views.service.ts); this file only carries the shapes and the one upload call api.ts has no method for
 * (a raw-body POST with the file name in X-File-Name).
 * API: GET/POST /quotes/:id/attachments, GET/DELETE /quotes/:id/attachments/:aid, the same under /orders/:id, GET/POST /orders/:id/notes,
 * GET /reminders.
 */
import { ApiError } from './api';
import { API_URL, hasRoute, isLive, LIVE_MODE, PROBE_ID } from './config';
import { getToken } from './session';
import { date } from './format';
import { dealExtras as w } from '@/strings/dealExtras';

export type AttachmentKind = 'buyer_po' | 'coa' | 'specification' | 'lab_report' | 'other';
export const ATTACHMENT_KINDS: AttachmentKind[] = ['buyer_po', 'coa', 'specification', 'lab_report', 'other'];
export const ATTACHMENT_ACCEPT = 'application/pdf,image/jpeg,image/png';

export interface Attachment {
  id: string; kind: AttachmentKind;
  /** Absent for a warehouse reader. */
  note?: string | null;
  name: string; content_type: string; size: number; uploaded_by_name: string; uploaded_at: string;
  /** API path of the file, e.g. /orders/:id/attachments/:aid. */
  url: string;
}
export interface AttachmentList { data: Attachment[]; max: number; max_bytes: number }

export interface PiNote { id: string; body: string; happened_at: string; user_name: string | null }

export interface QuoteReminder { kind: 'quote_expiring' | 'quote_expired'; quote_id: string; number: string; status: string; buyer_id: string; buyer_name: string; lapses_at: string; hours_left: number; grand_total: string | null; currency: string | null; viewed_at: string | null; link: string }
export interface PiReminder { kind: 'pi_expiring' | 'pi_expired'; order_id: string; order_no: string; pi_no: string | null; buyer_id: string; buyer_name: string; issued_at: string; valid_until: string; lapses_at: string; hours_left: number; grand_total: string; currency: string; link: string }
export interface PaymentReminder { kind: 'payment_overdue'; order_id: string; order_no: string; pi_no: string | null; buyer_id: string; buyer_name: string; dispatched_on: string; days_since_dispatch: number; days_overdue: number; balance: string; currency: string; link: string }
/** A stage of a PI's saved payment schedule due within 2 days (`stage_due`) or past due (`stage_overdue`), not fully received (24 Dec 2026). */
export interface StageReminder { kind: 'stage_due' | 'stage_overdue'; order_id: string; order_no: string; pi_no: string | null; buyer_id: string; buyer_name: string; stage: string; pct: string; due_on: string; days_left: number; amount: string; outstanding: string; currency: string; link: string }
export interface Reminders {
  generated_at: string;
  rules: { quote_soon_hours: number; quote_expired_window_hours: number; pi_soon_hours: number; payment_overdue_days: number; stage_soon_days?: number };
  quotes: { expiring: QuoteReminder[]; expired: QuoteReminder[] };
  pis: { expiring: PiReminder[]; expired: PiReminder[] };
  /** `stages`: payment-schedule stages (24 Dec 2026; absent from older answers). */
  payments: { overdue: PaymentReminder[]; stages?: StageReminder[] };
  count: number;
}

/** Whether a 23 Dec feature can be offered: only against the real API (sample data has none of these routes) and when the role may call it. */
export const liveRoute = (method: string, path: string): boolean => LIVE_MODE && hasRoute(method, path.replace(':id', PROBE_ID).replace(':aid', PROBE_ID));

/**
 * Uploads one attachment: POST <path>?kind=&note= with the file as the raw body, its type as Content-Type, its name in X-File-Name.
 * @throws ApiError (413 too large, 409 more than 20, 400 wrong type).
 */
export async function uploadAttachment(path: string, file: File, kind: AttachmentKind, note: string): Promise<Attachment> {
  const url = `${path}?kind=${encodeURIComponent(kind)}${note.trim() ? `&note=${encodeURIComponent(note.trim())}` : ''}`;
  if (!isLive('POST', url)) throw new ApiError(501, 'not_available', 'This is not available yet');
  const token = getToken();
  const res = await fetch(`${API_URL}${url}`, { method: 'POST', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) }, body: file });
  const data = (res.headers.get('content-type') ?? '').includes('application/json') ? await res.json().catch(() => null) : null;
  if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? 'error', data?.error?.message ?? `Upload failed (${res.status})`, data?.error?.fields);
  return data as Attachment;
}

/** "3 minutes ago", "2 hours ago", "yesterday", "4 days ago" (the date after 30 days); words from strings/dealExtras.ts. Pure. */
export function relativeTime(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return w.justNow;
  const m = Math.round(s / 60);
  if (m < 60) return w.minutesAgo(m);
  const h = Math.round(m / 60);
  if (h < 24) return w.hoursAgo(h);
  const d = Math.round(h / 24);
  if (d === 1) return w.yesterday;
  if (d <= 30) return w.daysAgo(d);
  return date(iso);
}

/** "in 3 h" / "2 h ago" from the API's hours_left. Pure. */
export function hoursPhrase(hoursLeft: number): string {
  const h = Math.abs(hoursLeft);
  const text = h < 1 ? w.minutes(Math.max(1, Math.round(h * 60))) : h < 48 ? w.hours(Math.round(h)) : w.days(Math.round(h / 24));
  return hoursLeft >= 0 ? w.inTime(text) : w.timeAgo(text);
}

/** File size for people: "820 KB", "3.4 MB". */
export function fileSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
