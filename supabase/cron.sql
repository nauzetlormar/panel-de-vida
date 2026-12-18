-- Tareas automáticas. Antes de ejecutar:
--   1. Database > Extensions: activa pg_cron y pg_net.
--   2. Sustituye TU_PROYECTO (la parte de tu URL antes de .supabase.co) y TU_CRON_SECRET (el mismo que pusiste en los secretos).

-- Revisa recordatorios cada 5 minutos y manda las notificaciones que toquen.
select cron.schedule('pv-reminders', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://TU_PROYECTO.supabase.co/functions/v1/reminders',
    headers := '{"Content-Type":"application/json","x-cron-secret":"TU_CRON_SECRET"}'::jsonb,
    body := '{}'::jsonb)
$$);

-- Día 1 de cada mes a las 08:00 UTC: Gemini escribe el resumen del mes anterior.
select cron.schedule('pv-summary', '0 8 1 * *', $$
  select net.http_post(
    url := 'https://TU_PROYECTO.supabase.co/functions/v1/ai',
    headers := '{"Content-Type":"application/json","x-cron-secret":"TU_CRON_SECRET"}'::jsonb,
    body := '{"action":"summary"}'::jsonb)
$$);

-- Cada hora: trae tus actividades de Strava de los últimos 8 días.
select cron.schedule('pv-strava', '15 * * * *', $$
  select net.http_post(
    url := 'https://TU_PROYECTO.supabase.co/functions/v1/strava',
    headers := '{"Content-Type":"application/json","x-cron-secret":"TU_CRON_SECRET"}'::jsonb,
    body := '{}'::jsonb)
$$);

-- Cada 6 horas: movimientos y saldo del banco.
select cron.schedule('pv-bank', '40 */6 * * *', $$
  select net.http_post(
    url := 'https://TU_PROYECTO.supabase.co/functions/v1/bank',
    headers := '{"Content-Type":"application/json","x-cron-secret":"TU_CRON_SECRET"}'::jsonb,
    body := '{}'::jsonb)
$$);
