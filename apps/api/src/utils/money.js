function toWholePkr(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.round(num));
}

function computeStudentDiscount(subtotal, discount) {
  if (!discount || discount.type === 'none' || !discount.value) return 0;
  if (discount.type === 'flat') {
    return Math.min(subtotal, toWholePkr(discount.value));
  }
  if (discount.type === 'percent') {
    const pct = Math.min(100, Math.max(0, Number(discount.value) || 0));
    return Math.min(subtotal, Math.round((subtotal * pct) / 100));
  }
  return 0;
}

function formatPkrText(amount) {
  return `Rs. ${Math.round(Number(amount) || 0).toLocaleString('en-PK')}`;
}

module.exports = {
  toWholePkr,
  computeStudentDiscount,
  formatPkrText,
};
