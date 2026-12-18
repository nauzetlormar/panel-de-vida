// Convierte el JSON de HC Webhook en filas por día. Sin imports para poder probarlo en Node.

type Rec = Record<string, any>;
export type DayPatch = { step_parts: Record<string, number>; sleep_parts: Record<string, { total: number; deep: number; rem: number }>; resting_hr?: number };

export const dayIn = (t: string, tz: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));

const kindOf = (type = '') => /RUN/i.test(type) ? 'run' : /STRENGTH|WEIGHT|GYM/i.test(type) ? 'gym' : type.toLowerCase().replace(/^exercise_type_/, '') || 'otro';

export function aggregate(p: Rec, tz: string) {
  const days: Record<string, DayPatch> = {};
  const day = (t: string) => (days[dayIn(t, tz)] ??= { step_parts: {}, sleep_parts: {} });

  // Las partes se guardan por hora de inicio: si el reloj reenvía el mismo tramo, se sobrescribe en vez de sumarse dos veces.
  for (const s of p.steps ?? []) day(s.start_time).step_parts[s.start_time] = s.count;

  for (const s of p.sleep ?? []) {
    const by = (name: string) => Math.round((s.stages ?? []).filter((x: Rec) => String(x.stage).toLowerCase().includes(name))
      .reduce((a: number, x: Rec) => a + (x.duration_seconds ?? 0), 0) / 60);
    day(s.session_end_time).sleep_parts[s.session_end_time] = { total: Math.round(s.duration_seconds / 60), deep: by('deep'), rem: by('rem') };
  }

  for (const r of [...(p.resting_heart_rate ?? [])].sort((a, b) => a.time.localeCompare(b.time))) day(r.time).resting_hr = r.bpm;

  const workouts = (p.exercise ?? []).map((e: Rec) => ({
    id: 'hc_' + e.start_time,
    start_at: new Date(e.start_time).toISOString(),
    day: dayIn(e.start_time, tz),
    kind: kindOf(e.type),
    title: e.title || (e.type ? String(e.type).replace(/^EXERCISE_TYPE_/, '').replace(/_/g, ' ').toLowerCase() : 'entreno'),
    duration_min: Math.round((e.duration_seconds ?? 0) / 60),
    distance_km: e.distance_meters ? Math.round(e.distance_meters / 100) / 10 : null,
    source: 'watch',
  }));

  return { days, workouts };
}
