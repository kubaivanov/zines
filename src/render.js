import { canvasFont } from './fonts.js';
import { foldMarks, SAFE_MM, sheetLayout, SPREADS } from './geometry.js';
import { hasPageText, pagePhotos, pageTypography, THEMES } from './project.js';
import { drawStickers } from './stickers.js';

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
  const sources = [...new Set(pages.flatMap(page => pagePhotos(page).map(image => image.photo)))];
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

function measureTextBlock(ctx, text, font, w, h, size, isTitle) {
  if (!text.trim()) return { lines: [], height: 0, overflow: false };
  const leading = isTitle ? 1.12 : 1.42;
  const minimum = w * (isTitle ? 0.07 : 0.043);
  let lines, descriptor;
  for (;;) {
    descriptor = canvasFont(font, size, isTitle ? 'serif' : 'monospace');
    ctx.font = descriptor;
    lines = wrap(ctx, text, w);
    if (lines.length * size * leading <= h || size <= minimum) break;
    size = Math.max(minimum, size * 0.9);
  }
  const used = lines.length * size * leading;
  return { lines, descriptor, size, leading, height: Math.min(h, used), overflow: used > h };
}

function drawTextBlock(ctx, block, align, x, y, w) {
  if (!block.lines.length) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, block.height);
  ctx.clip();
  ctx.font = block.descriptor;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  const offset = align === 'center' ? w / 2 : align === 'right' ? w : 0;
  block.lines.forEach((line, index) => ctx.fillText(line, x + offset, y + block.size + index * block.size * block.leading));
  ctx.restore();
}

const coverSpread = [7, 0];

export function spreadPair(index) {
  return coverSpread.includes(index) ? coverSpread : SPREADS.find(pages => pages.includes(index));
}

export function spreadPhotoPage(pair) {
  return pair === coverSpread ? 0 : pair[0];
}

export function spreadFor(project, index) {
  const pair = spreadPair(index);
  if (!pair) return null;
  const page = project.pages[spreadPhotoPage(pair)];
  return page.spread && page.photo ? pair : null;
}

function pageMetrics(width, height, paper) {
  const margin = width * SAFE_MM / (paper.width / 4);
  return { margin, innerWidth: width - 2 * margin, innerHeight: height - 2 * margin };
}

function photoBox(project, index, width, height, paper) {
  const spread = spreadFor(project, index);
  const { margin, innerHeight } = pageMetrics(width, height, paper);
  if (spread) {
    const inset = project.pages[spreadPhotoPage(spread)].photoEdge ? margin : 0;
    return { x: (index === spread[0] ? 0 : -width) + inset, y: inset, w: 2 * (width - inset), h: height - 2 * inset };
  }
  const { layout, title, body, titleMode, photoEdge } = project.pages[index];
  if (layout === 'text') return null;
  const inset = (photoEdge ?? layout !== 'full') ? margin : 0;
  const horizontal = { x: inset, w: width - 2 * inset };
  const hasText = titleMode !== 'hidden' && (title.trim() || body.trim());
  if (layout === 'full' || titleMode === 'overlay' || !hasText) return { ...horizontal, y: inset, h: height - 2 * inset };
  if (layout === 'editorial') {
    const y = margin + innerHeight * 0.53;
    return { ...horizontal, y, h: height - inset - y };
  }
  const ratio = layout === 'poster' ? 0.49 : 0.67;
  return { ...horizontal, y: inset, h: margin + innerHeight * ratio - inset };
}

function photoTiles(project, index, box, scale) {
  const spread = spreadFor(project, index);
  const page = project.pages[spread ? spreadPhotoPage(spread) : index];
  const images = spread ? [page] : pagePhotos(page);
  if (images.length < 2) return images.map(crop => ({ crop, box }));
  const gap = page.photoGap ? 2 * scale : 0;
  const row = (start, count, y, h) => {
    const w = (box.w - (count - 1) * gap) / count;
    return images.slice(start, start + count).map((crop, col) => ({ crop, box: { x: box.x + col * (w + gap), y, w, h } }));
  };
  const top = images.length === 4 ? 2 : 1;
  const h = (box.h - gap) / 2;
  return [...row(0, top, box.y, h), ...row(top, images.length - top, box.y + h + gap, h)];
}

export function photoDragAreas(project, index, width, height, paper, photos) {
  const box = photoBox(project, index, width, height, paper);
  if (!box) return [];
  return photoTiles(project, index, box, width / (paper.width / 4)).filter(tile => photos.has(tile.crop.photo)).map(tile => {
    const { w, h } = tile.box;
    const size = imageSize(photos.get(tile.crop.photo), tile.crop, w, h);
    return { ...tile, travelX: w - size.width, travelY: h - size.height };
  });
}

export function drawPage(ctx, project, index, width, height, paper, assets, showPlaceholder = false) {
  const page = project.pages[index];
  const theme = THEMES[page.theme];
  const { margin, innerWidth, innerHeight } = pageMetrics(width, height, paper);
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, width, height);

  const spread = spreadFor(project, index);
  const box = photoBox(project, index, width, height, paper);
  if (box) {
    const tiles = photoTiles(project, index, box, width / (paper.width / 4));
    for (const tile of tiles) {
      const image = assets.photos.get(tile.crop.photo);
      if (image) picture(ctx, image, tile.crop, tile.box);
    }
    if (!tiles.length && showPlaceholder) photoPlaceholder(ctx, box.x, box.y, box.w, box.h, theme);
  }
  const stickerSpace = drawStickers(ctx, page, width, height, margin, assets.stickers);
  if (!hasPageText(page) || (!page.title.trim() && !page.body.trim())) return false;
  const typography = pageTypography(page, project.typography);
  const overlay = box && (page.titleMode === 'overlay' || spread || page.layout === 'full');
  const hasPhoto = overlay && assets.photos.has(project.pages[spread ? spreadPhotoPage(spread) : index].photo);

  const padding = margin * 0.40;
  const textStart = box && !overlay && page.layout !== 'editorial'
    ? box.y + box.h + innerHeight * 0.035
    : margin + (overlay && stickerSpace.top ? stickerSpace.top + 2 * padding : 0);
  const textEnd = page.layout === 'editorial' && !overlay
    ? box.y - innerHeight * 0.035
    : height - margin - (overlay && stickerSpace.bottom ? stickerSpace.bottom + 2 * padding : 0);
  const available = Math.max(0, textEnd - textStart);
  const titleScale = { poster: 0.22, editorial: 0.15, photo: 0.12, text: 0.17, full: 0.18 }[page.layout];
  const gap = page.title.trim() && page.body.trim() ? typography.titleGap * height / (paper.height / 2) : 0;
  const titleSpace = page.body.trim() ? Math.max(0, Math.min(available * 0.68, available - gap - innerHeight * 0.09)) : available;
  const title = measureTextBlock(ctx, page.title, typography.headlineFont, innerWidth, titleSpace, width * titleScale * page.titleSize / 100, true);
  const body = measureTextBlock(ctx, page.body, typography.bodyFont, innerWidth,
    Math.max(0, available - title.height - gap), width * 0.068 * page.bodySize / 100, false);
  const leftOver = Math.max(0, available - title.height - gap - body.height);
  const offset = page.titlePosition === 'bottom' ? leftOver : page.titlePosition === 'middle' ? leftOver / 2 : 0;
  const y = textStart + offset;
  if (hasPhoto && (title.lines.length || body.lines.length)) {
    ctx.fillStyle = '#101010bb';
    ctx.fillRect(margin - padding, y - padding, innerWidth + 2 * padding, title.height + gap + body.height + 2 * padding);
  }
  ctx.fillStyle = hasPhoto ? '#ffffff' : theme.ink;
  drawTextBlock(ctx, title, page.alignment, margin, y, innerWidth);
  drawTextBlock(ctx, body, page.alignment, margin, y + title.height + gap, innerWidth);
  return title.overflow || body.overflow;
}

export function drawPanel(ctx, project, panel, width, height, paper, assets) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  if (panel.rotated) {
    ctx.translate(width, height);
    ctx.rotate(Math.PI);
  }
  const overflow = drawPage(ctx, project, panel.page, width, height, paper, assets);
  ctx.restore();
  return overflow;
}

export function drawSheet(canvas, project, paper, assets, showSafe) {
  const ctx = canvas.getContext('2d');
  const scale = canvas.width / paper.width;
  const layout = sheetLayout(paper);
  ctx.save();
  ctx.scale(scale, scale);
  for (const panel of layout.panels) {
    ctx.save();
    ctx.translate(panel.x, panel.y);
    drawPanel(ctx, project, panel, panel.width, panel.height, paper, assets);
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
