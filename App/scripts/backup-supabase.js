#!/usr/bin/env node
// Backup della squadra da Supabase (2026-12-21): tabelle in JSON + file degli allegati.
// SOLA LETTURA: nessuna scrittura né cancellazione sul database.
//
// Uso (dalla cartella App):  node scripts/backup-supabase.js
// Configurazione: stessa del sync TuttoCampo — variabili d'ambiente oppure il file
// App/.env.sync-tuttocampo.local (mai committato). Servono SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
// TEAMBOARD_ORG_ID. La chiave service role non viene mai stampata.
//
// Output: App/logs/backups/AAAA-MM-GG_HHMM/ con
//   manifest.json   (quando, quante righe per tabella, eventuali errori)
//   tables/*.json   (una tabella per file; i codici di invito e i push token NON vengono salvati)
//   files/<bucket>/<percorso>  (foto, allegati, stemmi, anteprime tattiche)
// La cartella App/logs/ e' ignorata da git.

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const APP_DIR = path.join(__dirname, '..');

function loadLocalEnv() {
  const file = path.join(APP_DIR, '.env.sync-tuttocampo.local');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

loadLocalEnv();

function requireEnv(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`Variabile d'ambiente mancante: ${name}`);
    process.exit(1);
  }
  return v;
}

const SUPABASE_URL = requireEnv('SUPABASE_URL');
const SUPABASE_SERVICE_ROLE_KEY = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
const ORG_ID = requireEnv('TEAMBOARD_ORG_ID');

// Tabelle da salvare: [nome, colonna dell'org oppure null, colonne da togliere dalle righe]
const TABLES = [
  ['organizations', 'id', []],
  ['memberships', 'org_id', ['push_token']],
  ['invites', 'org_id', ['code']],
  ['players', 'org_id', []],
  ['events', 'org_id', []],
  ['match_live', 'org_id', []],
  ['player_photos', 'org_id', []],
  ['player_attachments', 'org_id', []],
  ['player_injury_types', 'org_id', []],
  ['player_match_notes', 'org_id', []],
  ['modules', 'org_id', []],
  ['tactics', 'org_id', []],
  ['season_archives', 'org_id', []],
  ['staff_members', 'org_id', []],
  ['competition_rules', 'org_id', []],
  ['competition_teams', 'org_id', []],
  ['matchday_fixtures', 'org_id', []],
  ['matchday_fixture_attachments', 'org_id', []],
  ['match_event_proposals', 'org_id', []],
  ['player_edit_requests', 'org_id', []],
  ['surveys', 'org_id', []],
  ['survey_sends', 'org_id', []],
  ['survey_responses', 'org_id', []],
];

// File da scaricare: [tabella, colonna con il percorso, bucket]
const FILE_COLUMNS = [
  ['organizations', 'logo_path', 'team-logos'],
  ['competition_teams', 'logo_path', 'team-logos'],
  ['player_photos', 'photo_path', 'player-photos'],
  ['player_attachments', 'storage_path', 'player-attachments'],
  ['matchday_fixture_attachments', 'storage_path', 'matchday-attachments'],
  ['tactics', 'preview_path', 'tactic-previews'],
];

const PAGE = 1000;

async function fetchAll(supabase, table, orgColumn) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select('*').range(from, from + PAGE - 1);
    if (orgColumn) q = q.eq(orgColumn, ORG_ID);
    const { data, error } = await q;
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

async function main() {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const outDir = path.join(APP_DIR, 'logs', 'backups', stamp());
  fs.mkdirSync(path.join(outDir, 'tables'), { recursive: true });

  const manifest = { createdAt: new Date().toISOString(), orgId: ORG_ID, tables: {}, files: { saved: 0, missing: 0, errors: [] } };
  const allRows = {};

  for (const [table, orgColumn, drop] of TABLES) {
    try {
      const rows = await fetchAll(supabase, table, orgColumn);
      const clean = rows.map((r) => {
        const copy = { ...r };
        for (const k of drop) delete copy[k];
        return copy;
      });
      allRows[table] = rows;
      fs.writeFileSync(path.join(outDir, 'tables', `${table}.json`), JSON.stringify(clean, null, 2));
      manifest.tables[table] = { rows: clean.length };
      console.log(`  ${table}: ${clean.length} righe`);
    } catch (err) {
      manifest.tables[table] = { error: err.message };
      console.warn(`  ${table}: ERRORE ${err.message}`);
    }
  }

  // Percorsi dei file: colonne note + stemmi avversari salvati dentro events.data
  const wanted = new Map(); // bucket -> Set(path)
  const add = (bucket, p) => {
    if (!p) return;
    if (!wanted.has(bucket)) wanted.set(bucket, new Set());
    wanted.get(bucket).add(p);
  };
  for (const [table, column, bucket] of FILE_COLUMNS) {
    for (const r of allRows[table] ?? []) add(bucket, r[column]);
  }
  for (const ev of allRows.events ?? []) add('team-logos', ev.data?.opponentLogoPath);

  for (const [bucket, paths] of wanted) {
    for (const p of paths) {
      try {
        const { data, error } = await supabase.storage.from(bucket).download(p);
        if (error || !data) {
          manifest.files.missing += 1;
          manifest.files.errors.push(`${bucket}/${p}: ${error?.message ?? 'vuoto'}`);
          continue;
        }
        // Windows non accetta : * ? " < > | nei nomi: i percorsi nel bucket possono contenerli (es. orario 15:30).
        const safe = p.replace(/[:*?"<>|]/g, '-');
        const target = path.join(outDir, 'files', bucket, safe);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, Buffer.from(await data.arrayBuffer()));
        manifest.files.saved += 1;
      } catch (err) {
        manifest.files.missing += 1;
        manifest.files.errors.push(`${bucket}/${p}: ${err.message}`);
      }
    }
  }

  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`\nFile: ${manifest.files.saved} salvati, ${manifest.files.missing} non disponibili.`);
  console.log(`Backup in: ${outDir}`);
}

main().catch((err) => {
  console.error('Backup fallito:', err.message);
  process.exit(1);
});
