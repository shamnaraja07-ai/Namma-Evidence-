const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');

let dbInstance = null;

function initDb(customDbPath) {
  const targetPath = customDbPath || config.dbPath;
  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }
  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY,
      case_code TEXT UNIQUE NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      retention_days INTEGER,
      expires_at TEXT,
      last_integrity_check_at TEXT,
      last_integrity_status TEXT NOT NULL DEFAULT 'unverified',
      next_steps_state_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS access_keys (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      passphrase_hash TEXT NOT NULL,
      recovery_hash TEXT NOT NULL,
      recovery_used INTEGER NOT NULL DEFAULT 0,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS consent_records (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      consent_version TEXT NOT NULL,
      consent_text_summary TEXT NOT NULL,
      accepted INTEGER NOT NULL DEFAULT 1,
      accepted_at TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'ta'
    );

    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      narrative TEXT NOT NULL,
      detected_language TEXT,
      incident_type TEXT NOT NULL,
      platform TEXT,
      first_seen_date TEXT,
      profile_or_handle TEXT,
      extracted_entities_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_indicators (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      incident_id TEXT REFERENCES incidents(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      confidence TEXT NOT NULL,
      score REAL NOT NULL,
      triggers_json TEXT NOT NULL DEFAULT '[]',
      explanation TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      user_note TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS evidence (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      original_filename TEXT NOT NULL,
      stored_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      sha256_hash TEXT NOT NULL,
      enc_iv TEXT NOT NULL,
      enc_auth_tag TEXT NOT NULL,
      platform TEXT,
      sender_username TEXT,
      source_url TEXT,
      seen_at TEXT,
      notes TEXT,
      integrity_status TEXT NOT NULL DEFAULT 'verified',
      last_verified_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS case_events (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT,
      event_date TEXT NOT NULL,
      event_type TEXT NOT NULL,
      platform TEXT,
      source TEXT NOT NULL DEFAULT 'manual',
      evidence_id TEXT REFERENCES evidence(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      seq_no INTEGER NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id TEXT,
      summary TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      prev_hash TEXT NOT NULL,
      entry_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS legal_documents (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      doc_type TEXT NOT NULL,
      title TEXT NOT NULL,
      content_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_case_seq ON audit_log(case_id, seq_no);
    CREATE INDEX IF NOT EXISTS idx_evidence_case ON evidence(case_id);
    CREATE INDEX IF NOT EXISTS idx_incidents_case ON incidents(case_id);
    CREATE INDEX IF NOT EXISTS idx_events_case ON case_events(case_id);
  `);

  dbInstance = db;
  return db;
}

function getDb() {
  if (!dbInstance) {
    return initDb();
  }
  return dbInstance;
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = {
  initDb,
  getDb,
  closeDb
};
