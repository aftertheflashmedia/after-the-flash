import Link from 'next/link'
import { isAuthed } from '@/lib/boards/session'
import { listBoards, listPayments } from '@/lib/boards/queries'
import { countdown, dateInText, dueLabel, fmtDate, money, today } from '@/lib/boards/format'
import { PAYMENT_LABEL, STATUS_LABEL, STATUSES, type Board, type Status } from '@/lib/boards/types'
import LoginForm from './LoginForm'
import HomeTools from './HomeTools'
import Shell from './Shell'
import Calendar, { type CalEvent } from './Calendar'
import TeamTodos from './TeamTodos'

export const dynamic = 'force-dynamic'

export default async function BoardsHome({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  if (!(await isAuthed())) return <LoginForm />

  const [{ boards, todos, milestones }, payments, { m }] = await Promise.all([listBoards(), listPayments(), searchParams])
  const byId = new Map(boards.map((b) => [b.id, b]))
  const now = today()
  const open = todos.filter((t) => !t.done)

  const items = open
    .map((t) => {
      const b = byId.get(t.board_id ?? '')
      if (!b) return null
      const remind = t.remind_on && t.remind_on <= now
      const due = t.due_on && t.due_on <= now
      if (b.status === 'delivered' && !remind && !due) return null
      return { t, b, rank: remind || due ? 0 : 1, tag: remind ? 'Reminder' : due ? 'Due' : '' }
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) =>
      a.rank - b.rank ||
      (a.b.shoot_date ?? '9999').localeCompare(b.b.shoot_date ?? '9999') ||
      a.t.position - b.t.position)
    .slice(0, 5)

  const groups: Record<Status, Board[]> = { lead: [], active: [], needs_check: [], delivered: [] }
  for (const b of boards) groups[b.status].push(b)

  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(m ?? '') ? m! : now.slice(0, 7)
  // Finished boards keep their shoot day but drop their deadlines. A date that falls on
  // the shoot day is folded into the shoot's line so it isn't listed twice.
  const live = milestones.filter((x) => byId.has(x.board_id) && byId.get(x.board_id)!.status !== 'delivered')
  const onShootDay = (x: (typeof live)[number]) => x.on_date === byId.get(x.board_id)!.shoot_date
  const events: CalEvent[] = [
    ...boards.filter((b) => b.shoot_date).map((b) => {
      const same = live.filter((x) => x.board_id === b.id && onShootDay(x)).map((x) => x.label)
      return { date: b.shoot_date!, label: `${b.client}: ${[b.shoot_type || 'shoot', ...same].join(' · ')}`, href: `/boards/${b.id}`, kind: 'shoot' as const }
    }),
    ...live.filter((x) => !onShootDay(x)).map((x) => ({ date: x.on_date, label: `${byId.get(x.board_id)!.client}: ${x.label}`, href: `/boards/${x.board_id}`, kind: 'date' as const })),
    ...open.filter((t) => t.due_on || t.remind_on).map((t) => ({ date: (t.due_on ?? t.remind_on)!, label: t.text, href: t.board_id ? `/boards/${t.board_id}` : '/boards', kind: 'todo' as const })),
  ]

  const got = (payments ?? []).filter((p) => p.received)
  const sum = (list: { amount: number }[]) => list.reduce((n, p) => n + p.amount, 0)
  const stats = [
    { label: `Made in ${now.slice(0, 4)}`, value: payments ? money(sum(got.filter((p) => p.paid_on.startsWith(now.slice(0, 4))))) : '—', href: '/boards/money' },
    { label: 'Owed to us', value: payments ? money(sum(payments.filter((p) => !p.received))) : '—', href: '/boards/money' },
    { label: 'Active shoots', value: String(groups.active.length), href: '/boards#pipeline' },
    { label: 'Past shoots', value: String(groups.delivered.length), href: '/boards/past' },
  ]

  const card = (b: Board) => {
    const mine = todos.filter((t) => t.board_id === b.id)
    const done = mine.filter((t) => t.done).length
    const stepDue = dateInText(b.next_step)
    return (
      <Link key={b.id} href={`/boards/${b.id}`} className="bd-card" data-status={b.status}>
        <h3>{b.client}</h3>
        <p className="bd-meta">{b.shoot_type}</p>
        <p className="bd-chips">
          {b.edited_fields?.includes(`synced:${now}`) && <span className="new">Updated today</span>}
          {b.shoot_date && <span>Shoot {fmtDate(b.shoot_date)} · {countdown(b.shoot_date).toLowerCase()}</span>}
          {!b.shoot_date && <span>No shoot date</span>}
          {b.payment === 'unknown' && <span className="warn">{PAYMENT_LABEL.unknown}</span>}
        </p>
        {b.next_step && <p className="bd-next">{b.next_step}{stepDue && <em className="bd-due">{dueLabel(stepDue)}</em>}</p>}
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
        <HomeTools />
      </header>

      <div className="bd-stats">
        {stats.map((s) => (
          <Link key={s.label} href={s.href}><span>{s.label}</span><b>{s.value}</b></Link>
        ))}
      </div>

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
        <TeamTodos todos={open.filter((t) => !t.board_id)} />
      </div>

      <Calendar month={month} today={now} events={events} />

      <div className="bd-pipeline" id="pipeline">
        {STATUSES.filter((s) => s !== 'delivered').map((s) => (
          <section key={s} className="bd-col">
            <h2>{STATUS_LABEL[s]} <span>{groups[s].length}</span></h2>
            {groups[s].length ? groups[s].map(card) : <p className="bd-empty">None</p>}
          </section>
        ))}
      </div>
      <p className="bd-more"><Link href="/boards/past">See past shoots ({groups.delivered.length}) →</Link></p>
    </Shell>
  )
}
