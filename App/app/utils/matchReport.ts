// app/utils/matchReport.ts
//
// Scheda partita da stampare o condividere (PDF via printOrShareHtml): risultato, cronologia di gol,
// cambi e cartellini. Solo dati della partita (nessun voto/nota dello staff, nessuna statistica
// personale). Modulo puro: testabile con scripts/test-injuries-report.js.

export type ReportSide = 'HOME' | 'AWAY';
export type ReportGoal = { minute: number; team: ReportSide; scorer?: string };
/** `team` manca nei cambi più vecchi: in quel caso la riga non indica il lato. */
export type ReportSub = { minute: number; team?: ReportSide; outName?: string; inName?: string };
export type ReportCard = { minute: number; team: ReportSide; color: string; playerName?: string; auto?: boolean };

export type MatchReportInput = {
  homeName: string;
  awayName: string;
  scoreHome: number;
  scoreAway: number;
  date?: string;      // AAAA-MM-GG
  time?: string;
  location?: string;
  competition?: string;
  giornata?: string;
  durationMinutes?: number;
  goals: ReportGoal[];
  subs: ReportSub[];
  cards: ReportCard[];
};

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** AAAA-MM-GG -> GG/MM/AAAA (lascia invariato ciò che non è una data). */
export function formatReportDate(ymd?: string): string {
  const m = (ymd ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (ymd ?? '');
}

type TimelineRow = { minute: number; order: number; html: string };

/** Cronologia unica: gol, cambi e cartellini ordinati per minuto (a parità: gol, cambi, cartellini). */
export function buildTimeline(input: Pick<MatchReportInput, 'homeName' | 'awayName' | 'goals' | 'subs' | 'cards'>): TimelineRow[] {
  const nameOf = (side: ReportSide) => (side === 'HOME' ? input.homeName : input.awayName);
  const rows: TimelineRow[] = [];
  for (const g of input.goals) {
    rows.push({
      minute: g.minute,
      order: 0,
      html: `⚽ ${escapeHtml(g.minute)}' <b>${escapeHtml(g.scorer || 'Gol')}</b> <span class="side">(${escapeHtml(nameOf(g.team))})</span>`,
    });
  }
  for (const s of input.subs) {
    rows.push({
      minute: s.minute,
      order: 1,
      html: `🔁 ${escapeHtml(s.minute)}' ${s.team ? `<span class="side">${escapeHtml(nameOf(s.team))}:</span> ` : ''}esce ${escapeHtml(s.outName || '—')}, entra ${escapeHtml(s.inName || '—')}`,
    });
  }
  for (const c of input.cards) {
    const icon = c.color === 'RED' ? '🟥' : '🟨';
    const suffix = c.auto ? ' (doppio giallo)' : '';
    rows.push({
      minute: c.minute,
      order: 2,
      html: `${icon} ${escapeHtml(c.minute)}' <b>${escapeHtml(c.playerName || '—')}</b>${escapeHtml(suffix)} <span class="side">(${escapeHtml(nameOf(c.team))})</span>`,
    });
  }
  return rows.sort((a, b) => a.minute - b.minute || a.order - b.order);
}

export function buildMatchReportHtml(input: MatchReportInput): string {
  const meta = [
    formatReportDate(input.date),
    input.time,
    input.location,
    input.competition,
    input.giornata ? `${input.giornata}ª giornata` : undefined,
  ].filter(Boolean).join(' · ');
  const timeline = buildTimeline(input);
  const rowsHtml = timeline.length
    ? timeline.map((r) => `<li>${r.html}</li>`).join('')
    : '<li class="empty">Nessun evento registrato.</li>';
  const duration = input.durationMinutes ? `${input.durationMinutes} minuti` : '';

  return `<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8"><title>Scheda partita</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #1a202c; margin: 32px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .meta { color: #64748b; font-size: 13px; margin-bottom: 20px; }
  .score { display: flex; align-items: center; justify-content: center; gap: 18px; padding: 18px;
           border: 1px solid #e5e9f0; border-radius: 10px; margin-bottom: 22px; }
  .team { font-size: 17px; font-weight: 700; flex: 1; }
  .team.right { text-align: right; }
  .result { font-size: 32px; font-weight: 800; letter-spacing: 2px; }
  .duration { text-align: center; color: #64748b; font-size: 12px; margin-top: -14px; margin-bottom: 22px; }
  h2 { font-size: 14px; text-transform: uppercase; letter-spacing: .5px; color: #475569; margin: 18px 0 8px; }
  ul { list-style: none; padding: 0; margin: 0; }
  li { padding: 7px 0; border-bottom: 1px solid #eef2f7; font-size: 14px; }
  li.empty { color: #94a3b8; }
  .side { color: #64748b; font-size: 12px; }
  .footer { margin-top: 28px; color: #94a3b8; font-size: 11px; }
</style></head>
<body>
  <h1>Scheda partita</h1>
  <div class="meta">${escapeHtml(meta)}</div>
  <div class="score">
    <div class="team">${escapeHtml(input.homeName)}</div>
    <div class="result">${escapeHtml(input.scoreHome)} - ${escapeHtml(input.scoreAway)}</div>
    <div class="team right">${escapeHtml(input.awayName)}</div>
  </div>
  ${duration ? `<div class="duration">Durata: ${escapeHtml(duration)}</div>` : ''}
  <h2>Cronologia</h2>
  <ul>${rowsHtml}</ul>
  <div class="footer">Generata dall'app TeamBoard.</div>
</body></html>`;
}
