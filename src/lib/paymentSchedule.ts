/**
 * Shapes of the PI payment schedule and the Bill of Lading card (24 Dec 2026; API services/payment-schedule.ts and
 * services/bill-of-lading.service.ts). Every amount, percentage total, due date and block state comes from the API: nothing here adds
 * money up. API: GET /orders/:id (`pi.payment_schedule`, `payment_schedule`, `bill_of_lading`), PUT /orders/:id/pi (`payment_schedule`),
 * POST /orders/:id/pi/schedule/preview, PUT /orders/:id/bl, POST /orders/:id/bl/release, POST /orders/:id/bl/release/undo (admin).
 */
export const PAYMENT_TRIGGERS = ['on_confirmation', 'before_loading', 'against_documents', 'after_arrival', 'on_date'] as const;
export type PaymentTrigger = (typeof PAYMENT_TRIGGERS)[number];
/** Triggers that take a number of days after them (the API ignores days on the others). */
export const TRIGGERS_WITH_DAYS: readonly PaymentTrigger[] = ['on_confirmation', 'against_documents', 'after_arrival'];

/** One stage as stored on the PI: `pct` a decimal string ("20", "33.33"). */
export interface PaymentStage { label: string; pct: string; trigger: PaymentTrigger; due_days: number | null; due_date: string | null }

/** The live preview of the schedule editor (POST /orders/:id/pi/schedule/preview). */
export interface SchedulePreview {
  currency: string; total: string; saved_schedule: boolean; from_terms: boolean;
  /** The percentages added up by the API, and whether they make exactly 100. */
  pct_total: string; balanced: boolean;
  stages: (PaymentStage & { amount: string; due_text: string })[];
}

export type StageStatus = 'due' | 'paid' | 'part_paid' | 'overdue';
/** One stage with its amount, what is received, the due date (null while its trigger has not happened) and status. */
export interface StageView extends PaymentStage { amount: string; paid: string; outstanding: string; status: StageStatus; due_on: string | null; due_text: string }
/** The order's `payment_schedule` (office roles only; null before the PI is issued). `saved` false = read from the payment terms: its stages are never `overdue`. */
export interface ScheduleView { saved: boolean; currency: string; total: string; received: string; stages: StageView[] }

/** The order's `bill_of_lading` (export orders; null for domestic). `payment` is absent for warehouse (no amounts). */
export interface BillOfLadingT {
  bl_no: string | null; bl_date: string | null; arrived_on: string | null;
  source: 'card' | 'export_invoice' | null;
  released: { on: string | null; at: string; by_name: string | null } | null;
  override: { reason: string; by_name: string; at: string; outstanding?: string; currency: string } | null;
  lc: boolean; blocked: boolean;
  payment?: { currency: string; required: string; received: string; outstanding: string; pending: { label: string; outstanding: string }[] } | null;
  updated_by_name: string | null; updated_at: string | null;
}
