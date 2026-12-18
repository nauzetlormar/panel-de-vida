// Lo llama pg_cron cada 5 min: manda una notificación push por cada tarea cuyo aviso ya toca.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const TZ = Deno.env.get('TZ_NAME') ?? 'Europe/Madrid';
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:panel@example.com', Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

const when = (iso: string) => new Intl.DateTimeFormat('es-ES', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

Deno.serve(async req => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return new Response('unauthorized', { status: 401 });

  const { data: due, error } = await sb.from('tasks').select('*').lte('remind_at', new Date().toISOString()).eq('reminded', false).eq('done', false);
  if (error) return new Response(error.message, { status: 500 });

  let sent = 0;
  for (const t of due ?? []) {
    const { data: subs } = await sb.from('push_subs').select('*').eq('user_id', t.user_id);
    const payload = JSON.stringify({ title: '🔔 ' + t.title, body: t.due_at ? when(t.due_at) : 'Recordatorio', url: './#tareas' });
    for (const s of subs ?? []) {
      try { await webpush.sendNotification(s.sub, payload); sent++; }
      catch (e) { if ([404, 410].includes((e as { statusCode?: number }).statusCode ?? 0)) await sb.from('push_subs').delete().eq('id', s.id); } // dispositivo dado de baja
    }
    await sb.from('tasks').update({ reminded: true }).eq('id', t.id);
  }
  return Response.json({ ok: true, tasks: due?.length ?? 0, sent });
});
