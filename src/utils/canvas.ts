// Botun tum canvas panelleri bu motorla cizilir ("Nebula" tema).
// Tek bir spec objesi alir: ust bilgi (ikon, baslik, rozet), sutunlar ve sutunlardaki bloklar.
// Blok tipleri: hero, stat, toggle, kv, minis, list, text, summary (ayrintilar asagida).
import { AttachmentBuilder } from 'discord.js';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { drawIcon } from './emojiIcons';
import { card } from './ui';

// Windows'ta Segoe UI / Bahnschrift, Linux'ta Noto / DejaVu (Turkce karakter destekli)
const FONT = '"Segoe UI", "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif';
const NUM = '"Bahnschrift", "Segoe UI", "Noto Sans", "DejaVu Sans", sans-serif';

// Koyu tema: siyah / gri / beyaz. Renk adlari eski kodla uyum icin duruyor ama hepsi gri tonu;
// sadece durum renkleri (green/amber/rose) soluk renkli kalir ki acik/kapali ayirt edilsin.
const C = {
  bg0: '#050505',
  bg1: '#111113',
  text: '#f4f4f5',
  muted: '#a1a1aa',
  dim: '#6b6b73',
  line: 'rgba(255,255,255,0.08)',
  tile: 'rgba(255,255,255,0.03)',
  violet: '#e4e4e7',
  cyan: '#d4d4d8',
  blue: '#b4b4bb',
  pink: '#c8c8cd',
  orange: '#dcdce0',
  slate: '#71717a',
  green: '#9ad3ad',
  amber: '#d8c491',
  rose: '#e09a9a',
};

// Turkce buyuk harf (i -> İ), Ingilizce kelimeler normal (mini -> MINI)
const EN_WORDS = new Set(['mini', 'jalix', 'whitelist', 'engine', 'moderation', 'automod', 'guard', 'created', 'by', 'stats', 'analytics', 'setup', 'room', 'help', 'center', 'boost', 'idle', 'spotify', 'genius', 'live', 'now', 'playing', 'web', 'link', 'flood', 'caps', 'bot']);
const up = (text) => String(text ?? '').split(/(\s+)/).map((w) => (EN_WORDS.has(w.toLowerCase()) ? w.toUpperCase() : w.toLocaleUpperCase('tr-TR'))).join('');

const fmt = (n) => Number(n || 0).toLocaleString('tr-TR');
const pct = (part, total) => (total > 0 ? (part / total) * 100 : 0);
const pctText = (part, total) => `%${pct(part, total).toFixed(pct(part, total) >= 10 || pct(part, total) === 0 ? 0 : 1).replace('.', ',')}`;

function hexA(hex, a) {
  const h = String(hex).replace('#', '');
  const n = Number.parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

function font(ctx, size, weight = 600, family = FONT) {
  ctx.font = `${weight} ${size}px ${family}`;
}

// Yazi sigmazsa sonunu "…" ile keser
function clip(ctx, text, maxWidth) {
  let s = String(text ?? '');
  if (ctx.measureText(s).width <= maxWidth) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) s = s.slice(0, -1);
  return `${s}…`;
}

function wrap(ctx, text, maxWidth, maxLines = 6) {
  const lines = [];
  for (const para of String(text ?? '').split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines);
    cut[maxLines - 1] = clip(ctx, `${cut[maxLines - 1]}…`, maxWidth);
    return cut;
  }
  return lines;
}

// Harf aralikli yazi (baslik icin)
function spaced(ctx, text, x, y, spacing, align = 'left') {
  const chars = [...String(text)];
  const total = chars.reduce((w, ch) => w + ctx.measureText(ch).width, 0) + spacing * (chars.length - 1);
  let cx = align === 'right' ? x - total : align === 'center' ? x - total / 2 : x;
  ctx.textAlign = 'left';
  for (const ch of chars) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
  return total;
}

function fitSpaced(ctx, text, maxWidth, size, minSize, spacing, weight = 800) {
  let s = size;
  for (; s >= minSize; s -= 2) {
    font(ctx, s, weight);
    const w = [...String(text)].reduce((a, ch) => a + ctx.measureText(ch).width, 0) + spacing * (String(text).length - 1);
    if (w <= maxWidth) return { size: s, text };
  }
  font(ctx, minSize, weight);
  return { size: minSize, text: clip(ctx, text, maxWidth - spacing * 20) };
}

// ── Gorsel onbellegi ─────────────────────────────────────────────
const iconCache = new Map();
async function icon(name) {
  if (!name) return null;
  if (!iconCache.has(name)) {
    // Ikonlar renkli kalir (koyu zeminde vurgu olsun diye)
    iconCache.set(name, drawIcon(name).then((b) => (b ? loadImage(b) : null)).catch(() => null));
  }
  return iconCache.get(name);
}

async function remoteImage(url) {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    return await loadImage(Buffer.from(await res.arrayBuffer()));
  } catch {
    return null;
  }
}

function drawCover(ctx, img, x, y, w, h, r) {
  const ratio = img.width / img.height;
  let dw = w;
  let dh = h;
  if (ratio > w / h) dw = h * ratio;
  else dh = w / ratio;
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.drawImage(img, x - (dw - w) / 2, y - (dh - h) / 2, dw, dh);
  ctx.restore();
}

// ── Zemin ───────────────────────────────────────────────────────
function drawBackground(ctx, W, H, accent, accent2) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, C.bg1);
  g.addColorStop(1, C.bg0);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const glow = (x, y, r, color, a) => {
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, hexA(color, a));
    rg.addColorStop(1, hexA(color, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  };
  glow(W * 0.08, H * 0.05, W * 0.45, accent, 0.22);
  glow(W * 0.95, H * 0.98, W * 0.45, accent2, 0.16);
  glow(W * 0.55, H * 0.55, W * 0.35, accent, 0.06);

  // Nokta izgara
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 24; y < H; y += 22) for (let x = 24; x < W; x += 22) ctx.fillRect(x, y, 1.4, 1.4);

  // Dis cerceve: gecisli kenarlik
  rr(ctx, 12, 12, W - 24, H - 24, 30);
  ctx.fillStyle = 'rgba(10,9,22,0.55)';
  ctx.fill();
  const border = ctx.createLinearGradient(0, 0, W, H);
  border.addColorStop(0, hexA(accent, 0.75));
  border.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  border.addColorStop(1, hexA(accent2, 0.6));
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function tile(ctx, x, y, w, h, r = 16, color = null) {
  rr(ctx, x, y, w, h, r);
  if (color) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, hexA(color, 0.14));
    g.addColorStop(1, hexA(color, 0.03));
    ctx.fillStyle = g;
  } else ctx.fillStyle = C.tile;
  ctx.fill();
  ctx.strokeStyle = color ? hexA(color, 0.3) : C.line;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function progress(ctx, x, y, w, h, value, color, color2 = null) {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fill();
  const v = Math.max(0, Math.min(1, value || 0));
  if (v <= 0) return;
  const fw = Math.max(h, w * v);
  const g = ctx.createLinearGradient(x, 0, x + fw, 0);
  g.addColorStop(0, color);
  g.addColorStop(1, color2 ?? hexA(color, 0.7));
  rr(ctx, x, y, fw, h, h / 2);
  ctx.fillStyle = g;
  ctx.shadowColor = hexA(color, 0.6);
  ctx.shadowBlur = 10;
  ctx.fill();
  ctx.shadowBlur = 0;
}

function ring(ctx, cx, cy, r, value, color, label) {
  ctx.lineCap = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  const v = Math.max(0, Math.min(1, value || 0));
  if (v > 0) {
    ctx.strokeStyle = color;
    ctx.shadowColor = hexA(color, 0.7);
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * v);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ctx.lineCap = 'butt';
  ctx.fillStyle = C.text;
  ctx.textAlign = 'center';
  font(ctx, 15, 700, NUM);
  ctx.fillText(label ?? `%${Math.round(v * 100)}`, cx, cy + 5);
  ctx.textAlign = 'left';
}

// ── Bloklar ──────────────────────────────────────────────────────
const GAP = 12;

function blockHeight(ctx, b, w) {
  switch (b.type) {
    case 'hero':
      return b.progress != null ? 128 : 108;
    case 'stat':
      return b.bar != null ? 82 : 64;
    case 'toggle':
      return 56;
    case 'kv':
      return 46;
    case 'minis':
      return 74;
    case 'list':
      return 46 + b.items.length * 25;
    case 'text': {
      font(ctx, 14, 500);
      return 30 + wrap(ctx, b.text, w - 36, b.maxLines ?? 6).length * 21 + (b.title ? 22 : 0);
    }
    case 'summary':
      return 54;
    default:
      return 0;
  }
}

async function drawBlock(ctx, b, x, y, w, h, accent) {
  const color = b.color ?? accent;
  ctx.textAlign = 'left';

  if (b.type === 'hero') {
    tile(ctx, x, y, w, h, 18);
    const hasGauge = b.gauge != null;
    const textW = w - 36 - (hasGauge ? 90 : 0);
    font(ctx, 12, 700);
    ctx.fillStyle = C.muted;
    spaced(ctx, clip(ctx, up(String(b.label)), textW), x + 18, y + 28, 1.2);
    font(ctx, 46, 700, NUM);
    ctx.fillStyle = C.text;
    ctx.fillText(clip(ctx, b.value, textW), x + 18, y + 74);
    if (b.sub) {
      font(ctx, 13, 600);
      ctx.fillStyle = b.subColor ?? color;
      ctx.fillText(clip(ctx, b.sub, textW), x + 18, y + 96);
    }
    if (b.progress != null) progress(ctx, x + 18, y + h - 22, w - 36, 7, b.progress, color, b.color2 ?? C.cyan);
    if (hasGauge) ring(ctx, x + w - 58, y + (b.progress != null ? 56 : h / 2), 30, b.gauge, color, b.gaugeLabel);
    return;
  }

  if (b.type === 'stat') {
    tile(ctx, x, y, w, h, 16);
    // Sol renk seridi
    ctx.save();
    rr(ctx, x, y, w, h, 16);
    ctx.clip();
    const sg = ctx.createLinearGradient(0, y, 0, y + h);
    sg.addColorStop(0, color);
    sg.addColorStop(1, hexA(color, 0.25));
    ctx.fillStyle = sg;
    ctx.fillRect(x, y, 4, h);
    ctx.restore();

    let tx = x + 20;
    if (b.dot) {
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(x + 30, y + 32, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      tx = x + 48;
    } else if (b.icon) {
      const img = await icon(b.icon);
      if (img) ctx.drawImage(img, x + 18, y + 18, 28, 28);
      tx = x + 58;
    }
    const valueText = b.value != null ? String(b.value) : '';
    font(ctx, 24, 700, NUM);
    const vw = valueText ? ctx.measureText(valueText).width : 0;
    const labelW = w - (tx - x) - vw - 30;
    font(ctx, 15, 700);
    ctx.fillStyle = C.text;
    ctx.fillText(clip(ctx, b.label, labelW), tx, y + (b.sub ? 28 : 37));
    if (b.sub) {
      font(ctx, 12, 500);
      ctx.fillStyle = C.muted;
      ctx.fillText(clip(ctx, b.sub, w - (tx - x) - (b.pct ? 80 : 20) - (b.pct ? 0 : vw)), tx, y + 47);
    }
    if (valueText) {
      ctx.textAlign = 'right';
      font(ctx, 24, 700, NUM);
      ctx.fillStyle = b.valueColor ?? C.text;
      ctx.fillText(valueText, x + w - 16, y + (b.pct ? 30 : 40));
      if (b.pct) {
        font(ctx, 12, 700, NUM);
        ctx.fillStyle = color;
        ctx.fillText(b.pct, x + w - 16, y + 49);
      }
      ctx.textAlign = 'left';
    }
    if (b.bar != null) progress(ctx, x + 20, y + h - 18, w - 40, 6, b.bar, color);
    return;
  }

  if (b.type === 'toggle') {
    const on = Boolean(b.on);
    const tc = on ? C.green : C.rose;
    tile(ctx, x, y, w, h, 14);
    const img = await icon(b.icon);
    if (img) ctx.drawImage(img, x + 14, y + 14, 28, 28);
    // Anahtar
    const sw = 46;
    const sx = x + w - sw - 14;
    const sy = y + h / 2 - 12;
    rr(ctx, sx, sy, sw, 24, 12);
    ctx.fillStyle = hexA(tc, on ? 0.28 : 0.16);
    ctx.fill();
    ctx.strokeStyle = hexA(tc, 0.55);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = tc;
    ctx.shadowColor = tc;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(on ? sx + sw - 12 : sx + 12, sy + 12, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    font(ctx, 11, 800);
    ctx.fillStyle = tc;
    ctx.textAlign = 'right';
    ctx.fillText(on ? 'AÇIK' : 'KAPALI', sx - 10, y + h / 2 + 4);
    ctx.textAlign = 'left';
    font(ctx, 15, 700);
    ctx.fillStyle = C.text;
    const lw = w - 56 - sw - 80;
    ctx.fillText(clip(ctx, b.label, lw), x + 52, y + (b.sub ? 25 : 33));
    if (b.sub) {
      font(ctx, 12, 500);
      ctx.fillStyle = C.muted;
      ctx.fillText(clip(ctx, b.sub, lw), x + 52, y + 43);
    }
    return;
  }

  if (b.type === 'kv') {
    tile(ctx, x, y, w, h, 13);
    let tx = x + 16;
    const img = await icon(b.icon);
    if (img) {
      ctx.drawImage(img, x + 13, y + 12, 22, 22);
      tx = x + 46;
    }
    font(ctx, 13, 600);
    ctx.fillStyle = C.muted;
    const lw = ctx.measureText(b.label).width;
    ctx.fillText(b.label, tx, y + 28);
    font(ctx, 14, 700);
    ctx.fillStyle = b.valueColor ?? C.text;
    ctx.textAlign = 'right';
    ctx.fillText(clip(ctx, b.value, w - (tx - x) - lw - 32), x + w - 16, y + 28);
    ctx.textAlign = 'left';
    return;
  }

  if (b.type === 'minis') {
    const n = b.items.length;
    const mw = (w - (n - 1) * 10) / n;
    b.items.forEach((it, i) => {
      const mx = x + i * (mw + 10);
      const c = it.color ?? color;
      tile(ctx, mx, y, mw, h, 14, c);
      font(ctx, 11, 700);
      ctx.fillStyle = hexA(c, 0.95);
      ctx.textAlign = 'center';
      ctx.fillText(clip(ctx, up(String(it.label)), mw - 14), mx + mw / 2, y + 24);
      font(ctx, 26, 700, NUM);
      ctx.fillStyle = C.text;
      ctx.fillText(clip(ctx, it.value, mw - 14), mx + mw / 2, y + 56);
      ctx.textAlign = 'left';
    });
    return;
  }

  if (b.type === 'list') {
    tile(ctx, x, y, w, h, 16);
    font(ctx, 12, 800);
    ctx.fillStyle = color;
    spaced(ctx, up(String(b.title)), x + 18, y + 28, 1.2);
    font(ctx, 14, 500);
    b.items.forEach((item, i) => {
      const iy = y + 54 + i * 25;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + 22, iy - 5, 2.6, 0, Math.PI * 2);
      ctx.fill();
      const [k, v] = Array.isArray(item) ? item : [item, null];
      ctx.fillStyle = C.text;
      font(ctx, 14, 500);
      if (v == null) {
        ctx.fillText(clip(ctx, k, w - 50), x + 34, iy);
      } else {
        ctx.fillStyle = C.muted;
        ctx.fillText(clip(ctx, k, w * 0.55), x + 34, iy);
        font(ctx, 14, 700);
        ctx.fillStyle = C.text;
        ctx.textAlign = 'right';
        ctx.fillText(clip(ctx, v, w * 0.4 - 30), x + w - 18, iy);
        ctx.textAlign = 'left';
      }
    });
    return;
  }

  if (b.type === 'text') {
    tile(ctx, x, y, w, h, 16, b.tint ?? null);
    let ty = y + 26;
    if (b.title) {
      font(ctx, 12, 800);
      ctx.fillStyle = color;
      spaced(ctx, up(String(b.title)), x + 18, ty, 1.2);
      ty += 22;
    }
    font(ctx, 14, 500);
    ctx.fillStyle = '#d9d6f0';
    for (const line of wrap(ctx, b.text, w - 36, b.maxLines ?? 6)) {
      ctx.fillText(line, x + 18, ty);
      ty += 21;
    }
    return;
  }

  if (b.type === 'summary') {
    tile(ctx, x, y, w, h, 15, color);
    font(ctx, 11, 800);
    ctx.fillStyle = hexA(color, 0.95);
    spaced(ctx, clip(ctx, up(String(b.label)), w * 0.5), x + 16, y + 32, 1);
    font(ctx, 17, 800, NUM);
    ctx.fillStyle = color;
    ctx.textAlign = 'right';
    ctx.shadowColor = hexA(color, 0.6);
    ctx.shadowBlur = 8;
    ctx.fillText(clip(ctx, up(String(b.value)), w * 0.48), x + w - 16, y + 33);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  }
}

// ── Ana cizim ────────────────────────────────────────────────────
/**
 * @param {object} spec
 * @param {string} spec.title buyuk baslik
 * @param {string} [spec.chip] basligin ustundeki kucuk etiket
 * @param {string[]} [spec.meta] basligin altindaki bilgi satiri
 * @param {string} [spec.avatar] sol ustteki resim (URL)
 * @param {string} [spec.avatarIcon] resim yoksa kullanilacak ikon adi
 * @param {{top: string, bottom?: string, color?: string}} [spec.badge] sag ust rozet
 * @param {string} [spec.engine] rozetin altindaki kucuk yazi
 * @param {{title: string, icon?: string, color?: string, tag?: string, blocks: object[]}[]} spec.columns
 * @param {{left?: string, center?: string, right?: string}} [spec.footer]
 * @param {string} [spec.accent] ana renk  @param {string} [spec.accent2] ikinci renk
 * @param {number} [spec.width]
 */
async function renderPanel(spec) {
  const accent = spec.accent ?? C.violet;
  const accent2 = spec.accent2 ?? C.cyan;
  const cols = spec.columns.filter(Boolean);
  const W = spec.width ?? (cols.length >= 3 ? 1240 : cols.length === 2 ? 1000 : 760);
  const PAD = 40;
  const HEADER_H = 124;
  const COL_GAP = 20;
  const colW = (W - PAD * 2 - COL_GAP * (cols.length - 1)) / cols.length;
  const inner = colW - 32;

  // Yukseklik hesabi icin gecici baglam
  const probe = createCanvas(10, 10).getContext('2d');
  const colHeights = cols.map((col) => 62 + col.blocks.filter(Boolean).reduce((s, b) => s + blockHeight(probe, b, inner) + GAP, 0) + 4);
  const colH = Math.max(...colHeights, 120);
  const colTop = PAD + HEADER_H + 22;
  const footerY = colTop + colH + 20;
  const H = footerY + (spec.footer ? 62 : 18);

  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  drawBackground(ctx, W, H, accent, accent2);

  // ── Ust bilgi ──
  const hx = PAD;
  const hy = PAD;
  const hw = W - PAD * 2;
  tile(ctx, hx, hy, hw, HEADER_H, 24);
  const head = ctx.createLinearGradient(hx, 0, hx + hw, 0);
  head.addColorStop(0, hexA(accent, 0.12));
  head.addColorStop(1, hexA(accent2, 0.02));
  rr(ctx, hx, hy, hw, HEADER_H, 24);
  ctx.fillStyle = head;
  ctx.fill();

  const av = 84;
  const ax = hx + 20;
  const ay = hy + (HEADER_H - av) / 2;
  const avatar = await remoteImage(spec.avatar);
  // Halka
  const ringG = ctx.createLinearGradient(ax, ay, ax + av, ay + av);
  ringG.addColorStop(0, accent);
  ringG.addColorStop(1, accent2);
  rr(ctx, ax - 4, ay - 4, av + 8, av + 8, 26);
  ctx.fillStyle = ringG;
  ctx.shadowColor = hexA(accent, 0.55);
  ctx.shadowBlur = 18;
  ctx.fill();
  ctx.shadowBlur = 0;
  rr(ctx, ax - 1, ay - 1, av + 2, av + 2, 23);
  ctx.fillStyle = C.bg1;
  ctx.fill();
  if (avatar) drawCover(ctx, avatar, ax + 2, ay + 2, av - 4, av - 4, 20);
  else {
    const img = await icon(spec.avatarIcon ?? 'stats');
    if (img) ctx.drawImage(img, ax + 14, ay + 14, av - 28, av - 28);
  }
  if (spec.online !== false) {
    ctx.fillStyle = C.bg1;
    ctx.beginPath();
    ctx.arc(ax + av + 1, ay + av + 1, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = spec.statusColor ?? C.green;
    ctx.shadowColor = spec.statusColor ?? C.green;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(ax + av + 1, ay + av + 1, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Sag rozet
  let rightEdge = hx + hw - 20;
  if (spec.badge) {
    const bc = spec.badge.color ?? accent2;
    font(ctx, 13, 800);
    const bw = Math.min(260, Math.max(170, ctx.measureText(spec.badge.top).width + 70, (() => { font(ctx, 13, 600); return ctx.measureText(spec.badge.bottom ?? '').width + 70; })()));
    const bx = rightEdge - bw;
    const by = hy + 18;
    tile(ctx, bx, by, bw, 56, 14, bc);
    // Altigen isaret
    ctx.save();
    ctx.translate(bx + 26, by + 28);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 10, Math.sin(a) * 10);
    }
    ctx.closePath();
    ctx.fillStyle = bc;
    ctx.shadowColor = bc;
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.restore();
    ctx.shadowBlur = 0;
    font(ctx, 13, 800);
    ctx.fillStyle = bc;
    ctx.fillText(clip(ctx, spec.badge.top, bw - 60), bx + 46, by + (spec.badge.bottom ? 24 : 33));
    if (spec.badge.bottom) {
      font(ctx, 13, 600);
      ctx.fillStyle = C.text;
      ctx.fillText(clip(ctx, spec.badge.bottom, bw - 60), bx + 46, by + 43);
    }
    if (spec.engine) {
      font(ctx, 11, 700);
      ctx.fillStyle = C.dim;
      spaced(ctx, up(spec.engine), rightEdge, hy + HEADER_H - 18, 1, 'right');
    }
    rightEdge = bx - 20;
  }

  // Baslik
  const tx = ax + av + 26;
  const titleW = rightEdge - tx;
  if (spec.chip) {
    font(ctx, 11, 800);
    const cw = ctx.measureText(up(spec.chip)).width + spec.chip.length * 0.8 + 34;
    rr(ctx, tx, hy + 18, cw, 24, 12);
    ctx.fillStyle = hexA(spec.chipColor ?? C.green, 0.12);
    ctx.fill();
    ctx.strokeStyle = hexA(spec.chipColor ?? C.green, 0.4);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = spec.chipColor ?? C.green;
    ctx.beginPath();
    ctx.arc(tx + 13, hy + 30, 3.5, 0, Math.PI * 2);
    ctx.fill();
    spaced(ctx, up(spec.chip), tx + 24, hy + 34, 0.8);
  }
  const t = fitSpaced(ctx, up(spec.title), titleW, 34, 18, 5);
  font(ctx, t.size, 800);
  const tg = ctx.createLinearGradient(tx, 0, tx + Math.min(titleW, 520), 0);
  tg.addColorStop(0, '#ffffff');
  tg.addColorStop(1, hexA(accent, 1));
  ctx.fillStyle = tg;
  spaced(ctx, t.text, tx, hy + 78, 5);
  if (spec.meta?.length) {
    font(ctx, 13, 500);
    ctx.fillStyle = C.muted;
    ctx.fillText(clip(ctx, spec.meta.filter(Boolean).join('   •   '), titleW), tx, hy + 104);
  }

  // ── Sutunlar ──
  for (let i = 0; i < cols.length; i++) {
    const col = cols[i];
    const cx = PAD + i * (colW + COL_GAP);
    const cc = col.color ?? accent;
    tile(ctx, cx, colTop, colW, colH, 22);
    // Ust parlak cizgi
    const lg = ctx.createLinearGradient(cx + 24, 0, cx + colW - 24, 0);
    lg.addColorStop(0, hexA(cc, 0));
    lg.addColorStop(0.5, cc);
    lg.addColorStop(1, hexA(cc, 0));
    ctx.fillStyle = lg;
    ctx.fillRect(cx + 24, colTop, colW - 48, 2);

    const img = await icon(col.icon);
    if (img) ctx.drawImage(img, cx + 18, colTop + 18, 26, 26);
    font(ctx, 14, 800);
    ctx.fillStyle = cc;
    spaced(ctx, clip(ctx, up(col.title), colW - 140), cx + (img ? 54 : 18), colTop + 36, 1.4);
    if (col.tag) {
      font(ctx, 11, 800);
      const tw = ctx.measureText(col.tag).width + 18;
      rr(ctx, cx + colW - 16 - tw, colTop + 19, tw, 22, 11);
      ctx.fillStyle = hexA(cc, 0.14);
      ctx.fill();
      ctx.fillStyle = cc;
      ctx.textAlign = 'center';
      ctx.fillText(col.tag, cx + colW - 16 - tw / 2, colTop + 34);
      ctx.textAlign = 'left';
    }

    // Ozet bloklari sutunun en altina yaslanir
    const blocks = col.blocks.filter(Boolean);
    const top = blocks.filter((b) => b.type !== 'summary');
    const bottom = blocks.filter((b) => b.type === 'summary');
    let by = colTop + 62;
    for (const b of top) {
      const bh = blockHeight(ctx, b, inner);
      await drawBlock(ctx, b, cx + 16, by, inner, bh, cc);
      by += bh + GAP;
    }
    let bb = colTop + colH - 16;
    for (const b of [...bottom].reverse()) {
      const bh = blockHeight(ctx, b, inner);
      bb -= bh;
      await drawBlock(ctx, b, cx + 16, bb, inner, bh, cc);
      bb -= GAP;
    }
  }

  // ── Alt bilgi ──
  if (spec.footer) {
    const fy = footerY + 26;
    font(ctx, 12, 700);
    ctx.fillStyle = C.dim;
    if (spec.footer.left) spaced(ctx, up(spec.footer.left), PAD + 4, fy + 4, 1);
    if (spec.footer.right) {
      font(ctx, 12, 600);
      ctx.textAlign = 'right';
      ctx.fillText(spec.footer.right, W - PAD - 4, fy + 4);
      ctx.textAlign = 'left';
    }
    if (spec.footer.center) {
      font(ctx, 12, 800);
      const label = up(spec.footer.center);
      const pw = ctx.measureText(label).width + label.length * 1 + 70;
      const px = W / 2 - pw / 2;
      rr(ctx, px, fy - 16, pw, 32, 16);
      const pg = ctx.createLinearGradient(px, 0, px + pw, 0);
      pg.addColorStop(0, hexA(accent, 0.2));
      pg.addColorStop(1, hexA(accent2, 0.2));
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = C.text;
      spaced(ctx, label, W / 2, fy + 4, 1, 'center');
      ctx.fillStyle = accent2;
      for (const sx of [px + 18, px + pw - 18]) {
        ctx.beginPath();
        ctx.moveTo(sx, fy - 5);
        ctx.lineTo(sx + 3, fy);
        ctx.lineTo(sx, fy + 5);
        ctx.lineTo(sx - 3, fy);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  return canvas.encode('png');
}

// Turkiye saatiyle "14.11.2026 • 11:30"
function stamp(date = new Date()) {
  const d = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
  const t = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }).format(date);
  return `${d} • ${t}`;
}

const dateTR = (ms) =>
  new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(ms));

const BRAND = 'OPIFEX TECHNOLOGIES';

/**
 * Canvas paneli + Components V2 kart (butonlar resmin altinda kalir).
 * Cizim basarisiz olursa `fallback` kartina doner.
 * @param {object} spec renderPanel spec'i
 * @param {object} [o] card() secenekleri (rows, sections, footer, type, ephemeral) + name + fallback
 */
async function canvasCard(spec: any, o: any = {}): Promise<any> {
  const name = `${o.name ?? 'panel'}.png`;
  try {
    const buffer = await renderPanel({ footer: { left: BRAND, center: 'Made By Opifex Technologies', right: stamp() }, ...spec });
    const { name: _n, fallback: _f, ...rest } = o;
    return { ...card({ ...rest, image: `attachment://${name}` }), files: [new AttachmentBuilder(buffer, { name })] };
  } catch (error) {
    console.error('[CANVAS]', error);
    return o.fallback ? card(o.fallback) : card({ ...o, description: o.description ?? spec.title });
  }
}

// Mevcut mesaji duzenlerken eski resmin kalmamasi icin
const asEdit = (payload) => ({ ...payload, files: payload.files ?? [], attachments: [] });

/**
 * Ceza / moderasyon islemi karti (ban, mute, unban, unmute).
 * @param {object} o
 * @param {string} o.title  @param {string} o.chip  @param {string} o.color  @param {string} o.icon
 * @param {import('discord.js').User} o.user hedef kullanici
 * @param {import('discord.js').User} o.moderator islemi yapan
 * @param {[string, string, string][]} o.fields [ikon, etiket, deger]
 * @param {string} o.reason
 * @param {string} [o.result] ozet kutusundaki deger
 * @param {string} [o.text] resmin altindaki yazi (etiketler burada calisir)
 */
function actionCard(o) {
  return canvasCard(
    {
      title: o.title,
      chip: o.chip,
      chipColor: o.color,
      statusColor: o.color,
      avatar: o.user.displayAvatarURL({ extension: 'png', size: 256 }),
      avatarIcon: o.icon,
      meta: [o.user.tag ?? o.user.username, `ID: ${o.user.id}`],
      badge: { top: up(o.chip), bottom: `Yetkili: ${o.moderator.username}`, color: o.color },
      engine: 'Mini Moderation',
      accent: o.color,
      columns: [
        {
          title: 'İşlem Detayı',
          icon: o.icon,
          color: o.color,
          blocks: o.fields.map(([icon, label, value]) => ({ type: 'kv', icon, label, value })),
        },
        {
          title: 'Sebep',
          icon: 'reason',
          color: C.violet,
          blocks: [
            { type: 'text', text: o.reason, maxLines: 5 },
            { type: 'summary', label: 'Durum', value: o.result ?? 'Tamamlandı', color: o.color },
          ],
        },
      ],
    },
    { name: 'islem', type: o.type, sections: o.text ? [o.text] : [] },
  );
}

export { up, hexA, rr, font, clip, spaced, icon, remoteImage, drawCover, renderPanel, canvasCard, actionCard, asEdit, stamp, dateTR, fmt, pct, pctText, C as COLORS, BRAND };
