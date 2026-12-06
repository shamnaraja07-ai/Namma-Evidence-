const path = require('path');

const ALLOWED_TYPES = {
  'image/png': {
    extensions: ['.png'],
    match: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
  },
  'image/jpeg': {
    extensions: ['.jpg', '.jpeg'],
    match: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
  },
  'image/webp': {
    extensions: ['.webp'],
    match: (buf) =>
      buf.length >= 12 &&
      buf.slice(0, 4).toString('ascii') === 'RIFF' &&
      buf.slice(8, 12).toString('ascii') === 'WEBP'
  },
  'application/pdf': {
    extensions: ['.pdf'],
    match: (buf) => buf.length >= 5 && buf.slice(0, 5).toString('ascii') === '%PDF-'
  },
  'application/zip': {
    extensions: ['.zip'],
    match: (buf) =>
      buf.length >= 4 &&
      buf[0] === 0x50 &&
      buf[1] === 0x4b &&
      (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07)
  },
  'audio/mpeg': {
    extensions: ['.mp3'],
    match: (buf) =>
      buf.length >= 3 &&
      ((buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) ||
        (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0))
  },
  'audio/wav': {
    extensions: ['.wav'],
    match: (buf) =>
      buf.length >= 12 &&
      buf.slice(0, 4).toString('ascii') === 'RIFF' &&
      buf.slice(8, 12).toString('ascii') === 'WAVE'
  },
  'audio/ogg': {
    extensions: ['.ogg'],
    match: (buf) => buf.length >= 4 && buf.slice(0, 4).toString('ascii') === 'OggS'
  },
  'audio/mp4': {
    extensions: ['.m4a'],
    match: (buf) => buf.length >= 12 && buf.slice(4, 8).toString('ascii') === 'ftyp'
  },
  'text/plain': {
    extensions: ['.txt'],
    match: (buf) => {
      if (buf.length === 0) return false;
      // Reject binary files masquerading as .txt by checking for NUL bytes
      const sample = buf.slice(0, Math.min(buf.length, 4096));
      for (let i = 0; i < sample.length; i += 1) {
        if (sample[i] === 0x00) return false;
      }
      return true;
    }
  }
};

function sanitizeFilename(rawName) {
  const base = path.basename(String(rawName || 'evidence')).replace(/[\r\n\0<>:"/\\|?*]+/g, '_');
  const trimmed = base.trim().slice(0, 140);
  return trimmed || 'evidence_file';
}

function sniffAndValidateFile(buffer, originalName, declaredMime) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, reason: 'Empty file buffer' };
  }

  const safeName = sanitizeFilename(originalName);
  const ext = path.extname(safeName).toLowerCase();

  // Check magic bytes for binary formats first
  for (const [mime, spec] of Object.entries(ALLOWED_TYPES)) {
    if (mime === 'text/plain') continue;
    if (spec.match(buffer)) {
      if (spec.extensions.includes(ext) || !ext) {
        return { valid: true, detectedMime: mime, safeName };
      }
      // Allow common audio/image aliases (e.g. .mp3 with audio/mpeg)
      return { valid: true, detectedMime: mime, safeName };
    }
  }

  // Plain text only allowed when extension is .txt and text/plain check passes
  if (ext === '.txt' && ALLOWED_TYPES['text/plain'].match(buffer)) {
    return { valid: true, detectedMime: 'text/plain', safeName };
  }

  return {
    valid: false,
    reason: `Unsupported or mismatched file signature (${ext || declaredMime || 'unknown'}). Allowed: PNG, JPG, WEBP, PDF, TXT, ZIP, MP3, WAV, OGG, M4A.`
  };
}

module.exports = {
  sanitizeFilename,
  sniffAndValidateFile
};
