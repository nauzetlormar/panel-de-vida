// Recibe los datos del reloj (y de Hevy) que envía HC Webhook desde Health Connect, y los guarda por día.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { aggregate, sleepTotals } from './aggregate.ts';
import { autoHabits, saveWorkout } from '../_shared/workouts.ts';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const OWNER = Deno.env.get('OWNER_USER_ID')!;
const TZ = Deno.env.get('TZ_NAME') ?? 'Europe/Madrid';

const sum = (o: Record<string, number> = {}) => Object.values(o).reduce((a, b) => a + b, 0);

Deno.serve(async req => {
  if (req.method !== 'POST') return new Response('POST only', { status: 405 });
  // la clave puede ir en la cabecera x-api-key o en la URL (?key=…), porque HC Webhook solo pide una URL
  const key = req.headers.get('x-api-key') ?? new URL(req.url).searchParams.get('key');
  if (!key || key !== Deno.env.get('INGEST_KEY')) return new Response('unauthorized', { status: 401 });

  try {
    const { days, workouts } = aggregate(await req.json(), TZ);

    for (const [day, patch] of Object.entries(days)) {
      const { data: cur } = await sb.from('health_daily').select('*').eq('id', day).maybeSingle();
      const step_parts = { ...(cur?.step_parts ?? {}), ...patch.step_parts };
      // las partes antiguas (sin 'end') eran de antes de arreglar los duplicados: se descartan
      const sleep_parts = Object.fromEntries(Object.entries({ ...(cur?.sleep_parts ?? {}), ...patch.sleep_parts }).filter(([, p]: any) => p.end));
      const sl = Object.keys(sleep_parts).length ? sleepTotals(sleep_parts) : null;
      const { error } = await sb.from('health_daily').upsert({
        id: day, user_id: OWNER, day, step_parts, sleep_parts,
        steps: Object.keys(step_parts).length ? sum(step_parts) : cur?.steps ?? null,
        sleep_min: sl ? sl.total : cur?.sleep_min ?? null,
        deep_min: sl ? sl.deep : cur?.deep_min ?? null,
        rem_min: sl ? sl.rem : cur?.rem_min ?? null,
        resting_hr: patch.resting_hr ?? cur?.resting_hr ?? null,
      });
      if (error) throw error;
    }

    for (const w of workouts) await saveWorkout(sb, OWNER, w);
    for (const day of new Set([...Object.keys(days), ...workouts.map((w: { day: string }) => w.day)])) await autoHabits(sb, OWNER, day);

    return Response.json({ ok: true, days: Object.keys(days).length, workouts: workouts.length });
  } catch (e) {
    return new Response(String((e as Error).message ?? e), { status: 500 }); // HC Webhook reintenta si no es 2xx
  }
});
