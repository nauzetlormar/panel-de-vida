// IA con Gemini (plan gratuito): estimar comida, resumen mensual y recomendaciones de libros, pelis y series.
import { createClient } from 'npm:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: cors });

// Si el modelo principal está saturado o sin cupo (429/5xx), prueba con el ligero, que tiene más cupo gratis.
const MODELS = [Deno.env.get('GEMINI_MODEL') ?? 'gemini-flash-latest', 'gemini-flash-lite-latest'];

async function gemini(prompt: string, asJson: boolean) {
  let last = '';
  for (const model of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY')! },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: asJson ? { responseMimeType: 'application/json' } : {} }),
    });
    if (r.ok) {
      const text = (await r.json()).candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      return asJson ? JSON.parse(text) : text.trim();
    }
    last = `Gemini ${r.status} (${model}): ${(await r.text()).slice(0, 200)}`;
    console.error(last);
    if (r.status !== 429 && r.status < 500) break;
  }
  throw new Error(last);
}

async function summary(user: string) {
  const now = new Date(), from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const f = from.toISOString().slice(0, 10), t = to.toISOString().slice(0, 10);
  const q = (table: string, col: string, sel = '*') => sb.from(table).select(sel).eq('user_id', user).gte(col, f).lt(col, t);
  const [habits, logs, health, workouts, meals, tasks, goals, entries, money] = await Promise.all([
    sb.from('habits').select('id,name').eq('user_id', user).eq('active', true),
    q('habit_logs', 'day', 'habit_id,day'),
    q('health_daily', 'day', 'day,steps,sleep_min,deep_min,rem_min,resting_hr'),
    q('workouts', 'day', 'day,kind,title,duration_min,distance_km'),
    q('meals', 'day', 'day,kcal,protein,carbs,fat'),
    q('tasks', 'due_at', 'title,done,due_at'),
    sb.from('goals').select('id,area,title,direction,target,unit').eq('user_id', user),
    sb.from('goal_entries').select('goal_id,day,value').eq('user_id', user).lt('day', t),
    q('fin_tx', 'day', 'day,amount,category'),
  ]);
  const data = { mes: f.slice(0, 7), habitos: habits.data, registros_habitos: logs.data, salud_diaria: health.data, entrenos: workouts.data,
    comidas: meals.data, tareas_con_fecha: tasks.data, objetivos: goals.data, registros_objetivos_tiempo_en_segundos: entries.data,
    movimientos_dinero_negativo_es_gasto: money.data };
  const body = await gemini(`Eres mi coach personal. Escribe en español, tono cercano y directo, el resumen de mi mes ${data.mes} a partir de estos datos JSON.
Estructura: 1) El mes en números (cumplimiento de cada hábito en %, sueño medio, pasos medios, entrenos y km, kcal medias si hay, ingresos, gastos, ahorro y las 3 categorías de más gasto). 2) Lo que fue bien. 3) Lo que flojeó.
4) Tres acciones concretas para el mes que viene. Máximo 250 palabras, sin markdown con asteriscos, usa guiones para listas. Si faltan datos de algo, no lo inventes.
DATOS: ${JSON.stringify(data)}`, false);
  const { error } = await sb.from('summaries').upsert({ id: f, user_id: user, month: f, body });
  if (error) throw error;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { action, text, kind } = await req.json();
    let user: string;
    if (req.headers.get('x-cron-secret') && req.headers.get('x-cron-secret') === Deno.env.get('CRON_SECRET')) user = Deno.env.get('OWNER_USER_ID')!;
    else {
      const { data, error } = await sb.auth.getUser(req.headers.get('Authorization')?.replace('Bearer ', '') ?? '');
      if (error || !data.user) return json({ error: 'unauthorized' }, 401);
      user = data.user.id;
    }

    if (action === 'meal') {
      if (!text || String(text).length > 500) return json({ error: 'texto vacío o demasiado largo' }, 400);
      const r = await gemini(`Estima la información nutricional de esta comida tal como la describe una persona en España: "${text}".
Si no indica cantidades, asume raciones normales. Responde SOLO JSON: {"kcal": entero, "protein": gramos enteros, "carbs": gramos enteros, "fat": gramos enteros}`, true);
      return json({ kcal: Math.round(r.kcal), protein: Math.round(r.protein), carbs: Math.round(r.carbs), fat: Math.round(r.fat) });
    }
    if (action === 'recommend') {
      const isBook = kind === 'book';
      const { data, error } = isBook ? await sb.from('books').select('title,author,status').eq('user_id', user)
        : await sb.from('shows').select('title,kind,status').eq('user_id', user);
      if (error) throw error;
      const r = await gemini(`Eres un recomendador de ${isBook ? 'libros' : 'películas y series'} para una persona en España. Esto es lo que ha ${isBook ? 'leído o está leyendo' : 'visto o está viendo'} (JSON): ${JSON.stringify(data)}.
Recomiéndale UN título nuevo que no esté en la lista y que encaje con sus gustos. Usa el título con el que se conoce en España.
Responde SOLO JSON: {"title": texto, ${isBook ? '"author": texto,' : '"kind": "peli" o "serie",'} "why": una frase corta en español de por qué le gustará}`, true);
      return json({ title: String(r.title ?? '').slice(0, 200), author: isBook && r.author ? String(r.author).slice(0, 120) : null,
        kind: isBook ? 'book' : r.kind === 'peli' ? 'peli' : 'serie', why: String(r.why ?? '').slice(0, 300) });
    }
    if (action === 'summary') { await summary(user); return json({ ok: true }); }
    return json({ error: 'acción desconocida' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
