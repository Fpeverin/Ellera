// app/utils/injuries.ts
//
// Infortuni "attivi" ricavati dalle presenze agli allenamenti (stessa regola della scheda giocatore,
// app/player/[id].tsx): una striscia = allenamenti consecutivi con stato infortunato/differenziato.
// Attiva = l'ultimo allenamento in calendario fa ancora parte della striscia. Nessuna data di rientro
// prevista: non esiste nei dati, quindi non viene inventata. Modulo puro (testabile con
// scripts/test-injuries-report.js).

export type InjuryStatus = 'infortunato' | 'differenziato';

export type TrainingPoint = { date: string; time?: string; presenze?: Record<string, unknown> | null };

export type ActiveInjury = {
  /** Chiave della striscia, uguale a quella della scheda giocatore: `${from}_${to}`. */
  key: string;
  from: string;
  to: string;
  /** Numero di allenamenti nella striscia. */
  length: number;
  status: InjuryStatus;
};

export type PlayerInjury = ActiveInjury & { playerId: string; playerName: string };

function normalizeStatus(value: unknown): string | undefined {
  if (typeof value === 'boolean') return value ? 'presente' : 'assente';
  return typeof value === 'string' ? value : undefined;
}

/** Striscia attiva per UNA sequenza di allenamenti (in ordine cronologico) di un giocatore, o null. */
export function activeInjuryFromStatuses(points: { date: string; status?: unknown }[]): ActiveInjury | null {
  if (points.length === 0) return null;
  let current: { from: string; to: string; length: number; status: InjuryStatus } | null = null;
  for (const p of points) {
    const st = normalizeStatus(p.status);
    if (st === 'infortunato' || st === 'differenziato') {
      if (!current) current = { from: p.date, to: p.date, length: 1, status: st };
      else {
        current.to = p.date;
        current.length += 1;
        current.status = st;
      }
    } else {
      current = null;
    }
  }
  if (!current) return null;
  // Attiva solo se la striscia arriva fino all'ultimo allenamento in calendario.
  if (current.to !== points[points.length - 1].date) return null;
  return { key: `${current.from}_${current.to}`, ...current };
}

/**
 * Infortuni attivi di TUTTI i giocatori passati, ricavati dagli allenamenti. Gli allenamenti vanno
 * passati (ordine qualsiasi: qui si riordinano per data e ora come nella scheda giocatore).
 */
export function activeInjuriesForPlayers(
  trainings: TrainingPoint[],
  players: { id: string; name: string }[],
): PlayerInjury[] {
  const ordered = trainings
    .slice()
    .sort((a, b) => `${a.date} ${a.time || '00:00'}`.localeCompare(`${b.date} ${b.time || '00:00'}`));
  const out: PlayerInjury[] = [];
  for (const pl of players) {
    const points = ordered.map((t) => ({ date: t.date, status: t.presenze?.[pl.id] }));
    const inj = activeInjuryFromStatuses(points);
    if (inj) out.push({ ...inj, playerId: pl.id, playerName: pl.name });
  }
  // Prima le strisce più lunghe, poi per nome.
  return out.sort((a, b) => b.length - a.length || a.playerName.localeCompare(b.playerName));
}
