export function fmtDate(d: string | null): string {
  if (!d) return 'No date'
  const [y, m, day] = d.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })

export function daysUntil(d: string, from = today()): number {
  return Math.round((Date.parse(d) - Date.parse(from)) / 86400_000)
}
export function countdown(d: string): string {
  const n = daysUntil(d)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  return n > 0 ? `In ${n} days` : `${-n} days ago`
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const NAMED = /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.? (\d{1,2})(?:st|nd|rd|th)?\b(?:,? (\d{4}))?/i
const NUMERIC = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/

/** The date a next step names ("by January 1", "on 12/31"), or null. Without a year it means the nearest one. */
export function dateInText(text: string, from = today()): string | null {
  const named = NAMED.exec(text)
  const found = named ?? NUMERIC.exec(text)
  if (!found) return null
  const month = named ? MONTHS.indexOf(found[1].slice(0, 3).toLowerCase()) + 1 : Number(found[1])
  const day = Number(found[2])
  const iso = (y: number) => `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const real = (d: string) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d)
  if (found[3]) return real(iso(Number(found[3]))) ? iso(Number(found[3])) : null
  const year = Number(from.slice(0, 4))
  const near = [year - 1, year, year + 1].map(iso).filter(real)
  // Anything more than three months back is taken to mean next year.
  return near.find((d) => daysUntil(d, from) >= -90) ?? null
}
export function dueLabel(d: string): string {
  const n = daysUntil(d)
  if (n < 0) return n === -1 ? '1 day overdue' : `${-n} days overdue`
  return `Due ${countdown(d).toLowerCase()}`
}
export function shortDate(d: string): { day: string; month: string } {
  const date = new Date(`${d}T00:00:00Z`)
  return {
    day: String(date.getUTCDate()),
    month: date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
  }
}
export const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n % 1 ? 2 : 0 })
