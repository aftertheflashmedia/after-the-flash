import type { Metadata } from 'next'
import './boards.css'

export const metadata: Metadata = {
  title: 'Boards',
  robots: { index: false, follow: false, nocache: true },
}

export default function BoardsLayout({ children }: { children: React.ReactNode }) {
  return <div className="bd">{children}</div>
}
