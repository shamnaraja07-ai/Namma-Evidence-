const { sha256Hex } = require('./cryptoService');

const GENESIS_HASH = '0'.repeat(64);

function computeAuditEntryHash({
  prevHash,
  caseId,
  seqNo,
  action,
  entityType,
  entityId,
  summary,
  metadataJson,
  createdAt
}) {
  const payload = [
    prevHash,
    caseId,
    String(seqNo),
    action,
    entityType || '',
    entityId || '',
    summary,
    metadataJson || '{}',
    createdAt
  ].join('|');
  return sha256Hex(payload);
}

function appendAuditLog(db, { caseId, action, entityType = null, entityId = null, summary, metadata = {} }) {
  const lastRow = db
    .prepare('SELECT seq_no, entry_hash FROM audit_log WHERE case_id = ? ORDER BY seq_no DESC LIMIT 1')
    .get(caseId);

  const seqNo = lastRow ? lastRow.seq_no + 1 : 1;
  const prevHash = lastRow ? lastRow.entry_hash : GENESIS_HASH;
  const createdAt = new Date().toISOString();
  const metadataJson = JSON.stringify(metadata || {});

  const entryHash = computeAuditEntryHash({
    prevHash,
    caseId,
    seqNo,
    action,
    entityType,
    entityId,
    summary,
    metadataJson,
    createdAt
  });

  db.prepare(`
    INSERT INTO audit_log (case_id, seq_no, action, entity_type, entity_id, summary, metadata_json, prev_hash, entry_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(caseId, seqNo, action, entityType, entityId, summary, metadataJson, prevHash, entryHash, createdAt);

  return {
    seq_no: seqNo,
    action,
    entity_type: entityType,
    entity_id: entityId,
    summary,
    metadata_json: metadataJson,
    prev_hash: prevHash,
    entry_hash: entryHash,
    created_at: createdAt
  };
}

function verifyAuditChain(db, caseId) {
  const rows = db
    .prepare('SELECT * FROM audit_log WHERE case_id = ? ORDER BY seq_no ASC')
    .all(caseId);

  if (rows.length === 0) {
    return {
      valid: true,
      totalEntries: 0,
      brokenAtSeq: null,
      reason: null,
      verifiedAt: new Date().toISOString()
    };
  }

  let expectedPrevHash = GENESIS_HASH;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (row.seq_no !== i + 1) {
      return {
        valid: false,
        totalEntries: rows.length,
        brokenAtSeq: row.seq_no,
        reason: `Sequence gap or out-of-order entry at seq ${row.seq_no} (expected ${i + 1})`,
        verifiedAt: new Date().toISOString()
      };
    }
    if (row.prev_hash !== expectedPrevHash) {
      return {
        valid: false,
        totalEntries: rows.length,
        brokenAtSeq: row.seq_no,
        reason: `Previous hash mismatch at seq ${row.seq_no}`,
        verifiedAt: new Date().toISOString()
      };
    }
    const recomputed = computeAuditEntryHash({
      prevHash: row.prev_hash,
      caseId: row.case_id,
      seqNo: row.seq_no,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      summary: row.summary,
      metadataJson: row.metadata_json,
      createdAt: row.created_at
    });
    if (recomputed !== row.entry_hash) {
      return {
        valid: false,
        totalEntries: rows.length,
        brokenAtSeq: row.seq_no,
        reason: `Entry hash tampered at seq ${row.seq_no}`,
        verifiedAt: new Date().toISOString()
      };
    }
    expectedPrevHash = row.entry_hash;
  }

  return {
    valid: true,
    totalEntries: rows.length,
    brokenAtSeq: null,
    headHash: expectedPrevHash,
    verifiedAt: new Date().toISOString()
  };
}

module.exports = {
  GENESIS_HASH,
  appendAuditLog,
  verifyAuditChain,
  computeAuditEntryHash
};
