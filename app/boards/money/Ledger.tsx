'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { addPayment, deletePayment, markReceived } from '../actions'
import { fmtDate, money } from '@/lib/boards/format'
import type { Money } from '@/lib/boards/types'

export default function Ledger({ boards, payments, today }: { boards: { id: string; client: string }[]; payments: Money[]; today: string }) {
  const router = useRouter()
  const [boardId, setBoardId] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today)
  const [received, setReceived] = useState(true)
  const [note, setNote] = useState('')
  const [asking, setAsking] = useState('')
  const [err, setErr] = useState('')
  const [pending, start] = useTransition()

  const act = (p: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) => start(async () => {
    const r = await p()
    if (r.ok) { setErr(''); after?.(); router.refresh() } else setErr(r.error)
  })

  return (
    <section className="bd-panel bd-ledger">
      <h2>Payments</h2>
      <div className="bd-row">
        <select value={boardId} onChange={(e) => setBoardId(e.target.value)} aria-label="Client">
          <option value="">Client…</option>
          {boards.map((b) => <option key={b.id} value={b.id}>{b.client}</option>)}
        </select>
        <input type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" aria-label="Amount" />
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
        <select value={received ? 'yes' : 'no'} onChange={(e) => setReceived(e.target.value === 'yes')} aria-label="Status">
          <option value="yes">Received</option>
          <option value="no">Still owed</option>
        </select>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note" aria-label="Note" />
        <button disabled={pending || !boardId || !(Number(amount) > 0) || !date}
          onClick={() => act(() => addPayment({ boardId, amount: Number(amount), date, received, note }), () => { setAmount(''); setNote('') })}>Add</button>
      </div>
      {err && <p role="alert" className="bd-error">{err}</p>}
      <ul className="bd-list">
        {payments.map((p) => (
          <li key={p.id}>
            <span className="bd-grow">{p.client}{p.note && <small> · {p.note}</small>}</span>
            <span className="bd-meta">{fmtDate(p.paid_on)}</span>
            <b>{money(p.amount)}</b>
            {!p.received && <button className="bd-ghost" onClick={() => act(() => markReceived(p.id, today))}>Mark received</button>}
            {asking === p.id ? (
              <span className="bd-confirm">Sure? <button onClick={() => act(() => deletePayment(p.id))}>Yes</button><button className="bd-ghost" onClick={() => setAsking('')}>No</button></span>
            ) : <button className="bd-x" aria-label="Delete payment" onClick={() => setAsking(p.id)}>✕</button>}
          </li>
        ))}
      </ul>
    </section>
  )
}
