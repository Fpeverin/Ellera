// app/components/home/StaffPanels.tsx
//
// Due riquadri della Home «Oggi», visibili solo a Staff e Admin:
// - «Da controllare»: proposte di gol/cartellino in attesa, modifiche anagrafiche in attesa,
//   risposte ai sondaggi degli ultimi 7 giorni (tocco = vai alla sezione giusta).
// - «Infortuni»: giocatori con una striscia di allenamenti infortunato/differenziato ancora in corso
//   (tocco = scheda giocatore). Nessuna data di rientro: non esiste nei dati.
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { StaffSummary } from '../../data/staffSummary';
import type { PlayerInjury } from '../../utils/injuries';

const STATUS_LABEL: Record<string, string> = { infortunato: 'Infortunato', differenziato: 'Lavoro differenziato' };

type SummaryProps = { summary: StaffSummary | null };

export function ToCheckCard({ summary }: SummaryProps) {
  const router = useRouter();
  if (!summary) return null;
  const rows = [
    {
      key: 'proposals',
      icon: '⚽',
      label: 'Proposte di gol o cartellino in attesa',
      count: summary.pendingProposals,
      path: '/calendario',
    },
    {
      key: 'edits',
      icon: '✏️',
      label: 'Modifiche anagrafiche da approvare',
      count: summary.pendingPlayerEdits,
      path: '/squadra/rosa',
    },
    {
      key: 'surveys',
      icon: '📊',
      label: 'Risposte ai sondaggi (ultimi 7 giorni)',
      count: summary.recentSurveyResponses,
      path: '/squadra/sondaggi',
    },
  ];
  const total = rows.reduce((s, r) => s + r.count, 0);
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle}>Da controllare</Text>
        {total > 0 && (
          <View style={styles.badge}><Text style={styles.badgeText}>{total}</Text></View>
        )}
      </View>
      {total === 0 ? (
        <Text style={styles.empty}>Niente in sospeso.</Text>
      ) : (
        rows
          .filter((r) => r.count > 0)
          .map((r, i) => (
            <Pressable
              key={r.key}
              style={[styles.row, i > 0 && styles.rowBorder]}
              onPress={() => router.push(r.path as any)}
              accessibilityRole="button"
            >
              <Text style={styles.rowIcon}>{r.icon}</Text>
              <Text style={styles.rowLabel}>{r.label}</Text>
              <Text style={styles.rowCount}>{r.count}</Text>
              <Text style={styles.chev}>›</Text>
            </Pressable>
          ))
      )}
    </View>
  );
}

type InjuriesProps = {
  injuries: PlayerInjury[];
  /** Tipologia salvata per striscia: chiave `${playerId}|${injuryKey}`. */
  injuryTypes: Record<string, string>;
};

export function InjuriesCard({ injuries, injuryTypes }: InjuriesProps) {
  const router = useRouter();
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle}>Infortuni</Text>
        {injuries.length > 0 && (
          <View style={[styles.badge, { backgroundColor: '#fee2e2' }]}>
            <Text style={[styles.badgeText, { color: '#b91c1c' }]}>{injuries.length}</Text>
          </View>
        )}
      </View>
      {injuries.length === 0 ? (
        <Text style={styles.empty}>Nessun giocatore con una striscia di allenamenti in corso.</Text>
      ) : (
        injuries.map((inj, i) => {
          const type = injuryTypes[`${inj.playerId}|${inj.key}`]?.trim();
          return (
            <Pressable
              key={`${inj.playerId}-${inj.key}`}
              style={[styles.row, i > 0 && styles.rowBorder]}
              onPress={() => router.push(`/player/${inj.playerId}` as any)}
              accessibilityRole="button"
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowLabel} numberOfLines={1}>{inj.playerName}</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {type || 'Tipologia non specificata'} · {STATUS_LABEL[inj.status] ?? inj.status} · da {inj.length} allenament{inj.length === 1 ? 'o' : 'i'} (dal {formatShort(inj.from)})
                </Text>
              </View>
              <Text style={styles.chev}>›</Text>
            </Pressable>
          );
        })
      )}
    </View>
  );
}

/** AAAA-MM-GG -> GG/MM */
function formatShort(ymd: string): string {
  const m = ymd.match(/^\d{4}-(\d{2})-(\d{2})$/);
  return m ? `${m[2]}/${m[1]}` : ymd;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e5e9f0', overflow: 'hidden' },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#1a202c' },
  badge: { backgroundColor: '#e0f2fe', borderRadius: 999, minWidth: 24, paddingHorizontal: 8, paddingVertical: 2, alignItems: 'center' },
  badgeText: { fontSize: 13, fontWeight: '800', color: '#0369a1' },
  empty: { fontSize: 14, color: '#64748b', paddingHorizontal: 16, paddingBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 16 },
  rowBorder: { borderTopWidth: 1, borderTopColor: '#eef2f7' },
  rowIcon: { fontSize: 18, width: 26, textAlign: 'center' },
  rowLabel: { flex: 1, fontSize: 14, fontWeight: '700', color: '#1a202c' },
  rowSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  rowCount: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  chev: { fontSize: 20, color: '#94a3b8' },
});
