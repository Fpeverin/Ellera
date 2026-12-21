// app/components/player/PlayerSummaryHeader.tsx
//
// Intestazione compatta della scheda giocatore: foto, nome, ruolo/età, altezza e peso (una volta
// sola), pulsante "Modifica" e cinque numeri. Sostituisce la vecchia intestazione fissa alta ~430 px.
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Totals } from '../../data/matchStats';

type Props = {
  name: string;
  /** Es. «Difensore · 21 anni», oppure «Difensore · 2005» se manca la data di nascita. */
  subtitle: string;
  photo?: string | null;
  /** Es. «175 cm · 70 kg». */
  bodyLine?: string;
  totals: Totals;
  isGoalkeeper: boolean;
  activeInjuries: number;
  canEdit: boolean;
  editOpen: boolean;
  onEdit: () => void;
};

function Tile({ value, label, tone }: { value: string | number; label: string; tone?: string }) {
  return (
    <View style={styles.tile}>
      <Text style={[styles.tileValue, tone ? { color: tone } : null]}>{value}</Text>
      <Text style={styles.tileLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

export default function PlayerSummaryHeader(p: Props) {
  const initials = p.name.split(' ').map((w) => w[0]).filter(Boolean).slice(0, 2).join('');
  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        {p.photo ? (
          <Image source={{ uri: p.photo }} style={styles.photo} />
        ) : (
          <View style={styles.photoPlaceholder}><Text style={styles.initials}>{initials}</Text></View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.name} numberOfLines={2}>{p.name}</Text>
          <Text style={styles.sub}>{p.subtitle}</Text>
          {!!p.bodyLine && <Text style={styles.sub}>{p.bodyLine}</Text>}
          {p.activeInjuries > 0 && (
            <View style={styles.injuryChip}>
              <Text style={styles.injuryText}>🩹 {p.activeInjuries === 1 ? '1 infortunio attivo' : `${p.activeInjuries} infortuni attivi`}</Text>
            </View>
          )}
        </View>
        {p.canEdit && (
          <Pressable style={styles.editBtn} onPress={p.onEdit}>
            <Text style={styles.editText}>{p.editOpen ? 'Chiudi' : 'Modifica'}</Text>
          </Pressable>
        )}
      </View>
      <View style={styles.tiles}>
        <Tile value={p.totals.matches} label="Presenze" />
        <Tile value={p.totals.minutes} label="Minuti" />
        {p.isGoalkeeper
          ? <Tile value={p.totals.goalsConceded} label="Subiti" tone="#b91c1c" />
          : <Tile value={p.totals.goals} label="Gol" tone="#0369a1" />}
        <Tile value={p.totals.yellows} label="Gialli" tone="#b45309" />
        <Tile value={p.totals.reds} label="Rossi" tone="#b91c1c" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: '#fff', padding: 16, gap: 14, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  photo: { width: 64, height: 64, borderRadius: 32 },
  photoPlaceholder: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#e3f1e7', alignItems: 'center', justifyContent: 'center' },
  initials: { fontSize: 22, fontWeight: '800', color: '#1b7f3b' },
  name: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  sub: { fontSize: 14, color: '#475569', marginTop: 1 },
  injuryChip: { alignSelf: 'flex-start', marginTop: 6, backgroundColor: '#fee2e2', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  injuryText: { fontSize: 12, fontWeight: '700', color: '#b91c1c' },
  editBtn: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  editText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, minWidth: 0, backgroundColor: '#f1f5f9', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  tileValue: { fontSize: 22, fontWeight: '800', color: '#0f172a', fontVariant: ['tabular-nums'] },
  tileLabel: { fontSize: 11, color: '#64748b', marginTop: 1 },
});
