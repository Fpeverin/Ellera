// app/player/[id].tsx
import { Picker } from '@react-native-picker/picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { CalendarEvent, loadEvents } from '../data/events';
import { createPlayerInvite, loadPlayerInviteStatus } from '../data/invites';
import { removeMember } from '../data/staff';
import { computePlayerMatch, MatchInput, PlayerMatchStat, sumStats } from '../data/matchStats';
import { loadFinishedMatchInputs } from '../data/matchStatsLoader';
import { loadPlayerNotes, PlayerMatchNote, savePlayerNote } from '../data/playerNotes';
import { Player, Role } from '../data/players';
import {
  addAttachment as addAttachmentRemote,
  loadAttachments,
  loadInjuryTypes,
  loadPhotoMap,
  PlayerAttachment,
  removeAttachment as removeAttachmentRemote,
  setInjuryType as setInjuryTypeRemote,
  uploadPlayerPhoto,
} from '../data/playerMedia';
import {
  decidePlayerEdit,
  loadPlayerEditRequests,
  PlayerEditChanges,
  PlayerEditRequest,
  proposePlayerEdit,
} from '../data/playerEdits';
import { usePlayers } from '../hooks/usePlayers';
import DatePickerField from '../components/DatePickerField';
import PlayerMatchRow from '../components/player/PlayerMatchRow';
import PlayerSummaryHeader from '../components/player/PlayerSummaryHeader';

const ROLE_LABELS: Record<Role, string> = {
  PORTIERE: 'Portiere',
  DIFENSORE: 'Difensore',
  CENTROCAMPISTA: 'Centrocampista',
  ATTACCANTE: 'Attaccante',
};

function formatItalianDate(date: string): string {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function describeChanges(changes: PlayerEditChanges): string {
  const parts: string[] = [];
  if (changes.role) parts.push(`Ruolo: ${ROLE_LABELS[changes.role]}`);
  if (changes.dob) parts.push(`Data di nascita: ${formatItalianDate(changes.dob)}`);
  if (changes.height) parts.push(`Altezza: ${changes.height}cm`);
  if (changes.weight) parts.push(`Peso: ${changes.weight}kg`);
  return parts.join(' · ') || '—';
}
const LAST_TOUCH_KEY = 'app/lastUpdate/touch';

type TabKey = 'PARTITE' | 'INFORTUNI' | 'ALLEGATI';
type PresenceStatus = 'presente' | 'assente' | 'infortunato' | 'differenziato';

type InjuryRecord = {
  key: string;
  from: string;
  to: string;
  length: number;
  runs: { status: PresenceStatus; count: number }[];
};

type StoredInjuryTypeMap = Record<string, { type: string }>;

/** Età in anni compiuti da una data 'YYYY-MM-DD'. */
function ageFromDob(dob: string): number {
  const [y, m, d] = dob.split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age;
}

export default function PlayerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const { allPlayers, updatePlayer } = usePlayers();
  const base = allPlayers.find(p => p.id === id) as Player | undefined;
  const playerName = base?.name || '';
  const { membership } = useAuth();
  const isAdmin = membership?.role === 'admin';
  const readOnly = membership?.role === 'giocatore';
  const canEditDirectly = membership?.role === 'admin' || membership?.role === 'staff';
  const isOwnPlayer = membership?.role === 'giocatore' && membership.playerId === id;

  const [tab, setTab] = useState<TabKey>('PARTITE');

  // Dati anagrafici (ruolo/data di nascita/altezza/peso): Admin/Staff modificano diretto,
  // Giocatore propone solo per il proprio giocatore collegato.
  const [editRole, setEditRole] = useState<Role>('CENTROCAMPISTA');
  const [editDob, setEditDob] = useState<string | null>(null);
  const [editHeight, setEditHeight] = useState('');
  const [editWeight, setEditWeight] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [pendingEdit, setPendingEdit] = useState<PlayerEditRequest | null>(null);

  // Nome (solo Admin, modifica diretta — nessuna proposta): per correggere nome/cognome invertiti
  // in fase di inserimento, senza dover eliminare e ricreare il giocatore.
  const [editName, setEditName] = useState('');
  const [nameSaving, setNameSaving] = useState(false);

  useEffect(() => {
    if (!base) return;
    setEditRole(base.role);
    setEditDob(base.dob ?? null);
    setEditHeight(base.height ?? '');
    setEditWeight(base.weight ?? '');
    setEditName(base.name ?? '');
  }, [base?.id, base?.role, base?.dob, base?.height, base?.weight, base?.name]);

  const handleSaveName = async () => {
    if (!id) return;
    const trimmed = editName.trim().toUpperCase();
    if (!trimmed) {
      Alert.alert('Nome mancante', 'Il nome non può essere vuoto.');
      return;
    }
    setNameSaving(true);
    try {
      await updatePlayer(id, { name: trimmed });
      Alert.alert('Salvato', 'Nome aggiornato.');
    } catch {
      Alert.alert('Errore', 'Impossibile salvare il nome.');
    } finally {
      setNameSaving(false);
    }
  };

  const loadPendingEdit = async () => {
    if (!id || !(canEditDirectly || isOwnPlayer)) return;
    try {
      const list = await loadPlayerEditRequests(id);
      setPendingEdit(list.find((r) => r.status === 'pending') ?? null);
    } catch {}
  };

  useEffect(() => { loadPendingEdit(); }, [id, canEditDirectly, isOwnPlayer]);

  const handleSaveEdit = async () => {
    if (!id) return;
    if (!editHeight.trim() || !editWeight.trim() || !editDob) {
      Alert.alert('Dati mancanti', 'Compila ruolo, data di nascita, altezza e peso.');
      return;
    }
    const changes: PlayerEditChanges = {
      role: editRole,
      dob: editDob,
      height: editHeight.trim(),
      weight: editWeight.trim(),
    };
    setEditSaving(true);
    try {
      if (canEditDirectly) {
        await updatePlayer(id, changes);
        Alert.alert('Salvato', 'Dati aggiornati.');
      } else {
        await proposePlayerEdit(id, changes);
        await loadPendingEdit();
        Alert.alert('Proposta inviata', 'In attesa di conferma dello staff.');
      }
    } catch {
      Alert.alert('Errore', 'Impossibile salvare le modifiche.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleApproveEdit = async () => {
    if (!pendingEdit || !id) return;
    try {
      await updatePlayer(id, pendingEdit.changes);
      await decidePlayerEdit(pendingEdit.id, 'approved');
      setPendingEdit(null);
    } catch {
      Alert.alert('Errore', 'Impossibile confermare la modifica.');
    }
  };

  const handleRejectEdit = async () => {
    if (!pendingEdit) return;
    try {
      await decidePlayerEdit(pendingEdit.id, 'rejected');
      setPendingEdit(null);
    } catch {
      Alert.alert('Errore', 'Impossibile rifiutare la modifica.');
    }
  };

  // Codice di accesso (solo admin): collega questo giocatore a un account.
  const [inviteStatus, setInviteStatus] = useState<{
    pendingCode: string | null;
    claimedEmail: string | null;
    claimedUserId: string | null;
  } | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);

  const loadInviteStatus = async () => {
    if (!isAdmin || !membership?.orgId || !id) return;
    try {
      setInviteStatus(await loadPlayerInviteStatus(membership.orgId, id));
    } catch {}
  };

  useEffect(() => { loadInviteStatus(); }, [isAdmin, membership?.orgId, id]);

  const handleGenerateInvite = async () => {
    if (!membership?.orgId || !id) return;
    setInviteBusy(true);
    try {
      const code = await createPlayerInvite(membership.orgId, id);
      setInviteStatus({ pendingCode: code, claimedEmail: null, claimedUserId: null });
    } catch (e) {
      Alert.alert('Errore', 'Impossibile generare il codice.');
    } finally {
      setInviteBusy(false);
    }
  };

  const handleShareInvite = async () => {
    if (!inviteStatus?.pendingCode) return;
    try {
      await Share.share({
        message: `Codice personale per collegarti come "${playerName}" su TeamBoard (squadra "${membership?.orgName}"): ${inviteStatus.pendingCode}`,
      });
    } catch {}
  };

  const handleUnlinkAccount = () => {
    if (!inviteStatus?.claimedUserId || !membership?.orgId) return;
    const userId = inviteStatus.claimedUserId;
    const orgId = membership.orgId;
    Alert.alert(
      'Scollegare l\'account?',
      `L'account ${inviteStatus.claimedEmail} uscirà dalla squadra e non sarà più collegato a ${playerName}. Potrai generare un nuovo codice di accesso in seguito. L'account in sé non viene cancellato (per farlo serve la dashboard Supabase).`,
      [
        { text: 'Annulla', style: 'cancel' },
        {
          text: 'Scollega',
          style: 'destructive',
          onPress: async () => {
            setInviteBusy(true);
            try {
              await removeMember(orgId, userId);
              setInviteStatus({ pendingCode: null, claimedEmail: null, claimedUserId: null });
            } catch {
              Alert.alert('Errore', "Impossibile scollegare l'account.");
            } finally {
              setInviteBusy(false);
            }
          },
        },
      ]
    );
  };

  const [photo, setPhoto] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<PlayerAttachment[]>([]);

  // Partite del giocatore: stesso calcolo di Statistiche squadra (app/data/matchStats.ts).
  const [matchInputs, setMatchInputs] = useState<MatchInput[]>([]);
  const [matchesLoaded, setMatchesLoaded] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  // Voto e nota del mister: SOLO Staff/Admin (blocco anche nel database).
  const canSeeNotes = membership?.role === 'admin' || membership?.role === 'staff';
  const [notes, setNotes] = useState<Record<string, PlayerMatchNote>>({});

  const stats = useMemo<PlayerMatchStat[]>(() => {
    if (!base) return [];
    return matchInputs
      .map((input) => computePlayerMatch(input, base))
      .sort((a, b) => `${b.date} ${b.time || ''}`.localeCompare(`${a.date} ${a.time || ''}`)); // dalla piu' recente
  }, [matchInputs, base]);

  const competitions = useMemo(
    () => Array.from(new Set(stats.map((s) => s.competition))).sort((a, b) => a.localeCompare(b)),
    [stats],
  );
  const [compFilter, setCompFilter] = useState<string>('__ALL__');
  const filteredStats = useMemo(
    () => (compFilter === '__ALL__' ? stats : stats.filter((s) => s.competition === compFilter)),
    [stats, compFilter],
  );
  const totals = useMemo(() => sumStats(filteredStats), [filteredStats]);

  const [trainings, setTrainings] = useState<{ date: string; status?: PresenceStatus }[]>([]);

  const [injuryRecords, setInjuryRecords] = useState<InjuryRecord[]>([]);
  const [injuryTypesMap, setInjuryTypesMap] = useState<StoredInjuryTypeMap>({});

  useEffect(() => {
    navigation.setOptions({ title: base?.name ?? 'Giocatore' });
  }, [navigation, base?.name]);

  // FOTO, ALLEGATI, TIPI INFORTUNIO
  useEffect(() => {
    (async () => {
      if (!id) return;
      try {
        const [photoMap, atts, injTypes] = await Promise.all([
          loadPhotoMap(),
          loadAttachments(id),
          loadInjuryTypes(id),
        ]);
        if (photoMap[id]) setPhoto(photoMap[id]);
        setAttachments(atts);
        setInjuryTypesMap(injTypes);
      } catch (e) {
        console.warn('Errore caricamento dati giocatore', e);
      }
    })();
  }, [id]);

  
  const [lastTouch, setLastTouch] = useState<string>('0');
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const v = (await AsyncStorage.getItem(LAST_TOUCH_KEY)) || '0';
        if (alive) setLastTouch(v);
      } catch {}
    };
    tick();
    const id = setInterval(tick, 1500);
    return () => { alive = false; clearInterval(id); };
  }, []);
// === PARTITE: stesso calcolo di Statistiche squadra (copia salvata + formazione) ===
  useEffect(() => {
    (async () => {
      try {
        setMatchInputs(await loadFinishedMatchInputs());
      } catch (e) {
        console.warn('Errore caricamento partite giocatore', e);
        setMatchInputs([]);
      } finally {
        setMatchesLoaded(true);
      }
    })();
  }, [id, lastTouch]);

  // Voti e note del mister: solo per Staff/Admin (il database non li darebbe a un Giocatore).
  useEffect(() => {
    if (!id || !canSeeNotes) { setNotes({}); return; }
    loadPlayerNotes(id).then(setNotes).catch((e) => console.warn('Note giocatore non caricate', e));
  }, [id, canSeeNotes]);

  const handleSaveNote = async (n: PlayerMatchNote) => {
    await savePlayerNote(n);
    setNotes((prev) => {
      const next = { ...prev };
      if (n.rating == null && n.note === '') delete next[n.eventId];
      else next[n.eventId] = n;
      return next;
    });
  };

  // === ALLENAMENTI + STRISCE INFORTUNI AUTO ===
  useEffect(() => {
    (async () => {
      try {
        const list: CalendarEvent[] = await loadEvents();
        const allenamenti = list
          .filter(ev => ev.type === 'ALLENAMENTO')
          .sort((a, b) => `${a.date} ${a.time || '00:00'}`.localeCompare(`${b.date} ${b.time || '00:00'}`));

        const normalized = allenamenti.map(ev => {
          const s = (ev as any).presenze?.[id!];
          let status: PresenceStatus | undefined;
          if (typeof s === 'boolean') status = s ? 'presente' : 'assente';
          else status = s as PresenceStatus | undefined;
          return { date: ev.date || 'N/D', status };
        });

        setTrainings(normalized);

        // Strisce consecutive infortunato/differenziato
        const recs: InjuryRecord[] = [];
        let current: { from: string; to: string; runs: { status: PresenceStatus; count: number }[] } | null = null;
        const pushCurrent = () => {
          if (!current) return;
          const length = current.runs.reduce((s, r) => s + r.count, 0);
          const key = `${current.from}_${current.to}`;
          recs.push({ key, from: current.from, to: current.to, length, runs: current.runs.slice() });
          current = null;
        };
        for (let i = 0; i < normalized.length; i++) {
          const { date, status } = normalized[i];
          const isInjLike = status === 'infortunato' || status === 'differenziato';
          if (isInjLike) {
            if (!current) current = { from: date, to: date, runs: [{ status, count: 1 }] };
            else {
              current.to = date;
              const lastRun = current.runs[current.runs.length - 1];
              if (lastRun.status === status) lastRun.count += 1; else current.runs.push({ status, count: 1 });
            }
          } else { if (current) pushCurrent(); }
        }
        if (current) pushCurrent();
        setInjuryRecords(recs);
      } catch (e) {
        console.warn('Errore calcolo allenamenti/infortuni', e);
        setTrainings([]);
        setInjuryRecords([]);
      }
    })();
  }, [id]);

  // quante strisce sono "attive" all’ultima data
  const activeInjuriesCount = useMemo(() => {
    if (injuryRecords.length === 0 || trainings.length === 0) return 0;
    const lastDate = trainings[trainings.length - 1]?.date;
    return injuryRecords.filter(r => r.to === lastDate).length;
  }, [injuryRecords, trainings]);

  // === FOTO / ALLEGATI / TIPI INFORTUNIO ===
  // Tutto avvolto in try/catch, e niente allowsEditing: il ritaglio apriva un editor che su alcuni
  // browser falliva in silenzio con foto HEIC (iPhone) — senza try/catch l'errore restava
  // invisibile, sembrava che l'icona non facesse nulla (bug reale confermato su
  // CompetitionTeamsModal.tsx, stesso identico pattern copiato qui).
  const pickPhoto = async () => {
    try {
      // Su web niente richiesta permessi prima del picker (vedi nota identica in
      // CompetitionTeamsModal.tsx): un "await" prima di launchImageLibraryAsync spezza il gesto
      // utente richiesto da alcuni browser (Safari su iPhone) per aprire il file picker.
      if (Platform.OS !== 'web') {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permessi', 'Serve il permesso per accedere alle foto.');
          return;
        }
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.9,
      });
      if (!res.canceled && res.assets?.length) savePhoto(res.assets[0].uri);
    } catch {
      Alert.alert('Errore', 'Impossibile aprire la selezione immagini.');
    }
  };
  const savePhoto = async (uri: string | null) => {
    if (!id || !uri) return;
    try {
      const publicUrl = await uploadPlayerPhoto(id, uri);
      setPhoto(publicUrl);
    } catch {
      Alert.alert('Errore', 'Impossibile salvare la foto.');
    }
  };
  const addAttachment = async () => {
    if (!id) return;
    const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    if (!res.canceled && res.assets?.length) {
      const file = res.assets[0];
      try {
        const newAtt = await addAttachmentRemote(id, file.uri, file.name ?? 'Senza nome');
        setAttachments((prev) => [...prev, newAtt]);
      } catch {
        Alert.alert('Errore', "Impossibile caricare l'allegato");
      }
    }
  };
  const removeAttachment = async (attachment: PlayerAttachment) => {
    setAttachments((prev) => prev.filter((a) => a.id !== attachment.id));
    await removeAttachmentRemote(attachment);
  };
  const openAttachment = async (uri: string) => {
    if (/^https?:\/\//i.test(uri)) await WebBrowser.openBrowserAsync(uri);
    else await Linking.openURL(uri);
  };

  const setInjuryType = async (key: string, type: string) => {
    if (!id) return;
    setInjuryTypesMap((prev) => ({ ...prev, [key]: { type } }));
    await setInjuryTypeRemote(id, key, type);
  };

  /* =============================== RENDER =============================== */
  if (!base) {
    return <View style={styles.center}><Text style={styles.emptyText}>Giocatore non trovato</Text></View>;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }} edges={['top','bottom']}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }}>
        <PlayerSummaryHeader
          name={base.name}
          subtitle={`${ROLE_LABELS[base.role]} · ${base.dob ? `${ageFromDob(base.dob)} anni` : base.year}`}
          photo={photo}
          bodyLine={[base.height ? `${base.height} cm` : '', base.weight ? `${base.weight} kg` : ''].filter(Boolean).join(' · ')}
          totals={totals}
          isGoalkeeper={base.role === 'PORTIERE'}
          activeInjuries={activeInjuriesCount}
          canEdit={canEditDirectly || isOwnPlayer}
          editOpen={editOpen}
          onEdit={() => setEditOpen((v) => !v)}
        />

        {/* SCHEDE */}
        <View style={styles.tabContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16 }}>
            <View style={styles.tabRow}>
              {(['PARTITE', 'INFORTUNI', 'ALLEGATI'] as TabKey[]).map(k => (
                <Pressable key={k} style={[styles.tabBtn, tab === k && styles.tabBtnActive]} onPress={() => setTab(k)}>
                  <Text style={[styles.tabText, tab === k && styles.tabTextActive]}>
                    {k === 'PARTITE' ? 'Partite' : k === 'INFORTUNI' ? 'Infortuni' : 'Allegati'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </View>

        {/* ====== PANNELLO MODIFICA (dietro il pulsante Modifica) ====== */}
        {editOpen && (
        <>
          {!readOnly && (
            <View style={[styles.tabContent, { paddingBottom: 0 }]}>
              <View style={styles.editCard}>
                <Text style={styles.editCardTitle}>Foto</Text>
                <Pressable style={[styles.actionBtn, { alignSelf: 'flex-start', marginTop: 8 }]} onPress={pickPhoto}>
                  <Text style={styles.actionText}>{photo ? 'Cambia foto' : 'Aggiungi foto'}</Text>
                </Pressable>
              </View>
            </View>
          )}
        {/* ====== NOME (solo Admin, modifica diretta) ====== */}
        {isAdmin && (
          <View style={[styles.tabContent, { paddingBottom: 0 }]}>
            <View style={styles.editCard}>
              <Text style={styles.editCardTitle}>Nome</Text>
              <TextInput style={styles.formInput} value={editName} onChangeText={setEditName} autoCapitalize="characters" />
              <Pressable
                style={[styles.actionBtn, { marginTop: 12, alignSelf: 'flex-start' }]}
                onPress={handleSaveName}
                disabled={nameSaving}
              >
                <Text style={styles.actionText}>{nameSaving ? 'Salvataggio…' : 'Salva nome'}</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* ====== DATI ANAGRAFICI (Admin/Staff diretto, Giocatore solo il proprio - proposta) ====== */}
        {(canEditDirectly || isOwnPlayer) && (
          <View style={[styles.tabContent, { paddingBottom: 0 }]}>
            <View style={styles.editCard}>
              <Text style={styles.editCardTitle}>Dati anagrafici</Text>

              {pendingEdit && canEditDirectly && (
                <View style={styles.pendingEditBox}>
                  <Text style={styles.pendingEditText}>
                    Modifica proposta in attesa: {describeChanges(pendingEdit.changes)}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <Pressable style={[styles.actionBtn, { backgroundColor: '#1b7f3b' }]} onPress={handleApproveEdit}>
                      <Text style={styles.actionText}>Conferma</Text>
                    </Pressable>
                    <Pressable style={[styles.actionBtn, { backgroundColor: '#9ca3af' }]} onPress={handleRejectEdit}>
                      <Text style={styles.actionText}>Rifiuta</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {pendingEdit && isOwnPlayer && !canEditDirectly && (
                <View style={styles.pendingEditBox}>
                  <Text style={styles.pendingEditText}>
                    Hai una modifica in attesa di conferma dello staff: {describeChanges(pendingEdit.changes)}
                  </Text>
                </View>
              )}

              {(canEditDirectly || (isOwnPlayer && !pendingEdit)) && (
                <>
                  <Text style={styles.formLabel}>Ruolo</Text>
                  <View style={styles.pickerWrap}>
                    <Picker selectedValue={editRole} onValueChange={(v) => setEditRole(v as Role)}>
                      <Picker.Item label="Portiere" value="PORTIERE" />
                      <Picker.Item label="Difensore" value="DIFENSORE" />
                      <Picker.Item label="Centrocampista" value="CENTROCAMPISTA" />
                      <Picker.Item label="Attaccante" value="ATTACCANTE" />
                    </Picker>
                  </View>

                  <DatePickerField
                    label="Data di nascita"
                    value={editDob}
                    onChange={setEditDob}
                    minDate="1950-01-01"
                    maxDate={todayStr()}
                  />

                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.formLabel}>Altezza (cm)</Text>
                      <TextInput style={styles.formInput} value={editHeight} onChangeText={setEditHeight} keyboardType="numeric" maxLength={3} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.formLabel}>Peso (kg)</Text>
                      <TextInput style={styles.formInput} value={editWeight} onChangeText={setEditWeight} keyboardType="numeric" maxLength={3} />
                    </View>
                  </View>

                  <Pressable
                    style={[styles.actionBtn, { marginTop: 12, alignSelf: 'flex-start' }]}
                    onPress={handleSaveEdit}
                    disabled={editSaving}
                  >
                    <Text style={styles.actionText}>
                      {editSaving ? 'Salvataggio…' : canEditDirectly ? 'Salva modifiche' : 'Proponi modifica'}
                    </Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        )}

        {/* ====== ACCESSO ALL'APP (solo admin) ====== */}
        {isAdmin && (
          <View style={[styles.tabContent, { paddingBottom: 0 }]}>
            <View style={styles.inviteCard}>
              {inviteStatus?.claimedEmail ? (
                <>
                  <Text style={styles.inviteText}>
                    ✅ Collegato all'account <Text style={{ fontWeight: '800' }}>{inviteStatus.claimedEmail}</Text>
                  </Text>
                  <Pressable
                    style={[styles.actionBtn, { backgroundColor: '#dc2626', marginTop: 8 }]}
                    onPress={handleUnlinkAccount}
                    disabled={inviteBusy}
                  >
                    <Text style={styles.actionText}>{inviteBusy ? 'Attendere…' : '🔓 Scollega account'}</Text>
                  </Pressable>
                </>
              ) : inviteStatus?.pendingCode ? (
                <>
                  <Text style={styles.inviteText}>Codice di accesso per {playerName}:</Text>
                  <Text style={styles.inviteCode}>{inviteStatus.pendingCode}</Text>
                  <Pressable style={styles.actionBtn} onPress={handleShareInvite}>
                    <Text style={styles.actionText}>Condividi</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable style={styles.actionBtn} onPress={handleGenerateInvite} disabled={inviteBusy}>
                  <Text style={styles.actionText}>{inviteBusy ? 'Generazione…' : 'Genera codice di accesso'}</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}

        </>
        )}

        {/* ====== PARTITE ====== */}
        {tab === 'PARTITE' && (
          <View style={styles.tabContent}>
            {/* Filtro competizione (solo se ce n'e' piu' di una) */}
            {competitions.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                <View style={styles.filterChipsRow}>
                  <Pressable style={[styles.chip, compFilter === '__ALL__' && styles.chipActive]} onPress={() => setCompFilter('__ALL__')}>
                    <Text style={[styles.chipText, compFilter === '__ALL__' && styles.chipTextActive]}>Tutte</Text>
                  </Pressable>
                  {competitions.map(c => (
                    <Pressable key={c} style={[styles.chip, compFilter === c && styles.chipActive]} onPress={() => setCompFilter(c)}>
                      <Text style={[styles.chipText, compFilter === c && styles.chipTextActive]} numberOfLines={1}>{c}</Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
            )}

            {!matchesLoaded ? (
              <Text style={styles.emptyText}>Caricamento partite…</Text>
            ) : filteredStats.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyIcon}>🏟️</Text>
                <Text style={styles.emptyTitle}>Nessuna partita {compFilter === '__ALL__' ? 'registrata' : `per “${compFilter}”`}</Text>
                <Text style={styles.emptyText}>Quando concludi le partite in “Live”, appariranno qui.</Text>
              </View>
            ) : (
              <View style={styles.matchesList}>
                {filteredStats.map(st => (
                  <PlayerMatchRow
                    key={st.eventId}
                    stat={st}
                    playerId={base.id}
                    note={notes[st.eventId]}
                    canSeeNotes={canSeeNotes}
                    onSaveNote={handleSaveNote}
                  />
                ))}
              </View>
            )}
          </View>
        )}

        {/* ====== INFORTUNI AUTO ====== */}
        {tab === 'INFORTUNI' && (
          <View style={styles.tabContent}>
            <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>🩹 Storico Infortuni (auto)</Text></View>
            {injuryRecords.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyIcon}>💪</Text>
                <Text style={styles.emptyTitle}>Nessuna striscia di infortunio</Text>
                <Text style={styles.emptyText}>Le strisce vengono create automaticamente quando il giocatore risulta "infortunato" o "differenziato" in allenamenti consecutivi.</Text>
              </View>
            ) : (
              <View style={styles.injuriesList}>
                {injuryRecords.slice().sort((a, b) => b.from.localeCompare(a.from)).map(rec => {
                  const comp = rec.runs.map(r => `${r.count}× ${r.status}`).join(', ');
                  const currentType = injuryTypesMap[rec.key]?.type ?? '';
                  const active = trainings.length > 0 && rec.to === trainings[trainings.length - 1]?.date;
                  return (
                    <View key={rec.key} style={[styles.injuryCard, active && styles.activeInjury]}>
                      <View style={styles.injuryHeader}>
                        <Text style={styles.injuryType}>{currentType?.trim() ? currentType : '— Tipologia non specificata —'}</Text>
                        {active && (<View style={styles.activeBadge}><Text style={styles.activeBadgeText}>ATTIVO</Text></View>)}
                      </View>
                      <Text style={styles.injuryDate}>📅 {rec.from} → {rec.to}</Text>
                      <Text style={styles.injuryNote}>Striscia: {comp}</Text>
                      {!readOnly && (
                        <View style={{ marginTop: 10 }}>
                          <Text style={styles.formLabel}>Tipologia (libera)</Text>
                          <TextInput value={currentType} onChangeText={(txt) => setInjuryType(rec.key, txt)} placeholder="Es. Distrazione flessore, distorsione caviglia" style={styles.formInput} />
                          <Text style={styles.hintText}>Questo testo è solo descrittivo e viene salvato per questa striscia ({rec.from} → {rec.to}).</Text>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* ====== ALLEGATI ====== */}
        {tab === 'ALLEGATI' && (
          <View style={styles.tabContent}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>📎 Allegati</Text>
              {!readOnly && (
                <Pressable style={styles.addButton} onPress={addAttachment}><Text style={styles.addButtonText}>+ Aggiungi</Text></Pressable>
              )}
            </View>
            {attachments.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyIcon}>📁</Text>
                <Text style={styles.emptyTitle}>Nessun allegato</Text>
                <Text style={styles.emptyText}>Aggiungi documenti, certificati o altri file</Text>
              </View>
            ) : (
              <View style={styles.attachmentsList}>
                {attachments.map((item) => (
                  <Pressable key={item.id} style={styles.attachmentCard} onPress={() => openAttachment(item.uri)}>
                    <Text style={styles.attachmentIcon}>📄</Text>
                    <View style={styles.attachmentInfo}>
                      <Text style={styles.attachmentName} numberOfLines={1}>{item.name}</Text>
                      <Text style={styles.attachmentPath} numberOfLines={1}>{item.uri}</Text>
                    </View>
                    <Pressable
                      style={[styles.removeAttachmentBtn, readOnly && { opacity: 0 }]}
                      onPress={() => removeAttachment(item)}
                      disabled={readOnly}
                    >
                      <Text style={styles.removeAttachmentText}>🗑️</Text>
                    </Pressable>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/* =============================== STILI =============================== */
const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 16, color: '#64748b' },

  tabContainer: { marginTop: 8 },
  tabRow: { flexDirection: 'row', gap: 8 },
  tabBtn: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 16,
    borderRadius: 20, backgroundColor: '#e2e8f0', minWidth: 110, justifyContent: 'center',
  },
  tabBtnActive: { backgroundColor: '#1b7f3b' },
  tabText: { fontSize: 14, fontWeight: '800', color: '#475569' },
  tabTextActive: { color: 'white' },

  tabContent: { padding: 16 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sectionTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e293b' },
  addButton: { backgroundColor: '#1b7f3b', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  addButtonText: { color: 'white', fontWeight: '600', fontSize: 14 },

  /* filtro competizione */
  filterChipsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: '#e2e8f0', borderWidth: 1, borderColor: '#cbd5e1' },
  chipActive: { backgroundColor: '#1b7f3b', borderColor: '#166534' },
  chipText: { fontSize: 12, fontWeight: '800', color: '#334155' },
  chipTextActive: { color: 'white' },

  matchesList: { backgroundColor: '#fff', borderRadius: 12, paddingVertical: 6, borderWidth: 1, borderColor: '#e5e7eb' },

  // Allenamenti
  statsSection: { marginBottom: 16 },
  statsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  trendCard: {
    backgroundColor: '#fff', padding: 16, borderRadius: 12, marginBottom: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1,
  },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: '#374151', marginBottom: 8 },
  trendRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  trendDot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  trendPresent: { backgroundColor: '#dcfce7' },
  trendAbsent: { backgroundColor: '#fee2e2' },
  trendInj: { backgroundColor: '#fef3c7' },
  trendDiff: { backgroundColor: '#f3e8ff' },
  trendUnknown: { backgroundColor: '#e2e8f0' },
  trendIcon: { fontSize: 16, fontWeight: 'bold' },
  noDataText: { fontSize: 14, color: '#64748b', fontStyle: 'italic' },

  monthlyCard: {
    backgroundColor: '#fff', padding: 16, borderRadius: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1,
  },
  monthRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  monthLabel: { fontSize: 14, color: '#374151', fontWeight: '500', width: 92 },
  monthStats: { flexDirection: 'row', alignItems: 'center', minWidth: 80 },
  monthValue: { fontSize: 14, fontWeight: 'bold', color: '#1e293b', marginRight: 4 },
  monthPercent: { fontSize: 12, color: '#64748b' },
  monthBadges: { flexDirection: 'row', gap: 6, marginLeft: 'auto' },
  badge: { fontSize: 12, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  badgeInj: { backgroundColor: '#fef3c7', color: '#92400e' },
  badgeDiff: { backgroundColor: '#f3e8ff', color: '#6d28d9' },
  badgeAbs: { backgroundColor: '#fee2e2', color: '#991b1b' },

  // Infortuni
  injuriesList: { gap: 12 },
  injuryCard: {
    backgroundColor: '#fff', padding: 16, borderRadius: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1,
  },
  activeInjury: { borderLeftWidth: 4, borderLeftColor: '#dc2626' },
  injuryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  injuryType: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', flex: 1 },
  activeBadge: { backgroundColor: '#fee2e2', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  activeBadgeText: { fontSize: 10, fontWeight: 'bold', color: '#dc2626' },
  injuryDate: { fontSize: 14, color: '#64748b', marginBottom: 4 },
  injuryNote: { fontSize: 14, color: '#64748b' },

  formLabel: { fontWeight: '700', marginBottom: 6, marginTop: 8, color: '#1e293b' },
  formInput: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: 'white' },
  hintText: { fontSize: 12, color: '#64748b', marginTop: 6, fontStyle: 'italic' },

  // Foto & Allegati
  actionBtn: { backgroundColor: '#1b7f3b', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  actionText: { color: 'white', fontWeight: '800' },
  inviteCard: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 4,
    borderWidth: 1, borderColor: '#e5e7eb', gap: 8, alignItems: 'flex-start',
  },
  inviteText: { fontSize: 14, color: '#374151' },
  inviteCode: { fontSize: 24, fontWeight: '900', letterSpacing: 2, color: '#1b7f3b' },

  editCard: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 4,
    borderWidth: 1, borderColor: '#e5e7eb',
  },
  editCardTitle: { fontSize: 16, fontWeight: '800', color: '#1e293b', marginBottom: 4 },
  pickerWrap: {
    backgroundColor: '#f9fafb', borderRadius: 8, borderWidth: 1, borderColor: '#d1d5db', overflow: 'hidden',
  },
  pendingEditBox: {
    backgroundColor: '#fef3c7', borderRadius: 10, padding: 12, marginTop: 8, marginBottom: 4,
  },
  pendingEditText: { fontSize: 13, color: '#92400e', fontWeight: '600' },

  emptyState: { alignItems: 'center', paddingVertical: 20 },
  emptyIcon: { fontSize: 26 },
  emptyTitle: { fontWeight: '900', marginTop: 6, color: '#0f172a' },

  attachmentsList: { gap: 8 },
  attachmentCard: {
    backgroundColor: '#fff', padding: 12, borderRadius: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1,
    flexDirection: 'row', gap: 10, alignItems: 'center',
  },
  attachmentIcon: { fontSize: 22 },
  attachmentInfo: { flex: 1 },
  attachmentName: { fontWeight: '800', color: '#0f172a' },
  attachmentPath: { color: '#6b7280', marginTop: 2, fontSize: 12 },
  removeAttachmentBtn: { paddingHorizontal: 6, paddingVertical: 4, borderRadius: 8, backgroundColor: '#fee2e2' },
  removeAttachmentText: { fontSize: 16 },
});