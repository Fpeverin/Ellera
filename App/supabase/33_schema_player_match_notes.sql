-- ElleraApp — schema Supabase: voto e nota del mister per giocatore e partita (SOLO Staff/Admin)

-- Da eseguire UNA VOLTA nell'SQL Editor di Supabase, dopo 32_schema_matchday_fixtures_source.sql
-- (servono is_staff_or_admin_of da 8_schema_roles.sql, events e players).

-- ============================================================================
-- Voto (da 1 a 10, anche con mezzo voto) e nota facoltativa su come ha giocato un giocatore in una
-- partita. Li vedono e li scrivono SOLO Staff e Admin: il Giocatore non ha nessuna policy, quindi
-- il database gli restituisce zero righe anche se aprisse l'app in un altro modo (decisione
-- 2026-12-21). Una riga esiste solo se c'e' un voto o una nota: se si svuotano entrambi l'app la cancella.
-- ============================================================================

create table if not exists player_match_notes (
  org_id uuid not null references organizations (id) on delete cascade,
  event_id text not null references events (id) on delete cascade,
  player_id text not null references players (id) on delete cascade,
  rating numeric(3, 1)
    check (rating is null or (rating >= 1 and rating <= 10 and rating * 2 = floor(rating * 2))),
  note text not null default '',
  updated_by uuid default auth.uid() references auth.users (id),
  updated_at timestamptz not null default now(),
  primary key (event_id, player_id),
  check (rating is not null or note <> '')
);

create index if not exists player_match_notes_player_idx on player_match_notes (player_id);

drop trigger if exists player_match_notes_set_updated_at on player_match_notes;
create trigger player_match_notes_set_updated_at
  before update on player_match_notes
  for each row execute function set_updated_at();

alter table player_match_notes enable row level security;

drop policy if exists "staff can read match notes" on player_match_notes;
create policy "staff can read match notes" on player_match_notes
  for select using (is_staff_or_admin_of(org_id));

drop policy if exists "staff can insert match notes" on player_match_notes;
create policy "staff can insert match notes" on player_match_notes
  for insert with check (is_staff_or_admin_of(org_id));

drop policy if exists "staff can update match notes" on player_match_notes;
create policy "staff can update match notes" on player_match_notes
  for update using (is_staff_or_admin_of(org_id)) with check (is_staff_or_admin_of(org_id));

drop policy if exists "staff can delete match notes" on player_match_notes;
create policy "staff can delete match notes" on player_match_notes
  for delete using (is_staff_or_admin_of(org_id));
