import { safeEqual } from '@/lib/boards/session'
import { applySync, snapshot, type SyncBoard } from '@/lib/boards/sync'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Used by the scheduled Claude task that fills boards from Notion and call notes.
// Needs `Authorization: Bearer <BOARDS_SYNC_TOKEN>`. Off when the token is unset.
function allowed(req: Request): boolean {
  const token = process.env.BOARDS_SYNC_TOKEN || ''
  if (token.length < 24) return false
  return safeEqual(req.headers.get('authorization') ?? '', `Bearer ${token}`)
}

const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' }
const denied = () => Response.json({ error: 'Not allowed' }, { status: 401, headers })

export async function GET(req: Request) {
  if (!allowed(req)) return denied()
  try {
    return Response.json({ boards: await snapshot() }, { headers })
  } catch {
    return Response.json({ error: 'Could not read boards' }, { status: 500, headers })
  }
}

export async function POST(req: Request) {
  if (!allowed(req)) return denied()
  let list: SyncBoard[]
  try {
    list = (await req.json()).boards
    if (!Array.isArray(list) || list.length > 100) throw new Error()
  } catch {
    return Response.json({ error: 'Send { "boards": [ ... ] }' }, { status: 400, headers })
  }
  return Response.json(await applySync(list), { headers })
}
