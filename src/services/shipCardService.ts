import { createCanvas, loadImage } from '@napi-rs/canvas';

// Windows'ta Segoe UI / Georgia, Linux sunucuda Noto / DejaVu kullanilir (Turkce karakterleri destekler)
const FONT_UI = '"Segoe UI", "Noto Sans", "DejaVu Sans", "Liberation Sans", sans-serif';
const FONT_SERIF = '"Georgia", "Noto Serif", "DejaVu Serif", "Liberation Serif", serif';

function rgba(red, green, blue, alpha = 1) {
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function hexToRgba(hex, alpha) {
  if (typeof hex !== 'string') return `rgba(255, 111, 159, ${alpha})`;
  let r = 0, g = 0, b = 0;
  if (hex.length === 7) {
    r = parseInt(hex.slice(1, 3), 16);
    g = parseInt(hex.slice(3, 5), 16);
    b = parseInt(hex.slice(5, 7), 16);
  } else if (hex.length === 4) {
    r = parseInt(hex[1]+hex[1], 16);
    g = parseInt(hex[2]+hex[2], 16);
    b = parseInt(hex[3]+hex[3], 16);
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawPanelInline(ctx, px, py, pw, ph, radius, fillStyle, strokeStyle) {
  ctx.fillStyle = fillStyle;
  fillRoundedRect(ctx, px, py, pw, ph, radius);
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = 2;
    strokeRoundedRect(ctx, px, py, pw, ph, radius);
  }
}

function appendRoundedRectPath(context, x, y, width, height, radius) {
  const safeRadius = Math.min(radius, width / 2, height / 2);

  context.beginPath();
  context.moveTo(x + safeRadius, y);
  context.lineTo(x + width - safeRadius, y);
  context.arcTo(x + width, y, x + width, y + safeRadius, safeRadius);
  context.lineTo(x + width, y + height - safeRadius);
  context.arcTo(x + width, y + height, x + width - safeRadius, y + height, safeRadius);
  context.lineTo(x + safeRadius, y + height);
  context.arcTo(x, y + height, x, y + height - safeRadius, safeRadius);
  context.lineTo(x, y + safeRadius);
  context.arcTo(x, y, x + safeRadius, y, safeRadius);
  context.closePath();
}

function fillRoundedRect(context, x, y, width, height, radius) {
  appendRoundedRectPath(context, x, y, width, height, radius);
  context.fill();
}

function strokeRoundedRect(context, x, y, width, height, radius) {
  appendRoundedRectPath(context, x, y, width, height, radius);
  context.stroke();
}

function fitText(context, text, options) {
  const {
    family = FONT_UI,
    maxSize,
    maxWidth,
    minSize,
    weight = 700,
  } = options;
  let size = maxSize;

  while (size >= minSize) {
    context.font = `${weight} ${size}px ${family}`;
    if (context.measureText(String(text ?? '')).width <= maxWidth) {
      return {
        font: context.font,
        text: String(text ?? ''),
      };
    }

    size -= 2;
  }

  context.font = `${weight} ${minSize}px ${family}`;
  return {
    font: context.font,
    text: String(text ?? '').slice(0, 28),
  };
}

function drawRoundedImage(context, image, x, y, width, height, radius) {
  const imageRatio = image.width / image.height;
  const targetRatio = width / height;

  let drawWidth = width;
  let drawHeight = height;
  let offsetX = x;
  let offsetY = y;

  if (imageRatio > targetRatio) {
    drawWidth = height * imageRatio;
    offsetX = x - (drawWidth - width) / 2;
  } else {
    drawHeight = width / imageRatio;
    offsetY = y - (drawHeight - height) / 2;
  }

  context.save();
  appendRoundedRectPath(context, x, y, width, height, radius);
  context.clip();
  context.drawImage(image, offsetX, offsetY, drawWidth, drawHeight);
  context.restore();
}

async function safeLoadImage(url) {
  if (!url) {
    return null;
  }

  try {
    return await loadImage(url);
  } catch {
    return null;
  }
}

function drawBackground(context, width, height, palette) {
  const baseGradient = context.createLinearGradient(0, 0, width, height);
  baseGradient.addColorStop(0, palette.backgroundStart);
  baseGradient.addColorStop(1, palette.backgroundEnd);
  context.fillStyle = baseGradient;
  context.fillRect(0, 0, width, height);

  const glow = context.createRadialGradient(width * 0.52, height * 0.34, 50, width * 0.52, height * 0.34, 300);
  glow.addColorStop(0, palette.glow);
  glow.addColorStop(1, rgba(255, 255, 255, 0));
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  context.fillStyle = palette.accentWarm;
  context.globalAlpha = 0.25;
  context.beginPath();
  context.arc(170, 108, 78, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(width - 170, 118, 92, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(width * 0.5, height - 72, 130, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;

  context.fillStyle = palette.dot;
  context.globalAlpha = 0.34;
  for (const [x, y, radius] of [
    [112, 470, 8],
    [166, 505, 5],
    [230, 146, 6],
    [327, 108, 4],
    [858, 124, 7],
    [938, 162, 5],
    [974, 468, 8],
    [1016, 510, 4],
  ]) {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
}

function drawSparkle(context, x, y, size, color) {
  context.save();
  context.strokeStyle = color;
  context.lineWidth = 3;
  context.lineCap = 'round';

  context.beginPath();
  context.moveTo(x, y - size);
  context.lineTo(x, y + size);
  context.moveTo(x - size, y);
  context.lineTo(x + size, y);
  context.stroke();
  context.restore();
}

function drawTape(context, x, y, width, height, rotation, color) {
  context.save();
  context.translate(x + width / 2, y + height / 2);
  context.rotate(rotation);
  context.translate(-(x + width / 2), -(y + height / 2));
  context.fillStyle = color;
  context.globalAlpha = 0.82;
  fillRoundedRect(context, x, y, width, height, 8);
  context.restore();
  context.globalAlpha = 1;
}

function drawAvatarPlaceholder(context, x, y, width, height, palette, label) {
  const placeholder = context.createLinearGradient(x, y, x + width, y + height);
  placeholder.addColorStop(0, palette.accentSoft);
  placeholder.addColorStop(1, palette.accentWarm);
  context.fillStyle = placeholder;
  fillRoundedRect(context, x, y, width, height, 18);

  context.fillStyle = palette.textPrimary;
  context.font = `800 ${Math.floor(height * 0.28)}px ${FONT_UI}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText((label ?? '?').slice(0, 1).toUpperCase(), x + width / 2, y + height / 2 + 4);
}

function drawPolaroid(context, image, options) {
  const {
    fallbackLabel,
    name,
    palette,
    rotation,
    x,
    y,
  } = options;
  const paperWidth = 252;
  const paperHeight = 338;
  const imageWidth = 208;
  const imageHeight = 218;
  const imageX = x + 22;
  const imageY = y + 22;

  context.save();
  context.translate(x + paperWidth / 2, y + paperHeight / 2);
  context.rotate(rotation);
  context.translate(-(x + paperWidth / 2), -(y + paperHeight / 2));

  context.shadowColor = rgba(106, 74, 90, 0.18);
  context.shadowBlur = 32;
  context.shadowOffsetY = 16;
  context.fillStyle = palette.paper;
  fillRoundedRect(context, x, y, paperWidth, paperHeight, 18);
  context.shadowColor = 'transparent';
  context.strokeStyle = palette.paperEdge;
  context.lineWidth = 2;
  strokeRoundedRect(context, x, y, paperWidth, paperHeight, 18);

  if (image) {
    drawRoundedImage(context, image, imageX, imageY, imageWidth, imageHeight, 18);
  } else {
    drawAvatarPlaceholder(context, imageX, imageY, imageWidth, imageHeight, palette, fallbackLabel);
  }

  context.fillStyle = rgba(255, 255, 255, 0.3);
  fillRoundedRect(context, imageX, imageY, imageWidth, imageHeight, 18);

  drawTape(context, x + 78, y - 8, 98, 20, rotation * 0.45, palette.tape);

  const nameFit = fitText(context, name, {
    family: FONT_SERIF,
    maxSize: 30,
    maxWidth: paperWidth - 44,
    minSize: 18,
    weight: 700,
  });
  context.fillStyle = palette.textMuted;
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  context.font = nameFit.font;
  context.fillText(nameFit.text, x + paperWidth / 2, y + paperHeight - 26);
  context.restore();
}

function appendHeartPath(context, x, y, size) {
  const scale = size / 120;

  context.beginPath();
  context.moveTo(x + 60 * scale, y + 106 * scale);
  context.bezierCurveTo(
    x + 18 * scale,
    y + 76 * scale,
    x + 4 * scale,
    y + 48 * scale,
    x + 4 * scale,
    y + 24 * scale,
  );
  context.bezierCurveTo(
    x + 4 * scale,
    y + 8 * scale,
    x + 18 * scale,
    y - 4 * scale,
    x + 36 * scale,
    y - 4 * scale,
  );
  context.bezierCurveTo(
    x + 48 * scale,
    y - 4 * scale,
    x + 58 * scale,
    y + 2 * scale,
    x + 60 * scale,
    y + 14 * scale,
  );
  context.bezierCurveTo(
    x + 62 * scale,
    y + 2 * scale,
    x + 72 * scale,
    y - 4 * scale,
    x + 84 * scale,
    y - 4 * scale,
  );
  context.bezierCurveTo(
    x + 102 * scale,
    y - 4 * scale,
    x + 116 * scale,
    y + 8 * scale,
    x + 116 * scale,
    y + 24 * scale,
  );
  context.bezierCurveTo(
    x + 116 * scale,
    y + 48 * scale,
    x + 102 * scale,
    y + 76 * scale,
    x + 60 * scale,
    y + 106 * scale,
  );
  context.closePath();
}

function drawHeartBadge(context, centerX, centerY, score, palette, accentColor) {
  const badgeSize = 184;
  const badgeX = centerX - badgeSize / 2;
  const badgeY = centerY - badgeSize / 2;

  context.fillStyle = palette.heartRing;
  context.beginPath();
  context.arc(centerX, centerY, 92, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = rgba(255, 255, 255, 0.78);
  context.beginPath();
  context.arc(centerX, centerY, 70, 0, Math.PI * 2);
  context.fill();

  const heartGradient = context.createLinearGradient(centerX, badgeY + 30, centerX, badgeY + badgeSize - 20);
  heartGradient.addColorStop(0, palette.heartTop);
  heartGradient.addColorStop(1, palette.heartBottom);
  context.fillStyle = heartGradient;
  context.shadowColor = accentColor ?? palette.accent;
  context.shadowBlur = 30;
  appendHeartPath(context, badgeX + 32, badgeY + 38, 120);
  context.fill();
  context.shadowColor = 'transparent';

  context.fillStyle = palette.textPrimary;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `900 54px ${FONT_UI}`;
  context.fillText(`%${score}`, centerX, centerY + 8);
}

function drawStatusPill(context, x, y, width, label, palette) {
  context.fillStyle = rgba(255, 255, 255, 0.78);
  fillRoundedRect(context, x, y, width, 42, 21);
  context.strokeStyle = rgba(255, 255, 255, 0.62);
  context.lineWidth = 2;
  strokeRoundedRect(context, x, y, width, 42, 21);
  context.fillStyle = palette.textPrimary;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `800 22px ${FONT_UI}`;
  context.fillText(label, x + width / 2, y + 22);
}

async function renderShipCard(view) {
  const width = 1200;
  const height = 700;
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  
  // Use passed palette or fallback
  const palette = view.theme?.palette ?? {
    accent: '#ff6f9f',
    backgroundStart: '#141416',
    backgroundEnd: '#1d1519',
    glow: '#ff6f9f',
    textPrimary: '#ffffff',
    textMuted: '#a3a0a4'
  };

  (context as any).antialias = 'subpixel';
  (context as any).textDrawingMode = 'glyph';

  const [leftAvatar, rightAvatar] = await Promise.all([
    safeLoadImage(view.leftAvatarUrl),
    safeLoadImage(view.rightAvatarUrl),
  ]);

  function appendHeartPath(ctx, x, y, size) {
    const scale = size / 120;
    ctx.beginPath();
    ctx.moveTo(x + 60 * scale, y + 106 * scale);
    ctx.bezierCurveTo(x + 18 * scale, y + 76 * scale, x + 4 * scale, y + 48 * scale, x + 4 * scale, y + 24 * scale);
    ctx.bezierCurveTo(x + 4 * scale, y + 8 * scale, x + 18 * scale, y - 4 * scale, x + 36 * scale, y - 4 * scale);
    ctx.bezierCurveTo(x + 48 * scale, y - 4 * scale, x + 58 * scale, y + 2 * scale, x + 60 * scale, y + 14 * scale);
    ctx.bezierCurveTo(x + 62 * scale, y + 2 * scale, x + 72 * scale, y - 4 * scale, x + 84 * scale, y - 4 * scale);
    ctx.bezierCurveTo(x + 102 * scale, y - 4 * scale, x + 116 * scale, y + 8 * scale, x + 116 * scale, y + 24 * scale);
    ctx.bezierCurveTo(x + 116 * scale, y + 48 * scale, x + 102 * scale, y + 76 * scale, x + 60 * scale, y + 106 * scale);
    ctx.closePath();
  }

  // Deep Premium Romantic Background
  const bgGradient = context.createLinearGradient(0, 0, width, height);
  bgGradient.addColorStop(0, '#1a0b12');
  bgGradient.addColorStop(0.5, '#241018');
  bgGradient.addColorStop(1, '#1f0d14');
  context.fillStyle = bgGradient;
  context.fillRect(0, 0, width, height);

  // Atmospheric Glows
  const centerGlow = context.createRadialGradient(width/2, height/2, 50, width/2, height/2, 550);
  centerGlow.addColorStop(0, hexToRgba(view.heartColor ?? palette.accent, 0.35));
  centerGlow.addColorStop(0.5, hexToRgba(palette.accent, 0.1));
  centerGlow.addColorStop(1, 'transparent');
  context.fillStyle = centerGlow;
  context.fillRect(0, 0, width, height);

  // Floating Romantic Hearts in background
  context.fillStyle = hexToRgba(palette.accent, 0.05);
  appendHeartPath(context, 150, 80, 80); context.fill();
  appendHeartPath(context, 900, 480, 120); context.fill();
  appendHeartPath(context, 200, 500, 60); context.fill();
  appendHeartPath(context, 850, 100, 70); context.fill();

  // Header
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.font = `800 44px ${FONT_SERIF}`;
  context.fillText('U Y U M   A N A L İ Z İ', width / 2, 80);
  
  context.fillStyle = palette.accent;
  context.font = `600 22px ${FONT_UI}`;
  context.fillText(`Tema: ${view.themeLabel}  ♥  ${view.shipName}`, width / 2, 120);

  // Center Score Badge (Big Glowing Heart)
  const badgeX = width / 2;
  const badgeY = height / 2 - 20;

  context.save();
  context.shadowColor = hexToRgba(view.heartColor ?? palette.accent, 0.8);
  context.shadowBlur = 50;
  
  const heartGradient = context.createLinearGradient(badgeX, badgeY - 80, badgeX, badgeY + 80);
  heartGradient.addColorStop(0, '#ff4b72');
  heartGradient.addColorStop(1, '#c9143a');
  context.fillStyle = heartGradient;
  
  // Center heart roughly around badgeX, badgeY
  appendHeartPath(context, badgeX - 85, badgeY - 70, 170);
  context.fill();
  context.restore();

  // Score text inside the heart
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `900 58px ${FONT_UI}`;
  context.shadowColor = 'rgba(0,0,0,0.5)';
  context.shadowBlur = 10;
  context.fillText(`%${view.score}`, badgeX, badgeY - 5);
  context.shadowBlur = 0;

  // Status Pill
  if (view.isMarried) {
    drawPanelInline(context, badgeX - 80, badgeY + 110, 160, 44, 22, hexToRgba(palette.accent, 0.2), palette.accent);
    context.fillStyle = '#ffffff';
    context.font = `800 18px ${FONT_UI}`;
    context.fillText('EVLİ ÇİFT', badgeX, badgeY + 132);
  }

  // Draw Users (Glassmorphism Cards with romantic soft borders)
  const drawUserCard = (img, name, x, y, align) => {
    drawPanelInline(context, x, y, 280, 320, 30, 'rgba(255, 255, 255, 0.04)', hexToRgba(palette.accent, 0.3));

    const cx = x + 140;
    const cy = y + 130;
    
    // Avatar Frame
    context.save();
    context.shadowColor = hexToRgba(palette.accent, 0.5);
    context.shadowBlur = 40;
    context.beginPath();
    context.arc(cx, cy, 95, 0, Math.PI*2);
    context.fillStyle = '#000';
    context.fill();
    context.restore();

    if (img) {
      context.save();
      context.beginPath();
      context.arc(cx, cy, 95, 0, Math.PI*2);
      context.clip();
      
      const ratio = img.width / img.height;
      let drawW = 190, drawH = 190;
      if (ratio > 1) drawW = 190 * ratio; else drawH = 190 / ratio;
      context.drawImage(img, cx - drawW/2, cy - drawH/2, drawW, drawH);
      context.restore();
    } else {
      context.fillStyle = 'rgba(255, 255, 255, 0.1)';
      context.beginPath();
      context.arc(cx, cy, 95, 0, Math.PI*2);
      context.fill();
    }
    
    // Ring around avatar
    context.strokeStyle = hexToRgba(palette.accent, 0.8);
    context.lineWidth = 4;
    context.beginPath();
    context.arc(cx, cy, 95, 0, Math.PI*2);
    context.stroke();

    context.fillStyle = '#ffffff';
    context.textAlign = 'center';
    context.font = `800 24px ${FONT_UI}`;
    const nameFit = fitText(context, name, { maxWidth: 240, maxSize: 24, minSize: 16, weight: 800 });
    context.font = nameFit.font;
    context.fillText(nameFit.text, cx, y + 260);
  };

  drawUserCard(leftAvatar, view.leftName, 120, 160, 'left');
  drawUserCard(rightAvatar, view.rightName, 800, 160, 'right');

  // Bottom text
  context.fillStyle = '#ffffff';
  context.font = `800 28px ${FONT_UI}`;
  context.fillText(view.statusText, width / 2, 570);

  context.fillStyle = hexToRgba('#ffffff', 0.7);
  context.font = `500 18px ${FONT_UI}`;
  context.fillText(view.subtitle, width / 2, 610);
  context.fillText(view.footerText, width / 2, 640);

  return canvas.encode('png');
}

export { renderShipCard };
