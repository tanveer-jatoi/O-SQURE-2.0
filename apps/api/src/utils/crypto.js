const crypto = require('crypto');
const env = require('../config/env');

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function generateRandomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

function generateFamilyId() {
  return crypto.randomUUID();
}

function getCnicKey() {
  const hex = env.cnicEncryptionKey || '';
  if (!/^[a-fA-F0-9]{64}$/.test(hex)) {
    throw new Error('CNIC_ENCRYPTION_KEY must be a 64-character hex string (32 bytes).');
  }
  return Buffer.from(hex, 'hex');
}

function encryptCnic(plainCnic) {
  const normalized = String(plainCnic).replace(/\D/g, '');
  if (normalized.length !== 13) {
    throw new Error('CNIC must contain exactly 13 digits.');
  }

  const key = getCnicKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(normalized, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    cnicEncrypted: `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`,
    cnicLast4: normalized.slice(-4),
  };
}

function decryptCnic(payload) {
  const [ivHex, tagHex, dataHex] = String(payload).split(':');
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('Invalid encrypted CNIC payload.');
  }
  const key = getCnicKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

module.exports = {
  sha256,
  generateRandomToken,
  generateFamilyId,
  encryptCnic,
  decryptCnic,
};
