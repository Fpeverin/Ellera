# Navigazione a quattro sezioni + Home (Blocco 2a) — piano

**Obiettivo:** barra a quattro sezioni (Oggi, Calendario, Squadra, Altro) su telefono (in basso) e PC (colonna a sinistra), Home rifatta, Squadra snellita, nuova schermata Altro.

**Decisioni dell'utente (2026-12-21):** barra a 4 sezioni; calendario del mese resta in Home "impostato meglio"; Squadra = Rosa, Staff, Statistiche (+ Classifica nel Blocco 4); Altro = Moduli, Tattiche, Archivio, Sondaggi, Account, Admin.

**Architettura:** nessuna route esistente cambia. Un componente `AppShell` nel layout root avvolge lo `Stack`: se il percorso è uno dei quattro hub (`/`, `/calendario`, `/squadra`, `/altro`) mostra la barra, altrimenti niente (partita, Live, scheda giocatore, editor a tutto schermo restano com'erano). Nuova route `app/altro.tsx`.

**Spec:** `Agent/revisione-schermate.md`.

## Vincoli globali
- Nessuna route esistente rinominata o rimossa (molte schermate fanno `router.push('/squadra/...')`).
- Le schermate di dettaglio non mostrano la barra (Rosa ha una sua barra azioni in basso).
- Permessi invariati: Moduli/Tattiche non per il Giocatore; Admin solo Admin; Sondaggi solo se abilitati.
- `Alert.alert` non fa nulla sul web: per l'uscita dall'account usare `window.confirm` sul web.
- Il PC non deve avere contenuti sparsi a tutta larghezza: contenuto centrato, massimo ~720 px.

## Review Focus
- Barra nascosta nelle schermate a tutto schermo e visibile subito al ritorno su un hub.
- Toccare la sezione già attiva non crea voci duplicate nello stack.
- Telefono con barra gesture Android: nessun doppio spazio in basso.
- Giocatore: non vede Moduli/Tattiche/Admin.
- Uscire dall'account funziona sul web.

## Task 1 — `components/nav/AppShell.tsx` + layout root
- Crea `AppShell({children})`: `usePathname()`, `useWindowDimensions()` (largo ≥ 700), `useAuth()`.
- Sezioni: Oggi `/`, Calendario `/calendario`, Squadra `/squadra`, Altro `/altro`; attiva = percorso uguale.
- Nasconde la barra se non c'è sessione/membership o il percorso non è un hub.
- Telefono: barra in basso con icona + etichetta, `paddingBottom = insets.bottom`. PC: colonna 200 px a sinistra con logo squadra e nome.
- Aggiorna `app/_layout.tsx`: `<AppShell><Stack/></AppShell>` dentro `AuthGate`.
- Verifica: `tsc`, browser.

## Task 2 — Altro (`app/altro.tsx`)
- Righe-lista (non riquadri): Moduli, Tattiche (non Giocatore), Archivio, Sondaggi (se abilitati), Admin (solo Admin); sotto, blocco Account con email, ruolo, "Esci" con conferma (`window.confirm` su web).
- Verifica: ruolo Admin nel browser; logica ruoli letta nel codice.

## Task 3 — Squadra snellita (`app/squadra/index.tsx`)
- Una riga di riepilogo («27 giocatori · età media 24 anni · 4 portieri, …») al posto dei 6 riquadri; poi Rosa, Staff, Statistiche; i rimossi restano in Altro.
- Titolo "Squadra" in `squadra/_layout.tsx`; contenuto centrato su PC.

## Task 4 — Home (`app/index.tsx`)
- Intestazione con logo, nome squadra, ruolo (senza pulsante Account: ora è in Altro).
- Scheda «Prossima partita» (avversario con stemma, Casa/Trasferta, data e ora, luogo, competizione · giornata; tocco apre la partita); poi Oggi/Domani; poi calendario del mese. Via «Azioni rapide».
- Nessuna partita futura: messaggio breve.

## Task 5 — Calendario
- Toglie il pulsante indietro (la barra sostituisce) e il doppio spazio in basso. Il resto (giorno della settimana, allenamenti raccolti, menu «Gestisci») è il Blocco 2b.

## Task 6 — Documenti
- `App/CLAUDE.md`, `App/TEST_CASES.md` (sezione navigazione/home), `Agent/revisione-schermate.md`. `tsc` + `expo export -p web`. Nessun commit senza richiesta.
