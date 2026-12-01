import { canvasFont } from './fonts.js';
import { SAFE_MM, sheetLayout, SPREADS } from './geometry.js';
import { effectiveTextMode, hasPhotoGap, pageBackground, pagePhotos, pageTypography } from './project.js';
import { drawStickers } from './stickers.js';

const pictures = new WeakMap();
const TEXT_INSET_MM = 3;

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

function picture(ctx, image, crop, { x, y, w, h }, shade = 0) {
  const rect = imageRect(image, crop, { x, y, w, h });
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height);
  if (shade) {
    ctx.fillStyle = `rgba(0, 0, 0, ${shade / 100})`;
    ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
  }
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
  const minimum = Math.min(size, w * (isTitle ? 0.07 : 0.043));
  const words = text.match(/\S+/gu) ?? [];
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

function pageInk(background) {
  return luminance(background) > 145 ? '#171717' : '#ffffff';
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

const HORIZONTAL_GUTTER = 1.6;

const TITLE_SCALE = { poster: 0.25, editorial: 0.19, photo: 0.19, text: 0.20, full: 0.22 };

function titleLayout(ctx, project, page, width, paper) {
  if (!page.title.trim()) return null;
  const scale = width / (paper.width / 4);
  const inset = Math.max(project.photoBorderMm, TEXT_INSET_MM) * scale;
  const typography = pageTypography(page, project.typography);
  const size = width * (TITLE_SCALE[page.layout] ?? 0.19) * page.titleSize / 100;
  const background = pageBackground(page);
  const style = textStyle({ ...project.textStyle, color: page.titleColor ?? pageInk(background) }, false, background);
  const block = measureTextBlock(ctx, page.title, typography.headlineFont, width - 2 * inset, Number.MAX_SAFE_INTEGER, size, true, style.effect);
  return { block, inset, gap: typography.titleGap * scale, style };
}

// A grid of photos leaves no clean room for a page title, so it gets its own
// band above (or below) the photos instead of covering them.
export function gridTitleBand(ctx, project, index, width, paper) {
  const page = project.pages[index];
  if (spreadFor(project, index) || pagePhotos(page).length < 2 || page.layout === 'full') return 0;
  if (effectiveTextMode(project, page) !== 'overlay') return 0;
  const layout = titleLayout(ctx, project, page, width, paper);
  if (!layout) return 0;
  return layout.block.height + layout.gap;
}

function photoBox(project, index, width, height, paper, reserve = 0) {
  const spread = spreadFor(project, index);
  const { margin, innerHeight } = pageMetrics(width, height, paper);
  const border = width * project.photoBorderMm / (paper.width / 4);
  // Every horizontal space in the photo block is one wider measure, every
  // vertical one the base border, so side margins, column gutters and row
  // gutters never mix two different horizontal sizes.
  const side = border * HORIZONTAL_GUTTER;
  if (spread) {
    const edge = project.pages[spreadPhotoPage(spread)].photoEdge;
    const insetX = edge ? side : 0;
    const insetY = edge ? border : 0;
    return { x: (index === spread[0] ? 0 : -width) + insetX, y: insetY, w: 2 * (width - insetX), h: height - 2 * insetY };
  }
  const page = project.pages[index];
  const { layout, title, body, photoEdge } = page;
  if (layout === 'text') return null;
  const edge = photoEdge ?? layout !== 'full';
  const insetX = edge ? side : 0;
  const insetY = edge ? border : 0;
  const horizontal = { x: insetX, w: width - 2 * insetX };
  const hasText = title.trim() || (pagePhotos(page).length < 2 && body.trim());
  let box;
  if (layout === 'full' || effectiveTextMode(project, page) === 'overlay' || !hasText) box = { ...horizontal, y: insetY, h: height - 2 * insetY };
  else if (layout === 'editorial') {
    const y = Math.max(insetY, margin + innerHeight * 0.53);
    box = { ...horizontal, y, h: height - insetY - y };
  } else {
    const ratio = layout === 'poster' ? 0.49 : 0.67;
    box = { ...horizontal, y: insetY, h: margin + innerHeight * ratio - insetY };
  }
  if (!reserve) return box;
  return page.titlePosition === 'bottom'
    ? { ...box, h: box.h - reserve }
    : { ...box, y: box.y + reserve, h: box.h - reserve };
}

function photoTiles(project, index, box, scale, snapX = x => x, snapY = y => y) {
  const spread = spreadFor(project, index);
  const page = project.pages[spread ? spreadPhotoPage(spread) : index];
  const images = spread ? [page] : pagePhotos(page);
  if (images.length < 2) return images.map(crop => ({ crop, box }));
  const gutter = hasPhotoGap(page);
  const gapX = gutter ? project.photoBorderMm * scale * HORIZONTAL_GUTTER : 0;
  const gapY = gutter ? project.photoBorderMm * scale : 0;
  const row = (start, count, y, h) => {
    const split = box.x + (box.w - gapX) / 2;
    const seam = gapX ? split : snapX(split);
    return images.slice(start, start + count).map((crop, col) => {
      const x = col === 0 ? box.x : seam + gapX;
      const right = count === 2 && col === 0 ? seam : box.x + box.w;
      return { crop, box: { x, y, w: right - x, h } };
    });
  };
  const top = images.length === 4 ? 2 : 1;
  const split = box.y + (box.h - gapY) / 2;
  const seam = gapY ? split : snapY(split);
  return [...row(0, top, box.y, seam - box.y), ...row(top, images.length - top, seam + gapY, box.y + box.h - seam - gapY)];
}

function captionLayout(ctx, project, page, source, tile, image, width, scale, bordered, sharedBand = 0) {
  const { crop, box } = tile;
  const caption = source.body?.trim();
  if (!caption) return null;
  const position = source.captionPosition ?? 'auto';
  const below = bordered && position === 'auto';
  const size = width * 0.068 * page.bodySize / 100;
  // The border frames the type a little, but a caption never takes more air
  // than its own text height.
  const edgePad = Math.min(Math.max(project.photoBorderMm * scale, size * 0.5), size * 0.8);
  const gapPad = size * 0.35;
  const background = pageBackground(page);
  const color = page.captionColor ?? (below && luminance(background) > 145 ? '#171717' : '#ffffff');
  const style = textStyle({ ...project.textStyle, color }, !below, background);
  const face = pageTypography(page, project.typography).bodyFont;
  const room = Math.max(0, box.h - gapPad - edgePad);
  const visibleWidth = Math.min(box.w, width, imageRect(image, crop, box).width);
  const block = measureTextBlock(ctx, caption, face, Math.max(1, visibleWidth - 2 * edgePad),
    below ? Math.min(room, box.h * 0.38) : room, size, false, style.effect);
  const band = below ? Math.max(sharedBand, block.height + gapPad + edgePad) : 0;
  const photoFrame = below ? { ...box, h: box.h - band } : box;
  const imageArea = imageRect(image, crop, photoFrame);
  const left = Math.max(photoFrame.x, imageArea.x, 0);
  const right = Math.min(photoFrame.x + photoFrame.w, imageArea.x + imageArea.width, width);
  const top = Math.max(photoFrame.y, imageArea.y);
  const bottom = Math.min(photoFrame.y + photoFrame.h, imageArea.y + imageArea.height);
  const textWidth = Math.max(1, right - left - 2 * edgePad);
  const textHeight = below ? box.y + box.h - bottom - gapPad - edgePad : bottom - top - 2 * edgePad;
  const offset = Math.max(0, textHeight - block.height);
  const y = below ? bottom + gapPad : top + edgePad +
    (position === 'top' ? 0 : position === 'middle' ? offset / 2 : offset);
  return { photoFrame, block, style, band, below, textBox: { x: left + edgePad, y, w: textWidth } };
}

function visiblePhotoTiles(ctx, project, index, width, height, paper, photos, box) {
  const page = project.pages[index];
  const spread = spreadFor(project, index);
  const owner = spread ? project.pages[spreadPhotoPage(spread)] : page;
  const bordered = (owner.photoEdge ?? (!spread && owner.layout !== 'full')) && project.photoBorderMm > 0;
  const scale = width / (paper.width / 4);
  const transform = ctx.getTransform();
  const snap = (value, factor, offset) => (Math.round(value * factor + offset) - offset) / factor;
  const list = photoTiles(project, index, box, scale, x => snap(x, transform.a, transform.e), y => snap(y, transform.d, transform.f));
  // A single photo keeps its caption with the page text; only a grid of photos
  // puts a caption under each one.
  const perPhoto = list.length > 1;
  const source = spot => (spread ? page : spot.crop);
  const measured = list.map(tile => {
    const image = photos.get(tile.crop.photo);
    const caption = perPhoto && image && captionLayout(ctx, project, page, source(tile), tile, image, width, scale, bordered);
    return { ...tile, image, caption };
  });
  // Photos side by side stay level: the row shares the tallest caption band.
  const rowBands = new Map();
  for (const tile of measured) {
    if (!tile.caption?.below) continue;
    const key = `${Math.round(tile.box.y)}:${Math.round(tile.box.h)}`;
    rowBands.set(key, Math.max(rowBands.get(key) ?? 0, tile.caption.band));
  }
  return measured.map(tile => {
    const band = rowBands.get(`${Math.round(tile.box.y)}:${Math.round(tile.box.h)}`) ?? 0;
    if (!band) return { ...tile, photoFrame: tile.caption?.photoFrame ?? tile.box };
    if (tile.caption?.band >= band) return { ...tile, photoFrame: tile.caption.photoFrame };
    const caption = tile.image
      ? captionLayout(ctx, project, page, source(tile), tile, tile.image, width, scale, bordered, band)
      : null;
    return { ...tile, caption, photoFrame: caption?.photoFrame ?? { ...tile.box, h: tile.box.h - band } };
  });
}

export function photoDragAreas(ctx, project, index, width, height, paper, photos) {
  const box = photoBox(project, index, width, height, paper, gridTitleBand(ctx, project, index, width, paper));
  if (!box) return [];
  return visiblePhotoTiles(ctx, project, index, width, height, paper, photos, box).filter(tile => tile.image).map(tile => {
    const { w, h } = tile.photoFrame;
    const size = imageSize(tile.image, tile.crop, w, h);
    return { crop: tile.crop, box: tile.photoFrame, travelX: w - size.width, travelY: h - size.height };
  });
}

export function drawPhotoThumbnail(canvas, project, index, photoIndex, paper, photos) {
  const width = paper.width / 4;
  const height = paper.height / 2;
  const ctx = canvas.getContext('2d');
  const box = photoBox(project, index, width, height, paper, gridTitleBand(ctx, project, index, width, paper));
  if (!box) return;
  const tile = photoTiles(project, index, box, 1)[photoIndex];
  if (!tile) return;
  const image = photos.get(tile.crop.photo);
  if (!image) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / tile.box.w, canvas.height / tile.box.h);
  const w = tile.box.w * scale;
  const h = tile.box.h * scale;
  picture(ctx, image, tile.crop, { x: (canvas.width - w) / 2, y: (canvas.height - h) / 2, w, h });
}

// A small cream card keeps the cover title legible over any photo, like a
// pasted-in label. The title stays on one line and the card keeps a portrait
// proportion, so short script titles read like a printed bookmark.
function drawTitleCard(ctx, page, bodyText, width, height, scale, typography) {
  const cardWidth = width * 0.42;
  const padding = cardWidth * 0.13;
  const inner = cardWidth - 2 * padding;
  const maxHeight = height * 0.74;
  const minimum = cardWidth * 0.12;
  let size = cardWidth * 0.4 * page.titleSize / 100;
  let title;
  let body;
  let gap;
  for (;;) {
    title = measureTextBlock(ctx, page.title, typography.headlineFont, inner, Number.MAX_SAFE_INTEGER, size, true, 'plain');
    body = measureTextBlock(ctx, bodyText, typography.bodyFont, inner, Number.MAX_SAFE_INTEGER, cardWidth * 0.16 * page.bodySize / 100, false, 'plain');
    gap = title.lines.length && body.lines.length ? typography.titleGap * scale + cardWidth * 0.05 : 0;
    const oneLine = title.lines.length <= 1 && body.lines.length <= 1;
    if ((oneLine && title.height + gap + body.height + 2 * padding <= maxHeight) || size <= minimum) break;
    size *= 0.9;
  }
  const textHeight = title.height + gap + body.height;
  const cardHeight = Math.min(maxHeight, Math.max(cardWidth * 1.2, textHeight + 2 * padding));
  const x = (width - cardWidth) / 2;
  const y = page.titlePosition === 'top' ? height * 0.12
    : page.titlePosition === 'bottom' ? height * 0.88 - cardHeight
      : (height - cardHeight) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(x + width * 0.014, y + width * 0.016, cardWidth, cardHeight);
  ctx.fillStyle = page.cardColor ?? '#f6efe2';
  ctx.fillRect(x, y, cardWidth, cardHeight);
  ctx.restore();
  const textTop = y + (cardHeight - textHeight) / 2;
  const style = { color: page.titleColor ?? '#a73825', accent: '#ffffff', effect: 'plain' };
  drawTextBlock(ctx, title, 'center', { x: x + padding, y: textTop, w: inner }, style);
  drawTextBlock(ctx, body, 'center', { x: x + padding, y: textTop + title.height + gap, w: inner }, { ...style, color: page.captionColor ?? '#3f3027' });
  return title.overflow || body.overflow;
}

export function drawPage(ctx, project, index, width, height, paper, assets) {
  const page = project.pages[index];
  const background = pageBackground(page);
  const { margin, innerHeight } = pageMetrics(width, height, paper);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  const spread = spreadFor(project, index);
  const shade = index === 7 && spread ? project.backCoverShade : 0;
  const band = gridTitleBand(ctx, project, index, width, paper);
  const box = photoBox(project, index, width, height, paper, band);
  const scale = width / (paper.width / 4);
  const tiles = box ? visiblePhotoTiles(ctx, project, index, width, height, paper, assets.photos, box) : [];
  const captions = [];
  for (const { crop, image, photoFrame, caption } of tiles) {
    if (image) picture(ctx, image, crop, photoFrame, shade);
    if (caption) captions.push(caption);
  }
  drawStickers(ctx, page, width, height, margin, assets.stickers);
  for (const { block, style, textBox } of captions) drawTextBlock(ctx, block, page.alignment, textBox, style);
  const captionOverflow = captions.some(({ block }) => block.overflow);
  const pageBody = tiles.length > 1 ? '' : page.body;
  if (!page.title.trim() && !pageBody.trim()) return captionOverflow;
  const typography = pageTypography(page, project.typography);
  if (page.titleCard) return drawTitleCard(ctx, page, pageBody, width, height, scale, typography) || captionOverflow;
  const overlay = box && (effectiveTextMode(project, page) === 'overlay' || spread || page.layout === 'full');
  const hasPhoto = !band && overlay && assets.photos.has(project.pages[spread ? spreadPhotoPage(spread) : index].photo);
  const autoColor = hasPhoto ? '#ffffff' : pageInk(background);
  const style = textStyle({ ...project.textStyle, color: page.titleColor ?? autoColor }, hasPhoto, background);
  // Text keeps the same gutter as the photo border, so the border setting
  // controls the margin around type too, both on and off the photo.
  const textInset = Math.max(project.photoBorderMm, TEXT_INSET_MM) * scale;
  const photoTextGap = textInset;
  const textMargin = Math.max(margin, textInset);
  const textWidth = width - 2 * textMargin;
  const bandLayout = band ? titleLayout(ctx, project, page, width, paper) : null;
  const bandTop = bandLayout && page.titlePosition !== 'bottom';
  const textStart = bandLayout
    ? (bandTop ? bandLayout.inset : height - bandLayout.inset - bandLayout.block.height)
    : box && !overlay && page.layout !== 'editorial' ? box.y + box.h + photoTextGap : textMargin;
  const textEnd = bandLayout
    ? textStart + bandLayout.block.height
    : box && page.layout === 'editorial' && !overlay
      ? box.y - photoTextGap
      : height - textMargin;
  const available = Math.max(0, textEnd - textStart);
  const titleScale = TITLE_SCALE[page.layout] ?? 0.19;
  const gap = page.title.trim() && pageBody.trim() ? typography.titleGap * scale : 0;
  const titleSpace = pageBody.trim() ? Math.max(0, Math.min(available * 0.68, available - gap - innerHeight * 0.09)) : available;
  const title = measureTextBlock(ctx, page.title, typography.headlineFont, textWidth, titleSpace, width * titleScale * page.titleSize / 100, true, style.effect);
  const bodySize = width * 0.068 * page.bodySize / 100;
  const bodyStyle = textStyle({ ...project.textStyle, color: page.captionColor ?? autoColor }, hasPhoto, background);
  const body = measureTextBlock(ctx, pageBody, typography.bodyFont, textWidth,
    Math.max(0, available - title.height - gap), title.lines.length ? Math.min(bodySize, title.size * 0.72) : bodySize, false, bodyStyle.effect);
  const leftOver = Math.max(0, available - title.height - gap - body.height);
  const offset = page.titlePosition === 'bottom' ? leftOver : page.titlePosition === 'middle' ? leftOver / 2 : 0;
  const y = textStart + offset;
  drawTextBlock(ctx, title, page.alignment, { x: textMargin, y, w: textWidth }, style);
  drawTextBlock(ctx, body, page.alignment, { x: textMargin, y: y + title.height + gap, w: textWidth }, bodyStyle);
  return title.overflow || body.overflow || captionOverflow;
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
  ctx.restore();
}
