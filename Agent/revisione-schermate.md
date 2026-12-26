# Revisione schermate (grafica e informazioni)

Avviata il 2026-12-21 su richiesta di Francesco: "rivedere le interfacce e le informazioni mostrate perche' spesso sono
disallineate graficamente (su statistiche) o inutili o non chiare".
Pagina di revisione con problemi e anteprime: artifact "Revisione schermate TeamBoard" (claude.ai, privato).

## Decisioni dell'utente (2026-12-21)

- **Navigazione**: barra a quattro sezioni, **Oggi, Calendario, Squadra, Altro** (al posto della Home con due pulsanti).
  Sul PC diventa una colonna a sinistra. Squadra = Rosa, Staff, Statistiche, Classifica. Altro = Moduli, Tattiche,
  Archivio, Sondaggi, Account, Admin.
- **Home**: tiene il **calendario del mese** ("mi piace averlo, impostalo meglio"). Sopra: scheda "Prossima partita" e
  Oggi/Domani. Celle del mese piu' leggibili (niente sigle tagliate).
- **Voto e nota del mister**: per giocatore e per partita. Voto da **1 a 10 con mezzi voti** (7, 7.5, 8...), **nota facoltativa**.
  Visibili **solo a Staff e Admin**, mai ai giocatori: blocco anche nel database (RLS), non solo nella grafica.
  Mai in stampe, esportazioni o statistiche squadra.
- **Classifica del girone**: da TuttoCampo, con lo stesso sync delle 09:30 (tabella nuova). "Vedi se riesci".
- **Assist**: non interessano, non si fanno.
- **Allenamenti nella scheda giocatore**: non richiesti, non si fanno (YAGNI).

## Ordine di lavoro

1. Blocco 1: Statistiche squadra + scheda giocatore (partite espandibili) + voto/nota. Piano: `docs/superpowers/plans/2026-12-21-statistiche-scheda-giocatore.md`.
2. Blocco 2: navigazione a quattro sezioni, Home, Calendario.
3. Blocco 3: pagina Partita, Live (partita finita), Rosa, Staff, Archivio.
4. Blocco 4: Classifica.

## Problemi trovati (stato al 2026-12-21)

| Schermata | Problema |
|---|---|
| Statistiche | Intestazione e righe sono due blocchi con scroll sincronizzato: le etichette stanno ~35 px a destra dei numeri. Minuti doppi. Sigle Tit/Pan/NC/Ent/Usc non spiegate. Subiti del portiere come numero negativo nella colonna Gol. Titolo pagina «statistiche» minuscolo (route name, `app/squadra/_layout.tsx`). |
| Scheda giocatore | Intestazione fissa alta ~430 px con altezza/peso doppi. Per Admin/Staff i moduli Nome/Dati/Accesso stanno prima della tabella partite. «Anno: 2005» quando manca la data di nascita. Tabella per partita senza minuti di ingresso/uscita, minuto di gol e cartellini, panchina/non convocato. |
| Home | Calendario del mese doppio rispetto a /calendario, sigle tagliate, azioni rapide sotto la piega. |
| Calendario | 80 schede identiche di allenamento senza giorno della settimana; contatori 160/19/80 non spiegati; strumenti di gestione allo stesso livello della consultazione. |
| Gestione Squadra | Sei riquadri di numeri prima dei pulsanti; Rosa raggiungibile da due punti; fino a otto riquadri di pari peso. |
| Rosa | Cinque pulsanti di gestione prima della lista; una decina di chip anno; nessun numero di gioco nelle righe. |
| Pagina partita | Titolo «Ellera - Montone» anche in trasferta (Convocazione/Lista Gara/Live sono giusti). Quattro tessere enormi senza stato. |
| Live | Partita finita senza cronometro mostra «Pre-partita», 45:04, Start e Reset. |
| Altre partite | «Importata da TuttoCampo» ripetuto su ogni riga; anteprime foto minuscole; manca la classifica. |
| Archivio | **Da verificare**: «34 partite» ma 3V+7P+4S = 14. |
| Staff | Quattro azioni impilate per ogni persona. |
| In tutta l'app | Titoli barra incoerenti; Esporta/Importa/Modello ripetuti; icone miste. |

Schermate **non ancora viste**: Moduli, Tattiche, Sondaggi, Staff (amministrazione), Account, pagina Allenamento.

## Scelte tecniche (Blocco 1)

- **Una sola fonte per le statistiche per partita**: la copia salvata in `events.data` (gol/cambi/cartellini) + `match_live.lineup`
  + `matchDurationMinutes`, calcolata da `app/data/matchStats.ts`. Statistiche squadra e scheda giocatore usano lo stesso codice,
  cosi' i numeri non possono divergere (prima la scheda leggeva i dati Live, la squadra la copia salvata).
- **Stato giocatore esclusivo per partita**: Titolare, Subentrato, Panchina, Non convocato, Senza formazione. Chi e' entrato
  non e' mai «non convocato» (prima poteva essere contato due volte se non era in lineup).
- **Tabella Statistiche senza scroll sincronizzato**: colonna nomi e colonne dati stanno nello stesso scroll verticale, righe ad
  altezza fissa; solo le colonne dati scorrono in orizzontale, con l'intestazione dentro lo stesso contenitore. Funziona uguale su
  web, iOS e Android.
- **Numero di maglia** dalla Lista Gara (`match_live.lista_gara.numbers`, mappa "numero" -> playerId).

## Stato Blocco 1 (2026-12-21)

Fatto e verificato nel browser (copia locale, dati reali, utente Admin):
- Statistiche squadra: righe di controllo identiche ai valori di prima (Vescovi 1/1599/5/0, Mennini 0/1545/3/0, Sorbelli 2 gol,
  Cenerini 2, Coulibaly 5 gol/980 min). Intestazione allineata ai numeri a 360 px e a larghezza PC; ordinamento per Gol corretto.
- Scheda giocatore (Vescovi): 18 presenze, 1599 minuti, 1 gol, 5 gialli, 0 rossi; partita Montone 8/11: Titolare, 90', maglia 5.
  «Modifica» apre/chiude i moduli; a 360 px tutto entra.
- Voto/nota: `33_schema_player_match_notes.sql` **applicato al database reale il 2026-12-21** (con OK dell'utente). Prova con transazione
  e rollback: staff vede 1 riga, utente estraneo 0 righe e insert rifiutato da RLS. Dal browser: «11» rifiutato col messaggio giusto,
  «7,5» + nota salvato e ancora presente dopo il ricaricamento, svuotando i campi la riga e' stata cancellata (tabella tornata a 0 righe).
- Non verificato dal vero: scheda vista da un account Giocatore (verificato solo a livello di database e di codice).

## Stato Blocco 2a — navigazione e Home (2026-12-21, non ancora pubblicato)

Piano: `docs/superpowers/plans/2026-12-21-navigazione-home.md`. Il Blocco 2 e' diviso: **2a** (barra, Oggi, Altro, Squadra) fatto;
**2b** (Calendario: giorno della settimana sugli allenamenti, allenamenti raggruppati, menu «Gestisci», contatori spiegati) da fare.

- Barra `AppShell` solo sulle 4 schermate hub, non sui dettagli (Rosa ha la sua barra azioni in basso). Altro e' una route nuova `/altro`;
  Account spostato da Home ad Altro (conferma con `window.confirm` sul web). Nessuna route rinominata.
- Home: scheda «Prossima partita» + Oggi/Domani + mese. Pillole del mese su telefono: solo icona/stemma e «14ª».
- Verificato nel browser (Admin, dati reali): barra su `/`, `/calendario`, `/squadra`, `/altro`; assente su `/player/...`; colonna a sinistra
  su PC e barra in basso a 360 px; Squadra e Altro corretti; mese leggibile a 360 px. `tsc` pulito, `test-match-stats` 17/17.
- **Non verificato**: account Giocatore (voci di Altro per ruolo solo da codice), uscita reale (non eseguita), Android con barra gesture
  (solo `paddingBottom` da inset), tocco ripetuto sulla stessa sezione.
- Trappola: tolto il bottone indietro da Calendario e la fascia `edges bottom`; ogni nuova schermata hub deve usare solo `edges={['top']}`.
- Da sapere: il 404 nella console aprendo la scheda giocatore non viene da una richiesta dell'app (preesistente, non indagato).

## Stato Blocco 2b — Calendario (2026-12-21, non ancora pubblicato)

- Pubblicato il 2a (commit `cd22461`): Action OTA ok alle 14:26 UTC, bundle Vercel contiene «Prossima partita».
- 2b: contatori rinominati, giorno della settimana sulle schede, prossimi per settimana (3 visibili), passati chiusi, menu «Gestisci»
  (`components/calendario/ManageMenu.tsx`) per Allenamenti e Partite; spariti Rimuovi/Excel/Regole/Squadre sparsi e i CTA in fondo.
- Verificato nel browser (Admin, dati reali) a PC e a 360 px: schede, gruppi settimana, «Mostra altre settimane (68 allenamenti)»,
  passati (80 / 22) chiusi, menu con voce in rosso, «Crea settimana ideale» apre la finestra (chiusa senza salvare).
- **Non verificato**: Excel dal menu, «Elimina tutti» (volutamente non eseguito), account Staff/Giocatore.
- **Dato sporco trovato** (non toccato): nel filtro competizione compaiono «Amichevole (2)» e «Amichevole (1)» — una ha uno spazio in
  coda nel nome. Il filtro e «Rimuovi competizione» confrontano il testo esatto: rimuovendo «Amichevole» l'altra resterebbe.
  Il calcolo dei colori invece normalizza gia' gli spazi. Da decidere se normalizzare (trim) ovunque.
- «Campionato · 28ª gi…» tagliato nella scheda partita a 360 px (`MatchEventCard`): da sistemare con la pagina Partita (Blocco 3).

## Stato Blocco 3 — Partita, Live (2026-12-21, non ancora pubblicato)

- Fatto: titolo partita in trasferta («Terni Fc - Ellera») anche nel ramo staff/admin; Live a partita finita mostra «Finale», 90:00 fermo,
  niente Start/Reset, e «Riapri partita» (`TimerContext.reopenAt`). Verificato dal vero in sola lettura su una partita finita (20/12);
  «Riapri» verificato il 2026-12-21 su Coppa Padule 2-0 Ellera (non c'era ancora un'amichevole finita): riapre e poi si ri-termina senza perdere dati.
- Non fatto (servono indicazioni precise da Francesco): Rosa filtri/menu «⋯», azioni sulle righe dello Staff, verifica Archivio «34 partite» vs 14.
- Dato sporco (non toccato): filtro competizione con «Amichevole» in due varianti (uno spazio finale).

## Stato funzioni nuove (2026-12-21, non ancora pubblicato)

- Fatto e verificato con `tsc`, `test-match-stats` (17), `test-injuries-report` (11, nuovo) e `expo export -p web`:
  riquadro «Da controllare» e «Infortuni» in Oggi (solo staff); scheda partita stampabile da Live a fine partita;
  backup in sola lettura (`App/scripts/backup-supabase.js`, eseguito il 2026-12-21); documentazione in `App/CLAUDE.md`
  e `App/TEST_CASES.md` (sezione 21).
- Da verificare dal vero: riquadri Oggi con dati reali, scheda partita su telefono, anteprima della stampa su Android.
- Fatto il 2026-12-21: applicata `App/supabase/34_schema_convocazione_reminder.sql` al database. Il job pg_cron è poi stato
  disattivato su richiesta di Francesco (nessuna notifica per ora). Backup completo in `App/logs/backups/2026-12-21_1617/` (171 file).
- Risolto il 2026-12-21: la tabella `player_edit_requests` (script 9) è stata applicata al database, con le sue 4 policy.
- Aggiornato il 2026-12-22: il tocco su una riga «partita: N proposte» in Oggi apre direttamente la partita, e quello su «modifica
  da approvare» apre la scheda del giocatore (non più Calendario né Rosa).
- Fatto il 2026-12-21: Classifica (Squadra → Classifica), calcolata dai risultati registrati e non letta dal sito. TuttoCampo ha risposto 429 durante il test, quindi la sync non legge la classifica.

## Trappole scoperte

- **Gol e lato storico**: nelle partite create prima della correzione casa/trasferta (2026-10) `goals[].team` puo' essere invertito.
  Filtrare i gol per squadra faceva sparire gol reali (Sorbelli 2->1, Coulibaly 5->3). `matchStats.ts` non filtra per `team`;
  test `gol_contato_anche_se_il_lato_e_storico_invertito`.
- **Dev server locale**: `.claude/launch.json` deve lanciare `npm --prefix App run web` (dalla radice `expo` non si trova). Il primo bundle
  richiede 60-90 s. L'origine `localhost:8081` ha un login separato da quello di ellera.vercel.app.
- Il database di produzione e il locale sono lo stesso Supabase: ogni prova dalla copia locale scrive su dati veri (ripulire dopo).
- Nei file di scheda giocatore non modificare gli stili con espressioni regolari: le voci annidate si rompono (e' successo, riparato).

## Da fare nel Blocco 1

- Messaggio di commit + voce in RELEASE_NOTES.md (solo su richiesta: "Fai commit e pubblica").
- `.claude/launch.json` modificato (tracciato): includerlo nel commit solo se l'utente e' d'accordo.
