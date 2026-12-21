// app/utils/dateLabels.ts
//
// Etichette di data in italiano per le liste del Calendario (2026-12-21, Blocco 2b): le date
// arrivano come "AAAA-MM-GG" e si leggono sempre in fuso locale — `new Date('2026-12-21')` le
// interpreterebbe in UTC e potrebbe slittare di un giorno.

const WEEKDAYS = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

export function parseYMD(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function toYMD(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** «Lunedì 21 dicembre». */
export function longDateLabel(ymd: string): string {
  const d = parseYMD(ymd);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** Lunedì della settimana che contiene la data (settimana italiana, da lunedì). */
export function weekStartYMD(ymd: string): string {
  const d = parseYMD(ymd);
  const back = (d.getDay() + 6) % 7; // lun=0 ... dom=6
  d.setDate(d.getDate() - back);
  return toYMD(d);
}

/** «21–27 dicembre» oppure «28 dicembre – 3 gennaio» per la settimana che inizia in `mondayYmd`. */
export function weekRangeLabel(mondayYmd: string): string {
  const a = parseYMD(mondayYmd);
  const b = new Date(a);
  b.setDate(b.getDate() + 6);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${MONTHS[b.getMonth()]}`;
  return `${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}`;
}
