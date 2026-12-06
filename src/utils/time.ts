const DURATION_UNITS = {
  s: 1000, sn: 1000, sec: 1000,
  m: 60_000, dk: 60_000, min: 60_000,
  h: 3_600_000, sa: 3_600_000, hr: 3_600_000,
  d: 86_400_000, g: 86_400_000, day: 86_400_000,
};

// "10m", "2sa", "1g" gibi sureleri milisaniyeye cevirir.
function parseDuration(input) {
  const match = String(input ?? '').trim().toLowerCase().match(/^(\d+)([a-z]+)$/);
  if (!match) return null;
  const amount = Number.parseInt(match[1], 10);
  const multiplier = DURATION_UNITS[match[2]];
  return amount && multiplier ? amount * multiplier : null;
}

function formatDuration(ms) {
  const total = Math.max(1, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts = [];
  if (d) parts.push(`${d} gün`);
  if (h) parts.push(`${h} saat`);
  if (m) parts.push(`${m} dakika`);
  if (s && parts.length === 0) parts.push(`${s} saniye`);
  return parts.join(' ');
}

function ts(ms, style = 'F') {
  return `<t:${Math.floor(ms / 1000)}:${style}>`;
}

export { parseDuration, formatDuration, ts };
