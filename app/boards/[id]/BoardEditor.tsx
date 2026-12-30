'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import * as A from '../actions'
import { countdown, dateInText, dueLabel, fmtDate } from '@/lib/boards/format'
import { PAYMENTS, PAYMENT_LABEL, STATUSES, STATUS_LABEL, type Board, type Inspo, type LinkRow, type Milestone, type Todo } from '@/lib/boards/types'

type R = { ok: true } | { ok: false; error: string }

// Signed, expiring links can't go through next/image optimisation.
function Pic({ src, alt }: { src: string; alt: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" />
}

function Confirm({ label, onYes }: { label: string; onYes: () => void }) {
  const [ask, setAsk] = useState(false)
  if (!ask) return <button type="button" className="bd-x" aria-label={label} onClick={() => setAsk(true)}>{label}</button>
  return (
    <span className="bd-confirm">
      Sure? <button type="button" onClick={onYes}>Yes</button> <button type="button" className="bd-ghost" onClick={() => setAsk(false)}>No</button>
    </span>
  )
}

// `wrap` is a one-line value that wraps onto more lines instead of being cut off.
function Text({ value, onSave, multi, wrap, ...rest }: { value: string; onSave: (v: string) => void; multi?: boolean; wrap?: boolean } & Record<string, unknown>) {
  const [v, setV] = useState(value)
  const box = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px` }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [v])
  const done = () => { if (v !== value) onSave(v) }
  const common = { value: v, onChange: (e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => setV(e.target.value), onBlur: done, ...rest }
  if (wrap) return <textarea ref={box} rows={1} {...common} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />
  return multi ? <textarea rows={3} {...common} /> : <input {...common} />
}

export default function BoardEditor(props: { board: Board; todos: Todo[]; links: LinkRow[]; inspo: Inspo[]; milestones: Milestone[] }) {
  const router = useRouter()
  const [b, setB] = useState(props.board)
  const [todos, setTodos] = useState(props.todos)
  const [links, setLinks] = useState(props.links)
  const [inspo, setInspo] = useState(props.inspo)
  const [ms, setMs] = useState(props.milestones)
  const [err, setErr] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState('')

  async function run<T extends R>(p: Promise<T>): Promise<T | null> {
    try {
      const r = await p
      if (!r.ok) { setErr(r.error.startsWith('Saved') ? r.error : `Couldn't save: ${r.error}`); return null }
      setErr(''); setSaved(true); setTimeout(() => setSaved(false), 1500)
      return r
    } catch { setErr("Couldn't save. Check your connection and try again."); return null }
  }

  const setField = <K extends keyof Board>(k: K, v: Board[K]) => { setB((x) => ({ ...x, [k]: v })); void run(A.updateBoard(b.id, { [k]: v })) }

  // to-dos
  const [newTodo, setNewTodo] = useState('')
  const addTodo = async () => {
    const text = newTodo.trim(); if (!text) return
    const r = await run(A.addTodo(b.id, text, todos.length)); if (!r || !('id' in r)) return
    setTodos([...todos, { id: r.id, board_id: b.id, text, done: false, position: todos.length, due_on: null, remind_on: null }]); setNewTodo('')
  }
  const [openTodo, setOpenTodo] = useState('')
  const patchTodo = (id: string, p: Partial<Todo>) => { setTodos((t) => t.map((x) => (x.id === id ? { ...x, ...p } : x))); void run(A.updateTodo(id, p)) }
  const move = (i: number, d: number) => {
    const n = [...todos]; const j = i + d; if (j < 0 || j >= n.length) return
    ;[n[i], n[j]] = [n[j], n[i]]; setTodos(n); void run(A.reorderTodos(n.map((x) => x.id)))
  }

  // date frame
  const [mLabel, setMLabel] = useState(''); const [mDate, setMDate] = useState('')
  const addMs = async () => {
    const r = await run(A.addMilestone(b.id, mLabel, mDate)); if (!r || !('id' in r)) return
    setMs([...ms, { id: r.id, board_id: b.id, label: mLabel.trim(), on_date: mDate, done: false }].sort((a, c) => a.on_date.localeCompare(c.on_date))); setMLabel(''); setMDate('')
  }

  // links
  const [lLabel, setLLabel] = useState(''); const [lUrl, setLUrl] = useState('')
  const addLink = async () => {
    const r = await run(A.addLink(b.id, lLabel, lUrl, links.length)); if (!r || !('id' in r)) return
    setLinks([...links, { id: r.id, board_id: b.id, label: lLabel.trim() || r.url, url: r.url, position: links.length }]); setLLabel(''); setLUrl('')
  }

  // inspo
  const fileRef = useRef<HTMLInputElement>(null)
  const [iUrl, setIUrl] = useState(''); const [iNote, setINote] = useState('')
  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    for (const f of Array.from(files)) {
      setBusy(`Uploading ${f.name}…`)
      try {
        let blob: Blob = f; let ext = (f.name.split('.').pop() || 'jpg').toLowerCase()
        if (/heic|heif/i.test(f.type) || ext === 'heic' || ext === 'heif') {
          const heic2any = (await import('heic2any')).default
          const out = await heic2any({ blob: f, toType: 'image/jpeg', quality: 0.85 })
          blob = Array.isArray(out) ? out[0] : out; ext = 'jpg'
        }
        const u = await run(A.createUploadUrl(b.id, ext)); if (!u || !('path' in u)) continue
        const fd = new FormData(); fd.append('cacheControl', '3600'); fd.append('', blob)
        const res = await fetch(u.signedUrl, { method: 'PUT', body: fd })
        if (!res.ok) { setErr("Couldn't upload that photo. Try again."); continue }
        const s = await run(A.saveInspoImage(b.id, u.path, '')); if (!s || !('id' in s)) continue
        setInspo((x) => [...x, { id: s.id, board_id: b.id, kind: 'image', storage_path: u.path, url: null, note: '', signed: s.signed }])
      } catch { setErr("Couldn't upload that photo. Try again.") }
    }
    setBusy(''); if (fileRef.current) fileRef.current.value = ''
  }
  const addInspoLink = async () => {
    const r = await run(A.addInspoLink(b.id, iUrl, iNote)); if (!r || !('id' in r)) return
    setInspo([...inspo, { id: r.id, board_id: b.id, kind: 'link', storage_path: null, url: r.url, note: iNote }]); setIUrl(''); setINote('')
  }

  const open = todos.filter((t) => !t.done).length
  const stepDue = dateInText(b.next_step)
  const notion = links.find((l) => /^https:\/\/([\w-]+\.)*notion\.(com|so|site)\//.test(l.url))
  const place = b.location && !/\b(home|house|tbd)\b/i.test(b.location) ? b.location : ''
  return (
    <article className="bd-board">
      <div className="bd-toast" aria-live="polite">{err ? <span className="bd-err">{err}</span> : saved ? <span>Saved</span> : null}</div>

      <header className="bd-panel bd-top">
        <div className="bd-top-row">
          <Text className="bd-title" value={b.client} aria-label="Client" onSave={(v) => v.trim() ? setField('client', v) : setErr('A board needs a name')} />
          <select aria-label="Status" className="bd-pill" data-status={b.status} value={b.status} onChange={(e) => setField('status', e.target.value as Board['status'])}>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
          {notion && <a className="bd-jump" href={notion.url} target="_blank" rel="noopener noreferrer">Notion page ↗</a>}
        </div>
        <div className="bd-fields">
          <label>Shoot<Text value={b.shoot_type} onSave={(v) => setField('shoot_type', v)} /></label>
          <label>Shoot date{b.shoot_date ? ` · ${countdown(b.shoot_date).toLowerCase()}` : ''}<input type="date" value={b.shoot_date ?? ''} onChange={(e) => setField('shoot_date', e.target.value || null)} /></label>
          <div className="bd-wide bd-place">
            <label>Location<Text wrap value={b.location} onSave={(v) => setField('location', v)} /></label>
            {place && <a className="bd-jump" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`} target="_blank" rel="noopener noreferrer">Map ↗</a>}
          </div>
        </div>
      </header>

      <section className="bd-hero">
        <div>
          <h2>Next step</h2>
          {stepDue && <span>{dueLabel(stepDue)}</span>}
        </div>
        <Text multi value={b.next_step} placeholder="The one biggest thing" aria-label="Next step" onSave={(v) => setField('next_step', v)} />
      </section>

      <div className="bd-cols">
        <div className="bd-stack">
        <section className="bd-panel o-todo">
          <h2>To do <span>{open} open</span></h2>
          {todos.length > 0 && <p className="bd-progress"><span><i style={{ width: `${((todos.length - open) / todos.length) * 100}%` }} /></span><small>{todos.length - open}/{todos.length}</small></p>}
          <ul className="bd-list">
            {todos.map((t, i) => (
              <li key={t.id} className="bd-todo">
                <input type="checkbox" checked={t.done} aria-label="Done" onChange={(e) => patchTodo(t.id, { done: e.target.checked })} />
                <Text wrap className={t.done ? 'bd-done' : ''} value={t.text} aria-label="To do" onSave={(v) => patchTodo(t.id, { text: v })} />
                {openTodo !== t.id && t.due_on && <span className="bd-when">Due {fmtDate(t.due_on).replace(/, \d{4}$/, '')}</span>}
              {openTodo !== t.id && t.remind_on && <span className="bd-when">Remind {fmtDate(t.remind_on).replace(/, \d{4}$/, '')}</span>}
              <button type="button" className="bd-x" aria-label="Dates and options" aria-expanded={openTodo === t.id} onClick={() => setOpenTodo(openTodo === t.id ? '' : t.id)}>•••</button>
              {openTodo === t.id && (
                <div className="bd-todo-meta">
                  <label>Due<input type="date" value={t.due_on ?? ''} onChange={(e) => patchTodo(t.id, { due_on: e.target.value || null })} /></label>
                  <label>Remind<input type="date" value={t.remind_on ?? ''} onChange={(e) => patchTodo(t.id, { remind_on: e.target.value || null })} /></label>
                  <button type="button" className="bd-x" aria-label="Move up" onClick={() => move(i, -1)}>↑</button>
                  <button type="button" className="bd-x" aria-label="Move down" onClick={() => move(i, 1)}>↓</button>
                  <Confirm label="Delete" onYes={() => { setTodos(todos.filter((x) => x.id !== t.id)); void run(A.deleteTodo(t.id)) }} />
                </div>
              )}
            </li>
            ))}
          </ul>
          <div className="bd-row">
            <input value={newTodo} onChange={(e) => setNewTodo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addTodo()} placeholder="Add a to-do" />
            <button onClick={addTodo} disabled={!newTodo.trim()}>Add</button>
          </div>
        </section>
        <section className="bd-panel o-inspo">
          <h2>Inspo</h2>
          <div className="bd-inspo">
            {inspo.map((x) => (
              <figure key={x.id}>
                {x.kind === 'image' ? (
                  x.signed ? <Pic src={x.signed} alt={x.note || 'Inspo'} /> : <div className="bd-noimg">Image link expired. Reload.</div>
                ) : (
                  <a className="bd-linkcard" href={x.url ?? '#'} target="_blank" rel="noopener noreferrer">{x.url ? new URL(x.url).hostname.replace('www.', '') : 'Link'} ↗</a>
                )}
                <Text value={x.note} placeholder="Note" onSave={(v) => { setInspo((l) => l.map((y) => y.id === x.id ? { ...y, note: v } : y)); void run(A.updateInspoNote(x.id, v)) }} />
                <Confirm label="Delete" onYes={() => { setInspo(inspo.filter((y) => y.id !== x.id)); void run(A.deleteInspo(x.id)) }} />
              </figure>
            ))}
          </div>
          <div className="bd-row">
            <input ref={fileRef} type="file" accept="image/*,.heic,.heif" multiple onChange={(e) => upload(e.target.files)} />
            {busy && <span className="bd-meta">{busy}</span>}
          </div>
          <div className="bd-row">
            <input value={iUrl} onChange={(e) => setIUrl(e.target.value)} placeholder="Paste an Instagram, Pinterest or YouTube link" />
            <input value={iNote} onChange={(e) => setINote(e.target.value)} placeholder="Short note" />
            <button onClick={addInspoLink} disabled={!iUrl.trim()}>Add link</button>
          </div>
        </section>
        <details className="bd-panel bd-fold o-notes" open={b.notes.length < 200 && b.notes.split('\n').length <= 3}>
          <summary>Notes</summary>
          <Text multi value={b.notes} onSave={(v) => setField('notes', v)} />
        </details>
        </div>
        <div className="bd-stack">
        <section className="bd-panel o-deal">
          <h2>The deal</h2>
          <div className="bd-fields">
            <label>Price<Text value={b.price_text} onSave={(v) => setField('price_text', v)} /></label>
            <label>Payment
              <select value={b.payment} className={b.payment === 'unknown' ? 'bd-warn' : ''} onChange={(e) => setField('payment', e.target.value as Board['payment'])}>
                {PAYMENTS.map((p) => <option key={p} value={p}>{PAYMENT_LABEL[p]}</option>)}
              </select>
            </label>
          </div>
          <label className="bd-block">Included (one per line)
            <Text multi value={b.included.join('\n')} onSave={(v) => setField('included', v.split('\n').map((s) => s.trim()).filter(Boolean))} />
          </label>
        </section>
        <section className="bd-panel o-dates">
          <h2>Dates</h2>
          <ul className="bd-list bd-timeline">
            {ms.map((m) => (
              <li key={m.id}>
                <label className="bd-check"><input type="checkbox" checked={m.done} onChange={(e) => { setMs(ms.map((x) => x.id === m.id ? { ...x, done: e.target.checked } : x)); void run(A.updateMilestone(m.id, { done: e.target.checked })) }} />
                  <span className={m.done ? 'bd-done' : ''}>{m.label}</span></label>
                <span className="bd-meta">{fmtDate(m.on_date)}</span>
                <Confirm label="Delete" onYes={() => { setMs(ms.filter((x) => x.id !== m.id)); void run(A.deleteMilestone(m.id)) }} />
              </li>
            ))}
          </ul>
          <div className="bd-row">
            <input value={mLabel} onChange={(e) => setMLabel(e.target.value)} placeholder="Shoot, edit due, delivery…" />
            <input type="date" value={mDate} onChange={(e) => setMDate(e.target.value)} />
            <button onClick={addMs} disabled={!mLabel.trim() || !mDate}>Add</button>
          </div>
        </section>
        <section className="bd-panel o-talk">
          <h2>Last discussed</h2>
          <Text multi value={b.last_discussed} placeholder="What we covered on the last call" onSave={(v) => setField('last_discussed', v)} />
          <h2>Our ideas</h2>
          <Text multi value={b.ideas} placeholder="Shots, looks, songs" onSave={(v) => setField('ideas', v)} />
        </section>
        <section className="bd-panel o-links">
          <h2>Links</h2>
          <ul className="bd-list">
            {links.map((l) => (
              <li key={l.id}>
                <a href={l.url} target="_blank" rel="noopener noreferrer">{l.label} ↗</a>
                <Confirm label="Delete" onYes={() => { setLinks(links.filter((x) => x.id !== l.id)); void run(A.deleteLink(l.id)) }} />
              </li>
            ))}
          </ul>
          <div className="bd-row">
            <input value={lLabel} onChange={(e) => setLLabel(e.target.value)} placeholder="Label (Notion, Drive…)" />
            <input value={lUrl} onChange={(e) => setLUrl(e.target.value)} placeholder="https://…" />
            <button onClick={addLink} disabled={!lUrl.trim()}>Add</button>
          </div>
        </section>
        </div>
      </div>

      <footer className="bd-foot">
        <Confirm label="Delete this board" onYes={async () => { const r = await run(A.deleteBoard(b.id)); if (r) router.push('/boards') }} />
      </footer>
    </article>
  )
}
