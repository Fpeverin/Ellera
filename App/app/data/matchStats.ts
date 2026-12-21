// app/data/matchStats.ts
//
// Calcolo PURO delle statistiche di un giocatore in una partita (nessun import a runtime: si prova
// con `node scripts/test-match-stats.js`). E' l'unica fonte usata da Statistiche squadra e dalla
// scheda giocatore, cosi' i numeri non possono divergere.
//
// I dati arrivano dalla copia salvata nell'evento (gol/cambi/cartellini) piu' la formazione di
// match_live. Regole (ereditate da statistiche.tsx, 2026-12-21 salvo dove indicato):
//  - durata piena = durata impostata a mano || ultimo minuto registrato || 90;
//  - stato ESCLUSIVO: chi e' entrato non e' mai "non convocato" (novita': prima poteva contare due volte).
import type { ListaGaraData, SavedLineup } from './matchLive';

export type CardKind = 'YELLOW' | 'RED' | 'SECOND_YELLOW';
export type PlayerMatchStatus = 'TITOLARE' | 'SUBENTRATO' | 'PANCHINA' | 'NON_CONVOCATO' | 'SENZA_FORMAZIONE';
type TeamSide = 'HOME' | 'AWAY';

export type StatsGoal = {
  team?: TeamSide; minute?: number;
  scorer?: string; scorerId?: string; playerId?: string; idPlayer?: string; whoId?: string;
  player?: string; name?: string; who?: string;
};
export type StatsSub = { minute: number; outId?: string; inId?: string };
export type StatsCard = {
  minute?: number;
  playerId?: string; idPlayer?: string; player?: string; playerName?: string; name?: string; who?: string;
  color?: string; type?: string;
};
export type StatsEvent = {
  id: string; date: string; time?: string; opponent?: string; competition?: string;
  goals?: StatsGoal[]; subs?: StatsSub[]; cards?: StatsCard[];
  matchDurationMinutes?: number; score?: { home: number; away: number };
};
export type MatchInput = {
  event: StatsEvent;
  lineup: SavedLineup | null;
  listaGara: ListaGaraData | null;
  isHome: boolean;
};
export type StatsPlayer = {
  id: string;
  name: string;
  role: 'PORTIERE' | 'DIFENSORE' | 'CENTROCAMPISTA' | 'ATTACCANTE';
};

export type PlayerMatchStat = {
  eventId: string;
  date: string;
  time?: string;
  opponent: string;
  competition: string;
  isHome: boolean;
  status: PlayerMatchStatus;
  minutes: number;
  /** 0 per i titolari, minuto di ingresso per i subentrati, null se non ha giocato. */
  onMinute: number | null;
  /** Minuto di uscita se e' stato sostituito, altrimenti null. */
  offMinute: number | null;
  goals: number[];
  cards: { minute: number; kind: CardKind }[];
  conceded: number;
  jersey: string | null;
  us: number;
  them: number;
  outcome: 'V' | 'N' | 'P';
};

export type Totals = {
  matches: number;
  minutes: number;
  goals: number;
  goalsConceded: number;
  starts: number;
  bench: number;
  notCalled: number;
  subbedOn: number;
  subbedOff: number;
  yellows: number;
  reds: number;
};

export const EMPTY_TOTALS: Totals = {
  matches: 0, minutes: 0, goals: 0, goalsConceded: 0, starts: 0, bench: 0, notCalled: 0,
  subbedOn: 0, subbedOff: 0, yellows: 0, reds: 0,
};

/** Un gol/cartellino e' del giocatore se l'id coincide, oppure (come prima) se coincide il nome. */
function belongsTo(item: any, p: StatsPlayer): boolean {
  const id = item.scorerId || item.playerId || item.idPlayer || item.whoId || item.player_id || null;
  const name = item.scorer || item.player || item.playerName || item.name || item.who || null;
  return (!!id && id === p.id) || (!!name && name === p.name);
}

function cardKind(c: StatsCard): CardKind | null {
  const norm = (c.color || c.type || '').toString().toUpperCase();
  if (norm.includes('RED') || norm === 'R' || norm === 'ROSSO') return 'RED';
  if (norm.includes('SECOND') || norm === '2Y') return 'SECOND_YELLOW';
  if (norm.includes('YELLOW') || norm === 'Y' || norm === 'GIALLO' || norm === 'AMMONIZIONE') return 'YELLOW';
  return null;
}

const minOf = (xs: number[]): number | null => (xs.length ? Math.min(...xs) : null);

export function computePlayerMatch(input: MatchInput, player: StatsPlayer): PlayerMatchStat {
  const { event, lineup, listaGara, isHome } = input;
  const goals = event.goals ?? [];
  const subs = event.subs ?? [];
  const cards = event.cards ?? [];
  const ourSide: TeamSide = isHome ? 'HOME' : 'AWAY';
  const opponentSide: TeamSide = isHome ? 'AWAY' : 'HOME';

  const inferredMax = Math.max(
    0,
    ...goals.map((g) => g.minute || 0),
    ...subs.map((s) => s.minute || 0),
    ...cards.map((c) => c.minute || 0),
  );
  const full = event.matchDurationMinutes || inferredMax || 90;

  const field = (lineup?.field ?? []).filter(Boolean) as string[];
  const bench = lineup?.bench ?? [];
  const subOn = minOf(subs.filter((s) => s.inId === player.id).map((s) => s.minute));
  const subOff = minOf(subs.filter((s) => s.outId === player.id).map((s) => s.minute));

  const started = lineup ? field.includes(player.id) : subOff != null && subOn == null;

  let status: PlayerMatchStatus;
  if (started) status = 'TITOLARE';
  else if (subOn != null) status = 'SUBENTRATO';
  else if (!lineup) status = 'SENZA_FORMAZIONE';
  else status = bench.includes(player.id) ? 'PANCHINA' : 'NON_CONVOCATO';

  let minutes = 0;
  let onMinute: number | null = null;
  let offMinute: number | null = null;
  if (status === 'TITOLARE') {
    onMinute = 0;
    offMinute = subOff;
    minutes = Math.max(0, (subOff ?? full) - 0);
  } else if (status === 'SUBENTRATO') {
    onMinute = subOn;
    offMinute = subOff;
    minutes = Math.max(0, (subOff ?? full) - (subOn as number));
  }

  // Nessun filtro per squadra: i dati storici (prima della correzione casa/trasferta) possono avere
  // `team` invertito e un gol attribuito per id non deve andare perso.
  const playerGoals = goals
    .filter((g) => belongsTo(g, player))
    .map((g) => g.minute ?? 0)
    .sort((a, b) => a - b);

  const playerCards: { minute: number; kind: CardKind }[] = [];
  for (const c of cards) {
    if (!belongsTo(c, player)) continue;
    const kind = cardKind(c);
    if (kind) playerCards.push({ minute: c.minute ?? 0, kind });
  }
  playerCards.sort((a, b) => a.minute - b.minute);

  let conceded = 0;
  if (player.role === 'PORTIERE' && onMinute != null) {
    const to = offMinute ?? full;
    for (const g of goals) {
      const m = g.minute ?? 0;
      if (g.team === opponentSide && m >= onMinute && m < to) conceded += 1;
    }
  }

  let us: number;
  let them: number;
  if (event.score) {
    us = isHome ? event.score.home : event.score.away;
    them = isHome ? event.score.away : event.score.home;
  } else {
    us = goals.filter((g) => g.team === ourSide).length;
    them = goals.filter((g) => g.team === opponentSide).length;
  }
  const outcome: 'V' | 'N' | 'P' = us > them ? 'V' : us < them ? 'P' : 'N';

  const jerseyEntry = Object.entries(listaGara?.numbers ?? {}).find(([, pid]) => pid === player.id);

  return {
    eventId: event.id,
    date: event.date,
    time: event.time,
    opponent: (event.opponent ?? 'Avversari').toString(),
    competition: (event.competition ?? '').toString().trim() || '—',
    isHome,
    status,
    minutes,
    onMinute,
    offMinute,
    goals: playerGoals,
    cards: playerCards,
    conceded,
    jersey: jerseyEntry ? jerseyEntry[0] : null,
    us,
    them,
    outcome,
  };
}

export function sumStats(rows: PlayerMatchStat[]): Totals {
  const t: Totals = { ...EMPTY_TOTALS };
  for (const r of rows) {
    if (r.status === 'TITOLARE' || r.status === 'SUBENTRATO') t.matches += 1;
    t.minutes += r.minutes;
    t.goals += r.goals.length;
    t.goalsConceded += r.conceded;
    if (r.status === 'TITOLARE') t.starts += 1;
    if (r.status === 'PANCHINA') t.bench += 1;
    if (r.status === 'NON_CONVOCATO') t.notCalled += 1;
    if (r.status === 'SUBENTRATO') t.subbedOn += 1;
    if (r.status === 'TITOLARE' && r.offMinute != null) t.subbedOff += 1;
    for (const c of r.cards) {
      if (c.kind === 'YELLOW') t.yellows += 1;
      else if (c.kind === 'RED') t.reds += 1;
      else { t.yellows += 1; t.reds += 1; }
    }
  }
  return t;
}
