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
    if (r.ok) { setMsg(`Added ${r.added}, skipped ${r.skipped} that already exist.`); setJson(''); setImporting(false); router.refresh() } else setMsg(r.error)
  })

  return (
    <section className="bd-tools">
      <div className="bd-actions">
        {adding ? (
          <>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Client name" autoFocus onKeyDown={(e) => e.key === 'Enter' && add()} />
            <button onClick={add} disabled={pending}>Create</button>
            <button className="bd-ghost" onClick={() => setAdding(false)}>Cancel</button>
          </>
        ) : <button onClick={() => setAdding(true)}>+ Add board</button>}
        <button className="bd-ghost" onClick={() => setImporting((v) => !v)}>{importing ? 'Hide import' : 'Import'}</button>
        {msg && <span role="status" className="bd-meta">{msg}</span>}
      </div>
      {importing && (
        <div className="bd-panel bd-import">
          <h2>Bring in your clients</h2>
          <p className="bd-meta">Paste your boards file below. Boards that already exist are skipped, so your edits are never overwritten.</p>
          <textarea value={json} onChange={(e) => setJson(e.target.value)} rows={6} placeholder='{ "boards": [ … ] }' />
          <button onClick={run} disabled={pending || !json.trim()}>{pending ? 'Importing…' : 'Import'}</button>
        </div>
      )}
    </section>
  )
}
