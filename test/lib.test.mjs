import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streak, remindAt, yearPct, ymd, parseTime, fmtTime, goalProgress, layoutDay, holidays, shopExpired, autoEntries, weeklyDays, minToY, yToMin, parseShopCsv, shopKey } from '../docs/lib.js';
import { categorize, txFromEB } from '../supabase/functions/_shared/finance.ts';
import { mergeWorkout, ruleMet } from '../supabase/functions/_shared/workouts.ts';
import { aggregate, sleepTotals } from '../supabase/functions/health-ingest/aggregate.ts';

test('streak cuenta desde ayer si hoy no está hecho', () => {
  const today = new Date(2026, 11, 17);
  assert.equal(streak(['2026-12-16', '2026-12-15', '2026-12-13'], today), 2);
  assert.equal(streak(['2026-12-17', '2026-12-16'], today), 2);
  assert.equal(streak([], today), 0);
});

test('remindAt', () => {
  const due = new Date(2026, 11, 20, 10, 30);
  assert.equal(ymd(remindAt(due, 'eve')), '2026-12-19');
  assert.equal(remindAt(due, 'eve').getHours(), 20);
  assert.equal(+remindAt(due, '1h'), +due - 3600e3);
  assert.equal(remindAt(due, 'morning').getHours(), 9);
  assert.equal(remindAt(due, 'none'), null);
  assert.equal(remindAt(null, 'eve'), null);
});

test('yearPct', () => {
  assert.equal(yearPct(new Date(2026, 0, 1)), 0);
  assert.equal(yearPct(new Date(2026, 6, 3)), 50);
});

test('aggregate agrupa por día local, sin duplicar pasos repetidos', () => {
  const p = {
    steps: [
      { count: 1000, start_time: '2026-12-16T23:30:00Z', end_time: '2026-12-16T23:45:00Z' }, // 00:30 en Madrid → 17
      { count: 500, start_time: '2026-12-17T08:00:00+01:00', end_time: '2026-12-17T09:00:00+01:00' },
      { count: 500, start_time: '2026-12-17T08:00:00+01:00', end_time: '2026-12-17T09:00:00+01:00' },
    ],
    sleep: [{ session_end_time: '2026-12-17T07:00:00+01:00', duration_seconds: 27000,
      stages: [{ stage: 'deep', duration_seconds: 3600 }, { stage: 'rem', duration_seconds: 5400 }, { stage: 'light', duration_seconds: 18000 }] }],
    resting_heart_rate: [{ bpm: 58, time: '2026-12-17T06:00:00+01:00' }],
    exercise: [{ type: 'RUNNING', start_time: '2026-12-17T18:00:00+01:00', duration_seconds: 1800, distance_meters: 5200 }],
  };
  const { days, workouts } = aggregate(p, 'Europe/Madrid');
  const d = days['2026-12-17'];
  assert.equal(Object.values(d.step_parts).reduce((a, b) => a + b, 0), 1500);
  assert.equal(sleepTotals(d.sleep_parts).total, 450);
  assert.equal(sleepTotals(d.sleep_parts).deep, 60);
  assert.equal(d.resting_hr, 58);
  assert.equal(workouts[0].kind, 'run');
  assert.equal(workouts[0].distance_km, 5.2);
  assert.equal(workouts[0].duration_min, 30);
});

test('parseTime y fmtTime', () => {
  assert.equal(parseTime('54:30'), 3270);
  assert.equal(parseTime('1:02:10'), 3730);
  assert.equal(parseTime('55'), 3300);
  assert.equal(parseTime(''), null);
  assert.equal(parseTime('abc'), null);
  assert.equal(fmtTime(3270), '54:30');
  assert.equal(fmtTime(3730), '1:02:10');
});

test('goalProgress: 10K bajo 55 min solo es 100% al bajar de 55', () => {
  const g = { direction: 'down', target: 3300 };
  assert.equal(goalProgress(g, []), 0);
  assert.equal(goalProgress(g, [{ day: '2026-01-01', value: 3720 }]), 0);
  assert.equal(goalProgress(g, [{ day: '2026-01-01', value: 3720 }, { day: '2026-02-01', value: 3510 }]), 50);
  assert.equal(goalProgress(g, [{ day: '2026-01-01', value: 3720 }, { day: '2026-03-01', value: 3301 }]), 99);
  assert.equal(goalProgress(g, [{ day: '2026-01-01', value: 3720 }, { day: '2026-03-01', value: 3299 }]), 100);
  const up = { direction: 'up', target: 9000 };
  assert.equal(goalProgress(up, [{ day: '2026-01-01', value: 3000 }, { day: '2026-02-01', value: 4500 }]), 50);
  assert.equal(goalProgress(up, [{ day: '2026-01-01', value: 9500 }]), 100);
});

test('mergeWorkout: distancia y tiempo del reloj, nombre de Strava', () => {
  const watch = { id: 'hc_1', source: 'watch', kind: 'run', title: 'running', duration_min: 31, distance_km: 5.3, start_at: 'a' };
  const strava = { id: 'strava_9', source: 'strava', kind: 'run', title: 'Rodaje al amanecer', duration_min: 30, distance_km: 5.1, start_at: 'b' };
  for (const m of [mergeWorkout(watch, strava), mergeWorkout(strava, watch)]) {
    assert.equal(m.title, 'Rodaje al amanecer');
    assert.equal(m.distance_km, 5.3);
    assert.equal(m.duration_min, 31);
    assert.equal(m.source, 'strava+watch');
  }
  assert.equal(mergeWorkout(watch, strava).id, 'hc_1'); // conserva la fila existente
  assert.deepEqual(mergeWorkout(undefined, strava), strava);
});

test('ruleMet', () => {
  assert.equal(ruleMet('steps:6000', 6000, 0), true);
  assert.equal(ruleMet('steps:6000', 5999, 90), false);
  assert.equal(ruleMet('move', 20000, 29), false);
  assert.equal(ruleMet('move', 0, 30), true);
  assert.equal(ruleMet(null, 99999, 999), false);
});

test('goalProgress con hitos (objetivo sin cantidad)', () => {
  const g = { kind: 'hitos', done: false };
  assert.equal(goalProgress(g, [], []), 0);
  assert.equal(goalProgress(g, [], [{ done: true }, { done: false }, { done: false }, { done: true }]), 50);
  assert.equal(goalProgress(g, [], [{ done: true }, { done: true }]), 100);
  assert.equal(goalProgress({ ...g, done: true }, [], []), 100);
});

test('layoutDay pone en columnas los eventos que se solapan', () => {
  const l = layoutDay([{ id: 'a', s: 540, e: 600 }, { id: 'b', s: 570, e: 630 }, { id: 'c', s: 600, e: 660 }, { id: 'd', s: 720, e: 780 }]);
  assert.deepEqual([l.a.col, l.b.col, l.c.col], [0, 1, 0]);
  assert.equal(l.a.cols, 2);
  assert.deepEqual(l.d, { col: 0, cols: 1 });
});

test('finanzas: categorías y movimientos de Enable Banking', () => {
  assert.equal(categorize('MERCADONA LAS PALMAS', -42), 'Supermercado');
  assert.equal(categorize('Bizum de Ana', 20), 'Transferencias');
  assert.equal(categorize('xyz', 15), 'Ingresos');
  assert.equal(categorize('xyz', -15), 'Otros');
  const t = txFromEB({ entry_reference: 'R1', transaction_amount: { amount: '12.50', currency: 'EUR' }, credit_debit_indicator: 'DBIT',
    creditor: { name: 'Netflix' }, remittance_information: ['Suscripción'], booking_date: '2026-12-10' }, 'acc-123456789');
  assert.deepEqual(t, { id: 'eb_acc-1234_R1', day: '2026-12-10', amount: -12.5, description: 'Netflix · Suscripción', category: 'Suscripciones', source: 'bank' });
  assert.equal(txFromEB({ transaction_amount: { amount: '1500' }, credit_debit_indicator: 'CRDT', debtor: { name: 'EMPRESA SL' }, remittance_information: ['NOMINA DIC'], booking_date: '2026-12-01' }, 'x').category, 'Nómina');
});

test('sueño: la misma noche reenviada varias veces cuenta una vez; códigos numéricos de Health Connect', () => {
  // caso real del Redmi Watch: tres versiones de la noche que empieza a las 23:27
  const sleep = [['2026-12-18T00:23:00Z', 56], ['2026-12-18T06:33:00Z', 426], ['2026-12-18T07:24:00Z', 477]]
    .map(([end, min]) => ({ session_end_time: end, duration_seconds: min * 60, stages: [{ stage: 5, duration_seconds: 3600 }, { stage: 1, duration_seconds: 600 }] }));
  const { days, workouts } = aggregate({ sleep, exercise: [{ type: '70', title: 'Pierna', start_time: '2026-12-18T17:00:00Z', duration_seconds: 3600 }] }, 'Atlantic/Canary');
  const t = sleepTotals(days['2026-12-18'].sleep_parts);
  assert.equal(t.total, 467); // 477 min menos 10 despierto
  assert.equal(t.deep, 60);
  assert.equal(workouts[0].kind, 'gym');
  // una siesta que no se solapa sí se suma
  assert.equal(sleepTotals({ ...days['2026-12-18'].sleep_parts, '2026-12-18T15:00': { end: '2026-12-18T15:30:00Z', total: 30, deep: 0, rem: 0 } }).total, 497);
});

test('categorías de comercios habituales en Canarias', () => {
  assert.equal(categorize('GM OIL STA CRUZ', -40), 'Transporte');
  assert.equal(categorize('PARKIA TRINIDAD T', -4), 'Transporte');
  assert.equal(categorize('Psicóloga · sesión', -55), 'Salud');
  assert.equal(categorize('DELIKIA SP', -1.2), 'Restaurantes');
  assert.equal(categorize('ANTHROPIC CLAUDE', -18), 'Suscripciones');
  assert.equal(categorize('COMPRA CON TARJETA', -30), 'Otros');
});

test('festivos nacionales: Viernes Santo cambia cada año', () => {
  assert.equal(holidays(2026)['2026-04-03'], 'Viernes Santo');
  assert.equal(holidays(2027)['2027-03-26'], 'Viernes Santo');
  assert.equal(holidays(2027)['2027-12-25'], 'Navidad');
  assert.equal(Object.keys(holidays(2027)).length, 10);
});

test('compra: lo comprado caduca a la hora; lo pendiente, nunca', () => {
  const now = Date.parse('2026-12-22T19:00:00Z');
  assert.equal(shopExpired({ done: true, done_at: '2026-12-22T17:59:00Z' }, now), true);
  assert.equal(shopExpired({ done: true, done_at: '2026-12-22T18:01:00Z' }, now), false);
  assert.equal(shopExpired({ done: false, done_at: null }, now), false);
  assert.equal(shopExpired({ done: true }, now), false); // sin hora no se borra
});

test('objetivos automáticos: suman carreras o transferencias del importe exacto, solo del año', () => {
  const runs = [{ kind: 'run', distance_km: 5, day: '2027-01-02' }, { kind: 'run', distance_km: 7.5, day: '2027-01-05' },
    { kind: 'run', distance_km: 10, day: '2026-12-31' }, { kind: 'walking', distance_km: 3, day: '2027-01-03' }, { kind: 'run', distance_km: null, day: '2027-01-04' }];
  const tx = [{ amount: -200, description: 'PAGO TRANSFERENCIAS', day: '2027-01-03' }, { amount: -100, description: 'PAGO TRANSFERENCIAS', day: '2027-01-03' },
    { amount: -200, description: 'ZARA', day: '2027-01-04' }, { amount: 200, description: 'TRANSFERENCIA RECIBIDA', day: '2027-01-05' }];
  const km = { auto: 'run', direction: 'up', target: 500 }, inv = { auto: 'tx:200', direction: 'up', target: 1200 };
  const eKm = autoEntries(km, runs, tx, 2027), eInv = autoEntries(inv, runs, tx, 2027);
  assert.deepEqual(eKm.map(e => e.value), [5, 7.5]);
  assert.deepEqual(eInv, [{ day: '2027-01-03', value: 200 }]);
  assert.equal(goalProgress(km, eKm), 3); // 12,5 de 500
  assert.equal(goalProgress(inv, [...eInv, { day: '2027-02-01', value: 1000 }]), 100); // lo manual se suma
  assert.deepEqual(autoEntries({ direction: 'up' }, runs, tx, 2027), []);
});

test('repetición semanal: incluye el último día, cruza año y cambio de hora, y tiene tope', () => {
  assert.deepEqual(weeklyDays('2026-12-28', '2027-01-11'), ['2026-12-28', '2027-01-04', '2027-01-11']);
  assert.deepEqual(weeklyDays('2027-03-22', '2027-04-06'), ['2027-03-22', '2027-03-29', '2027-04-05']);
  assert.deepEqual(weeklyDays('2027-01-04', ''), ['2027-01-04']);
  assert.deepEqual(weeklyDays('2027-01-04', '2026-12-01'), ['2027-01-04']);
  assert.equal(weeklyDays('2027-01-04', '2099-01-01').length, 53);
});

test('agenda: la madrugada unida ocupa una hora y la conversión es reversible', () => {
  assert.deepEqual([0, 180, 360, 420, 1440].map(m => minToY(m, 48, false)), [0, 24, 48, 96, 48 * 19]);
  assert.deepEqual([0, 180, 360, 1440].map(m => minToY(m, 48, true)), [0, 144, 288, 48 * 24]);
  for (const open of [true, false]) for (const m of [0, 90, 359, 360, 615, 1440]) assert.ok(Math.abs(yToMin(minToY(m, 48, open), 48, open) - m) < 1e-9);
});

test('lista de la compra desde CSV: separadores, comillas, cabecera opcional y repetidos', () => {
  assert.deepEqual(parseShopCsv('\uFEFFCategoría,Producto,Cantidad,Unidad\r\nCarne,"Pollo, pechuga",1.5,kg\r\nFruta,Plátanos,6,\r\n,,,\r\n'), ['Pollo, pechuga (1.5 kg)', 'Plátanos (6)']);
  assert.deepEqual(parseShopCsv('Alimento;Cantidad\nArroz;1,5 kg\nHuevos;12\nArroz;500 g'), ['Arroz (1,5 kg + 500 g)', 'Huevos (12)']);
  assert.deepEqual(parseShopCsv('Avena,500 g\nLeche,2 L'), ['Avena (500 g)', 'Leche (2 L)']);
  assert.deepEqual(parseShopCsv('Producto\nAvena\n"Queso ""light"""'), ['Avena', 'Queso "light"']);
  assert.deepEqual(parseShopCsv('Lista semana 1,\nIngrediente,Peso\nSalmón,300 g'), ['Salmón (300 g)']);
  assert.deepEqual(parseShopCsv('\n\n'), []);
  assert.equal(shopKey('Plátanos (6)'), shopKey('platanos'));
});
