// Banco vía Enable Banking (modo gratuito restringido: solo tus cuentas, uso personal).
//  - App (tu sesión): {action:'connect', redirect_url} → URL para autorizar en tu banco.
//                     {action:'session', code}       → guarda la sesión tras autorizar y sincroniza.
//                     {action:'sync'}                → sincroniza ya.
//  - pg_cron (x-cron-secret) cada 6 h: trae movimientos y saldo.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { txFromEB } from '../_shared/finance.ts';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const OWNER = Deno.env.get('OWNER_USER_ID')!;
const API = 'https://api.enablebanking.com';
const BANK = Deno.env.get('BANK_NAME') ?? 'imagin';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: cors });

const b64url = (b: ArrayBuffer | Uint8Array | string) =>
  btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

// JWT RS256 firmado con la clave privada de tu aplicación de Enable Banking (PEM PKCS#8).
async function jwt() {
  const pem = Deno.env.get('EB_PRIVATE_KEY')!.replace(/-----[^-]+-----|\s/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const data = `${b64url(JSON.stringify({ typ: 'JWT', alg: 'RS256', kid: Deno.env.get('EB_APP_ID') }))}.${b64url(JSON.stringify({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: now, exp: now + 3600 }))}`;
  return `${data}.${b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(data)))}`;
}

async function eb(path: string, init: RequestInit = {}) {
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${await jwt()}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  if (!r.ok) throw new Error(`Enable Banking ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

const saveState = async (data: Record<string, unknown>) => {
  const { error } = await sb.from('integrations').upsert({ id: 'bank', user_id: OWNER, data });
  if (error) throw error;
};

async function connect(redirect_url: string) {
  const { aspsps } = await eb('/aspsps?country=ES&psu_type=personal');
  const bank = aspsps.find((a: { name: string }) => a.name.toLowerCase() === BANK.toLowerCase())
    ?? aspsps.find((a: { name: string }) => a.name.toLowerCase().includes(BANK.toLowerCase()));
  if (!bank) throw new Error(`Banco "${BANK}" no encontrado. Disponibles: ${aspsps.map((a: { name: string }) => a.name).join(', ').slice(0, 600)}`);
  const days = Math.min(180, Math.floor((bank.maximum_consent_validity ?? 7776000) / 86400));
  const valid_until = new Date(Date.now() + days * 86400e3).toISOString();
  const r = await eb('/auth', { method: 'POST', body: JSON.stringify({ access: { valid_until }, aspsp: { name: bank.name, country: 'ES' }, state: 'bank', redirect_url, psu_type: 'personal' }) });
  return { url: r.url };
}

async function sync() {
  const { data: row } = await sb.from('integrations').select('data').eq('id', 'bank').maybeSingle();
  if (!row?.data?.accounts?.length) return { skipped: 'Banco no conectado' };
  const st = row.data;
  const { data: known } = await sb.from('fin_tx').select('id').eq('user_id', OWNER).eq('source', 'bank');
  const seen = new Set((known ?? []).map(x => x.id));
  const from = new Date(Date.now() - (seen.size ? 30 : 365) * 86400e3).toISOString().slice(0, 10); // la 1ª vez, todo lo que dé el banco
  let added = 0, balance = 0;

  for (const acc of st.accounts as string[]) {
    let key: string | null = null;
    do {
      const r = await eb(`/accounts/${acc}/transactions?date_from=${from}${key ? `&continuation_key=${encodeURIComponent(key)}` : ''}`);
      // Solo movimientos nuevos: si cambiaste la categoría de uno, no se pisa.
      const rows = (r.transactions ?? []).filter((t: { status?: string }) => t.status !== 'PDNG').map((t: Record<string, unknown>) => txFromEB(t, acc)).filter((t: { id: string }) => !seen.has(t.id));
      if (rows.length) {
        const { error } = await sb.from('fin_tx').upsert(rows.map((x: Record<string, unknown>) => ({ ...x, user_id: OWNER })));
        if (error) throw error;
        rows.forEach((x: { id: string }) => seen.add(x.id)); added += rows.length;
      }
      key = r.continuation_key ?? null;
    } while (key);
    const { balances } = await eb(`/accounts/${acc}/balances`);
    const b = balances?.find((x: { balance_type: string }) => ['CLBD', 'ITAV', 'CLAV', 'XPCD'].includes(x.balance_type)) ?? balances?.[0];
    balance += Number(b?.balance_amount?.amount ?? 0);
  }
  await saveState({ ...st, balance, synced_at: new Date().toISOString() });

  // Aviso automático para renovar el permiso del banco 5 días antes de que caduque.
  if (st.valid_until && new Date(st.valid_until).getTime() - Date.now() < 10 * 86400e3) {
    const due = new Date(new Date(st.valid_until).getTime() - 5 * 86400e3); due.setUTCHours(9, 0, 0, 0);
    await sb.from('tasks').upsert({ id: 'bank_renew_' + st.valid_until.slice(0, 10), user_id: OWNER, title: '🏦 Renovar conexión del banco (Finanzas → Conectar banco)', due_at: due.toISOString(), remind_at: due.toISOString(), reminded: false, done: false }, { ignoreDuplicates: true });
  }
  return { added, balance };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.headers.get('x-cron-secret') && req.headers.get('x-cron-secret') === Deno.env.get('CRON_SECRET')) return json(await sync());

    const { data, error } = await sb.auth.getUser(req.headers.get('Authorization')?.replace('Bearer ', '') ?? '');
    if (error || data.user?.id !== OWNER) return json({ error: 'unauthorized' }, 401);
    const body = await req.json();
    if (body.action === 'connect') return json(await connect(body.redirect_url));
    if (body.action === 'session') {
      const s = await eb('/sessions', { method: 'POST', body: JSON.stringify({ code: body.code }) });
      await saveState({ session_id: s.session_id, accounts: (s.accounts ?? []).map((a: { uid: string }) => a.uid), valid_until: s.access?.valid_until });
      return json(await sync());
    }
    if (body.action === 'sync') return json(await sync());
    return json({ error: 'acción desconocida' }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
