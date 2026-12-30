import { isAuthed } from '@/lib/boards/session'
import { listPayments, navBoards } from '@/lib/boards/queries'
import { money, today } from '@/lib/boards/format'
import LoginForm from '../LoginForm'
import Shell from '../Shell'
import Ledger from './Ledger'

export const dynamic = 'force-dynamic'

export default async function MoneyPage() {
  if (!(await isAuthed())) return <LoginForm />
  const [boards, payments] = await Promise.all([navBoards(), listPayments()])
  const now = today()

  if (!payments) {
    return (
      <Shell boards={boards} current="money">
        <header className="bd-bar"><div><p className="bd-kicker">The books</p><h1>Money</h1></div></header>
        <p className="bd-panel">One step is left before payments can be saved: run <code>supabase/migrations/0003_hub.sql</code> in the Supabase SQL Editor.</p>
      </Shell>
    )
  }

  const sum = (list: { amount: number }[]) => list.reduce((n, p) => n + p.amount, 0)
  const got = payments.filter((p) => p.received)
  const months = Array.from({ length: 6 }, (_, i) => {
    const [y, m] = now.split('-').map(Number)
    const d = new Date(Date.UTC(y, m - 6 + i, 1))
    const key = d.toISOString().slice(0, 7)
    return { key, label: d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }), total: sum(got.filter((p) => p.paid_on.startsWith(key))) }
  })
  const peak = Math.max(1, ...months.map((x) => x.total))
  const byClient = Object.entries(got.reduce<Record<string, number>>((acc, p) => ({ ...acc, [p.client]: (acc[p.client] ?? 0) + p.amount }), {}))
    .sort((a, b) => b[1] - a[1])

  const stats = [
    { label: 'Made all time', value: sum(got) },
    { label: `Made in ${now.slice(0, 4)}`, value: sum(got.filter((p) => p.paid_on.startsWith(now.slice(0, 4)))) },
    { label: 'This month', value: months[5].total },
    { label: 'Owed to us', value: sum(payments.filter((p) => !p.received)) },
  ]

  return (
    <Shell boards={boards} current="money">
      <header className="bd-bar"><div><p className="bd-kicker">The books</p><h1>Money</h1></div></header>
      <div className="bd-stats">{stats.map((s) => <div key={s.label}><span>{s.label}</span><b>{money(s.value)}</b></div>)}</div>
      <div className="bd-duo">
        <section className="bd-panel">
          <h2>Last six months</h2>
          <div className="bd-bars">
            {months.map((x) => (
              <figure key={x.key}>
                <small>{x.total ? money(x.total) : ''}</small>
                <i style={{ height: `${(x.total / peak) * 100}%` }} />
                <figcaption>{x.label}</figcaption>
              </figure>
            ))}
          </div>
        </section>
        <section className="bd-panel">
          <h2>By client</h2>
          {byClient.length === 0 ? <p className="bd-empty">No payments yet.</p> : (
            <ul className="bd-list">{byClient.map(([c, n]) => <li key={c}><span className="bd-grow">{c}</span><b>{money(n)}</b></li>)}</ul>
          )}
        </section>
      </div>
      <Ledger boards={boards} payments={payments} today={now} />
    </Shell>
  )
}
