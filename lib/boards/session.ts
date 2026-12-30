import 'server-only'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

export const COOKIE = 'atf_boards'
export const SESSION_DAYS = 30

const secret = () => process.env.BOARDS_SESSION_SECRET || ''

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url')
}

export function safeEqual(a: string, b: string): boolean {
  // Hash first so lengths always match and the compare is constant-time.
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return timingSafeEqual(ha, hb)
}

export function makeToken(now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ exp: now + SESSION_DAYS * 86400_000 })).toString('base64url')
  return `${payload}.${sign(payload)}`
}

export function verifyToken(token: string | undefined, now = Date.now()): boolean {
  if (!token || secret().length < 16) return false
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return false
  if (!safeEqual(sig, sign(payload))) return false
  try {
    const { exp } = JSON.parse(Buffer.from(payload, 'base64url').toString())
    return typeof exp === 'number' && exp > now
  } catch {
    return false
  }
}

export async function isAuthed(): Promise<boolean> {
  return verifyToken((await cookies()).get(COOKIE)?.value)
}

/** Call at the top of every page, server action and route that touches client data. */
export async function requireAuth(): Promise<void> {
  if (!(await isAuthed())) throw new Error('Not signed in')
}

export async function setSessionCookie() {
  ;(await cookies()).set(COOKIE, makeToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/boards',
    maxAge: SESSION_DAYS * 86400,
  })
}

export async function clearSessionCookie() {
  ;(await cookies()).delete({ name: COOKIE, path: '/boards' })
}
