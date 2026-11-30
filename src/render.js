import { canvasFont } from './fonts.js';
import { foldMarks, SAFE_MM, sheetLayout, SPREADS } from './geometry.js';
import { THEMES } from './project.js';

const pictures = new WeakMap();

export function decodePhoto(blob) {
  if (!pictures.has(blob)) {
    const ready = new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const image = new Image();
      image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
      image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Obrázek se nepodařilo otevřít.')); };
      image.src = url;
    });
    pictures.set(blob, ready);
  }
  return pictures.get(blob);
}

export async function preparePhotos(pages) {
  const sources = [...new Set(pages.map(page => page.photo).filter(Boolean))];
  return new Map(await Promise.all(sources.map(async blob => [blob, await decodePhoto(blob)])));
}

function star(ctx, x, y, radius, points, ratio, turn = 0) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = (i / (points * 2)) * Math.PI * 2 + turn;
    const r = i % 2 ? radius * ratio : radius;
    ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
  }
  ctx.closePath();
  ctx.fill();
}

function motif(ctx, type, x, y, w, h, theme) {
  if (type === 'none') return;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.fillStyle = theme.accent;
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = Math.max(0.55, w * 0.012);

  if (type === 'star') {
    star(ctx, w * 0.57, h * 0.52, Math.min(w, h) * 0.49, 12, 0.54, 0.15);
    ctx.fillStyle = theme.ink;
    star(ctx, w * 0.32, h * 0.63, Math.min(w, h) * 0.22, 4, 0.19);
  } else if (type === 'circle') {
    const radius = Math.min(w, h) * 0.41;
    ctx.beginPath();
    ctx.arc(w * 0.55, h * 0.5, radius, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.5, radius * (1.07 - i * 0.12), radius, 0.48, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (type === 'waves') {
    for (let row = 0; row < 7; row++) {
      ctx.beginPath();
      for (let col = 0; col <= 60; col++) {
        ctx.lineTo(col * w / 60, h * (0.18 + row * 0.11 + 0.09 * Math.sin(col / 8 + row * 0.55)));
      }
      ctx.stroke();
    }
  } else if (type === 'grid') {
    const step = w / 8;
    for (let row = -1; row < h / step + 1; row++) {
      for (let col = -1; col <= 8; col++) {
        ctx.fillStyle = (col + row) % 2 ? theme.ink : theme.paper;
        star(ctx, (col + 0.5) * step, (row + 0.5) * step, step * 0.74, 4, 0.34);
      }
    }
  } else if (type === 'city') {
    ctx.fillStyle = '#b7ac93';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e2ce9f';
    ctx.beginPath();
    ctx.arc(w * 0.74, h * 0.28, h * 0.19, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 14; i++) {
      const top = h * (0.32 + ((i * 13) % 21) / 46);
      const x = i * w / 13;
      ctx.fillStyle = i % 3 ? '#4a4234' : '#2c2922';
      ctx.fillRect(x, top, w / 12, h - top);
      ctx.fillStyle = '#b7ac93';
      for (let y = top + h * 0.09; y < h; y += h * 0.13) ctx.fillRect(x + w * 0.013, y, w * 0.027, h * 0.033);
    }
  }

  ctx.globalAlpha = 0.22;
  const dot = Math.max(w / 215, 0.27);
  for (let i = 0; i < 540; i++) {
    ctx.fillStyle = i % 2 ? theme.paper : theme.ink;
    ctx.fillRect(((i * 2173) % 1823) / 1823 * w, ((i * 931) % 937) / 937 * h, dot, dot);
  }
  ctx.restore();
}

function picture(ctx, image, page, x, y, w, h) {
  const scale = Math[page.fit === 'contain' ? 'min' : 'max'](w / image.width, h / image.height) * page.zoom / 100;
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(image, x + (w - width) * (page.panX + 100) / 200, y + (h - height) * (page.panY + 100) / 200, width, height);
  ctx.restore();
}

function wrap(ctx, text, width) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.trim().split(/\s+/u)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      // Long URLs and unspaced phrases should still stay inside the panel.
      for (const char of word) {
        if (line && ctx.measureText(line + char).width > width) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
    }
    lines.push(line);
  }
  return lines;
}

function textBlock(ctx, text, font, align, x, y, w, h, size, isTitle) {
  if (!text.trim()) return false;
  const leading = isTitle ? 1.12 : 1.42;
  const minimum = w * (isTitle ? 0.07 : 0.043);
  let lines;
  for (;;) {
    ctx.font = canvasFont(font, size, isTitle ? 'serif' : 'monospace');
    lines = wrap(ctx, text, w);
    if (lines.length * size * leading <= h || size <= minimum) break;
    size = Math.max(minimum, size * 0.9);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  const offset = align === 'center' ? w / 2 : align === 'right' ? w : 0;
  lines.forEach((line, index) => ctx.fillText(line, x + offset, y + size + index * size * leading));
  ctx.restore();
  return lines.length * size * leading > h;
}

export function spreadFor(project, index) {
  const pair = SPREADS.find(pages => pages.includes(index));
  return pair && project.pages[pair[0]].spread && project.pages[pair[0]].photo ? pair : null;
}

export function drawPage(ctx, project, index, width, height, paper, photos) {
  const page = project.pages[index];
  const theme = THEMES[page.theme];
  const margin = width * SAFE_MM / (paper.width / 4);
  const contentWidth = width - 2 * margin;
  const innerHeight = height - 2 * margin;
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, width, height);

  const spread = spreadFor(project, index);
  if (spread) {
    const left = project.pages[spread[0]];
    const image = photos.get(left.photo);
    if (image) picture(ctx, image, left, index === spread[0] ? 0 : -width, 0, 2 * width, height);
    return false;
  }

  const image = photos.get(page.photo);
  const art = (x, y, w, h) => {
    if (image) picture(ctx, image, page, x, y, w, h);
    else motif(ctx, page.motif, x, y, w, h, theme);
  };
  if (page.layout === 'full') {
    art(0, 0, width, height);
    return false;
  }

  ctx.fillStyle = theme.ink;
  const title = (top, span, scale) => textBlock(ctx, page.title, page.headlineFont, page.alignment,
    margin, margin + top * innerHeight, contentWidth, span * innerHeight, width * scale * page.titleSize / 100, true);
  const body = (top, span) => textBlock(ctx, page.body, page.bodyFont, page.alignment,
    margin, margin + top * innerHeight, contentWidth, span * innerHeight, width * 0.068 * page.bodySize / 100, false);

  if (page.layout === 'poster') {
    art(margin, height * 0.40, contentWidth, height * 0.42);
    const titleOverflow = title(0.06, 0.41, 0.22);
    const bodyOverflow = body(0.87, 0.13);
    return titleOverflow || bodyOverflow;
  }
  if (page.layout === 'editorial') {
    art(margin, height * 0.48, contentWidth, height * 0.43);
    if (!page.title.trim()) return body(0.04, 0.41);
    const titleOverflow = title(0.02, 0.22, 0.15);
    const bodyOverflow = body(0.24, 0.22);
    return titleOverflow || bodyOverflow;
  }
  if (page.layout === 'photo') {
    art(margin, margin, contentWidth, innerHeight * 0.66);
    if (!page.title.trim()) return body(0.71, 0.29);
    const titleOverflow = title(0.70, 0.14, 0.12);
    const bodyOverflow = body(0.85, 0.15);
    return titleOverflow || bodyOverflow;
  }
  if (!page.title.trim()) return body(0.025, 0.975);
  const titleOverflow = title(0.025, 0.27, 0.17);
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = width * 0.013;
  ctx.beginPath();
  ctx.moveTo(margin, margin + innerHeight * 0.305);
  ctx.lineTo(width - margin, margin + innerHeight * 0.305);
  ctx.stroke();
  const bodyOverflow = body(0.35, 0.65);
  return titleOverflow || bodyOverflow;
}

export function drawPanel(ctx, project, panel, width, height, paper, photos) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  if (panel.rotated) {
    ctx.translate(width, height);
    ctx.rotate(Math.PI);
  }
  const overflow = drawPage(ctx, project, panel.page, width, height, paper, photos);
  ctx.restore();
  return overflow;
}

export function drawSheet(canvas, project, paper, photos, showSafe) {
  const ctx = canvas.getContext('2d');
  const scale = canvas.width / paper.width;
  const layout = sheetLayout(paper);
  ctx.save();
  ctx.scale(scale, scale);
  for (const panel of layout.panels) {
    ctx.save();
    ctx.translate(panel.x, panel.y);
    drawPanel(ctx, project, panel, panel.width, panel.height, paper, photos);
    if (showSafe) {
      ctx.strokeStyle = '#68675c';
      ctx.lineWidth = 0.25;
      ctx.setLineDash([1, 1]);
      ctx.strokeRect(SAFE_MM, SAFE_MM, panel.width - 2 * SAFE_MM, panel.height - 2 * SAFE_MM);
    }
    ctx.restore();
  }
  if (project.guides) {
    for (const [marks, dashes] of [[foldMarks(paper), [0.7, 0.7]], [[layout.cut], [2, 1.1]]]) {
      for (const [color, width] of [['#fffdf2', 0.85], ['#25231e', 0.35]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.setLineDash(color === '#fffdf2' ? [] : dashes);
        for (const { x1, y1, x2, y2 } of marks) {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }
    }
  }
  ctx.restore();
}
