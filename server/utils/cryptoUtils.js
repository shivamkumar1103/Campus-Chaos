const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

function getEncryptionKey() {
  const raw = process.env.CONTINEO_ENCRYPTION_KEY;
  if (raw && /^[0-9a-fA-F]{64}$/.test(raw.trim())) {
    return Buffer.from(raw.trim(), 'hex');
  }
  if (raw && raw.trim().length > 0) {
    return crypto.createHash('sha256').update(raw.trim()).digest();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('CONTINEO_ENCRYPTION_KEY must be set in production.');
  }
  // Development-only fallback derived from JWT_SECRET so local setup never crashes
  const devSeed = process.env.JWT_SECRET || 'campus-chaos-dev-contineo-key';
  return crypto.createHash('sha256').update(devSeed).digest();
}

/**
 * Encrypts a UTF-8 string with AES-256-GCM.
 * Returns `<ivHex>:<authTagHex>:<cipherHex>`.
 */
function encryptText(plainText) {
  if (plainText === undefined || plainText === null || plainText === '') {
    return null;
  }
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts a payload produced by `encryptText`.
 */
function decryptText(payload) {
  if (!payload || typeof payload !== 'string') {
    return null;
  }
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

module.exports = {
  encryptText,
  decryptText,
};

