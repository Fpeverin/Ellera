// Prove della logica pura delle statistiche: node scripts/test-match-stats.js
// Nessun test runner nel progetto: i moduli .ts senza import a runtime vengono transpilati al volo.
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

const { computePlayerMatch, sumStats, EMPTY_TOTALS } = loadTs('app/data/matchStats.ts');

let count = 0;
function test(name, fn) {
  try {
    fn();
    count += 1;
  } catch (e) {
    console.error(`FALLITO: ${name}\n  ${e.message}`);
    process.exitCode = 1;
  }
}

// ---- fixture ----
const player = (id, role = 'DIFENSORE') => ({ id, name: id.toUpperCase(), role });
const lineupOf = (field, bench = []) => ({ moduleName: null, convocati: [...field, ...bench], field, bench });
const mk = (o = {}) => ({
  event: {
    id: 'e1', date: '2026-11-08', opponent: 'Montone', competition: 'Campionato',
    goals: [], subs: [], cards: [], ...(o.event || {}),
  },
  lineup: 'lineup' in o ? o.lineup : lineupOf(['vescovi'], ['panca']),
  listaGara: o.listaGara ?? null,
  isHome: o.isHome ?? true,
});

// ---- Task 1: matchStats ----
test('titolare_90', () => {
  const s = computePlayerMatch(mk(), player('vescovi'));
  assert.strictEqual(s.status, 'TITOLARE');
  assert.strictEqual(s.minutes, 90);
  assert.strictEqual(s.offMinute, null);
});

test('titolare_sostituito_54', () => {
  const m = mk({ event: { subs: [{ minute: 54, outId: 'vescovi', inId: 'panca' }] } });
  const s = computePlayerMatch(m, player('vescovi'));
  assert.strictEqual(s.minutes, 54);
  assert.strictEqual(s.offMinute, 54);
  assert.strictEqual(sumStats([s]).subbedOff, 1);
});

test('subentrato_64', () => {
  const m = mk({ event: { matchDurationMinutes: 90, subs: [{ minute: 64, outId: 'vescovi', inId: 'panca' }] } });
  const s = computePlayerMatch(m, player('panca'));
  assert.strictEqual(s.status, 'SUBENTRATO');
  assert.strictEqual(s.minutes, 26);
  assert.strictEqual(s.onMinute, 64);
});

test('stati_panchina_nc_senza_formazione', () => {
  const panchina = computePlayerMatch(mk(), player('panca'));
  assert.strictEqual(panchina.status, 'PANCHINA');
  assert.strictEqual(panchina.minutes, 0);
  assert.strictEqual(computePlayerMatch(mk(), player('altro')).status, 'NON_CONVOCATO');
  assert.strictEqual(computePlayerMatch(mk({ lineup: null }), player('altro')).status, 'SENZA_FORMAZIONE');
});

test('entrato_non_in_lineup', () => {
  const m = mk({ event: { subs: [{ minute: 70, outId: 'vescovi', inId: 'fuorilista' }] } });
  const s = computePlayerMatch(m, player('fuorilista'));
  assert.strictEqual(s.status, 'SUBENTRATO');
  assert.strictEqual(sumStats([s]).notCalled, 0);
});

test('gol_per_id_e_per_nome', () => {
  const m = mk({
    event: {
      goals: [
        { team: 'HOME', minute: 77, scorerId: 'vescovi' },
        { team: 'HOME', minute: 12, scorer: 'VESCOVI' },
        { team: 'HOME', minute: 30, scorer: 'ALTRO', scorerId: 'altro' },
      ],
    },
  });
  assert.deepStrictEqual(computePlayerMatch(m, player('vescovi')).goals, [12, 77]);
});

test('gol_contato_anche_se_il_lato_e_storico_invertito', () => {
  // Dati storici (prima della correzione casa/trasferta del 2026-10) possono avere team opposto:
  // un gol attribuito al giocatore per id non va perso (regressione vista su Sorbelli e Coulibaly).
  const m = mk({ isHome: true, event: { goals: [{ team: 'AWAY', minute: 40, scorerId: 'vescovi' }] } });
  assert.deepStrictEqual(computePlayerMatch(m, player('vescovi')).goals, [40]);
});

test('cartellini', () => {
  const m1 = mk({
    event: { cards: [
      { minute: 80, playerId: 'vescovi', color: 'RED' },
      { minute: 41, playerId: 'vescovi', color: 'YELLOW' },
    ] },
  });
  const s1 = computePlayerMatch(m1, player('vescovi'));
  assert.deepStrictEqual(s1.cards, [{ minute: 41, kind: 'YELLOW' }, { minute: 80, kind: 'RED' }]);
  const t1 = sumStats([s1]);
  assert.strictEqual(t1.yellows, 1);
  assert.strictEqual(t1.reds, 1);

  const m2 = mk({
    event: { cards: [
      { minute: 30, playerId: 'vescovi', color: 'YELLOW' },
      { minute: 60, playerId: 'vescovi', color: 'YELLOW' },
      { minute: 60, playerId: 'vescovi', color: 'RED', autoFromSecondYellow: true },
    ] },
  });
  const t2 = sumStats([computePlayerMatch(m2, player('vescovi'))]);
  assert.strictEqual(t2.yellows, 2);
  assert.strictEqual(t2.reds, 1);

  const m3 = mk({ event: { cards: [{ minute: 70, playerId: 'vescovi', type: '2Y' }] } });
  const t3 = sumStats([computePlayerMatch(m3, player('vescovi'))]);
  assert.strictEqual(t3.yellows, 1);
  assert.strictEqual(t3.reds, 1);
});

test('subiti_portiere_trasferta', () => {
  const m = mk({
    isHome: false,
    lineup: lineupOf(['gk1'], ['gk2']),
    event: {
      subs: [{ minute: 54, outId: 'gk1', inId: 'gk2' }],
      goals: [
        { team: 'HOME', minute: 10 },
        { team: 'HOME', minute: 60 },
        { team: 'AWAY', minute: 20, scorerId: 'vescovi' },
      ],
    },
  });
  assert.strictEqual(computePlayerMatch(m, player('gk1', 'PORTIERE')).conceded, 1);
});

test('due_portieri', () => {
  const m = mk({
    isHome: false,
    lineup: lineupOf(['gk1'], ['gk2']),
    event: {
      matchDurationMinutes: 90,
      subs: [{ minute: 54, outId: 'gk1', inId: 'gk2' }],
      goals: [{ team: 'HOME', minute: 10 }, { team: 'HOME', minute: 60 }],
    },
  });
  assert.strictEqual(computePlayerMatch(m, player('gk1', 'PORTIERE')).conceded, 1);
  assert.strictEqual(computePlayerMatch(m, player('gk2', 'PORTIERE')).conceded, 1);
  assert.strictEqual(computePlayerMatch(m, player('vescovi')).conceded, 0);
});

test('durata_dedotta_dall_ultimo_evento', () => {
  const m = mk({ event: { goals: [{ team: 'HOME', minute: 93 }] } });
  assert.strictEqual(computePlayerMatch(m, player('vescovi')).minutes, 93);
});

test('durata_manuale', () => {
  const s = computePlayerMatch(mk({ event: { matchDurationMinutes: 60 } }), player('vescovi'));
  assert.strictEqual(s.minutes, 60);
});

test('esito_e_maglia', () => {
  const away = computePlayerMatch(mk({ isHome: false, event: { score: { home: 0, away: 2 } } }), player('vescovi'));
  assert.strictEqual(away.us, 2);
  assert.strictEqual(away.them, 0);
  assert.strictEqual(away.outcome, 'V');
  const draw = computePlayerMatch(mk({ event: { score: { home: 1, away: 1 } } }), player('vescovi'));
  assert.strictEqual(draw.outcome, 'N');
  const lost = computePlayerMatch(
    mk({ event: { goals: [{ team: 'AWAY', minute: 5 }, { team: 'AWAY', minute: 9 }, { team: 'HOME', minute: 50, scorerId: 'vescovi' }] } }),
    player('vescovi'),
  );
  assert.strictEqual(lost.outcome, 'P');
  assert.strictEqual(lost.us, 1);
  assert.strictEqual(lost.them, 2);
  const lg = { numbers: { '5': 'vescovi' }, staff: {} };
  assert.strictEqual(computePlayerMatch(mk({ listaGara: lg }), player('vescovi')).jersey, '5');
  assert.strictEqual(computePlayerMatch(mk({ listaGara: lg }), player('altro')).jersey, null);
});

test('somma_vuota', () => {
  assert.deepStrictEqual(sumStats([]), EMPTY_TOTALS);
});

// ---- Task 3: ratings ----
const { isValidRating, parseRatingInput, formatRating } = loadTs('app/data/ratings.ts');

test('voto_valido', () => {
  for (const v of [1, 7, 7.5, 10]) assert.strictEqual(isValidRating(v), true, `valido ${v}`);
  for (const v of [0, 0.5, 10.5, 7.25, NaN]) assert.strictEqual(isValidRating(v), false, `non valido ${v}`);
});

test('voto_digitato', () => {
  assert.strictEqual(parseRatingInput(''), null);
  assert.strictEqual(parseRatingInput('   '), null);
  assert.strictEqual(parseRatingInput('7,5'), 7.5);
  assert.strictEqual(parseRatingInput('8'), 8);
  assert.strictEqual(parseRatingInput(' 6.5 '), 6.5);
  for (const bad of ['7.25', '11', '0', 'abc', '7,5,1']) assert.strictEqual(parseRatingInput(bad), 'invalid', bad);
});

test('voto_formattato', () => {
  assert.strictEqual(formatRating(7.5), '7,5');
  assert.strictEqual(formatRating(8), '8');
  assert.strictEqual(formatRating(null), '–');
});

console.log(process.exitCode ? `FALLITI (su ${count} passati)` : `OK ${count} test`);
