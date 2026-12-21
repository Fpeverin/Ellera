import { Player } from '@/app/data/players';
import { useAuth } from '@/app/context/AuthContext';
import { usePlayers } from '@/app/hooks/usePlayers';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

function getPlayerAge(p: Player): number {
  const today = new Date();
  if (p.dob) {
    const m = p.dob.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      const [_, y, mo, d] = m;
      const birth = new Date(Number(y), Number(mo) - 1, Number(d));
      let age = today.getFullYear() - birth.getFullYear();
      const hasHadBirthdayThisYear =
        today.getMonth() > birth.getMonth() ||
        (today.getMonth() === birth.getMonth() && today.getDate() >= birth.getDate());
      if (!hasHadBirthdayThisYear) age -= 1;
      return age;
    }
  }
  return today.getFullYear() - p.year;
}

export default function Squadra() {
  const router = useRouter();
  const { players } = usePlayers();
  const { membership } = useAuth();
  const isGiocatore = membership?.role === 'giocatore';

  const total = players.length;
  const count = (r: Player['role']) => players.filter((p) => p.role === r).length;
  const averageAge = Math.round(players.reduce((sum, p) => sum + getPlayerAge(p), 0) / Math.max(1, total));
  const summary = [
    `${total} giocatori`,
    total > 0 ? `età media ${averageAge} anni` : null,
  ].filter(Boolean).join(' · ');
  const byRole = [
    `${count('PORTIERE')} portieri`,
    `${count('DIFENSORE')} difensori`,
    `${count('CENTROCAMPISTA')} centrocampisti`,
    `${count('ATTACCANTE')} attaccanti`,
  ].join(' · ');

  const items = [
    { icon: '📋', title: 'Rosa', subtitle: 'Giocatori, schede, presenze', path: '/squadra/rosa' },
    { icon: '🧑‍⚕️', title: 'Staff', subtitle: 'Tecnico, Sanitario, Dirigenza', path: '/squadra/staffRoster' },
    { icon: '📈', title: 'Statistiche', subtitle: 'Gol, minuti, cartellini, impiego', path: '/squadra/statistiche' },
    { icon: '🏆', title: 'Classifica', subtitle: 'Dai risultati registrati', path: '/squadra/classifica' },
    ...(!isGiocatore
      ? [
          { icon: '📝', title: 'Moduli', subtitle: 'Schemi di gioco', path: '/moduli' },
          { icon: '📐', title: 'Tattiche', subtitle: 'Strategie e lavagna', path: '/squadra/tattiche' },
        ]
      : []),
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scroll}>
      <View style={styles.column}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryMain}>{summary}</Text>
          <Text style={styles.summarySub}>{byRole}</Text>
        </View>

        <View style={styles.card}>
          {items.map((it, i) => (
            <Pressable
              key={it.path}
              style={[styles.row, i > 0 && styles.rowBorder]}
              onPress={() => router.push(it.path as any)}
              accessibilityRole="button"
            >
              <Text style={styles.rowIcon}>{it.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{it.title}</Text>
                <Text style={styles.rowSub}>{it.subtitle}</Text>
              </View>
              <Text style={styles.chev}>›</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f7fa' },
  scroll: { padding: 16, paddingBottom: 32 },
  column: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 16 },

  summaryCard: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e5e9f0', padding: 16, gap: 4 },
  summaryMain: { fontSize: 18, fontWeight: '800', color: '#1a202c' },
  summarySub: { fontSize: 13, color: '#64748b' },

  card: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e5e9f0', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, paddingHorizontal: 16 },
  rowBorder: { borderTopWidth: 1, borderTopColor: '#eef2f7' },
  rowIcon: { fontSize: 26, width: 34, textAlign: 'center' },
  rowTitle: { fontSize: 17, fontWeight: '700', color: '#1a202c' },
  rowSub: { fontSize: 13, color: '#64748b', marginTop: 1 },
  chev: { fontSize: 22, color: '#94a3b8' },
});
