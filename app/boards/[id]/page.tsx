import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isAuthed } from '@/lib/boards/session'
import { getBoard, navBoards } from '@/lib/boards/queries'
import LoginForm from '../LoginForm'
import Shell from '../Shell'
import BoardEditor from './BoardEditor'

export const dynamic = 'force-dynamic'

export default async function BoardPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed())) return <LoginForm />
  const { id } = await params
  const [data, boards] = await Promise.all([getBoard(id), navBoards()])
  if (!data) notFound()
  return (
    <Shell boards={boards} current={id}>
      <Link href="/boards" className="bd-back">← All boards</Link>
      <BoardEditor key={id} {...data} />
    </Shell>
  )
}
