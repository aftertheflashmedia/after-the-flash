import 'server-only'
import { createSign } from 'node:crypto'

// Creates reminder events in one shared Google Calendar using a service account.
// Does nothing (and never fails a save) until the GOOGLE_* env vars are set.
const email = () => process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL
const key = () => (process.env.GOOGLE_SERVICE_ACCOUNT_KEY || '').replace(/\\n/g, '\n')
const calId = () => process.env.GOOGLE_CALENDAR_ID

export const calendarEnabled = () => !!(email() && key() && calId())

let cached: { token: string; exp: number } | null = null

async function accessToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token
  const now = Math.floor(Date.now() / 1000)
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const head = b64({ alg: 'RS256', typ: 'JWT' })
  const body = b64({ iss: email(), scope: 'https://www.googleapis.com/auth/calendar.events', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(key(), 'base64url')
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${body}.${sig}` }),
  })
  if (!res.ok) throw new Error('Calendar sign-in failed')
  const j = await res.json()
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 }
  return cached.token
}

async function call(method: string, path: string, body?: object) {
  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId()!)}/events${path}`, {
    method,
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok && res.status !== 404 && res.status !== 410) throw new Error('Calendar update failed')
  return res.status === 204 ? null : res.ok ? res.json() : null
}

/** Creates or moves the 9:00 AM reminder event. Returns the event id. */
export async function upsertReminder(opts: { eventId: string | null; date: string; title: string; url: string }): Promise<string> {
  const end = new Date(`${opts.date}T09:30:00`)
  const event = {
    summary: `Reminder: ${opts.title}`,
    description: opts.url,
    start: { dateTime: `${opts.date}T09:00:00`, timeZone: 'America/Chicago' },
    end: { dateTime: `${opts.date}T${end.toTimeString().slice(0, 8)}`, timeZone: 'America/Chicago' },
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }, { method: 'email', minutes: 0 }] },
  }
  if (opts.eventId) {
    const r = await call('PATCH', `/${opts.eventId}`, event)
    if (r) return opts.eventId
  }
  const r = await call('POST', '', event)
  return r.id as string
}

export async function removeReminder(eventId: string) {
  await call('DELETE', `/${eventId}`)
}
