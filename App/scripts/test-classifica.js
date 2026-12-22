// Prova della classifica calcolata dai risultati: node scripts/test-classifica.js
// Stesso schema di test-injuries-report.js: il modulo .ts senza import a runtime viene transpilato al volo.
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

const { computeStandings, parseOwnResult, normalizeTeam } = loadTs('app/utils/classifica.ts');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  ok -', name);
}

const m = (giornata, home, away, hs, as, origin) => ({ giornata, home, away, homeScore: hs, awayScore: as, origin });

test('vittoria 3 punti, pareggio 1, sconfitta 0; differenza reti e gol fatti', () => {
  const rows = computeStandings([
    m('1', 'A', 'B', 2, 0, 'sync'),
    m('1', 'C', 'D', 1, 1, 'sync'),
  ]);
  const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
  assert.strictEqual(byName.A.pts, 3);
  assert.strictEqual(byName.B.pts, 0);
  assert.strictEqual(byName.C.pts, 1);
  assert.strictEqual(byName.D.pts, 1);
  assert.strictEqual(byName.A.gd, 2);
  assert.strictEqual(byName.A.gf, 2);
  assert.strictEqual(byName.B.ga, 2);
  assert.strictEqual(byName.C.d, 1);
});

test('ordina per punti, poi differenza reti, poi gol fatti, poi nome', () => {
  const rows = computeStandings([
    m('1', 'A', 'X', 1, 0, 'sync'),
    m('1', 'B', 'Y', 3, 0, 'sync'),
    m('2', 'A', 'Y', 0, 0, 'sync'),
  ]);
  // A: 4 pt; B: 3 pt; X/Y: A 0-0 Y → Y 1 pt; X 0 pt
  assert.deepStrictEqual(rows.map((r) => r.name), ['A', 'B', 'Y', 'X']);
});

test('partita senza punteggio non conta (sospesa o rinviata)', () => {
  const rows = computeStandings([
    m('1', 'A', 'B', 1, 0, 'sync'),
    { giornata: '2', home: 'A', away: 'C', homeScore: null, awayScore: null, origin: 'sync' },
  ]);
  const a = rows.find((r) => r.name === 'A');
  assert.strictEqual(a.p, 1);
  assert.ok(!rows.some((r) => r.name === 'C'));
});

test('stessa partita da sync e da inserimento manuale conta una volta sola', () => {
  const rows = computeStandings([
    m('3', 'Pontevecchio', 'Nuova Alba', 2, 0, 'manual'),
    m('3', 'Pontevecchio', 'Nuova Alba', 2, 0, 'sync'),
  ]);
  assert.strictEqual(rows.find((r) => r.name === 'Pontevecchio').p, 1);
});

test('il risultato da sync prevale su quello manuale a parità di partita', () => {
  const rows = computeStandings([
    m('3', 'P', 'N', 0, 0, 'manual'),
    m('3', 'P', 'N', 2, 1, 'sync'),
  ]);
  assert.strictEqual(rows.find((r) => r.name === 'P').pts, 3);
});

test('nomi diversi della stessa squadra sono unificati (alias e prefisso)', () => {
  const rows = computeStandings([
    m('1', 'Terni Football Club', 'Padule 1976', 1, 0, 'sync'),
    m('2', 'Terni Fc', 'Padule', 2, 2, 'manual'),
  ]);
  const names = rows.map((r) => r.name).sort();
  assert.deepStrictEqual(names, ['Padule 1976', 'Terni Football Club']);
  assert.strictEqual(rows.find((r) => r.name === 'Terni Football Club').p, 2);
});

test('nome non riconoscibile resta separato (nessuna fusione errata)', () => {
  const rows = computeStandings([m('1', 'Alfa', 'Beta', 1, 0, 'sync'), m('2', 'Alfa Romeo', 'Gamma', 0, 0, 'manual')]);
  // "Alfa Romeo" ha come prefisso "Alfa" ma la coda "Romeo" non è un anno né "Calcio": non si fonde.
  assert.ok(rows.some((r) => r.name === 'Alfa Romeo'));
  assert.ok(rows.some((r) => r.name === 'Alfa'));
});

test('normalizeTeam ignora maiuscole, punti e spazi', () => {
  assert.strictEqual(normalizeTeam('  S.  Valentino '), 's valentino');
});

test('parseOwnResult legge la nostra partita giocata dal risultato salvato', () => {
  const ev = {
    type: 'PARTITA',
    data: { competition: 'Campionato', status: 'FINISHED', giornata: '13', resultText: 'Ellera 0 - 2 Agape Pierantonio Umbertide' },
  };
  const r = parseOwnResult(ev);
  assert.deepStrictEqual(
    { home: r.home, away: r.away, homeScore: r.homeScore, awayScore: r.awayScore, giornata: r.giornata, origin: r.origin },
    { home: 'Ellera', away: 'Agape Pierantonio Umbertide', homeScore: 0, awayScore: 2, giornata: '13', origin: 'own' },
  );
});

test('parseOwnResult gestisce nomi con cifre (Padule 1976) e ignora partite non finite o di altre competizioni', () => {
  const ok = parseOwnResult({
    type: 'PARTITA',
    data: { competition: 'Campionato', status: 'FINISHED', giornata: '5', resultText: 'Padule 1976 0 - 2 Ellera' },
  });
  assert.strictEqual(ok.home, 'Padule 1976');
  assert.strictEqual(ok.awayScore, 2);
  assert.strictEqual(parseOwnResult({ type: 'PARTITA', data: { competition: 'Campionato', giornata: '6' } }), null);
  assert.strictEqual(
    parseOwnResult({ type: 'PARTITA', data: { competition: 'Coppa', status: 'FINISHED', resultText: 'Ellera 1 - 0 X' } }),
    null,
  );
  assert.strictEqual(parseOwnResult({ type: 'ALLENAMENTO', data: {} }), null);
});

test('la nostra partita (origin own) prevale sul manuale della stessa giornata', () => {
  const rows = computeStandings([
    m('13', 'Ellera', 'Agape Pierantonio Umbertide', 1, 1, 'manual'),
    m('13', 'Ellera', 'Agape Pierantonio Umbertide', 0, 2, 'own'),
  ]);
  assert.strictEqual(rows.find((r) => r.name === 'Ellera').gf, 0);
  assert.strictEqual(rows.find((r) => r.name === 'Ellera').ga, 2);
});


test('forma: ultimi 5 risultati, dal più recente, per giornata', () => {
  const ms = [];
  for (let g = 1; g <= 6; g++) ms.push(m(String(g), 'A', 'Z' + g, g === 2 ? 0 : 1, g === 2 ? 1 : 0, 'sync'));
  const a = computeStandings(ms).find((r) => r.name === 'A');
  // g1 1-0 V, g2 0-1 P, g3..g6 1-0 V: ultimi 5 dal più recente → V V V V P
  assert.deepStrictEqual(a.form, ['V', 'V', 'V', 'V', 'P']);
});

test('rendimento casa e trasferta in punti', () => {
  const rows = computeStandings([
    m('1', 'A', 'B', 2, 0, 'sync'), // A casa: 3
    m('2', 'C', 'A', 1, 1, 'sync'), // A trasferta: 1
    m('3', 'A', 'D', 0, 1, 'sync'), // A casa: 0
  ]);
  const a = rows.find((r) => r.name === 'A');
  assert.strictEqual(a.homePts, 3);
  assert.strictEqual(a.awayPts, 1);
});

test('gol fatti e subiti per partita', () => {
  const rows = computeStandings([m('1', 'A', 'B', 3, 1, 'sync'), m('2', 'A', 'C', 0, 0, 'sync')]);
  const a = rows.find((r) => r.name === 'A');
  assert.strictEqual(a.gfPerGame, 1.5);
  assert.strictEqual(a.gaPerGame, 0.5);
});

test('variazione di posizione rispetto alla giornata precedente', () => {
  const rows = computeStandings([
    m('1', 'A', 'B', 1, 0, 'sync'),
    m('2', 'B', 'A', 2, 0, 'sync'),
  ]);
  const a = rows.find((r) => r.name === 'A');
  const b = rows.find((r) => r.name === 'B');
  assert.strictEqual(a.pos, 2);
  assert.strictEqual(a.prevPos, 1);
  assert.strictEqual(a.delta, -1);
  assert.strictEqual(b.delta, 1);
});

test('squadra nuova nell\'ultima giornata: variazione non disponibile', () => {
  const rows = computeStandings([m('1', 'A', 'B', 1, 0, 'sync'), m('2', 'C', 'D', 1, 0, 'sync')]);
  assert.strictEqual(rows.find((r) => r.name === 'C').delta, null);
});

test('parseOwnResult legge anche la forma appiattita di loadEvents (campi di data al primo livello)', () => {
  // rowToEvent in app/data/events.ts spalma data sull'evento: competition/status/giornata/resultText non sono in ev.data.
  const ev = {
    id: 'x',
    type: 'PARTITA',
    date: '2026-12-20',
    competition: 'Campionato',
    status: 'FINISHED',
    giornata: '16',
    resultText: 'Terni Fc 3 - 3 Ellera',
  };
  const r = parseOwnResult(ev);
  assert.ok(r, 'la partita deve essere letta');
  assert.strictEqual(r.home, 'Terni Fc');
  assert.strictEqual(r.away, 'Ellera');
  assert.strictEqual(r.giornata, '16');
});

test('Ellera e le squadre affrontate compaiono con la forma appiattita', () => {
  const own = parseOwnResult({
    type: 'PARTITA', competition: 'Campionato', status: 'FINISHED', giornata: '6',
    resultText: 'Atletico BMG 1 - 1 Ellera',
  });
  const rows = computeStandings([own]);
  assert.ok(rows.find((r) => r.name === 'Ellera'), 'Ellera deve esserci');
  assert.ok(rows.find((r) => r.name === 'Atletico BMG'), 'Atletico BMG deve esserci');
});

console.log(`OK ${passed} test`);
