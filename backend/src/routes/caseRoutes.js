const express = require('express');
const archiver = require('archiver');
const { z } = require('zod');
const { getDb } = require('../db');
const { requireCaseAuth } = require('../middleware/auth');
const { appendAuditLog, verifyAuditChain } = require('../services/auditService');
const { decryptAndVerifyEvidence, deleteVaultFile } = require('../services/cryptoService');
const { generateComplaintDraft } = require('../services/complaintService');
const {
  generateComplaintPdfBuffer,
  generateSection63PartAPdfBuffer
} = require('../services/pdfService');

const router = express.Router();

router.get('/case/overview', requireCaseAuth, (req, res) => {
  const db = getDb();
  const caseId = req.caseId;

  const incidentsCount = db.prepare('SELECT COUNT(*) as c FROM incidents WHERE case_id = ?').get(caseId).c;
  const indicatorsCount = db.prepare("SELECT COUNT(*) as c FROM ai_indicators WHERE case_id = ? AND status != 'dismissed'").get(caseId).c;
  const evidenceTotal = db.prepare('SELECT COUNT(*) as c FROM evidence WHERE case_id = ?').get(caseId).c;
  const evidenceVerified = db.prepare("SELECT COUNT(*) as c FROM evidence WHERE case_id = ? AND integrity_status = 'verified'").get(caseId).c;
  const evidenceTampered = db.prepare("SELECT COUNT(*) as c FROM evidence WHERE case_id = ? AND integrity_status = 'tamper_alert'").get(caseId).c;
  const eventsCount = db.prepare('SELECT COUNT(*) as c FROM case_events WHERE case_id = ?').get(caseId).c;
  const complaintDoc = db.prepare("SELECT id, updated_at FROM legal_documents WHERE case_id = ? AND doc_type = 'complaint_draft'").get(caseId);
  const certDoc = db.prepare("SELECT id, updated_at FROM legal_documents WHERE case_id = ? AND doc_type = 'section_63_part_a'").get(caseId);
  const consentRecord = db.prepare('SELECT * FROM consent_records WHERE case_id = ? ORDER BY accepted_at DESC LIMIT 1').get(caseId);

  let nextStepsState = {};
  try {
    nextStepsState = JSON.parse(req.caseRecord.next_steps_state_json || '{}');
  } catch (_) {
    nextStepsState = {};
  }

  return res.json({
    case: {
      id: req.caseRecord.id,
      caseCode: req.caseRecord.case_code,
      isDemo: Boolean(req.caseRecord.is_demo),
      retentionDays: req.caseRecord.retention_days,
      expiresAt: req.caseRecord.expires_at,
      lastIntegrityCheckAt: req.caseRecord.last_integrity_check_at,
      lastIntegrityStatus: req.caseRecord.last_integrity_status,
      createdAt: req.caseRecord.created_at
    },
    counts: {
      incidents: incidentsCount,
      indicators: indicatorsCount,
      evidence: evidenceTotal,
      verifiedEvidence: evidenceVerified,
      tamperAlertEvidence: evidenceTampered,
      events: eventsCount,
      hasComplaintDraft: Boolean(complaintDoc),
      hasSection63Draft: Boolean(certDoc)
    },
    checklist: {
      consentRecorded: Boolean(consentRecord),
      incidentDescribed: incidentsCount > 0,
      evidenceUploaded: evidenceTotal > 0,
      integrityVerified: evidenceTotal > 0 && evidenceVerified === evidenceTotal && evidenceTampered === 0,
      timelineReviewed: eventsCount > 0,
      complaintDrafted: Boolean(complaintDoc),
      section63Prepared: Boolean(certDoc),
      nextStepsReviewed: Boolean(nextStepsState?.answers)
    },
    consentRecord,
    nextStepsState
  });
});

router.patch('/case/retention', requireCaseAuth, (req, res) => {
  const schema = z.object({
    retentionDays: z.number().int().min(1).max(3650).nullable()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid retentionDays value (must be 1-3650 or null)' });
  }

  const db = getDb();
  const { retentionDays } = parsed.data;
  const now = new Date().toISOString();
  const expiresAt = retentionDays
    ? new Date(Date.now() + retentionDays * 86400 * 1000).toISOString()
    : null;

  db.prepare('UPDATE cases SET retention_days = ?, expires_at = ?, updated_at = ? WHERE id = ?')
    .run(retentionDays, expiresAt, now, req.caseId);

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'retention_updated',
    entityType: 'case',
    entityId: req.caseId,
    summary: retentionDays
      ? `Set auto-delete retention policy to ${retentionDays} day(s)`
      : 'Disabled automatic retention expiry',
    metadata: { retentionDays, expiresAt }
  });

  return res.json({ retentionDays, expiresAt });
});

router.get('/case/export.zip', requireCaseAuth, async (req, res) => {
  const db = getDb();
  const caseId = req.caseId;

  const incidents = db.prepare('SELECT * FROM incidents WHERE case_id = ? ORDER BY created_at DESC').all(caseId);
  const indicators = db.prepare('SELECT * FROM ai_indicators WHERE case_id = ?').all(caseId);
  const evidenceList = db.prepare('SELECT * FROM evidence WHERE case_id = ? ORDER BY created_at ASC').all(caseId);
  const events = db.prepare('SELECT * FROM case_events WHERE case_id = ? ORDER BY event_date ASC').all(caseId);
  const consentRecord = db.prepare('SELECT * FROM consent_records WHERE case_id = ?').all(caseId);

  const complaintDocRow = db.prepare("SELECT * FROM legal_documents WHERE case_id = ? AND doc_type = 'complaint_draft'").get(caseId);
  const certDocRow = db.prepare("SELECT * FROM legal_documents WHERE case_id = ? AND doc_type = 'section_63_part_a'").get(caseId);

  const complaintData = complaintDocRow
    ? JSON.parse(complaintDocRow.content_json)
    : await generateComplaintDraft({
        caseRecord: req.caseRecord,
        incidents,
        indicators,
        evidenceList,
        events
      });

  const certData = certDocRow
    ? JSON.parse(certDocRow.content_json)
    : {
        caseCode: req.caseRecord.case_code,
        hashAlgorithm: 'SHA-256',
        hashValue: evidenceList[0]?.sha256_hash || '',
        evidenceItems: evidenceList
      };
  certData.evidenceItems = evidenceList;

  const complaintPdf = await generateComplaintPdfBuffer(complaintData);
  const certPdf = await generateSection63PartAPdfBuffer(certData);

  appendAuditLog(db, {
    caseId,
    action: 'case_exported',
    entityType: 'case',
    entityId: caseId,
    summary: 'Exported full case bundle as ZIP archive'
  });

  const auditLogs = db.prepare('SELECT * FROM audit_log WHERE case_id = ? ORDER BY seq_no ASC').all(caseId);
  const auditVerification = verifyAuditChain(db, caseId);

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${req.caseRecord.case_code}-bundle.zip"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const archive = archiver('zip', { zlib: { level: 9 } });
  archive.on('error', (err) => {
    if (!res.headersSent) res.status(500).json({ error: err.message });
  });
  archive.pipe(res);

  archive.append(
    JSON.stringify(
      {
        caseCode: req.caseRecord.case_code,
        exportedAt: new Date().toISOString(),
        consentRecords: consentRecord,
        incidents,
        aiIndicators: indicators,
        timelineEvents: events,
        evidenceMetadata: evidenceList.map((e) => ({
          id: e.id,
          original_filename: e.original_filename,
          mime_type: e.mime_type,
          size_bytes: e.size_bytes,
          sha256_hash: e.sha256_hash,
          platform: e.platform,
          sender_username: e.sender_username,
          source_url: e.source_url,
          seen_at: e.seen_at,
          notes: e.notes,
          integrity_status: e.integrity_status
        }))
      },
      null,
      2
    ),
    { name: 'case-summary.json' }
  );

  archive.append(
    JSON.stringify({ verification: auditVerification, entries: auditLogs }, null, 2),
    { name: 'audit-log.json' }
  );

  archive.append(complaintPdf, { name: 'complaint-draft.pdf' });
  archive.append(certPdf, { name: 'section-63-part-a-draft.pdf' });

  for (const ev of evidenceList) {
    const result = decryptAndVerifyEvidence(ev);
    if (result.ok) {
      archive.append(result.buffer, {
        name: `evidence/${ev.sha256_hash.slice(0, 8)}_${ev.original_filename}`
      });
    } else {
      archive.append(
        `TAMPER ALERT: ${ev.original_filename} failed integrity check (${result.reason}).`,
        { name: `evidence/${ev.sha256_hash.slice(0, 8)}_${ev.original_filename}.TAMPER_ALERT.txt` }
      );
    }
  }

  await archive.finalize();
});

router.delete('/case', requireCaseAuth, (req, res) => {
  const schema = z.object({
    confirmCaseCode: z.string().trim().min(1)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || parsed.data.confirmCaseCode.toUpperCase() !== req.caseRecord.case_code) {
    return res.status(400).json({ error: 'Case ID confirmation does not match.' });
  }

  const db = getDb();
  const files = db.prepare('SELECT stored_filename FROM evidence WHERE case_id = ?').all(req.caseId);
  for (const f of files) {
    deleteVaultFile(f.stored_filename);
  }
  db.prepare('DELETE FROM cases WHERE id = ?').run(req.caseId);

  return res.json({ deleted: true, caseCode: req.caseRecord.case_code });
});

router.get('/next-steps', requireCaseAuth, (req, res) => {
  let state = {};
  try {
    state = JSON.parse(req.caseRecord.next_steps_state_json || '{}');
  } catch (_) {
    state = {};
  }
  return res.json(state);
});

router.put('/next-steps', requireCaseAuth, (req, res) => {
  const schema = z.object({
    answers: z.record(z.boolean()).optional(),
    acknowledgementNo: z.string().max(120).optional(),
    complaintDate: z.string().max(40).optional(),
    checklist: z.record(z.boolean()).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid next-steps payload' });
  }

  const db = getDb();
  const now = new Date().toISOString();
  const payload = JSON.stringify(parsed.data);

  db.prepare('UPDATE cases SET next_steps_state_json = ?, updated_at = ? WHERE id = ?')
    .run(payload, now, req.caseId);

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'next_steps_updated',
    entityType: 'case',
    entityId: req.caseId,
    summary: 'Updated next-step guidance answers and portal checklist'
  });

  return res.json(parsed.data);
});

module.exports = router;
