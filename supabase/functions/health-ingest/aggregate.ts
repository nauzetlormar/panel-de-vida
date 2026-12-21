// Convierte el JSON de HC Webhook en filas por día. Sin imports para poder probarlo en Node.

type Rec = Record<string, any>;
export type SleepPart = { end?: string; total: number; deep: number; rem: number };

// Suma noches/siestas sin contar dos veces las que se solapan (de varias partes que se tocan, cuenta la más larga).
export function sleepTotals(parts: Record<string, SleepPart>) {
  const list = Object.entries(parts).filter(([, p]) => p.end).map(([k, p]) => ({ ...p, s: new Date(k + (k.length === 16 ? ':00Z' : '')).getTime(), e: new Date(p.end!).getTime() })).sort((a, b) => a.s - b.s);
  const kept: typeof list = [];
  for (const p of list) { const last = kept[kept.length - 1];
    if (last && p.s < last.e) { if (p.total > last.total) kept[kept.length - 1] = p; } else kept.push(p); }
  return kept.reduce((a, p) => ({ total: a.total + p.total, deep: a.deep + p.deep, rem: a.rem + p.rem }), { total: 0, deep: 0, rem: 0 });
}
export type DayPatch = { step_parts: Record<string, number>; sleep_parts: Record<string, SleepPart>; resting_hr?: number };

export const dayIn = (t: string, tz: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));

// Health Connect manda los tipos como número (70) o como texto (EXERCISE_TYPE_STRENGTH_TRAINING), según la versión
const EX: Record<string, string> = { '56': 'RUNNING', '57': 'RUNNING_TREADMILL', '70': 'STRENGTH_TRAINING', '81': 'WEIGHTLIFTING', '13': 'CALISTHENICS',
  '79': 'WALKING', '37': 'HIKING', '8': 'BIKING', '9': 'BIKING_STATIONARY', '36': 'HIIT', '83': 'YOGA', '73': 'SWIMMING', '74': 'SWIMMING', '25': 'ELLIPTICAL' };
const exName = (type: unknown = '') => (EX[String(type)] ?? String(type)).replace(/^EXERCISE_TYPE_/, '');
const kindOf = (type: unknown) => { const n = exName(type);
  return /RUN/i.test(n) ? 'run' : /STRENGTH|WEIGHT|GYM|CALISTHENICS/i.test(n) ? 'gym' : /^\d*$/.test(n) ? 'otro' : n.toLowerCase(); };
// fases del sueño: 1 despierto, 3 fuera de la cama, 5 profundo, 6 REM, 7 despierto en la cama
const STAGE: Record<string, string> = { '1': 'awake', '3': 'awake', '5': 'deep', '6': 'rem', '7': 'awake' };
const stageName = (x: unknown) => (STAGE[String(x)] ?? String(x)).toLowerCase();

export function aggregate(p: Rec, tz: string) {
  const days: Record<string, DayPatch> = {};
  const day = (t: string) => (days[dayIn(t, tz)] ??= { step_parts: {}, sleep_parts: {} });

  // Las partes se guardan por hora de inicio: si el reloj reenvía el mismo tramo, se sobrescribe en vez de sumarse dos veces.
  for (const s of p.steps ?? []) day(s.start_time).step_parts[s.start_time] = s.count;

  // Mi Fitness reescribe la misma noche varias veces con un final cada vez más tarde: se guarda por hora de inicio y gana la más larga.
  for (const s of p.sleep ?? []) {
    const by = (name: string) => Math.round((s.stages ?? []).filter((x: Rec) => stageName(x.stage).includes(name))
      .reduce((a: number, x: Rec) => a + (x.duration_seconds ?? 0), 0) / 60);
    const end = new Date(s.session_end_time).getTime(), start = new Date(end - s.duration_seconds * 1000).toISOString().slice(0, 16);
    const part = { end: new Date(end).toISOString(), total: Math.round(s.duration_seconds / 60) - by('awake'), deep: by('deep'), rem: by('rem') };
    const parts = day(s.session_end_time).sleep_parts, prev = parts[start];
    if (!prev || part.total >= prev.total) parts[start] = part;
  }

  for (const r of [...(p.resting_heart_rate ?? [])].sort((a, b) => a.time.localeCompare(b.time))) day(r.time).resting_hr = r.bpm;

  const workouts = (p.exercise ?? []).map((e: Rec) => ({
    id: 'hc_' + e.start_time,
    start_at: new Date(e.start_time).toISOString(),
    day: dayIn(e.start_time, tz),
    kind: kindOf(e.type),
    title: e.title || (e.type != null ? exName(e.type).replace(/_/g, ' ').toLowerCase() : 'entreno'),
    duration_min: Math.round(e.duration_seconds ?? 0) / 60, // con segundos
    distance_km: e.distance_meters ? Math.round(e.distance_meters / 100) / 10 : null,
    source: 'watch',
  }));

  return { days, workouts };
}
