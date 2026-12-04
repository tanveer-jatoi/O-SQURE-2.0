export function formatPkr(amount) {
  const num = Number(amount) || 0;
  return `Rs. ${Math.round(num).toLocaleString('en-PK')}`;
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Karachi',
  });
}
