# Statistiche, scheda giocatore e voto/nota: piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una tabella Statistiche squadra senza sfalsamenti, una scheda giocatore che si apre sulle partite con il dettaglio di ogni partita, e un voto (1-10, mezzi voti) con nota visibili solo a Staff e Admin.

**Architecture:** Il calcolo delle statistiche per giocatore e per partita esce da `statistiche.tsx` in un modulo puro (`app/data/matchStats.ts`) usato da entrambe le schermate, quindi i numeri coincidono. Un loader (`matchStatsLoader.ts`) carica una volta sola le partite finite con formazione e lista gara. Voto e nota stanno in una tabella Supabase nuova protetta da RLS per Staff/Admin.

**Tech Stack:** Expo SDK 57, expo-router, React Native 0.86 + react-native-web, TypeScript, Supabase (Postgres + RLS). Nessun test runner nel progetto: la logica pura si prova con uno script node (`scripts/test-match-stats.js`), il resto con `tsc`, `expo export` e verifica nel browser.

**Spec:** `Agent/revisione-schermate.md` (decisioni del 2026-12-21) e la pagina "Revisione schermate TeamBoard" (artifact privato).

## Global Constraints

- Tutti i testi dell'interfaccia in italiano, nello stile esistente (es. «Titolare», «Panchina», «Non conv.»).
- Script SQL in `App/supabase/` con prefisso numerico di ordine di esecuzione: il prossimo e' **`33_`**.
- Mai segreti nei file. La chiave service role vive solo in `App/.env.sync-tuttocampo.local` e non si legge ne' si stampa.
- **Non applicare SQL ne' scrivere dati sul database reale senza il OK esplicito dell'utente** (la migrazione di Task 3 si applica solo dopo il suo OK).
- Verifica a fine di ogni task con codice: `npx tsc --noEmit` (da `App/`) senza errori. A fine Blocco: `npx expo export -p web` poi `rm -rf dist`.
- **Nessun commit ne' push** finche' l'utente non scrive "Fai commit e pubblica". Allora: remote `github.com` (`git push github.com main`), mai `git add -A`, solo la lista esplicita dei file di questo lavoro; non toccare i file dell'utente (`package.json`, `package-lock.json`, `pptx-engine.js`, `report-model.js`, `slide-engine.js`, `build_docx.js`, `genera-video-pptx.js`, `Analisi Avversari/`, `Agent/analisi-avversari-slide.md`, `output/`).
- Documentazione da aggiornare nello stesso lavoro: `App/CLAUDE.md`, `App/TEST_CASES.md`, `Agent/` (file esistenti, senza note che si contraddicono), e `RELEASE_NOTES.md` per data, senza numeri di versione, scritto per chi usa l'app.
- Windows: PowerShell 5.1 (niente `&&`), usare `npx.cmd` se `npx.ps1` e' bloccato. Terminale Bash disponibile per `rm -rf dist`.
- `isHomeEvent(ev)` (`app/data/events.ts`) e' l'unica fonte per casa/trasferta; nostra squadra = `isHome ? 'HOME' : 'AWAY'`.

## Review Focus

- Giocatore nuovo o senza partite: totali a zero e messaggio «Nessuna partita» nella scheda, senza errori. (Task 1 test 12, Task 4 verifica)
- Partita FINISHED senza riga `match_live` o senza formazione (partite vecchie, importate): niente crash, stato «Senza formazione», minuti calcolati solo se e' entrato da cambi. (Task 1 test 4, Task 2)
- Voto digitato all'italiana: `7,5` vale 7.5; `7.25`, `0`, `10.5`, `abc` sono rifiutati con un messaggio; voto vuoto e nota piena e' valido; voto e nota entrambi vuoti cancellano la riga. (Task 3 test)
- Il Giocatore non deve poter leggere voti e note: ne' dall'interfaccia ne' dal database; nessun voto compare in CSV/stampa di Statistiche. (Task 3 verifica RLS, Task 4)
- Telefono a 360 px: la tabella Statistiche scorre solo in orizzontale, il nome resta visibile e le intestazioni restano sopra i numeri. (Task 2 verifica nel browser)
- Portiere sostituito prima di un gol subito, e due portieri nella stessa partita: i subiti vanno a chi era in campo. (Task 1 test 8, 9)

---

### Task 1: Modulo puro `matchStats` con test

**Files:**
- Create: `App/app/data/matchStats.ts`
- Create: `App/scripts/test-match-stats.js`

**Interfaces:**
- Consumes: tipi `SavedLineup`, `ListaGaraData` da `app/data/matchLive.ts` (solo `import type`, nessun import a runtime, cosi' lo script node lo carica senza alias).
- Produces (tutto esportato da `app/data/matchStats.ts`):
  ```ts
  export type CardKind = 'YELLOW' | 'RED' | 'SECOND_YELLOW';
  export type PlayerMatchStatus = 'TITOLARE' | 'SUBENTRATO' | 'PANCHINA' | 'NON_CONVOCATO' | 'SENZA_FORMAZIONE';
  export type StatsEvent = {            // sottoinsieme dell'evento partita
    id: string; date: string; time?: string; opponent?: string; competition?: string;
    goals?: StatsGoal[]; subs?: StatsSub[]; cards?: StatsCard[];
    matchDurationMinutes?: number; score?: { home: number; away: number };
  };
  export type MatchInput = { event: StatsEvent; lineup: SavedLineup | null; listaGara: ListaGaraData | null; isHome: boolean };
  export type StatsPlayer = { id: string; name: string; role: 'PORTIERE'|'DIFENSORE'|'CENTROCAMPISTA'|'ATTACCANTE' };
  export type PlayerMatchStat = {
    eventId: string; date: string; time?: string; opponent: string; competition: string; isHome: boolean;
    status: PlayerMatchStatus; minutes: number; onMinute: number | null; offMinute: number | null;
    goals: number[];                                   // minuti dei gol, in ordine
    cards: { minute: number; kind: CardKind }[];       // in ordine di minuto
    conceded: number;                                  // solo portiere, solo mentre era in campo
    jersey: string | null;                             // numero maglia dalla Lista Gara
    us: number; them: number; outcome: 'V' | 'N' | 'P';
  };
  export type Totals = { matches: number; minutes: number; goals: number; goalsConceded: number; starts: number; bench: number; notCalled: number; subbedOn: number; subbedOff: number; yellows: number; reds: number };
  export const EMPTY_TOTALS: Totals;
  export function computePlayerMatch(input: MatchInput, player: StatsPlayer): PlayerMatchStat;
  export function sumStats(rows: PlayerMatchStat[]): Totals;
  ```
  (`StatsGoal/StatsSub/StatsCard` ripetono i campi gia' usati in `statistiche.tsx`: gol con `team, minute, scorer?, scorerId?, playerId?`; cambio con `minute, outId, inId`; cartellino con `minute, playerId?, playerName?, color?|type?`.)

Regole di calcolo (decise, ereditate da `statistiche.tsx` salvo dove indicato):
- Durata piena `FULL = matchDurationMinutes || ultimo minuto tra gol/cambi/cartellini || 90`.
- Titolare se l'id e' in `lineup.field`; se non c'e' `lineup`, titolare = ha un cambio in uscita e nessuno in entrata. `minutes` = (minuto di uscita o FULL) per i titolari; per i subentrati (minuto di uscita o FULL) meno il minuto di ingresso. Per piu' cambi dello stesso giocatore vale il minimo.
- **Stato esclusivo**: Titolare; altrimenti Subentrato se ha un cambio in ingresso; altrimenti, se c'e' `lineup`, Panchina (in `bench`) o Non convocato; senza `lineup` e senza cambi: Senza formazione. **Cambia rispetto a oggi**: chi e' entrato non e' mai «non convocato».
- Gol e cartellini attribuiti per id (`scorerId|playerId|idPlayer|whoId|player_id`) o, in mancanza, per nome. `SECOND_YELLOW`/`2Y` conta un giallo e un rosso nei totali.
- `conceded`: solo `role === 'PORTIERE'`, gol dell'altra squadra con `from <= minute < to` mentre era in campo; l'altra squadra e' `HOME` se `isHome` e' false.
- `us/them`: da `event.score` se presente (`home/away` letti secondo `isHome`), altrimenti conteggio gol per squadra. `outcome` V/N/P dal nostro punto di vista.
- `jersey`: la chiave di `listaGara.numbers` il cui valore e' l'id del giocatore, altrimenti `null`.
- `sumStats`: `matches` = partite con stato Titolare o Subentrato; `starts/bench/notCalled/subbedOn` = conteggio degli stati; `subbedOff` = titolari con `offMinute != null`.

- [ ] **Step 1: Scrivere lo script di test `scripts/test-match-stats.js`.** Carica `app/data/matchStats.ts` con `require('typescript').transpileModule` (module CommonJS) e `new Function`/`vm`, usa `assert` di node. Deve stampare `OK <n> test` e uscire con codice 0. Test (nomi e asserzioni):
  1. `titolare_90`: field contiene il giocatore, nessun cambio → `status 'TITOLARE'`, `minutes 90`, `offMinute null`.
  2. `titolare_sostituito_54`: cambio out al 54 → `minutes 54`, `offMinute 54`; `sumStats` → `subbedOff 1`.
  3. `subentrato_64`: in panchina, in entrata al 64, durata 90 → `status 'SUBENTRATO'`, `minutes 26`, `onMinute 64`.
  4. `stati_panchina_nc_senza_formazione`: giocatore in `bench` senza cambi → `'PANCHINA'`, `minutes 0`; non in lineup → `'NON_CONVOCATO'`; con `lineup: null` e nessun cambio → `'SENZA_FORMAZIONE'`.
  5. `entrato_non_in_lineup`: entra al 70 ma non e' ne' in field ne' in bench → `'SUBENTRATO'`, e `sumStats([...]).notCalled === 0`.
  6. `gol_per_id_e_per_nome`: due gol, uno con `scorerId`, uno con solo `scorer` uguale al nome, minuti 77 e 12 → `goals` uguale a `[12, 77]`.
  7. `cartellini`: giallo 41, rosso 80 → `cards` ordinati, `sumStats` → `yellows 1, reds 1`; due gialli (30, 60) piu' rosso automatico al 60 → `yellows 2, reds 1`; legacy `SECOND_YELLOW` → `yellows 1, reds 1`.
  8. `subiti_portiere_trasferta`: `isHome false`, portiere titolare sostituito al 54, gol `team:'HOME'` ai minuti 10 e 60 e gol `team:'AWAY'` al 20 → `conceded 1` (solo il gol del minuto 10).
  9. `due_portieri`: il secondo portiere entra al 54 → `conceded 1` (gol al 60) mentre il primo ha `conceded 1` (gol al 10).
  10. `durata_manuale`: `matchDurationMinutes 60`, titolare mai sostituito → `minutes 60`.
  11. `esito_e_maglia`: in trasferta con `score {home:0, away:2}` → `us 2, them 0, outcome 'V'`; in casa `{home:1, away:1}` → `'N'`; `listaGara.numbers {"5":"vescovi"}` → `jersey '5'`, giocatore assente → `null`.
  12. `somma_vuota`: `sumStats([])` uguale a `EMPTY_TOTALS`.

- [ ] **Step 2: Eseguire** `node scripts/test-match-stats.js` da `App/`. Atteso: fallisce perche' `matchStats.ts` non esiste.

- [ ] **Step 3: Implementare** `computePlayerMatch`, `sumStats` e `EMPTY_TOTALS` in `app/data/matchStats.ts` con le firme e le regole sopra. Il modulo non importa nulla a runtime.

- [ ] **Step 4: Eseguire** `node scripts/test-match-stats.js`. Atteso: `OK 12 test`. Poi `npx tsc --noEmit`: nessun errore.

---

### Task 2: Statistiche squadra, tabella nuova

**Files:**
- Create: `App/app/data/matchStatsLoader.ts`
- Modify: `App/app/squadra/statistiche.tsx` (riscrittura del calcolo e della tabella; restano filtro competizione, evidenziazione ammonizioni, CSV e stampa)
- Modify: `App/app/squadra/_layout.tsx` (titolo schermata Statistiche)
- Modify: `App/app/data/matchLive.ts` (aggiungere il loader a batch)

**Interfaces:**
- Consumes: `computePlayerMatch`, `sumStats`, `EMPTY_TOTALS`, `MatchInput`, `Totals` (Task 1); `loadEvents`, `isHomeEvent` da `app/data/events.ts`; `usePlayers().allPlayers`.
- Produces:
  ```ts
  // app/data/matchLive.ts
  export async function loadMatchLiveBatch(eventIds: string[]): Promise<Record<string, { lineup: SavedLineup | null; listaGara: ListaGaraData | null }>>;
  // app/data/matchStatsLoader.ts
  export async function loadFinishedMatchInputs(): Promise<MatchInput[]>;  // partite PARTITA con status FINISHED, ordinate per data/ora crescente
  ```

- [ ] **Step 1: Registrare i valori di oggi** per il confronto: aprire Statistiche (competizione «Tutte») e copiare le righe dei primi sette giocatori (Gol, Min, Gialli, Rossi, Tit, Pan, NC, Ent). Oggi: Vescovi 1/1599/5/0/17/0/0/1, Mennini 0/1545/3/0/18/0/0/0, Sorbelli 2/1502/1/0/18/0/0/0, Cenerini 2/1350/5/0/15/1/2/0, Salvucci 0/1197/2/0/15/1/0/2, Convito 0/1078/4/0/13/0/5/0, Coulibaly 5/980/4/0/11/0/6/1.

- [ ] **Step 2: Implementare `loadMatchLiveBatch`** in `matchLive.ts`: una sola query `match_live` con `.in('event_id', eventIds)` che seleziona `event_id, lineup, lista_gara`; chiavi mancanti restano assenti dalla mappa. Lista vuota → `{}` senza query.

- [ ] **Step 3: Implementare `loadFinishedMatchInputs`** in `matchStatsLoader.ts`: `loadEvents()`, filtra `type === 'PARTITA' && status === 'FINISHED'`, ordina per `date + time`, chiama `loadMatchLiveBatch`, costruisce `MatchInput` con `isHome: isHomeEvent(ev)` e `competition` letta come oggi (`competition ?? competizione ?? torneo ?? league ?? categoria`, trim, altrimenti `'—'`).

- [ ] **Step 4: Riscrivere la tabella in `statistiche.tsx`.**
  - Rimuovere tutto il codice di sincronizzazione dello scroll (`hHeaderRef`, `hBodyRef`, `leftRef`, `rightRef`, gli `on*Scroll`, `hSyncing`, `vSyncing`).
  - Struttura: un `ScrollView` verticale; dentro una riga con a sinistra la colonna nomi a larghezza fissa (`NAME_W = 168`) e a destra un `ScrollView horizontal` con le colonne dati. **Intestazione e righe stanno nello stesso contenitore di ciascuna colonna e hanno altezze costanti** (`GROUP_H = 24`, `LABEL_H = 40`, `ROW_H = 56`), cosi' non possono sfalsarsi.
  - Colonne dati (larghezza `CELL_W = 62`): gruppo **Rendimento**: Gol, Subiti, Minuti; gruppo **Disciplina**: 🟨, 🟥; gruppo **Impiego**: Titolare, Panchina, Non conv., Entrato, Uscito. Per i non portieri la cella Subiti mostra «–» e per i portieri la cella Gol mostra «–».
  - Colonna nomi: foto o icona ruolo (32 px), nome in grassetto, sotto «Ruolo · anno». **Niente minuti sotto il nome.** Toccare la riga apre `/player/<id>` (`router.push`).
  - Ordinamento: stato `sort: { key: 'name' | 'goals' | 'goalsConceded' | 'minutes' | 'yellows' | 'reds' | 'starts' | 'bench' | 'notCalled' | 'subbedOn' | 'subbedOff'; dir: 'asc' | 'desc' }`, default minuti decrescente; toccare l'etichetta di una colonna ordina per quella colonna, toccare ancora inverte. La colonna attiva mostra ▾/▴.
  - Sotto la tabella una legenda: «Titolare: partita iniziata in campo. Panchina: convocato e rimasto fuori. Non conv.: non convocato. Entrato: subentrato. Uscito: sostituito.»
  - Totali per giocatore: `loadFinishedMatchInputs()` una sola volta in `recompute`, poi per ogni giocatore e competizione `sumStats(rows)`; chiave competizione `'__ALL__'` per «Tutte».
  - Restano invariati `highlightPolicy`/`shouldHighlightRow` (riga evidenziata) e il filtro a chip per competizione.
  - Aggiornare CSV e stampa: colonne `Giocatore;Gol;Subiti;Min;Gialli;Rossi;Titolare;Panchina;Non conv.;Entrato;Uscito` (Subiti separato, niente numeri negativi). Niente voti ne' note.
  - Titolo della pagina: `<Stack.Screen name="statistiche" options={{ title: 'Statistiche' }} />` in `app/squadra/_layout.tsx`.

- [ ] **Step 5: Verifica statica.** `npx tsc --noEmit` senza errori.

- [ ] **Step 6: Verifica nel browser** (dev server `ellera-web` da `.claude/launch.json`, oppure la webapp dopo il deploy): le sette righe del passo 1 coincidono, **ammesse differenze solo nella colonna Non conv.** per chi e' entrato senza essere in lista; a 360 px di larghezza (`resize_window` 360x740) intestazione e numeri sono allineati, il nome resta fermo mentre le colonne scorrono, la legenda e' visibile; toccare «Gialli» riordina; toccare un giocatore apre la sua scheda; il titolo della barra e' «Statistiche».

---

### Task 3: Voto e nota riservati allo staff (database e dati)

**Files:**
- Create: `App/supabase/33_schema_player_match_notes.sql`
- Create: `App/app/data/ratings.ts`
- Create: `App/app/data/playerNotes.ts`
- Modify: `App/scripts/test-match-stats.js` (aggiungere i test di `ratings.ts`; il nome dello script resta)

**Interfaces:**
- Consumes: `supabase` da `app/lib/supabase`, `getCurrentOrgId` da `app/lib/currentOrg`.
- Produces:
  ```ts
  // app/data/ratings.ts (puro)
  export const RATING_MIN = 1; export const RATING_MAX = 10; export const RATING_STEP = 0.5;
  export function isValidRating(v: number): boolean;                     // 1..10, multiplo di 0.5
  export function parseRatingInput(text: string): number | null | 'invalid'; // '' -> null; '7,5' -> 7.5; '7.25' -> 'invalid'
  export function formatRating(v: number | null): string;                // 7 -> '7', 7.5 -> '7,5', null -> '–'
  // app/data/playerNotes.ts
  export type PlayerMatchNote = { eventId: string; playerId: string; rating: number | null; note: string };
  export async function loadPlayerNotes(playerId: string): Promise<Record<string, PlayerMatchNote>>; // chiave eventId
  export async function savePlayerNote(n: PlayerMatchNote): Promise<void>; // rating null e nota vuota => cancella la riga
  ```

- [ ] **Step 1: Test di `ratings.ts`** aggiunti allo script: `isValidRating(7.5) === true`, `isValidRating(10) === true`, `isValidRating(1) === true`, `isValidRating(0) === false`, `isValidRating(10.5) === false`, `isValidRating(7.25) === false`; `parseRatingInput('')` e `'  '` → `null`; `'7,5'` → `7.5`; `'8'` → `8`; `'7.25'`, `'11'`, `'0'`, `'abc'` → `'invalid'`; `formatRating(7.5) === '7,5'`, `formatRating(8) === '8'`, `formatRating(null) === '–'`. Eseguire: fallisce.

- [ ] **Step 2: Implementare `ratings.ts`** e rieseguire: `OK 24 test` (12 + 12 nuovi, controllare il conteggio effettivo stampato).

- [ ] **Step 3: Scrivere `33_schema_player_match_notes.sql`** nello stile degli script esistenti (intestazione in italiano con «Da eseguire UNA VOLTA nell'SQL Editor di Supabase, dopo 32_...»). Tabella `player_match_notes`: `org_id uuid not null references organizations(id) on delete cascade`, `event_id text not null references events(id) on delete cascade`, `player_id text not null references players(id) on delete cascade`, `rating numeric(3,1)` con check `rating >= 1 and rating <= 10 and rating * 2 = floor(rating * 2)`, `note text not null default ''`, `updated_by uuid default auth.uid() references auth.users(id)`, `updated_at timestamptz not null default now()`, chiave primaria `(event_id, player_id)`, check `rating is not null or note <> ''`; indice su `player_id`; trigger `updated_at` come `match_live`. RLS attiva con **una sola** famiglia di policy per `select`, `insert`, `update`, `delete`, tutte `using/with check (is_staff_or_admin_of(org_id))`. Nessuna policy per i Giocatori.

- [ ] **Step 4: Implementare `playerNotes.ts`.** `loadPlayerNotes` seleziona per `player_id`; `savePlayerNote` valida con `isValidRating` (lancia `Error('Voto non valido')`), poi `upsert` con `org_id: getCurrentOrgId()` su `onConflict: 'event_id,player_id'`, oppure `delete` se voto nullo e nota vuota dopo `trim`.

- [ ] **Step 5: Chiedere il OK all'utente** ad applicare lo script al database reale (e dire che e' una tabella nuova, non tocca dati esistenti). Solo dopo il OK, applicarlo (Supabase MCP `apply_migration`, oppure l'utente lo incolla nell'SQL Editor).

- [ ] **Step 6: Verifica RLS sul database reale**, in sola lettura e con rollback, con `execute_sql`: (a) `select policyname, cmd from pg_policies where tablename = 'player_match_notes'` mostra quattro policy, tutte con `is_staff_or_admin_of`; (b) una prova in una sola transazione terminata da `rollback` (nessun dato resta): `begin;` poi `set local role authenticated;` e `set local request.jwt.claims` con il `sub` di un utente Staff o Admin (da `memberships`); inserire una riga di prova e leggerla (attesi: 1 riga); cambiare identita' con un nuovo `set local request.jwt.claims` per un utente con `role = 'giocatore'`: `select count(*)` deve dare 0 e un `insert` deve fallire con violazione RLS; chiudere con `rollback;`.

---

### Task 4: Scheda giocatore

**Files:**
- Create: `App/app/components/player/PlayerSummaryHeader.tsx`
- Create: `App/app/components/player/PlayerMatchRow.tsx`
- Modify: `App/app/player/[id].tsx` (intestazione, effetto partite, tab Partite, pannello modifica)

**Interfaces:**
- Consumes: `loadFinishedMatchInputs`, `computePlayerMatch`, `sumStats`, `PlayerMatchStat`, `Totals` (Task 1-2); `loadPlayerNotes`, `savePlayerNote`, `PlayerMatchNote`, `parseRatingInput`, `formatRating` (Task 3); da `[id].tsx` restano `membership`, `canEditDirectly`, `isOwnPlayer`, `isAdmin`, i dati infortuni/allegati e le funzioni di salvataggio esistenti.
- Produces:
  ```tsx
  // PlayerSummaryHeader.tsx
  type Props = { name: string; role: Role; subtitle: string /* «Difensore · 21 anni» o «Difensore · 2005» */;
    photo?: string | null; bodyLine?: string /* «175 cm · 70 kg» */; totals: Totals; activeInjuries: number;
    canEdit: boolean; onEdit: () => void; onPickPhoto?: () => void };
  export default function PlayerSummaryHeader(props: Props): JSX.Element;
  // PlayerMatchRow.tsx
  type Props = { stat: PlayerMatchStat; role: Role; note?: PlayerMatchNote; canSeeNotes: boolean;
    onSaveNote: (n: PlayerMatchNote) => Promise<void> };
  export default function PlayerMatchRow(props: Props): JSX.Element;
  ```

- [ ] **Step 1: `PlayerSummaryHeader`.** Riga compatta: foto (52 px), nome, `subtitle`, `bodyLine` (una volta sola), pulsante «Modifica» a destra se `canEdit`, chip rosso «N infortuni» solo se `activeInjuries > 0`. Sotto cinque riquadri: Presenze (`totals.matches`), Minuti, Gol, Gialli, Rossi; per un portiere il terzo riquadro e' «Subiti» (`goalsConceded`). Se manca `dob` il sottotitolo usa l'anno («2005»), non «Anno: 2005».

- [ ] **Step 2: `PlayerMatchRow`.** Riga chiusa: data (`gg/mm`), «Casa vs»/«Trasferta @» + avversario, risultato `us–them` con pastiglia V/N/P (colori verde/grigio/rosso), minuti giocati, icone con conteggio di gol e cartellini; le partite non giocate (Panchina, Non convocato) in colore attenuato. Toccando si apre il dettaglio: stato in parole («Titolare», «Subentrato al 64'», «Panchina», «Non convocato», «Senza formazione»; per un titolare sostituito «Esce al 54'»), maglia («Maglia 5») se presente, elenco gol con minuto (`⚽ 63'`), cartellini con minuto (`🟨 41'`, `🟥 80'`), «Gol subiti: N» per il portiere. **Se `canSeeNotes`**: blocco «Solo staff» con campo voto (tastiera decimale, accetta `7,5`), campo nota multilinea e pulsante «Salva»; salvataggio con `parseRatingInput`: `'invalid'` mostra «Voto da 1 a 10, anche con mezzo voto (es. 7,5)» e non salva; in sola lettura per chi non puo' scrivere non c'e' blocco. Se `canSeeNotes` e' false **nessun elemento di voto/nota e nessuna chiamata a `loadPlayerNotes`**.

- [ ] **Step 3: Integrare in `player/[id].tsx`.**
  - Eliminare l'intestazione fissa (`fixedHeader`, `paddingTop: 248 + insets.top`): tutta la pagina e' un unico `ScrollView` con, in ordine, `PlayerSummaryHeader`, il pannello di modifica (solo se aperto), le schede Partite / Infortuni / Allegati.
  - Stato `editOpen` (default `false`): «Modifica» lo apre; contiene i blocchi esistenti Nome (Admin), Dati anagrafici, Accesso all'app (Admin) e «Cambia foto», invariati nel funzionamento. Il `canEdit` passato all'intestazione e' `canEditDirectly || isOwnPlayer`.
  - Sostituire l'effetto «PARTITE» (calcolo da `loadGoalsRemote/loadSubsRemote/loadCardsRemote/loadLineupRemote`) con: `loadFinishedMatchInputs()` → `computePlayerMatch(input, player)` per ogni partita → `PlayerMatchStat[]`, ordinate dalla piu' recente; totali con `sumStats`. Il filtro per competizione resta (chip), i totali dell'intestazione seguono il filtro.
  - La scheda Partite mostra la lista di `PlayerMatchRow`; vuota: «Nessuna partita registrata. Quando concludi le partite in Live, appariranno qui.»
  - `canSeeNotes = membership?.role === 'admin' || membership?.role === 'staff'`; carica `loadPlayerNotes(id)` solo in quel caso.
  - Rimuovere il codice che diventa inutilizzato (`MatchRow`, i riquadri `SmallStatCard` doppi, gli stili dell'intestazione fissa).

- [ ] **Step 4: Verifica statica.** `npx tsc --noEmit` senza errori.

- [ ] **Step 5: Verifica nel browser** sulla scheda di Vescovi Filippo (`/player/vescovi-filippo`) con l'accesso Admin: si apre direttamente sulle partite, senza moduli sopra; i cinque riquadri coincidono con la riga di Vescovi in Statistiche (18 presenze, 1599 minuti, 1 gol, 5 gialli, 0 rossi); la partita 10ª Montone–Ellera 0–0 dice «Titolare», 90', «Maglia 5», nessun cartellino; «Modifica» apre Nome/Dati/Accesso e li richiude; salvare voto `7,5` e una nota su una partita, ricaricare e ritrovarli; salvare voto `11` mostra l'errore e non scrive; svuotare voto e nota rimuove la riga. A 360 px nulla esce dallo schermo.

---

### Task 5: Documentazione e prove manuali

**Files:**
- Modify: `App/CLAUDE.md` (sezioni Statistiche e Scheda giocatore: fonte unica `matchStats.ts`, stato esclusivo, tabella senza scroll sincronizzato, tabella `player_match_notes` solo staff, script `33_`)
- Modify: `App/TEST_CASES.md` (sezione 13 Statistiche squadra e sezione 2 Rosa Giocatori: casi nuovi con id progressivi, nel formato delle tabelle esistenti)
- Modify: `Agent/revisione-schermate.md` (stato del Blocco 1, esiti delle verifiche con date) e `Agent/teamboard-live.md` (una riga: le statistiche leggono la copia salvata, ora tramite `matchStats.ts`)
- Modify: `App/PIANO_LAVORO.md` solo se contiene una voce sulle statistiche da aggiornare

- [ ] **Step 1: Aggiornare i documenti** come sopra, correggendo (non affiancando) le frasi che dicono il contrario: in particolare la descrizione della scheda giocatore che leggeva i dati Live.
- [ ] **Step 2: Casi di prova in `TEST_CASES.md`** (ruolo nella colonna finale come negli altri): tabella Statistiche allineata a 360 px; ordinamento per colonna; riga che apre la scheda; subiti del portiere in colonna separata; scheda giocatore si apre sulle partite; dettaglio partita con minuti dei gol/cartellini; voto con mezzi voti e nota salvati da Staff; voto non valido rifiutato; **il Giocatore non vede ne' campo voto ne' note e il database restituisce zero righe**; CSV/stampa Statistiche senza voti.
- [ ] **Step 3: Verifica finale.** `npx tsc --noEmit`; `npx expo export -p web` senza errori, poi `rm -rf dist`; `node scripts/test-match-stats.js` stampa `OK`.
- [ ] **Step 4: Nessun commit.** Riferire all'utente cosa e' cambiato e cosa e' stato verificato; commit e pubblicazione solo dopo «Fai commit e pubblica» (in quel momento aggiungere in `RELEASE_NOTES.md`, sotto la data del giorno, le novita' per chi usa l'app: Statistiche allineate e ordinabili, scheda giocatore con dettaglio partita, voto e nota riservati allo staff).
