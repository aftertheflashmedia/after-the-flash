'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createBoard, importBoardsJson } from './actions'

export default function HomeTools({ empty }: { empty: boolean }) {
  const router = useRouter()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [importing, setImporting] = useState(empty)
  const [json, setJson] = useState('')
  const [msg, setMsg] = useState('')
  const [pending, start] = useTransition()

  const add = () => start(async () => {
    const r = await createBoard(name)
    if (r.ok) router.push(`/boards/${r.id}`); else setMsg(r.error)
  })
  const run = () => start(async () => {
    const r = await importBoardsJson(json)
    if (r.ok) { setMsg(`Added ${r.added}, skipped ${r.skipped} that already exist.`); setJson(''); router.refresh() } else setMsg(r.error)
  })

  return (
    <section className="bd-tools">
      {adding ? (
        <div className="bd-row">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Client name" autoFocus onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button onClick={add} disabled={pending}>Create</button>
          <button className="bd-ghost" onClick={() => setAdding(false)}>Cancel</button>
        </div>
      ) : <button onClick={() => setAdding(true)}>Add board</button>}
      <button className="bd-ghost" onClick={() => setImporting((v) => !v)}>{importing ? 'Hide import' : 'Import boards'}</button>
      {importing && (
        <div className="bd-import">
          <p className="bd-meta">Paste a boards file (JSON). Boards that already exist are skipped, so your edits are never overwritten.</p>
          <textarea value={json} onChange={(e) => setJson(e.target.value)} rows={6} />
          <button onClick={run} disabled={pending || !json.trim()}>Import</button>
        </div>
      )}
      {msg && <p role="status" className="bd-meta">{msg}</p>}
    </section>
  )
}
