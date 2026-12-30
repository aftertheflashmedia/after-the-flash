import Link from 'next/link'

export type CalEvent = { date: string; label: string; href: string; kind: 'shoot' | 'date' | 'todo' }

const shift = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7)
}

export default function Calendar({ month, today, events }: { month: string; today: string; events: CalEvent[] }) {
  const [y, m] = month.split('-').map(Number)
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const title = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const inMonth = events.filter((e) => e.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date))

  return (
    <section className="bd-panel bd-cal" id="calendar">
      <div className="bd-cal-head">
        <h2>{title}</h2>
        <nav aria-label="Month">
          <Link href={`/boards?m=${shift(month, -1)}`} scroll={false} aria-label="Previous month">←</Link>
          <Link href="/boards" scroll={false}>Today</Link>
          <Link href={`/boards?m=${shift(month, 1)}`} scroll={false} aria-label="Next month">→</Link>
        </nav>
      </div>
      <div className="bd-grid-cal">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <b key={d}>{d}</b>)}
        {Array.from({ length: lead }, (_, i) => <div key={`e${i}`} className="blank" />)}
        {Array.from({ length: days }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`
          return (
            <div key={date} className={date === today ? 'today' : ''}>
              <span>{i + 1}</span>
              {inMonth.filter((e) => e.date === date).map((e, n) => (
                <Link key={n} href={e.href} className={e.kind} title={e.label}>{e.label}</Link>
              ))}
            </div>
          )
        })}
      </div>
      <ul className="bd-cal-list">
        {inMonth.length === 0 && <li className="bd-empty">Nothing this month.</li>}
        {inMonth.map((e, n) => (
          <li key={n}><Link href={e.href}><b>{Number(e.date.slice(8))}</b><span>{e.label}</span></Link></li>
        ))}
      </ul>
    </section>
  )
}
