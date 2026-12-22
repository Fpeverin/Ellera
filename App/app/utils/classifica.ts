// app/utils/classifica.ts
//
// Classifica del campionato calcolata dai risultati già registrati nell'app:
// - le partite degli altri (tabella matchday_fixtures, riempita dal sync TuttoCampo o inserita a mano);
// - le nostre partite giocate (eventi di calendario con risultato, scritti da Live).
// Nessuna tabella di classifica salvata: ogni volta che la schermata si apre si ricalcola, quindi la
// classifica segue automaticamente ogni sync.
//
// Funzioni pure (nessun import a runtime): testate da scripts/test-classifica.js.

export type MatchOrigin = 'own' | 'sync' | 'manual';
export type Outcome = 'V' | 'N' | 'P';

export type MatchInput = {
  giornata: string;
  home: string;
  away: string;
  homeScore: number | null;
  awayScore: number | null;
  origin: MatchOrigin;
};

export type StandingRow = {
  name: string;
  pos: number; // posizione in classifica (1 = prima)
  pts: number;
  p: number; // partite giocate
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd: number;
  homePts: number; // punti fatti giocando in casa
  awayPts: number; // punti fatti giocando in trasferta
  gfPerGame: number;
  gaPerGame: number;
  form: Outcome[]; // ultimi 5 risultati, dal più recente
  prevPos: number | null; // posizione prima dell'ultima giornata (null se non c'era ancora)
  delta: number | null; // prevPos - pos: positivo = salita, negativo = discesa
};

// Nomi che nei nostri inserimenti a mano non coincidono con quelli di TuttoCampo.
// Chiave e valore sono già normalizzati (minuscolo, senza punti, spazi singoli).
const TEAM_ALIASES: Record<string, string> = {
  'terni fc': 'terni football club',
  'olympia thyrus san valentino': 'olympia thyrus s valentino',
};

// Coda ammessa dopo il nome base: "Padule" = "Padule 1976", "Tavernelle" = "Tavernelle Calcio".
// Una coda diversa (es. "Alfa" vs "Alfa Romeo") non fonde mai due squadre.
const ALLOWED_TAIL = /^(\d{4}|calcio)$/;

export function normalizeTeam(name: string): string {
  return String(name ?? '')
    .toLowerCase()
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ORIGIN_PRIORITY: Record<MatchOrigin, number> = { own: 3, sync: 2, manual: 1 };

// Risolve un nome grezzo nel nome canonico: alias, poi la variante più completa della stessa squadra
// tra quelle viste nei dati ("padule" e "padule 1976" → "padule 1976"). Senza variante, resta il nome.
function buildResolver(rawNames: string[]): (raw: string) => string {
  const known = [...new Set(rawNames.map(normalizeTeam).filter(Boolean))];
  return (raw: string) => {
    let n = normalizeTeam(raw);
    n = TEAM_ALIASES[n] ?? n;
    const family = known.filter((k) => {
      if (k === n) return true;
      if (k.startsWith(n + ' ')) return ALLOWED_TAIL.test(k.slice(n.length + 1));
      if (n.startsWith(k + ' ')) return ALLOWED_TAIL.test(n.slice(k.length + 1));
      return false;
    });
    if (family.length === 0) return n;
    return family.reduce((best, k) => (k.length > best.length ? k : best), family[0]);
  };
}

// Nome da mostrare: il più "completo" visto nei dati da sync, altrimenti il primo visto.
function displayNames(matches: MatchInput[]): Record<string, string> {
  const out: Record<string, string> = {};
  const ordered = [...matches].sort((a, b) => ORIGIN_PRIORITY[b.origin] - ORIGIN_PRIORITY[a.origin]);
  for (const m of ordered) {
    for (const raw of [m.home, m.away]) {
      const key = normalizeTeam(raw);
      if (!out[key] || (m.origin === 'sync' && out[key].length < raw.length)) out[key] = raw.trim();
    }
  }
  return out;
}

type Resolved = { g: number; home: string; away: string; hs: number; as: number };

// Una partita sola per giornata e coppia di squadre: vince l'origine più affidabile.
function resolveMatches(played: MatchInput[]): { list: Resolved[]; names: Record<string, string> } {
  const resolve = buildResolver(played.flatMap((m) => [m.home, m.away]));
  const names = displayNames(played);
  const byKey = new Map<string, { m: MatchInput; r: Resolved }>();
  for (const m of played) {
    const home = resolve(m.home);
    const away = resolve(m.away);
    const g = Number(m.giornata) || 0;
    const key = `${g}|${[home, away].sort().join('|')}`;
    const prev = byKey.get(key);
    if (!prev || ORIGIN_PRIORITY[m.origin] > ORIGIN_PRIORITY[prev.m.origin]) {
      byKey.set(key, { m, r: { g, home, away, hs: m.homeScore as number, as: m.awayScore as number } });
    }
  }
  return { list: [...byKey.values()].map((x) => x.r), names };
}

type Table = Map<string, StandingRow>;

// Tabella dai soli risultati in "list" (chiavi canoniche). Le posizioni sono quelle dell'ordinamento.
function tableFrom(list: Resolved[], names: Record<string, string>): Table {
  const acc = new Map<string, StandingRow>();
  const row = (key: string): StandingRow => {
    let r = acc.get(key);
    if (!r) {
      r = {
        name: names[key] ?? key,
        pos: 0,
        pts: 0,
        p: 0,
        w: 0,
        d: 0,
        l: 0,
        gf: 0,
        ga: 0,
        gd: 0,
        homePts: 0,
        awayPts: 0,
        gfPerGame: 0,
        gaPerGame: 0,
        form: [],
        prevPos: null,
        delta: null,
      };
      acc.set(key, r);
    }
    return r;
  };

  for (const { home, away, hs, as } of list) {
    const h = row(home);
    const a = row(away);
    h.p++;
    a.p++;
    h.gf += hs;
    h.ga += as;
    a.gf += as;
    a.ga += hs;
    if (hs > as) {
      h.w++;
      a.l++;
      h.pts += 3;
      h.homePts += 3;
    } else if (hs < as) {
      a.w++;
      h.l++;
      a.pts += 3;
      a.awayPts += 3;
    } else {
      h.d++;
      a.d++;
      h.pts += 1;
      a.pts += 1;
      h.homePts += 1;
      a.awayPts += 1;
    }
  }

  const sorted = [...acc.entries()]
    .map(([key, r]) => ({ key, r: { ...r, gd: r.gf - r.ga, gfPerGame: r.gf / r.p, gaPerGame: r.ga / r.p } }))
    .sort((x, y) => y.r.pts - x.r.pts || y.r.gd - x.r.gd || y.r.gf - x.r.gf || x.r.name.localeCompare(y.r.name));
  const out: Table = new Map();
  sorted.forEach((x, i) => out.set(x.key, { ...x.r, pos: i + 1 }));
  return out;
}

// Forma: ultimi 5 risultati di ogni squadra, dal più recente.
function formFrom(list: Resolved[]): Map<string, Outcome[]> {
  const byTeam = new Map<string, Outcome[]>();
  const newestFirst = [...list].sort((x, y) => y.g - x.g);
  const push = (team: string, o: Outcome) => {
    const arr = byTeam.get(team) ?? [];
    if (arr.length < 5) arr.push(o);
    byTeam.set(team, arr);
  };
  for (const { home, away, hs, as } of newestFirst) {
    const hOut: Outcome = hs > as ? 'V' : hs < as ? 'P' : 'N';
    const aOut: Outcome = hs < as ? 'V' : hs > as ? 'P' : 'N';
    push(home, hOut);
    push(away, aOut);
  }
  return byTeam;
}

export function computeStandings(matches: MatchInput[]): StandingRow[] {
  const played = matches.filter((m) => m.homeScore != null && m.awayScore != null);
  const { list, names } = resolveMatches(played);
  const playedMax = list.reduce((max, r) => Math.max(max, r.g), 0);

  const current = tableFrom(list, names);
  // Posizioni prima dell'ultima giornata giocata: tabella con le sole giornate precedenti.
  const previous = tableFrom(
    list.filter((r) => r.g < playedMax),
    names,
  );
  const forms = formFrom(list);

  return [...current.entries()]
    .map(([key, r]) => {
      const prev = previous.get(key);
      const prevPos = prev ? prev.pos : null;
      return {
        ...r,
        form: forms.get(key) ?? [],
        prevPos,
        delta: prevPos == null ? null : prevPos - r.pos,
      };
    })
    .sort((x, y) => x.pos - y.pos);
}

// Legge una nostra partita giocata dagli eventi. Null se non è una partita di Campionato conclusa.
// Accetta entrambe le forme: quella annidata (ev.data, come nel backup) e quella appiattita che
// restituisce loadEvents() (rowToEvent spalma la colonna data sul primo livello dell'evento).
export function parseOwnResult(ev: any): MatchInput | null {
  if (!ev || ev.type !== 'PARTITA') return null;
  const d = ev.data ?? ev;
  if (d.competition !== 'Campionato' || d.status !== 'FINISHED') return null;
  const m = String(d.resultText ?? '').match(/^(.+?) (\d+) - (\d+) (.+)$/);
  if (!m) return null;
  return {
    giornata: String(d.giornata ?? ''),
    home: m[1].trim(),
    away: m[4].trim(),
    homeScore: Number(m[2]),
    awayScore: Number(m[3]),
    origin: 'own',
  };
}
