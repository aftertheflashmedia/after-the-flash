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
export function shortDate(d: string): { day: string; month: string } {
  const date = new Date(`${d}T00:00:00Z`)
  return {
    day: String(date.getUTCDate()),
    month: date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
  }
}
export const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n % 1 ? 2 : 0 })
