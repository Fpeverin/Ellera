-- 34_schema_convocazione_reminder.sql
--
-- Promemoria automatico ai convocati la sera prima della partita (2026-12-21).
-- Ogni ora pg_cron richiama send_convocazione_reminders(), che agisce solo alle 19 ora di Roma
-- e, per le partite di DOMANI con una convocazione salvata, manda una notifica push ai giocatori
-- convocati che hanno un push token registrato (stessa chiamata a Expo usata dai sondaggi, 22/23).
-- Ogni partita riceve il promemoria una sola volta: la data inviata resta in events.data
-- (convocazioneReminderSentOn), così rilanciare lo script o il job non duplica le notifiche.
--
-- Da eseguire nel SQL Editor di Supabase DOPO 22 (estensioni pg_cron e pg_net gia' attive).
-- Idempotente: se rilanciato sostituisce il job invece di duplicarlo.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function send_convocazione_reminders()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  rome_now timestamp := now() at time zone 'Europe/Rome';
  tomorrow text := to_char(rome_now::date + 1, 'YYYY-MM-DD');
  m record;
  tokens text[];
begin
  -- Il job gira ogni ora: il promemoria parte solo nell'ora delle 19 (Roma).
  if extract(hour from rome_now) <> 19 then
    return;
  end if;

  for m in
    select e.id as event_id, e.org_id, e.opponent, e.time, e.location, ml.convocazione
    from events e
    join match_live ml on ml.event_id = e.id and ml.org_id = e.org_id
    where e.type = 'PARTITA'
      and e.date = tomorrow
      and coalesce(e.data->>'convocazioneReminderSentOn', '') <> tomorrow
      and ml.convocazione ? 'playerIds'
      and jsonb_array_length(ml.convocazione->'playerIds') > 0
  loop
    select array_agg(distinct mb.push_token) into tokens
    from memberships mb
    where mb.org_id = m.org_id
      and mb.push_token is not null
      and mb.player_id in (select jsonb_array_elements_text(m.convocazione->'playerIds'));

    if tokens is not null and array_length(tokens, 1) > 0 then
      perform net.http_post(
        url := 'https://exp.host/--/api/v2/push/send',
        headers := '{"Content-Type": "application/json"}'::jsonb,
        body := (
          select jsonb_agg(jsonb_build_object(
            'to', t,
            'title', 'Convocazione per domani',
            'body', 'vs ' || coalesce(m.opponent, 'avversario')
                    || coalesce(' alle ' || m.time, '')
                    || coalesce(' · ' || m.location, ''),
            'data', jsonb_build_object('eventId', m.event_id)
          ))
          from unnest(tokens) as t
        )
      );
    end if;

    update events
       set data = data || jsonb_build_object('convocazioneReminderSentOn', tomorrow)
     where id = m.event_id;
  end loop;
end;
$$;

-- Idempotente: rimuove il job precedente, se c'e'.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'send_convocazione_reminders') then
    perform cron.unschedule('send_convocazione_reminders');
  end if;
end $$;

-- Ogni ora, al minuto 0 (la funzione decide da sola se e' l'ora giusta, le 19 di Roma).
select cron.schedule('send_convocazione_reminders', '0 * * * *', 'select send_convocazione_reminders();');
