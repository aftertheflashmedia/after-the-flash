export const STATUSES = ['lead', 'active', 'needs_check', 'delivered'] as const
export type Status = (typeof STATUSES)[number]
export const STATUS_LABEL: Record<Status, string> = {
  lead: 'Lead', active: 'Active', needs_check: 'Needs a check', delivered: 'Delivered',
}
export const PAYMENTS = ['not_invoiced', 'unpaid', 'partly_paid', 'paid', 'unknown'] as const
export type Payment = (typeof PAYMENTS)[number]
export const PAYMENT_LABEL: Record<Payment, string> = {
  not_invoiced: 'Not invoiced', unpaid: 'Unpaid', partly_paid: 'Partly paid', paid: 'Paid', unknown: 'Check payment',
}

export type Board = {
  id: string; client: string; shoot_type: string; status: Status; shoot_date: string | null
  location: string; next_step: string; last_discussed: string; ideas: string
  price_text: string; payment: Payment; included: string[]; notes: string
  edited_fields?: string[]
}
export type Todo = { id: string; board_id: string | null; text: string; done: boolean; position: number; due_on: string | null; remind_on: string | null }
export type Milestone = { id: string; board_id: string; label: string; on_date: string; done: boolean }
export type LinkRow = { id: string; board_id: string; label: string; url: string; position: number }
export type Inspo = { id: string; board_id: string; kind: 'image' | 'link'; storage_path: string | null; url: string | null; note: string; signed?: string }

/** Fields a person may edit on a board. */
export const BOARD_FIELDS = [
  'client', 'shoot_type', 'status', 'shoot_date', 'location', 'next_step', 'last_discussed',
  'ideas', 'price_text', 'payment', 'included', 'notes',
] as const
export type Money = { id: string; board_id: string | null; client: string; note: string; amount: number; paid_on: string; received: boolean }
