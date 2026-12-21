// app/data/matchStatsLoader.ts
//
// Carica le partite FINITE con tutto il necessario al calcolo delle statistiche (copia salvata
// nell'evento + formazione e Lista Gara di match_live), pronte per computePlayerMatch().
// Usato da Statistiche squadra e dalla scheda giocatore: stessa fonte, stessi numeri.
import { isHomeEvent, loadEvents } from './events';
import { loadMatchLiveBatch } from './matchLive';
import type { MatchInput } from './matchStats';

/** Partite con status FINISHED, dalla piu' vecchia alla piu' recente. */
export async function loadFinishedMatchInputs(): Promise<MatchInput[]> {
  const events = await loadEvents();
  const finished = events
    .filter((ev) => ev.type === 'PARTITA' && ev.status === 'FINISHED')
    .sort((a, b) => `${a.date} ${a.time || '00:00'}`.localeCompare(`${b.date} ${b.time || '00:00'}`));

  const live = await loadMatchLiveBatch(finished.map((ev) => `${ev.id}`));

  return finished.map((ev) => {
    const competition = (ev.competition ?? ev.competizione ?? ev.torneo ?? ev.league ?? ev.categoria ?? '')
      .toString()
      .trim();
    const extra = live[`${ev.id}`];
    return {
      event: {
        id: `${ev.id}`,
        date: ev.date,
        time: ev.time,
        opponent: ev.opponent ?? ev.avversario,
        competition: competition || '—',
        goals: ev.goals,
        subs: ev.subs,
        cards: ev.cards,
        matchDurationMinutes: ev.matchDurationMinutes,
        score: ev.score,
      },
      lineup: extra?.lineup ?? null,
      listaGara: extra?.listaGara ?? null,
      isHome: isHomeEvent(ev),
    };
  });
}
