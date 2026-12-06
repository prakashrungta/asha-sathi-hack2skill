import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

let instance: DatabaseSync | null = null;

export function getDb(customPath?: string): DatabaseSync {
  if (instance && !customPath) return instance;
  
  const dbPath = customPath || process.env.DATABASE_URL?.replace('file:', '') || path.resolve(process.cwd(), 'asha_saathi.db');
  
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);

  if (!customPath) {
    instance = db;
  }
  return db;
}

export function resetDbForTesting(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  instance = db;
  return db;
}

export function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS households (
      id TEXT PRIMARY KEY,
      mother_name TEXT NOT NULL,
      husband_name TEXT NOT NULL,
      ward TEXT NOT NULL,
      phone_mock TEXT,
      child_name TEXT NOT NULL,
      child_age_months INTEGER NOT NULL,
      vaccines_completed_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS visit_drafts (
      draft_id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      household_id TEXT NOT NULL,
      child_name TEXT NOT NULL,
      vaccine TEXT NOT NULL,
      follow_up_date TEXT NOT NULL,
      symptoms_json TEXT NOT NULL,
      warning_flag INTEGER DEFAULT 0,
      status TEXT NOT NULL, -- PENDING_DISAMBIGUATION | PENDING_CONFIRMATION | COMMITTED | UNDONE
      created_at TEXT NOT NULL,
      FOREIGN KEY (household_id) REFERENCES households(id)
    );

    CREATE TABLE IF NOT EXISTS asha_diary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      draft_id TEXT NOT NULL,
      household_id TEXT NOT NULL,
      summary_text TEXT NOT NULL,
      transcript_excerpt TEXT,
      created_at TEXT NOT NULL,
      is_reverted INTEGER DEFAULT 0,
      FOREIGN KEY (draft_id) REFERENCES visit_drafts(draft_id),
      FOREIGN KEY (household_id) REFERENCES households(id)
    );

    CREATE TABLE IF NOT EXISTS programme_registry (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      draft_id TEXT NOT NULL,
      household_id TEXT NOT NULL,
      child_name TEXT NOT NULL,
      vaccine TEXT NOT NULL,
      status TEXT NOT NULL, -- SCHEDULED | COMPLETED
      scheduled_date TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      is_reverted INTEGER DEFAULT 0,
      FOREIGN KEY (draft_id) REFERENCES visit_drafts(draft_id),
      FOREIGN KEY (household_id) REFERENCES households(id)
    );

    CREATE TABLE IF NOT EXISTS due_list (
      id TEXT PRIMARY KEY,
      household_id TEXT NOT NULL,
      child_name TEXT NOT NULL,
      vaccine TEXT NOT NULL,
      due_date TEXT NOT NULL,
      priority_tag TEXT NOT NULL, -- due | overdue | zero-dose
      status TEXT NOT NULL, -- PENDING | DONE | MISSED
      prev_state_json TEXT,
      FOREIGN KEY (household_id) REFERENCES households(id)
    );

    CREATE TABLE IF NOT EXISTS anm_approvals (
      id TEXT PRIMARY KEY,
      draft_id TEXT,
      category TEXT NOT NULL, -- warning_sign | duplicate | name_unclear
      household_id TEXT,
      summary TEXT NOT NULL,
      severity TEXT NOT NULL, -- HIGH | MEDIUM | LOW
      status TEXT NOT NULL, -- PENDING | APPROVED | MERGED | RESOLVED
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS action_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT,
      timestamp TEXT NOT NULL,
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      latency_ms REAL NOT NULL,
      payload_json TEXT
    );
  `);
}
