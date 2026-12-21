// app/data/playerNotes.ts
//
// Voto (1-10, anche mezzi voti) e nota del mister per giocatore e partita. SOLO Staff/Admin:
// il blocco e' nel database (policy RLS di player_match_notes, vedi 33_schema_player_match_notes.sql),
// quindi un Giocatore riceverebbe comunque zero righe. Non chiamare queste funzioni per un Giocatore.
import { getCurrentOrgId } from '../lib/currentOrg';
import { supabase } from '../lib/supabase';
import { isValidRating } from './ratings';

export type PlayerMatchNote = {
  eventId: string;
  playerId: string;
  rating: number | null;
  note: string;
};

/** Voti e note di un giocatore, per partita (chiave: eventId). */
export async function loadPlayerNotes(playerId: string): Promise<Record<string, PlayerMatchNote>> {
  const { data, error } = await supabase
    .from('player_match_notes')
    .select('event_id, player_id, rating, note')
    .eq('player_id', playerId);
  if (error) throw error;
  const out: Record<string, PlayerMatchNote> = {};
  for (const row of data ?? []) {
    out[row.event_id as string] = {
      eventId: row.event_id as string,
      playerId: row.player_id as string,
      rating: row.rating == null ? null : Number(row.rating),
      note: (row.note as string) ?? '',
    };
  }
  return out;
}

/** Salva voto e nota. Voto vuoto e nota vuota: la riga viene cancellata. */
export async function savePlayerNote(n: PlayerMatchNote): Promise<void> {
  if (n.rating != null && !isValidRating(n.rating)) throw new Error('Voto non valido');
  const note = n.note.trim();
  if (n.rating == null && note === '') {
    const { error } = await supabase
      .from('player_match_notes')
      .delete()
      .eq('event_id', n.eventId)
      .eq('player_id', n.playerId);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from('player_match_notes').upsert(
    { org_id: getCurrentOrgId(), event_id: n.eventId, player_id: n.playerId, rating: n.rating, note },
    { onConflict: 'event_id,player_id' },
  );
  if (error) throw error;
}
