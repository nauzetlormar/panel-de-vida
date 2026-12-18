// Strava (API gratuita).
//  - Desde la app, con tu sesión: {action:'connect', code, redirect_uri} guarda los tokens tras autorizar en Strava.
//  - Desde pg_cron cada hora (x-cron-secret): trae las actividades de los últimos 8 días.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { autoHabits, saveWorkout } from '../_shared/workouts.ts';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const OWNER = Deno.env.get('OWNER_USER_ID')!;
const ID = Deno.env.get('STRAVA_CLIENT_ID')!, SECRET = Deno.env.get('STRAVA_CLIENT_SECRET')!;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: cors });

async function token(body: Record<string, string>) {
  const r = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: ID, client_secret: SECRET, ...body }),
  });
  if (!r.ok) throw new Error(`Strava token ${r.status}: ${await r.text()}`);
  const t = await r.json();
  const data = { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at };
  const { error } = await sb.from('integrations').upsert({ id: 'strava', user_id: OWNER, data });
  if (error) throw error;
  return data;
}

const kindOf = (t: string) => /Run/.test(t) ? 'run' : /Weight|Workout|Crossfit/.test(t) ? 'gym' : 'otro';

async function sync() {
  const { data: row } = await sb.from('integrations').select('data').eq('id', 'strava').maybeSingle();
  if (!row) return { skipped: 'Strava no conectado' };
  let t = row.data;
  if (t.expires_at * 1000 < Date.now() + 60e3) t = await token({ grant_type: 'refresh_token', refresh_token: t.refresh_token });

  const after = Math.floor(Date.now() / 1000) - 8 * 86400;
  const r = await fetch(`https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=100`, { headers: { Authorization: `Bearer ${t.access_token}` } });
  if (!r.ok) throw new Error(`Strava ${r.status}: ${await r.text()}`);
  const acts = await r.json();

  const days = new Set<string>();
  for (const a of acts) {
    const day = String(a.start_date_local).slice(0, 10); // ya viene en tu hora local
    days.add(day);
    await saveWorkout(sb, OWNER, {
      id: 'strava_' + a.id, start_at: a.start_date, day, kind: kindOf(a.sport_type ?? a.type), title: a.name,
      duration_min: Math.round(a.moving_time / 60), distance_km: a.distance ? Math.round(a.distance / 100) / 10 : null, source: 'strava',
    });
  }
  for (const d of days) await autoHabits(sb, OWNER, d);
  return { activities: acts.length };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.headers.get('x-cron-secret') && req.headers.get('x-cron-secret') === Deno.env.get('CRON_SECRET')) return json(await sync());

    const { data, error } = await sb.auth.getUser(req.headers.get('Authorization')?.replace('Bearer ', '') ?? '');
    if (error || data.user?.id !== OWNER) return json({ error: 'unauthorized' }, 401);
    const body = await req.json();
    if (body.action === 'connect') { await token({ grant_type: 'authorization_code', code: body.code }); return json(await sync()); }
    if (body.action === 'sync') return json(await sync());
    return json({ error: 'acción desconocida' }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
