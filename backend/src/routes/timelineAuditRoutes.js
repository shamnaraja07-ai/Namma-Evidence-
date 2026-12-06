const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { getDb } = require('../db');
const { requireCaseAuth } = require('../middleware/auth');
const { appendAuditLog, verifyAuditChain } = require('../services/auditService');

const router = express.Router();

const eventSchema = z.object({
  title: z.string().min(2, 'Event title is required').max(200),
  description: z.string().max(2000).optional().default(''),
  eventDate: z.string().min(4, 'Event date is required').max(60),
  eventType: z.enum(['incident', 'threat', 'blackmail', 'contact', 'report', 'other']),
  platform: z.string().max(120).optional().default(''),
  evidenceId: z.string().uuid().nullable().optional()
});

router.get('/timeline', requireCaseAuth, (req, res) => {
  const db = getDb();
  const { platform, type } = req.query;

  let query = 'SELECT * FROM case_events WHERE case_id = ?';
  const params = [req.caseId];

  if (platform) {
    query += ' AND LOWER(platform) = LOWER(?)';
    params.push(String(platform));
  }
  if (type) {
    query += ' AND event_type = ?';
    params.push(String(type));
  }
  query += ' ORDER BY event_date ASC, created_at ASC';

  const events = db.prepare(query).all(...params);
  const evidence = db
    .prepare('SELECT id, original_filename, sha256_hash, platform, integrity_status FROM evidence WHERE case_id = ?')
    .all(req.caseId);

  return res.json({ events, evidence });
});

router.post('/timeline/events', requireCaseAuth, (req, res) => {
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid event payload' });
  }

  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const { title, description, eventDate, eventType, platform, evidenceId } = parsed.data;

  db.prepare(`
    INSERT INTO case_events (id, case_id, title, description, event_date, event_type, platform, source, evidence_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?)
  `).run(id, req.caseId, title, description, eventDate, eventType, platform, evidenceId || null, now, now);

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'event_added',
    entityType: 'case_event',
    entityId: id,
    summary: `Added timeline event "${title}" (${eventDate})`
  });

  const created = db.prepare('SELECT * FROM case_events WHERE id = ?').get(id);
  return res.status(201).json({ event: created });
});

router.put('/timeline/events/:id', requireCaseAuth, (req, res) => {
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid event payload' });
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM case_events WHERE id = ? AND case_id = ?')
    .get(req.params.id, req.caseId);
  if (!existing) {
    return res.status(404).json({ error: 'Timeline event not found' });
  }

  const now = new Date().toISOString();
  const { title, description, eventDate, eventType, platform, evidenceId } = parsed.data;

  db.prepare(`
    UPDATE case_events
    SET title = ?, description = ?, event_date = ?, event_type = ?, platform = ?, evidence_id = ?, updated_at = ?
    WHERE id = ? AND case_id = ?
  `).run(title, description, eventDate, eventType, platform, evidenceId || null, now, req.params.id, req.caseId);

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'event_edited',
    entityType: 'case_event',
    entityId: req.params.id,
    summary: `Edited timeline event "${title}"`
  });

  const updated = db.prepare('SELECT * FROM case_events WHERE id = ?').get(req.params.id);
  return res.json({ event: updated });
});

router.delete('/timeline/events/:id', requireCaseAuth, (req, res) => {
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM case_events WHERE id = ? AND case_id = ?')
    .get(req.params.id, req.caseId);
  if (!existing) {
    return res.status(404).json({ error: 'Timeline event not found' });
  }

  db.prepare('DELETE FROM case_events WHERE id = ? AND case_id = ?').run(req.params.id, req.caseId);
  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'event_deleted',
    entityType: 'case_event',
    entityId: req.params.id,
    summary: `Removed timeline event "${existing.title}"`
  });

  return res.json({ deleted: true, id: req.params.id });
});

router.get('/audit', requireCaseAuth, (req, res) => {
  const db = getDb();
  const entries = db
    .prepare('SELECT * FROM audit_log WHERE case_id = ? ORDER BY seq_no DESC')
    .all(req.caseId);
  const verification = verifyAuditChain(db, req.caseId);
  return res.json({ entries, verification });
});

router.post('/audit/verify', requireCaseAuth, (req, res) => {
  const db = getDb();
  const verification = verifyAuditChain(db, req.caseId);
  if (verification.valid) {
    appendAuditLog(db, {
      caseId: req.caseId,
      action: 'audit_verified',
      entityType: 'audit_log',
      entityId: req.caseId,
      summary: `Audit hash chain verified (${verification.totalEntries} entries intact)`
    });
    const updatedVerification = verifyAuditChain(db, req.caseId);
    return res.json(updatedVerification);
  }
  return res.status(409).json(verification);
});

module.exports = router;
