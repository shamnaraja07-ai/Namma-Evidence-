const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { hashSecret, encryptAndStoreEvidence, deleteVaultFile } = require('./cryptoService');
const { appendAuditLog } = require('./auditService');
const { analyzeIncidentText } = require('./aiScreeningService');
const { generateComplaintDraft } = require('./complaintService');

const DEMO_CASE_CODE = 'NE-DEMO-2026';

/**
 * Generates a clean synthetic PNG buffer (valid PNG signature + IHDR + IDAT + IEND)
 * depicting no real person or intimate image — purely synthetic text metadata placeholder.
 */
function createSyntheticEvidencePngBuffer() {
  // Valid 1x1 dark PNG so magic-byte sniffing and image preview work cleanly without any real person/intimate data
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC',
    'base64'
  );
}

function createSyntheticChatExportBuffer() {
  const content = [
    '[SYNTHETIC DEMO CHAT EXPORT - NO REAL DATA]',
    'Platform: Instagram Direct Messages',
    'Suspected Fake Account: @priya.official.fake99',
    '2026-11-28 21:14 - @priya.official.fake99: Un photos ellam en kitta irukku. 10000 Rs GPay pannu illana college group la poduven.',
    '2026-11-28 21:16 - @priya.official.fake99: Naளைக்குள்ள பணம் அனுப்பலனா உன் அப்பா அம்மாவுக்கு அனுப்பிடுவேன். Block panna romba problem aagum.',
    '2026-11-29 09:05 - @priya.official.fake99: Hostel pakkathula wait panren, reply pannu.'
  ].join('\n');
  return Buffer.from(content, 'utf8');
}

async function ensureDemoCase(db, customVaultDir) {
  const existing = db.prepare('SELECT * FROM cases WHERE case_code = ?').get(DEMO_CASE_CODE);
  if (existing) {
    return existing;
  }

  const now = new Date().toISOString();
  const caseId = crypto.randomUUID();

  db.prepare(`
    INSERT INTO cases (id, case_code, is_demo, retention_days, expires_at, last_integrity_check_at, last_integrity_status, next_steps_state_json, created_at, updated_at)
    VALUES (?, ?, 1, NULL, NULL, ?, 'verified', ?, ?, ?)
  `).run(
    caseId,
    DEMO_CASE_CODE,
    now,
    JSON.stringify({
      answers: {
        immediateDanger: false,
        onlineThreatOrBlackmail: true,
        financialFraud: true,
        intimateImageAdult: false,
        intimateImageMinor: false,
        collegeSetting: true
      },
      acknowledgementNo: 'DEMO-ACK-2026-001',
      complaintDate: '2026-11-30',
      checklist: {
        savedScreenshots: true,
        recordedHashes: true,
        filedCybercrime: false,
        contactedIcc: true
      }
    }),
    now,
    now
  );

  const passHash = await hashSecret('DemoPassphrase2026!');
  const recHash = await hashSecret('NR-DEMO-2026-SAFE');
  db.prepare(`
    INSERT INTO access_keys (id, case_id, passphrase_hash, recovery_hash, recovery_used, failed_attempts, locked_until, created_at, updated_at)
    VALUES (?, ?, ?, ?, 0, 0, NULL, ?, ?)
  `).run(crypto.randomUUID(), caseId, passHash, recHash, now, now);

  db.prepare(`
    INSERT INTO consent_records (id, case_id, consent_version, consent_text_summary, accepted, accepted_at, language)
    VALUES (?, ?, 'v1.0-synthetic-demo', 'Synthetic demo consent record for college student fake Instagram blackmail scenario.', 1, ?, 'ta')
  `).run(crypto.randomUUID(), caseId, now);

  appendAuditLog(db, {
    caseId,
    action: 'case_created',
    entityType: 'case',
    entityId: caseId,
    summary: 'Synthetic demo case initialized (college student / fake Instagram account)',
    metadata: { isDemo: true }
  });

  const narrative =
    'SYNTHETIC DEMO: Naan Chennai-la engineering college padikkiren. @priya.official.fake99 nu oru fake Instagram account create panni en photo-va DP-a vechu, "10000 Rs GPay pannu illana edited photo-va college group la viral panniduven, parents ku anuppuven" nu blackmail panranga. Hostel pakkathula varuven nu miratturanga. https://instagram.com/priya.official.fake99 (2026-11-28).';

  const analysis = await analyzeIncidentText(narrative);
  const incidentId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO incidents (id, case_id, narrative, detected_language, incident_type, platform, first_seen_date, profile_or_handle, extracted_entities_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'blackmail', 'Instagram', '2026-11-28', '@priya.official.fake99', ?, ?, ?)
  `).run(
    incidentId,
    caseId,
    narrative,
    analysis.detectedLanguage,
    JSON.stringify(analysis.extractedEntities),
    now,
    now
  );

  for (const ind of analysis.indicators) {
    db.prepare(`
      INSERT INTO ai_indicators (id, case_id, incident_id, category, confidence, score, triggers_json, explanation, status, user_note, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'accepted', 'Demo pre-accepted indicator', ?, ?)
    `).run(
      crypto.randomUUID(),
      caseId,
      incidentId,
      ind.category,
      ind.confidence,
      ind.score,
      JSON.stringify(ind.triggers),
      ind.explanation,
      now,
      now
    );
  }

  appendAuditLog(db, {
    caseId,
    action: 'incident_saved',
    entityType: 'incident',
    entityId: incidentId,
    summary: 'Saved synthetic incident narrative and ran screening'
  });

  // Store 2 synthetic evidence items encrypted at rest
  const pngBuffer = createSyntheticEvidencePngBuffer();
  const ev1Id = crypto.randomUUID();
  const enc1 = encryptAndStoreEvidence(pngBuffer, caseId, ev1Id, customVaultDir);
  db.prepare(`
    INSERT INTO evidence (id, case_id, original_filename, stored_filename, mime_type, size_bytes, sha256_hash, enc_iv, enc_auth_tag, platform, sender_username, source_url, seen_at, notes, integrity_status, last_verified_at, created_at)
    VALUES (?, ?, 'synthetic_ig_profile_placeholder.png', ?, 'image/png', ?, ?, ?, ?, 'Instagram', '@priya.official.fake99', 'https://instagram.com/priya.official.fake99', '2026-11-28T21:10:00', 'Synthetic placeholder image (no real person) showing fake account metadata.', 'verified', ?, ?)
  `).run(
    ev1Id,
    caseId,
    enc1.storedFilename,
    pngBuffer.length,
    enc1.sha256Hash,
    enc1.encIv,
    enc1.encAuthTag,
    now,
    now
  );

  appendAuditLog(db, {
    caseId,
    action: 'evidence_uploaded',
    entityType: 'evidence',
    entityId: ev1Id,
    summary: 'Uploaded synthetic_ig_profile_placeholder.png with SHA-256 verification',
    metadata: { sha256: enc1.sha256Hash }
  });

  const txtBuffer = createSyntheticChatExportBuffer();
  const ev2Id = crypto.randomUUID();
  const enc2 = encryptAndStoreEvidence(txtBuffer, caseId, ev2Id, customVaultDir);
  db.prepare(`
    INSERT INTO evidence (id, case_id, original_filename, stored_filename, mime_type, size_bytes, sha256_hash, enc_iv, enc_auth_tag, platform, sender_username, source_url, seen_at, notes, integrity_status, last_verified_at, created_at)
    VALUES (?, ?, 'synthetic_dm_transcript.txt', ?, 'text/plain', ?, ?, ?, ?, 'Instagram', '@priya.official.fake99', 'https://instagram.com/direct/inbox', '2026-11-28T21:14:00', 'Synthetic Tanglish/Tamil extortion message transcript.', 'verified', ?, ?)
  `).run(
    ev2Id,
    caseId,
    enc2.storedFilename,
    txtBuffer.length,
    enc2.sha256Hash,
    enc2.encIv,
    enc2.encAuthTag,
    now,
    now
  );

  appendAuditLog(db, {
    caseId,
    action: 'evidence_uploaded',
    entityType: 'evidence',
    entityId: ev2Id,
    summary: 'Uploaded synthetic_dm_transcript.txt with SHA-256 verification',
    metadata: { sha256: enc2.sha256Hash }
  });

  const demoEvents = [
    {
      title: 'Fake Instagram profile spotted by classmate',
      description: 'Account @priya.official.fake99 created using synthetic college profile photo.',
      eventDate: '2026-11-28T18:30:00',
      eventType: 'incident',
      platform: 'Instagram',
      evidenceId: ev1Id
    },
    {
      title: 'Extortion DM demanding ₹10,000 via GPay',
      description: 'Threatened to circulate morphed photos to college group and parents.',
      eventDate: '2026-11-28T21:14:00',
      eventType: 'blackmail',
      platform: 'Instagram',
      evidenceId: ev2Id
    },
    {
      title: 'Physical intimidation near college hostel',
      description: 'Message claimed perpetrator is waiting outside hostel gate.',
      eventDate: '2026-11-29T09:05:00',
      eventType: 'threat',
      platform: 'Instagram',
      evidenceId: null
    }
  ];

  for (const ev of demoEvents) {
    db.prepare(`
      INSERT INTO case_events (id, case_id, title, description, event_date, event_type, platform, source, evidence_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'system', ?, ?, ?)
    `).run(crypto.randomUUID(), caseId, ev.title, ev.description, ev.eventDate, ev.eventType, ev.platform, ev.evidenceId, now, now);
  }

  const caseRow = db.prepare('SELECT * FROM cases WHERE id = ?').get(caseId);
  const draft = await generateComplaintDraft({
    caseRecord: caseRow,
    incidents: db.prepare('SELECT * FROM incidents WHERE case_id = ?').all(caseId),
    indicators: db.prepare('SELECT * FROM ai_indicators WHERE case_id = ?').all(caseId),
    evidenceList: db.prepare('SELECT * FROM evidence WHERE case_id = ?').all(caseId),
    events: db.prepare('SELECT * FROM case_events WHERE case_id = ?').all(caseId),
    complainantInfo: {
      name: 'Student A (Synthetic Demo)',
      city: 'Chennai, Tamil Nadu'
    }
  });

  db.prepare(`
    INSERT INTO legal_documents (id, case_id, doc_type, title, content_json, created_at, updated_at)
    VALUES (?, ?, 'complaint_draft', 'Bilingual Complaint Draft (Demo)', ?, ?, ?)
  `).run(crypto.randomUUID(), caseId, JSON.stringify(draft), now, now);

  db.prepare(`
    INSERT INTO legal_documents (id, case_id, doc_type, title, content_json, created_at, updated_at)
    VALUES (?, ?, 'section_63_part_a', 'Section 63 BSA Part A Draft (Demo)', ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    caseId,
    JSON.stringify({
      caseCode: DEMO_CASE_CODE,
      partyName: 'Student A (Synthetic Demo)',
      partyRole: 'Owner and regular user of personal mobile device',
      partyAddress: 'College Hostel, Chennai (Synthetic)',
      deviceDetails: 'Android Smartphone (Model: Synthetic Demo Phone, Android 14)',
      sourceDetails: 'Instagram app (@priya.official.fake99)',
      captureDateTime: '2026-11-28T21:20:00',
      hashAlgorithm: 'SHA-256',
      hashValue: enc2.sha256Hash,
      declarationText:
        'I hereby state that the electronic record(s) listed above were captured from my personal device regularly used and lawfully controlled by me, while operating properly at the material time.'
    }),
    now,
    now
  );

  return caseRow;
}

module.exports = {
  DEMO_CASE_CODE,
  ensureDemoCase
};
