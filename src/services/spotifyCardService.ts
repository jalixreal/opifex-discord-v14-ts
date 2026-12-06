// .spo kart cizimi: albumden renk alan bulanik zemin, vinil plakli kapak, ekolayzer ve ilerleme cubugu.
import { createCanvas, loadImage } from '@napi-rs/canvas';

const FONT = '"Segoe UI", "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif';
const NUM = '"Bahnschrift", "Segoe UI", "Noto Sans", "DejaVu Sans", sans-serif';
const GREEN = '#1ed760'; // sadece Spotify logosu
const MONO = '#e4e4e7';
const W = 1100;
const H = 420;

async function remote(url) {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    return res.ok ? await loadImage(Buffer.from(await res.arrayBuffer())) : null;
  } catch {
    return null;
  }
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function clip(ctx, text, max) {
  let s = String(text ?? '');
  if (ctx.measureText(s).width <= max) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

// Kapagin baskin rengi (cok koyu / cok acik pikseller atlanir)
function dominant(img) {
  if (!img) return [30, 215, 96];
  const c = createCanvas(24, 24);
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0, 24, 24);
  const d = x.getImageData(0, 0, 24, 24).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const max = Math.max(d[i], d[i + 1], d[i + 2]);
    const min = Math.min(d[i], d[i + 1], d[i + 2]);
    if (max < 40 || min > 225) continue;
    const weight = 1 + (max - min) / 40; // canli renkler daha agir
    r += d[i] * weight; g += d[i + 1] * weight; b += d[i + 2] * weight; n += weight;
  }
  if (!n) return [120, 120, 140];
  return [r / n, g / n, b / n].map(Math.round);
}

const rgba = (rgb: number[], a: number) => `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`;
// Yazinin okunabilmesi icin rengi biraz parlatir
const lift = (c, k = 0.35) => c.map((v) => Math.round(v + (255 - v) * k));

const mmss = (ms) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

function spotifyLogo(ctx, cx, cy, r) {
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0b0b0b';
  ctx.lineCap = 'round';
  [[0.62, 0.17, -0.3], [0.48, 0.13, 0.02], [0.34, 0.1, 0.3]].forEach(([w, lw, dy]) => {
    ctx.lineWidth = r * lw;
    ctx.beginPath();
    ctx.ellipse(cx, cy + dy * r + r * 0.55, r * w * 1.05, r * 0.55, 0, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
  });
  ctx.lineCap = 'butt';
}

/**
 * @param {object} o
 * @param {string} o.title  @param {string} o.artist  @param {string} [o.album]
 * @param {string} [o.cover] kapak URL  @param {string} [o.avatar] dinleyen avatari
 * @param {string} o.listener dinleyenin adi
 * @param {number} [o.start] @param {number} [o.end] ms zaman damgalari
 */
async function renderSpotifyCard(o) {
  const [cover, avatar] = await Promise.all([remote(o.cover), remote(o.avatar)]);
  // Koyu tema: kapak rengi griye cekilir (hafif sicaklik kalir)
  const base = dominant(cover).map((v, _i, a) => Math.round(v * 0.25 + ((a[0] + a[1] + a[2]) / 3) * 0.75));
  const accent = lift(base, 0.25);
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // Zemin: koyu + bulanik kapak + renk parlamasi
  ctx.fillStyle = '#08080c';
  ctx.fillRect(0, 0, W, H);
  if (cover) {
    ctx.save();
    ctx.filter = 'blur(48px)';
    ctx.globalAlpha = 0.55;
    ctx.drawImage(cover, -120, -320, W + 240, W + 240);
    ctx.restore();
  }
  const shade = ctx.createLinearGradient(0, 0, W, 0);
  shade.addColorStop(0, 'rgba(8,8,12,0.35)');
  shade.addColorStop(0.45, 'rgba(8,8,12,0.72)');
  shade.addColorStop(1, 'rgba(8,8,12,0.9)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(220, H / 2, 0, 220, H / 2, 420);
  glow.addColorStop(0, rgba(base, 0.35));
  glow.addColorStop(1, rgba(base, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Ince cizgi doku
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);

  // Cerceve
  rr(ctx, 10, 10, W - 20, H - 20, 30);
  ctx.strokeStyle = rgba(accent, 0.45);
  ctx.lineWidth = 2;
  ctx.stroke();

  // Vinil plak (kapagin arkasindan cikar)
  const size = 300;
  const ax = 50;
  const ay = (H - size) / 2;
  const vx = ax + size - 40;
  const vy = H / 2;
  const vr = size / 2 - 8;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 30;
  ctx.fillStyle = '#0d0d10';
  ctx.beginPath();
  ctx.arc(vx, vy, vr, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  for (let r = vr - 8; r > 40; r -= 7) {
    ctx.strokeStyle = r % 21 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(vx, vy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  const shine = ctx.createLinearGradient(vx - vr, vy - vr, vx + vr, vy + vr);
  shine.addColorStop(0.35, 'rgba(255,255,255,0)');
  shine.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  shine.addColorStop(0.65, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.arc(vx, vy, vr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = rgba(base, 1);
  ctx.beginPath();
  ctx.arc(vx, vy, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0d0d10';
  ctx.beginPath();
  ctx.arc(vx, vy, 6, 0, Math.PI * 2);
  ctx.fill();

  // Kapak
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 10;
  rr(ctx, ax, ay, size, size, 22);
  ctx.fillStyle = '#16161c';
  ctx.fill();
  ctx.restore();
  if (cover) {
    ctx.save();
    rr(ctx, ax, ay, size, size, 22);
    ctx.clip();
    ctx.drawImage(cover, ax, ay, size, size);
    ctx.restore();
  } else {
    spotifyLogo(ctx, ax + size / 2, ay + size / 2, 70);
  }
  rr(ctx, ax, ay, size, size, 22);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Sag taraf
  const tx = vx + vr + 44;
  const tw = W - tx - 54;

  // Ust satir: rozet + logo
  ctx.font = `800 12px ${FONT}`;
  const chip = 'ŞU AN DİNLİYOR';
  const cw = ctx.measureText(chip).width + 44;
  rr(ctx, tx, 46, cw, 28, 14);
  ctx.fillStyle = 'rgba(228,228,231,0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(228,228,231,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Mini ekolayzer
  ctx.fillStyle = MONO;
  [7, 12, 5].forEach((h, i) => ctx.fillRect(tx + 12 + i * 5, 60 + 6 - h / 2, 3, h));
  ctx.fillText(chip, tx + 32, 65);
  spotifyLogo(ctx, W - 72, 60, 17);

  // Sarki adi (sigmazsa kuculur, sonra kesilir)
  let size1 = 46;
  for (; size1 > 28; size1 -= 2) {
    ctx.font = `800 ${size1}px ${FONT}`;
    if (ctx.measureText(o.title).width <= tw) break;
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillText(clip(ctx, o.title, tw), tx, 132);

  ctx.font = `600 22px ${FONT}`;
  ctx.fillStyle = rgba(lift(base, 0.55), 1);
  ctx.fillText(clip(ctx, o.artist, tw), tx, 168);
  if (o.album) {
    ctx.font = `500 15px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText(clip(ctx, `Albüm • ${o.album}`, tw), tx, 196);
  }

  // Ekolayzer cubuklari (sarki adina gore sabit desen)
  let seed = [...o.title].reduce((a, c) => a + c.charCodeAt(0), 0);
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const bars = 48;
  const bw = tw / bars;
  const progress = o.start && o.end ? Math.min(1, Math.max(0, (Date.now() - o.start) / (o.end - o.start))) : 0;
  for (let i = 0; i < bars; i++) {
    const h = 8 + Math.pow(rand(), 1.4) * 42;
    const played = i / bars <= progress;
    ctx.fillStyle = played ? rgba(accent, 0.9) : 'rgba(255,255,255,0.13)';
    rr(ctx, tx + i * bw + 1, 262 - h, bw - 3, h, 2);
    ctx.fill();
  }

  // Ilerleme cubugu
  const py = 284;
  rr(ctx, tx, py, tw, 8, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  if (progress > 0) {
    const g = ctx.createLinearGradient(tx, 0, tx + tw * progress, 0);
    g.addColorStop(0, MONO);
    g.addColorStop(1, rgba(accent, 1));
    rr(ctx, tx, py, Math.max(8, tw * progress), 8, 4);
    ctx.fillStyle = g;
    ctx.shadowColor = 'rgba(228,228,231,0.6)';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(tx + tw * progress, py + 4, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = `600 15px ${NUM}`;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  const elapsed = o.start ? Date.now() - o.start : 0;
  const total = o.start && o.end ? o.end - o.start : 0;
  ctx.fillText(mmss(Math.min(elapsed, total || elapsed)), tx, py + 32);
  ctx.textAlign = 'right';
  ctx.fillText(total ? mmss(total) : '--:--', tx + tw, py + 32);
  ctx.textAlign = 'left';

  // Alt satir: dinleyen
  const ly = 358;
  if (avatar) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(tx + 16, ly, 16, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(avatar, tx, ly - 16, 32, 32);
    ctx.restore();
    ctx.strokeStyle = MONO;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tx + 16, ly, 17, 0, Math.PI * 2);
    ctx.stroke();
  }
  const lx = avatar ? tx + 44 : tx;
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  const name = clip(ctx, o.listener, tw * 0.55);
  const nameW = ctx.measureText(name).width;
  ctx.fillText(name, lx, ly + 5);
  ctx.font = `500 15px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText('Spotify\'da dinliyor', lx + nameW + 8, ly + 5);
  if (total) {
    ctx.textAlign = 'right';
    ctx.font = `700 13px ${FONT}`;
    ctx.fillStyle = rgba(accent, 1);
    ctx.fillText(`KALAN ${mmss(Math.max(0, total - elapsed))}`, tx + tw, ly + 5);
    ctx.textAlign = 'left';
  }

  return canvas.encode('png');
}

export { renderSpotifyCard };
