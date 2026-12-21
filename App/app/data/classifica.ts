// app/data/classifica.ts
//
// Carica i dati per la classifica (vedi app/utils/classifica.ts per il calcolo).
// Legge sempre dal database: così dopo ogni sync delle partite la classifica risulta aggiornata
// alla prossima apertura della schermata, senza bisogno di nessun passaggio in più.
import { getCurrentOrgId } from '../lib/currentOrg';
import { supabase } from '../lib/supabase';
import { loadEvents } from './events';
import { computeStandings, parseOwnResult, MatchInput, StandingRow } from '../utils/classifica';

// Competizione della classifica. Oggi unica; con più campionati andrà resa una scelta.
export const STANDINGS_COMPETITION = 'Campionato';

export type StandingsResult = {
  rows: StandingRow[];
  playedMax: number; // giornata più alta con almeno un risultato
  teamCount: number;
};

export async function loadStandings(): Promise<StandingsResult> {
  const orgId = getCurrentOrgId();
  const [fixturesRes, events] = await Promise.all([
    supabase
      .from('matchday_fixtures')
      .select('giornata, home_team, away_team, home_score, away_score, source, match_id')
      .eq('org_id', orgId)
      .eq('competition', STANDINGS_COMPETITION),
    loadEvents(),
  ]);
  if (fixturesRes.error) throw fixturesRes.error;

  const matches: MatchInput[] = [];

  for (const f of fixturesRes.data ?? []) {
    // Le nostre partite inserite in "Altre Partite" (match_id valorizzato) sono già contate da Live.
    if (f.match_id) continue;
    matches.push({
      giornata: String(f.giornata ?? ''),
      home: f.home_team,
      away: f.away_team,
      homeScore: f.home_score,
      awayScore: f.away_score,
      origin: f.source === 'tuttocampo' ? 'sync' : 'manual',
    });
  }

  for (const ev of events) {
    const own = parseOwnResult(ev);
    if (own) matches.push(own);
  }

  const rows = computeStandings(matches);
  const playedMax = matches
    .filter((m) => m.homeScore != null && m.awayScore != null)
    .reduce((max, m) => Math.max(max, Number(m.giornata) || 0), 0);

  return { rows, playedMax, teamCount: rows.length };
}
