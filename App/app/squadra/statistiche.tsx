// app/squadra/statistiche.tsx
//
// Statistiche squadra. I numeri arrivano da app/data/matchStats.ts (stessa fonte della scheda
// giocatore). La tabella NON usa scroll sincronizzati: colonna nomi e colonne dati hanno righe
// di altezza costante e intestazione dentro lo stesso contenitore, quindi non possono sfalsarsi.
import { loadPhotoMap } from '@/app/data/playerMedia';
import { MatchInput, Totals, EMPTY_TOTALS, computePlayerMatch, sumStats } from '@/app/data/matchStats';
import { loadFinishedMatchInputs } from '@/app/data/matchStatsLoader';
import { usePlayers } from '@/app/hooks/usePlayers';
import { printOrShareHtml, saveOrShareFile } from '@/app/utils/webExport';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

const NAME_W_NARROW = 168;
const NAME_W_WIDE = 232;
const MIN_CELL_W = 62;
const MAX_CELL_W = 96;
const GROUP_H = 24;
const LABEL_H = 40;
const ROW_H = 56;

type SortKey =
  | 'name' | 'goals' | 'goalsConceded' | 'minutes' | 'yellows' | 'reds'
  | 'starts' | 'bench' | 'notCalled' | 'subbedOn' | 'subbedOff';

const GROUPS: { title: string; cols: { key: Exclude<SortKey, 'name'>; label: string }[] }[] = [
  { title: 'Rendimento', cols: [
    { key: 'goals', label: 'Gol' },
    { key: 'goalsConceded', label: 'Subiti' },
    { key: 'minutes', label: 'Minuti' },
  ] },
  { title: 'Disciplina', cols: [
    { key: 'yellows', label: '🟨' },
    { key: 'reds', label: '🟥' },
  ] },
  { title: 'Impiego', cols: [
    { key: 'starts', label: 'Titolare' },
    { key: 'bench', label: 'Panchina' },
    { key: 'notCalled', label: 'Non conv.' },
    { key: 'subbedOn', label: 'Entrato' },
    { key: 'subbedOff', label: 'Uscito' },
  ] },
];
const ALL_COLS = GROUPS.flatMap((g) => g.cols);

const ROLE_LABEL: Record<string, string> = {
  PORTIERE: 'Portiere', DIFENSORE: 'Difensore', CENTROCAMPISTA: 'Centrocampista', ATTACCANTE: 'Attaccante',
};
const ROLE_SHORT: Record<string, string> = {
  PORTIERE: 'Portiere', DIFENSORE: 'Difensore', CENTROCAMPISTA: 'Centroc.', ATTACCANTE: 'Attaccante',
};
const ROLE_ICON: Record<string, string> = {
  PORTIERE: '🥅', DIFENSORE: '🛡️', CENTROCAMPISTA: '⚽', ATTACCANTE: '🎯',
};

// Evidenziatura ammonizioni (come prima): soglia di diffida per competizione.
function highlightPolicy(comp?: string) {
  if (!comp) return { enabled: false, first: 0, step: 0 };
  const c = comp.toLowerCase().trim();
  if (c.includes('amichevoli')) return { enabled: false, first: 0, step: 0 };
  if (c.includes('coppa')) return { enabled: true, first: 1, step: 2 };
  return { enabled: true, first: 4, step: 5 };
}

export default function StatisticheSquadra() {
  const { allPlayers } = usePlayers();
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  const nameW = wide ? NAME_W_WIDE : NAME_W_NARROW;
  const [loading, setLoading] = useState(false);
  const [inputs, setInputs] = useState<MatchInput[]>([]);
  const [photos, setPhotos] = useState<Record<string, string | null>>({});
  const [selected, setSelected] = useState<string>('Tutte');
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'minutes', dir: 'desc' });

  const recompute = useCallback(async () => {
    setLoading(true);
    try {
      const [list, photoMap] = await Promise.all([loadFinishedMatchInputs(), loadPhotoMap()]);
      setInputs(list);
      setPhotos(photoMap);
    } catch (e) {
      console.warn('Errore calcolo statistiche squadra', e);
      setInputs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // ricalcola quando si torna sulla schermata
  useFocusEffect(useCallback(() => { recompute(); }, [recompute]));

  const competitions = useMemo(
    () => ['Tutte', ...Array.from(new Set(inputs.map((i) => i.event.competition || '—'))).sort()],
    [inputs],
  );
  const activeCompetition = selected === 'Tutte' ? undefined : selected;

  const totalsById = useMemo(() => {
    const scoped = activeCompetition ? inputs.filter((i) => i.event.competition === activeCompetition) : inputs;
    const out: Record<string, Totals> = {};
    for (const p of allPlayers) {
      out[p.id] = sumStats(scoped.map((i) => computePlayerMatch(i, p)));
    }
    return out;
  }, [inputs, allPlayers, activeCompetition]);

  const list = useMemo(() => {
    const dir = sort.dir === 'asc' ? 1 : -1;
    return allPlayers.slice().sort((a, b) => {
      if (sort.key === 'name') return dir * a.name.localeCompare(b.name);
      const va = (totalsById[a.id] || EMPTY_TOTALS)[sort.key];
      const vb = (totalsById[b.id] || EMPTY_TOTALS)[sort.key];
      return va === vb ? a.name.localeCompare(b.name) : dir * (va - vb);
    });
  }, [allPlayers, totalsById, sort]);

  const onSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }));

  const shouldHighlightRow = (yellows: number) => {
    const pol = highlightPolicy(activeCompetition);
    if (!pol.enabled) return false;
    return yellows >= pol.first && ((yellows - pol.first) % pol.step === 0);
  };

  // Gol per i giocatori di movimento, subiti per i portieri: nell'altra colonna un trattino.
  const cellValue = (role: string, key: Exclude<SortKey, 'name'>, s: Totals): string => {
    if (key === 'goals' && role === 'PORTIERE') return '–';
    if (key === 'goalsConceded' && role !== 'PORTIERE') return '–';
    return String(s[key]);
  };

  const cellW = Math.max(MIN_CELL_W, Math.min(MAX_CELL_W, Math.floor((width - 32 - nameW - 2) / ALL_COLS.length)));

  // ======= Export CSV =======
  const exportCSV = async () => {
    try {
      const header = ['Giocatore', 'Gol', 'Subiti', 'Min', 'Gialli', 'Rossi', 'Titolare', 'Panchina', 'Non conv.', 'Entrato', 'Uscito'].join(';');
      const rows = list.map((p) => {
        const s = totalsById[p.id] || EMPTY_TOTALS;
        const isGk = p.role === 'PORTIERE';
        return [
          `"${p.name.replace(/"/g, '""')}"`,
          isGk ? '' : s.goals,
          isGk ? s.goalsConceded : '',
          s.minutes, s.yellows, s.reds, s.starts, s.bench, s.notCalled, s.subbedOn, s.subbedOff,
        ].join(';');
      });
      await saveOrShareFile({ content: [header, ...rows].join('\n'), encoding: 'utf8', filename: 'statistiche.csv', mimeType: 'text/csv' });
    } catch (e) {
      Alert.alert('Errore', 'Impossibile esportare il CSV');
    }
  };

  // ======= Stampa =======
  const printTable = async () => {
    const esc = (s: any) => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const headers = ['Giocatore', 'Gol', 'Subiti', 'Min', '🟨', '🟥', 'Titolare', 'Panchina', 'Non conv.', 'Entrato', 'Uscito'];
    const rowsHtml = list.map((p) => {
      const s = totalsById[p.id] || EMPTY_TOTALS;
      const isGk = p.role === 'PORTIERE';
      const cells = [
        isGk ? '–' : s.goals, isGk ? s.goalsConceded : '–',
        s.minutes, s.yellows, s.reds, s.starts, s.bench, s.notCalled, s.subbedOn, s.subbedOff,
      ].map((v) => `<td>${esc(v)}</td>`).join('');
      return `<tr${shouldHighlightRow(s.yellows) ? ' class="hl"' : ''}><td>${esc(p.name)}</td>${cells}</tr>`;
    }).join('');
    const html = `
      <html><head><style>
        body { font-family: system-ui, Roboto, Arial; }
        table { width: 100%; border-collapse: collapse; }
        thead th, tbody td { border: 1px solid #e5e7eb; padding: 6px; text-align: center; }
        thead th { background: #f1f5f9; }
        tbody td:first-child { text-align: left; font-weight: bold; }
        tbody tr.hl { background: #fff7b3; }
      </style></head><body>
        <h1>Statistiche squadra</h1>
        <p>Competizione: <strong>${esc(activeCompetition ?? 'Tutte')}</strong></p>
        <table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rowsHtml}</tbody></table>
      </body></html>`;
    await printOrShareHtml(html);
  };

  const arrow = (key: SortKey) => (sort.key === key ? (sort.dir === 'desc' ? ' ▾' : ' ▴') : '');

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>Statistiche squadra</Text>
          <View style={styles.exportBar}>
            <Pressable onPress={exportCSV} style={styles.exportBtn}><Text style={styles.exportText}>📊 CSV</Text></Pressable>
            <Pressable onPress={printTable} style={styles.exportBtn}><Text style={styles.exportText}>🖨 Stampa</Text></Pressable>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterBar}>
          {competitions.map((c) => {
            const active = c === selected;
            return (
              <Pressable key={c} onPress={() => setSelected(c)} style={[styles.chip, active && styles.chipActive]}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{c}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {loading && <Text style={styles.loadingText}>Caricamento statistiche…</Text>}

        {!loading && list.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>📊</Text>
            <Text style={styles.emptyText}>Nessuna statistica disponibile</Text>
          </View>
        )}

        {!loading && list.length > 0 && (
          <View style={styles.tableWrapper}>
            <View style={styles.tableRow}>
              {/* Colonna fissa: giocatori */}
              <View style={[styles.nameCol, { width: nameW }]}>
                <Pressable style={styles.nameHeader} onPress={() => onSort('name')}>
                  <Text style={styles.headerTitle}>Giocatore{arrow('name')}</Text>
                </Pressable>
                {list.map((p, i) => {
                  const s = totalsById[p.id] || EMPTY_TOTALS;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => router.push(`/player/${p.id}`)}
                      style={[styles.row, i % 2 === 0 && styles.evenRow, shouldHighlightRow(s.yellows) && styles.highlightRow]}
                    >
                      <View style={styles.nameCell}>
                        {photos[p.id] ? (
                          <Image source={{ uri: photos[p.id]! }} style={styles.avatar} />
                        ) : (
                          <View style={styles.avatarPlaceholder}><Text style={styles.avatarText}>{ROLE_ICON[p.role] ?? ''}</Text></View>
                        )}
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.playerName} numberOfLines={2}>{p.name}</Text>
                          <Text style={styles.playerMeta} numberOfLines={1}>{(wide ? ROLE_LABEL : ROLE_SHORT)[p.role] ?? ''} · {p.year}</Text>
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              {/* Colonne dati: intestazione e righe nello stesso contenitore */}
              <ScrollView horizontal showsHorizontalScrollIndicator style={{ flex: 1 }}>
                <View>
                  <View style={{ height: GROUP_H, flexDirection: 'row' }}>
                    {GROUPS.map((g) => (
                      <View key={g.title} style={[styles.groupCell, { width: g.cols.length * cellW }]}>
                        <Text style={styles.groupTitle}>{g.title}</Text>
                      </View>
                    ))}
                  </View>
                  <View style={{ height: LABEL_H, flexDirection: 'row' }}>
                    {ALL_COLS.map((c) => (
                      <Pressable key={c.key} style={[styles.labelCell, { width: cellW }]} onPress={() => onSort(c.key)}>
                        <Text style={[styles.headerText, sort.key === c.key && styles.headerTextActive]} numberOfLines={1}>
                          {c.label}{arrow(c.key)}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  {list.map((p, i) => {
                    const s = totalsById[p.id] || EMPTY_TOTALS;
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => router.push(`/player/${p.id}`)}
                        style={[styles.row, styles.dataRow, i % 2 === 0 && styles.evenRow, shouldHighlightRow(s.yellows) && styles.highlightRow]}
                      >
                        {ALL_COLS.map((c) => (
                          <Text
                            key={c.key}
                            style={[
                              styles.dataCell,
                              { width: cellW },
                              c.key === 'goals' && styles.primaryStat,
                              c.key === 'goalsConceded' && styles.concededStat,
                              c.key === 'yellows' && s.yellows > 0 && styles.yellowCard,
                              c.key === 'reds' && s.reds > 0 && styles.redCard,
                            ]}
                          >
                            {cellValue(p.role, c.key, s)}
                          </Text>
                        ))}
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          </View>
        )}

        {!loading && list.length > 0 && (
          <Text style={styles.legend}>
            Titolare: partita iniziata in campo. Panchina: convocato e rimasto fuori. Non conv.: non convocato.
            Entrato: subentrato. Uscito: sostituito. Toccando il titolo di una colonna si ordina; toccando un giocatore si apre la sua scheda.
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  page: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32, gap: 12 },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  title: { fontSize: 26, fontWeight: 'bold', color: '#1e293b' },
  exportBar: { flexDirection: 'row', gap: 8 },
  exportBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#0ea5e9' },
  exportText: { color: '#fff', fontWeight: '600', fontSize: 12 },

  filterBar: { flexDirection: 'row', gap: 8, paddingBottom: 4 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#e5e7eb' },
  chipActive: { backgroundColor: '#0ea5e9' },
  chipText: { color: '#111827', fontWeight: '600', fontSize: 13 },
  chipTextActive: { color: '#fff' },

  loadingText: { color: '#64748b', fontSize: 16, textAlign: 'center', paddingVertical: 24 },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60, backgroundColor: '#f9fafb' },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 16, fontWeight: '600', color: '#6b7280' },

  tableWrapper: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', overflow: 'hidden' },
  tableRow: { flexDirection: 'row' },
  nameCol: { borderRightWidth: 1, borderRightColor: '#e5e7eb', backgroundColor: '#fff' },
  nameHeader: {
    height: GROUP_H + LABEL_H, justifyContent: 'center', paddingHorizontal: 12,
    backgroundColor: '#f8fafc', borderBottomWidth: 1, borderBottomColor: '#e5e7eb',
  },
  headerTitle: { fontSize: 14, fontWeight: 'bold', color: '#1e293b' },

  groupCell: { justifyContent: 'center', backgroundColor: '#f1f5f9', borderLeftWidth: 1, borderLeftColor: '#e5e7eb' },
  groupTitle: { fontSize: 11, fontWeight: 'bold', color: '#64748b', textAlign: 'center', letterSpacing: 0.5, textTransform: 'uppercase' },
  labelCell: {
    height: LABEL_H, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f8fafc',
    borderBottomWidth: 1, borderBottomColor: '#e5e7eb',
  },
  headerText: { fontSize: 11, fontWeight: '600', color: '#374151', textAlign: 'center' },
  headerTextActive: { color: '#0ea5e9' },

  row: { height: ROW_H, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e5e7eb' },
  dataRow: { flexDirection: 'row', alignItems: 'center' },
  evenRow: { backgroundColor: '#f9fafb' },
  highlightRow: { backgroundColor: '#fef3c7' },

  nameCell: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8 },
  avatar: { width: 32, height: 32, borderRadius: 16 },
  avatarPlaceholder: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 14 },
  playerName: { fontSize: 13, fontWeight: 'bold', color: '#1e293b' },
  playerMeta: { fontSize: 11, color: '#64748b' },

  dataCell: { textAlign: 'center', fontSize: 14, fontWeight: '600', color: '#374151' },
  primaryStat: { color: '#0ea5e9', fontWeight: 'bold' },
  concededStat: { color: '#b91c1c', fontWeight: 'bold' },
  yellowCard: { color: '#d97706', fontWeight: 'bold' },
  redCard: { color: '#ef4444', fontWeight: 'bold' },

  legend: { fontSize: 12, color: '#64748b', lineHeight: 18 },
});
