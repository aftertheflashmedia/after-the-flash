'use server'

import { createHash, randomUUID } from 'node:crypto'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'
import { clearSessionCookie, requireAuth, safeEqual, setSessionCookie } from '@/lib/boards/session'
import { calendarEnabled, removeReminder, upsertReminder } from '@/lib/boards/calendar'
import { markDeleted } from '@/lib/boards/sync'
import { BUCKET, checkUrl, cleanPatch } from '@/lib/boards/actions-core'

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string }
const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : 'Something went wrong' })

// ---------- password wall ----------
const WINDOW_MIN = 15
const MAX_PER_IP = 5
const GLOBAL_SOFT_CAP = 40

export async function login(_prev: { error?: string } | undefined, form: FormData): Promise<{ error?: string }> {
  const pass = process.env.BOARDS_PASSWORD
  if (!pass || (process.env.BOARDS_SESSION_SECRET || '').length < 16) return { error: 'Sign-in is not available.' }
  const h = await headers()
  const ip = (h.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
  const ip_hash = createHash('sha256').update(`${ip}|${process.env.BOARDS_SESSION_SECRET}`).digest('hex')
  const since = new Date(Date.now() - WINDOW_MIN * 60_000).toISOString()

  try {
    const mine = await db().from('login_attempts').select('id', { count: 'exact', head: true }).eq('ip_hash', ip_hash).gte('attempted_at', since)
    if (mine.error) return { error: 'Sign-in is not available.' }
    if ((mine.count ?? 0) >= MAX_PER_IP) return { error: 'Too many tries. Wait 15 minutes and try again.' }

    // Many wrong tries across all IPs slows everyone down but never locks the team out.
    const all = await db().from('login_attempts').select('id', { count: 'exact', head: true }).gte('attempted_at', since)
    if ((all.count ?? 0) >= GLOBAL_SOFT_CAP) await new Promise((r) => setTimeout(r, 3000))
  } catch {
    return { error: 'Sign-in is not available.' }
  }

  if (!safeEqual(String(form.get('password') ?? ''), pass)) {
    await db().from('login_attempts').insert({ ip_hash })
    return { error: 'That password is not right.' }
  }
  await db().from('login_attempts').delete().eq('ip_hash', ip_hash)
  await setSessionCookie()
  redirect('/boards')
}

export async function logout() {
  await clearSessionCookie()
  redirect('/boards')
}

// ---------- boards ----------
export async function createBoard(client: string): Promise<Result<{ id: string }>> {
  try {
    await requireAuth()
    if (!client.trim()) throw new Error('Add a name first')
    const { data, error } = await db().from('boards').insert({ client: client.trim() }).select('id').single()
    if (error) throw error
    revalidatePath('/boards')
    return { ok: true, id: data.id }
  } catch (e) { return fail(e) }
}

export async function updateBoard(id: string, patch: Record<string, unknown>): Promise<Result> {
  try {
    await requireAuth()
    const clean = cleanPatch(patch)
    const keys = Object.keys(clean)
    if (!keys.length) return { ok: true }
    const { data: cur } = await db().from('boards').select('edited_fields').eq('id', id).single()
    const edited = Array.from(new Set([...(cur?.edited_fields ?? []), ...keys]))
    const { error } = await db().from('boards').update({ ...clean, edited_fields: edited, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) throw error
    return { ok: true }
  } catch (e) { return fail(e) }
}

export async function deleteBoard(id: string): Promise<Result> {
  try {
    await requireAuth()
    if (calendarEnabled()) {
      const { data: ev } = await db().from('todos').select('calendar_event_id').eq('board_id', id).not('calendar_event_id', 'is', null)
      await Promise.all((ev ?? []).map((r) => removeReminder(r.calendar_event_id as string).catch(() => {})))
    }
    const { data } = await db().from('inspo').select('storage_path').eq('board_id', id).not('storage_path', 'is', null)
    const paths = (data ?? []).map((r) => r.storage_path as string)
    if (paths.length) await db().storage.from(BUCKET).remove(paths)
    const { data: gone } = await db().from('boards').select('client, seed_key').eq('id', id).single()
    if (gone) await markDeleted(gone.client, gone.seed_key)
    const { error } = await db().from('boards').delete().eq('id', id)
    if (error) throw error
    revalidatePath('/boards')
    return { ok: true }
  } catch (e) { return fail(e) }
}

// ---------- to-dos ----------
export async function addTodo(boardId: string | null, text: string, position: number, due_on: string | null = null, remind_on: string | null = null): Promise<Result<{ id: string }>> {
  try {
    await requireAuth()
    if (!text.trim()) throw new Error('Write something first')
    const { data, error } = await db().from('todos').insert({ board_id: boardId, text: text.trim(), position, due_on: due_on || null, remind_on: remind_on || null }).select('id').single()
    if (error) throw new Error(boardId ? 'Could not add it' : 'Team to-dos need the one-time database step first')
    if (remind_on && calendarEnabled()) await syncReminder(data.id).catch(() => {})
    return { ok: true, id: data.id }
  } catch (e) { return fail(e) }
}

export async function updateTodo(id: string, patch: { text?: string; done?: boolean; due_on?: string | null; remind_on?: string | null }): Promise<Result> {
  try {
    await requireAuth()
    const p: Record<string, unknown> = {}
    if (patch.text !== undefined) p.text = String(patch.text)
    if (patch.done !== undefined) p.done = !!patch.done
    if (patch.due_on !== undefined) p.due_on = patch.due_on || null
    if (patch.remind_on !== undefined) p.remind_on = patch.remind_on || null
    const { error } = await db().from('todos').update(p).eq('id', id)
    if (error) throw error
    if (calendarEnabled() && ('remind_on' in p || 'done' in p || 'text' in p)) {
      try { await syncReminder(id) } catch { return { ok: false, error: 'Saved, but the calendar did not update.' } }
    }
    return { ok: true }
  } catch (e) { return fail(e) }
}

/** Keeps the Google Calendar reminder in step with a to-do's reminder date. */
async function syncReminder(todoId: string) {
  const { data: t } = await db().from('todos').select('id, text, done, remind_on, calendar_event_id, board_id').eq('id', todoId).single()
  if (!t) return
  if (t.remind_on && !t.done) {
    const b = t.board_id ? (await db().from('boards').select('client').eq('id', t.board_id).single()).data : null
    const base = process.env.BOARDS_BASE_URL || 'https://aftertheflashmedia.vercel.app'
    const eventId = await upsertReminder({ eventId: t.calendar_event_id, date: t.remind_on, title: `${t.text} (${b?.client ?? 'Team'})`, url: t.board_id ? `${base}/boards/${t.board_id}` : `${base}/boards` })
    if (eventId !== t.calendar_event_id) await db().from('todos').update({ calendar_event_id: eventId }).eq('id', t.id)
  } else if (t.calendar_event_id) {
    await removeReminder(t.calendar_event_id)
    await db().from('todos').update({ calendar_event_id: null }).eq('id', t.id)
  }
}

export async function deleteTodo(id: string): Promise<Result> {
  try {
    await requireAuth()
    const { data: t } = await db().from('todos').select('calendar_event_id').eq('id', id).single()
    const { error } = await db().from('todos').delete().eq('id', id)
    if (error) throw error
    if (t?.calendar_event_id && calendarEnabled()) await removeReminder(t.calendar_event_id).catch(() => {})
    return { ok: true }
  } catch (e) { return fail(e) }
}

export async function reorderTodos(ids: string[]): Promise<Result> {
  try {
    await requireAuth()
    await Promise.all(ids.map((id, position) => db().from('todos').update({ position }).eq('id', id)))
    return { ok: true }
  } catch (e) { return fail(e) }
}

// ---------- date frame (milestones) ----------
export async function addMilestone(boardId: string, label: string, on_date: string): Promise<Result<{ id: string }>> {
  try {
    await requireAuth()
    if (!label.trim() || !on_date) throw new Error('Add a label and a date')
    const { data, error } = await db().from('milestones').insert({ board_id: boardId, label: label.trim(), on_date }).select('id').single()
    if (error) throw error
    return { ok: true, id: data.id }
  } catch (e) { return fail(e) }
}

export async function updateMilestone(id: string, patch: { label?: string; on_date?: string; done?: boolean }): Promise<Result> {
  try {
    await requireAuth()
    const p: Record<string, unknown> = {}
    if (patch.label !== undefined) p.label = patch.label
    if (patch.on_date) p.on_date = patch.on_date
    if (patch.done !== undefined) p.done = !!patch.done
    const { error } = await db().from('milestones').update(p).eq('id', id)
    if (error) throw error
    return { ok: true }
  } catch (e) { return fail(e) }
}

export async function deleteMilestone(id: string): Promise<Result> {
  try {
    await requireAuth()
    const { error } = await db().from('milestones').delete().eq('id', id)
    if (error) throw error
    return { ok: true }
  } catch (e) { return fail(e) }
}

// ---------- links ----------
export async function addLink(boardId: string, label: string, url: string, position: number): Promise<Result<{ id: string; url: string }>> {
  try {
    await requireAuth()
    const clean = checkUrl(url)
    const { data, error } = await db().from('links').insert({ board_id: boardId, label: label.trim() || new URL(clean).hostname, url: clean, position }).select('id').single()
    if (error) throw error
    return { ok: true, id: data.id, url: clean }
  } catch (e) { return fail(e) }
}

export async function deleteLink(id: string): Promise<Result> {
  try {
    await requireAuth()
    const { error } = await db().from('links').delete().eq('id', id)
    if (error) throw error
    return { ok: true }
  } catch (e) { return fail(e) }
}

// ---------- inspo ----------
/** Hands the browser a one-time upload link for the private bucket. */
export async function createUploadUrl(boardId: string, ext: string): Promise<Result<{ path: string; signedUrl: string }>> {
  try {
    await requireAuth()
    const safe = ext.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5)
    if (!['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(safe)) throw new Error('Use a JPG, PNG, WebP or HEIC photo')
    const path = `${boardId}/${randomUUID()}.${safe}`
    const { data, error } = await db().storage.from(BUCKET).createSignedUploadUrl(path)
    if (error || !data) throw error ?? new Error('Upload failed')
    return { ok: true, path, signedUrl: data.signedUrl }
  } catch (e) { return fail(e) }
}

export async function saveInspoImage(boardId: string, path: string, note: string): Promise<Result<{ id: string; signed: string }>> {
  try {
    await requireAuth()
    if (!path.startsWith(`${boardId}/`)) throw new Error('Bad path')
    const { data, error } = await db().from('inspo').insert({ board_id: boardId, kind: 'image', storage_path: path, note }).select('id').single()
    if (error) throw error
    const s = await db().storage.from(BUCKET).createSignedUrl(path, 3600)
    return { ok: true, id: data.id, signed: s.data?.signedUrl ?? '' }
  } catch (e) { return fail(e) }
}

export async function addInspoLink(boardId: string, url: string, note: string): Promise<Result<{ id: string; url: string }>> {
  try {
    await requireAuth()
    const clean = checkUrl(url)
    const { data, error } = await db().from('inspo').insert({ board_id: boardId, kind: 'link', url: clean, note }).select('id').single()
    if (error) throw error
    return { ok: true, id: data.id, url: clean }
  } catch (e) { return fail(e) }
}

export async function updateInspoNote(id: string, note: string): Promise<Result> {
  try {
    await requireAuth()
    const { error } = await db().from('inspo').update({ note }).eq('id', id)
    if (error) throw error
    return { ok: true }
  } catch (e) { return fail(e) }
}

export async function deleteInspo(id: string): Promise<Result> {
  try {
    await requireAuth()
    const { data } = await db().from('inspo').select('storage_path').eq('id', id).single()
    if (data?.storage_path) await db().storage.from(BUCKET).remove([data.storage_path])
    const { error } = await db().from('inspo').delete().eq('id', id)
    if (error) throw error
    return { ok: true }
  } catch (e) { return fail(e) }
}

// ---------- money ----------
export async function addPayment(p: { boardId: string; amount: number; date: string; received: boolean; note: string }): Promise<Result> {
  try {
    await requireAuth()
    if (!(p.amount > 0) || !p.date) throw new Error('Add an amount and a date')
    const { data: b } = await db().from('boards').select('client').eq('id', p.boardId).single()
    if (!b) throw new Error('Pick a client')
    const { error } = await db().from('payments').insert({ board_id: p.boardId, client: b.client, amount: p.amount, paid_on: p.date, received: !!p.received, note: p.note })
    if (error) throw new Error('Could not save the payment')
    return { ok: true }
  } catch (e) { return fail(e) }
}

export async function markReceived(id: string, date: string): Promise<Result> {
  try {
    await requireAuth()
    const { error } = await db().from('payments').update({ received: true, paid_on: date }).eq('id', id)
    if (error) throw new Error('Could not save')
    return { ok: true }
  } catch (e) { return fail(e) }
}

export async function deletePayment(id: string): Promise<Result> {
  try {
    await requireAuth()
    const { error } = await db().from('payments').delete().eq('id', id)
    if (error) throw new Error('Could not delete')
    return { ok: true }
  } catch (e) { return fail(e) }
}
