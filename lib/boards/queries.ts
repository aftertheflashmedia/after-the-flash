import 'server-only'
import { db } from '@/lib/db'
import { BUCKET } from './actions-core'
import type { Board, Inspo, LinkRow, Milestone, Money, Todo } from './types'

export async function listBoards() {
  const [b, t, m] = await Promise.all([
    db().from('boards').select('*').order('shoot_date', { ascending: true, nullsFirst: false }),
    db().from('todos').select('*').order('position'),
    db().from('milestones').select('*').eq('done', false),
  ])
  if (b.error || t.error || m.error) throw new Error('Could not load boards')
  return { boards: b.data as Board[], todos: t.data as Todo[], milestones: m.data as Milestone[] }
}

/** Returns null until migration 0003 has been run. */
export async function listPayments(): Promise<Money[] | null> {
  const { data, error } = await db().from('payments').select('*').order('paid_on', { ascending: false })
  if (error) return null
  return (data ?? []).map((p) => ({ ...p, amount: Number(p.amount) })) as Money[]
}

export async function navBoards() {
  const { data } = await db().from('boards').select('id, client, status').order('client')
  return (data ?? []) as Pick<Board, 'id' | 'client' | 'status'>[]
}

export async function getBoard(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data: board } = await db().from('boards').select('*').eq('id', id).maybeSingle()
  if (!board) return null
  const [t, l, i, m] = await Promise.all([
    db().from('todos').select('*').eq('board_id', id).order('position'),
    db().from('links').select('*').eq('board_id', id).order('position'),
    db().from('inspo').select('*').eq('board_id', id).order('created_at'),
    db().from('milestones').select('*').eq('board_id', id).order('on_date'),
  ])
  const inspo = (i.data ?? []) as Inspo[]
  const paths = inspo.map((x) => x.storage_path).filter((p): p is string => !!p)
  if (paths.length) {
    // Short-lived signed links: they stop working after an hour.
    const { data } = await db().storage.from(BUCKET).createSignedUrls(paths, 3600)
    const map = new Map((data ?? []).map((s) => [s.path, s.signedUrl]))
    for (const x of inspo) if (x.storage_path) x.signed = map.get(x.storage_path) ?? ''
  }
  return {
    board: board as Board,
    todos: (t.data ?? []) as Todo[],
    links: (l.data ?? []) as LinkRow[],
    inspo,
    milestones: (m.data ?? []) as Milestone[],
  }
}
