import { canvasFont } from './fonts.js';
import { foldMarks, SAFE_MM, sheetLayout, SPREADS } from './geometry.js';
import { effectiveTextMode, pageBackground, pagePhotos, pageTypography } from './project.js';
import { drawStickers } from './stickers.js';

const pictures = new WeakMap();
const PHOTO_TEXT_GAP_MM = 4;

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

function photoPlaceholder(ctx, x, y, w, h, ink) {
  const inset = Math.min(w, h) * 0.045;
  const labelSize = Math.min(w, h) * 0.11;
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = w * 0.007;
  ctx.setLineDash([labelSize / 3, labelSize / 4]);
  ctx.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
  ctx.fillStyle = ink;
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

function imageRect(image, crop, box) {
  const { width, height } = imageSize(image, crop, box.w, box.h);
  return {
    x: box.x + (box.w - width) * (crop.panX + 100) / 200,
    y: box.y + (box.h - height) * (crop.panY + 100) / 200,
    width, height,
  };
}

function picture(ctx, image, crop, { x, y, w, h }) {
  const rect = imageRect(image, crop, { x, y, w, h });
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height);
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

function measureTextBlock(ctx, text, font, w, h, size, isTitle, effect) {
  if (!text.trim()) return { lines: [], height: 0, overflow: false };
  const leading = isTitle ? 1.12 : 1.42;
  const minimum = w * (isTitle ? 0.07 : 0.043);
  const words = isTitle ? text.match(/\S+/gu) : [];
  for (;;) {
    const descriptor = canvasFont(font, size, isTitle ? 'serif' : 'monospace');
    ctx.font = descriptor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const padX = size * (effect === 'label' ? 0.23 : 0.11);
    const padY = size * (effect === 'label' ? 0.15 : 0.08);
    const lineWidth = w - 2 * padX;
    if (size > minimum && words.some(word => ctx.measureText(word).width > lineWidth)) {
      size = Math.max(minimum, size * 0.9);
      continue;
    }
    const lines = wrap(ctx, text, lineWidth).map(text => {
      const m = ctx.measureText(text);
      return {
        text, left: Math.min(0, -m.actualBoundingBoxLeft), right: Math.max(m.width, m.actualBoundingBoxRight),
        ascent: m.actualBoundingBoxAscent, descent: m.actualBoundingBoxDescent,
      };
    });
    const ascent = Math.max(size * 0.73, ...lines.map(line => line.ascent));
    const descent = Math.max(size * 0.12, ...lines.map(line => line.descent));
    const advance = Math.max(size * leading, ascent + descent);
    const used = ascent + (lines.length - 1) * advance + descent + 2 * padY;
    if (used <= h || size <= minimum) {
      return { lines, descriptor, size, ascent, descent, advance, padX, padY, height: Math.min(h, used), overflow: used > h };
    }
    size = Math.max(minimum, size * 0.9);
  }
}

function drawTextBlock(ctx, block, align, box, { effect, color, accent }) {
  if (!block.lines.length) return;
  const { x, y, w } = box;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, block.height);
  ctx.clip();
  ctx.font = block.descriptor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const lines = block.lines.map((line, index) => {
    const width = line.right - line.left + 2 * block.padX;
    const offset = align === 'center' ? (w - width) / 2 : align === 'right' ? w - width : 0;
    return { ...line, x: x + offset, width, baseline: y + block.padY + block.ascent + index * block.advance };
  }).filter(line => line.text);
  if (effect === 'label') {
    ctx.fillStyle = accent;
    for (const line of lines) {
      ctx.beginPath();
      ctx.roundRect(line.x, line.baseline - block.ascent - block.padY,
        line.width, block.ascent + block.descent + 2 * block.padY, block.size * 0.20);
      ctx.fill();
    }
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = block.size * 0.135;
  ctx.lineJoin = 'round';
  ctx.fillStyle = color;
  for (const line of lines) {
    const tx = line.x + block.padX - line.left;
    if (effect === 'outline') ctx.strokeText(line.text, tx, line.baseline);
    ctx.fillText(line.text, tx, line.baseline);
  }
  ctx.restore();
}

function luminance(color) {
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  return (299 * r + 587 * g + 114 * b) / 1000;
}

export function textStyle({ color, accent, effect }, overPhoto, background) {
  const brightness = luminance(color);
  const contrastNeeded = overPhoto || Math.abs(brightness - luminance(background)) < 125;
  return {
    color,
    accent: accent ?? (brightness > 145 ? '#171717' : '#ffffff'),
    effect: effect === 'auto' ? (contrastNeeded ? 'outline' : 'plain') : effect,
  };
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
  const border = width * project.photoBorderMm / (paper.width / 4);
  if (spread) {
    const inset = project.pages[spreadPhotoPage(spread)].photoEdge ? border : 0;
    return { x: (index === spread[0] ? 0 : -width) + inset, y: inset, w: 2 * (width - inset), h: height - 2 * inset, inset };
  }
  const page = project.pages[index];
  const { layout, title, body, photoEdge } = page;
  if (layout === 'text') return null;
  const inset = (photoEdge ?? layout !== 'full') ? border : 0;
  const horizontal = { x: inset, w: width - 2 * inset, inset };
  const hasText = title.trim() || body.trim();
  if (layout === 'full' || effectiveTextMode(project, page) === 'overlay' || !hasText) return { ...horizontal, y: inset, h: height - 2 * inset };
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
  const gap = page.photoGap ? project.photoBorderMm * scale : 0;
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

export function drawPhotoThumbnail(canvas, project, index, photoIndex, paper, photos) {
  const width = paper.width / 4;
  const height = paper.height / 2;
  const box = photoBox(project, index, width, height, paper);
  if (!box) return;
  const tile = photoTiles(project, index, box, 1)[photoIndex];
  if (!tile) return;
  const image = photos.get(tile.crop.photo);
  if (!image) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / tile.box.w, canvas.height / tile.box.h);
  const w = tile.box.w * scale;
  const h = tile.box.h * scale;
  picture(ctx, image, tile.crop, { x: (canvas.width - w) / 2, y: (canvas.height - h) / 2, w, h });
}

function textFrame(width, height, margin, gap, tile, photo) {
  const page = { left: margin, right: width - margin, top: margin, bottom: height - margin };
  if (!photo || tile.crop.fit !== 'contain') return page;
  const { box, crop } = tile;
  const rect = imageRect(photo, crop, box);
  const inside = {
    left: Math.max(page.left, box.x + gap, rect.x + gap),
    right: Math.min(page.right, box.x + box.w - gap, rect.x + rect.width - gap),
    top: Math.max(page.top, box.y + gap, rect.y + gap),
    bottom: Math.min(page.bottom, box.y + box.h - gap, rect.y + rect.height - gap),
  };
  // Don't squeeze a title into a thin strip when a contained image is very
  // wide or a panorama spans only a small portion of this particular page.
  return inside.right - inside.left >= width * 0.53 && inside.bottom - inside.top >= height * 0.32 ? inside : page;
}

export function drawPage(ctx, project, index, width, height, paper, assets, showPlaceholder = false) {
  const page = project.pages[index];
  const background = pageBackground(page);
  const { margin, innerHeight } = pageMetrics(width, height, paper);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  const spread = spreadFor(project, index);
  const box = photoBox(project, index, width, height, paper);
  const scale = width / (paper.width / 4);
  const tiles = box ? photoTiles(project, index, box, scale) : [];
  if (box) {
    for (const tile of tiles) {
      const image = assets.photos.get(tile.crop.photo);
      if (image) picture(ctx, image, tile.crop, tile.box);
    }
    if (!tiles.length && showPlaceholder) photoPlaceholder(ctx, box.x, box.y, box.w, box.h, luminance(background) > 145 ? '#242424' : '#ffffff');
  }
  const stickerSpace = drawStickers(ctx, page, width, height, margin, assets.stickers);
  if (!page.title.trim() && !page.body.trim()) return false;
  const typography = pageTypography(page, project.typography);
  const overlay = box && (effectiveTextMode(project, page) === 'overlay' || spread || page.layout === 'full');
  const hasPhoto = overlay && assets.photos.has(project.pages[spread ? spreadPhotoPage(spread) : index].photo);
  const style = textStyle(project.textStyle, hasPhoto, background);
  const photoTextGap = PHOTO_TEXT_GAP_MM * scale;
  // Keep the text inset from the trim, frame and, for a single contained
  // photo, the actual image edge inside that frame.
  const textMargin = Math.max(margin, (box?.inset ?? 0) + photoTextGap);
  const singleTile = hasPhoto && tiles.length === 1 ? tiles[0] : null;
  const frame = textFrame(width, height, textMargin, photoTextGap, singleTile, singleTile && assets.photos.get(singleTile.crop.photo));
  const textWidth = frame.right - frame.left;
  const padding = margin * 0.40;
  const textTop = Math.max(frame.top, overlay && stickerSpace.top ? margin + stickerSpace.top + 2 * padding : 0);
  const textStart = box && !overlay && page.layout !== 'editorial' ? box.y + box.h + photoTextGap : textTop;
  const textEnd = page.layout === 'editorial' && !overlay
    ? box.y - photoTextGap
    : Math.min(frame.bottom, overlay && stickerSpace.bottom ? height - margin - stickerSpace.bottom - 2 * padding : height);
  const available = Math.max(0, textEnd - textStart);
  const titleScale = { poster: 0.22, editorial: 0.15, photo: 0.12, text: 0.17, full: 0.18 }[page.layout];
  const gap = page.title.trim() && page.body.trim() ? typography.titleGap * height / (paper.height / 2) : 0;
  const titleSpace = page.body.trim() ? Math.max(0, Math.min(available * 0.68, available - gap - innerHeight * 0.09)) : available;
  const title = measureTextBlock(ctx, page.title, typography.headlineFont, textWidth, titleSpace, width * titleScale * page.titleSize / 100, true, style.effect);
  const body = measureTextBlock(ctx, page.body, typography.bodyFont, textWidth,
    Math.max(0, available - title.height - gap), width * 0.068 * page.bodySize / 100, false, style.effect);
  const leftOver = Math.max(0, available - title.height - gap - body.height);
  const offset = page.titlePosition === 'bottom' ? leftOver : page.titlePosition === 'middle' ? leftOver / 2 : 0;
  const y = textStart + offset;
  drawTextBlock(ctx, title, page.alignment, { x: frame.left, y, w: textWidth }, style);
  drawTextBlock(ctx, body, page.alignment, { x: frame.left, y: y + title.height + gap, w: textWidth }, style);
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
