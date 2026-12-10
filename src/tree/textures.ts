import * as THREE from 'three';

/**
 * Creates a soft radial glow texture for sparkling particles and snow.
 */
export function createGlowTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.2, 'rgba(255, 252, 235, 0.9)');
  grad.addColorStop(0.45, 'rgba(255, 230, 175, 0.35)');
  grad.addColorStop(1.0, 'rgba(255, 220, 140, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a delicate 6-pointed snowflake texture.
 */
export function createSnowflakeTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.translate(c, c);
  const bg = ctx.createRadialGradient(0, 0, 0, 0, 0, c);
  bg.addColorStop(0, 'rgba(255,255,255,0.95)');
  bg.addColorStop(0.35, 'rgba(220,245,255,0.45)');
  bg.addColorStop(1, 'rgba(200,235,255,0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, c, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -c * 0.68);
    ctx.moveTo(0, -c * 0.36);
    ctx.lineTo(-c * 0.16, -c * 0.5);
    ctx.moveTo(0, -c * 0.36);
    ctx.lineTo(c * 0.16, -c * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an illustrated festive Polaroid card texture when no user image is provided.
 */
export function createWishCardTexture(
  title: string,
  subtitle: string,
  palette: [string, string],
  motif: 'tree' | 'star' | 'gift' | 'snow'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 600;
  const ctx = canvas.getContext('2d')!;

  // Polaroid paper frame
  ctx.fillStyle = '#fcf8f0';
  ctx.fillRect(0, 0, 512, 600);

  // Subtle paper border
  ctx.strokeStyle = '#e6decb';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 596);

  // Artwork viewport
  const pad = 28;
  const artW = 512 - pad * 2;
  const artH = 430;
  const grad = ctx.createLinearGradient(pad, pad, pad + artW, pad + artH);
  grad.addColorStop(0, palette[0]);
  grad.addColorStop(1, palette[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(pad, pad, artW, artH);

  // Starry specks inside art
  for (let i = 0; i < 42; i++) {
    const sx = pad + ((i * 97) % artW);
    const sy = pad + ((i * 53) % artH);
    const r = (i % 3) + 1;
    ctx.fillStyle = `rgba(255, 245, 210, ${0.25 + (i % 5) * 0.12})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Center motif
  const cx = 256;
  const cy = pad + artH * 0.52;
  ctx.save();
  ctx.translate(cx, cy);

  if (motif === 'tree') {
    ctx.fillStyle = '#f5d076';
    drawStarPath(ctx, 0, -118, 5, 18, 8);
    ctx.fill();

    const tiers = [
      { y: -96, w: 60, h: 66 },
      { y: -48, w: 96, h: 82 },
      { y: 10, w: 132, h: 98 },
    ];
    for (const t of tiers) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.beginPath();
      ctx.moveTo(0, t.y);
      ctx.lineTo(-t.w, t.y + t.h);
      ctx.lineTo(t.w, t.y + t.h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 232, 163, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.fillStyle = '#d99b43';
    ctx.fillRect(-16, 108, 32, 34);
  } else if (motif === 'star') {
    ctx.fillStyle = 'rgba(255, 230, 150, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, 105, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe28a';
    drawStarPath(ctx, 0, 0, 5, 86, 36);
    ctx.fill();
  } else if (motif === 'gift') {
    ctx.fillStyle = '#d94854';
    ctx.fillRect(-68, -50, 136, 118);
    ctx.fillStyle = '#f5d076';
    ctx.fillRect(-12, -50, 24, 118);
    ctx.fillRect(-68, -4, 136, 22);
    ctx.strokeStyle = '#ffe8a3';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(-24, -68, 24, 16, -0.35, 0, Math.PI * 2);
    ctx.ellipse(24, -68, 24, 16, 0.35, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#e2f7ff';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -90);
      ctx.moveTo(0, -48);
      ctx.lineTo(-22, -68);
      ctx.moveTo(0, -48);
      ctx.lineTo(22, -68);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();

  // Caption area
  ctx.fillStyle = '#252830';
  ctx.font = 'bold 30px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 514);

  ctx.fillStyle = '#737987';
  ctx.font = '20px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(subtitle, 256, 554);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Wraps a user-uploaded HTMLImageElement into a Polaroid card texture.
 */
export function createPhotoPolaroidTexture(img: HTMLImageElement, title: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 600;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fcf8f0';
  ctx.fillRect(0, 0, 512, 600);
  ctx.strokeStyle = '#e6decb';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 596);

  const pad = 28;
  const artW = 512 - pad * 2;
  const artH = 430;

  // Center-crop cover fit
  const imgRatio = img.width / img.height;
  const boxRatio = artW / artH;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, pad, pad, artW, artH);

  ctx.fillStyle = '#252830';
  ctx.font = 'bold 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title.slice(0, 18), 256, 520);

  ctx.fillStyle = '#8b8f9c';
  ctx.font = '18px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('Merry Christmas ✦ 2026', 256, 558);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawStarPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerRadius: number,
  innerRadius: number
): void {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
    rot += step;
  }
  ctx.closePath();
}

/**
 * Creates a soft radial snow-pedestal glow texture for the tree floor.
 */
export function createFloorGlowTexture(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 248, 225, 0.58)');
  grad.addColorStop(0.28, 'rgba(180, 225, 255, 0.30)');
  grad.addColorStop(0.62, 'rgba(110, 175, 245, 0.09)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255, 232, 168, 0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.44, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 232, 168, 0.2)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 10]);
  ctx.beginPath();
  ctx.arc(c, c, c * 0.62, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a glowing sky-lantern / wish banner sprite texture.
 */
export function createWishBannerTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 160);
  grad.addColorStop(0, 'rgba(255, 218, 128, 0.92)');
  grad.addColorStop(1, 'rgba(255, 168, 118, 0.92)');

  ctx.fillStyle = 'rgba(18, 32, 58, 0.82)';
  roundRect(ctx, 16, 24, 480, 112, 56);
  ctx.fill();

  ctx.strokeStyle = grad;
  ctx.lineWidth = 4;
  roundRect(ctx, 16, 24, 480, 112, 56);
  ctx.stroke();

  ctx.fillStyle = '#fff5d6';
  ctx.font = 'bold 34px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`✦ ${text.slice(0, 14)} ✦`, 256, 80);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
