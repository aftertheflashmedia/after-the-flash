import { listPayments } from '@/lib/boards/queries'
import { safeEqual } from '@/lib/boards/session'
import { addPayments, applySync, snapshot, type SyncBoard, type SyncPayment } from '@/lib/boards/sync'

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
    return Response.json({ boards: await snapshot(), payments: await listPayments() }, { headers })
  } catch {
    return Response.json({ error: 'Could not read boards' }, { status: 500, headers })
  }
}

export async function POST(req: Request) {
  if (!allowed(req)) return denied()
  let list: SyncBoard[]
  let payments: SyncPayment[]
  try {
    const body = await req.json()
    list = body.boards ?? []
    payments = body.payments ?? []
    if (!Array.isArray(list) || !Array.isArray(payments) || list.length > 100 || payments.length > 500) throw new Error()
  } catch {
    return Response.json({ error: 'Send { "boards": [ ... ], "payments": [ ... ] }' }, { status: 400, headers })
  }
  const boards = await applySync(list)
  if (!payments.length) return Response.json(boards, { headers })
  try {
    return Response.json({ ...boards, ...(await addPayments(payments)) }, { headers })
  } catch {
    return Response.json({ ...boards, error: 'Payments were not saved' }, { status: 500, headers })
  }
}
