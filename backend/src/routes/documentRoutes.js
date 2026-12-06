const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { getDb } = require('../db');
const { requireCaseAuth } = require('../middleware/auth');
const { generateComplaintDraft } = require('../services/complaintService');
const {
  generateComplaintPdfBuffer,
  generateSection63PartAPdfBuffer
} = require('../services/pdfService');
const { appendAuditLog } = require('../services/auditService');

const router = express.Router();

function loadCaseContext(db, caseRecord) {
  const caseId = caseRecord.id;
  const incidents = db.prepare('SELECT * FROM incidents WHERE case_id = ? ORDER BY created_at DESC').all(caseId);
  const indicators = db.prepare('SELECT * FROM ai_indicators WHERE case_id = ?').all(caseId);
  const evidenceList = db.prepare('SELECT * FROM evidence WHERE case_id = ? ORDER BY created_at ASC').all(caseId);
  const events = db.prepare('SELECT * FROM case_events WHERE case_id = ? ORDER BY event_date ASC').all(caseId);
  return { caseRecord, incidents, indicators, evidenceList, events };
}

router.get('/documents', requireCaseAuth, (req, res) => {
  const db = getDb();
  const docs = db.prepare('SELECT * FROM legal_documents WHERE case_id = ?').all(req.caseId);
  const mapped = {};
  for (const d of docs) {
    mapped[d.doc_type] = {
      id: d.id,
      title: d.title,
      content: JSON.parse(d.content_json),
      updatedAt: d.updated_at
    };
  }
  return res.json({ documents: mapped });
});

router.post('/documents/complaint/generate', requireCaseAuth, async (req, res) => {
  const db = getDb();
  const ctx = loadCaseContext(db, req.caseRecord);
  const draft = await generateComplaintDraft({
    ...ctx,
    complainantInfo: req.body?.complainantInfo || {}
  });

  const now = new Date().toISOString();
  const existing = db
    .prepare("SELECT id FROM legal_documents WHERE case_id = ? AND doc_type = 'complaint_draft'")
    .get(req.caseId);

  if (existing) {
    db.prepare('UPDATE legal_documents SET content_json = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(draft), now, existing.id);
  } else {
    db.prepare(`
      INSERT INTO legal_documents (id, case_id, doc_type, title, content_json, created_at, updated_at)
      VALUES (?, ?, 'complaint_draft', 'Bilingual Complaint Draft', ?, ?, ?)
    `).run(crypto.randomUUID(), req.caseId, JSON.stringify(draft), now, now);
  }

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'complaint_generated',
    entityType: 'legal_document',
    entityId: existing?.id || null,
    summary: `Generated bilingual complaint draft (${draft.provider})`
  });

  return res.json({ draft });
});

router.put('/documents/complaint', requireCaseAuth, (req, res) => {
  const schema = z.object({
    sections: z.record(z.string().max(15000))
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid complaint draft payload' });
  }

  const db = getDb();
  const now = new Date().toISOString();
  const existing = db
    .prepare("SELECT * FROM legal_documents WHERE case_id = ? AND doc_type = 'complaint_draft'")
    .get(req.caseId);

  const nextDraft = {
    provider: 'user-edited',
    disclaimer: 'Support draft only, not legal advice. Review before submission.',
    sections: {
      ...parsed.data.sections,
      caseCode: req.caseRecord.case_code,
      generatedAt: now
    }
  };

  if (existing) {
    db.prepare('UPDATE legal_documents SET content_json = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(nextDraft), now, existing.id);
  } else {
    db.prepare(`
      INSERT INTO legal_documents (id, case_id, doc_type, title, content_json, created_at, updated_at)
      VALUES (?, ?, 'complaint_draft', 'Bilingual Complaint Draft', ?, ?, ?)
    `).run(crypto.randomUUID(), req.caseId, JSON.stringify(nextDraft), now, now);
  }

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'complaint_edited',
    entityType: 'legal_document',
    entityId: existing?.id || null,
    summary: 'Saved victim edits to bilingual complaint draft'
  });

  return res.json({ draft: nextDraft });
});

router.get('/documents/complaint/pdf', requireCaseAuth, async (req, res) => {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM legal_documents WHERE case_id = ? AND doc_type = 'complaint_draft'")
    .get(req.caseId);

  let draft;
  if (existing) {
    draft = JSON.parse(existing.content_json);
  } else {
    draft = await generateComplaintDraft(loadCaseContext(db, req.caseRecord));
  }

  const pdfBuffer = await generateComplaintPdfBuffer(draft);

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'complaint_exported',
    entityType: 'legal_document',
    entityId: existing?.id || null,
    summary: 'Exported bilingual complaint draft as PDF (with Noto Sans Tamil font)'
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${req.caseRecord.case_code}-complaint-draft.pdf"`
  );
  return res.send(pdfBuffer);
});

router.get('/documents/section63/prefill', requireCaseAuth, (req, res) => {
  const db = getDb();
  const evidenceList = db
    .prepare('SELECT id, original_filename, platform, sender_username, source_url, seen_at, sha256_hash FROM evidence WHERE case_id = ? ORDER BY created_at ASC')
    .all(req.caseId);

  const savedRow = db
    .prepare("SELECT * FROM legal_documents WHERE case_id = ? AND doc_type = 'section_63_part_a'")
    .get(req.caseId);

  const saved = savedRow ? JSON.parse(savedRow.content_json) : {};
  const firstEvidence = evidenceList[0] || {};

  const prefilled = {
    caseCode: req.caseRecord.case_code,
    partyName: saved.partyName || '',
    partyRole: saved.partyRole || 'Owner and regular user of personal mobile/computer device',
    partyAddress: saved.partyAddress || '',
    deviceDetails: saved.deviceDetails || '',
    sourceDetails:
      saved.sourceDetails ||
      [firstEvidence.platform, firstEvidence.sender_username, firstEvidence.source_url]
        .filter(Boolean)
        .join(' | '),
    captureDateTime: saved.captureDateTime || firstEvidence.seen_at || '',
    hashAlgorithm: 'SHA-256',
    hashValue: saved.hashValue || firstEvidence.sha256_hash || '',
    declarationText:
      saved.declarationText ||
      'I hereby state that the electronic record(s) described above were produced/captured from a computer or communication device regularly used and lawfully controlled by me in the ordinary course of activities, and the device was operating properly at the material time.'
  };

  const missingFields = [];
  if (!prefilled.partyName.trim()) missingFields.push('partyName');
  if (!prefilled.deviceDetails.trim()) missingFields.push('deviceDetails');
  if (!prefilled.sourceDetails.trim()) missingFields.push('sourceDetails');
  if (!prefilled.captureDateTime.trim()) missingFields.push('captureDateTime');
  if (!prefilled.hashValue.trim()) missingFields.push('hashValue');

  return res.json({
    partA: prefilled,
    evidenceList,
    missingFields,
    partBNotice: 'Part B is to be completed by the expert. Namma Evidence never generates or signs Part B.',
    legalNotice: 'Check the current BSA 2023 Schedule on IndiaCode and consult a lawyer.'
  });
});

router.put('/documents/section63', requireCaseAuth, (req, res) => {
  const schema = z.object({
    partyName: z.string().max(240).optional().default(''),
    partyRole: z.string().max(240).optional().default(''),
    partyAddress: z.string().max(500).optional().default(''),
    deviceDetails: z.string().max(400).optional().default(''),
    sourceDetails: z.string().max(400).optional().default(''),
    captureDateTime: z.string().max(80).optional().default(''),
    hashAlgorithm: z.literal('SHA-256').optional().default('SHA-256'),
    hashValue: z.string().max(128).optional().default(''),
    declarationText: z.string().max(4000).optional().default('')
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid Section 63 Part A data' });
  }

  const db = getDb();
  const now = new Date().toISOString();
  const payload = { ...parsed.data, caseCode: req.caseRecord.case_code };

  const existing = db
    .prepare("SELECT id FROM legal_documents WHERE case_id = ? AND doc_type = 'section_63_part_a'")
    .get(req.caseId);

  if (existing) {
    db.prepare('UPDATE legal_documents SET content_json = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(payload), now, existing.id);
  } else {
    db.prepare(`
      INSERT INTO legal_documents (id, case_id, doc_type, title, content_json, created_at, updated_at)
      VALUES (?, ?, 'section_63_part_a', 'Section 63 BSA Part A Draft', ?, ?, ?)
    `).run(crypto.randomUUID(), req.caseId, JSON.stringify(payload), now, now);
  }

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'certificate_saved',
    entityType: 'legal_document',
    entityId: existing?.id || null,
    summary: 'Saved Section 63 (BSA 2023) Part A draft fields'
  });

  return res.json({ partA: payload });
});

router.get('/documents/section63/pdf', requireCaseAuth, async (req, res) => {
  const db = getDb();
  const evidenceList = db
    .prepare('SELECT id, original_filename, seen_at, sha256_hash FROM evidence WHERE case_id = ? ORDER BY created_at ASC')
    .all(req.caseId);
  const existing = db
    .prepare("SELECT * FROM legal_documents WHERE case_id = ? AND doc_type = 'section_63_part_a'")
    .get(req.caseId);

  const certData = existing
    ? JSON.parse(existing.content_json)
    : {
        caseCode: req.caseRecord.case_code,
        hashAlgorithm: 'SHA-256',
        hashValue: evidenceList[0]?.sha256_hash || ''
      };
  certData.caseCode = req.caseRecord.case_code;
  certData.evidenceItems = evidenceList;

  const pdfBuffer = await generateSection63PartAPdfBuffer(certData);

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'certificate_exported',
    entityType: 'legal_document',
    entityId: existing?.id || null,
    summary: 'Exported Section 63 Part A watermarked DRAFT PDF'
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${req.caseRecord.case_code}-section63-part-a-DRAFT.pdf"`
  );
  return res.send(pdfBuffer);
});

module.exports = router;
