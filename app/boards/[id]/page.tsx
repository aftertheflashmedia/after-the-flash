import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isAuthed } from '@/lib/boards/session'
import { getBoard } from '@/lib/boards/queries'
import LoginForm from '../LoginForm'
import BoardEditor from './BoardEditor'

export const dynamic = 'force-dynamic'

export default async function BoardPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed())) return <LoginForm />
  const { id } = await params
  const data = await getBoard(id)
  if (!data) notFound()
  return (
    <main className="bd-wrap">
      <Link href="/boards" className="bd-back">← All boards</Link>
      <BoardEditor {...data} />
    </main>
  )
}
