// Funciones puras (sin DOM), probadas en test/lib.test.mjs.

export const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const monthStart = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;

export function yearPct(d) {
  const start = new Date(d.getFullYear(), 0, 1), end = new Date(d.getFullYear() + 1, 0, 1);
  return Math.floor(((d - start) / (end - start)) * 100);
}

// Días seguidos con el hábito hecho. Si hoy aún no está hecho, la racha cuenta desde ayer.
export function streak(daysDone, today) {
  const set = new Set(daysDone);
  let d = set.has(ymd(today)) ? today : addDays(today, -1), n = 0;
  while (set.has(ymd(d))) { n++; d = addDays(d, -1); }
  return n;
}

// Momento del aviso a partir de la fecha de la tarea. mode: none | 1h | eve (día anterior 20:00) | morning (mismo día 9:00)
export function remindAt(due, mode) {
  if (!due || mode === 'none') return null;
  const d = new Date(due);
  if (mode === '1h') return new Date(d - 3600e3);
  if (mode === 'eve') { const x = addDays(d, -1); x.setHours(20, 0, 0, 0); return x; }
  if (mode === 'morning') { const x = new Date(d); x.setHours(9, 0, 0, 0); return x; }
  return null;
}

export const fmtMin = m => m == null ? '–' : `${Math.floor(m / 60)}h ${pad(m % 60)}`;

export const weekStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return addDays(x, -((x.getDay() + 6) % 7)); }; // lunes
export const dayOfYear = d => Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(d.getFullYear(), 0, 1)) / 864e5);

// "54:30" → 3270 s, "1:02:10" → 3730 s, "55" → 3300 s (minutos). null si no se entiende.
export function parseTime(s) {
  if (!String(s ?? '').trim()) return null;
  const p = String(s).trim().split(':').map(Number);
  if ( p.some(n => !Number.isFinite(n) || n < 0)) return null;
  if (p.length === 1) return Math.round(p[0] * 60);
  if (p.length === 2) return p[0] * 60 + p[1];
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  return null;
}
export const fmtTime = sec => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.round(sec % 60); return (h ? `${h}:${pad(m)}` : `${m}`) + `:${pad(s)}`; };

// Progreso 0..100. Hitos: pasos hechos / total (o 100 si está marcado como conseguido).
// Cantidad 'down': bajar desde la primera marca hasta el objetivo (100 solo al alcanzarlo). 'up': último valor / objetivo.
export function goalProgress(goal, entries = [], steps = []) {
  if (goal.kind === 'hitos') {
    if (goal.done) return 100;
    const d = steps.filter(s => s.done).length;
    return steps.length ? Math.round((d / steps.length) * 100) : 0;
  }
  if (!entries.length || !goal.target) return 0;
  const vals = [...entries].sort((a, b) => a.day.localeCompare(b.day)).map(e => +e.value), t = +goal.target;
  if (goal.direction === 'down') {
    const best = Math.min(...vals), base = vals[0];
    if (best <= t) return 100;
    return Math.max(0, Math.min(99, Math.round(((base - best) / (base - t)) * 100)));
  }
  const last = goal.auto ? Math.round(vals.reduce((a, v) => a + v, 0) * 100) / 100 : vals.at(-1); // automático: se acumula
  return last >= t ? 100 : Math.max(0, Math.min(99, Math.round((last / t) * 100)));
}

// Columnas para eventos que se solapan en un mismo día (como Google Calendar). evs: [{id, s, e}] en minutos.
export function layoutDay(evs) {
  const out = {}, sorted = [...evs].sort((a, b) => a.s - b.s || b.e - a.e);
  let group = [], cols = [], groupEnd = -1;
  const flush = () => { group.forEach(id => { out[id].cols = cols.length; }); group = []; cols = []; };
  for (const ev of sorted) {
    if (ev.s >= groupEnd) { flush(); groupEnd = -1; }
    let col = cols.findIndex(end => end <= ev.s);
    if (col < 0) { col = cols.length; cols.push(ev.e); } else cols[col] = ev.e;
    out[ev.id] = { col }; group.push(ev.id); groupEnd = Math.max(groupEnd, ev.e);
  }
  flush();
  return out;
}

// Festivos nacionales de España del año: fijos + Viernes Santo (Pascua por el algoritmo de Meeus). { 'aaaa-mm-dd': nombre }
export function holidays(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const easter = new Date(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
  const fixed = { '01-01': 'Año Nuevo', '01-06': 'Reyes', '05-01': 'Día del Trabajo', '08-15': 'Asunción', '10-12': 'Fiesta Nacional',
    '11-01': 'Todos los Santos', '12-06': 'Constitución', '12-08': 'Inmaculada', '12-25': 'Navidad' };
  return { ...Object.fromEntries(Object.entries(fixed).map(([md, n]) => [`${y}-${md}`, n])), [ymd(addDays(easter, -2))]: 'Viernes Santo' };
}

// Producto comprado hace más de una hora
export const shopExpired = (x, now = Date.now()) => !!(x.done && x.done_at) && now - new Date(x.done_at) > 36e5;

// Aportaciones automáticas a un objetivo en un año. auto: 'run' (km de las carreras) | 'tx:200' (transferencias enviadas de 200 € exactos;
// el banco no dice a quién van, por eso se reconocen por el importe).
export function autoEntries(goal, workouts, tx, year) {
  const inYear = x => x.day.startsWith(String(year));
  if (goal.auto === 'run') return workouts.filter(w => w.kind === 'run' && +w.distance_km > 0 && inYear(w)).map(w => ({ day: w.day, value: +w.distance_km }));
  if (goal.auto?.startsWith('tx:')) return tx.filter(t => +t.amount === -goal.auto.slice(3) && /transferencia/i.test(t.description ?? '') && inYear(t)).map(t => ({ day: t.day, value: -t.amount }));
  return [];
}

// Días de un evento semanal, de day a until (AAAA-MM-DD, incluidos). Sin until: solo day.
// shortcut: como máximo 53 (un año), porque cada repetición es una fila; pasar a una regla si se necesitan series sin fin.
export function weeklyDays(day, until) {
  const out = [day];
  for (let d = addDays(new Date(day + 'T12:00'), 7); until && ymd(d) <= until && out.length < 53; d = addDays(d, 7)) out.push(ymd(d));
  return out;
}

// Rejilla de la Agenda: minutos del día ↔ píxeles. Con la madrugada unida (open = false), de 00:00 a 06:00 ocupa lo mismo que una hora.
export const NIGHT = 360;
export const minToY = (m, hourH, open) => { const n = open ? 6 * hourH : hourH; return m < NIGHT ? (m / NIGHT) * n : n + ((m - NIGHT) / 60) * hourH; };
export const yToMin = (y, hourH, open) => { const n = open ? 6 * hourH : hourH; return y < n ? (y / n) * NIGHT : NIGHT + ((y - n) / hourH) * 60; };

// Para no repetir productos: sin la cantidad entre paréntesis del final, tildes ni mayúsculas.
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const shopKey = s => plain(s.replace(/\s*\([^()]*\)\s*$/, ''));

// CSV de la lista de la compra → ['Pollo (1 kg)', …]. Separador , ; o tabulador; la cabecera es opcional (sin ella: producto, cantidad).
export function parseShopCsv(txt) {
  const src = txt.replace(/^\uFEFF/, ''), count = c => src.slice(0, 2000).split(c).length;
  const sep = [';', '\t', ','].reduce((a, c) => count(c) > count(a) ? c : a), rows = [[]];
  let cell = '', quoted = false;
  const endCell = () => { rows.at(-1).push(cell.replace(/\s+/g, ' ').trim()); cell = ''; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) { if (c !== '"') cell += c; else if (src[i + 1] === '"') { cell += c; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) endCell();
    else if (c === '\n') { endCell(); rows.push([]); }
    else cell += c;
  }
  endCell();
  const find = (r, re) => r.findIndex(x => re.test(plain(x)));
  const NAME = /^(productos?|alimentos?|ingredientes?|articulos?|items?|nombre|product|food|ingredient|name)\b/;
  const h = rows.slice(0, 6).findIndex(r => find(r, NAME) >= 0 && (r.length === 1 || r.filter(Boolean).length > 1)), head = rows[h];
  const n = head ? find(head, NAME) : 0, q = head ? find(head, /^(cantidad|cant\b|peso|gramos|quantity|qty|amount)/) : 1, u = head ? find(head, /^(unidad|uds?\b|medida|unit)/) : -1;
  const out = new Map(); // el mismo producto en varias filas: una sola línea con todas sus cantidades
  for (const r of rows.slice(h + 1)) {
    const name = (r[n] ?? '').slice(0, 120), qty = [r[q], r[u]].filter(Boolean).join(' ').slice(0, 60), k = shopKey(name);
    if (!k) continue;
    if (!out.has(k)) out.set(k, { name, qty: [] });
    if (qty) out.get(k).qty.push(qty);
  }
  return [...out.values()].map(x => x.qty.length ? `${x.name} (${x.qty.join(' + ')})` : x.name);
}
