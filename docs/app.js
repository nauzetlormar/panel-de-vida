import { SUPABASE_URL, SUPABASE_ANON_KEY, VAPID_PUBLIC_KEY, STRAVA_CLIENT_ID, TMDB_API_KEY } from './config.js';
import { ymd, addDays, yearPct, streak, remindAt, fmtMin, pad, weekStart, dayOfYear, parseTime, fmtTime, goalProgress, layoutDay, holidays, shopExpired, autoEntries, weeklyDays, NIGHT, minToY, yToMin, parseShopCsv, shopKey } from './lib.js';

const TABLES = ['habits', 'habit_logs', 'tasks', 'cal_categories', 'notes', 'goals', 'goal_entries', 'goal_steps', 'health_daily', 'workouts', 'meals', 'summaries', 'fin_tx', 'shopping', 'wishes', 'debts', 'settings', 'books', 'shows'];
const THEMES = [['Verde neón', '#3dff9a'], ['Menta', '#3dffd8'], ['Cian', '#3dd8ff'], ['Azul', '#5b8cff'], ['Violeta', '#b07cff'],
  ['Rosa', '#ff5fb8'], ['Coral', '#ff7a5c'], ['Naranja', '#ffa53d'], ['Amarillo', '#ffe14d']];
const AREAS = ['Salud', 'Mente', 'Dinero', 'Familia'];
const UNITS = ['tiempo', 'km', 'kg', '€', 'veces'];
const FIN_CATS = ['Supermercado', 'Restaurantes', 'Transporte', 'Hogar y facturas', 'Suscripciones', 'Salud', 'Compras', 'Ocio', 'Transferencias', 'Otros', 'Nómina', 'Ingresos'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MONTHS_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WD = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const HOUR_H = 48; // px por hora en el calendario
let nightOpen = false; // la madrugada (00–06) va unida en una franja de una hora; se despliega al tocarla
const yOf = m => minToY(m, HOUR_H, nightOpen), minAt = y => yToMin(y, HOUR_H, nightOpen);
const durTxt = m => m == null ? '?' : m % 1 ? fmtTime(Math.round(m * 60)) : m + ' min';
const durIn = v => { const sec = parseTime(v); return sec ? sec / 60 : null; };
const holiday = k => holidays(+k.slice(0, 4))[k];
const C_IN = '#1bb86d', C_OUT = '#9d74ee'; // validados (daltonismo y contraste) sobre el fondo oscuro
const BELL = '<svg class="bell" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
const DEFAULT_HABITS = [
  { id: 'h_ingles', name: 'Estudiar inglés 15 min', sort: 1 },
  { id: 'h_mover', name: 'Moverme 30 min / entrenar', sort: 2, auto_rule: 'move' },
  { id: 'h_pasos', name: 'Caminar 6.000 pasos', sort: 3, auto_rule: 'steps:6000' },
  { id: 'h_leer', name: 'Leer', sort: 4 },
  { id: 'h_meditar', name: 'Meditar / sin móvil', sort: 5 },
].map(h => ({ active: true, auto_rule: null, ...h }));
const DEFAULT_CATS = [
  { id: 'c_trabajo', name: 'Trabajo / Estudio', color: '#4d9fff', sort: 1 },
  { id: 'c_salud', name: 'Salud / Médico', color: '#ff6b8a', sort: 2 },
  { id: 'c_deporte', name: 'Deporte', color: '#ffb84d', sort: 3 },
  { id: 'c_personal', name: 'Personal / Familia / Ocio', color: '#b18cff', sort: 4 },
];
const QUOTES = [
  'La disciplina es elegir entre lo que quieres ahora y lo que más quieres.', 'No tienes que ser extremo, solo constante.',
  'Pequeños pasos cada día suman grandes cambios.', 'El progreso importa más que la perfección.',
  'Lo que haces cada día importa más que lo que haces de vez en cuando.', 'Tu yo del futuro te está mirando: hazle sentir orgulloso.',
  'La motivación te pone en marcha; el hábito te mantiene en movimiento.', 'No cuentes los días, haz que los días cuenten.',
  'Si no te reta, no te cambia.', 'Hecho es mejor que perfecto.', 'Cuida tu cuerpo: es el único sitio donde vas a vivir siempre.',
  'Empieza donde estás, usa lo que tienes, haz lo que puedas.', 'Descansar también es parte del entrenamiento.',
  'Cada entrenamiento es un voto por la persona que quieres ser.', 'No esperes a tener ganas: las ganas llegan después de empezar.',
  'Lo que hoy cuesta, mañana será tu calentamiento.', 'Gana la mañana y ganarás el día.', 'Tu única competencia es quien eras ayer.',
  'Respira, enfócate y da el siguiente paso.', 'Hoy suma, aunque sea poco.', 'Menos excusas, más intentos.',
  'Una gran racha empieza con un solo día.', 'Sé paciente con los resultados y exigente con los hábitos.', 'Lo que se mide, mejora.',
  'Hazlo por la persona que serás dentro de un año.', 'Ser constante vale más que ser intenso.', 'Mente tranquila, decisiones claras.',
  'Un kilómetro más, una página más, un día más.', 'El mejor momento para empezar fue ayer; el segundo mejor es hoy.',
  'Ahorra primero, gasta después.', 'Nadie se arrepiente de un entrenamiento terminado.',
];

const S = Object.fromEntries(TABLES.map(t => [t, []]));
const prefs = () => S.settings.find(x => x.id === 'prefs')?.value ?? {};
const readGoal = () => prefs().readGoal ?? 12;
const stepsGoal = () => prefs().stepsGoal ?? 6000;
// El color se guarda también en este dispositivo para pintarlo antes de cargar los datos (sin parpadeo).
function applyTheme(c) { if (!/^#[0-9a-f]{6}$/i.test(c ?? '')) return; document.documentElement.style.setProperty('--neon', c); localStorage.setItem('pv_accent', c); }
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => crypto.randomUUID();
const today = () => ymd(new Date());
let db, view = location.hash.slice(1) || 'hoy', pendingRender = false, lastView = null;
let calMode = 'week', calOffset = 0, editW = null, editG = null, picker = null, stravaOn = false, bank = null, finOffset = 0;

/* ---------- Almacenamiento ---------- */

async function supaBackend() {
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  return {
    sb,
    session: async () => ok(await sb.auth.getSession()).session,
    // shortcut: carga todas las filas de cada tabla; con años de datos bastará, si crece mucho filtrar por fecha.
    load: async (t, cols = '*') => { // de 1000 en 1000: es el máximo que Supabase devuelve por petición
      const out = [];
      for (;;) { const page = ok(await sb.from(t).select(cols).order('id').range(out.length, out.length + 999)); out.push(...page); if (page.length < 1000) return out; }
    },
    put: async (t, row) => ok(await sb.from(t).upsert(row, { defaultToNull: false })), // si en una lista a alguna fila le falta una columna, usa su valor por defecto y no null
    del: async (t, id) => ok(await sb.from(t).delete().in('id', [id].flat())),
    fn: async (name, body) => {
      const { data, error } = await sb.functions.invoke(name, { body });
      // el mensaje real del servidor viene en el cuerpo de la respuesta, no en error.message
      if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? error.message);
      return data;
    },
    live: cb => sb.channel('pv').on('postgres_changes', { event: '*', schema: 'public' }, p => cb(p.table, p.eventType, p.new, p.old)).subscribe(),
  };
}

function demoBackend() {
  const KEY = 'pv_demo3';
  const data = JSON.parse(localStorage.getItem(KEY) || 'null') ?? demoSeed();
  data.books ??= demoBooks();
  data.shows ??= demoShows();
  const save = () => localStorage.setItem(KEY, JSON.stringify(data));
  save();
  return {
    demo: true,
    session: async () => ({ user: { email: 'demo' } }),
    load: async t => data[t] ?? [],
    put: async (t, row) => { const ids = [row].flat().map(r => r.id); data[t] = (data[t] ?? []).filter(r => !ids.includes(r.id)).concat(row); save(); },
    del: async (t, id) => { const ids = [id].flat(); data[t] = (data[t] ?? []).filter(r => !ids.includes(r.id)); save(); },
    fn: async (_, body) => {
      if (body.action === 'meal') return { kcal: 540, protein: 38, carbs: 62, fat: 14 };
      if (body.action === 'recommend') return body.kind === 'book'
        ? { title: 'El temor de un hombre sabio', author: 'Patrick Rothfuss', kind: 'book', why: 'Modo demo: aquí Gemini te recomendará según lo que has leído.' }
        : { title: 'Severance', kind: 'serie', why: 'Modo demo: aquí Gemini te recomendará según lo que has visto.' };
      const d = new Date(); d.setDate(0); const m = ymd(new Date(d.getFullYear(), d.getMonth(), 1));
      data.summaries = (data.summaries ?? []).filter(s => s.id !== m).concat({ id: m, month: m, body: 'Modo demo: aquí Gemini escribirá el resumen del mes (hábitos, sueño, entrenos, dinero, objetivos y consejos).' });
      save(); return { ok: true };
    },
    live: () => {},
  };
}

function demoBooks() {
  const y = new Date().getFullYear(), cov = id => `https://covers.openlibrary.org/b/id/${id}-M.jpg`;
  return [
    { id: uid(), title: 'El nombre del viento', author: 'Patrick Rothfuss', cover_url: cov(11480483), pages: 744, page: 212, status: 'reading', started_on: `${y}-12-01` },
    { id: uid(), title: 'Hábitos atómicos', author: 'James Clear', cover_url: cov(12539702), pages: 322, page: 322, status: 'done', finished_on: `${y}-02-20` },
    { id: uid(), title: 'Sapiens', author: 'Yuval Noah Harari', cover_url: cov(8634250), pages: 456, page: 456, status: 'done', finished_on: `${y}-06-11` },
    { id: uid(), title: 'El hombre en busca de sentido', author: 'Viktor Frankl', cover_url: cov(8516506), pages: 165, page: 165, status: 'done', finished_on: `${y}-09-03` },
  ];
}

function demoShows() {
  const y = new Date().getFullYear(), it = p => `https://is1-ssl.mzstatic.com/image/thumb/${p}/300x450bb.jpg`, tv = p => `https://static.tvmaze.com/uploads/images/medium_portrait/${p}.jpg`;
  return [
    { id: uid(), kind: 'serie', title: 'The Bear', poster_url: tv('629/1574642'), status: 'watching', updated_at: new Date().toISOString() },
    { id: uid(), kind: 'serie', title: 'Merlí', poster_url: tv('54/136936'), status: 'watching', updated_at: `${y}-11-02T20:00:00Z` },
    { id: uid(), kind: 'peli', title: 'Interstellar', poster_url: it('Video5/v4/94/0b/4e/940b4e58-6628-dfb4-2565-5521c11dcdd4/pr_source.lsr'), status: 'done', finished_on: `${y}-03-14` },
    { id: uid(), kind: 'serie', title: 'The Last of Us', poster_url: tv('563/1409008'), status: 'done', finished_on: `${y}-05-02` },
    { id: uid(), kind: 'peli', title: 'Dune: Parte dos', poster_url: it('Video211/v4/bc/97/74/bc9774a6-0ee4-c6f0-3232-26f78c04cce5/17c53c63-280a-4566-9f53-07067a894faa_DUNE_PART2_PVOD_V_DD_KA_TT_2000x3000_300dpi_ES-srgb.lsr'), status: 'done', finished_on: `${y}-09-21` },
  ];
}

function demoSeed() {
  const d = Object.fromEntries(TABLES.map(t => [t, []]));
  d.habits = DEFAULT_HABITS; d.cal_categories = DEFAULT_CATS;
  const now = new Date(), at = (n, h, m = 0) => { const x = addDays(now, n); x.setHours(h, m, 0, 0); return x.toISOString(); };
  const jan1 = new Date(now.getFullYear(), 0, 1), days = Math.round((now - jan1) / 864e5);
  for (let i = 1; i <= days; i++) {
    const day = ymd(addDays(now, -i)), x = addDays(now, -i);
    const fit = 0.45 + 0.4 * (x.getMonth() / 11); // mejora a lo largo del año
    DEFAULT_HABITS.forEach((h, k) => { if (((i * 7 + k * 13) % 100) / 100 < fit) d.habit_logs.push({ id: `${h.id}_${day}`, habit_id: h.id, day }); });
    d.health_daily.push({ id: day, day, steps: 4500 + ((i * 2371) % 5000) + x.getMonth() * 150, sleep_min: 370 + ((i * 37) % 80), deep_min: 70, rem_min: 95, resting_hr: 56 + (i % 4) });
  }
  d.health_daily.push({ id: ymd(now), day: ymd(now), steps: 4120, sleep_min: 412, deep_min: 74, rem_min: 98, resting_hr: 57 });
  for (let m = 0; m <= now.getMonth(); m++) {
    const day = k => ymd(new Date(now.getFullYear(), m, Math.min(k, m === now.getMonth() ? now.getDate() : 28)));
    d.fin_tx.push({ id: uid(), day: day(1), amount: 1850, description: 'EMPRESA SL · NOMINA', category: 'Nómina', source: 'bank' },
      { id: uid(), day: day(3), amount: -550, description: 'Alquiler', category: 'Hogar y facturas', source: 'bank' },
      { id: uid(), day: day(8), amount: -(180 + m * 7), description: 'MERCADONA', category: 'Supermercado', source: 'bank' },
      { id: uid(), day: day(12), amount: -(60 + (m % 4) * 25), description: 'Restaurante La Marina', category: 'Restaurantes', source: 'bank' },
      { id: uid(), day: day(15), amount: -12.99, description: 'Netflix', category: 'Suscripciones', source: 'bank' },
      { id: uid(), day: day(18), amount: -(45 + (m % 3) * 20), description: 'Gasolinera DISA', category: 'Transporte', source: 'bank' });
  }
  d.tasks.push(
    { id: uid(), title: 'Cita médica', due_at: at(2, 10), end_at: at(2, 11), category_id: 'c_salud', remind_at: at(1, 20), reminded: false, done: false },
    { id: uid(), title: 'Revisar presupuesto del mes', done: false },
    { id: uid(), title: 'Clase de inglés', due_at: at(0, 18), end_at: at(0, 19), category_id: 'c_trabajo', remind_at: at(0, 9), reminded: false, done: false },
    { id: uid(), title: 'Cena con amigos', due_at: at(0, 21), end_at: at(0, 23), category_id: 'c_personal', remind_at: at(0, 9), reminded: false, done: false },
    { id: uid(), title: 'Reunión', due_at: at(-1, 9, 30), end_at: at(-1, 11), category_id: 'c_trabajo', done: false },
    { id: uid(), title: 'Llamada banco', due_at: at(-1, 10), end_at: at(-1, 10, 30), category_id: 'c_personal', done: false },
  );
  d.notes.push({ id: uid(), title: 'Ideas', body: 'Probar rutina de 3 días full body.' });
  const g1 = uid(), g2 = uid(), g3 = uid();
  d.goals.push({ id: g1, area: 'Salud', kind: 'metric', title: 'Correr 10K en menos de 55 min', direction: 'down', target: 3300, unit: 'tiempo' },
    { id: g2, area: 'Dinero', kind: 'metric', title: 'Ahorrar 9.000 €', direction: 'up', target: 9000, unit: '€' },
    { id: g3, area: 'Familia', kind: 'hitos', title: 'Viaje a Japón', done: false });
  d.goal_entries.push({ id: uid(), goal_id: g1, day: ymd(addDays(now, -40)), value: 3720 }, { id: uid(), goal_id: g1, day: ymd(addDays(now, -9)), value: 3490 },
    { id: uid(), goal_id: g2, day: ymd(addDays(now, -30)), value: 3100 }, { id: uid(), goal_id: g2, day: ymd(addDays(now, -2)), value: 4200 });
  d.goal_steps.push({ id: uid(), goal_id: g3, title: 'Elegir fechas', done: true, sort: 1 }, { id: uid(), goal_id: g3, title: 'Comprar vuelos', done: false, sort: 2 },
    { id: uid(), goal_id: g3, title: 'Reservar alojamiento', done: false, sort: 3 }, { id: uid(), goal_id: g3, title: 'Viajar', done: false, sort: 4 });
  d.workouts.push({ id: uid(), day: ymd(addDays(now, -1)), start_at: at(-1, 19), kind: 'run', title: 'Rodaje por la costa', duration_min: 35, distance_km: 6.1, source: 'strava+watch' },
    { id: uid(), day: ymd(addDays(now, -2)), start_at: at(-2, 18), kind: 'gym', title: 'Pierna (Hevy)', duration_min: 55, source: 'watch' });
  d.meals.push({ id: uid(), day: ymd(now), text: 'Avena con plátano y yogur', kcal: 420, protein: 18, carbs: 68, fat: 9 });
  d.shopping.push({ id: uid(), text: 'Leche', done: false }, { id: uid(), text: 'Huevos', done: true, done_at: now.toISOString() });
  d.wishes.push({ id: uid(), title: 'Zapatillas de running', price: 140, url: '', done: false }, { id: uid(), title: 'Kindle', price: 110, url: '', done: false });
  return d;
}

async function loadAll() {
  const rows = await Promise.all(TABLES.map(t => db.load(t)));
  TABLES.forEach((t, i) => { S[t] = rows[i]; });
}

// Lista de la compra: lo comprado se borra solo al cabo de una hora. Si falla (sin conexión), lo reintenta al minuto siguiente.
async function purgeShop() {
  const old = S.shopping.filter(x => shopExpired(x));
  if (!old.length) return;
  try { for (const x of old) { await db.del('shopping', x.id); S.shopping = S.shopping.filter(i => i.id !== x.id); } } catch { /* se reintenta */ }
  softRender();
}

// Añade a la compra los productos de un CSV. Lo que ya estaba pendiente no se repite: se queda con la cantidad nueva.
async function importShop(file) {
  if (file.size > 3e5) return toast('Ese archivo es demasiado grande para ser una lista de la compra.');
  const buf = await file.arrayBuffer();
  let txt = new TextDecoder().decode(buf);
  if (txt.includes('\uFFFD')) txt = new TextDecoder('windows-1252').decode(buf); // CSV guardado con Excel
  const items = txt.includes('\0') ? [] : parseShopCsv(txt); // con \0 no es texto (p. ej. un .xlsx)
  if (!items.length) return toast('No he encontrado productos en ese archivo. ¿Es un CSV?');
  if (!confirm(`¿Añadir ${items.length} productos a la lista?\n\n${items.slice(0, 8).join('\n')}${items.length > 8 ? `\n… y ${items.length - 8} más` : ''}`)) return;
  const now = Date.now(), pending = S.shopping.filter(x => !x.done);
  let kept = 0;
  const rows = items.map((text, i) => {
    const old = pending.find(x => shopKey(x.text) === shopKey(text));
    if (!old) return { id: uid(), text, done: false, done_at: null, created_at: new Date(now + i).toISOString() };
    kept++;
    return { ...old, text: text.endsWith(')') ? text : old.text };
  });
  await put('shopping', rows);
  toast(`${rows.length - kept} añadidos${kept ? ` · ${kept} ya estaban` : ''}`);
}

// row / id: uno o una lista
async function put(t, row) {
  const ids = [row].flat().map(r => r.id);
  S[t] = S[t].filter(r => !ids.includes(r.id)).concat(row);
  render();
  try { await db.put(t, row); } catch (e) { toast('No se pudo guardar: ' + e.message); S[t] = await db.load(t); render(); }
}

async function del(t, id) {
  const ids = [id].flat();
  S[t] = S[t].filter(r => !ids.includes(r.id));
  render();
  try { await db.del(t, id); } catch (e) { toast('No se pudo borrar: ' + e.message); S[t] = await db.load(t); render(); }
}

function onLive(table, type, row, old) {
  if (!S[table]) return;
  S[table] = S[table].filter(r => r.id !== (row?.id ?? old?.id));
  if (type !== 'DELETE') S[table].push(row);
  softRender();
}

/* ---------- Utilidades de UI ---------- */

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 3500);
}

// No repintar mientras escribes: un cambio que llega del otro dispositivo espera a que salgas del campo.
const typing = () => { const a = document.activeElement; return a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && (a.closest('main') || a.closest('dialog')); };
function softRender() { if (typing() || $('#dlg').open) { pendingRender = true; return; } render(); }
document.addEventListener('focusout', () => setTimeout(() => { if (pendingRender && !typing() && !$('#dlg').open) { pendingRender = false; render(); } }));

const hm = iso => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtDT = iso => { const d = new Date(iso); return `${WD[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()]} · ${hm(iso)}`; };
const dayLabel = k => { const d = new Date(k + 'T12:00'); return k === today() ? 'Hoy' : k === ymd(addDays(new Date(), -1)) ? 'Ayer' : `${WD[d.getDay()]} ${d.getDate()}`; };
const activeHabits = () => S.habits.filter(h => h.active !== false).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
const logsOf = id => S.habit_logs.filter(l => l.habit_id === id).map(l => l.day);
const health = day => S.health_daily.find(h => h.day === day) ?? {};
const thisWeek = () => { const mon = weekStart(new Date()); return [...Array(7)].map((_, i) => ymd(addDays(mon, i))).filter(k => k <= today()); };
const ICONS = {
  lang: 'M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM9 13l3-7 3 7M10.3 10.5h3.4',
  book: 'M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z',
  steps: 'M7 3c1.7 0 3 2 3 4.5S9 12 7.5 12 4 10 4 7.5 5.3 3 7 3zM5 14.5h5V16a2.5 2.5 0 0 1-5 0zM17 7c1.7 0 3 2 3 4.5S19 16 17.5 16 14 14 14 11.5 15.3 7 17 7zM15 18.5h5V20a2.5 2.5 0 0 1-5 0z',
  lotus: 'M12 21c-5 0-9-3-10-7 3-.5 6 .5 10 4 4-3.5 7-4.5 10-4-1 4-5 7-10 7zM12 18c-2.5-2.5-3.5-5.5-3-9 1-2 2-4 3-6 1 2 2 4 3 6 .5 3.5-.5 6.5-3 9z',
  run: 'M12.2 4a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0M6 21l3.5-5.5L13 18v3M9.5 15.5l1.5-7 4.5 3.5H19M11 8.5 7 9.5l-2 3.5',
  gym: 'M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  spark: 'M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z',
  moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
  milk: 'M8 2h8M9 2v3L6 9v13h12V9l-3-4V2M6 13h12',
  egg: 'M12 3c3.6 0 6.5 5.5 6.5 10.5a6.5 6.5 0 0 1-13 0C5.5 8.5 8.4 3 12 3z',
  bread: 'M6 11a3.5 3.5 0 0 1 0-7h12a3.5 3.5 0 0 1 0 7v9H6zM10 8v3M14 8v3',
  apple: 'M12 8c-2-1.5-7-1.5-7 4.5 0 4.5 3 8.5 5 8.5 1 0 1.2-.6 2-.6s1 .6 2 .6c2 0 5-4 5-8.5 0-6-5-6-7-4.5zM12 8c0-2.5 1-4 3-5',
  leaf: 'M5 20C5 11 11 5 20 4c-1 9-7 15-15 16zM5 20l7-7',
  meat: 'M15 3a6 6 0 0 1 0 12c-1 0-2-.2-3-.6l-3.5 3.5a2.5 2.5 0 1 1-3.4-3.4L8.6 11c-.4-1-.6-2-.6-3a6 6 0 0 1 7-5z',
  fish: 'M2 12c3-5 9-6.5 14-3l5-3v12l-5-3c-5 3.5-11 2-14-3zM7 11.5h.01',
  bottle: 'M10 2h4M10.5 2v4L8 9.5V21a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V9.5L13.5 6V2M8 14h8',
  spray: 'M8 9h7v13H8zM9.5 9V5h5l2.5 2M18 3h3M18 6h3',
  bag: 'M5 8h14l-1 13H6zM9 8V6.5a3 3 0 0 1 6 0V8',
  film: 'M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4',
};
const ico = n => `<svg class="nicon" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
const pick = (rules, text, dflt) => rules.find(([r]) => r.test(text))?.[1] ?? dflt;
const HABIT_ICONS = [[/ingl|idioma|estudi/i, 'lang'], [/le(er|ctura)|libro/i, 'book'], [/paso|camin/i, 'steps'], [/medit|m[oó]vil|respir/i, 'lotus'], [/correr|carrera/i, 'run'],
  [/mover|entren|gym|deporte|ejercicio/i, 'gym'], [/agua/i, 'bottle'], [/dorm|sueño/i, 'moon']];
const SHOP_ICONS = [[/leche|yogur|queso|nata|mantequilla/i, 'milk'], [/huevo/i, 'egg'], [/\bpan\b|barra|tostada|bollo/i, 'bread'],
  [/manzana|pl[aá]tano|naranja|fruta|pera|uva|fresa|kiwi|lim[oó]n/i, 'apple'], [/lechuga|tomate|verdura|cebolla|zanahoria|pimiento|espinaca|calabac|patata|ensalada/i, 'leaf'],
  [/pollo|carne|ternera|cerdo|jam[oó]n|pavo|chorizo/i, 'meat'], [/pescado|at[uú]n|salm[oó]n|merluza|gamba/i, 'fish'], [/agua|zumo|refresco|cerveza|vino|bebida/i, 'bottle'],
  [/jab[oó]n|detergente|lej[ií]a|papel|limpi|champ[uú]|gel/i, 'spray']];
const wIcon = k => ico(k === 'run' ? 'run' : k === 'gym' ? 'gym' : 'bolt');
const avg = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0; };
const num = s => Number(String(s).replace(',', '.'));
const eur = (n, d = 0) => (+n).toLocaleString('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: d, minimumFractionDigits: d });
const cats = () => [...S.cal_categories].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
const catColor = id => S.cal_categories.find(c => c.id === id)?.color ?? 'var(--neon)';
const monthKey = (y, m) => `${y}-${pad(m + 1)}`;

// comidas habituales: se guardan con sus macros para añadirlas sin volver a llamar a la IA
const favMeals = () => S.settings.find(x => x.id === 'favmeals')?.value ?? [];
const saveFavs = list => put('settings', { id: 'favmeals', value: list });
const budgetV = () => S.settings.find(x => x.id === 'budget')?.value ?? {};
const budget = () => +(budgetV().limit ?? 0);
const EXP_CATS = FIN_CATS.filter(c => c !== 'Nómina' && c !== 'Ingresos');
const catOut = (y, m) => money(y, m).tx.filter(t => t.amount < 0).reduce((a, t) => ({ ...a, [t.category || 'Otros']: (a[t.category || 'Otros'] ?? 0) - t.amount }), {});
// "1.040 € de 1.000 €" en rojo con ⚠ si te pasas del tope mensual
const spent = out => { const b = budget(), over = b && out > b;
  return `<b class="num ${over ? 'over' : ''}">${over ? '⚠ ' : ''}${eur(out)}</b>${b ? ` <span class="meta">de ${eur(b)}</span>` : ''}`; };

function booksCard() {
  const y = String(new Date().getFullYear());
  const cur = S.books.filter(b => b.status === 'reading').sort((a, b) => (b.started_on ?? '').localeCompare(a.started_on ?? ''))[0];
  const read = S.books.filter(b => b.status === 'done' && (b.finished_on ?? '').startsWith(y)).sort((a, b) => a.finished_on.localeCompare(b.finished_on));
  const n = read.length + (cur ? 1 : 0), pct = cur?.pages ? Math.min(100, Math.round((cur.page / cur.pages) * 100)) : 0;
  const cover = (b, cls) => b.cover_url ? `<img class="${cls}" src="${esc(b.cover_url)}" alt="" loading="lazy">` : `<span class="${cls} nocover">${ico('book')}</span>`;
  return `<div class="card bookcard"><h2>Lectura ${y}</h2>
    <div class="bookwrap"><div class="nowreading">${cur ? `${cover(cur, 'bcover')}
      <div style="min-width:0;flex:1"><div class="meta">Libro ${Math.min(n, 99)} de ${readGoal()}</div><b class="btitle">${esc(cur.title)}</b>${cur.author ? `<div class="meta">${esc(cur.author)}</div>` : ''}
        <form class="row pageform" data-form="page" data-id="${cur.id}"><label class="vh" for="bp">Página actual</label><input id="bp" name="page" type="number" min="0" ${cur.pages ? `max="${cur.pages}"` : ''} inputmode="numeric" value="${cur.page ?? 0}">
          <span class="meta">${cur.pages ? `de ${cur.pages}` : 'pág.'}</span><button class="btn small">Guardar</button></form>
        ${cur.pages ? `<div class="meter" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progreso del libro"><span style="width:${pct}%"></span></div><div class="meta">${pct}% leído</div>` : ''}
        <div style="display:flex;gap:6px;margin-top:8px"><button class="btn small" data-act="bookdone" data-id="${cur.id}">✓ Terminado</button><button class="x" data-act="delbook" data-id="${cur.id}" aria-label="Quitar libro">×</button></div></div>`
      : '<p class="muted" style="margin:0">No estás leyendo nada ahora. Añade tu próximo libro.</p>'}</div>
    <div class="shelfwrap"><div class="goaldots" role="img" aria-label="${read.length} de ${readGoal()} libros leídos este año">${[...Array(readGoal())].map((_, i) => `<i class="${i < read.length ? 'on' : i === read.length && cur ? 'cur' : ''}"></i>`).join('')}</div>
      <div class="meta">${read.length} leídos · ${Math.max(0, readGoal() - read.length)} para llegar a ${readGoal()}</div>
      ${read.length ? `<div class="shelf">${read.map(b => `<div title="${esc(b.title)}${b.author ? ' · ' + esc(b.author) : ''}">${cover(b, 'scover')}</div>`).join('')}</div>
      <details class="tope" style="text-align:left"><summary>Biblioteca (${read.length})</summary><ul class="list" style="margin-top:8px">${read.map(b => `<li><span class="grow">${esc(b.title)}<div class="meta">${b.finished_on.split('-').reverse().join('/')}</div></span><button class="x" data-act="delbook" data-id="${b.id}" aria-label="Quitar ${esc(b.title)}">×</button></li>`).join('')}</ul></details>` : ''}
      ${recBox('book')}
      <details class="tope"><summary>＋ Libro</summary><form class="stack" data-form="book"><label class="vh" for="bt">Título</label><input id="bt" name="title" placeholder="Título" required autocomplete="off">
        <div style="display:flex;gap:8px"><label class="vh" for="ba">Autor</label><input id="ba" name="author" placeholder="Autor (opcional)" autocomplete="off" style="flex:2 1 0">
        <label class="vh" for="bn">Páginas</label><input id="bn" name="pages" type="number" min="1" inputmode="numeric" placeholder="Págs." style="flex:1 1 0"></div>
        <button class="btn small" style="align-self:flex-end">Empezar a leer</button></form></details></div></div></div>`;
}

function showsCard() {
  const y = String(new Date().getFullYear());
  const watching = S.shows.filter(x => x.status === 'watching').sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
  const seen = S.shows.filter(x => x.status === 'done' && (x.finished_on ?? '').startsWith(y)).sort((a, b) => b.finished_on.localeCompare(a.finished_on));
  const cover = (x, cls) => x.poster_url ? `<img class="${cls}" src="${esc(x.poster_url)}" alt="" loading="lazy">` : `<span class="${cls} nocover">${ico('film')}</span>`;
  const shelf = (kind, label) => { const xs = seen.filter(x => x.kind === kind);
    return `<div class="shelfbox"><div class="dh2"><b>${label}</b><span class="meta">${xs.length} este año</span></div>
      ${xs.length ? `<div class="shelf">${xs.map(x => `<div title="${esc(x.title)}">${cover(x, 'ptiny')}</div>`).join('')}</div>
      <details class="tope" style="text-align:left"><summary>Lista (${xs.length})</summary><ul class="list" style="margin-top:8px">${xs.map(x => `<li><span class="grow">${esc(x.title)}<div class="meta">${x.finished_on.split('-').reverse().join('/')}</div></span><button class="x" data-act="delshow" data-id="${x.id}" aria-label="Quitar ${esc(x.title)}">×</button></li>`).join('')}</ul></details>`
      : `<p class="muted" style="margin:6px 0 0">Aún nada.</p>`}</div>`; };
  return `<div class="card full showcard"><h2>Pelis y series ${y}</h2><div class="showwrap">
    <div class="nowwatching"><div class="meta">Viendo ahora</div>
      ${watching.length ? `<div class="watchlist">${watching.map(x => `<div class="watchitem">${cover(x, 'pcover')}<b class="btitle">${esc(x.title)}</b>
        <button class="btn small" data-act="showdone" data-id="${x.id}">✓ Terminada</button></div>`).join('')}</div>`
      : '<p class="muted" style="margin:6px 0 0">No estás viendo ninguna serie ahora.</p>'}</div>
    <div class="shelfwrap">${shelf('peli', 'Películas')}${shelf('serie', 'Series')}
      ${recBox('show')}
      <details class="tope"><summary>＋ Añadir</summary><form class="stack" data-form="show">
        <div style="display:flex;gap:8px"><label class="vh" for="sk">Tipo</label><select id="sk" name="kind" style="flex:1 1 0"><option value="serie">Serie (la empiezo)</option><option value="peli">Película (ya vista)</option></select>
        <label class="vh" for="sti">Título</label><input id="sti" name="title" placeholder="Título" required autocomplete="off" style="flex:2 1 0"></div>
        <label class="vh" for="spo">Carátula</label><input id="spo" name="poster" type="url" placeholder="URL de la carátula (opcional, si no la encuentra sola)" autocomplete="off">
        <button class="btn small" style="align-self:flex-end">Añadir</button></form></details></div></div></div>`;
}

// Pide a Gemini una recomendación y la guarda; si falla (sin conexión o sin cuota) no molesta.
async function recommend(kind, forId) {
  try { const r = await db.fn('ai', { action: 'recommend', kind }); if (r?.title) put('settings', { id: 'rec_' + kind, value: { ...r, for: forId } }); }
  catch (e) { console.warn('Recomendación:', e.message); }
}
const recOf = kind => S.settings.find(x => x.id === 'rec_' + kind)?.value;
const recBox = kind => { const r = recOf(kind); if (!r) return '';
  const add = kind === 'book' ? 'Empezar a leer' : r.kind === 'peli' ? 'Ya la vi' : 'Empezar a verla';
  return `<div class="recbox"><div class="meta">${ico('spark')} Te puede gustar</div><b>${esc(r.title)}</b>${r.author ? ` <span class="meta">· ${esc(r.author)}</span>` : r.kind ? ` <span class="meta">· ${r.kind === 'peli' ? 'película' : 'serie'}</span>` : ''}
    <div class="meta" style="margin:4px 0 8px">${esc(r.why)}</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn small primary" data-act="recadd" data-id="${kind}">＋ ${add}</button><button class="btn small" data-act="recnew" data-id="${kind}">Otra</button><button class="x" data-act="recdel" data-id="${kind}" aria-label="Descartar recomendación">×</button></div></div>`; };

// Carátula: TMDB si hay clave (pelis y series); sin clave, TVmaze para series. Si no hay nada, queda el dibujo neón.
async function findPoster(kind, title) {
  try {
    if (TMDB_API_KEY) {
      const r = await (await fetch(`https://api.themoviedb.org/3/search/${kind === 'peli' ? 'movie' : 'tv'}?` + new URLSearchParams({ query: title, language: 'es-ES', api_key: TMDB_API_KEY }))).json();
      const p = r.results?.find(x => x.poster_path)?.poster_path;
      if (p) return `https://image.tmdb.org/t/p/w342${p}`;
    }
    if (kind === 'serie') return (await (await fetch('https://api.tvmaze.com/singlesearch/shows?' + new URLSearchParams({ q: title }))).json())?.image?.medium ?? null;
  } catch { /* sin conexión o sin resultados: se guarda sin carátula */ }
  return null;
}

function debtsCard() {
  const open = S.debts.filter(d => !d.settled).sort((a, b) => (a.day ?? '').localeCompare(b.day ?? ''));
  const paid = S.debts.filter(d => d.settled).slice(-5).reverse();
  const tot = dir => open.filter(d => d.direction === dir).reduce((a, d) => a + +d.amount, 0);
  const item = d => `<li class="${d.settled ? 'done' : ''}"><button class="check ${d.settled ? 'on' : ''}" data-act="debtt" data-id="${d.id}" aria-label="${d.settled ? 'Marcar como pendiente' : 'Marcar como saldada'}: ${esc(d.person)}">${d.settled ? '✓' : ''}</button>
    <span class="grow">${d.direction === 'me' ? `<b>${esc(d.person)}</b> me debe` : `Le debo a <b>${esc(d.person)}</b>`}<div class="meta">${esc(d.concept)}${d.day ? ' · ' + d.day.split('-').reverse().join('/') : ''}</div></span>
    <b class="num">${eur(d.amount, 2)}</b><button class="x" data-act="deldebt" data-id="${d.id}" aria-label="Borrar deuda">×</button></li>`;
  return `<div class="card span2"><h2>Deudas</h2>
    <div class="sub" style="margin:0 0 10px"><span>Me deben <b class="num">${eur(tot('me'), 2)}</b></span><span>Debo <b class="num">${eur(tot('yo'), 2)}</b></span></div>
    <form class="row" data-form="debt"><label class="vh" for="dd">Tipo</label><select id="dd" name="direction" style="flex:1 1 120px"><option value="me">Me debe</option><option value="yo">Le debo</option></select>
      <label class="vh" for="dp">Persona</label><input id="dp" name="person" placeholder="Persona" required autocomplete="off" style="flex:1 1 110px">
      <label class="vh" for="dc">Concepto</label><input id="dc" name="concept" placeholder="Concepto (cena, entradas…)" autocomplete="off" style="flex:2 1 150px">
      <label class="vh" for="da">Importe</label><input id="da" name="amount" type="number" step="0.01" min="0" inputmode="decimal" placeholder="€" required style="flex:1 1 80px"><button class="btn">+</button></form>
    <ul class="list" style="margin-top:10px">${open.map(item).join('') || '<li class="muted">Nadie te debe nada ni debes nada.</li>'}</ul>
    ${paid.length ? `<details style="margin-top:10px"><summary class="meta">Saldadas</summary><ul class="list" style="margin-top:6px">${paid.map(item).join('')}</ul></details>` : ''}</div>`;
}

function money(y, m) {
  const tx = S.fin_tx.filter(t => t.day.startsWith(monthKey(y, m)));
  const inc = tx.filter(t => t.amount > 0).reduce((a, t) => a + +t.amount, 0), out = tx.filter(t => t.amount < 0).reduce((a, t) => a - t.amount, 0); // empieza en 0: nunca "-0 €"
  return { tx, inc, out, save: inc - out };
}

function ring(pct, label) {
  const r = 44, c = 2 * Math.PI * r;
  return `<div class="ring" role="img" aria-label="${label}: ${pct}%">
    <svg width="104" height="104" viewBox="0 0 104 104"><circle cx="52" cy="52" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="8"/>
    <circle class="arc" cx="52" cy="52" r="${r}" fill="none" stroke="var(--neon)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(pct / 100) * c} ${c}" style="filter:drop-shadow(0 0 6px var(--neon))"/></svg>
    <div class="lbl"><div>${pct}%<small>${label.toUpperCase()}</small></div></div></div>`;
}

function bars(days, val, fmt) {
  const vals = days.map(val), max = Math.max(1, ...vals.map(v => v ?? 0));
  return `<div class="bars">${days.map((d, i) => `<div tabindex="0"><b class="tip num">${vals[i] == null ? 'sin datos' : fmt(vals[i])}</b>
    <span style="height:calc((100% - 22px) * ${(vals[i] ?? 0) / max})"></span>${WD[new Date(d + 'T12:00').getDay()].slice(0, 1).toUpperCase()}</div>`).join('')}</div>`;
}

// Gráfica mensual de líneas (ingresos vs gastos): 2px, marcadores de 8px con tooltip nativo.
function lineChart(title, series, fmt) {
  const n = series[0].values.length, max = Math.max(1, ...series.flatMap(s => s.values.map(v => v ?? 0)));
  const W = 300, H = 112, x = i => n < 2 ? W / 2 : 10 + (i * (W - 20)) / (n - 1), y = v => H - 4 - (v / max) * (H - 14);
  return `<figure class="mchart"><figcaption>${title}<span class="legend">${series.map(s => `<i style="background:${s.color}"></i>${s.name}`).join('')}</span></figcaption>
    <svg class="lines" viewBox="0 0 ${W} ${H + 16}" role="img" aria-label="${title}: ${series.map(s => s.name + ' ' + s.values.map((v, i) => MONTHS[i] + ' ' + (v == null ? 'sin datos' : fmt(v))).join(', ')).join('; ')}">
      <line x1="0" x2="${W}" y1="${H - 4}" y2="${H - 4}" stroke="rgba(80,255,160,.12)"/>
      ${series.map(s => { const pts = s.values.map((v, i) => v == null ? null : [x(i), y(v), v, i]).filter(Boolean);
        return `<polyline pathLength="1" points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        ${pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4" fill="${s.color}" stroke="#0c1a12" stroke-width="2"><title>${MONTHS_L[p[3]]} · ${s.name}: ${fmt(p[2])}</title></circle>`).join('')}`; }).join('')}
      ${[...Array(n)].map((_, i) => `<text x="${x(i).toFixed(1)}" y="${H + 12}" text-anchor="middle">${MONTHS[i].slice(0, 1).toUpperCase()}</text>`).join('')}
    </svg></figure>`;
}

// Gráfica mensual de barras (1 o 2 series). Tooltip nativo por barra; la tabla completa va debajo en Hoy.
function monthChart(title, series, fmt) {
  const months = series[0].values.length, max = Math.max(1, ...series.flatMap(s => s.values.map(v => v ?? 0)));
  const peak = series[0].values.reduce((b, v, i) => (v ?? -1) > (series[0].values[b] ?? -1) ? i : b, 0);
  return `<figure class="mchart"><figcaption>${title}${series.length > 1 ? `<span class="legend">${series.map(s => `<i style="background:${s.color}"></i>${s.name}`).join('')}</span>` : ''}</figcaption>
    <div class="mbars" role="img" aria-label="${title}: ${series.map(s => s.name + ' ' + s.values.map((v, i) => MONTHS[i] + ' ' + (v == null ? 'sin datos' : fmt(v))).join(', ')).join('; ')}">
    ${[...Array(months)].map((_, i) => `<div class="mcol">${series.length === 1 && i === peak && series[0].values[i] ? `<b class="peak">${fmt(series[0].values[i])}</b>` : ''}<div class="mgroup">${series.map(s =>
      `<span style="height:${((s.values[i] ?? 0) / max) * 100}%;background:${s.color}" title="${MONTHS_L[i]} · ${s.name}: ${s.values[i] == null ? 'sin datos' : fmt(s.values[i])}"></span>`).join('')}</div><em>${MONTHS[i].slice(0, 1).toUpperCase()}</em></div>`).join('')}</div></figure>`;
}

const taskItem = t => `<li class="${t.done ? 'done' : ''}">
  <button class="check ${t.done ? 'on' : ''}" data-act="task" data-id="${t.id}" aria-label="${t.done ? 'Desmarcar' : 'Completar'} ${esc(t.title)}">${t.done ? '✓' : ''}</button>
  <div class="grow">${t.category_id ? `<i class="cdot" style="background:${catColor(t.category_id)}"></i>` : ''}${esc(t.title)}${t.due_at ? `<div class="meta ${new Date(t.due_at) < new Date() && !t.done ? 'warn' : ''}">${fmtDT(t.due_at)}${t.remind_at ? ` · ${BELL}<span class="vh">Aviso:</span> ` + fmtDT(t.remind_at) : ''}</div>` : ''}</div>
  <button class="x" data-act="deltask" data-id="${t.id}" aria-label="Borrar ${esc(t.title)}">×</button></li>`;

const remindSelect = (id, sel = 'eve') => `<select id="${id}" name="remind">${[['eve', 'Aviso: día anterior 20:00'], ['morning', 'Aviso: mismo día 9:00'], ['1h', 'Aviso: 1 hora antes'], ['none', 'Sin aviso']]
  .map(([v, l]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
const catSelect = (id, sel) => `<select id="${id}" name="category"><option value="">Sin categoría</option>${cats().map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`;

/* ---------- Vistas ---------- */

const VIEWS = {
  hoy() {
    const now = new Date(), t = today(), h = health(t), y = now.getFullYear(), cm = now.getMonth();
    const next = S.tasks.filter(x => !x.done && x.due_at && new Date(x.due_at) >= addDays(now, -0.5)).sort((a, b) => a.due_at.localeCompare(b.due_at)).slice(0, 4);
    const m = money(y, cm), habits = activeHabits();
    // Datos mensuales del año para las gráficas
    const ms = [...Array(cm + 1)].map((_, mi) => {
      const key = monthKey(y, mi), daysIn = mi === cm ? now.getDate() : new Date(y, mi + 1, 0).getDate();
      const hd = S.health_daily.filter(x => x.day.startsWith(key)), logs = S.habit_logs.filter(l => l.day.startsWith(key)).length, mm = money(y, mi);
      return {
        habits: habits.length ? Math.min(100, Math.round((logs / (habits.length * daysIn)) * 100)) : null,
        sleep: hd.some(x => x.sleep_min) ? Math.round(avg(hd.map(x => x.sleep_min)) / 6) / 10 : null,
        steps: hd.some(x => x.steps) ? Math.round(avg(hd.map(x => x.steps))) : null,
        inc: mm.tx.length ? Math.round(mm.inc) : null, out: mm.tx.length ? Math.round(mm.out) : null,
      };
    });
    const col = k => ms.map(x => x[k]);
    return `<section class="grid">
      <div class="card hero span2 glow">
        <div style="min-width:0"><div class="bigdate"><span class="m">${MONTHS[cm].toUpperCase()}</span><span class="d num">${now.getDate()}</span></div>
        <div class="muted" style="text-transform:capitalize">${WD[now.getDay()]} · ${y}</div>
        <blockquote class="quote">${QUOTES[dayOfYear(now) % QUOTES.length]}</blockquote></div>
        ${ring(yearPct(now), 'del año')}
      </div>
      <div class="card tall"><h2>Hábitos</h2><ul class="list">${habits.map(x => {
        const on = logsOf(x.id).includes(t), s = streak(logsOf(x.id), now);
        return `<li><button class="hicon ${on ? 'on' : ''}" data-act="habit" data-id="${x.id}" aria-pressed="${on}" aria-label="${esc(x.name)}">${ico(pick(HABIT_ICONS, x.name, 'spark'))}</button>
          <span class="grow">${esc(x.name)}${x.auto_rule ? '<span class="auto" title="Se marca solo con los datos del reloj">auto</span>' : ''}</span>
          <span class="streak num">${s ? '🔥 ' + s : ''}</span><button class="x" data-act="delhabit" data-id="${x.id}" aria-label="Quitar hábito ${esc(x.name)}">×</button></li>`;
      }).join('')}</ul>
        <form class="row" data-form="habit"><label class="vh" for="nh">Nuevo hábito</label><input id="nh" name="name" placeholder="Nuevo hábito…" required autocomplete="off"><button class="btn">+</button></form></div>
      <div class="card"><h2>Sueño</h2><div class="stat num">${fmtMin(h.sleep_min)}</div>
        <div class="sub"><span>Profundo <b class="num">${fmtMin(h.deep_min)}</b></span><span>REM <b class="num">${fmtMin(h.rem_min)}</b></span></div></div>
      <div class="card"><h2>Actividad</h2><div class="stat num">${h.steps != null ? h.steps.toLocaleString('es') : '–'}<small>/ ${stepsGoal().toLocaleString('es')} pasos</small></div>
        <div class="meter" role="img" aria-label="Progreso de pasos"><span style="width:${Math.min(100, ((h.steps ?? 0) / stepsGoal()) * 100)}%"></span></div>
        <div class="sub"><span>Pulso en reposo <b class="num">${h.resting_hr ?? '–'}</b> ppm</span></div></div>
      <div class="card" data-href="#finanzas"><h2>Dinero · ${MONTHS_L[cm]}</h2><div class="stat num">${eur(m.save)}<small>ahorrado</small></div>
        <div class="sub"><span>↑ Ingresos <b class="num">${eur(m.inc)}</b></span><span>↓ Gastos ${spent(m.out)}</span>${bank?.balance != null ? `<span>Saldo <b class="num">${eur(bank.balance)}</b></span>` : ''}</div></div>
      <div class="card"><h2>Próximo</h2><ul class="list">${next.map(taskItem).join('') || '<li class="muted">Nada programado.</li>'}</ul></div>
      ${booksCard()}
      ${showsCard()}
      <div class="card full"><h2>Tu año ${y}</h2><div class="charts">
        ${monthChart('Hábitos cumplidos (%)', [{ name: 'Hábitos', color: 'var(--chart)', values: col('habits') }], v => v + '%')}
        ${monthChart('Sueño medio (h)', [{ name: 'Sueño', color: 'var(--chart)', values: col('sleep') }], v => String(v).replace('.', ',') + ' h')}
        ${monthChart('Pasos medios al día', [{ name: 'Pasos', color: 'var(--chart)', values: col('steps') }], v => v.toLocaleString('es'))}
        ${lineChart('Ingresos y gastos', [{ name: 'Ingresos', color: C_IN, values: col('inc') }, { name: 'Gastos', color: C_OUT, values: col('out') }], v => eur(v))}
      </div>
      <details class="tbl"><summary class="meta">Ver tabla</summary><div style="overflow-x:auto"><table><thead><tr><th>Mes</th><th>Hábitos</th><th>Sueño</th><th>Pasos</th><th>Ingresos</th><th>Gastos</th></tr></thead>
        <tbody>${ms.map((x, i) => `<tr><td>${MONTHS_L[i]}</td><td>${x.habits ?? '–'}%</td><td>${x.sleep ?? '–'} h</td><td>${x.steps?.toLocaleString('es') ?? '–'}</td><td>${x.inc != null ? eur(x.inc) : '–'}</td><td>${x.out != null ? eur(x.out) : '–'}</td></tr>`).join('')}</tbody></table></div></details></div>
    </section>`;
  },

  semana() {
    const now = new Date(), narrow = innerWidth < 900;
    const legend = `<div class="legend cats">${cats().map(c => `<span><i style="background:${c.color}"></i>${esc(c.name)}</span>`).join('')}<button class="btn small" data-act="cats">🎨 Categorías</button></div>`;
    const evTitle = x => `${esc(x.title)}${x.category_id ? ' · ' + esc(S.cal_categories.find(c => c.id === x.category_id)?.name) : ''}`;
    let title, body;

    if (calMode === 'month') {
      const first = new Date(now.getFullYear(), now.getMonth() + calOffset, 1), start = weekStart(first), month = first.getMonth();
      const weeks = Math.ceil((Math.round((first - start) / 864e5) + new Date(first.getFullYear(), month + 1, 0).getDate()) / 7);
      title = `${MONTHS_L[month]} ${first.getFullYear()}`;
      body = `<div class="cal-head">${['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map(x => `<span>${x}</span>`).join('')}</div>
        <div class="cal month" style="--rows:${weeks}">${[...Array(weeks * 7)].map((_, i) => {
          const d = addDays(start, i), k = ymd(d);
          const evs = S.tasks.filter(x => x.due_at && ymd(new Date(x.due_at)) === k).sort((a, b) => a.due_at.localeCompare(b.due_at));
          return `<div class="cell ${k === today() ? 'today' : ''} ${d.getMonth() !== month ? 'other' : ''}" data-act="newon" data-day="${k}" role="button" tabindex="0" aria-label="Añadir el ${d.getDate()} de ${MONTHS_L[d.getMonth()]}">
            <div class="ch"><b class="num">${d.getDate()}</b></div>${holiday(k) ? `<div class="hol">${esc(holiday(k))}</div>` : ''}
            ${evs.slice(0, 3).map(x => `<button class="ev ${x.done ? 'done' : ''}" data-act="editev" data-id="${x.id}" style="--c:${catColor(x.category_id)}" title="${evTitle(x)}"><span class="num">${hm(x.due_at)}</span> ${esc(x.title)}</button>`).join('')}
            ${evs.length > 3 ? `<div class="meta">+${evs.length - 3} más</div>` : ''}</div>`;
        }).join('')}</div>`;
    } else {
      const n = narrow ? 3 : 7, first = narrow ? addDays(new Date(now.toDateString()), calOffset * 3) : addDays(weekStart(now), calOffset * 7);
      const days = [...Array(n)].map((_, i) => addDays(first, i)), last = days[n - 1];
      title = `${first.getDate()} ${MONTHS[first.getMonth()]} – ${last.getDate()} ${MONTHS[last.getMonth()]} ${last.getFullYear()}`;
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const cols = days.map(d => {
        const k = ymd(d), mins = iso => { const x = new Date(iso); return x.getHours() * 60 + x.getMinutes(); };
        const evs = [
          ...S.tasks.filter(x => x.due_at && ymd(new Date(x.due_at)) === k).map(x => {
            const s = mins(x.due_at), e = x.end_at && ymd(new Date(x.end_at)) === k ? Math.max(mins(x.end_at), s + 15) : x.end_at ? 1440 : s + 60;
            return { id: x.id, s, e: Math.min(e, 1440), html: `<button class="tev ${x.done ? 'done' : ''}" data-act="editev" data-id="${x.id}" style="--c:${catColor(x.category_id)}" title="${hm(x.due_at)} ${evTitle(x)}"><b>${esc(x.title)}</b><span class="num">${hm(x.due_at)}${x.end_at ? '–' + hm(x.end_at) : ''}</span></button>` };
          }),
          ...S.workouts.filter(w => w.day === k && w.start_at).map(w => {
            const s = mins(w.start_at);
            return { id: w.id, s, e: Math.min(1440, s + Math.max(20, w.duration_min ?? 30)), html: `<div class="tev w" data-act="gosalud" style="--c:${catColor('c_deporte')}" title="${esc(w.title)}"><b>${wIcon(w.kind)} ${esc(w.title || w.kind)}</b><span class="num">${durTxt(w.duration_min)}${w.distance_km ? ' · ' + w.distance_km + ' km' : ''}</span></div>` };
          }),
        ];
        // con la madrugada unida, lo que empieza en ella ocupa la franja entera (en columnas si hay varios)
        const pos = evs.map(ev => nightOpen || ev.s >= NIGHT ? ev : { ...ev, s: 0, e: Math.max(ev.e, NIGHT) });
        const lay = layoutDay(pos);
        const allDay = S.workouts.filter(w => w.day === k && !w.start_at).map(w => `<div class="ev w" style="--c:${catColor('c_deporte')}">${wIcon(w.kind)} ${esc(w.title || w.kind)}</div>`).join('');
        return {
          head: `<div class="dh ${k === today() ? 'today' : ''}"><span>${WD[d.getDay()].slice(0, 3)}</span><b class="num">${d.getDate()}</b>${holiday(k) ? `<div class="hol">${esc(holiday(k))}</div>` : ''}${allDay}</div>`,
          col: `<div class="daycol" data-act="slot" data-day="${k}" aria-label="${WD[d.getDay()]} ${d.getDate()}: toca una hora para añadir">
            ${nightOpen ? '' : `<div class="night" style="height:${HOUR_H}px"></div>`}
            ${pos.map((ev, i) => `<div class="evpos" data-s="${evs[i].s}" data-e="${evs[i].e}" style="top:${yOf(ev.s)}px;height:${Math.max(22, yOf(ev.e) - yOf(ev.s) - 2)}px;left:calc(${(lay[ev.id].col / lay[ev.id].cols) * 100}% + 2px);width:calc(${100 / lay[ev.id].cols}% - 4px)">${ev.html}</div>`).join('')}
            ${k === today() ? `<div class="nowline" style="top:${yOf(nowMin)}px"></div>` : ''}</div>`,
        };
      });
      body = `<div class="tg" style="--n:${n}"><div class="tg-head"><div></div>${cols.map(c => c.head).join('')}</div>
        <div class="tg-body" id="tgbody"><div class="tg-inner" style="height:${yOf(1440)}px"><div class="hours"><button class="nightbtn" data-act="night" aria-expanded="${nightOpen}" aria-label="${nightOpen ? 'Unir' : 'Desplegar'} las horas de 00:00 a 06:00">${nightOpen ? '▴ unir' : '00–06 ▾'}</button>${[...Array(24)].map((_, h) => !h || (h < 6 && !nightOpen) ? '' : `<span style="top:${yOf(h * 60)}px">${pad(h)}:00</span>`).join('')}</div>${cols.map(c => c.col).join('')}</div></div></div>`;
    }
    return `<div class="toolbar">
        <button class="btn" data-act="cal" data-d="-1" aria-label="Anterior">←</button><button class="btn" data-act="cal" data-d="1" aria-label="Siguiente">→</button>
        ${calOffset ? '<button class="btn" data-act="cal" data-d="0">Hoy</button>' : ''}
        <h1 class="grow" style="font-size:20px">${title}</h1>
        <div class="seg" role="group" aria-label="Vista"><button class="${calMode === 'week' ? 'on' : ''}" data-act="calmode" data-m="week" aria-pressed="${calMode === 'week'}">${narrow ? '3 días' : 'Semana'}</button><button class="${calMode === 'month' ? 'on' : ''}" data-act="calmode" data-m="month" aria-pressed="${calMode === 'month'}">Mes</button></div>
        <button class="btn primary" data-act="newon" data-day="${today()}">+ Nuevo</button></div>
      ${legend}${body}`;
  },

  tareas() {
    // lo que tiene fecha y hora vive en la Agenda; el to-do es solo lo que no tiene fecha
    const pending = S.tasks.filter(x => !x.done && !x.due_at);
    const done = S.tasks.filter(x => x.done && !x.due_at).slice(-8).reverse();
    const notes = [...S.notes].sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
    return `<section class="grid halves">
      <div class="card"><h2>To-do</h2><ul class="list">${pending.map(taskItem).join('') || '<li class="muted">Todo hecho ✨</li>'}</ul>
        <form class="stack" data-form="task">
          <label class="vh" for="tt">Tarea</label><input id="tt" name="title" placeholder="Nueva tarea o cita…" required autocomplete="off">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <label class="vh" for="td">Fecha y hora</label><input id="td" name="due" type="datetime-local" style="flex:1 1 180px">
            <label class="vh" for="tr">Aviso</label><span class="bellwrap">${BELL}</span>${remindSelect('tr')}<button class="btn primary">Añadir</button></div></form>
        ${done.length ? `<details style="margin-top:14px"><summary class="muted">Hechas recientemente</summary><ul class="list" style="margin-top:8px">${done.map(taskItem).join('')}</ul></details>` : ''}
        <p class="meta" style="margin-top:14px">Los avisos llegan como notificación al móvil y al Mac. <button class="btn" data-act="push">${BELL} Activar notificaciones en este dispositivo</button></p></div>
      <div class="card"><h2>Notas</h2>
        <form class="stack" data-form="note"><label class="vh" for="nt">Título</label><input id="nt" name="title" placeholder="Título" autocomplete="off">
          <label class="vh" for="nb">Nota</label><textarea id="nb" name="body" placeholder="Escribe una nota…" required></textarea><button class="btn">Guardar nota</button></form>
        <ul class="list" style="margin-top:12px">${notes.map(n => `<li style="flex-direction:column;align-items:stretch">
          <div style="display:flex;align-items:center"><input class="grow" style="border:0;background:none;padding:4px 0;font-weight:500" data-change="notetitle" data-id="${n.id}" value="${esc(n.title)}" aria-label="Título de la nota" placeholder="Sin título">
          <button class="x" data-act="delnote" data-id="${n.id}" aria-label="Borrar nota">×</button></div>
          <textarea data-change="notebody" data-id="${n.id}" aria-label="Contenido de la nota" style="min-height:60px">${esc(n.body)}</textarea></li>`).join('')}</ul></div>
    </section>`;
  },

  objetivos() {
    const now = new Date(), year = now.getFullYear(), habits = activeHabits(), start = new Date(year, 0, 1), cells = [];
    for (let i = 0; i < (start.getDay() + 6) % 7; i++) cells.push('<i style="visibility:hidden"></i>');
    for (let d = start; d <= now; d = addDays(d, 1)) {
      const k = ymd(d), n = S.habit_logs.filter(l => l.day === k).length, r = habits.length ? Math.min(1, n / habits.length) : 0;
      cells.push(`<i title="${k}: ${n} hábitos" style="${r ? `background:color-mix(in srgb, var(--neon) ${Math.round(15 + r * 85)}%, transparent);${r === 1 ? 'box-shadow:0 0 6px var(--neon)' : ''}` : ''}"></i>`);
    }
    const goals = [...S.goals].sort((a, b) => AREAS.indexOf(a.area) - AREAS.indexOf(b.area));
    const goalCard = g => {
      // automático: lo del año en curso (carreras o transferencias) + lo que añadas a mano este año
      const es = [...autoEntries(g, S.workouts, S.fin_tx, year), ...S.goal_entries.filter(e => e.goal_id === g.id && (!g.auto || e.day.startsWith(year)))].sort((a, b) => b.day.localeCompare(a.day));
      const st = S.goal_steps.filter(s => s.goal_id === g.id).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
      const p = goalProgress(g, es, st);
      const metric = g.kind !== 'hitos';
      const head = `<div style="display:flex;align-items:start;gap:8px"><span class="auto" style="margin:3px 0 0">${esc(g.area)}</span>
          <h3 class="grow" style="font-size:16px">${esc(g.title)}</h3>${metric ? `<button class="x" data-act="editg" data-id="${g.id}" aria-label="Editar objetivo" aria-expanded="${editG === g.id}" style="font-size:15px">✎</button>` : ''}<button class="x" data-act="delgoal" data-id="${g.id}" aria-label="Borrar objetivo">×</button></div>
        ${metric && editG === g.id ? `<form class="stack" data-form="editgoal" data-goal="${g.id}" style="margin-top:10px">
          <label for="gn_${g.id}">Nombre</label><input id="gn_${g.id}" name="title" value="${esc(g.title)}" required autocomplete="off">
          <label for="gm_${g.id}">Meta (${g.unit === 'tiempo' ? 'mm:ss' : g.unit})</label><input id="gm_${g.id}" name="target" value="${g.unit === 'tiempo' ? fmtTime(g.target) : String(g.target).replace('.', ',')}" inputmode="${g.unit === 'tiempo' ? 'text' : 'decimal'}" required autocomplete="off">
          <div style="display:flex;gap:8px"><button class="btn primary">Guardar</button><button class="btn" type="button" data-act="editg" data-id="">Cancelar</button></div></form>` : ''}
        <div class="stat num" style="margin-top:10px">${p}%${p === 100 ? ' <small>¡conseguido!</small>' : ''}</div>
        <div class="meter" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100" aria-label="Progreso"><span style="width:${p}%"></span></div>`;
      if (g.kind === 'hitos') return `<div class="card ${p === 100 ? 'glow' : ''}">${head}
        <ul class="list" style="margin-top:12px">${st.map(s => `<li class="${s.done ? 'done' : ''}"><button class="check ${s.done ? 'on' : ''}" data-act="step" data-id="${s.id}" aria-label="${esc(s.title)}">${s.done ? '✓' : ''}</button>
          <span class="grow">${esc(s.title)}</span><button class="x" data-act="delstep" data-id="${s.id}" aria-label="Borrar paso">×</button></li>`).join('')}</ul>
        <form class="row" data-form="step" data-goal="${g.id}"><label class="vh" for="sp_${g.id}">Nuevo paso</label><input id="sp_${g.id}" name="title" placeholder="Añadir paso (ej. comprar vuelos)" required autocomplete="off"><button class="btn">+</button></form>
        ${st.length ? '' : `<button class="btn ${g.done ? 'primary' : ''}" data-act="goaldone" data-id="${g.id}" style="margin-top:10px;width:100%">${g.done ? '✓ Conseguido' : 'Marcar como conseguido'}</button>`}</div>`;
      const fv = v => g.unit === 'tiempo' ? fmtTime(v) : `${(+v).toLocaleString('es')} ${g.unit}`;
      const shown = es.length ? (g.auto ? Math.round(es.reduce((a, e) => a + +e.value, 0) * 100) / 100 : g.direction === 'down' ? Math.min(...es.map(e => +e.value)) : +es[0].value) : null;
      return `<div class="card ${p === 100 ? 'glow' : ''}">${head}
        <div class="sub"><span>${g.auto ? 'En ' + year : g.direction === 'down' ? 'Mejor' : 'Actual'} <b class="num">${shown == null ? '–' : fv(shown)}</b></span><span>Objetivo <b class="num">${g.direction === 'down' ? '≤' : '≥'} ${fv(g.target)}</b></span></div>
        <form class="row" data-form="entry" data-goal="${g.id}"><label class="vh" for="ev_${g.id}">Nueva marca</label>
          <input id="ev_${g.id}" name="value" placeholder="${g.unit === 'tiempo' ? 'mm:ss' : g.unit}" inputmode="${g.unit === 'tiempo' ? 'text' : 'decimal'}" required autocomplete="off">
          <label class="vh" for="ed_${g.id}">Fecha</label><input id="ed_${g.id}" name="day" type="date" value="${today()}" max="${today()}" style="flex:1 1 150px">
          <button class="btn">${g.auto ? 'Sumar' : 'Registrar'}</button></form>
        ${g.auto ? `<p class="meta" style="margin:10px 0 0">⟳ Se suman solas ${g.auto === 'run' ? 'tus carreras' : `las transferencias de ${eur(+g.auto.slice(3))}`} de ${year}.</p>` : ''}
        ${g.direction === 'up' && ['km', '€'].includes(g.unit) ? `<details style="margin-top:10px"><summary class="meta">Suma automática</summary>${g.unit === 'km'
          ? `<button class="btn small" data-act="autorun" data-id="${g.id}" style="margin-top:8px">${g.auto ? 'Dejar de sumar mis carreras' : 'Sumar mis carreras'}</button>`
          : `<form class="row" data-form="autotx" data-goal="${g.id}"><label class="vh" for="ax_${g.id}">Importe exacto de la transferencia</label><input id="ax_${g.id}" name="amount" inputmode="decimal" placeholder="Importe de la transferencia (vacío = ninguna)" value="${g.auto ? g.auto.slice(3) : ''}" autocomplete="off"><button class="btn">Guardar</button></form>`}</details>` : ''}
        ${es.length ? `<details style="margin-top:10px"><summary class="meta">Historial (${es.length})</summary><ul class="list" style="margin-top:6px">${es.map(e =>
          `<li><span class="grow num">${fv(e.value)}</span><span class="meta">${e.day.split('-').reverse().join('/')}${e.id ? '' : ' · auto'}</span>${e.id ? `<button class="x" data-act="delentry" data-id="${e.id}" aria-label="Borrar marca">×</button>` : ''}</li>`).join('')}</ul></details>` : ''}</div>`;
    };
    return `<section class="grid">
      ${goals.map(goalCard).join('')}
      <div class="card"><h2>Nuevo objetivo</h2><form class="stack goalform" data-form="goal">
        <label class="vh" for="gk">Tipo de objetivo</label><select id="gk" name="kind"><option value="metric">📈 Con cantidad (tiempo, km, €…)</option><option value="hitos">🎯 Sin cantidad (viaje, proyecto…)</option></select>
        <label class="vh" for="gt">Objetivo</label><input id="gt" name="title" placeholder="Ej: Correr 10K en menos de 55 min / Viaje a Japón" required autocomplete="off">
        <label class="vh" for="ga">Área</label><select id="ga" name="area">${AREAS.map(a => `<option>${a}</option>`).join('')}</select>
        <div class="metric-only" style="display:flex;gap:8px"><label class="vh" for="gd">Dirección</label><select id="gd" name="direction" style="flex:1"><option value="down">Bajar hasta</option><option value="up">Llegar a</option></select>
          <label class="vh" for="gu">Unidad</label><select id="gu" name="unit" style="flex:1">${UNITS.map(u => `<option value="${u}">${u === 'tiempo' ? 'tiempo (mm:ss)' : u}</option>`).join('')}</select></div>
        <div class="metric-only"><label class="vh" for="gv">Meta</label><input id="gv" name="target" placeholder="Meta: 55:00" autocomplete="off" style="width:100%"></div>
        <p class="meta" style="margin:0">Con cantidad: el % sale de tus marcas. Sin cantidad: añade los pasos (elegir fechas, comprar vuelos…) y el % sale de los que completes.</p>
        <button class="btn primary">Crear objetivo</button></form></div>
      <div class="card full"><h2>Constancia ${year}</h2><div class="heat" role="img" aria-label="Mapa de calor de hábitos del año">${cells.join('')}</div></div>
    </section>`;
  },

  salud() {
    const now = new Date(), t = today(), last7 = [...Array(7)].map((_, i) => ymd(addDays(now, i - 6)));
    const week = thisWeek().reverse(); // de hoy hacia el lunes; el lunes empieza en blanco
    const todayMeals = S.meals.filter(m => m.day === t), wWork = S.workouts.filter(w => week.includes(w.day));
    const tot = (ms, k) => ms.reduce((a, m) => a + (m[k] ?? 0), 0);
    const km = wWork.filter(w => w.kind === 'run').reduce((a, w) => a + (+w.distance_km || 0), 0);
    const wItem = w => editW === w.id
      ? `<li><form class="row" data-form="editworkout" data-id="${w.id}" style="margin:0;width:100%">
          <label class="vh" for="ewt">Nombre</label><input id="ewt" name="title" value="${esc(w.title)}" style="flex:2 1 140px">
          <label class="vh" for="ewm">Tiempo (min o mm:ss)</label><input id="ewm" name="min" inputmode="decimal" pattern="[0-9:]*" value="${w.duration_min == null ? '' : w.duration_min % 1 ? fmtTime(Math.round(w.duration_min * 60)) : w.duration_min}" placeholder="mm:ss" style="flex:1 1 70px">
          <label class="vh" for="ewk">Kilómetros</label><input id="ewk" name="km" type="number" min="0" step="0.01" inputmode="decimal" value="${w.distance_km ?? ''}" placeholder="km" style="flex:1 1 70px">
          <button class="btn primary">Guardar</button><button class="btn" type="button" data-act="editw" data-id="">Cancelar</button></form></li>`
      : `<li><span class="sicon">${wIcon(w.kind)}</span><span class="grow">${esc(w.title || w.kind)}
          <div class="meta num">${durTxt(w.duration_min)}${w.distance_km ? ' · ' + w.distance_km + ' km' : ''}${w.distance_km && w.duration_min && w.kind === 'run' ? ' · ' + fmtTime((w.duration_min * 60) / w.distance_km) + '/km' : ''} · ${w.edited ? '✎ editado' : w.source === 'manual' ? 'manual' : esc(w.source.replace('watch', 'reloj'))}</div></span>
          <button class="x" data-act="editw" data-id="${w.id}" aria-label="Editar entreno" style="font-size:15px">✎</button>
          <button class="x" data-act="delworkout" data-id="${w.id}" aria-label="Borrar entreno">×</button></li>`;
    return `<section class="grid q4">
      <div class="card"><h2>Sueño · 7 días</h2>${bars(last7, d => health(d).sleep_min, fmtMin)}<div class="sub"><span>Media <b class="num">${fmtMin(Math.round(avg(last7.map(d => health(d).sleep_min))) || null)}</b></span></div></div>
      <div class="card"><h2>Pasos · 7 días</h2>${bars(last7, d => health(d).steps, v => v.toLocaleString('es'))}<div class="sub"><span>Media <b class="num">${Math.round(avg(last7.map(d => health(d).steps)) || 0).toLocaleString('es')}</b></span></div></div>
      <div class="card span2"><h2>Esta semana</h2><div class="stat num">${wWork.length}<small>entrenos</small></div>
        <div class="sub"><span>Carrera <b class="num">${km.toFixed(1)} km</b></span><span>Gym <b class="num">${wWork.filter(w => w.kind === 'gym').length}</b></span><span>Reposo <b class="num">${health(t).resting_hr ?? '–'}</b> ppm</span></div></div>

      <div class="card full"><h2>Comidas de hoy</h2>
        <div class="macros"><div><b class="num">${tot(todayMeals, 'kcal')}</b><span>kcal hoy</span></div><div><b class="num">${tot(todayMeals, 'protein')}g</b><span>proteína</span></div><div><b class="num">${tot(todayMeals, 'carbs')}g</b><span>carbos</span></div><div><b class="num">${tot(todayMeals, 'fat')}g</b><span>grasa</span></div></div>
        <form class="row" data-form="meal"><label class="vh" for="mt">Qué has comido</label><input id="mt" name="text" placeholder="Ej: 150 g de pollo con arroz y ensalada" required autocomplete="off" style="flex:3 1 220px"><button class="btn primary">Calcular con IA</button></form>
        ${favMeals().length ? `<div class="favs"><span class="meta">Habituales:</span>${favMeals().map((m, i) => `<span class="chip"><button data-act="addfav" data-i="${i}" title="${m.kcal} kcal · P ${m.protein} · C ${m.carbs} · G ${m.fat}">＋ ${esc(m.text)}</button><button class="x" data-act="delfav" data-i="${i}" aria-label="Quitar ${esc(m.text)} de habituales">×</button></span>`).join('')}</div>` : ''}
        <ul class="list" style="margin-top:12px">${todayMeals.map(m => `<li><span class="grow">${esc(m.text)}<div class="meta num">${m.kcal} kcal · P ${m.protein} · C ${m.carbs} · G ${m.fat}</div></span>${favMeals().some(f => f.text === m.text) ? '' : `<button class="x" data-act="favmeal" data-id="${m.id}" aria-label="Guardar como habitual" title="Guardar como habitual">☆</button>`}<button class="x" data-act="delmeal" data-id="${m.id}" aria-label="Borrar comida">×</button></li>`).join('') || '<li class="muted">Aún no hay comidas hoy.</li>'}</ul></div>

      <div class="card full"><h2>Entrenos de la semana</h2>
        <div class="toolbar" style="margin:0 0 6px"><span class="meta grow">Llegan solos del reloj y de Hevy (vía Health Connect)${STRAVA_CLIENT_ID ? ' y de Strava' : ''}. Pulsa ✎ para corregir distancia o tiempo.</span>
          ${!STRAVA_CLIENT_ID ? '' : stravaOn ? '<button class="btn" data-act="stravasync">↻ Strava</button>' : '<button class="btn" data-act="strava">Conectar Strava</button>'}</div>
        ${week.map(k => { const ws = wWork.filter(w => w.day === k); return ws.length ? `<div class="dayblock"><div class="dh2"><b>${dayLabel(k)}</b></div><ul class="list">${ws.map(wItem).join('')}</ul></div>` : ''; }).join('') || '<p class="muted">Semana nueva: aún no hay entrenos.</p>'}
        <form class="row" data-form="workout" style="margin-top:14px"><label class="vh" for="wk">Tipo</label><select id="wk" name="kind" style="flex:1 1 110px"><option value="gym">Gym</option><option value="run">Carrera</option><option value="otro">Otro</option></select>
          <label class="vh" for="wday">Día</label><select id="wday" name="day" style="flex:1 1 110px">${week.map(k => `<option value="${k}">${dayLabel(k)}</option>`).join('')}</select>
          <label class="vh" for="wt">Nombre</label><input id="wt" name="title" placeholder="Pierna, rodaje…" autocomplete="off" style="flex:2 1 140px">
          <label class="vh" for="wm">Tiempo (min o mm:ss)</label><input id="wm" name="min" inputmode="decimal" pattern="[0-9:]*" placeholder="mm:ss" style="flex:1 1 70px">
          <label class="vh" for="wd">Kilómetros</label><input id="wd" name="km" type="number" min="0" step="0.01" inputmode="decimal" placeholder="km" style="flex:1 1 70px"><button class="btn">Añadir</button></form></div>
    </section>`;
  },

  finanzas() {
    const now = new Date(), ref = new Date(now.getFullYear(), now.getMonth() + finOffset, 1), y = ref.getFullYear(), mo = ref.getMonth();
    const m = money(y, mo), rate = m.inc ? Math.round((m.save / m.inc) * 100) : null;
    const byCat = Object.entries(catOut(y, mo)).sort((a, b) => b[1] - a[1]), caps = budgetV().cats ?? {};
    const past = [1, 2, 3].map(i => { const d = new Date(y, mo - i, 1); return catOut(d.getFullYear(), d.getMonth()); });
    const avg3 = c => Math.round(past.reduce((a, p) => a + (p[c] ?? 0), 0) / 3);
    const maxCat = byCat[0]?.[1] ?? 1;
    // mes en curso: solo la última semana; meses anteriores: el mes entero
    const weekAgo = ymd(addDays(now, -6)), tx = [...m.tx].filter(t => finOffset || t.day >= weekAgo).sort((a, b) => b.day.localeCompare(a.day));
    const shop = [...S.shopping].sort((a, b) => a.done - b.done || (a.created_at ?? '').localeCompare(b.created_at ?? ''));
    const wishes = [...S.wishes].sort((a, b) => a.done - b.done || (b.created_at ?? '').localeCompare(a.created_at ?? ''));
    const pendingW = wishes.filter(w => !w.done).reduce((a, w) => a + (+w.price || 0), 0);
    const bankLine = db.demo ? '<span class="meta">Modo demo: el banco se conecta cuando configures Supabase.</span>'
      : bank?.accounts?.length ? `<span class="meta">Banco conectado hasta el ${new Date(bank.valid_until).toLocaleDateString('es-ES')}${bank.synced_at ? ` · actualizado ${fmtDT(bank.synced_at)}` : ''}</span><button class="btn small" data-act="banksync">↻</button><button class="btn small" data-act="bank">Renovar</button>`
      : '<button class="btn primary" data-act="bank">🏦 Conectar banco</button>';
    return `<div class="toolbar"><button class="btn" data-act="fin" data-d="-1" aria-label="Mes anterior">←</button><button class="btn" data-act="fin" data-d="1" aria-label="Mes siguiente">→</button>
        <h1 class="grow" style="font-size:20px;text-transform:capitalize">${MONTHS_L[mo]} ${y}</h1>${bankLine}</div>
      <section class="grid">
      <div class="card glow"><h2>Balance del mes</h2><div class="stat num">${eur(m.save)}<small>${rate != null ? `${rate}% ahorrado` : ''}</small></div>
        <div class="sub"><span>↑ Ingresos <b class="num">${eur(m.inc)}</b></span><span>↓ Gastos ${spent(m.out)}</span></div>
        ${budget() ? `<div class="meter ${m.out > budget() ? 'over' : ''}" role="progressbar" aria-valuenow="${Math.round(m.out)}" aria-valuemin="0" aria-valuemax="${budget()}" aria-label="Gasto del mes frente al tope"><span style="width:${Math.min(100, (m.out / budget()) * 100)}%"></span></div>` : ''}
        ${bank?.balance != null ? `<div class="sub"><span>Saldo en cuenta <b class="num">${eur(bank.balance, 2)}</b></span></div>` : ''}
        <details class="tope"><summary>✎ Tope</summary><form class="row" data-form="budget"><label class="vh" for="bl">Tope de gasto mensual</label><input id="bl" name="limit" type="number" min="0" step="10" inputmode="decimal" value="${budget() || ''}" placeholder="€ al mes"><button class="btn small">Guardar</button></form></details></div>
      <div class="card span2"><h2>Gastos por categoría</h2>${byCat.length ? `<ul class="catbars">${byCat.map(([c, v]) =>
        { const cap = +caps[c] || 0, over = cap && v > cap;
          return `<li class="${over ? 'overcap' : ''}"><span>${esc(c)}</span><div><i style="width:${(v / maxCat) * 100}%"></i></div><span class="num"><b class="${over ? 'over' : ''}">${over ? '⚠ ' : ''}${eur(v)}</b>${cap ? ` <span class="meta">de ${eur(cap)}</span>` : ''}</span></li>`; }).join('')}</ul>` : '<p class="muted">Sin gastos este mes.</p>'}
        <details class="tope"><summary>✎ Topes por categoría</summary><form class="stack" data-form="catcaps">
          <p class="meta" style="margin:0">Opcional: deja en blanco las que no quieras limitar. La sugerencia es tu media de los últimos 3 meses.</p>
          <div class="capgrid">${EXP_CATS.map((c, i) => `<label for="cap${i}">${esc(c)}</label><input id="cap${i}" name="${esc(c)}" type="number" min="0" step="10" inputmode="decimal" value="${caps[c] || ''}" placeholder="${avg3(c) ? 'media ' + avg3(c) + ' €' : '€'}">`).join('')}</div>
          <button class="btn small" style="align-self:flex-end">Guardar topes</button></form></details></div>

      <div class="card full"><h2>Movimientos</h2>
        <form class="row" data-form="tx"><label class="vh" for="xd">Fecha</label><input id="xd" name="day" type="date" value="${today()}" style="flex:1 1 140px">
          <label class="vh" for="xc">Concepto</label><input id="xc" name="description" placeholder="Concepto" required autocomplete="off" style="flex:3 1 180px">
          <label class="vh" for="xa">Importe</label><input id="xa" name="amount" type="number" step="0.01" min="0" inputmode="decimal" placeholder="€" required style="flex:1 1 90px">
          <label class="vh" for="xs">Tipo</label><select id="xs" name="sign" style="flex:1 1 100px"><option value="-1">Gasto</option><option value="1">Ingreso</option></select>
          <label class="vh" for="xk">Categoría</label><select id="xk" name="category" style="flex:1 1 140px">${FIN_CATS.map(c => `<option>${c}</option>`).join('')}</select><button class="btn">Añadir</button></form>
        <details class="txlist"><summary>${finOffset ? 'Movimientos del mes' : 'Últimos 7 días'} <span class="meta num">· ${tx.length}</span></summary>
        <ul class="list" style="margin-top:12px">${tx.map(t => `<li><span class="meta num" style="width:44px">${t.day.slice(8)}/${t.day.slice(5, 7)}</span>
          <span class="grow">${esc(t.description)}</span>
          <label class="vh" for="tc_${t.id}">Categoría</label><select id="tc_${t.id}" class="mini" data-change="txcat" data-id="${t.id}">${FIN_CATS.map(c => `<option ${c === t.category ? 'selected' : ''}>${c}</option>`).join('')}</select>
          <b class="num amt">${t.amount > 0 ? '+' : '−'}${eur(Math.abs(t.amount), 2)}</b>
          ${t.source === 'bank' ? '' : `<button class="x" data-act="deltx" data-id="${t.id}" aria-label="Borrar movimiento">×</button>`}</li>`).join('') || `<li class="muted">${finOffset ? 'Sin movimientos este mes.' : 'Sin movimientos esta semana.'}</li>`}</ul></details></div>

      ${debtsCard()}
      <div class="full grid halves">
      <div class="card"><h2>Lista de la compra</h2>
        <form class="row" data-form="shop"><label class="vh" for="sh">Añadir</label><input id="sh" name="text" placeholder="Añadir producto…" required autocomplete="off"><button class="btn">+</button></form>
        <button class="btn small" data-act="shopcsv" style="margin-top:10px">Importar CSV</button>
        <ul class="list" style="margin-top:10px">${shop.map(s => `<li class="${s.done ? 'done' : ''}"><button class="check ${s.done ? 'on' : ''}" data-act="shopt" data-id="${s.id}" aria-label="${esc(s.text)}">${s.done ? '✓' : ''}</button><span class="sicon">${ico(pick(SHOP_ICONS, s.text, 'bag'))}</span><span class="grow">${esc(s.text)}</span><button class="x" data-act="delshop" data-id="${s.id}" aria-label="Quitar">×</button></li>`).join('') || '<li class="muted">Lista vacía.</li>'}</ul>
        ${shop.some(s => s.done) ? '<button class="btn small" data-act="clearshop" style="margin-top:10px">Quitar comprados</button>' : ''}</div>
      <div class="card"><h2>Lista de deseos</h2>
        <form class="row" data-form="wish"><label class="vh" for="wt2">Deseo</label><input id="wt2" name="title" placeholder="¿Qué quieres?" required autocomplete="off" style="flex:3 1 160px">
          <label class="vh" for="wp">Precio</label><input id="wp" name="price" type="number" step="0.01" min="0" inputmode="decimal" placeholder="€" style="flex:1 1 80px">
          <label class="vh" for="wu">Enlace</label><input id="wu" name="url" type="url" placeholder="https://…" style="flex:2 1 140px"><button class="btn">+</button></form>
        <ul class="list" style="margin-top:10px">${wishes.map(w => `<li class="${w.done ? 'done' : ''}"><button class="check ${w.done ? 'on' : ''}" data-act="wisht" data-id="${w.id}" aria-label="Conseguido: ${esc(w.title)}">${w.done ? '✓' : ''}</button>
          <span class="grow">${/^https?:\/\//.test(w.url ?? '') ? `<a href="${esc(w.url)}" target="_blank" rel="noopener">${esc(w.title)} ↗</a>` : esc(w.title)}</span>
          <b class="num">${w.price ? eur(w.price) : ''}</b><button class="x" data-act="delwish" data-id="${w.id}" aria-label="Quitar">×</button></li>`).join('') || '<li class="muted">Aún no hay deseos.</li>'}</ul>
        ${pendingW ? `<div class="sub"><span>Total pendiente <b class="num">${eur(pendingW)}</b></span></div>` : ''}</div>
      </div>
      </section>`;
  },

  ajustes() {
    const acc = (prefs().accent ?? '#3dff9a').toLowerCase(), hidden = S.habits.filter(h => h.active === false);
    return `<div class="toolbar"><h1 class="grow" style="font-size:20px">Ajustes</h1></div><section class="grid">
      <div class="card span2"><h2>Tema</h2><div class="swatches" role="group" aria-label="Color del tema">${THEMES.map(([n, c]) =>
        `<button class="swatchbtn ${c === acc ? 'on' : ''}" data-act="theme" data-c="${c}" style="--s:${c}" aria-pressed="${c === acc}"><i></i>${n}</button>`).join('')}</div>
        <div style="display:flex;gap:10px;align-items:center;margin-top:14px"><label for="acc" class="meta">Otro color</label><input id="acc" type="color" class="swatch" value="${acc}" data-change="accent"></div></div>
      <div class="card"><h2>Metas</h2><form class="stack" data-form="prefs">
        <label for="pg" class="meta">Libros al año</label><input id="pg" name="readGoal" type="number" min="1" max="200" inputmode="numeric" value="${readGoal()}" required>
        <label for="ps" class="meta">Pasos al día (hábito automático)</label><input id="ps" name="stepsGoal" type="number" min="500" max="50000" step="500" inputmode="numeric" value="${stepsGoal()}" required>
        <button class="btn primary">Guardar</button></form></div>
      <div class="card"><h2>Notificaciones</h2><p class="meta" style="margin-top:0">Actívalas en cada dispositivo (Mac y móvil) para recibir los avisos de tareas y eventos.</p>
        <button class="btn" data-act="push">${BELL} Activar en este dispositivo</button></div>
      <div class="card"><h2>Calendario</h2><p class="meta" style="margin-top:0">Nombres y colores de las categorías de la agenda.</p><button class="btn" data-act="cats">Editar categorías</button></div>
      <div class="card"><h2>Hábitos quitados</h2>${hidden.length ? `<ul class="list">${hidden.map(h => `<li><span class="grow">${esc(h.name)}</span><button class="btn small" data-act="habitback" data-id="${h.id}">Recuperar</button></li>`).join('')}</ul>`
        : '<p class="meta" style="margin:0">Ninguno. Los que quites en Hoy aparecerán aquí, con su historial intacto.</p>'}</div>
      <div class="card"><h2>Tus datos</h2><p class="meta" style="margin-top:0">Descarga una copia de todo en un archivo, por si acaso.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="export">Descargar copia</button>
        ${db.demo ? '<button class="btn" data-act="demoreset">Empezar en limpio</button>' : '<button class="btn" data-act="logout">Cerrar sesión</button>'}</div></div>
    </section>`;
  },

  resumen() {
    const list = [...S.summaries].sort((a, b) => b.month.localeCompare(a.month));
    return `<div class="toolbar"><h1 class="grow" style="font-size:20px">Resúmenes mensuales</h1><button class="btn primary" data-act="summary">✦ Generar resumen del mes pasado</button></div>
      <p class="muted">Se generan solos el día 1 de cada mes con Gemini.</p>
      <section class="grid">${list.map(s => { const d = new Date(s.month + 'T12:00');
        return `<article class="card span2"><h2>${MONTHS_L[d.getMonth()]} ${d.getFullYear()}</h2><div class="summary">${esc(s.body)}</div></article>`; }).join('') || '<div class="card muted">Aún no hay resúmenes.</div>'}</section>`;
  },
};

function render() {
  if (!VIEWS[view]) view = 'hoy';
  const main = $('#main'), keepScroll = $('#tgbody')?.scrollTop, entering = view !== lastView;
  applyTheme(prefs().accent);
  document.querySelectorAll('nav a, a.gear').forEach(a => a.classList.toggle('on', a.dataset.v === view));
  main.innerHTML = (db?.demo ? `<p class="meta demobar">Modo prueba: los datos se guardan solo en este dispositivo. La IA, el banco, el reloj y los avisos funcionarán al conectar la nube.
    <button class="btn small" data-act="demoreset">Empezar en limpio</button></p>` : '') + VIEWS[view]();
  const tb = $('#tgbody'); if (tb) tb.scrollTop = entering || keepScroll == null ? (nightOpen ? yOf(NIGHT) : 0) : keepScroll; // el calendario abre a las 6:00
  // Animación de entrada solo al cambiar de pestaña, no al refrescar datos.
  main.classList.remove('enter');
  if (entering) {
    main.querySelectorAll(':scope > *, .grid > *').forEach((el, i) => el.style.setProperty('--i', Math.min(i, 12)));
    void main.offsetWidth; main.classList.add('enter');
  }
  lastView = view;
}

/* ---------- Diálogos ---------- */

function openEvent(task, day, minute = 540) {
  const d = task?.due_at ? new Date(task.due_at) : null;
  const mode = !task ? 'eve' : !task.remind_at ? 'none' : ['eve', 'morning', '1h'].find(m => +remindAt(d, m) === +new Date(task.remind_at)) ?? 'eve';
  const t = m => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
  const dlg = $('#dlg');
  dlg.innerHTML = `<form class="stack" data-form="event"><h2>${task ? 'Editar evento' : 'Nuevo evento'}</h2>
    <input type="hidden" name="id" value="${task?.id ?? ''}">
    <label for="et">Título</label><input id="et" name="title" value="${esc(task?.title)}" required autocomplete="off">
    <label for="edd">Día</label><input id="edd" name="date" type="date" value="${d ? ymd(d) : day}" required>
    <div style="display:flex;gap:8px"><div style="flex:1"><label for="eh">Empieza</label><input id="eh" name="start" type="time" value="${d ? hm(task.due_at) : t(minute)}" required style="width:100%"></div>
      <div style="flex:1"><label for="ee">Termina</label><input id="ee" name="end" type="time" value="${task?.end_at ? hm(task.end_at) : d ? t(d.getHours() * 60 + d.getMinutes() + 60) : t(minute + 60)}" style="width:100%"></div></div>
    <label for="ec">Categoría</label>${catSelect('ec', task?.category_id ?? '')}
    <label for="er">${BELL} Aviso</label>${remindSelect('er', mode)}
    ${task?.series ? `<label for="es" data-serie>⟳ Se repite cada semana. Aplicar los cambios a</label><select id="es" name="scope" data-serie><option value="one">Solo este día</option><option value="next">Este y los siguientes</option><option value="all">Toda la serie</option></select>
      <button type="button" class="btn" data-serie data-act="delseries" data-id="${task.id}">Borrar este y los siguientes</button>`
      : `<label for="eu">Repetir cada semana hasta (vacío = no se repite)</label><input id="eu" name="until" type="date">`}
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:6px">${task ? `<button type="button" class="btn" data-act="deltask" data-id="${task.id}">Borrar</button>` : ''}
      <button type="button" class="btn" data-act="dupev">Duplicar</button><span style="display:flex;gap:8px;margin-left:auto"><button type="button" class="btn" data-act="closedlg">Cancelar</button><button class="btn primary">Guardar</button></span></div></form>`;
  dlg.showModal();
  if (!task) $('#et').focus();
}

function openCats() {
  $('#dlg').innerHTML = `<div class="stack"><h2>Categorías del calendario</h2>
    <ul class="list">${cats().map(c => `<li><label class="vh" for="cc_${c.id}">Color de ${esc(c.name)}</label><input id="cc_${c.id}" type="color" value="${c.color}" data-change="catcolor" data-id="${c.id}" class="swatch">
      <label class="vh" for="cn_${c.id}">Nombre</label><input id="cn_${c.id}" class="grow" value="${esc(c.name)}" data-change="catname" data-id="${c.id}">
      <button class="x" data-act="delcat" data-id="${c.id}" aria-label="Borrar categoría ${esc(c.name)}">×</button></li>`).join('')}</ul>
    <form class="row" data-form="cat"><label class="vh" for="ncc">Color</label><input id="ncc" name="color" type="color" value="#3dff9a" class="swatch" style="flex:0 0 52px">
      <label class="vh" for="ncn">Nueva categoría</label><input id="ncn" name="name" placeholder="Nueva categoría" required autocomplete="off"><button class="btn">+</button></form>
    <div style="display:flex;justify-content:flex-end"><button type="button" class="btn primary" data-act="closedlg">Listo</button></div></div>`;
  if (!$('#dlg').open) $('#dlg').showModal();
}

/* ---------- Acciones ---------- */

const closeDlg = () => { if ($('#dlg').open) $('#dlg').close(); if (pendingRender) { pendingRender = false; render(); } };
const toggle = (t, id, k = 'done') => { const r = S[t].find(x => x.id === id); put(t, { ...r, [k]: !r[k] }); };
const ACTS = {
  habit: id => { const t = today(), lid = `${id}_${t}`; S.habit_logs.some(l => l.id === lid) ? del('habit_logs', lid) : put('habit_logs', { id: lid, habit_id: id, day: t }); },
  delhabit: id => { const h = S.habits.find(x => x.id === id); if (confirm(`¿Quitar el hábito "${h.name}"? Su historial se conserva.`)) put('habits', { ...h, active: false }); },
  task: id => toggle('tasks', id),
  deltask: id => { if (confirm('¿Borrar esta tarea?')) { closeDlg(); del('tasks', id); } },
  delseries: id => {
    const t = S.tasks.find(x => x.id === id), ids = S.tasks.filter(x => x.series === t.series && new Date(x.due_at) >= new Date(t.due_at)).map(x => x.id);
    if (confirm(`¿Borrar ${ids.length === 1 ? 'este evento' : `estos ${ids.length} eventos`}? No se puede deshacer.`)) { closeDlg(); del('tasks', ids); }
  },
  delnote: id => confirm('¿Borrar esta nota?') && del('notes', id),
  delgoal: id => confirm('¿Borrar este objetivo y su historial?') && (S.goal_entries = S.goal_entries.filter(e => e.goal_id !== id), S.goal_steps = S.goal_steps.filter(e => e.goal_id !== id), del('goals', id)),
  autorun: id => { const g = S.goals.find(x => x.id === id); put('goals', { ...g, auto: g.auto ? null : 'run' }); },
  editg: id => { editG = editG === id ? null : id || null; render(); },
  delentry: id => del('goal_entries', id),
  step: id => toggle('goal_steps', id),
  delstep: id => del('goal_steps', id),
  goaldone: id => toggle('goals', id),
  delmeal: id => del('meals', id),
  favmeal: id => { const { text, kcal, protein, carbs, fat } = S.meals.find(m => m.id === id); saveFavs([...favMeals(), { text, kcal, protein, carbs, fat }]); toast('Guardada en habituales'); },
  addfav: (_, el) => put('meals', { ...favMeals()[el.dataset.i], id: uid(), day: today() }),
  delfav: (_, el) => saveFavs(favMeals().filter((_, i) => i !== +el.dataset.i)),
  delworkout: id => confirm('¿Borrar este entreno?') && del('workouts', id),
  editw: id => { editW = id || null; render(); if (editW) $('#ewm')?.focus(); },
  cal: (_, el) => { calOffset = +el.dataset.d === 0 ? 0 : calOffset + +el.dataset.d; render(); },
  calmode: (_, el) => { calMode = el.dataset.m; calOffset = 0; render(); },
  newon: (_, el) => openEvent(null, el.dataset.day),
  night: () => { nightOpen = !nightOpen; render(); },
  slot: (_, el, e) => {
    const m = Math.floor(minAt(e.clientY - el.getBoundingClientRect().top) / 30) * 30;
    if (m < NIGHT && !nightOpen) return ACTS.night(); // en la franja unida no se puede elegir la hora: primero se despliega
    openEvent(null, el.dataset.day, Math.max(0, Math.min(1410, m)));
  },
  dupev: (_, el) => { // el formulario abierto pasa a ser la copia; el original no se toca (si era nuevo, se guarda antes)
    const form = el.form, f = form.elements; if (!form.reportValidity()) return;
    if (!f.id.value) FORMS.event(Object.fromEntries(new FormData(form)), form);
    f.id.value = ''; if (f.until) f.until.value = ''; form.querySelector('h2').textContent = 'Copia del evento: elige el día';
    form.querySelectorAll('[data-act=deltask], [data-serie]').forEach(x => x.remove()); el.remove();
    if (!$('#dlg').open) $('#dlg').showModal();
    f.date.focus();
  },
  editev: id => openEvent(S.tasks.find(t => t.id === id)),
  cats: () => openCats(),
  delcat: id => { if (confirm('¿Borrar esta categoría? Sus eventos quedan sin categoría.')) { del('cal_categories', id); setTimeout(openCats); } },
  closedlg: closeDlg,
  theme: (_, el) => { applyTheme(el.dataset.c); put('settings', { id: 'prefs', value: { ...prefs(), accent: el.dataset.c } }); },
  habitback: id => put('habits', { ...S.habits.find(h => h.id === id), active: true }),
  export: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }));
    a.download = `panel-de-vida-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  logout: async () => { await db.sb.auth.signOut(); localStorage.removeItem('pv_accent'); location.reload(); },
  demoreset: () => { if (!confirm('¿Borrar los datos de ejemplo y empezar con la app vacía? (Solo en este dispositivo)')) return;
    const d = Object.fromEntries(TABLES.map(t => [t, []])); d.habits = DEFAULT_HABITS; d.cal_categories = DEFAULT_CATS;
    localStorage.setItem('pv_demo3', JSON.stringify(d)); location.reload(); },
  gosalud: () => { location.hash = '#salud'; },
  fin: (_, el) => { finOffset += +el.dataset.d; render(); },
  deltx: id => confirm('¿Borrar este movimiento?') && del('fin_tx', id),
  shopt: id => { const x = S.shopping.find(i => i.id === id); put('shopping', { ...x, done: !x.done, done_at: x.done ? null : new Date().toISOString() }); },
  shopcsv: () => { // fuera de la página: al volver del selector la app se redibuja, y un input de dentro perdería el archivo
    picker = document.createElement('input');
    Object.assign(picker, { type: 'file', accept: '.csv,.txt,text/csv,text/comma-separated-values,text/plain,application/vnd.ms-excel' });
    picker.onchange = () => picker.files[0] && importShop(picker.files[0]).catch(e => toast('No se pudo importar: ' + e.message));
    picker.click();
  },
  delshop: id => del('shopping', id),
  clearshop: () => S.shopping.filter(s => s.done).forEach(s => del('shopping', s.id)),
  wisht: id => toggle('wishes', id),
  debtt: id => toggle('debts', id, 'settled'),
  bookdone: id => { const b = S.books.find(x => x.id === id); put('books', { ...b, status: 'done', page: b.pages ?? b.page, finished_on: today() }); toast('¡Libro terminado! 📚'); },
  showdone: id => { put('shows', { ...S.shows.find(s => s.id === id), status: 'done', finished_on: today() }); toast('¡Terminada! 🎬 Buscando algo nuevo para ti…'); recommend('show', id); },
  recnew: kind => { toast('Buscando otra…'); recommend(kind, recOf(kind)?.for); },
  recdel: kind => del('settings', 'rec_' + kind),
  recadd: async kind => {
    const r = recOf(kind); del('settings', 'rec_' + kind);
    if (kind === 'book') return FORMS.book({ title: r.title, author: r.author ?? '', pages: '' }, null);
    return FORMS.show({ kind: r.kind, title: r.title, poster: '' }, null);
  },
  delshow: id => confirm('¿Quitar de la lista?') && del('shows', id),
  delbook: id => confirm('¿Quitar este libro?') && del('books', id),
  deldebt: id => confirm('¿Borrar esta deuda?') && del('debts', id),
  delwish: id => confirm('¿Quitar de la lista de deseos?') && del('wishes', id),
  bank: async (_, el) => {
    if (db.demo) return toast('El banco se conecta cuando configures Supabase.');
    el.disabled = true;
    try { const r = await db.fn('bank', { action: 'connect', redirect_url: location.origin + location.pathname }); location.href = r.url; }
    catch (e) { toast('Banco: ' + e.message); el.disabled = false; }
  },
  banksync: async (_, el) => {
    el.disabled = true;
    try { const r = await db.fn('bank', { action: 'sync' }); await refreshBank(); toast(`Banco: ${r.added ?? 0} movimientos nuevos`); }
    catch (e) { toast('Banco: ' + e.message); }
    render();
  },
  push: () => enablePush(),
  strava: () => {
    if (db.demo) return toast('Strava se conecta cuando configures Supabase.');
    if (!STRAVA_CLIENT_ID) return toast('Falta STRAVA_CLIENT_ID en config.js (mira GUIA.md).');
    location.href = 'https://www.strava.com/oauth/authorize?' + new URLSearchParams({
      client_id: STRAVA_CLIENT_ID, response_type: 'code', redirect_uri: location.origin + location.pathname, scope: 'activity:read_all', approval_prompt: 'auto', state: 'strava',
    });
  },
  stravasync: async (_, el) => {
    el.disabled = true;
    try { const r = await db.fn('strava', { action: 'sync' }); S.workouts = await db.load('workouts'); toast(`Strava: ${r.activities ?? 0} actividades revisadas`); }
    catch (e) { toast('Strava: ' + e.message); }
    render();
  },
  summary: async (_, el) => {
    el.disabled = true; el.textContent = 'Generando…';
    try { await db.fn('ai', { action: 'summary' }); S.summaries = await db.load('summaries'); toast('Resumen listo'); }
    catch (e) { toast('Error: ' + e.message); }
    render();
  },
};

// Meta escrita por el usuario → número (segundos si es tiempo). Si no vale, avisa y devuelve null.
const goalTarget = (unit, v) => {
  const n = unit === 'tiempo' ? parseTime(v) : num(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(v.trim()) ? v.replaceAll('.', '') : v); // "2.400" = dos mil cuatrocientos
  if (n > 0) return n;
  toast(unit === 'tiempo' ? 'Escribe la meta como mm:ss, por ejemplo 55:00' : 'La meta debe ser un número mayor que 0'); return null;
};

const FORMS = {
  habit: f => put('habits', { id: uid(), name: f.name, sort: S.habits.length + 1, active: true, auto_rule: null }),
  task: f => {
    const due = f.due ? new Date(f.due) : null, r = remindAt(due, f.remind);
    if (r && r < new Date()) toast('Ojo: la hora del aviso ya ha pasado, no se enviará.');
    if (due) toast('Añadido a la Agenda (las cosas con fecha están allí).');
    return put('tasks', { id: uid(), title: f.title, due_at: due?.toISOString() ?? null, end_at: due ? new Date(+due + 3600e3).toISOString() : null, remind_at: r?.toISOString() ?? null, reminded: false, done: false });
  },
  event: f => {
    const old = S.tasks.find(t => t.id === f.id), days = weeklyDays(f.date, f.until), now = new Date();
    if (f.until && days.length < 2) return toast('Para repetirlo, la fecha final debe ser al menos una semana después.');
    const series = old?.series ?? (days.length > 1 ? uid() : null);
    // editar la serie: cada repetición conserva su semana y se mueve los mismos días que esta
    const noon = d => new Date(d + 'T12:00'), dayOf = t => ymd(new Date(t.due_at));
    const moved = old ? Math.round((noon(f.date) - noon(dayOf(old))) / 864e5) : 0;
    const serie = old?.series && ['next', 'all'].includes(f.scope) && S.tasks.filter(x => x.series === old.series && (f.scope === 'all' || new Date(x.due_at) >= new Date(old.due_at)));
    const items = serie ? serie.map(x => ({ base: x, day: ymd(addDays(noon(dayOf(x)), moved)) })) : days.map((day, i) => ({ base: i ? { ...old, id: null, done: false } : old, day }));
    const rows = items.map(({ base, day }) => {
      const due = new Date(`${day}T${f.start}`), r = remindAt(due, f.remind);
      let end = f.end ? new Date(`${day}T${f.end}`) : null;
      if (!end || end <= due) end = new Date(+due + 3600e3);
      return { done: false, ...base, id: base?.id ?? uid(), title: f.title, due_at: due.toISOString(), end_at: end.toISOString(), category_id: f.category || null,
        remind_at: r?.toISOString() ?? null, reminded: !!r && r < now, series };
    });
    if (serie) toast(`${rows.length} ${rows.length === 1 ? 'evento actualizado' : 'eventos actualizados'}`);
    else if (rows[0].reminded) toast('Ojo: la hora del aviso ya ha pasado, no se enviará.');
    else if (rows.length > 1) toast(`${rows.length} eventos creados, hasta el ${days.at(-1).split('-').reverse().join('/')}`);
    closeDlg();
    return put('tasks', rows);
  },
  cat: f => { put('cal_categories', { id: uid(), name: f.name, color: f.color, sort: S.cal_categories.length + 1 }); setTimeout(openCats); },
  note: f => put('notes', { id: uid(), title: f.title, body: f.body, updated_at: new Date().toISOString() }),
  goal: f => {
    if (f.kind === 'hitos') return put('goals', { id: uid(), area: f.area, title: f.title, kind: 'hitos', done: false, direction: null, target: null, unit: null });
    const target = goalTarget(f.unit, f.target); if (!target) return;
    return put('goals', { id: uid(), area: f.area, title: f.title, kind: 'metric', direction: f.direction, target, unit: f.unit, done: false });
  },
  step: (f, form) => put('goal_steps', { id: uid(), goal_id: form.dataset.goal, title: f.title, done: false, sort: S.goal_steps.filter(s => s.goal_id === form.dataset.goal).length + 1 }),
  editgoal: (f, form) => {
    const g = S.goals.find(x => x.id === form.dataset.goal), target = goalTarget(g.unit, f.target); if (!target) return;
    editG = null; return put('goals', { ...g, title: f.title.trim() || g.title, target });
  },
  autotx: (f, form) => { const a = num(f.amount); put('goals', { ...S.goals.find(x => x.id === form.dataset.goal), auto: a > 0 ? 'tx:' + a : null }); },
  entry: (f, form) => {
    const g = S.goals.find(x => x.id === form.dataset.goal), value = g.unit === 'tiempo' ? parseTime(f.value) : num(f.value);
    if (value == null || Number.isNaN(value)) return toast(g.unit === 'tiempo' ? 'Escribe el tiempo como mm:ss, por ejemplo 54:30' : 'Escribe un número');
    return put('goal_entries', { id: uid(), goal_id: g.id, day: f.day || today(), value });
  },
  workout: f => put('workouts', { id: uid(), day: f.day, kind: f.kind, title: f.title || null, duration_min: durIn(f.min), distance_km: num(f.km) || null, source: 'manual' }),
  editworkout: (f, form) => {
    const w = S.workouts.find(x => x.id === form.dataset.id); editW = null;
    return put('workouts', { ...w, title: f.title || null, duration_min: durIn(f.min), distance_km: num(f.km) || null, edited: true });
  },
  tx: f => {
    const a = num(f.amount);
    if (!a) return toast('Escribe un importe');
    return put('fin_tx', { id: uid(), day: f.day || today(), amount: Math.round(a * 100) / 100 * +f.sign, description: f.description, category: f.category, source: 'manual' });
  },
  show: async (f, form) => {
    const b = form?.querySelector('button'); if (b) { b.disabled = true; b.textContent = 'Buscando carátula…'; }
    const poster = /^https?:\/\//.test(f.poster) ? f.poster : await findPoster(f.kind, f.title);
    if (!poster) toast('No encontré la carátula: puedes pegar su URL al añadirla.');
    const peli = f.kind === 'peli';
    return put('shows', { id: uid(), kind: f.kind, title: f.title, poster_url: poster, status: peli ? 'done' : 'watching', finished_on: peli ? today() : null, updated_at: new Date().toISOString() });
  },
  page: (f, form) => { const b = S.books.find(x => x.id === form.dataset.id), p = Math.max(0, Math.round(num(f.page) || 0));
    // al llegar al 80 % del libro, una recomendación para el siguiente (una por libro)
    if (b.pages && p / b.pages >= 0.8 && recOf('book')?.for !== b.id) recommend('book', b.id);
    return put('books', { ...b, page: b.pages ? Math.min(p, b.pages) : p }); },
  // Portada, autor y páginas de Open Library (gratis, sin clave); si falla, se guarda igual sin portada.
  book: async (f, form) => {
    const b = form?.querySelector('button'); if (b) { b.disabled = true; b.textContent = 'Buscando portada…'; }
    let hit = {};
    try {
      const r = await fetch('https://openlibrary.org/search.json?' + new URLSearchParams({ q: `${f.title} ${f.author}`.trim(), limit: 1, fields: 'author_name,cover_i,number_of_pages_median' }));
      hit = (await r.json()).docs?.[0] ?? {};
    } catch { toast('Sin portada: no se pudo consultar Open Library.'); }
    return put('books', { id: uid(), title: f.title, author: f.author || hit.author_name?.[0] || null, cover_url: hit.cover_i ? `https://covers.openlibrary.org/b/id/${hit.cover_i}-M.jpg` : null,
      pages: +f.pages || hit.number_of_pages_median || null, page: 0, status: 'reading', started_on: today() });
  },
  prefs: f => {
    const steps = Math.round(num(f.stepsGoal)), rg = Math.round(num(f.readGoal));
    if (!(steps >= 500 && rg >= 1)) return toast('Revisa los números');
    const h = S.habits.find(x => x.id === 'h_pasos'); // el hábito automático sigue a la meta de pasos
    if (h) put('habits', { ...h, name: `Caminar ${steps.toLocaleString('es')} pasos`, auto_rule: `steps:${steps}` });
    put('settings', { id: 'prefs', value: { ...prefs(), readGoal: rg, stepsGoal: steps } }); toast('Guardado ✓');
  },
  budget: f => put('settings', { id: 'budget', value: { ...budgetV(), limit: Math.max(0, num(f.limit) || 0) } }),
  catcaps: f => put('settings', { id: 'budget', value: { ...budgetV(), cats: Object.fromEntries(Object.entries(f).filter(([, v]) => num(v) > 0).map(([k, v]) => [k, num(v)])) } }),
  debt: f => { const a = num(f.amount); if (!a) return toast('Escribe un importe');
    return put('debts', { id: uid(), person: f.person, concept: f.concept || null, amount: Math.round(a * 100) / 100, direction: f.direction, day: today(), settled: false }); },
  shop: f => put('shopping', { id: uid(), text: f.text, done: false, created_at: new Date().toISOString() }),
  wish: f => put('wishes', { id: uid(), title: f.title, price: f.price ? num(f.price) : null, url: f.url || null, done: false, created_at: new Date().toISOString() }),
  meal: async (f, form) => {
    const b = form.querySelector('button'); b.disabled = true; b.textContent = 'Calculando…';
    try {
      const r = await db.fn('ai', { action: 'meal', text: f.text });
      await put('meals', { id: uid(), day: today(), text: f.text, kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat });
    } catch (e) { toast('No se pudo calcular: ' + e.message); b.disabled = false; b.textContent = 'Calcular con IA'; }
  },
};

const CHANGES = {
  notetitle: el => put('notes', { ...S.notes.find(n => n.id === el.dataset.id), title: el.value, updated_at: new Date().toISOString() }),
  notebody: el => put('notes', { ...S.notes.find(n => n.id === el.dataset.id), body: el.value, updated_at: new Date().toISOString() }),
  catcolor: el => put('cal_categories', { ...S.cal_categories.find(c => c.id === el.dataset.id), color: el.value }),
  catname: el => el.value.trim() && put('cal_categories', { ...S.cal_categories.find(c => c.id === el.dataset.id), name: el.value.trim() }),
  accent: el => { applyTheme(el.value); put('settings', { id: 'prefs', value: { ...prefs(), accent: el.value } }); },
  txcat: el => put('fin_tx', { ...S.fin_tx.find(t => t.id === el.dataset.id), category: el.value }),
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && ACTS[el.dataset.act]) return ACTS[el.dataset.act](el.dataset.id, el, e);
  const card = e.target.closest('[data-href]');
  if (card && !e.target.closest('button, a, input, select, textarea')) location.hash = card.dataset.href;
});
// Agenda (semana): arrastrar un evento con el ratón cambia su hora y su día; desde el borde inferior, su duración. Snap de 15 min.
// shortcut: solo con ratón; en el móvil se edita tocando el evento, para no chocar con el desplazamiento.
document.addEventListener('pointerdown', e => {
  const btn = e.target.closest('.tev[data-act="editev"]'), t = btn && S.tasks.find(x => x.id === btn.dataset.id);
  if (!t || e.button || e.pointerType !== 'mouse') return;
  const box = btn.closest('.evpos'), r0 = btn.getBoundingClientRect(), resize = e.clientY > r0.bottom - 7;
  const s0 = +box.dataset.s, e0 = +box.dataset.e, day0 = box.parentElement.dataset.day;
  let dMin = 0, day = day0, moved = false;
  const move = ev => {
    const m0 = resize ? e0 : s0, m = Math.max(0, Math.min(resize ? 1440 : 1425, minAt(yOf(m0) + ev.clientY - e.clientY)));
    // dentro de la franja unida 1 px son 7 minutos: moverse por ella no cambia la hora
    dMin = !nightOpen && m0 < NIGHT && m < NIGHT ? 0 : Math.round((m - m0) / 15) * 15;
    moved ||= Math.abs(ev.clientY - e.clientY) > 4 || Math.abs(ev.clientX - e.clientX) > 4;
    if (!moved) return;
    box.classList.add('dragging');
    if (resize) { box.style.height = Math.max(HOUR_H / 4, yOf(e0 + dMin) - box.offsetTop - 2) + 'px'; return; }
    box.style.top = (!nightOpen && s0 + dMin < NIGHT ? 0 : yOf(s0 + dMin)) + 'px';
    const col = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.daycol');
    if (col && col.dataset.day !== day) { day = col.dataset.day; col.append(box); }
  };
  const up = () => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up);
    if (!moved) return;
    // no abrir el editor al soltar; si el navegador no manda ese clic, el filtro se quita solo para no comerse el siguiente
    const eat = ev => { ev.stopPropagation(); ev.preventDefault(); };
    addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, { capture: true }), 0);
    const due = new Date(t.due_at), end = t.end_at ? new Date(t.end_at) : new Date(due.getTime() + 3600e3);
    if (resize) return put('tasks', { ...t, end_at: new Date(Math.max(due.getTime() + 15 * 6e4, end.getTime() + dMin * 6e4)).toISOString() });
    const shift = Math.round((new Date(day + 'T12:00') - new Date(day0 + 'T12:00')) / 864e5) * 864e5 + dMin * 6e4;
    const by = iso => iso && new Date(new Date(iso).getTime() + shift).toISOString();
    put('tasks', { ...t, due_at: by(t.due_at), end_at: by(t.end_at), remind_at: by(t.remind_at), reminded: t.remind_at ? false : t.reminded });
  };
  addEventListener('pointermove', move); addEventListener('pointerup', up);
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.cell[data-act]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('submit', e => {
  const form = e.target; if (!FORMS[form.dataset.form]) return;
  e.preventDefault();
  FORMS[form.dataset.form](Object.fromEntries(new FormData(form)), form);
});
document.addEventListener('change', e => { const el = e.target; if (CHANGES[el.dataset.change]) CHANGES[el.dataset.change](el); });
$('#dlg').addEventListener('close', () => { if (pendingRender) { pendingRender = false; render(); } });
addEventListener('hashchange', () => { view = location.hash.slice(1) || 'hoy'; editW = editG = null; render(); $('#main').focus({ preventScroll: true }); scrollTo(0, 0); });
let lastNarrow = innerWidth < 900;
addEventListener('resize', () => { const n = innerWidth < 900; if (n !== lastNarrow && view === 'semana') { lastNarrow = n; calOffset = 0; render(); } lastNarrow = n; });
// El móvil corta la conexión en segundo plano: al volver, recarga todo para estar al día.
document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && db && !db.demo && await db.session()) { await loadAll(); await refreshBank(); softRender(); purgeShop(); } });

/* ---------- Notificaciones ---------- */

async function enablePush() {
  if (db.demo) return toast('Las notificaciones funcionan cuando conectes Supabase.');
  if (!('PushManager' in window)) return toast('Este navegador no admite notificaciones. Instala la app primero.');
  if (await Notification.requestPermission() !== 'granted') return toast('Permiso de notificaciones denegado.');
  const reg = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const j = sub.toJSON();
  await db.put('push_subs', { id: j.endpoint, sub: j });
  toast('Notificaciones activadas en este dispositivo ✓');
}

/* ---------- Login y arranque ---------- */

async function refreshBank() {
  if (db.demo) { bank = { balance: 3240.55 }; return; }
  const rows = await db.load('integrations', 'id,data');
  stravaOn = rows.some(r => r.id === 'strava');
  bank = rows.find(r => r.id === 'bank')?.data ?? null;
}

function showLogin() {
  document.body.classList.add('loggedout');
  $('#main').innerHTML = `<div class="card login glow"><h2>Entrar</h2>
    <form class="stack" id="login"><label for="le">Email</label><input id="le" name="email" type="email" autocomplete="email" required>
    <label for="lp">Contraseña</label><input id="lp" name="password" type="password" autocomplete="current-password" minlength="8" required>
    <button class="btn primary" name="mode" value="in">Entrar</button><button class="btn" name="mode" value="up">Crear cuenta</button></form></div>`;
  $('#login').addEventListener('submit', async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), mode = e.submitter?.value;
    const { error } = mode === 'up' ? await db.sb.auth.signUp(f) : await db.sb.auth.signInWithPassword(f);
    if (error) return toast(error.message);
    if (!(await db.session())) return toast('Revisa tu email para confirmar la cuenta y vuelve a entrar.');
    document.body.classList.remove('loggedout'); boot();
  });
}

async function boot() {
  await loadAll();
  for (const h of DEFAULT_HABITS) if (!S.habits.some(x => x.id === h.id)) await put('habits', h);
  if (!S.cal_categories.length) for (const c of DEFAULT_CATS) await put('cal_categories', c);
  if (!db.demo) {
    const q = new URLSearchParams(location.search), code = q.get('code'), state = q.get('state');
    if (code && (state === 'strava' || state === 'bank')) { // vuelta de autorizar en Strava o en el banco
      history.replaceState(null, '', location.pathname + (state === 'bank' ? '#finanzas' : '#salud'));
      view = state === 'bank' ? 'finanzas' : 'salud';
      try {
        if (state === 'strava') { await db.fn('strava', { action: 'connect', code }); S.workouts = await db.load('workouts'); toast('Strava conectado ✓'); }
        else { const r = await db.fn('bank', { action: 'session', code }); S.fin_tx = await db.load('fin_tx'); toast(`Banco conectado ✓ · ${r.added ?? 0} movimientos`); }
      } catch (e) { toast('No se pudo conectar: ' + e.message); }
    }
  }
  await refreshBank();
  db.live(onLive);
  render();
  purgeShop(); setInterval(purgeShop, 6e4);
}

(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  try {
    db = SUPABASE_URL ? await supaBackend() : demoBackend();
    (await db.session()) ? await boot() : showLogin();
  } catch (e) {
    $('#main').innerHTML = `<div class="card">No se pudo cargar: ${esc(e.message)}</div>`;
  }
})();
