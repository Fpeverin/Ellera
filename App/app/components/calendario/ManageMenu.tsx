// app/components/calendario/ManageMenu.tsx
//
// Menu «Gestisci» del Calendario (2026-12-21, Blocco 2b): raccoglie le azioni di gestione (settimana
// ideale, Excel, regole, eliminazioni) in un foglio a comparsa invece di tenerle tutte in fila sopra
// l'elenco. Le azioni distruttive stanno in fondo, in rosso, e aprono comunque la loro conferma.
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type ManageItem = {
  icon: string;
  label: string;
  hint?: string;
  danger?: boolean;
  onPress: () => void;
};

type Props = {
  visible: boolean;
  title?: string;
  items: ManageItem[];
  onClose: () => void;
};

export default function ManageMenu({ visible, title = 'Gestisci', items, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const normal = items.filter((i) => !i.danger);
  const danger = items.filter((i) => i.danger);

  const renderItem = (item: ManageItem) => (
    <Pressable
      key={item.label}
      style={styles.row}
      accessibilityRole="button"
      onPress={() => {
        onClose();
        item.onPress();
      }}
    >
      <Text style={styles.icon}>{item.icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={[styles.label, item.danger && styles.labelDanger]}>{item.label}</Text>
        {!!item.hint && <Text style={styles.hint}>{item.hint}</Text>}
      </View>
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]} onPress={() => {}}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          <ScrollView keyboardShouldPersistTaps="handled">
            {normal.map(renderItem)}
            {danger.length > 0 && <View style={styles.sep} />}
            {danger.map(renderItem)}
          </ScrollView>
          <Pressable style={styles.cancel} onPress={onClose}>
            <Text style={styles.cancelText}>Chiudi</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%', maxWidth: 560, maxHeight: '80%', backgroundColor: '#fff',
    borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 16, paddingTop: 10,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#d1d5db', marginBottom: 10 },
  title: { fontSize: 17, fontWeight: '800', color: '#1a202c', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  icon: { fontSize: 20, width: 28, textAlign: 'center' },
  label: { fontSize: 15, fontWeight: '700', color: '#1a202c' },
  labelDanger: { color: '#b91c1c' },
  hint: { fontSize: 12, color: '#64748b', marginTop: 2 },
  sep: { height: 10 },
  cancel: { alignItems: 'center', paddingVertical: 14, marginTop: 4 },
  cancelText: { fontSize: 15, fontWeight: '700', color: '#64748b' },
});
