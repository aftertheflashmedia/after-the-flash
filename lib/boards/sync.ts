import 'server-only'
import { createHash } from 'node:crypto'
import { db } from '@/lib/db'
import { BUCKET, checkUrl, cleanPatch, type SeedBoard } from './actions-core'
import { today } from './format'
import { PAYMENTS, STATUSES } from './types'

// Merge rules for automated updates:
// - a field a person edited by hand is never overwritten, and empty values never erase anything
// - to-dos, dates and links are only ever added; one that was deleted is not added again
// - a deleted board is not recreated

const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export const boardKey = (client: string) => hash(`seed:${client.trim().toLowerCase()}`)
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
const seen = (kind: string, value: string) => `seen:${kind}:${hash(norm(value)).slice(0, 16)}`

export async function markDeleted(client: string, seedKey: string | null) {
  for (const key of new Set([seedKey, boardKey(client)])) {
    if (key) await db().storage.from(BUCKET).upload(`_deleted/${key}`, 'deleted', { upsert: true, contentType: 'text/plain' })
  }
}

export type SyncBoard = SeedBoard & {
  id?: string; last_discussed?: string; ideas?: string
  dates?: { label: string; date: string }[]
  inspo?: { url: string; note?: string }[]
}

export type SyncPayment = { client: string; amount: number; date: string; received?: boolean; note?: string }

/** Adds payments that are not already recorded. */
export async function addPayments(list: SyncPayment[]) {
  const result = { payments_added: 0, payments_skipped: 0 }
  const [have, boards] = await Promise.all([db().from('payments').select('*'), db().from('boards').select('id, client')])
  if (have.error || boards.error) throw new Error('Payments are not set up')
  const key = (c: string, a: number, d: string, n: string) => `${norm(c)}|${Number(a)}|${d}|${norm(n)}`
  const seenKeys = new Set((have.data ?? []).map((p) => key(p.client, p.amount, p.paid_on, p.note)))
  for (const p of list) {
    const note = p.note ?? ''
    const k = key(p.client ?? '', p.amount, p.date, note)
    if (!p.client?.trim() || !(Number(p.amount) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(p.date) || seenKeys.has(k)) { result.payments_skipped++; continue }
    const board = (boards.data ?? []).find((b) => norm(b.client) === norm(p.client))
    const { error } = await db().from('payments').insert({ board_id: board?.id ?? null, client: p.client.trim(), amount: Number(p.amount), paid_on: p.date, received: p.received !== false, note })
    if (error) throw new Error('Could not save payments')
    seenKeys.add(k)
    result.payments_added++
  }
  return result
}

export async function snapshot() {
  const [b, t, l, m, i] = await Promise.all([
    db().from('boards').select('*'),
    db().from('todos').select('board_id, text, done, due_on, remind_on'),
    db().from('links').select('board_id, label, url'),
    db().from('milestones').select('board_id, label, on_date, done'),
    db().from('inspo').select('board_id, url, note').eq('kind', 'link'),
  ])
  if (b.error || t.error || l.error || m.error || i.error) throw new Error('Could not read boards')
  return (b.data ?? []).map(({ edited_fields, seed_key: _seed, client_visible: _cv, ...board }) => ({
    ...board,
    hand_edited: (edited_fields as string[]).filter((f) => !f.includes(':')),
    todos: (t.data ?? []).filter((x) => x.board_id === board.id),
    links: (l.data ?? []).filter((x) => x.board_id === board.id),
    dates: (m.data ?? []).filter((x) => x.board_id === board.id),
    inspo: (i.data ?? []).filter((x) => x.board_id === board.id),
  }))
}

export async function applySync(incoming: SyncBoard[]) {
  const result = { added: 0, updated: 0, unchanged: 0, skipped_deleted: 0, failed: [] as string[] }
  const removed = new Set(((await db().storage.from(BUCKET).list('_deleted', { limit: 1000 })).data ?? []).map((f) => f.name))

  for (const [i, inc] of incoming.entries()) {
    try {
      const { data: all, error } = await db().from('boards').select('*')
      if (error) throw error
      let cur = (all ?? []).find((b) => b.id === inc.id)
        ?? (all ?? []).find((b) => b.seed_key === boardKey(inc.client ?? '') || norm(b.client) === norm(inc.client ?? ''))
      let changed = false

      const fields = cleanPatch(Object.fromEntries(Object.entries({
        client: inc.client, shoot_type: inc.type, shoot_date: inc.date, location: inc.location,
        next_step: inc.next_step, last_discussed: inc.last_discussed, ideas: inc.ideas,
        price_text: inc.price_text, notes: inc.notes,
        status: STATUSES.includes(inc.status as never) ? inc.status : undefined,
        payment: PAYMENTS.includes(inc.payment_status as never) ? inc.payment_status : undefined,
        included: inc.included?.length ? inc.included : undefined,
      }).filter(([, v]) => v !== undefined && v !== null && v !== '')))

      if (!cur) {
        if (!inc.client?.trim()) throw new Error('no name')
        if (removed.has(boardKey(inc.client))) { result.skipped_deleted++; continue }
        const res = await db().from('boards').insert({ ...fields, seed_key: boardKey(inc.client) }).select('*').single()
        if (res.error) throw res.error
        cur = res.data
        result.added++
      } else {
        const patch = Object.fromEntries(Object.entries(fields).filter(([k, v]) =>
          k !== 'client' && !(k === 'status' && cur.status === 'delivered') && !cur.edited_fields.includes(k) && JSON.stringify(cur[k]) !== JSON.stringify(v)))
        if (Object.keys(patch).length) {
          const res = await db().from('boards').update(patch).eq('id', cur.id)
          if (res.error) throw res.error
          changed = true
        }
      }

      const isNew = result.added > 0 && !all?.some((b) => b.id === cur.id)
      const known = new Set<string>(cur.edited_fields ?? [])
      const [t, l, m, i] = await Promise.all([
        db().from('todos').select('text, position').eq('board_id', cur.id),
        db().from('links').select('url').eq('board_id', cur.id),
        db().from('milestones').select('label').eq('board_id', cur.id),
        db().from('inspo').select('url').eq('board_id', cur.id),
      ])

      /** Returns the items not yet on the board and never synced before, and remembers all of them. */
      const fresh = <T,>(kind: string, items: T[], key: (x: T) => string, have: string[]) => {
        const present = new Set(have.map(norm))
        return items.filter((x) => {
          const mark = seen(kind, key(x))
          const isFresh = !known.has(mark) && !present.has(norm(key(x)))
          known.add(mark)
          present.add(norm(key(x)))
          return isFresh
        })
      }

      let pos = Math.max(-1, ...(t.data ?? []).map((x) => x.position)) + 1
      const todos = fresh('todo', (inc.todos ?? []).filter((x) => x.text?.trim()), (x) => x.text, (t.data ?? []).map((x) => x.text))
        .map((x) => ({ board_id: cur.id, text: x.text.trim(), done: !!x.done, position: pos++ }))
      const links = fresh('link', (inc.links ?? []).flatMap((x) => { try { return [{ label: x.label, url: checkUrl(x.url) }] } catch { return [] } }), (x) => x.url, (l.data ?? []).map((x) => x.url))
        .map((x, n) => ({ board_id: cur.id, label: x.label || new URL(x.url).hostname, url: x.url, position: (l.data?.length ?? 0) + n }))
      const dates = fresh('date', (inc.dates ?? []).filter((x) => x.label?.trim() && /^\d{4}-\d{2}-\d{2}$/.test(x.date)), (x) => x.label, (m.data ?? []).map((x) => x.label))
        .map((x) => ({ board_id: cur.id, label: x.label.trim(), on_date: x.date }))

      const inspo = fresh('inspo', (inc.inspo ?? []).flatMap((x) => { try { return [{ note: x.note?.trim() ?? '', url: checkUrl(x.url) }] } catch { return [] } }), (x) => x.url, (i.data ?? []).flatMap((x) => (x.url ? [x.url as string] : [])))
        .map((x) => ({ board_id: cur.id, kind: 'link', url: x.url, note: x.note }))

      for (const [table, rows] of [['todos', todos], ['links', links], ['milestones', dates], ['inspo', inspo]] as const) {
        if (!rows.length) continue
        const res = await db().from(table).insert(rows as never)
        if (res.error) throw res.error
        changed = true
      }

      if (changed || isNew) {
        for (const x of known) if (x.startsWith('synced:')) known.delete(x)
        known.add(`synced:${today()}`)
      }
      await db().from('boards').update({ edited_fields: Array.from(known), ...(changed ? { updated_at: new Date().toISOString() } : {}) }).eq('id', cur.id)
      if (!isNew) { if (changed) result.updated++; else result.unchanged++ }
    } catch {
      result.failed.push(`item ${i + 1}`)
    }
  }
  return result
}
