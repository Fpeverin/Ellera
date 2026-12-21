// app/index.tsx  — sezione "Oggi" della barra di navigazione
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from './context/AuthContext';
import { CalendarEvent, isHomeEvent, loadEvents } from './data/events';
import { opponentLogoUrlFromPath } from './data/organization';
import { registerPushTokenForCurrentUser } from './data/pushNotify';
import MonthCalendarGrid from './components/MonthCalendarGrid';
import TeamLogo from './components/TeamLogo';
import { InjuriesCard, ToCheckCard } from './components/home/StaffPanels';
import { loadAllInjuryTypes } from './data/playerMedia';
import { loadStaffSummary, StaffSummary } from './data/staffSummary';
import { usePlayers } from './hooks/usePlayers';
import { activeInjuriesForPlayers } from './utils/injuries';
import { buildCompetitionColorMap, eventColor, eventFullLabel, eventIcon } from './utils/eventDisplay';
import { scheduleEventReminders } from './utils/eventReminders';

/* ------------------ Helpers date in fuso locale (no UTC) ------------------ */
function pad2(n: number) {
  return String(n).padStart(2, '0');
}
function fmtYMDLocal(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function parseYMDTimeLocal(ymd: string, hhmm = '00:00') {
  const [y, m, day] = ymd.split('-').map(Number);
  const [hh, mm] = (hhmm || '00:00').split(':').map(Number);
  return new Date(y, (m ?? 1) - 1, day ?? 1, hh ?? 0, mm ?? 0, 0, 0);
}

const WEEKDAYS = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

/** «Domenica 27 dicembre». */
function longDate(ymd: string): string {
  const d = parseYMDTimeLocal(ymd);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** «tra 6 giorni», «domani», «oggi». */
function relativeDay(ymd: string, todayStr: string): string {
  const diff = Math.round((parseYMDTimeLocal(ymd).getTime() - parseYMDTimeLocal(todayStr).getTime()) / 86400000);
  if (diff <= 0) return 'oggi';
  if (diff === 1) return 'domani';
  return `tra ${diff} giorni`;
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'Amministratore',
  staff: 'Staff',
  giocatore: 'Giocatore',
};

export default function Oggi() {
  const router = useRouter();
  const { membership } = useAuth();

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const isStaff = membership?.role === 'admin' || membership?.role === 'staff';
  const { players, allPlayers } = usePlayers();
  const [staffSummary, setStaffSummary] = useState<StaffSummary | null>(null);
  const [injuryTypes, setInjuryTypes] = useState<Record<string, string>>({});

  // Infortuni attivi: derivati dalle presenze agli allenamenti (stessa regola della scheda giocatore).
  const injuries = useMemo(() => {
    if (!isStaff) return [];
    const trainings = events
      .filter((ev) => ev.type === 'ALLENAMENTO')
      .map((ev) => ({ date: ev.date, time: ev.time, presenze: (ev as any).presenze as Record<string, unknown> | undefined }));
    return activeInjuriesForPlayers(trainings, players.map((p) => ({ id: p.id, name: p.name })));
  }, [events, players, isStaff]);

  // Etichette per il riquadro «Da controllare»: partita (id -> «Ellera - Avversario») e giocatore (id -> nome).
  const eventLabels = useMemo(() => {
    const map: Record<string, string> = {};
    for (const ev of events) map[String(ev.id)] = eventFullLabel(ev);
    return map;
  }, [events]);
  const playerNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of allPlayers) map[p.id] = p.name;
    return map;
  }, [allPlayers]);

  const refreshEvents = async () => {
    const list = await loadEvents();
    list.sort(
      (a, b) =>
        parseYMDTimeLocal(a.date, a.time || '00:00').getTime() -
        parseYMDTimeLocal(b.date, b.time || '00:00').getTime(),
    );
    setEvents(list);
    if (isStaff) {
      loadStaffSummary().then(setStaffSummary).catch((e) => console.warn('Riepilogo staff non disponibile', e));
      loadAllInjuryTypes().then(setInjuryTypes).catch((e) => console.warn('Tipologie infortuni non disponibili', e));
    }
    // Promemoria push (locali, solo giocatori): un avviso alle 09:00 del
    // giorno stesso per ogni allenamento/partita in calendario.
    if (membership?.role === 'giocatore') {
      scheduleEventReminders(list).catch((e) => console.error('Errore pianificazione promemoria', e));
    }
  };

  useFocusEffect(
    useCallback(() => {
      refreshEvents();
    }, []),
  );

  // Registra il push token del dispositivo per questo account (tutti i ruoli) — una volta per sessione.
  useEffect(() => {
    if (membership?.orgId) {
      registerPushTokenForCurrentUser(membership.orgId);
    }
  }, [membership?.orgId]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      const arr = map.get(ev.date) ?? [];
      arr.push(ev);
      map.set(ev.date, arr);
    }
    return map;
  }, [events]);

  const todayStr = fmtYMDLocal(new Date());
  const tomorrowStr = fmtYMDLocal(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const todayEvents = useMemo(() => eventsByDate.get(todayStr) ?? [], [eventsByDate, todayStr]);
  const tomorrowEvents = useMemo(() => eventsByDate.get(tomorrowStr) ?? [], [eventsByDate, tomorrowStr]);
  const competitionColorMap = useMemo(() => buildCompetitionColorMap(events), [events]);

  // Prossima partita: la prima non ancora giocata (oggi compreso).
  const nextMatch = useMemo(
    () => events.find((e) => e.type === 'PARTITA' && e.date >= todayStr && e.status !== 'FINISHED' && e.status !== 'FINITA'),
    [events, todayStr],
  );

  const goToEvent = (ev: CalendarEvent) => {
    router.push(ev.type === 'PARTITA' ? `/eventi/partita/${ev.id}` : `/eventi/allenamento/${ev.id}`);
  };

  const renderDayBlock = (label: string, list: CalendarEvent[]) => (
    <View style={styles.dayBlock}>
      <Text style={styles.dayBlockLabel}>{label}</Text>
      {list.length === 0 ? (
        <Text style={styles.dayBlockEmpty}>Nessun impegno</Text>
      ) : (
        list.map((ev) => (
          <Pressable key={ev.id} style={styles.dayBlockRow} onPress={() => goToEvent(ev)}>
            <View style={[styles.dayBlockDot, { backgroundColor: eventColor(ev, competitionColorMap) }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.dayBlockTitle} numberOfLines={2}>
                {eventIcon(ev)} {eventFullLabel(ev)}
              </Text>
              <Text style={styles.dayBlockDetails}>
                {ev.time || '--:--'}
                {ev.location ? ` · ${ev.location}` : ''}
              </Text>
            </View>
          </Pressable>
        ))
      )}
    </View>
  );

  const renderNextMatch = (ev: CalendarEvent) => {
    const home = isHomeEvent(ev);
    const opp = ev.opponent || 'Avversario';
    const logo = ev.opponentLogoPath ? opponentLogoUrlFromPath(ev.opponentLogoPath) : null;
    const competition = ev.competition as string | undefined;
    const giornata = ev.giornata as string | undefined;
    const compLine = [competition, giornata ? `${giornata}ª giornata` : null].filter(Boolean).join(' · ');
    const color = eventColor(ev, competitionColorMap);
    return (
      <Pressable style={[styles.nextCard, { borderLeftColor: color }]} onPress={() => goToEvent(ev)} accessibilityRole="button">
        <View style={styles.nextTop}>
          <Text style={styles.nextKicker}>Prossima partita · {relativeDay(ev.date, todayStr)}</Text>
          <View style={[styles.haPill, { backgroundColor: home ? '#e3f1e7' : '#e8eefb' }]}>
            <Text style={[styles.haPillText, { color: home ? '#166534' : '#1d4ed8' }]}>{home ? 'Casa' : 'Trasferta'}</Text>
          </View>
        </View>
        <View style={styles.nextMain}>
          {logo ? <Image source={{ uri: logo }} style={styles.nextLogo} resizeMode="contain" /> : <View style={styles.nextLogoPh}><Text style={{ fontSize: 22 }}>⚽</Text></View>}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.nextTitle} numberOfLines={2}>{home ? `Ellera - ${opp}` : `${opp} - Ellera`}</Text>
            <Text style={styles.nextWhen}>{longDate(ev.date)} · {ev.time || '--:--'}</Text>
            {!!ev.location && <Text style={styles.nextMeta} numberOfLines={1}>📍 {ev.location}</Text>}
            {!!compLine && <Text style={[styles.nextMeta, { color }]} numberOfLines={1}>{compLine}</Text>}
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.column}>
          <View style={styles.header}>
            <TeamLogo size={40} style={{ marginRight: 10 }} />
            <View style={{ flexShrink: 1 }}>
              <Text style={styles.title} numberOfLines={1}>{membership?.orgName || 'TeamBoard'}</Text>
              {membership && membership.role !== 'admin' && (
                <Text style={styles.subtitleName}>
                  {membership.displayName ? `${membership.displayName} · ` : ''}
                  {ROLE_LABELS[membership.role] ?? membership.role}
                </Text>
              )}
            </View>
          </View>

          {nextMatch ? (
            renderNextMatch(nextMatch)
          ) : (
            <View style={styles.nextEmpty}>
              <Text style={styles.nextEmptyText}>Nessuna partita in programma.</Text>
            </View>
          )}

          {isStaff && (
            <>
              <Text style={styles.sectionTitle}>Da controllare</Text>
              <ToCheckCard summary={staffSummary} eventLabels={eventLabels} playerNames={playerNames} />
              <Text style={styles.sectionTitle}>Infortuni</Text>
              <InjuriesCard injuries={injuries} injuryTypes={injuryTypes} />
            </>
          )}

          <Text style={styles.sectionTitle}>Oggi e domani</Text>
          <View style={styles.todayTomorrowCard}>
            {renderDayBlock('Oggi', todayEvents)}
            <View style={styles.daySeparator} />
            {renderDayBlock('Domani', tomorrowEvents)}
          </View>

          <Text style={styles.sectionTitle}>Calendario</Text>
          <MonthCalendarGrid events={events} onSelectEvent={goToEvent} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f7fa' },
  scroll: { padding: 16, paddingBottom: 32 },
  column: { width: '100%', maxWidth: 720, alignSelf: 'center' },

  header: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 18 },
  title: { fontSize: 26, fontWeight: '800', color: '#1a202c' },
  subtitleName: { fontSize: 14, fontWeight: '600', color: '#64748b', marginTop: 2 },

  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 24, marginBottom: 10 },

  // Prossima partita
  nextCard: {
    backgroundColor: '#fff', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#e5e9f0', borderLeftWidth: 5,
  },
  nextTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  nextKicker: { fontSize: 12, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4, flexShrink: 1 },
  haPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  haPillText: { fontSize: 12, fontWeight: '800' },
  nextMain: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  nextLogo: { width: 56, height: 56 },
  nextLogoPh: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  nextTitle: { fontSize: 19, fontWeight: '800', color: '#1a202c' },
  nextWhen: { fontSize: 15, fontWeight: '700', color: '#334155', marginTop: 3 },
  nextMeta: { fontSize: 13, color: '#64748b', marginTop: 2 },
  nextEmpty: { backgroundColor: '#fff', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#e5e9f0' },
  nextEmptyText: { fontSize: 14, color: '#64748b' },

  // Oggi / Domani
  todayTomorrowCard: {
    flexDirection: 'row', backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e5e9f0',
  },
  dayBlock: { flex: 1, padding: 14 },
  daySeparator: { width: 1, backgroundColor: '#eef2f7' },
  dayBlockLabel: { fontSize: 12, fontWeight: '800', color: '#64748b', marginBottom: 8, textTransform: 'uppercase' },
  dayBlockEmpty: { fontSize: 13, color: '#94a3b8', fontStyle: 'italic' },
  dayBlockRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 10 },
  dayBlockDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  dayBlockTitle: { fontSize: 14, fontWeight: '700', color: '#1a202c' },
  dayBlockDetails: { fontSize: 12, color: '#666', marginTop: 2 },
});
