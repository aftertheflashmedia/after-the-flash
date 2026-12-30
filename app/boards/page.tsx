import Link from 'next/link'
import { isAuthed } from '@/lib/boards/session'
import { listBoards } from '@/lib/boards/queries'
import { countdown, fmtDate, shortDate, today } from '@/lib/boards/format'
import { PAYMENT_LABEL, STATUS_LABEL, STATUSES, type Board, type Status } from '@/lib/boards/types'
import LoginForm from './LoginForm'
import HomeTools from './HomeTools'
import Shell from './Shell'

export const dynamic = 'force-dynamic'

export default async function BoardsHome() {
  if (!(await isAuthed())) return <LoginForm />

  const { boards, todos, milestones } = await listBoards()
  const byId = new Map(boards.map((b) => [b.id, b]))
  const now = today()
  const open = todos.filter((t) => !t.done)

  const items = open
    .map((t) => {
      const b = byId.get(t.board_id)
      if (!b) return null
      const remind = t.remind_on && t.remind_on <= now
      const due = t.due_on && t.due_on <= now
      return { t, b, rank: remind || due ? 0 : b.status === 'delivered' ? 2 : 1, tag: remind ? 'Reminder' : due ? 'Due' : '' }
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) =>
      a.rank - b.rank ||
      (a.b.shoot_date ?? '9999').localeCompare(b.b.shoot_date ?? '9999') ||
      a.t.position - b.t.position)
    .slice(0, 5)

  // Upcoming shoots and dated milestones, soonest first.
  const coming = [
    ...boards.filter((b) => b.shoot_date && b.shoot_date >= now && b.status !== 'delivered')
      .map((b) => ({ key: `s${b.id}`, date: b.shoot_date!, label: b.shoot_type || 'Shoot', b })),
    ...milestones.filter((m) => !m.done && m.on_date >= now && byId.has(m.board_id))
      .map((m) => ({ key: m.id, date: m.on_date, label: m.label, b: byId.get(m.board_id)! })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5)

  const groups: Record<Status, Board[]> = { lead: [], active: [], needs_check: [], delivered: [] }
  for (const b of boards) groups[b.status].push(b)

  const stats = [
    { label: 'Active', value: groups.active.length },
    { label: 'Leads', value: groups.lead.length },
    { label: 'Open to-dos', value: open.length },
    { label: 'Check payment', value: boards.filter((b) => b.payment === 'unknown').length, warn: true },
  ]

  const card = (b: Board) => {
    const mine = todos.filter((t) => t.board_id === b.id)
    const done = mine.filter((t) => t.done).length
    return (
      <Link key={b.id} href={`/boards/${b.id}`} className="bd-card" data-status={b.status}>
        <h3>{b.client}</h3>
        <p className="bd-meta">{b.shoot_type}</p>
        <p className="bd-chips">
          {b.edited_fields?.includes(`synced:${now}`) && <span className="new">Updated today</span>}
          <span>{fmtDate(b.shoot_date)}</span>
          {b.shoot_date && b.status !== 'delivered' && <span>{countdown(b.shoot_date)}</span>}
          {b.payment === 'unknown' && <span className="warn">{PAYMENT_LABEL.unknown}</span>}
        </p>
        {b.next_step && <p className="bd-next">{b.next_step}</p>}
        {mine.length > 0 && (
          <p className="bd-progress">
            <span><i style={{ width: `${(done / mine.length) * 100}%` }} /></span>
            <small>{done}/{mine.length}</small>
          </p>
        )}
      </Link>
    )
  }

  return (
    <Shell boards={boards}>
      <header className="bd-bar">
        <div>
          <p className="bd-kicker">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Chicago' })}</p>
          <h1>The Collection</h1>
        </div>
      </header>

      <HomeTools empty={boards.length === 0} />

      <dl className="bd-stats">
        {stats.map((s) => (
          <div key={s.label} className={s.warn && s.value ? 'warn' : ''}><dt>{s.label}</dt><dd>{s.value}</dd></div>
        ))}
      </dl>

      <div className="bd-duo">
        <section className="bd-panel">
          <h2>Up next</h2>
          {items.length === 0 ? <p className="bd-empty">Nothing waiting. Nice.</p> : (
            <ol className="bd-upnext">
              {items.map(({ t, b, tag }) => (
                <li key={t.id}>
                  <Link href={`/boards/${b.id}`}>
                    <span>{tag && <em className="bd-tag">{tag}</em>}{t.text}</span>
                    <small>{b.client}</small>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="bd-panel">
          <h2>Coming up</h2>
          {coming.length === 0 ? <p className="bd-empty">No dates ahead.</p> : (
            <ul className="bd-agenda">
              {coming.map((c) => {
                const d = shortDate(c.date)
                return (
                  <li key={c.key}>
                    <Link href={`/boards/${c.b.id}`}>
                      <time dateTime={c.date}><b>{d.day}</b>{d.month}</time>
                      <span>{c.b.client}<small>{c.label} · {countdown(c.date)}</small></span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="bd-pipeline">
        {STATUSES.map((s) => (
          s === 'delivered' ? (
            <details key={s} className="bd-col">
              <summary>{STATUS_LABEL[s]} <span>{groups[s].length}</span></summary>
              {groups[s].map(card)}
            </details>
          ) : (
            <section key={s} className="bd-col">
              <h2>{STATUS_LABEL[s]} <span>{groups[s].length}</span></h2>
              {groups[s].length ? groups[s].map(card) : <p className="bd-empty">None</p>}
            </section>
          )
        ))}
      </div>
    </Shell>
  )
}
