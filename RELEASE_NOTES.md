# Release notes — TeamBoard (app di gestione squadra Ellera)

Storia delle modifiche rilasciate, la più recente in cima, raggruppate per data (le versioni non sono numerate). Il dettaglio tecnico di ogni modifica è in `App/CLAUDE.md` e `App/PIANO_LAVORO.md`.

L'app si aggiorna da sola: ogni push su `main` pubblica l'aggiornamento per Android (OTA) e per la webapp.

## 2026-12-21

### Classifica del campionato
- **Novità**: nella sezione **Squadra** c'è la voce **Classifica**. Mostra la classifica del campionato con punti, partite, vittorie, pareggi, sconfitte, gol fatti, gol subiti e differenza reti. La nostra squadra è evidenziata.
- La classifica si calcola dai risultati già registrati: quelli del sync TuttoCampo per le altre squadre e quelli delle nostre partite giocate. Si aggiorna da sola a ogni sync, non serve inserire nulla.
- Le partite sospese o rinviate senza risultato non contano finché non hanno un risultato. La classifica non tiene conto di penalizzazioni né di spareggi.
- Nella classifica ci sono anche: **forma** (ultimi 5 risultati), punti **in casa e in trasferta**, **gol fatti e subiti per partita**, e la **variazione di posizione** (▲ salita, ▼ discesa) rispetto alla giornata precedente.

- **Corretto**: la classifica non leggeva le nostre partite: Ellera non compariva e le avversarie perdevano una partita contro di noi. Ora Ellera è inclusa con tutte le sue partite giocate.

### Archivio stagioni
- **Corretto**: la proposta del nome per una nuova stagione segue l'anno sportivo (da agosto a luglio): a dicembre 2026 propone 2026/2027, non più 2025/2026.

### Oggi per lo staff: cosa c'è da controllare, infortuni
- **Novità**: in **Oggi**, lo staff vede il riquadro **Da controllare**: proposte di gol o cartellino in attesa, modifiche anagrafiche proposte dai giocatori e risposte ai sondaggi degli ultimi 7 giorni. Se non c'è niente, lo dice.
- **Novità**: il riquadro **Infortuni** elenca i giocatori con allenamenti consecutivi da infortunato o in lavoro differenziato, con tipologia, stato e da quanti allenamenti. Tocca un nome per aprire la sua scheda. La data di rientro non c'è: non viene registrata da nessuna parte.
- **Corretto**: le modifiche alla propria scheda proposte dai giocatori ora hanno la tabella dove essere salvate; prima mancava nel database.

### Scheda partita stampabile
- **Novità**: a partita finita, nel Live compare **📄 Scheda partita**. Apre la stampa (o la condivisione su telefono) con risultato, data, ora, luogo, competizione, durata e la cronologia di gol, cambi e cartellini in ordine di minuto.

### Promemoria ai convocati
- **Novità**: la sera prima di una partita, alle 19, i giocatori convocati ricevono una notifica con l'avversario, l'ora e il luogo. Ogni partita viene segnalata una sola volta.

### Moduli e Tattiche in Squadra
- **Spostato**: Moduli e Tattiche non stanno più in «Altro» ma in **Squadra», accanto a Rosa, Staff e Statistiche. Per il Giocatore restano nascosti, come prima.

### Partite: titolo e riapertura
- **Corretto**: in trasferta il titolo della partita ora è «Avversario - Ellera», anche per lo staff (prima compariva sempre «Ellera - Avversario»).
- **Novità**: una partita finita nel Live mostra «Finale» con il cronometro fermo a 90:00, senza Start, Reset e fase.
- **Novità**: il pulsante **Riapri partita** riporta la partita in 2° tempo, in pausa a 90', per correggere un evento o riprendere il cronometro. Il risultato resta quello salvato; «Termina/aggiorna» la chiude di nuovo.

### Calendario più chiaro
- **Novità**: negli allenamenti ogni scheda mostra il giorno («Martedì 22 dicembre»), l'ora e il luogo.
- **Novità**: i prossimi allenamenti sono raggruppati per settimana. Se ce ne sono altri oltre le prime tre settimane, un pulsante li mostra.
- **Novità**: allenamenti passati e partite passate sono chiusi di default: si aprono con un tocco sull'intestazione.
- **Novità**: contatori con nomi chiari: «In stagione», «In questo mese», «Da oggi in poi». L'ultimo include anche gli allenamenti di oggi.
- **Novità**: un solo pulsante principale («Nuovo allenamento» o «Nuova partita») e un menu **Gestisci** per tutto il resto: settimana ideale, Excel, regole e squadre della competizione, eliminazioni. Le eliminazioni sono in rosso, in fondo, e chiedono sempre conferma.
- **Corretto**: un allenamento di oggi non sparisce più dai «Prossimi».

### Nuova navigazione a quattro sezioni
- **Novità**: barra con **Oggi, Calendario, Squadra, Altro**: in basso sul telefono, a sinistra sul PC. Compare solo nelle quattro schermate principali, non nei dettagli (partita, Live, scheda giocatore).
- **Novità**: la Home diventa **Oggi**, con la scheda "Prossima partita" (avversario con stemma, Casa o Trasferta, giorni mancanti, data, ora, luogo, giornata), poi "Oggi e domani" e il calendario del mese. Tolti "Azioni rapide" e il pulsante Account.
- **Corretto**: nel calendario del mese su telefono le sigle non sono più tagliate: gli allenamenti mostrano solo l'icona, le partite lo stemma e la giornata ("14ª").
- **Novità**: **Altro** raccoglie Moduli, Tattiche, Archivio, Sondaggi (se attivi) e Admin, più l'Account con "Esci dall'account". Le voci dipendono dal ruolo.
- **Novità**: **Squadra** è più snella: un riepilogo (giocatori ed età media, conteggio per ruolo) e tre voci, Rosa, Staff e Statistiche.
- **Corretto**: nel Calendario niente più tasto indietro né fascia vuota in basso sopra la barra.

### Statistiche squadra più chiare
- **Corretto**: intestazioni e numeri della tabella erano sfalsati; ora sono sempre allineati, anche su telefono.
- **Novità**: si ordina toccando il titolo di una colonna (predefinito: minuti) e toccando un giocatore si apre la sua scheda.
- **Novità**: i gol subiti dai portieri hanno una colonna propria ("Subiti") invece di un numero negativo nei gol; legenda sotto la tabella per Titolare, Panchina, Non conv., Entrato, Uscito.
- **Novità**: stesso calcolo della scheda giocatore, così i numeri coincidono. Chi è entrato a partita in corso non risulta più "non convocato" per quella partita.
- **Corretto**: titolo della pagina "Statistiche".

### Scheda giocatore rifatta
- **Novità**: intestazione compatta con presenze, minuti, gol (o subiti per i portieri), gialli e rossi; altezza e peso una sola volta.
- **Novità**: ogni partita si apre e mostra se ha giocato da titolare o subentrando, i minuti, la maglia, i gol e i cartellini col minuto.
- **Novità**: foto, nome e dati anagrafici stanno dietro il pulsante "Modifica".
- **Novità (solo Staff e Admin)**: voto da 1 a 10 anche con mezzi voti e nota per ogni partita. I giocatori non li vedono, e non compaiono in stampe ed esportazioni.

## 2026-11-09

### Live: errori sui cartellini non bloccano più le sostituzioni
- **Corretto**: eliminando un'espulsione (per esempio un'ammonizione messa per sbaglio) il giocatore ora torna in campo; prima restava "fuori" e non si poteva sostituire (Montone-Ellera, Convito).
- **Corretto**: il rosso automatico del secondo giallo segue i gialli: eliminando i gialli in eccesso sparisce anche il rosso, e c'è un solo rosso per giocatore.
- **Corretto**: l'inserimento manuale di un cambio funziona anche a partita finita o con la formazione di Live sbagliata, senza richiedere chi è "in campo" e chi "in panchina".
- **Novità**: registrando una seconda ammonizione a un giocatore compare un avviso ("verrà espulso, confermi?"), sia in Live sia nell'inserimento manuale.
- **Corretto**: "Termina partita" e "Termina/aggiorna partita senza cronometro" ricalcolano sempre le statistiche di quella partita partendo dai dati reali (prima la copia usata dalle statistiche poteva restare indietro, come i minuti dopo un cambio inserito a posteriori). Il pulsante "Termina/aggiorna" è ora disponibile anche a partita già terminata.

### Sincronizzazione TuttoCampo
- **Corretto**: dopo un cambio di TuttoCampo il sync delle 09:30 non salvava più nessun risultato (16 partite su 16 scartate) e finiva senza segnalare errori. Ora legge di nuovo tutte le partite.
- **Corretto**: i marcatori delle partite senza tabellino non includono più gli assist come se fossero gol; sono nel formato `11' pt M. Branchesi (Viv)` e in ordine di minuto.
- **Novità**: se il sito cambia di nuovo e nessuna pagina risulta leggibile, l'attività pianificata segna errore (prima risultava "riuscita").

## Storia precedente (ricostruita)

### 2026-10-05
- **Corretto**: in Live le partite giocate in casa mostravano Ellera come squadra ospite (Ellera-Padule 2-0 appariva 0-2). Corretti Live, Statistiche, scheda giocatore e archivio, e riallineati i dati già registrati (con backup).
- **Sync TuttoCampo**: risultato e marcatori anche per partite finite senza formazioni sul sito; log dell'esecuzione in `App/logs`.

### 2026-10-01
- **Novità**: Altre Partite si aggiorna da sola da TuttoCampo (Eccellenza Umbria Girone A) ogni mattina dal PC: squadre, risultato, marcatori e screenshot delle formazioni. Le righe importate non si modificano a mano.
- **Novità**: Staff "Sposta tra gli ex" (come i giocatori) e nuovo ruolo Collaboratore Tecnico; solo lo staff attivo è convocabile.
- **Novità**: `TEST_CASES.md`, elenco dei comportamenti attesi di ogni funzione.

### 2026-08-27 / 2026-08-28
- **Novità**: Lista Gara con Arbitro e due Assistenti, attivabili dall'Admin.
- **Corretto**: nei menu di Live comparivano ID al posto dei nomi per giocatori eliminati dalla rosa; un giocatore già in campo o in Lista Gara non si può più eliminare del tutto.

### 2026-08-24
- **Novità**: Calendario unico (allenamenti e partite), Competizione e Giornata sulle partite, sezione Altre Partite con allegati, pagina partita a 4 riquadri, squadre fisse per competizione con stemma e stadio, stemma avversario recuperato in automatico, colori per competizione sul calendario, stemmi nel tabellone Live.

### Prima del 2026-08-24
Non ricostruita qui: vedi `App/PIANO_LAVORO.md` (sezione Completato) e `App/CLAUDE.md`.
