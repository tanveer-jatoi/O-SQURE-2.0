const Counter = require('../models/Counter');

/**
 * Atomically increment and return the next sequence number for a given counter key.
 * Optionally seeds the counter to `initialValue` before incrementing if it does not exist yet.
 */
async function getNextSequence(key, { session = null, minValue = 0 } = {}) {
  const options = {
    upsert: true,
    new: true,
    setDefaultsOnInsert: true,
    ...(session ? { session } : {}),
  };

  let doc = await Counter.findOneAndUpdate({ key }, { $inc: { value: 1 } }, options);

  if (minValue > 0 && doc.value < minValue) {
    doc = await Counter.findOneAndUpdate(
      { key },
      { $max: { value: minValue } },
      { new: true, ...(session ? { session } : {}) }
    );
  }

  return doc.value;
}

function formatVoucherNo(year, sequence) {
  return `OSQ-${year}-${String(sequence).padStart(5, '0')}`;
}

function formatReceiptNo(year, sequence) {
  return `OSQ-R-${year}-${String(sequence).padStart(5, '0')}`;
}

function formatRollNo(prefix, sequence, padLength = 4) {
  const cleanPrefix = prefix || 'OSQ-';
  return `${cleanPrefix}${String(sequence).padStart(padLength, '0')}`;
}

module.exports = {
  getNextSequence,
  formatVoucherNo,
  formatReceiptNo,
  formatRollNo,
};
