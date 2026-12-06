// Gelen / giden uye karti (giris-cikis kanalina gonderilir).
import { createCanvas } from '@napi-rs/canvas';
import { COLORS as C, clip, font, hexA, remoteImage, rr, spaced, up } from '../utils/canvas';

const W = 1100;
const H = 420;
const NUM = '"Bahnschrift", "Segoe UI", "Noto Sans", "DejaVu Sans", sans-serif';

// "2 yıl 3 ay", "5 gün", "3 saat" gibi kisa sure
function age(ms) {
  const m = Math.max(0, ms) / 60000;
  const day = m / 1440;
  if (day >= 365) {
    const y = Math.floor(day / 365);
    const mo = Math.floor((day % 365) / 30);
    return mo ? `${y} yıl ${mo} ay` : `${y} yıl`;
  }
  if (day >= 30) return `${Math.floor(day / 30)} ay ${Math.floor(day % 30)} gün`.replace(/ 0 gün$/, '');
  if (day >= 1) return `${Math.floor(day)} gün`;
  if (m >= 60) return `${Math.floor(m / 60)} saat`;
  return `${Math.max(1, Math.floor(m))} dakika`;
}

const dateTR = (ms) =>
  new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(ms));

/**
 * @param {object} o
 * @param {'join'|'leave'} o.kind
 * @param {string} o.displayName @param {string} o.username @param {string} [o.avatar]
 * @param {string} o.guildName @param {string} [o.guildIcon]
 * @param {[string, string][]} o.tiles alttaki 3 bilgi kutusu [etiket, deger]
 * @param {boolean} [o.newAccount] 7 gunden yeni hesap uyarisi
 */
async function renderWelcomeCard(o) {
  const join = o.kind === 'join';
  const accent = join ? C.green : C.rose;
  const accent2 = join ? C.cyan : C.violet;
  const [avatar, gicon] = await Promise.all([remoteImage(o.avatar), remoteImage(o.guildIcon)]);
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // Zemin
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#111113');
  bg.addColorStop(1, '#050505');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  if (avatar) {
    ctx.save();
    ctx.filter = 'blur(60px)';
    ctx.globalAlpha = 0.35;
    ctx.drawImage(avatar, -100, -300, 700, 700);
    ctx.restore();
  }
  const glow = (x, y, r, color, a) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, hexA(color, a));
    g.addColorStop(1, hexA(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };
  glow(210, H / 2, 380, accent, 0.25);
  glow(W, H, 500, accent2, 0.14);
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 22; y < H; y += 22) for (let x = 22; x < W; x += 22) ctx.fillRect(x, y, 1.4, 1.4);

  rr(ctx, 12, 12, W - 24, H - 24, 30);
  const border = ctx.createLinearGradient(0, 0, W, H);
  border.addColorStop(0, hexA(accent, 0.8));
  border.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  border.addColorStop(1, hexA(accent2, 0.6));
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Avatar + yorunge
  const cx = 215;
  const cy = H / 2;
  const R = 112;
  ctx.strokeStyle = hexA(accent, 0.18);
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 8]);
  ctx.beginPath();
  ctx.arc(cx, cy, R + 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ([[-0.9, accent], [0.6, accent2], [2.3, C.pink]] as [number, string][]).forEach(([a, col]) => {
    ctx.fillStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * (R + 34), cy + Math.sin(a) * (R + 34), 5, 0, Math.PI * 2);
    ctx.fill();
  });
  const ring = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  ring.addColorStop(0, accent);
  ring.addColorStop(1, accent2);
  ctx.fillStyle = ring;
  ctx.shadowColor = hexA(accent, 0.7);
  ctx.shadowBlur = 30;
  ctx.beginPath();
  ctx.arc(cx, cy, R + 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#111113';
  ctx.beginPath();
  ctx.arc(cx, cy, R + 1, 0, Math.PI * 2);
  ctx.fill();
  if (avatar) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R - 3, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(avatar, cx - R + 3, cy - R + 3, (R - 3) * 2, (R - 3) * 2);
    if (!join) {
      // Ayrilan uye soluk gorunur
      ctx.fillStyle = 'rgba(5,5,5,0.4)';
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    }
    ctx.restore();
  }

  // Sag taraf
  const tx = 400;
  const tw = W - tx - 50;

  // Rozetler
  let chipX = tx;
  const chip = (text, color) => {
    font(ctx, 12, 800);
    const label = up(text);
    const w = ctx.measureText(label).width + label.length * 0.8 + 36;
    rr(ctx, chipX, 46, w, 28, 14);
    ctx.fillStyle = hexA(color, 0.14);
    ctx.fill();
    ctx.strokeStyle = hexA(color, 0.45);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(chipX + 14, 60, 4, 0, Math.PI * 2);
    ctx.fill();
    spaced(ctx, label, chipX + 26, 65, 0.8);
    chipX += w + 10;
  };
  chip(join ? 'Yeni Üye' : 'Üye Ayrıldı', accent);
  if (o.newAccount) chip('Yeni Hesap', C.amber);

  // Baslik
  font(ctx, 54, 900);
  const tg = ctx.createLinearGradient(tx, 0, tx + 480, 0);
  tg.addColorStop(0, '#ffffff');
  tg.addColorStop(1, accent);
  ctx.fillStyle = tg;
  spaced(ctx, join ? 'HOŞ GELDİN' : 'GÜLE GÜLE', tx, 134, 6);

  font(ctx, 30, 700);
  ctx.fillStyle = C.text;
  const name = clip(ctx, o.displayName, tw);
  ctx.fillText(name, tx, 180);
  font(ctx, 16, 500);
  ctx.fillStyle = C.muted;
  ctx.fillText(clip(ctx, `@${o.username}`, tw), tx, 208);

  // Bilgi kutulari
  const gap = 14;
  const bw = (tw - gap * 2) / 3;
  o.tiles.slice(0, 3).forEach(([label, value], i) => {
    const bx = tx + i * (bw + gap);
    const by = 236;
    const col = [accent, accent2, C.pink][i];
    rr(ctx, bx, by, bw, 76, 16);
    const g = ctx.createLinearGradient(bx, by, bx + bw, by + 76);
    g.addColorStop(0, hexA(col, 0.14));
    g.addColorStop(1, hexA(col, 0.03));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = hexA(col, 0.3);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    font(ctx, 11, 800);
    ctx.fillStyle = col;
    spaced(ctx, up(label), bx + 16, by + 26, 1);
    font(ctx, 24, 700, NUM);
    ctx.fillStyle = C.text;
    ctx.fillText(clip(ctx, value, bw - 32), bx + 16, by + 58);
  });

  // Alt satir: sunucu
  const fy = 352;
  if (gicon) {
    ctx.save();
    rr(ctx, tx, fy - 16, 32, 32, 9);
    ctx.clip();
    ctx.drawImage(gicon, tx, fy - 16, 32, 32);
    ctx.restore();
  }
  const fx = gicon ? tx + 44 : tx;
  font(ctx, 15, 700);
  ctx.fillStyle = C.text;
  const gname = clip(ctx, o.guildName, tw * 0.6);
  const gnameW = ctx.measureText(gname).width;
  ctx.fillText(gname, fx, fy + 5);
  font(ctx, 14, 500);
  ctx.fillStyle = C.muted;
  ctx.fillText(join ? 'sunucusuna katıldı' : 'sunucusundan ayrıldı', fx + gnameW + 8, fy + 5);
  font(ctx, 12, 600);
  ctx.textAlign = 'right';
  ctx.fillStyle = C.dim;
  ctx.fillText(dateTR(Date.now()), tx + tw, fy + 5);
  ctx.textAlign = 'left';

  return canvas.encode('png');
}

export { renderWelcomeCard, age, dateTR };
