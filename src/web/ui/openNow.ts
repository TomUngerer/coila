export type Hours = { days: number[]; open_time: string; close_time: string };
const mins = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

/**
 * Is a place open, and until when? Days are 1 = Monday … 7 = Sunday; a closing time at or before the opening
 * time is the next morning, so at 00:30 on a Friday it's still Thursday's hours that count.
 * Closed, `at` is when it opens next, and `inDays` how far off that is: 0 is later today, 1 tomorrow.
 */
export function openNow(rows: Hours[], now = new Date()): { open: boolean; at?: string; inDays?: number } {
  const today = ((now.getDay() + 6) % 7) + 1;
  const yesterday = today === 1 ? 7 : today - 1;
  const time = now.getHours() * 60 + now.getMinutes();
  for (const r of rows) {
    const from = mins(r.open_time);
    const to = mins(r.close_time);
    const overnight = to <= from;
    if ((r.days.includes(today) && time >= from && (overnight || time < to)) || (overnight && r.days.includes(yesterday) && time < to)) return { open: true, at: r.close_time };
  }
  for (let inDays = 0; inDays <= 7; inDays++) {
    const day = ((today - 1 + inDays) % 7) + 1;
    const next = rows.filter((r) => r.days.includes(day) && (inDays > 0 || mins(r.open_time) > time)).sort((a, b) => mins(a.open_time) - mins(b.open_time))[0];
    if (next) return { open: false, at: next.open_time, inDays };
  }
  return { open: false };
}
