// Prove della logica pura di infortuni attivi e scheda partita: node scripts/test-injuries-report.js
// Stesso schema di test-match-stats.js: i moduli .ts senza import a runtime vengono transpilati al volo.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ts = require('typescript');

function loadTs(rel) {
  const src = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
  const out = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', out)(mod, mod.exports, require);
  return mod.exports;
}

const { activeInjuryFromStatuses, activeInjuriesForPlayers } = loadTs('app/utils/injuries.ts');
const { buildMatchReportHtml, buildTimeline, formatReportDate, escapeHtml } = loadTs('app/utils/matchReport.ts');

let count = 0;
function test(name, fn) {
  fn();
  count += 1;
  console.log(`  ok  ${name}`);
}

console.log('Infortuni attivi');

test('striscia che arriva all\'ultimo allenamento è attiva, con durata e chiave come la scheda', () => {
  const r = activeInjuryFromStatuses([
    { date: '2026-12-01', status: 'presente' },
    { date: '2026-12-03', status: 'infortunato' },
    { date: '2026-12-05', status: 'infortunato' },
    { date: '2026-12-08', status: 'differenziato' },
  ]);
  assert.deepStrictEqual(r, { key: '2026-12-03_2026-12-08', from: '2026-12-03', to: '2026-12-08', length: 3, status: 'differenziato' });
});

test('una striscia chiusa da un allenamento presente non è attiva', () => {
  const r = activeInjuryFromStatuses([
    { date: '2026-12-03', status: 'infortunato' },
    { date: '2026-12-05', status: 'presente' },
  ]);
  assert.strictEqual(r, null);
});

test('presenza mancante (undefined) interrompe la striscia', () => {
  assert.strictEqual(
    activeInjuryFromStatuses([{ date: '2026-12-03', status: 'infortunato' }, { date: '2026-12-05' }]),
    null,
  );
});

test('booleani della vecchia convenzione: false = assente, interrompe la striscia', () => {
  assert.strictEqual(
    activeInjuryFromStatuses([{ date: '2026-12-03', status: 'infortunato' }, { date: '2026-12-05', status: false }]),
    null,
  );
});

test('nessun allenamento o nessun infortunio: null', () => {
  assert.strictEqual(activeInjuryFromStatuses([]), null);
  assert.strictEqual(activeInjuryFromStatuses([{ date: '2026-12-03', status: 'presente' }]), null);
});

test('activeInjuriesForPlayers: riordina per data/ora, ordina per durata, salta chi è a posto', () => {
  const trainings = [
    { date: '2026-12-10', time: '18:45', presenze: { a: 'infortunato', b: 'presente' } },
    { date: '2026-12-03', time: '18:45', presenze: { a: 'infortunato', b: 'infortunato' } },
    { date: '2026-12-05', time: '18:45', presenze: { a: 'infortunato', b: 'infortunato' } },
  ];
  const players = [{ id: 'a', name: 'Alfa' }, { id: 'b', name: 'Beta' }, { id: 'c', name: 'Gamma' }];
  const out = activeInjuriesForPlayers(trainings, players);
  // a: 3 allenamenti consecutivi fino all'ultimo (10/12) -> attivo; b: si è fermato al 10/12 con presente -> no
  assert.deepStrictEqual(out.map((x) => x.playerId), ['a']);
  assert.strictEqual(out[0].length, 3);
  assert.strictEqual(out[0].from, '2026-12-03');
});

console.log('Scheda partita');

test('formatReportDate: AAAA-MM-GG -> GG/MM/AAAA, altro invariato', () => {
  assert.strictEqual(formatReportDate('2026-08-26'), '26/08/2026');
  assert.strictEqual(formatReportDate('domani'), 'domani');
  assert.strictEqual(formatReportDate(undefined), '');
});

test('escapeHtml neutralizza i caratteri pericolosi', () => {
  assert.strictEqual(escapeHtml(`<img src=x onerror="a">&'`), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
});

const base = {
  homeName: 'Padule',
  awayName: 'Ellera',
  scoreHome: 2,
  scoreAway: 0,
  date: '2026-08-26',
  time: '16:45',
  competition: 'Coppa',
  giornata: '2',
  durationMinutes: 90,
  goals: [
    { minute: 72, team: 'HOME', scorer: 'Battistelli' },
    { minute: 52, team: 'HOME', scorer: 'Autogol' },
  ],
  subs: [{ minute: 65, team: 'AWAY', outName: 'Mennini', inName: 'Vitali' }],
  cards: [{ minute: 75, team: 'AWAY', color: 'YELLOW', playerName: 'Vitali', auto: true }],
};

test('cronologia ordinata per minuto, con nomi di squadra corretti', () => {
  const rows = buildTimeline(base).map((r) => r.minute);
  assert.deepStrictEqual(rows, [52, 65, 72, 75]);
  const html = buildTimeline(base).map((r) => r.html).join('\n');
  assert.ok(html.includes('(Padule)'));
  assert.ok(html.includes('(Ellera)'));
  assert.ok(html.includes('doppio giallo'));
});

test('HTML della scheda: risultato, durata, meta e nessun evento', () => {
  const html = buildMatchReportHtml(base);
  assert.ok(html.includes('2 - 0'));
  assert.ok(html.includes('Durata: 90 minuti'));
  assert.ok(html.includes('26/08/2026 · 16:45 · Coppa · 2ª giornata'));
  const empty = buildMatchReportHtml({ ...base, goals: [], subs: [], cards: [] });
  assert.ok(empty.includes('Nessun evento registrato.'));
});

test('HTML della scheda: i nomi vengono escapati', () => {
  const html = buildMatchReportHtml({ ...base, awayName: '<script>x</script>' });
  assert.ok(!html.includes('<script>x</script>'));
  assert.ok(html.includes('&lt;script&gt;x&lt;/script&gt;'));
});

console.log(`\nOK ${count} test`);
