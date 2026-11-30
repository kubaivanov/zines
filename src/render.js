import { canvasFont } from './fonts.js';
import { foldMarks, SAFE_MM, sheetLayout, SPREADS } from './geometry.js';
import { DEFAULT_TITLE_GAP, THEMES } from './project.js';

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

function photoPlaceholder(ctx, x, y, w, h, theme) {
  const inset = Math.min(w, h) * 0.045;
  const labelSize = Math.min(w, h) * 0.11;
  ctx.save();
  ctx.strokeStyle = theme.ink;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = w * 0.007;
  ctx.setLineDash([labelSize / 3, labelSize / 4]);
  ctx.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
  ctx.fillStyle = theme.ink;
  ctx.globalAlpha = 0.72;
  ctx.font = `${labelSize}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('+ FOTO', x + w / 2, y + h / 2);
  ctx.restore();
}

function imageSize(image, page, w, h) {
  const scale = Math[page.fit === 'contain' ? 'min' : 'max'](w / image.width, h / image.height) * page.zoom / 100;
  return { width: image.width * scale, height: image.height * scale };
}

function picture(ctx, image, page, { x, y, w, h }) {
  const { width, height } = imageSize(image, page, w, h);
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
  if (!text.trim()) return { height: 0, overflow: false };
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
  const used = lines.length * size * leading;
  return { height: Math.min(h, used), overflow: used > h };
}

export function spreadFor(project, index) {
  const pair = SPREADS.find(pages => pages.includes(index));
  return pair && project.pages[pair[0]].spread && project.pages[pair[0]].photo ? pair : null;
}

function pageMetrics(width, height, paper) {
  const margin = width * SAFE_MM / (paper.width / 4);
  return { margin, innerWidth: width - 2 * margin, innerHeight: height - 2 * margin };
}

function photoBox(project, index, width, height, paper) {
  const spread = spreadFor(project, index);
  if (spread) return { x: index === spread[0] ? 0 : -width, y: 0, w: 2 * width, h: height };
  const { layout, title, body } = project.pages[index];
  if (layout === 'text') return null;
  if (layout === 'full') return { x: 0, y: 0, w: width, h: height };
  const { margin, innerWidth, innerHeight } = pageMetrics(width, height, paper);
  const hasText = title.trim() || body.trim();
  if (layout === 'editorial' && hasText) return { x: margin, y: margin + innerHeight * 0.53, w: innerWidth, h: innerHeight * 0.47 };
  const ratio = layout === 'poster' ? 0.49 : 0.67;
  return { x: margin, y: margin, w: innerWidth, h: innerHeight * (hasText ? ratio : 1) };
}

export function photoDragArea(project, index, width, height, paper, photos) {
  const page = project.pages[spreadFor(project, index)?.[0] ?? index];
  const image = photos.get(page.photo);
  const box = image && photoBox(project, index, width, height, paper);
  if (!box) return null;
  const size = imageSize(image, page, box.w, box.h);
  return { page, box, travelX: box.w - size.width, travelY: box.h - size.height };
}

export function drawPage(ctx, project, index, width, height, paper, photos, showPlaceholder = false) {
  const page = project.pages[index];
  const theme = THEMES[page.theme];
  const { margin, innerWidth, innerHeight } = pageMetrics(width, height, paper);
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, width, height);

  const spread = spreadFor(project, index);
  const box = photoBox(project, index, width, height, paper);
  if (box) {
    const source = project.pages[spread?.[0] ?? index];
    const image = photos.get(source.photo);
    if (image) picture(ctx, image, source, box);
    else if (showPlaceholder && !spread) photoPlaceholder(ctx, box.x, box.y, box.w, box.h, theme);
  }
  if (spread || page.layout === 'full') return false;

  ctx.fillStyle = theme.ink;
  const textStart = box && page.layout !== 'editorial' ? box.y + box.h + innerHeight * 0.035 : margin;
  const textEnd = page.layout === 'editorial' ? box.y - innerHeight * 0.035 : height - margin;
  const available = Math.max(0, textEnd - textStart);
  const titleScale = { poster: 0.22, editorial: 0.15, photo: 0.12, text: 0.17 }[page.layout];
  const gap = page.title.trim() && page.body.trim() ? (page.titleGap ?? DEFAULT_TITLE_GAP) * height / (paper.height / 2) : 0;
  const titleSpace = page.body.trim() ? Math.max(0, Math.min(available * 0.68, available - gap - innerHeight * 0.09)) : available;
  const title = textBlock(ctx, page.title, page.headlineFont, page.alignment, margin, textStart,
    innerWidth, titleSpace, width * titleScale * page.titleSize / 100, true);
  const bodyStart = textStart + title.height + gap;
  const body = textBlock(ctx, page.body, page.bodyFont, page.alignment, margin, bodyStart,
    innerWidth, Math.max(0, textEnd - bodyStart), width * 0.068 * page.bodySize / 100, false);
  return title.overflow || body.overflow;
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
