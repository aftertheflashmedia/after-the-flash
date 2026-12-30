import Link from 'next/link'
import { STATUS_LABEL, STATUSES, type Board } from '@/lib/boards/types'
import { logout } from './actions'

type Nav = Pick<Board, 'id' | 'client' | 'status'>

export default function Shell({ boards, current, children }: { boards: Nav[]; current?: string; children: React.ReactNode }) {
  return (
    <div className="bd-shell">
      <aside className="bd-side">
        <Link href="/boards" className="bd-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo/WHITE LOGO.png" alt="After the Flash" />
          <span>Boards</span>
        </Link>
        <nav aria-label="Boards">
          <div className="bd-pages">
            {[['/boards', 'Hub', ''], ['/boards/money', 'Money', 'money'], ['/boards/past', 'Past shoots', 'past']].map(([href, label, key]) => (
              <Link key={href} href={href} className={(current ?? '') === key ? 'on' : ''}>{label}</Link>
            ))}
          </div>
          {STATUSES.filter((s) => s !== 'delivered').map((s) => {
            const list = boards.filter((b) => b.status === s)
            if (!list.length) return null
            return (
              <div key={s}>
                <p>{STATUS_LABEL[s]}</p>
                {list.map((b) => <Link key={b.id} href={`/boards/${b.id}`} className={current === b.id ? 'on' : ''}>{b.client}</Link>)}
              </div>
            )
          })}
        </nav>
        <form action={logout}><button type="submit">Log out</button></form>
      </aside>
      <main className="bd-main">{children}</main>
    </div>
  )
}
