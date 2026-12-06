export async function computeFileSha256(file) {
  const arrayBuffer = await file.arrayBuffer();
  const subtle = window.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this browser context.');
  }
  const hashBuffer = await subtle.digest('SHA-256', arrayBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function evaluatePassphraseStrength(pass) {
  if (!pass) return { score: 0, key: 'weak' };
  let score = 0;
  if (pass.length >= 10) score += 1;
  if (pass.length >= 14) score += 1;
  if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score += 1;
  if (/[0-9]/.test(pass)) score += 1;
  if (/[^A-Za-z0-9]/.test(pass)) score += 1;

  if (score <= 1) return { score: 1, key: 'weak' };
  if (score === 2) return { score: 2, key: 'fair' };
  if (score === 3 || score === 4) return { score: 3, key: 'good' };
  return { score: 4, key: 'strong' };
}
