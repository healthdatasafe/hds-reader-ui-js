/** A person's day of an instant (`seconds`) where she lives: `YYYY-MM-DD`. */
export const dayOf = (seconds: number, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(seconds * 1000);

/** Noon of that day in a time zone, in seconds: the same for every reader of the chart, wherever they are. */
export function noonOf (date: string, timeZone: string): number {
  const guess = Date.parse(`${date}T12:00:00Z`);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(guess).map((p) => [p.type, p.value]));
  return (2 * guess - Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`)) / 1000;
}
