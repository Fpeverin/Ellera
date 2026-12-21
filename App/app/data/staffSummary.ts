// app/data/staffSummary.ts
//
// Dati per il riquadro «Da controllare» in Oggi (solo Staff/Admin): proposte di gol/cartellino in
// attesa (con la partita a cui appartengono), modifiche anagrafiche in attesa (con il giocatore),
// risposte ai sondaggi ricevute negli ultimi 7 giorni. Ogni voce è indipendente: se una tabella
// manca o una query fallisce, quella voce vale vuoto e le altre restano corrette.
// RLS: le tabelle sono leggibili dai membri dell'org; le query sono comunque filtrate sull'org corrente.

import { getCurrentOrgId } from '../lib/currentOrg';
import { supabase } from '../lib/supabase';

export type StaffSummary = {
  /** Un elemento per ogni proposta in attesa: id della partita a cui appartiene. */
  pendingProposalEventIds: string[];
  /** Un elemento per ogni modifica anagrafica in attesa: id del giocatore. */
  pendingPlayerEditIds: string[];
  recentSurveyResponses: number;
};

export async function loadStaffSummary(): Promise<StaffSummary> {
  const orgId = getCurrentOrgId();
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const safe = async <T>(label: string, run: () => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> => {
    try {
      const r = await run();
      if (r.error) throw r.error;
      return r.data ?? [];
    } catch (e) {
      console.warn(`Riepilogo staff: ${label} non disponibile`, e);
      return [];
    }
  };

  const [proposals, edits, responses] = await Promise.all([
    safe<{ event_id: string }>('proposte', () =>
      supabase.from('match_event_proposals').select('event_id').eq('org_id', orgId).eq('status', 'pending')),
    safe<{ player_id: string }>('modifiche anagrafiche', () =>
      supabase.from('player_edit_requests').select('player_id').eq('org_id', orgId).eq('status', 'pending')),
    safe<{ id: string }>('risposte sondaggi', () =>
      supabase.from('survey_responses').select('id').eq('org_id', orgId).gte('submitted_at', since)),
  ]);

  return {
    pendingProposalEventIds: proposals.map((p) => String(p.event_id)),
    pendingPlayerEditIds: edits.map((e) => String(e.player_id)),
    recentSurveyResponses: responses.length,
  };
}
