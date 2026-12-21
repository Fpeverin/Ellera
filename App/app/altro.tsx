// app/altro.tsx
//
// Quarta sezione della barra: tutto cio' che non e' uso quotidiano (Moduli, Tattiche, Archivio,
// Sondaggi, Admin) piu' il blocco Account. Voci come righe di lista, non riquadri.
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from './context/AuthContext';
import { loadSurveysEnabled } from './data/organization';

const ROLE_LABELS: Record<string, string> = { admin: 'Amministratore', staff: 'Staff', giocatore: 'Giocatore' };

type Item = { icon: string; title: string; subtitle: string; path: string };

/** Alert.alert non fa nulla sul web: li' si usa la conferma del browser. */
function confirmSignOut(onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm('Uscire dall’account? Potrai accedere di nuovo con questo o un altro account.')) {
      onConfirm();
    }
    return;
  }
  Alert.alert('Uscire dall’account?', 'Potrai accedere di nuovo con questo o un altro account.', [
    { text: 'Annulla', style: 'cancel' },
    { text: 'Esci', style: 'destructive', onPress: onConfirm },
  ]);
}

export default function Altro() {
  const router = useRouter();
  const { session, membership, signOut } = useAuth();
  const role = membership?.role;
  const isAdmin = role === 'admin';
  const isGiocatore = role === 'giocatore';
  const [surveysEnabled, setSurveysEnabled] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadSurveysEnabled().then(setSurveysEnabled).catch(() => {});
    }, []),
  );

  const items: Item[] = [
    ...(!isGiocatore
      ? [
          { icon: '📝', title: 'Moduli', subtitle: 'Schemi di gioco', path: '/moduli' },
          { icon: '📐', title: 'Tattiche', subtitle: 'Strategie e lavagna', path: '/squadra/tattiche' },
        ]
      : []),
    { icon: '🗄️', title: 'Archivio', subtitle: 'Storico delle stagioni', path: '/squadra/archivio' },
    ...(surveysEnabled
      ? [{ icon: '📊', title: 'Sondaggi', subtitle: isGiocatore ? 'Rispondi ai sondaggi' : 'Crea e gestisci i sondaggi', path: '/squadra/sondaggi' }]
      : []),
    ...(isAdmin
      ? [{ icon: '🛡️', title: 'Admin', subtitle: 'Logo, configurazioni, account della squadra', path: '/squadra/staff' }]
      : []),
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.column}>
          <Text style={styles.title}>Altro</Text>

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

          <Text style={styles.sectionTitle}>Account</Text>
          <View style={[styles.card, styles.accountCard]}>
            <Text style={styles.accountOrg}>{membership?.orgName || 'TeamBoard'}</Text>
            {!!membership?.displayName && <Text style={styles.accountLine}>{membership.displayName}</Text>}
            <Text style={styles.accountLine}>{session?.user?.email ?? ''}</Text>
            <Text style={styles.accountLine}>Ruolo: {role ? ROLE_LABELS[role] ?? role : '—'}</Text>
            <Pressable style={styles.signOut} onPress={() => confirmSignOut(() => signOut())} accessibilityRole="button">
              <Text style={styles.signOutText}>Esci dall’account</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f7fa' },
  scroll: { padding: 16, paddingBottom: 32 },
  column: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  title: { fontSize: 28, fontWeight: '800', color: '#1a202c', marginTop: 8, marginBottom: 16 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 28, marginBottom: 10 },

  card: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e5e9f0', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16 },
  rowBorder: { borderTopWidth: 1, borderTopColor: '#eef2f7' },
  rowIcon: { fontSize: 24, width: 32, textAlign: 'center' },
  rowTitle: { fontSize: 16, fontWeight: '700', color: '#1a202c' },
  rowSub: { fontSize: 13, color: '#64748b', marginTop: 1 },
  chev: { fontSize: 22, color: '#94a3b8' },

  accountCard: { padding: 16, gap: 4 },
  accountOrg: { fontSize: 17, fontWeight: '800', color: '#1a202c', marginBottom: 4 },
  accountLine: { fontSize: 14, color: '#475569' },
  signOut: { alignSelf: 'flex-start', marginTop: 14, borderWidth: 1, borderColor: '#fecaca', backgroundColor: '#fef2f2', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
  signOutText: { color: '#b91c1c', fontWeight: '800' },
});
