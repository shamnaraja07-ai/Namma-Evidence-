const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const config = require('../config');
const { getDb } = require('../db');
const { requireCaseAuth } = require('../middleware/auth');
const { sniffAndValidateFile } = require('../services/fileValidation');
const {
  sha256Hex,
  encryptAndStoreEvidence,
  decryptAndVerifyEvidence,
  deleteVaultFile
} = require('../services/cryptoService');
const { appendAuditLog } = require('../services/auditService');

const router = express.Router();

const uploadLimiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitUploadMax,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test' && process.env.ENABLE_RATE_LIMIT_IN_TEST !== 'true',
  message: { error: 'Too many file uploads. Please wait a few minutes.' }
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.maxEvidenceBytes,
    files: 1
  }
});

const metadataSchema = z.object({
  clientSha256: z.string().regex(/^[a-fA-F0-9]{64}$/, 'Valid 64-char SHA-256 hex hash is required'),
  platform: z.string().max(120).optional().default(''),
  senderUsername: z.string().max(180).optional().default(''),
  sourceUrl: z.string().max(500).optional().default(''),
  seenAt: z.string().max(60).optional().default(''),
  notes: z.string().max(2000).optional().default('')
});

function sanitizeEvidenceRow(row) {
  return {
    id: row.id,
    case_id: row.case_id,
    original_filename: row.original_filename,
    mime_type: row.mime_type,
    size_bytes: row.size_bytes,
    sha256_hash: row.sha256_hash,
    platform: row.platform,
    sender_username: row.sender_username,
    source_url: row.source_url,
    seen_at: row.seen_at,
    notes: row.notes,
    integrity_status: row.integrity_status,
    last_verified_at: row.last_verified_at,
    created_at: row.created_at
  };
}

router.get('/evidence', requireCaseAuth, (req, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM evidence WHERE case_id = ? ORDER BY created_at DESC')
    .all(req.caseId);
  return res.json({ evidence: rows.map(sanitizeEvidenceRow) });
});

router.post(
  '/evidence',
  requireCaseAuth,
  uploadLimiter,
  (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ error: 'File exceeds the 25 MB maximum size limit.' });
        }
        return res.status(400).json({ error: err.message || 'Upload error' });
      }
      return next();
    });
  },
  (req, res) => {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'Evidence file is required' });
    }

    const parsed = metadataSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid evidence metadata' });
    }

    const clientHash = parsed.data.clientSha256.toLowerCase();
    const serverHash = sha256Hex(req.file.buffer);
    if (serverHash !== clientHash) {
      return res.status(400).json({
        error: 'SHA-256 hash mismatch between browser and server. File rejected to protect integrity.',
        expectedClientHash: clientHash,
        computedServerHash: serverHash
      });
    }

    const sniffed = sniffAndValidateFile(req.file.buffer, req.file.originalname, req.file.mimetype);
    if (!sniffed.valid) {
      return res.status(400).json({ error: sniffed.reason });
    }

    const db = getDb();
    const evidenceId = crypto.randomUUID();
    const now = new Date().toISOString();
    const encrypted = encryptAndStoreEvidence(req.file.buffer, req.caseId, evidenceId);

    db.prepare(`
      INSERT INTO evidence (
        id, case_id, original_filename, stored_filename, mime_type, size_bytes,
        sha256_hash, enc_iv, enc_auth_tag, platform, sender_username, source_url,
        seen_at, notes, integrity_status, last_verified_at, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', ?, ?)
    `).run(
      evidenceId,
      req.caseId,
      sniffed.safeName,
      encrypted.storedFilename,
      sniffed.detectedMime,
      req.file.buffer.length,
      serverHash,
      encrypted.encIv,
      encrypted.encAuthTag,
      parsed.data.platform,
      parsed.data.senderUsername,
      parsed.data.sourceUrl,
      parsed.data.seenAt || now,
      parsed.data.notes,
      now,
      now
    );

    db.prepare('UPDATE cases SET last_integrity_check_at = ?, last_integrity_status = ?, updated_at = ? WHERE id = ?')
      .run(now, 'verified', now, req.caseId);

    // Link evidence onto the victim timeline automatically
    db.prepare(`
      INSERT INTO case_events (id, case_id, title, description, event_date, event_type, platform, source, evidence_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'incident', ?, 'system', ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      req.caseId,
      `Evidence preserved: ${sniffed.safeName}`,
      parsed.data.notes || `SHA-256: ${serverHash.slice(0, 16)}...`,
      parsed.data.seenAt || now,
      parsed.data.platform || 'Online',
      evidenceId,
      now,
      now
    );

    appendAuditLog(db, {
      caseId: req.caseId,
      action: 'evidence_uploaded',
      entityType: 'evidence',
      entityId: evidenceId,
      summary: `Encrypted and stored ${sniffed.safeName} (SHA-256 verified)`,
      metadata: { sha256: serverHash, sizeBytes: req.file.buffer.length, mimeType: sniffed.detectedMime }
    });

    const created = db.prepare('SELECT * FROM evidence WHERE id = ?').get(evidenceId);
    return res.status(201).json({ evidence: sanitizeEvidenceRow(created) });
  }
);

router.post('/evidence/verify-all', requireCaseAuth, (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM evidence WHERE case_id = ?').all(req.caseId);
  const now = new Date().toISOString();

  let allOk = true;
  const results = [];

  for (const row of rows) {
    const check = decryptAndVerifyEvidence(row);
    const status = check.ok ? 'verified' : 'tamper_alert';
    if (!check.ok) allOk = false;

    db.prepare('UPDATE evidence SET integrity_status = ?, last_verified_at = ? WHERE id = ?')
      .run(status, now, row.id);

    results.push({
      id: row.id,
      original_filename: row.original_filename,
      status,
      reason: check.reason || null
    });
  }

  const caseStatus = rows.length === 0 ? 'unverified' : allOk ? 'verified' : 'tamper_alert';
  db.prepare('UPDATE cases SET last_integrity_check_at = ?, last_integrity_status = ?, updated_at = ? WHERE id = ?')
    .run(now, caseStatus, now, req.caseId);

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'vault_integrity_checked',
    entityType: 'case',
    entityId: req.caseId,
    summary: `Verified ${rows.length} evidence file(s): status = ${caseStatus}`
  });

  return res.json({ status: caseStatus, checkedAt: now, results });
});

router.post('/evidence/:id/verify', requireCaseAuth, (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM evidence WHERE id = ? AND case_id = ?')
    .get(req.params.id, req.caseId);
  if (!row) {
    return res.status(404).json({ error: 'Evidence item not found' });
  }

  const check = decryptAndVerifyEvidence(row);
  const status = check.ok ? 'verified' : 'tamper_alert';
  const now = new Date().toISOString();

  db.prepare('UPDATE evidence SET integrity_status = ?, last_verified_at = ? WHERE id = ?')
    .run(status, now, row.id);

  // Update overall case integrity summary
  const anyTampered = db
    .prepare("SELECT 1 FROM evidence WHERE case_id = ? AND integrity_status = 'tamper_alert' LIMIT 1")
    .get(req.caseId);
  const caseStatus = anyTampered ? 'tamper_alert' : 'verified';
  db.prepare('UPDATE cases SET last_integrity_check_at = ?, last_integrity_status = ?, updated_at = ? WHERE id = ?')
    .run(now, caseStatus, now, req.caseId);

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'evidence_verified',
    entityType: 'evidence',
    entityId: row.id,
    summary: `Integrity check for ${row.original_filename}: ${status}`,
    metadata: { status, reason: check.reason || null }
  });

  return res.json({
    id: row.id,
    status,
    checkedAt: now,
    sha256: row.sha256_hash,
    reason: check.reason || null
  });
});

router.get('/evidence/:id/download', requireCaseAuth, (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM evidence WHERE id = ? AND case_id = ?')
    .get(req.params.id, req.caseId);
  if (!row) {
    return res.status(404).json({ error: 'Evidence item not found' });
  }

  const check = decryptAndVerifyEvidence(row);
  const now = new Date().toISOString();

  if (!check.ok) {
    db.prepare("UPDATE evidence SET integrity_status = 'tamper_alert', last_verified_at = ? WHERE id = ?")
      .run(now, row.id);
    appendAuditLog(db, {
      caseId: req.caseId,
      action: 'evidence_tamper_detected',
      entityType: 'evidence',
      entityId: row.id,
      summary: `Tamper alert triggered while reading ${row.original_filename}`
    });
    return res.status(409).json({
      error: 'Tamper alert: stored evidence failed AES-GCM / SHA-256 verification.',
      status: 'tamper_alert',
      reason: check.reason
    });
  }

  const isPreview = req.query.preview === '1';
  appendAuditLog(db, {
    caseId: req.caseId,
    action: isPreview ? 'evidence_viewed' : 'evidence_downloaded',
    entityType: 'evidence',
    entityId: row.id,
    summary: `${isPreview ? 'Viewed' : 'Downloaded'} decrypted copy of ${row.original_filename}`
  });

  res.setHeader('Content-Type', row.mime_type);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `${isPreview ? 'inline' : 'attachment'}; filename="${row.original_filename.replace(/"/g, '')}"`
  );
  return res.send(check.buffer);
});

router.delete('/evidence/:id', requireCaseAuth, (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM evidence WHERE id = ? AND case_id = ?')
    .get(req.params.id, req.caseId);
  if (!row) {
    return res.status(404).json({ error: 'Evidence item not found' });
  }

  deleteVaultFile(row.stored_filename);
  db.prepare('DELETE FROM evidence WHERE id = ? AND case_id = ?').run(row.id, req.caseId);

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'evidence_deleted',
    entityType: 'evidence',
    entityId: row.id,
    summary: `Deleted evidence ${row.original_filename}`
  });

  return res.json({ deleted: true, id: row.id });
});

module.exports = router;
