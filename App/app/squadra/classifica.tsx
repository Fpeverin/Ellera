// app/squadra/classifica.tsx
// Classifica del campionato, ricalcolata dai risultati registrati (sync TuttoCampo + nostre partite).
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { loadStandings, StandingsResult, STANDINGS_COMPETITION } from '../data/classifica';
import { normalizeTeam, Outcome, StandingRow } from '../utils/classifica';

const BRAND = '#1b7f3b';
const NAME_W = 190;
const NUM_W = 40;
const POS_W = 58;
const FORM_W = 96;

type NumKey = 'pts' | 'p' | 'w' | 'd' | 'l' | 'gf' | 'ga' | 'gd' | 'homePts' | 'awayPts' | 'gfPerGame' | 'gaPerGame';

const COLUMNS: { key: NumKey; label: string }[] = [
  { key: 'pts', label: 'Pt' },
  { key: 'p', label: 'G' },
  { key: 'w', label: 'V' },
  { key: 'd', label: 'N' },
  { key: 'l', label: 'P' },
  { key: 'gf', label: 'GF' },
  { key: 'ga', label: 'GS' },
  { key: 'gd', label: 'DR' },
  { key: 'homePts', label: 'Casa' },
  { key: 'awayPts', label: 'Trasf' },
  { key: 'gfPerGame', label: 'GF/G' },
  { key: 'gaPerGame', label: 'GS/G' },
];

const FORM_COLOR: Record<Outcome, string> = { V: '#16a34a', N: '#94a3b8', P: '#dc2626' };

function formatNum(key: NumKey, value: number): string {
  if (key === 'gfPerGame' || key === 'gaPerGame') return value.toFixed(1).replace('.', ',');
  if (key === 'gd' && value > 0) return `+${value}`;
  return String(value);
}

function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta == null) return null;
  if (delta === 0) return <Text style={styles.deltaSame}>=</Text>;
  return delta > 0 ? (
    <Text style={styles.deltaUp}>▲{delta}</Text>
  ) : (
    <Text style={styles.deltaDown}>▼{-delta}</Text>
  );
}

export default function ClassificaScreen() {
  const [data, setData] = useState<StandingsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await loadStandings());
    } catch (e: any) {
      setError(e?.message ?? 'Impossibile caricare la classifica.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Ricalcola a ogni apertura della schermata: così riflette l'ultimo sync.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  if (loading && !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  const rows: StandingRow[] = data?.rows ?? [];
  const isUs = (name: string) => normalizeTeam(name) === 'ellera';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Text style={styles.title}>Classifica · {STANDINGS_COMPETITION}</Text>
      <Text style={styles.subtitle}>
        {data && data.playedMax > 0
          ? `Dopo la giornata ${data.playedMax} · ${data.teamCount} squadre`
          : 'Nessun risultato registrato'}
      </Text>
      <Text style={styles.note}>
        Calcolata dai risultati registrati (sync TuttoCampo e partite Live). Vittoria 3 pt, pareggio 1 pt. Le partite
        sospese o rinviate non contano finché non hanno un risultato. Non tiene conto di penalizzazioni né spareggi.
        Le frecce mostrano la variazione rispetto alla giornata precedente. Forma: ultimi 5 risultati, dal più recente.
      </Text>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={load}>
            <Text style={styles.retry}>Riprova</Text>
          </Pressable>
        </View>
      ) : null}

      {rows.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            <View style={[styles.row, styles.headRow]}>
              <Text style={[styles.pos, styles.head]}>#</Text>
              <Text style={[styles.name, styles.head]}>Squadra</Text>
              {COLUMNS.map((c) => (
                <Text key={c.key} style={[styles.num, styles.head]}>
                  {c.label}
                </Text>
              ))}
              <Text style={[styles.form, styles.head]}>Forma</Text>
            </View>
            {rows.map((r) => {
              const us = isUs(r.name);
              return (
                <View key={r.name} style={[styles.row, us && styles.usRow]}>
                  <View style={styles.pos}>
                    <View style={styles.posInner}>
                      <Text style={[styles.posText, us && styles.usText]}>{r.pos}</Text>
                      <DeltaBadge delta={r.delta} />
                    </View>
                  </View>
                  <Text style={[styles.name, us && styles.usText]} numberOfLines={1}>
                    {r.name}
                  </Text>
                  {COLUMNS.map((c) => (
                    <Text
                      key={c.key}
                      style={[styles.num, c.key === 'pts' && styles.pts, us && styles.usText]}
                    >
                      {formatNum(c.key, r[c.key])}
                    </Text>
                  ))}
                  <View style={styles.form}>
                    <View style={styles.formRow}>
                      {r.form.length === 0 ? (
                        <Text style={styles.formEmpty}>—</Text>
                      ) : (
                        r.form.map((o, i) => (
                          <View key={i} style={[styles.formDot, { backgroundColor: FORM_COLOR[o] }]}>
                            <Text style={styles.formLetter}>{o}</Text>
                          </View>
                        ))
                      )}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      ) : (
        !loading && !error && <Text style={styles.empty}>Nessuna partita con risultato in questa competizione.</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f7f9' },
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: '#111827' },
  subtitle: { marginTop: 2, fontSize: 14, color: '#4b5563' },
  note: { marginTop: 8, marginBottom: 14, fontSize: 12, color: '#6b7280', lineHeight: 17 },
  errorBox: { backgroundColor: '#fee2e2', padding: 12, borderRadius: 10, marginBottom: 12 },
  errorText: { color: '#991b1b' },
  retry: { marginTop: 6, color: BRAND, fontWeight: '700' },
  empty: { marginTop: 24, textAlign: 'center', color: '#6b7280' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
    backgroundColor: '#fff',
  },
  headRow: { backgroundColor: '#eef2f6', borderBottomColor: '#cbd5e1' },
  usRow: { backgroundColor: '#e8f5ec' },
  head: { fontSize: 12, fontWeight: '700', color: '#475569' },
  pos: { width: POS_W },
  posInner: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  posText: { fontSize: 13, color: '#374151', fontVariant: ['tabular-nums'] },
  deltaUp: { fontSize: 11, fontWeight: '700', color: '#16a34a' },
  deltaDown: { fontSize: 11, fontWeight: '700', color: '#dc2626' },
  deltaSame: { fontSize: 11, color: '#94a3b8' },
  name: { width: NAME_W, fontSize: 14, color: '#111827' },
  num: { width: NUM_W, textAlign: 'center', fontSize: 13, color: '#374151', fontVariant: ['tabular-nums'] },
  pts: { fontWeight: '700', color: '#111827' },
  usText: { color: BRAND, fontWeight: '700' },
  form: { width: FORM_W, paddingLeft: 6 },
  formRow: { flexDirection: 'row', gap: 4 },
  formDot: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  formLetter: { fontSize: 9, fontWeight: '700', color: '#fff' },
  formEmpty: { fontSize: 13, color: '#94a3b8' },
});
