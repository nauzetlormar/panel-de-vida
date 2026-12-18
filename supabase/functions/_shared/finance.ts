// Movimientos bancarios: convertir el formato de Enable Banking y categorizar por palabras clave.
// Sin imports para poder probarlo en Node (test/lib.test.mjs).

type R = Record<string, any>;

// El orden importa: gana la primera regla que encaje.
const RULES: [string, RegExp][] = [
  ['Nómina', /n[oó]mina|salario|payroll/i],
  ['Supermercado', /mercadona|carrefour|lidl|aldi|dia\b|eroski|consum|alcampo|hiperdino|spar|supermerc|ahorramas|bm\b|coop\b|la hucha/i],
  ['Restaurantes', /restaur|bar\b|cafe|cafeter|mcdonald|burger|kfc|telepizza|domino|just ?eat|glovo|uber ?eats|deliveroo|tapas|pizza|goiko|souvlaki|\bbk\b|delikia|sifoner|guachinche|kebab|sushi|panader|churrer/i],
  ['Transporte', /gasolin|repsol|cepsa|bp\b|shell|galp|disa|parking|aparcam|renfe|metro|bus|taxi|cabify|uber|bolt|peaje|vueling|ryanair|iberia|binter|itv|\boil\b|petrol|gasolinera|parkia|ferry|fred\.? ?olsen|titsa|rental|rent a car|eurent|cicar|moto/i],
  ['Suscripciones', /netflix|spotify|hbo|max\b|disney|prime|amazon prime|apple\.com|icloud|google|youtube|movistar|vodafone|orange|digi|o2|masmovil|yoigo|gym|gimnasio|basic.?fit|anytime|anthropic|claude|openai|chatgpt|linkedin/i],
  ['Hogar y facturas', /alquiler|hipoteca|endesa|iberdrola|naturgy|holaluz|agua|canal de isabel|emalsa|seguro|mapfre|mutua|comunidad|ibi/i],
  ['Salud', /farmacia|clinica|cl[ií]nica|dentist|hospital|optica|fisio|sanitas|adeslas|\bdkv\b|psic[oó]|m[eé]dic/i],
  ['Compras', /amazon|zara|primark|decathlon|ikea|el corte ingl|aliexpress|shein|mediamarkt|fnac|pccomponentes|action|asos|sephora|primor|bershka|pull ?& ?bear|stradivarius|kiwoko|chinatown|shopping|sequra/i],
  ['Ocio', /cine|teatro|concierto|ticketmaster|entradas|steam|playstation|nintendo|xbox|booking|airbnb|hotel|vr ?\+? ?zone|bowling|escape/i],
  ['Transferencias', /bizum|transferencia|traspaso|revolut/i],
];

export function categorize(description = '', amount = 0) {
  for (const [cat, re] of RULES) if (re.test(description)) return cat;
  return amount > 0 ? 'Ingresos' : 'Otros';
}

// Un movimiento de Enable Banking → fila de fin_tx.
export function txFromEB(t: R, accountUid: string) {
  const amt = Math.abs(Number(t.transaction_amount?.amount ?? 0)) * (t.credit_debit_indicator === 'DBIT' ? -1 : 1);
  const party = t.credit_debit_indicator === 'DBIT' ? t.creditor?.name : t.debtor?.name;
  const description = [party, ...(t.remittance_information ?? [])].filter(Boolean).join(' · ').slice(0, 200) || 'Movimiento';
  const ref = t.entry_reference || t.transaction_id || `${t.booking_date}_${amt}_${description}`;
  return {
    id: `eb_${accountUid.slice(0, 8)}_${ref}`,
    day: t.booking_date || t.value_date || t.transaction_date,
    amount: Math.round(amt * 100) / 100,
    description,
    category: categorize(description, amt),
    source: 'bank',
  };
}
