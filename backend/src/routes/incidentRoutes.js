const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { getDb } = require('../db');
const { requireCaseAuth } = require('../middleware/auth');
const { analyzeIncidentText } = require('../services/aiScreeningService');
const { appendAuditLog } = require('../services/auditService');

const router = express.Router();

const analyzeSchema = z.object({
  text: z.string().min(3, 'Please provide incident text to analyze').max(20000),
  incidentId: z.string().uuid().optional(),
  saveIndicators: z.boolean().optional().default(false)
});

const incidentSchema = z.object({
  narrative: z.string().min(5, 'Incident description is required').max(20000),
  incidentType: z.enum([
    'threat',
    'blackmail',
    'fake_profile',
    'morphed_or_leaked_image',
    'stalking',
    'other'
  ]),
  platform: z.string().max(120).optional().default(''),
  firstSeenDate: z.string().max(40).optional().default(''),
  profileOrHandle: z.string().max(240).optional().default('')
});

const indicatorUpdateSchema = z.object({
  status: z.enum(['pending', 'accepted', 'edited', 'dismissed']),
  category: z.enum(['threat', 'blackmail', 'sexual_harassment', 'body_shaming', 'abuse']).optional(),
  confidence: z.enum(['Low', 'Medium', 'High']).optional(),
  userNote: z.string().max(500).optional()
});

router.post('/analyze', requireCaseAuth, async (req, res) => {
  const parsed = analyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid text' });
  }

  const db = getDb();
  const result = await analyzeIncidentText(parsed.data.text);
  const savedIndicators = [];

  if (parsed.data.saveIndicators) {
    const now = new Date().toISOString();
    if (parsed.data.incidentId) {
      db.prepare('DELETE FROM ai_indicators WHERE case_id = ? AND incident_id = ?')
        .run(req.caseId, parsed.data.incidentId);
    }
    for (const ind of result.indicators) {
      const id = crypto.randomUUID();
      db.prepare(`
        INSERT INTO ai_indicators (id, case_id, incident_id, category, confidence, score, triggers_json, explanation, status, user_note, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?, ?)
      `).run(
        id,
        req.caseId,
        parsed.data.incidentId || null,
        ind.category,
        ind.confidence,
        ind.score,
        JSON.stringify(ind.triggers || []),
        ind.explanation || '',
        now,
        now
      );
      savedIndicators.push({ id, ...ind, status: 'pending' });
    }

    appendAuditLog(db, {
      caseId: req.caseId,
      action: 'ai_analyzed',
      entityType: 'incident',
      entityId: parsed.data.incidentId || null,
      summary: `Ran AI screening (${result.provider}): ${result.indicators.length} indicator(s) detected`
    });
  }

  return res.json({
    ...result,
    indicators: savedIndicators.length > 0 ? savedIndicators : result.indicators
  });
});

router.get('/incidents', requireCaseAuth, (req, res) => {
  const db = getDb();
  const incidents = db
    .prepare('SELECT * FROM incidents WHERE case_id = ? ORDER BY created_at DESC')
    .all(req.caseId);
  const indicators = db
    .prepare('SELECT * FROM ai_indicators WHERE case_id = ? ORDER BY score DESC')
    .all(req.caseId);

  const formattedIncidents = incidents.map((inc) => ({
    ...inc,
    extractedEntities: JSON.parse(inc.extracted_entities_json || '{}'),
    indicators: indicators
      .filter((ind) => ind.incident_id === inc.id)
      .map((ind) => ({
        ...ind,
        triggers: JSON.parse(ind.triggers_json || '[]')
      }))
  }));

  const unlinkedIndicators = indicators
    .filter((ind) => !ind.incident_id)
    .map((ind) => ({
      ...ind,
      triggers: JSON.parse(ind.triggers_json || '[]')
    }));

  return res.json({ incidents: formattedIncidents, unlinkedIndicators });
});

router.post('/incidents', requireCaseAuth, async (req, res) => {
  const parsed = incidentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid incident payload' });
  }

  const db = getDb();
  const { narrative, incidentType, platform, firstSeenDate, profileOrHandle } = parsed.data;
  const analysis = await analyzeIncidentText(narrative);
  const incidentId = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO incidents (id, case_id, narrative, detected_language, incident_type, platform, first_seen_date, profile_or_handle, extracted_entities_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    incidentId,
    req.caseId,
    narrative,
    analysis.detectedLanguage,
    incidentType,
    platform,
    firstSeenDate,
    profileOrHandle,
    JSON.stringify(analysis.extractedEntities),
    now,
    now
  );

  const storedIndicators = [];
  for (const ind of analysis.indicators) {
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO ai_indicators (id, case_id, incident_id, category, confidence, score, triggers_json, explanation, status, user_note, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?, ?)
    `).run(
      id,
      req.caseId,
      incidentId,
      ind.category,
      ind.confidence,
      ind.score,
      JSON.stringify(ind.triggers || []),
      ind.explanation || '',
      now,
      now
    );
    storedIndicators.push({
      id,
      incident_id: incidentId,
      category: ind.category,
      confidence: ind.confidence,
      score: ind.score,
      triggers: ind.triggers || [],
      explanation: ind.explanation,
      status: 'pending',
      user_note: null
    });
  }

  // Add automatic timeline event for the reported incident
  db.prepare(`
    INSERT INTO case_events (id, case_id, title, description, event_date, event_type, platform, source, evidence_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'incident', NULL, ?, ?)
  `).run(
    crypto.randomUUID(),
    req.caseId,
    `Incident reported: ${incidentType.replace(/_/g, ' ')}`,
    profileOrHandle ? `Reported account/source: ${profileOrHandle}` : 'Incident narrative logged by victim.',
    firstSeenDate ? `${firstSeenDate}T00:00:00` : now,
    incidentType === 'blackmail' ? 'blackmail' : incidentType === 'threat' ? 'threat' : 'incident',
    platform || 'Online',
    now,
    now
  );

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'incident_saved',
    entityType: 'incident',
    entityId: incidentId,
    summary: `Saved incident (${incidentType}) on ${platform || 'online'} and screened ${storedIndicators.length} indicator(s)`
  });

  return res.status(201).json({
    incident: {
      id: incidentId,
      narrative,
      detected_language: analysis.detectedLanguage,
      incident_type: incidentType,
      platform,
      first_seen_date: firstSeenDate,
      profile_or_handle: profileOrHandle,
      extractedEntities: analysis.extractedEntities,
      indicators: storedIndicators,
      created_at: now
    },
    disclaimer: analysis.disclaimer
  });
});

router.patch('/indicators/:id', requireCaseAuth, (req, res) => {
  const parsed = indicatorUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid indicator update' });
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM ai_indicators WHERE id = ? AND case_id = ?')
    .get(req.params.id, req.caseId);
  if (!existing) {
    return res.status(404).json({ error: 'Indicator not found' });
  }

  const now = new Date().toISOString();
  const nextCategory = parsed.data.category || existing.category;
  const nextConfidence = parsed.data.confidence || existing.confidence;
  const nextNote = parsed.data.userNote !== undefined ? parsed.data.userNote : existing.user_note;

  db.prepare(`
    UPDATE ai_indicators
    SET status = ?, category = ?, confidence = ?, user_note = ?, updated_at = ?
    WHERE id = ? AND case_id = ?
  `).run(parsed.data.status, nextCategory, nextConfidence, nextNote, now, req.params.id, req.caseId);

  appendAuditLog(db, {
    caseId: req.caseId,
    action: 'indicator_updated',
    entityType: 'ai_indicator',
    entityId: req.params.id,
    summary: `Updated AI indicator (${nextCategory}) status to ${parsed.data.status}`,
    metadata: { status: parsed.data.status, category: nextCategory, confidence: nextConfidence }
  });

  const updated = db.prepare('SELECT * FROM ai_indicators WHERE id = ?').get(req.params.id);
  return res.json({
    ...updated,
    triggers: JSON.parse(updated.triggers_json || '[]')
  });
});

module.exports = router;
