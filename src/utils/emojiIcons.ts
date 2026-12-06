// Botun ozel ikon emojileri (128x128 PNG). Hepsi ayni tarzda cizilir:
// renkli gecisli yuvarlak kare zemin + kalin beyaz cizim. Discord emojileri ~22px gosterdigi icin
// cizgiler kalin, sekiller sade ve buyuk tutuldu ki kucukken de net okunsun.
import { createCanvas, Path2D } from '@napi-rs/canvas';

const SIZE = 128;
const S = SIZE / 24; // ikonlar 24'luk izgarada tanimli

const PALETTES = {
  green: ['#4ade80', '#16a34a'],
  red: ['#fb7185', '#e11d48'],
  blue: ['#60a5fa', '#2563eb'],
  purple: ['#c084fc', '#7c3aed'],
  orange: ['#fbbf24', '#f97316'],
  pink: ['#f9a8d4', '#db2777'],
  gold: ['#fbbf24', '#d97706'],
  slate: ['#94a3b8', '#475569'],
};

function tile(palette) {
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  const [from, to] = PALETTES[palette];

  // Zemin
  const grad = ctx.createLinearGradient(0, 0, SIZE, SIZE);
  grad.addColorStop(0, from);
  grad.addColorStop(1, to);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(2, 2, SIZE - 4, SIZE - 4, 34);
  ctx.fill();

  // Ust parlama (derinlik hissi)
  const shine = ctx.createLinearGradient(0, 0, 0, SIZE * 0.6);
  shine.addColorStop(0, 'rgba(255,255,255,0.28)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.roundRect(2, 2, SIZE - 4, SIZE - 4, 34);
  ctx.fill();

  // Ince ic kenar
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(3.5, 3.5, SIZE - 7, SIZE - 7, 32);
  ctx.stroke();

  return prepGlyph(canvas, ctx);
}

// Zeminsiz (madde isareti / ok gibi satir ici kullanilanlar)
function bare() {
  const canvas = createCanvas(SIZE, SIZE);
  return prepGlyph(canvas, canvas.getContext('2d'));
}

function prepGlyph(canvas, ctx) {
  ctx.scale(S, S);
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.22)';
  ctx.shadowOffsetY = 0.5 * S;
  ctx.shadowBlur = 1.2 * S;
  return { canvas, ctx };
}

const P = (d) => new Path2D(d);
const stroke = (ctx, d) => ctx.stroke(P(d));
const fill = (ctx, d) => ctx.fill(P(d));
const circle = (ctx, x, y, r, mode = 'fill') => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx[mode]();
};

const SPEAKER = 'M4.5 9.5 H7.5 L11.5 6 V18 L7.5 14.5 H4.5 Z';
const SHIELD = 'M12 3.5 L18.5 6 V11.2 C18.5 15.3 15.8 18.6 12 20.5 C8.2 18.6 5.5 15.3 5.5 11.2 V6 Z';

// Her ikon: [renk paleti, cizim fonksiyonu]. Renk null ise zeminsiz cizilir.
const ICONS = {
  yes: ['green', (c) => stroke(c, 'M6.5 12.5 L10.5 16.5 L17.5 8')],
  no: ['red', (c) => stroke(c, 'M7.5 7.5 L16.5 16.5 M16.5 7.5 L7.5 16.5')],
  info: ['blue', (c) => { circle(c, 12, 7.3, 1.6); stroke(c, 'M12 11 V17.5'); }],
  warn: ['orange', (c) => { stroke(c, 'M12 6.5 V13'); circle(c, 12, 17, 1.6); }],

  guard: ['purple', (c) => { stroke(c, SHIELD); fill(c, 'M12 7.5 L15.5 8.9 V11.6 C15.5 13.9 14.1 15.7 12 16.8 C9.9 15.7 8.5 13.9 8.5 11.6 V8.9 Z'); }],
  mod: ['purple', (c) => { stroke(c, SHIELD); stroke(c, 'M9 11.8 L11.2 14 L15.2 9.6'); }],
  ban: ['red', (c) => {
    c.save(); c.translate(12, 12); c.rotate(-Math.PI / 4);
    c.beginPath(); c.roundRect(-5.5, -7.5, 11, 5, 1.2); c.fill();
    c.beginPath(); c.roundRect(-1.2, -2.5, 2.4, 10.5, 1.2); c.fill();
    c.restore();
  }],
  user: ['pink', (c) => { circle(c, 12, 8.6, 3.4); fill(c, 'M5.5 19 C5.5 15 8.4 13.2 12 13.2 C15.6 13.2 18.5 15 18.5 19 Z'); }],
  limit: ['pink', (c) => {
    circle(c, 9, 9, 2.8); fill(c, 'M3.8 18.5 C3.8 15.2 6 13.6 9 13.6 C12 13.6 14.2 15.2 14.2 18.5 Z');
    circle(c, 16.2, 9.6, 2.3); fill(c, 'M15.6 13.9 C18.3 13.8 20.2 15.3 20.2 18.5 H15.8 C15.8 16.6 15.5 15.1 14.6 14.1 Z');
  }],
  crown: ['gold', (c) => { fill(c, 'M4.5 16 L5.3 8.2 L9.3 11.4 L12 6 L14.7 11.4 L18.7 8.2 L19.5 16 Z'); c.beginPath(); c.roundRect(5, 17.2, 14, 2.2, 1); c.fill(); }],
  eye: ['pink', (c) => { stroke(c, 'M3.5 12 C6.2 7.6 17.8 7.6 20.5 12 C17.8 16.4 6.2 16.4 3.5 12 Z'); circle(c, 12, 12, 2.7); }],
  lock: ['purple', (c) => { c.beginPath(); c.roundRect(6, 11, 12, 9, 2); c.fill(); stroke(c, 'M8.7 11 V8.3 a3.3 3.3 0 0 1 6.6 0 V11'); }],
  unlock: ['green', (c) => { c.beginPath(); c.roundRect(6, 11, 12, 9, 2); c.fill(); stroke(c, 'M8.7 11 V8.3 a3.3 3.3 0 0 1 6.4 -1.1'); }],
  edit: ['orange', (c) => {
    c.save(); c.translate(12, 12); c.rotate(Math.PI / 4);
    c.beginPath(); c.roundRect(-2, -8.5, 4, 12.5, 0.8); c.fill();
    fill(c, 'M-2 5 L2 5 L0 8.6 Z');
    c.restore();
  }],
  trash: ['red', (c) => { stroke(c, 'M5.5 7.5 H18.5 M10 7.5 V5.5 H14 V7.5'); fill(c, 'M7 9.5 H17 L16.1 18.6 a1.6 1.6 0 0 1 -1.6 1.4 H9.5 a1.6 1.6 0 0 1 -1.6 -1.4 Z'); }],
  reason: ['orange', (c) => { c.beginPath(); c.roundRect(6, 4, 12, 16, 2); c.stroke(); stroke(c, 'M9 9 H15 M9 12.5 H15 M9 16 H12.5'); }],
  proof: ['orange', (c) => stroke(c, 'M15.5 8 L9.4 14.1 a1.7 1.7 0 0 0 2.4 2.4 L18 10.3 a3.4 3.4 0 0 0 -4.8 -4.8 L7 11.7 a5 5 0 0 0 7.1 7.1 L18.5 14.4')],
  time: ['orange', (c) => { circle(c, 12, 12, 7.5, 'stroke'); stroke(c, 'M12 8 V12 L14.8 13.8'); }],
  channel: ['blue', (c) => stroke(c, 'M10 5 L8.5 19 M15.5 5 L14 19 M6 9.5 H18.5 M5.5 14.5 H18')],
  invite: ['pink', (c) => {
    stroke(c, 'M10.5 13.5 a3.3 3.3 0 0 0 4.7 0 L18 10.7 a3.3 3.3 0 0 0 -4.7 -4.7 L12 7.3');
    stroke(c, 'M13.5 10.5 a3.3 3.3 0 0 0 -4.7 0 L6 13.3 a3.3 3.3 0 0 0 4.7 4.7 L12 16.7');
  }],
  voice: ['blue', (c) => { fill(c, SPEAKER); stroke(c, 'M14.5 9.5 a3.5 3.5 0 0 1 0 5'); stroke(c, 'M17 7.3 a6.6 6.6 0 0 1 0 9.4'); }],
  unmute: ['blue', (c) => { fill(c, SPEAKER); stroke(c, 'M14.5 9.5 a3.5 3.5 0 0 1 0 5'); stroke(c, 'M17 7.3 a6.6 6.6 0 0 1 0 9.4'); }],
  mute: ['red', (c) => { fill(c, SPEAKER); stroke(c, 'M14.5 9.5 L19.5 14.5 M19.5 9.5 L14.5 14.5'); }],
  mic: ['blue', (c) => { c.beginPath(); c.roundRect(9.3, 3.5, 5.4, 10.5, 2.7); c.fill(); stroke(c, 'M6.8 11.3 a5.2 5.2 0 0 0 10.4 0 M12 16.6 V20'); }],
  role: ['purple', (c) => { fill(c, 'M4.5 5.8 a1.3 1.3 0 0 1 1.3 -1.3 H11.6 L19.6 12.5 a1.3 1.3 0 0 1 0 1.8 L14.3 19.6 a1.3 1.3 0 0 1 -1.8 0 L4.5 11.6 Z'); c.save(); c.globalCompositeOperation = 'destination-out'; c.shadowColor = 'transparent'; circle(c, 8.4, 8.4, 1.6); c.restore(); }],
  settings: ['slate', (c) => {
    c.beginPath();
    const teeth = 8;
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i / (teeth * 2)) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 8 : 6.4;
      const spread = (Math.PI / (teeth * 2)) * 0.55;
      c.lineTo(12 + Math.cos(a - spread) * r, 12 + Math.sin(a - spread) * r);
      c.lineTo(12 + Math.cos(a + spread) * r, 12 + Math.sin(a + spread) * r);
    }
    c.closePath(); c.fill();
    c.save(); c.globalCompositeOperation = 'destination-out'; c.shadowColor = 'transparent'; circle(c, 12, 12, 2.6); c.restore();
  }],
  stats: ['blue', (c) => { for (const [x, h] of [[6.5, 6], [11, 10], [15.5, 13]]) { c.beginPath(); c.roundRect(x, 19 - h, 3, h, 1.2); c.fill(); } }],
  bot: ['slate', (c) => {
    c.beginPath(); c.roundRect(5.5, 8.5, 13, 10, 3); c.fill();
    stroke(c, 'M12 8.5 V5.5'); circle(c, 12, 4.8, 1.3);
    c.save(); c.globalCompositeOperation = 'destination-out'; c.shadowColor = 'transparent';
    circle(c, 9.4, 13.2, 1.5); circle(c, 14.6, 13.2, 1.5); c.restore();
  }],
  dice: ['pink', (c) => {
    c.beginPath(); c.roundRect(5, 5, 14, 14, 3); c.fill();
    c.save(); c.globalCompositeOperation = 'destination-out'; c.shadowColor = 'transparent';
    for (const [x, y] of [[8.6, 8.6], [15.4, 8.6], [12, 12], [8.6, 15.4], [15.4, 15.4]]) circle(c, x, y, 1.35);
    c.restore();
  }],

  // Zeminsiz satir ici isaretler
  arrow: [null, (c) => {
    const g = c.createLinearGradient(0, 0, 24, 24); g.addColorStop(0, '#f9a8d4'); g.addColorStop(1, '#a855f7');
    c.strokeStyle = g; c.lineWidth = 4.2; c.shadowColor = 'transparent';
    stroke(c, 'M8 5 L15.5 12 L8 19');
  }],
  dot: [null, (c) => {
    const g = c.createLinearGradient(8, 8, 16, 16); g.addColorStop(0, '#f9a8d4'); g.addColorStop(1, '#a855f7');
    c.fillStyle = g; c.shadowColor = 'transparent'; circle(c, 12, 12, 5.2);
  }],
};

async function drawIcon(name) {
  const icon = ICONS[name];
  if (!icon) return null;
  const [palette, draw] = icon;
  const { canvas, ctx } = palette ? tile(palette) : bare();
  draw(ctx);
  return canvas.encode('png');
}

const ICON_NAMES = Object.keys(ICONS);
export { drawIcon, ICON_NAMES };
