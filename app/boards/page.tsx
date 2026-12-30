import Link from 'next/link'
import { isAuthed } from '@/lib/boards/session'
import { listBoards } from '@/lib/boards/queries'
import { fmtDate, today } from '@/lib/boards/format'
import { PAYMENT_LABEL, STATUS_LABEL, STATUSES, type Board, type Status } from '@/lib/boards/types'
import { logout } from './actions'
import LoginForm from './LoginForm'
import HomeTools from './HomeTools'

export const dynamic = 'force-dynamic'

export default async function BoardsHome() {
  if (!(await isAuthed())) return <LoginForm />

  const { boards, todos, milestones } = await listBoards()
  const byId = new Map(boards.map((b) => [b.id, b]))
  const now = today()

  const items = todos
    .map((t) => {
      const b = byId.get(t.board_id)
      if (!b) return null
      const remind = t.remind_on && t.remind_on <= now ? t.remind_on : null
      const due = t.due_on && t.due_on <= now ? t.due_on : null
      return { t, b, rank: remind || due ? 0 : b.status === 'delivered' ? 2 : 1, tag: remind ? 'Reminder' : due ? 'Due' : '' }
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) =>
      a.rank - b.rank ||
      (a.b.shoot_date ?? '9999').localeCompare(b.b.shoot_date ?? '9999') ||
      a.t.position - b.t.position)
    .slice(0, 5)

  const groups: Record<Status, Board[]> = { lead: [], active: [], needs_check: [], delivered: [] }
  for (const b of boards) groups[b.status].push(b)

  const nextMilestone = (id: string) =>
    milestones.filter((m) => m.board_id === id && m.on_date >= now).sort((a, b) => a.on_date.localeCompare(b.on_date))[0]

  const card = (b: Board) => {
    const ms = nextMilestone(b.id)
    return (
      <Link key={b.id} href={`/boards/${b.id}`} className="bd-card">
        <div className="bd-card-top">
          <h3>{b.client}</h3>
          {b.payment === 'unknown' && <span className="bd-flag">{PAYMENT_LABEL.unknown}</span>}
        </div>
        <p className="bd-meta">{[b.shoot_type, fmtDate(b.shoot_date)].filter(Boolean).join(' · ')}</p>
        <p className="bd-status">{STATUS_LABEL[b.status]}</p>
        {b.next_step && <p className="bd-next">{b.next_step}</p>}
        {ms && <p className="bd-meta">Next: {ms.label}, {fmtDate(ms.on_date)}</p>}
      </Link>
    )
  }

  return (
    <main className="bd-wrap">
      <header className="bd-head">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo/BLACK LOGO.png" alt="After the Flash" className="bd-logo sm" />
          <h1>Boards</h1>
        </div>
        <form action={logout}><button className="bd-ghost" type="submit">Log out</button></form>
      </header>

      <section>
        <h2 className="bd-h2">Up next</h2>
        {items.length === 0 ? <p className="bd-meta">Nothing waiting. Nice.</p> : (
          <ol className="bd-upnext">
            {items.map(({ t, b, tag }) => (
              <li key={t.id}>
                <Link href={`/boards/${b.id}`}>
                  <span>{tag && <em className="bd-tag">{tag}</em>}{t.text}</span>
                  <small>{b.client}{b.shoot_date ? ` · ${fmtDate(b.shoot_date)}` : ''}</small>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      {STATUSES.map((s) => {
        const list = groups[s]
        if (!list.length) return null
        const body = <div className="bd-grid">{list.map(card)}</div>
        return s === 'delivered' ? (
          <details key={s} className="bd-fold"><summary className="bd-h2">{STATUS_LABEL[s]} <span>{list.length}</span></summary>{body}</details>
        ) : (
          <section key={s}><h2 className="bd-h2">{STATUS_LABEL[s]} <span>{list.length}</span></h2>{body}</section>
        )
      })}

      <HomeTools empty={boards.length === 0} />
    </main>
  )
}
