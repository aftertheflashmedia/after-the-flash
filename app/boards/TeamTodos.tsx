'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { addTodo, deleteTodo, updateTodo } from './actions'
import { fmtDate } from '@/lib/boards/format'
import type { Todo } from '@/lib/boards/types'

export default function TeamTodos({ todos }: { todos: Todo[] }) {
  const router = useRouter()
  const [text, setText] = useState('')
  const [date, setDate] = useState('')
  const [remind, setRemind] = useState(false)
  const [done, setDone] = useState<string[]>([])
  const [err, setErr] = useState('')
  const [pending, start] = useTransition()

  const act = (p: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) => start(async () => {
    const r = await p()
    if (r.ok) { setErr(''); after?.(); router.refresh() } else setErr(r.error)
  })
  const add = () => text.trim() && act(
    () => addTodo(null, text, todos.length, date || null, remind && date ? date : null),
    () => { setText(''); setDate(''); setRemind(false) })

  return (
    <section className="bd-panel">
      <h2>Our to-dos</h2>
      <ul className="bd-list">
        {todos.filter((t) => !done.includes(t.id)).map((t) => (
          <li key={t.id}>
            <label className="bd-check">
              <input type="checkbox" onChange={() => { setDone((d) => [...d, t.id]); act(() => updateTodo(t.id, { done: true })) }} />
              <span>{t.text}</span>
            </label>
            {t.due_on && <span className="bd-when">{t.remind_on ? 'Remind ' : ''}{fmtDate(t.due_on).replace(/, \d{4}$/, '')}</span>}
            <button type="button" className="bd-x" aria-label={`Delete ${t.text}`} onClick={() => act(() => deleteTodo(t.id))}>✕</button>
          </li>
        ))}
      </ul>
      <div className="bd-row bd-team">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Add a team to-do" aria-label="New team to-do" />
        <label>Due<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <button onClick={add} disabled={pending || !text.trim()}>Add</button>
      </div>
      {date && <label className="bd-inline"><input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} /> Remind us that day</label>}
      {err && <p role="alert" className="bd-error">{err}</p>}
    </section>
  )
}
