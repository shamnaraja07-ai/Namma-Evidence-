const path = require('path');
const crypto = require('crypto');

const rootDir = path.resolve(__dirname, '..');

function resolveMasterKey() {
  const raw = process.env.VAULT_MASTER_KEY || '';
  if (/^[0-9a-fA-F]{64}$/.test(raw.trim())) {
    return Buffer.from(raw.trim(), 'hex');
  }
  if (raw.trim().length >= 32) {
    return crypto.createHash('sha256').update(raw.trim(), 'utf8').digest();
  }
  // Safe deterministic dev fallback ONLY when not in production
  if (process.env.NODE_ENV === 'production') {
    throw new Error('VAULT_MASTER_KEY must be set to a 64-char hex string in production.');
  }
  return crypto.createHash('sha256').update('namma-evidence-dev-vault-key-do-not-use-in-prod').digest();
}

function resolveJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set (min 16 chars) in production.');
  }
  return 'namma-evidence-dev-jwt-secret-change-in-prod';
}

module.exports = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '4h',
  vaultMasterKey: resolveMasterKey(),
  dbPath: path.resolve(rootDir, process.env.DB_PATH || './data/namma_evidence.db'),
  vaultDir: path.resolve(rootDir, process.env.VAULT_DIR || './data/vault'),
  aiProvider: process.env.AI_PROVIDER || 'lexicon',
  mlServiceUrl: process.env.ML_SERVICE_URL || '',
  mlServiceApiKey: process.env.ML_SERVICE_API_KEY || '',
  mlServiceTimeoutMs: parseInt(process.env.ML_SERVICE_TIMEOUT_MS || '5000', 10),
  llmProvider: process.env.LLM_PROVIDER || 'template',
  llmApiUrl: process.env.LLM_API_URL || '',
  llmApiKey: process.env.LLM_API_KEY || '',
  llmModel: process.env.LLM_MODEL || '',
  rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
  rateLimitAuthMax: parseInt(process.env.RATE_LIMIT_AUTH_MAX || '25', 10),
  rateLimitUploadMax: parseInt(process.env.RATE_LIMIT_UPLOAD_MAX || '40', 10),
  maxEvidenceBytes: 25 * 1024 * 1024 // 25 MB
};
