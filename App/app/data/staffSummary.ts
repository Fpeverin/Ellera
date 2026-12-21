// app/data/staffSummary.ts
//
// Conteggi per il riquadro «Da controllare» in Oggi (solo Staff/Admin): proposte di gol/cartellino
// in attesa, modifiche anagrafiche in attesa, risposte ai sondaggi ricevute negli ultimi 7 giorni.
// Solo conteggi (head: true), nessun dato personale. RLS: ognuna di queste tabelle è leggibile
// dai membri dell'org; i conteggi sono comunque filtrati sull'org corrente.

import { getCurrentOrgId } from '../lib/currentOrg';
import { supabase } from '../lib/supabase';

export type StaffSummary = {
  pendingProposals: number;
  pendingPlayerEdits: number;
  recentSurveyResponses: number;
};

export async function loadStaffSummary(): Promise<StaffSummary> {
  const orgId = getCurrentOrgId();
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  // Ogni conteggio è indipendente: se una tabella manca o una query fallisce, quella voce vale 0
  // e le altre restano corrette (non far saltare tutto il riquadro per una sola).
  const count = async (label: string, run: () => PromiseLike<{ count: number | null; error: unknown }>) => {
    try {
      const r = await run();
      if (r.error) throw r.error;
      return r.count ?? 0;
    } catch (e) {
      console.warn(`Riepilogo staff: ${label} non disponibile`, e);
      return 0;
    }
  };

  const [pendingProposals, pendingPlayerEdits, recentSurveyResponses] = await Promise.all([
    count('proposte', () =>
      supabase.from('match_event_proposals').select('id', { count: 'exact', head: true }).eq('org_id', orgId).eq('status', 'pending')),
    count('modifiche anagrafiche', () =>
      supabase.from('player_edit_requests').select('id', { count: 'exact', head: true }).eq('org_id', orgId).eq('status', 'pending')),
    count('risposte sondaggi', () =>
      supabase.from('survey_responses').select('id', { count: 'exact', head: true }).eq('org_id', orgId).gte('submitted_at', since)),
  ]);
  return { pendingProposals, pendingPlayerEdits, recentSurveyResponses };
}
