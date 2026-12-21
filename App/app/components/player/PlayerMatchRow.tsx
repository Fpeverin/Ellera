// app/components/player/PlayerMatchRow.tsx
//
// Una partita nella scheda giocatore: riga chiusa con i numeri essenziali, che si apre sul
// dettaglio (stato, minuti, gol e cartellini con il minuto, maglia, gol subiti).
// Solo se canSeeNotes (Staff/Admin) mostra anche voto e nota del mister: per i Giocatori non c'e'
// nessun elemento ne' alcuna chiamata di rete (e il database comunque non li restituirebbe).
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { PlayerMatchStat } from '../../data/matchStats';
import type { PlayerMatchNote } from '../../data/playerNotes';
import { formatRating, parseRatingInput } from '../../data/ratings';

type Props = {
  stat: PlayerMatchStat;
  playerId: string;
  note?: PlayerMatchNote;
  canSeeNotes: boolean;
  onSaveNote: (n: PlayerMatchNote) => Promise<void>;
};

function shortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return d && m ? `${d}/${m}` : iso;
}

function statusText(s: PlayerMatchStat): string {
  switch (s.status) {
    case 'TITOLARE': return s.offMinute != null ? `Titolare, esce al ${s.offMinute}'` : 'Titolare';
    case 'SUBENTRATO':
      return s.offMinute != null ? `Subentrato al ${s.onMinute}', esce al ${s.offMinute}'` : `Subentrato al ${s.onMinute}'`;
    case 'PANCHINA': return 'Panchina, non è entrato';
    case 'NON_CONVOCATO': return 'Non convocato';
    default: return 'Formazione non registrata';
  }
}

const OUTCOME_COLORS = {
  V: { bg: '#dcfce7', fg: '#166534' },
  N: { bg: '#f1f5f9', fg: '#475569' },
  P: { bg: '#fee2e2', fg: '#991b1b' },
} as const;

export default function PlayerMatchRow({ stat, playerId, note, canSeeNotes, onSaveNote }: Props) {
  const [open, setOpen] = useState(false);
  const [ratingText, setRatingText] = useState('');
  const [noteText, setNoteText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setRatingText(note?.rating != null ? formatRating(note.rating) : '');
    setNoteText(note?.note ?? '');
  }, [note?.rating, note?.note]);

  const played = stat.status === 'TITOLARE' || stat.status === 'SUBENTRATO';
  const oc = OUTCOME_COLORS[stat.outcome];
  const yellows = stat.cards.filter((c) => c.kind !== 'RED').length;
  const reds = stat.cards.filter((c) => c.kind !== 'YELLOW').length;

  const save = async () => {
    const parsed = parseRatingInput(ratingText);
    if (parsed === 'invalid') {
      setError('Voto da 1 a 10, anche con mezzo voto (es. 7,5)');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSaveNote({ eventId: stat.eventId, playerId, rating: parsed, note: noteText.trim() });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setError('Impossibile salvare. Riprova.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Pressable style={styles.head} onPress={() => setOpen((v) => !v)} accessibilityRole="button">
        <View style={styles.headTop}>
          <Text style={styles.date}>{shortDate(stat.date)}</Text>
          <Text style={[styles.title, !played && styles.dim]} numberOfLines={1}>
            {stat.isHome ? '🏟️ Casa vs ' : '🚍 Trasferta @ '}{stat.opponent}
          </Text>
          <Text style={styles.score}>{stat.us}–{stat.them}</Text>
          <View style={[styles.pill, { backgroundColor: oc.bg }]}><Text style={[styles.pillText, { color: oc.fg }]}>{stat.outcome}</Text></View>
          <Text style={styles.chev}>{open ? '▴' : '▾'}</Text>
        </View>
        <View style={styles.meta}>
          <Text style={[styles.metaText, !played && styles.dim]}>{played ? `${stat.minutes}'` : statusText(stat)}</Text>
          {stat.goals.length > 0 && <Text style={styles.metaText}>⚽ {stat.goals.length}</Text>}
          {yellows > 0 && <Text style={styles.metaText}>🟨 {yellows}</Text>}
          {reds > 0 && <Text style={styles.metaText}>🟥 {reds}</Text>}
          {canSeeNotes && note?.rating != null && <Text style={[styles.metaText, styles.rating]}>★ {formatRating(note.rating)}</Text>}
        </View>
      </Pressable>

      {open && (
        <View style={styles.body}>
          <Text style={styles.line}><Text style={styles.k}>Stato: </Text>{statusText(stat)}</Text>
          {played && <Text style={styles.line}><Text style={styles.k}>Minuti giocati: </Text>{stat.minutes}'</Text>}
          {!!stat.jersey && <Text style={styles.line}><Text style={styles.k}>Maglia: </Text>{stat.jersey}</Text>}
          <Text style={styles.line}><Text style={styles.k}>{stat.competition}</Text></Text>
          {stat.goals.length > 0 && (
            <Text style={styles.line}><Text style={styles.k}>Gol: </Text>{stat.goals.map((m) => `⚽ ${m}'`).join('  ')}</Text>
          )}
          {stat.cards.length > 0 && (
            <Text style={styles.line}>
              <Text style={styles.k}>Cartellini: </Text>
              {stat.cards.map((c) => `${c.kind === 'YELLOW' ? '🟨' : c.kind === 'RED' ? '🟥' : '🟨🟥'} ${c.minute}'`).join('  ')}
            </Text>
          )}
          {stat.conceded > 0 && <Text style={styles.line}><Text style={styles.k}>Gol subiti: </Text>{stat.conceded}</Text>}
          {played && stat.goals.length === 0 && stat.cards.length === 0 && stat.conceded === 0 && (
            <Text style={styles.dim}>Nessun gol né cartellino.</Text>
          )}

          {canSeeNotes && (
            <View style={styles.staffBox}>
              <Text style={styles.staffTitle}>🔒 Solo staff</Text>
              <View style={styles.staffRow}>
                <View style={{ width: 90 }}>
                  <Text style={styles.label}>Voto</Text>
                  <TextInput
                    value={ratingText}
                    onChangeText={(t) => { setRatingText(t); setError(null); }}
                    placeholder="1–10"
                    keyboardType="decimal-pad"
                    style={styles.input}
                    accessibilityLabel="Voto"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Nota del mister</Text>
                  <TextInput
                    value={noteText}
                    onChangeText={setNoteText}
                    placeholder="Facoltativa"
                    multiline
                    style={[styles.input, { minHeight: 40 }]}
                    accessibilityLabel="Nota"
                  />
                </View>
              </View>
              {!!error && <Text style={styles.error}>{error}</Text>}
              <Pressable style={[styles.saveBtn, saving && { opacity: 0.6 }]} onPress={save} disabled={saving}>
                <Text style={styles.saveText}>{saving ? 'Salvataggio…' : saved ? 'Salvato ✓' : 'Salva'}</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#eef2f7' },
  head: { paddingVertical: 12, paddingHorizontal: 12, gap: 4 },
  headTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  date: { width: 44, fontSize: 12, fontWeight: '700', color: '#475569', fontVariant: ['tabular-nums'] },
  title: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '700', color: '#0f172a' },
  score: { fontSize: 16, fontWeight: '800', color: '#0f172a', fontVariant: ['tabular-nums'] },
  pill: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  pillText: { fontSize: 11, fontWeight: '800' },
  chev: { width: 14, color: '#94a3b8', textAlign: 'center' },
  meta: { flexDirection: 'row', gap: 12, paddingLeft: 52, flexWrap: 'wrap' },
  metaText: { fontSize: 13, color: '#475569' },
  rating: { fontWeight: '800', color: '#b45309' },
  dim: { color: '#94a3b8' },
  body: { paddingHorizontal: 12, paddingBottom: 14, paddingLeft: 64, gap: 4 },
  line: { fontSize: 14, color: '#1e293b', lineHeight: 20 },
  k: { fontWeight: '700', color: '#475569' },
  staffBox: { marginTop: 10, backgroundColor: '#fbf0d6', borderRadius: 10, padding: 10, gap: 8 },
  staffTitle: { fontSize: 12, fontWeight: '800', color: '#8a5a00', letterSpacing: 0.4 },
  staffRow: { flexDirection: 'row', gap: 10 },
  label: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#fff', fontSize: 14 },
  error: { fontSize: 13, color: '#b3261e', fontWeight: '600' },
  saveBtn: { alignSelf: 'flex-start', backgroundColor: '#1b7f3b', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
  saveText: { color: '#fff', fontWeight: '800' },
});
