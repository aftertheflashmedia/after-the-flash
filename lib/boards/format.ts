export function fmtDate(d: string | null): string {
  if (!d) return 'No date'
  const [y, m, day] = d.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })
