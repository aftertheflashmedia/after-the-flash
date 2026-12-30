import 'server-only'
import { BOARD_FIELDS, PAYMENTS, STATUSES } from './types'

export const BUCKET = 'inspo'

export function checkUrl(u: string): string {
  const url = new URL(u.trim())
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Links must start with http or https')
  return url.toString()
}

export function cleanPatch(patch: Record<string, unknown>) {
  const out: Record<string, unknown> = {}
  for (const k of BOARD_FIELDS) {
    if (!(k in patch)) continue
    const v = patch[k]
    if (k === 'status' && !STATUSES.includes(v as never)) throw new Error('Bad status')
    if (k === 'payment' && !PAYMENTS.includes(v as never)) throw new Error('Bad payment')
    if (k === 'included') { out[k] = Array.isArray(v) ? v.map(String).filter(Boolean) : []; continue }
    if (k === 'shoot_date') { out.shoot_date = v ? String(v) : null; continue }
    out[k] = typeof v === 'string' ? v : String(v ?? '')
  }
  if (out.client !== undefined && !String(out.client).trim()) throw new Error('A board needs a name')
  return out
}

export type SeedBoard = {
  client: string; type?: string; status?: string; date?: string | null; location?: string
  next_step?: string; price_text?: string; payment_status?: string; included?: string[]
  todos?: { text: string; done?: boolean }[]; links?: { label: string; url: string }[]; notes?: string
}

