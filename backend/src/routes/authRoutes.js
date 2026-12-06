const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const { getDb } = require('../db');
const {
  generateCaseCode,
  generateRecoveryCode,
  hashSecret,
  verifySecret
} = require('../services/cryptoService');
const { appendAuditLog } = require('../services/auditService');
const { signCaseToken, purgeExpiredCase } = require('../middleware/auth');
const { ensureDemoCase } = require('../services/demoSeedService');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitAuthMax,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test' && process.env.ENABLE_RATE_LIMIT_IN_TEST !== 'true',
  message: { error: 'Too many authentication attempts. Please wait and try again.' }
});

const createCaseSchema = z.object({
  passphrase: z.string().min(10, 'Passphrase must be at least 10 characters').max(200),
  consentAccepted: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the privacy consent to create a case.' })
  }),
  consentVersion: z.string().max(40).optional().default('v1.0'),
  language: z.enum(['ta', 'en']).optional().default('ta'),
  retentionDays: z.number().int().min(1).max(3650).nullable().optional()
});

const loginSchema = z.object({
  caseCode: z.string().trim().min(4).max(32),
  passphrase: z.string().min(1).max(200)
});

const recoverSchema = z.object({
  caseCode: z.string().trim().min(4).max(32),
  recoveryCode: z.string().trim().min(6).max(40),
  newPassphrase: z.string().min(10, 'New passphrase must be at least 10 characters').max(200)
});

router.post('/cases', authLimiter, async (req, res) => {
  const parsed = createCaseSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid input' });
  }

  const db = getDb();
  const { passphrase, consentVersion, language, retentionDays } = parsed.data;

  let caseCode = generateCaseCode();
  while (db.prepare('SELECT 1 FROM cases WHERE case_code = ?').get(caseCode)) {
    caseCode = generateCaseCode();
  }
  const recoveryCode = generateRecoveryCode();
  const caseId = crypto.randomUUID();
  const now = new Date().toISOString();
  const expiresAt = retentionDays
    ? new Date(Date.now() + retentionDays * 86400 * 1000).toISOString()
    : null;

  const passphraseHash = await hashSecret(passphrase);
  const recoveryHash = await hashSecret(recoveryCode);

  db.prepare(`
    INSERT INTO cases (id, case_code, is_demo, retention_days, expires_at, last_integrity_status, created_at, updated_at)
    VALUES (?, ?, 0, ?, ?, 'unverified', ?, ?)
  `).run(caseId, caseCode, retentionDays ?? null, expiresAt, now, now);

  db.prepare(`
    INSERT INTO access_keys (id, case_id, passphrase_hash, recovery_hash, recovery_used, failed_attempts, locked_until, created_at, updated_at)
    VALUES (?, ?, ?, ?, 0, 0, NULL, ?, ?)
  `).run(crypto.randomUUID(), caseId, passphraseHash, recoveryHash, now, now);

  db.prepare(`
    INSERT INTO consent_records (id, case_id, consent_version, consent_text_summary, accepted, accepted_at, language)
    VALUES (?, ?, ?, ?, 1, ?, ?)
  `).run(
    crypto.randomUUID(),
    caseId,
    consentVersion,
    'Pseudonymous encrypted case storage consent: stores only encrypted evidence, SHA-256 hashes, victim-controlled timeline, and bcrypt hashes of access keys.',
    now,
    language
  );

  appendAuditLog(db, {
    caseId,
    action: 'case_created',
    entityType: 'case',
    entityId: caseId,
    summary: `Created pseudonymous case ${caseCode}`
  });

  const caseRecord = db.prepare('SELECT * FROM cases WHERE id = ?').get(caseId);
  const token = signCaseToken(caseRecord);

  return res.status(201).json({
    caseId,
    caseCode,
    recoveryCode,
    token,
    warning: 'If you lose the passphrase and the recovery code, the case cannot be recovered.'
  });
});

router.post('/auth/login', authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Case ID and passphrase are required' });
  }

  const db = getDb();
  const caseCode = parsed.data.caseCode.toUpperCase();
  const caseRecord = db.prepare('SELECT * FROM cases WHERE case_code = ?').get(caseCode);

  if (!caseRecord) {
    return res.status(401).json({ error: 'Invalid Case ID or passphrase' });
  }

  if (caseRecord.expires_at && new Date(caseRecord.expires_at).getTime() <= Date.now()) {
    purgeExpiredCase(db, caseRecord.id);
    return res.status(401).json({ error: 'Case retention period expired and case was permanently deleted' });
  }

  const accessKey = db.prepare('SELECT * FROM access_keys WHERE case_id = ?').get(caseRecord.id);
  if (!accessKey) {
    return res.status(401).json({ error: 'Invalid Case ID or passphrase' });
  }

  if (accessKey.locked_until && new Date(accessKey.locked_until).getTime() > Date.now()) {
    return res.status(423).json({
      error: 'Account temporarily locked due to repeated failed attempts. Try again later or use your recovery code.',
      lockedUntil: accessKey.locked_until
    });
  }

  const ok = await verifySecret(parsed.data.passphrase, accessKey.passphrase_hash);
  const now = new Date().toISOString();

  if (!ok) {
    const attempts = accessKey.failed_attempts + 1;
    const lockedUntil =
      attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;

    db.prepare(`
      UPDATE access_keys SET failed_attempts = ?, locked_until = ?, updated_at = ? WHERE id = ?
    `).run(attempts, lockedUntil, now, accessKey.id);

    if (lockedUntil) {
      return res.status(423).json({
        error: 'Too many failed passphrase attempts. Case locked for 15 minutes.',
        lockedUntil
      });
    }
    return res.status(401).json({ error: 'Invalid Case ID or passphrase' });
  }

  db.prepare(`
    UPDATE access_keys SET failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?
  `).run(now, accessKey.id);

  appendAuditLog(db, {
    caseId: caseRecord.id,
    action: 'login',
    entityType: 'case',
    entityId: caseRecord.id,
    summary: `Authenticated session opened for ${caseCode}`
  });

  const token = signCaseToken(caseRecord);
  return res.json({
    token,
    caseId: caseRecord.id,
    caseCode: caseRecord.case_code,
    isDemo: Boolean(caseRecord.is_demo)
  });
});

router.post('/auth/recover', authLimiter, async (req, res) => {
  const parsed = recoverSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid recovery payload' });
  }

  const db = getDb();
  const caseCode = parsed.data.caseCode.toUpperCase();
  const caseRecord = db.prepare('SELECT * FROM cases WHERE case_code = ?').get(caseCode);
  if (!caseRecord) {
    return res.status(401).json({ error: 'Invalid Case ID or recovery code' });
  }

  const accessKey = db.prepare('SELECT * FROM access_keys WHERE case_id = ?').get(caseRecord.id);
  if (!accessKey || accessKey.recovery_used) {
    return res.status(401).json({ error: 'Recovery code invalid or already used' });
  }

  const valid = await verifySecret(parsed.data.recoveryCode.toUpperCase(), accessKey.recovery_hash);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid Case ID or recovery code' });
  }

  const newPassHash = await hashSecret(parsed.data.newPassphrase);
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE access_keys
    SET passphrase_hash = ?, recovery_used = 1, failed_attempts = 0, locked_until = NULL, updated_at = ?
    WHERE id = ?
  `).run(newPassHash, now, accessKey.id);

  appendAuditLog(db, {
    caseId: caseRecord.id,
    action: 'recovery_login',
    entityType: 'case',
    entityId: caseRecord.id,
    summary: 'Passphrase reset using one-time recovery code'
  });

  const token = signCaseToken(caseRecord);
  return res.json({
    token,
    caseId: caseRecord.id,
    caseCode: caseRecord.case_code,
    isDemo: Boolean(caseRecord.is_demo)
  });
});

router.post('/auth/demo', async (req, res) => {
  const db = getDb();
  const demoCase = await ensureDemoCase(db);
  const token = signCaseToken(demoCase);
  return res.json({
    token,
    caseId: demoCase.id,
    caseCode: demoCase.case_code,
    isDemo: true
  });
});

router.post('/auth/logout', (_req, res) => {
  return res.json({ ok: true });
});

module.exports = router;
