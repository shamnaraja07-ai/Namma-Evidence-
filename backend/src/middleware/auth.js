const jwt = require('jsonwebtoken');
const config = require('../config');
const { getDb } = require('../db');
const { deleteVaultFile } = require('../services/cryptoService');

function signCaseToken(caseRecord) {
  return jwt.sign(
    {
      caseId: caseRecord.id,
      caseCode: caseRecord.case_code,
      isDemo: Boolean(caseRecord.is_demo)
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

function purgeExpiredCase(db, caseId) {
  const files = db.prepare('SELECT stored_filename FROM evidence WHERE case_id = ?').all(caseId);
  for (const f of files) {
    deleteVaultFile(f.stored_filename);
  }
  db.prepare('DELETE FROM cases WHERE id = ?').run(caseId);
}

function requireCaseAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  let token = '';
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const db = getDb();
    const caseRecord = db.prepare('SELECT * FROM cases WHERE id = ?').get(payload.caseId);
    if (!caseRecord) {
      return res.status(401).json({ error: 'Case not found or deleted' });
    }
    if (caseRecord.expires_at && new Date(caseRecord.expires_at).getTime() <= Date.now()) {
      purgeExpiredCase(db, caseRecord.id);
      return res.status(401).json({ error: 'Case retention period expired and data was permanently deleted' });
    }
    req.caseRecord = caseRecord;
    req.caseId = caseRecord.id;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

module.exports = {
  signCaseToken,
  requireCaseAuth,
  purgeExpiredCase
};
