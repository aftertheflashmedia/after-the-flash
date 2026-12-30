import 'server-only'
import { createHash } from 'node:crypto'
import { db } from '@/lib/db'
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

/** Safe to run repeatedly: existing boards are skipped, so edits are never overwritten. */
export async function importSeed(boards: SeedBoard[]) {
  let added = 0, skipped = 0
  for (const b of boards) {
    const seed_key = createHash('sha256').update(`seed:${b.client.trim().toLowerCase()}`).digest('hex')
    const { data: existing } = await db().from('boards').select('id').eq('seed_key', seed_key).maybeSingle()
    if (existing) { skipped++; continue }
    const status = STATUSES.includes(b.status as never) ? b.status : 'lead'
    const payment = PAYMENTS.includes(b.payment_status as never) ? b.payment_status : 'unknown'
    const { data, error } = await db().from('boards').insert({
      seed_key, client: b.client, shoot_type: b.type ?? '', status, shoot_date: b.date || null,
      location: b.location ?? '', next_step: b.next_step ?? '', price_text: b.price_text ?? '',
      payment, included: b.included ?? [], notes: b.notes ?? '',
    }).select('id').single()
    if (error || !data) throw new Error('Import failed')
    const id = data.id as string
    if (b.todos?.length) await db().from('todos').insert(b.todos.map((t, i) => ({ board_id: id, text: t.text, done: !!t.done, position: i })))
    const links = (b.links ?? []).flatMap((l, i) => { try { return [{ board_id: id, label: l.label, url: checkUrl(l.url), position: i }] } catch { return [] } })
    if (links.length) await db().from('links').insert(links)
    added++
  }
  return { added, skipped }
}
