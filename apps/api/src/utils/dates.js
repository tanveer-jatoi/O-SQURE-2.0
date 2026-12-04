const KARACHI_TZ = 'Asia/Karachi';

function getKarachiParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: KARACHI_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'short',
  });

  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') {
      parts[part.type] = part.value;
    }
  }
  return parts;
}

function getKarachiDateString(date = new Date()) {
  const p = getKarachiParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

function getKarachiTimeString(date = new Date()) {
  const p = getKarachiParts(date);
  const hour = p.hour === '24' ? '00' : p.hour;
  return `${hour}:${p.minute}`;
}

function getKarachiWeekday(date = new Date()) {
  return getKarachiParts(date).weekday;
}

function parseTimeToMinutes(hhmm = '09:00') {
  const [h, m] = String(hhmm).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function getMonToSunWeek(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  const jsDay = base.getUTCDay(); // 0=Sun, 1=Mon, ...
  const diffToMon = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(base);
  monday.setUTCDate(base.getUTCDate() + diffToMon);

  const days = [];
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  for (let i = 0; i < 7; i += 1) {
    const dt = new Date(monday);
    dt.setUTCDate(monday.getUTCDate() + i);
    const yyyy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    days.push({
      date: `${yyyy}-${mm}-${dd}`,
      dayLabel: labels[i],
    });
  }
  return days;
}

module.exports = {
  KARACHI_TZ,
  getKarachiDateString,
  getKarachiTimeString,
  getKarachiWeekday,
  parseTimeToMinutes,
  getMonToSunWeek,
};
