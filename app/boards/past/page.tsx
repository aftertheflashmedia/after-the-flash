import Link from 'next/link'
import { isAuthed } from '@/lib/boards/session'
import { listBoards, listPayments } from '@/lib/boards/queries'
import { fmtDate, money } from '@/lib/boards/format'
import { PAYMENT_LABEL } from '@/lib/boards/types'
import LoginForm from '../LoginForm'
import Shell from '../Shell'

export const dynamic = 'force-dynamic'

export default async function PastShoots() {
  if (!(await isAuthed())) return <LoginForm />
  const [{ boards }, payments] = await Promise.all([listBoards(), listPayments()])
  const past = boards.filter((b) => b.status === 'delivered').sort((a, b) => (b.shoot_date ?? '').localeCompare(a.shoot_date ?? ''))

  return (
    <Shell boards={boards} current="past">
      <header className="bd-bar"><div><p className="bd-kicker">The archive</p><h1>Past shoots</h1></div></header>
      {past.length === 0 ? <p className="bd-empty">No finished shoots yet. Set a board to Delivered and it shows up here.</p> : (
        <div className="bd-past">
          {past.map((b) => {
            const paid = (payments ?? []).filter((p) => p.board_id === b.id && p.received).reduce((n, p) => n + p.amount, 0)
            return (
              <Link key={b.id} href={`/boards/${b.id}`} className="bd-card">
                <h3>{b.client}</h3>
                <p className="bd-meta">{b.shoot_type}</p>
                <p className="bd-chips">
                  <span>{fmtDate(b.shoot_date)}</span>
                  <span className={b.payment === 'paid' ? '' : 'warn'}>{PAYMENT_LABEL[b.payment]}</span>
                  {paid > 0 && <span>{money(paid)}</span>}
                </p>
                <p className="bd-meta">{b.location}</p>
              </Link>
            )
          })}
        </div>
      )}
    </Shell>
  )
}
