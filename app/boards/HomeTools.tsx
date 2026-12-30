'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createBoard } from './actions'

export default function HomeTools() {
  const router = useRouter()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')
  const [pending, start] = useTransition()

  const add = () => start(async () => {
    const r = await createBoard(name)
    if (r.ok) router.push(`/boards/${r.id}`); else setMsg(r.error)
  })

  return (
    <div className="bd-actions">
      {adding ? (
        <>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Client name" autoFocus onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button onClick={add} disabled={pending}>Create</button>
          <button className="bd-ghost" onClick={() => setAdding(false)}>Cancel</button>
        </>
      ) : <button onClick={() => setAdding(true)}>+ Add board</button>}
      {msg && <span role="status" className="bd-meta">{msg}</span>}
    </div>
  )
}
