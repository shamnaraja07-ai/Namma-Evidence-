const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const config = require('../config');

const SAFE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function randomFromAlphabet(length) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += SAFE_ALPHABET[bytes[i] % SAFE_ALPHABET.length];
  }
  return out;
}

function generateCaseCode() {
  return `NE-${randomFromAlphabet(4)}-${randomFromAlphabet(4)}`;
}

function generateRecoveryCode() {
  return `NR-${randomFromAlphabet(4)}-${randomFromAlphabet(4)}-${randomFromAlphabet(4)}`;
}

async function hashSecret(secret) {
  return bcrypt.hash(secret, 10);
}

async function verifySecret(secret, hash) {
  return bcrypt.compare(secret, hash);
}

function sha256Hex(bufferOrString) {
  return crypto.createHash('sha256').update(bufferOrString).digest('hex');
}

function deriveFileKey(caseId, evidenceId) {
  const derived = crypto.hkdfSync(
    'sha256',
    config.vaultMasterKey,
    Buffer.from(caseId, 'utf8'),
    Buffer.from(`namma-evidence:${evidenceId}`, 'utf8'),
    32
  );
  return Buffer.from(derived);
}

function resolveVaultFilePath(vaultDir, storedFilename) {
  // Strict path traversal prevention: only allow safe UUID.enc filenames
  if (!/^[a-zA-Z0-9_-]+\.enc$/.test(storedFilename)) {
    throw new Error('Invalid storage filename');
  }
  const baseDir = path.resolve(vaultDir);
  const fullPath = path.resolve(baseDir, storedFilename);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw new Error('Path traversal detected');
  }
  return fullPath;
}

function encryptAndStoreEvidence(buffer, caseId, evidenceId, customVaultDir) {
  const vaultDir = customVaultDir || config.vaultDir;
  fs.mkdirSync(vaultDir, { recursive: true });

  const key = deriveFileKey(caseId, evidenceId);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const storedFilename = `${crypto.randomUUID()}.enc`;
  const targetPath = resolveVaultFilePath(vaultDir, storedFilename);
  fs.writeFileSync(targetPath, encrypted, { mode: 0o600 });

  return {
    storedFilename,
    encIv: iv.toString('hex'),
    encAuthTag: authTag.toString('hex'),
    sha256Hash: sha256Hex(buffer)
  };
}

function decryptAndVerifyEvidence(record, customVaultDir) {
  const vaultDir = customVaultDir || config.vaultDir;
  try {
    const targetPath = resolveVaultFilePath(vaultDir, record.stored_filename);
    if (!fs.existsSync(targetPath)) {
      return { ok: false, status: 'tamper_alert', reason: 'Encrypted file missing from vault' };
    }
    const encrypted = fs.readFileSync(targetPath);
    const key = deriveFileKey(record.case_id, record.id);
    const iv = Buffer.from(record.enc_iv, 'hex');
    const authTag = Buffer.from(record.enc_auth_tag, 'hex');

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);

    const actualHash = sha256Hex(decrypted);
    const expectedBuf = Buffer.from(record.sha256_hash, 'hex');
    const actualBuf = Buffer.from(actualHash, 'hex');
    if (
      expectedBuf.length !== actualBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, actualBuf)
    ) {
      return {
        ok: false,
        status: 'tamper_alert',
        reason: 'SHA-256 mismatch after decryption',
        actualHash
      };
    }

    return {
      ok: true,
      status: 'verified',
      buffer: decrypted,
      actualHash
    };
  } catch (err) {
    return {
      ok: false,
      status: 'tamper_alert',
      reason: 'AES-GCM integrity check failed'
    };
  }
}

function deleteVaultFile(storedFilename, customVaultDir) {
  const vaultDir = customVaultDir || config.vaultDir;
  try {
    const targetPath = resolveVaultFilePath(vaultDir, storedFilename);
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch (_) {
    // Ignore already missing files during cleanup
  }
}

module.exports = {
  generateCaseCode,
  generateRecoveryCode,
  hashSecret,
  verifySecret,
  sha256Hex,
  encryptAndStoreEvidence,
  decryptAndVerifyEvidence,
  deleteVaultFile,
  resolveVaultFilePath
};
