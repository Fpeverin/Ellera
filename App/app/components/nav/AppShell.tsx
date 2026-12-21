// app/components/nav/AppShell.tsx
//
// Barra a quattro sezioni (Oggi, Calendario, Squadra, Altro): in basso su telefono, colonna a
// sinistra su schermi larghi. Compare SOLO sulle quattro schermate "hub"; partita, Live, scheda
// giocatore, editor a tutto schermo ecc. restano com'erano (hanno barre azioni proprie in basso).
import { usePathname, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import TeamLogo from '../TeamLogo';

type Section = { key: string; path: string; label: string; icon: string };

const SECTIONS: Section[] = [
  { key: 'oggi', path: '/', label: 'Oggi', icon: '🏠' },
  { key: 'calendario', path: '/calendario', label: 'Calendario', icon: '📅' },
  { key: 'squadra', path: '/squadra', label: 'Squadra', icon: '👥' },
  { key: 'altro', path: '/altro', label: 'Altro', icon: '⋯' },
];

const WIDE_MIN = 700;

/** Percorso senza barra finale ('/squadra/' -> '/squadra'), '/' resta '/'. */
function normalize(p: string): string {
  return p.length > 1 ? p.replace(/\/+$/, '') : p;
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = normalize(usePathname());
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { session, membership } = useAuth();

  const active = SECTIONS.find((s) => s.path === pathname);
  if (!active || !session || !membership) return <>{children}</>;

  const wide = width >= WIDE_MIN;
  const go = (s: Section) => {
    if (s.path !== pathname) router.navigate(s.path as any);
  };

  if (wide) {
    return (
      <View style={styles.rowRoot}>
        <View style={[styles.rail, { paddingTop: Math.max(insets.top, 16) }]}>
          <View style={styles.railBrand}>
            <TeamLogo size={36} />
            <Text style={styles.railBrandText} numberOfLines={2}>{membership.orgName || 'TeamBoard'}</Text>
          </View>
          {SECTIONS.map((s) => {
            const on = s.key === active.key;
            return (
              <Pressable
                key={s.key}
                onPress={() => go(s)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[styles.railItem, on && styles.railItemOn]}
              >
                <Text style={styles.railIcon}>{s.icon}</Text>
                <Text style={[styles.railLabel, on && styles.railLabelOn]}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.content}>{children}</View>
      </View>
    );
  }

  return (
    <View style={styles.colRoot}>
      <View style={styles.content}>{children}</View>
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}>
        {SECTIONS.map((s) => {
          const on = s.key === active.key;
          return (
            <Pressable
              key={s.key}
              onPress={() => go(s)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={styles.barItem}
            >
              <Text style={[styles.barIcon, !on && styles.dim]}>{s.icon}</Text>
              <Text style={[styles.barLabel, on && styles.barLabelOn]}>{s.label}</Text>
              {on && <View style={styles.barDot} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const GREEN = '#1b7f3b';

const styles = StyleSheet.create({
  colRoot: { flex: 1, backgroundColor: '#f5f7fa' },
  rowRoot: { flex: 1, flexDirection: 'row', backgroundColor: '#f5f7fa' },
  content: { flex: 1, minWidth: 0 },

  bar: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 6,
  },
  barItem: { flex: 1, alignItems: 'center', paddingVertical: 4, gap: 2 },
  barIcon: { fontSize: 22 },
  dim: { opacity: 0.55 },
  barLabel: { fontSize: 11, fontWeight: '600', color: '#64748b' },
  barLabelOn: { color: GREEN, fontWeight: '800' },
  barDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: GREEN, marginTop: 1 },

  rail: {
    width: 200,
    backgroundColor: '#fff',
    borderRightWidth: 1,
    borderRightColor: '#e2e8f0',
    paddingHorizontal: 12,
    gap: 4,
  },
  railBrand: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingBottom: 18 },
  railBrandText: { flex: 1, fontSize: 16, fontWeight: '800', color: '#1a202c' },
  railItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 10 },
  railItemOn: { backgroundColor: '#e3f1e7' },
  railIcon: { fontSize: 20, width: 26, textAlign: 'center' },
  railLabel: { fontSize: 15, fontWeight: '600', color: '#475569' },
  railLabelOn: { color: GREEN, fontWeight: '800' },
});
