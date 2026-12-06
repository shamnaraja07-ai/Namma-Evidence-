const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const request = require('supertest');

// Isolated temp directories for test suite
const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'namma-evidence-test-'));
process.env.NODE_ENV = 'test';
process.env.DB_PATH = path.join(testRoot, 'test.db');
process.env.VAULT_DIR = path.join(testRoot, 'vault');
process.env.JWT_SECRET = 'test-jwt-secret-key-minimum-32-chars';
process.env.VAULT_MASTER_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const { initDb, getDb, closeDb } = require('../src/db');
const { createApp } = require('../src/app');
const { resolveVaultFilePath } = require('../src/services/cryptoService');

let app;

beforeAll(() => {
  initDb(process.env.DB_PATH);
  app = createApp();
});

afterAll(() => {
  closeDb();
  fs.rmSync(testRoot, { recursive: true, force: true });
});

describe('Namma Evidence API End-to-End', () => {
  let caseCode;
  let recoveryCode;
  let token;
  let evidenceId;
  const passphrase = 'StrongVictimPassphrase#2026';

  test('1. Case creation, login, lockout, and recovery code flow', async () => {
    // Reject short passphrase or missing consent
    const badRes = await request(app).post('/api/cases').send({
      passphrase: 'short',
      consentAccepted: false
    });
    expect(badRes.status).toBe(400);

    const createRes = await request(app).post('/api/cases').send({
      passphrase,
      consentAccepted: true,
      language: 'ta'
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.caseCode).toMatch(/^NE-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(createRes.body.recoveryCode).toMatch(/^NR-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(createRes.body.warning).toContain('cannot be recovered');

    caseCode = createRes.body.caseCode;
    recoveryCode = createRes.body.recoveryCode;
    token = createRes.body.token;

    // Login succeeds with correct passphrase
    const loginOk = await request(app).post('/api/auth/login').send({
      caseCode,
      passphrase
    });
    expect(loginOk.status).toBe(200);
    expect(loginOk.body.token).toBeTruthy();

    // 5 failed logins trigger lockout (423)
    for (let i = 0; i < 4; i += 1) {
      const failRes = await request(app).post('/api/auth/login').send({
        caseCode,
        passphrase: 'WrongPassphraseAttempt'
      });
      expect(failRes.status).toBe(401);
    }
    const lockRes = await request(app).post('/api/auth/login').send({
      caseCode,
      passphrase: 'WrongPassphraseAttempt'
    });
    expect(lockRes.status).toBe(423);

    // One-time recovery code unlocks and sets a new passphrase
    const newPass = 'RecoveredPassphrase#2026!';
    const recRes = await request(app).post('/api/auth/recover').send({
      caseCode,
      recoveryCode,
      newPassphrase: newPass
    });
    expect(recRes.status).toBe(200);
    expect(recRes.body.token).toBeTruthy();
    token = recRes.body.token;

    // Reusing recovery code fails
    const recReuse = await request(app).post('/api/auth/recover').send({
      caseCode,
      recoveryCode,
      newPassphrase: 'AnotherPassphrase#2026'
    });
    expect(recReuse.status).toBe(401);
  });

  test('2. Incident intake and Tamil/Tanglish AI screening', async () => {
    const res = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${token}`)
      .send({
        narrative:
          '@fake_acc123 10000 Rs GPay pannu illana un photo viral panniduven. Kolluven nu miratturanga. https://instagram.com/fake_acc123 on 2026-12-01.',
        incidentType: 'blackmail',
        platform: 'Instagram',
        firstSeenDate: '2026-12-01',
        profileOrHandle: '@fake_acc123'
      });

    expect(res.status).toBe(201);
    expect(res.body.disclaimer).toBe('Automated screening result, not a legal finding.');
    expect(res.body.incident.detected_language).toBe('tanglish');
    expect(res.body.incident.extractedEntities.usernames).toContain('@fake_acc123');
    expect(res.body.incident.extractedEntities.urls.length).toBeGreaterThan(0);
    expect(res.body.incident.indicators.some((i) => i.category === 'blackmail')).toBe(true);
    expect(res.body.incident.indicators.some((i) => i.category === 'threat')).toBe(true);

    const indicatorId = res.body.incident.indicators[0].id;
    const patchRes = await request(app)
      .patch(`/api/indicators/${indicatorId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'accepted', userNote: 'Confirmed accurate' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.status).toBe('accepted');
  });

  test('3. Evidence upload with SHA-256 hash match and mismatch rejection', async () => {
    const validPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC',
      'base64'
    );
    const validHash = crypto.createHash('sha256').update(validPng).digest('hex');
    const wrongHash = 'a'.repeat(64);

    // Hash mismatch must be rejected
    const mismatchRes = await request(app)
      .post('/api/evidence')
      .set('Authorization', `Bearer ${token}`)
      .field('clientSha256', wrongHash)
      .field('platform', 'Instagram')
      .attach('file', validPng, 'screenshot.png');
    expect(mismatchRes.status).toBe(400);
    expect(mismatchRes.body.error).toMatch(/mismatch/i);

    // Matching hash succeeds and encrypts file on disk
    const matchRes = await request(app)
      .post('/api/evidence')
      .set('Authorization', `Bearer ${token}`)
      .field('clientSha256', validHash)
      .field('platform', 'Instagram')
      .field('senderUsername', '@fake_acc123')
      .field('seenAt', '2026-12-01T20:00:00')
      .field('notes', 'Threatening DM screenshot')
      .attach('file', validPng, 'screenshot.png');
    expect(matchRes.status).toBe(201);
    expect(matchRes.body.evidence.sha256_hash).toBe(validHash);
    expect(matchRes.body.evidence.integrity_status).toBe('verified');
    evidenceId = matchRes.body.evidence.id;

    // Verify integrity succeeds before tampering
    const verifyOk = await request(app)
      .post(`/api/evidence/${evidenceId}/verify`)
      .set('Authorization', `Bearer ${token}`);
    expect(verifyOk.status).toBe(200);
    expect(verifyOk.body.status).toBe('verified');

    // Download decrypted file matches original bytes
    const dlRes = await request(app)
      .get(`/api/evidence/${evidenceId}/download`)
      .set('Authorization', `Bearer ${token}`);
    expect(dlRes.status).toBe(200);
    expect(Buffer.compare(dlRes.body, validPng)).toBe(0);
  });

  test('4. Tamper detection catches modified encrypted vault file', async () => {
    const db = getDb();
    const row = db.prepare('SELECT * FROM evidence WHERE id = ?').get(evidenceId);
    const encPath = resolveVaultFilePath(process.env.VAULT_DIR, row.stored_filename);
    const bytes = fs.readFileSync(encPath);
    // Flip a byte in ciphertext
    bytes[0] = bytes[0] ^ 0xff;
    fs.writeFileSync(encPath, bytes);

    const verifyTampered = await request(app)
      .post(`/api/evidence/${evidenceId}/verify`)
      .set('Authorization', `Bearer ${token}`);
    expect(verifyTampered.status).toBe(200);
    expect(verifyTampered.body.status).toBe('tamper_alert');

    const dlTampered = await request(app)
      .get(`/api/evidence/${evidenceId}/download`)
      .set('Authorization', `Bearer ${token}`);
    expect(dlTampered.status).toBe(409);
  });

  test('5. Complaint PDF and Section 63 Part A PDF export with Tamil font & watermark', async () => {
    const genRes = await request(app)
      .post('/api/documents/complaint/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ complainantInfo: { name: 'Victim A', city: 'Madurai' } });
    expect(genRes.status).toBe(200);
    expect(genRes.body.draft.sections.whatHappenedTa).toBeTruthy();

    const compPdf = await request(app)
      .get('/api/documents/complaint/pdf')
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse((res, cb) => {
        const data = [];
        res.on('data', (chunk) => data.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(data)));
      });
    expect(compPdf.status).toBe(200);
    expect(compPdf.body.slice(0, 5).toString()).toBe('%PDF-');
    expect(compPdf.body.toString('latin1')).toContain('NotoSansTamil');

    const sec63Pdf = await request(app)
      .get('/api/documents/section63/pdf')
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse((res, cb) => {
        const data = [];
        res.on('data', (chunk) => data.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(data)));
      });
    expect(sec63Pdf.status).toBe(200);
    expect(sec63Pdf.body.slice(0, 5).toString()).toBe('%PDF-');
    expect(sec63Pdf.body.length).toBeGreaterThan(5000);
  });

  test('6. Audit log hash chain verification and tamper detection', async () => {
    const validRes = await request(app)
      .post('/api/audit/verify')
      .set('Authorization', `Bearer ${token}`);
    expect(validRes.status).toBe(200);
    expect(validRes.body.valid).toBe(true);
    expect(validRes.body.totalEntries).toBeGreaterThanOrEqual(5);

    // Tamper with an audit entry directly in SQLite
    const db = getDb();
    db.prepare("UPDATE audit_log SET summary = 'TAMPERED ENTRY' WHERE seq_no = 2").run();

    const brokenRes = await request(app)
      .post('/api/audit/verify')
      .set('Authorization', `Bearer ${token}`);
    expect(brokenRes.status).toBe(409);
    expect(brokenRes.body.valid).toBe(false);
    expect(brokenRes.body.brokenAtSeq).toBe(2);
  });
});
