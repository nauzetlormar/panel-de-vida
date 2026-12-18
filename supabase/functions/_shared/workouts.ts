// Entrenos que llegan de varias fuentes (reloj vía Health Connect, Strava) y hábitos automáticos.
// Sin imports para poder probarlo en Node (test/lib.test.mjs).

type W = Record<string, any>;
const MATCH_MS = 15 * 60e3; // misma actividad si empieza con menos de 15 min de diferencia

// Une dos registros de la misma actividad: distancia y tiempo del reloj (más preciso), nombre de Strava.
export function mergeWorkout(a: W | undefined, b: W): W {
  if (!a) return b;
  const watch = [a, b].find(x => String(x.source).includes('watch'));
  const named = [a, b].find(x => String(x.source).includes('strava'));
  const sources = [...new Set([a.source, b.source].join('+').split('+'))].sort().join('+');
  return {
    ...a,
    title: named?.title ?? a.title ?? b.title,
    kind: a.kind !== 'otro' ? a.kind : b.kind,
    duration_min: watch?.duration_min ?? a.duration_min ?? b.duration_min,
    distance_km: watch?.distance_km ?? a.distance_km ?? b.distance_km,
    start_at: a.start_at ?? b.start_at,
    source: sources,
  };
}

export function ruleMet(rule: string | null, steps: number, workoutMin: number) {
  if (rule === 'move') return workoutMin >= 30;
  if (rule?.startsWith('steps:')) return steps >= Number(rule.slice(6));
  return false;
}

export async function saveWorkout(sb: any, owner: string, w: W) {
  const t = +new Date(w.start_at);
  const { data: near, error: e1 } = await sb.from('workouts').select('*').eq('user_id', owner)
    .gte('start_at', new Date(t - MATCH_MS).toISOString()).lte('start_at', new Date(t + MATCH_MS).toISOString());
  if (e1) throw e1;
  const same = (near ?? []).find((x: W) => x.id === w.id) ?? near?.[0];
  if (same?.edited) return; // lo corregiste a mano: se respeta
  const { error } = await sb.from('workouts').upsert({ ...mergeWorkout(same, w), user_id: owner });
  if (error) throw error;
}

export async function autoHabits(sb: any, owner: string, day: string) {
  const [{ data: habits }, { data: h }, { data: ws }] = await Promise.all([
    sb.from('habits').select('id,auto_rule').eq('user_id', owner).eq('active', true).not('auto_rule', 'is', null),
    sb.from('health_daily').select('steps').eq('user_id', owner).eq('day', day).maybeSingle(),
    sb.from('workouts').select('duration_min').eq('user_id', owner).eq('day', day),
  ]);
  const mins = (ws ?? []).reduce((a: number, w: W) => a + (w.duration_min ?? 0), 0);
  for (const x of habits ?? [])
    if (ruleMet(x.auto_rule, h?.steps ?? 0, mins))
      await sb.from('habit_logs').upsert({ id: `${x.id}_${day}`, user_id: owner, habit_id: x.id, day });
}
