import { canvasFont } from './fonts.js';
import { SAFE_MM, sheetLayout, SPREADS } from './geometry.js';
import { effectiveTextMode, hasPhotoGap, pageBackground, pagePhotos, pageTypography } from './project.js';
import { drawStickers } from './stickers.js';

const pictures = new WeakMap();
const TEXT_INSET_MM = 3;
// Keep display titles from stretching edge to edge, even in wide typefaces.
const TITLE_LINE_WIDTH = 0.8;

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

export async function preparePhotos(pages, extra = []) {
  const sources = [...new Set([...pages, ...extra].flatMap(page => pagePhotos(page).map(image => image.photo)))];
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
  const measureWidth = w * (isTitle ? TITLE_LINE_WIDTH : 1);
  const minimum = Math.min(size, measureWidth * (isTitle ? 0.07 : 0.043));
  const words = text.match(/\S+/gu) ?? [];
  for (;;) {
    const descriptor = canvasFont(font, size, isTitle ? 'serif' : 'monospace');
    ctx.font = descriptor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const padX = size * (effect === 'label' ? 0.23 : 0.11);
    const padY = size * (effect === 'label' ? 0.15 : 0.08);
    const lineWidth = measureWidth - 2 * padX;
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

const WIDE_BAND = 1.6;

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
  // Every horizontal band in the photo block is one wider measure: the top
  // and bottom margins and the gap between rows all share it, while the side
  // margins and column gutters keep the narrower base border.
  const band = border * WIDE_BAND;
  if (spread) {
    const edge = project.pages[spreadPhotoPage(spread)].photoEdge;
    const insetX = edge ? border : 0;
    const insetY = edge ? band : 0;
    return { x: (index === spread[0] ? 0 : -width) + insetX, y: insetY, w: 2 * (width - insetX), h: height - 2 * insetY };
  }
  const page = project.pages[index];
  const { layout, title, body, photoEdge } = page;
  if (layout === 'text') return null;
  const edge = photoEdge ?? layout !== 'full';
  const insetX = edge ? border : 0;
  const insetY = edge ? band : 0;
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
  const gapX = gutter ? project.photoBorderMm * scale : 0;
  const gapY = gutter ? project.photoBorderMm * scale * WIDE_BAND : 0;
  if (images.length === 2 && page.photoSideBySide) {
    // Two photos side by side: each fills its own full-height column.
    const split = box.x + (box.w - gapX) / 2;
    const seam = gapX ? split : snapX(split);
    return images.map((crop, col) => {
      const x = col === 0 ? box.x : seam + gapX;
      const right = col === 0 ? seam : box.x + box.w;
      return { crop, box: { x, y: box.y, w: right - x, h: box.h } };
    });
  }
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

// A white label over the cover photo, laid out like a bookplate: script line,
// a short centred rule, then the year. Fixed anchors keep the composition
// balanced whatever the title lengths are.
function drawTitleCard(ctx, page, bodyText, width, height, scale, typography) {
  const cardWidth = width * 0.36;
  const padding = cardWidth * 0.16;
  const inner = cardWidth - 2 * padding;
  const cardHeight = Math.min(height * 0.78, cardWidth * 1.52);
  const x = (width - cardWidth) / 2;
  const y = page.titlePosition === 'top' ? height * 0.1
    : page.titlePosition === 'bottom' ? height * 0.9 - cardHeight
      : (height - cardHeight) / 2;
  const title = measureTextBlock(ctx, page.title, typography.headlineFont, inner,
    cardHeight * 0.34, cardWidth * 0.25 * page.titleSize / 100, true, 'plain');
  const body = measureTextBlock(ctx, bodyText, typography.bodyFont, inner,
    cardHeight * 0.32, cardWidth * 0.3 * page.bodySize / 100, false, 'plain');
  ctx.save();
  ctx.fillStyle = page.cardColor ?? '#ffffff';
  ctx.fillRect(x, y, cardWidth, cardHeight);
  ctx.strokeStyle = 'rgba(23, 23, 22, 0.16)';
  ctx.lineWidth = Math.max(1, width * 0.0016);
  ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, cardWidth - ctx.lineWidth, cardHeight - ctx.lineWidth);
  const ink = page.titleColor ?? '#171716';
  const style = { color: ink, accent: '#ffffff', effect: 'plain' };
  const spread = cardHeight * 0.1;
  const groupHeight = title.height + body.height + 2 * spread;
  const top = y + (cardHeight - groupHeight) / 2;
  drawTextBlock(ctx, title, 'center', { x: x + padding, y: top, w: inner }, style);
  ctx.strokeStyle = 'rgba(23, 23, 22, 0.4)';
  ctx.lineWidth = Math.max(1, width * 0.0012);
  ctx.beginPath();
  ctx.moveTo(x + cardWidth * 0.37, top + title.height + spread);
  ctx.lineTo(x + cardWidth * 0.63, top + title.height + spread);
  ctx.stroke();
  drawTextBlock(ctx, body, 'center', { x: x + padding, y: top + title.height + 2 * spread, w: inner }, { ...style, color: page.captionColor ?? '#171716' });
  ctx.restore();
  return title.overflow || body.overflow;
}

function drawTitleMask(ctx, page, font, tiles, width, height, margin) {
  const transform = ctx.getTransform();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width * Math.hypot(transform.a, transform.b)));
  canvas.height = Math.max(1, Math.ceil(height * Math.hypot(transform.c, transform.d)));
  const mask = canvas.getContext('2d');
  mask.scale(canvas.width / width, canvas.height / height);

  if (tiles.some(tile => tile.image)) {
    for (const { crop, image, photoFrame } of tiles) {
      if (image) picture(mask, image, crop, photoFrame);
    }
  } else {
    mask.fillStyle = '#e6e2d9';
    mask.fillRect(0, 0, width, height);
  }

  const title = page.title.trim();
  mask.font = canvasFont(font, 100);
  const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right,
    actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = mask.measureText(title);
  const maxScale = Math.min((height - 2 * margin) / (left + right), (width - 2 * margin) / (ascent + descent));
  const scale = maxScale * Math.min(1, page.titleSize / 110);
  if (!Number.isFinite(scale) || scale <= 0) return;
  const halfLength = (left + right) * scale / 2;
  const centerY = page.titlePosition === 'top' ? margin + halfLength
    : page.titlePosition === 'bottom' ? height - margin - halfLength : height / 2;

  mask.globalCompositeOperation = 'destination-in';
  mask.translate(width / 2, centerY);
  mask.rotate(Math.PI / 2);
  mask.scale(scale, scale);
  mask.fillStyle = '#fff';
  mask.fillText(title, (left - right) / 2, (ascent - descent) / 2);
  ctx.drawImage(canvas, 0, 0, width, height);
}

export function drawPage(ctx, project, index, width, height, paper, assets) {
  const page = project.pages[index];
  const background = pageBackground(page);
  const { margin, innerHeight } = pageMetrics(width, height, paper);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  const spread = spreadFor(project, index);
  // The back cover shade applies to its photo whether or not the photo is
  // shared with the front cover in a spread.
  const shade = index === 7 ? project.backCoverShade : 0;
  const band = gridTitleBand(ctx, project, index, width, paper);
  const box = photoBox(project, index, width, height, paper, band);
  const scale = width / (paper.width / 4);
  const tiles = box ? visiblePhotoTiles(ctx, project, index, width, height, paper, assets.photos, box) : [];
  const typography = pageTypography(page, project.typography);
  const maskedTitle = box && page.titleMask && page.title.trim();
  if (maskedTitle) drawTitleMask(ctx, page, typography.headlineFont, tiles, width, height, margin);
  const captions = [];
  for (const { crop, image, photoFrame, caption } of tiles) {
    if (image && !maskedTitle) picture(ctx, image, crop, photoFrame, shade);
    if (caption) captions.push(caption);
  }
  drawStickers(ctx, page, width, height, margin, assets.stickers);
  for (const { block, style, textBox } of captions) drawTextBlock(ctx, block, page.alignment, textBox, style);
  const captionOverflow = captions.some(({ block }) => block.overflow);
  const pageBody = tiles.length > 1 ? '' : page.body;
  const pageTitle = maskedTitle ? '' : page.title;
  if (!pageTitle.trim() && !pageBody.trim()) return captionOverflow;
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
  const gap = pageTitle.trim() && pageBody.trim() ? typography.titleGap * scale : 0;
  const titleSpace = pageBody.trim() ? Math.max(0, Math.min(available * 0.68, available - gap - innerHeight * 0.09)) : available;
  const title = measureTextBlock(ctx, pageTitle, typography.headlineFont, textWidth, titleSpace, width * titleScale * page.titleSize / 100, true, style.effect);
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

// The reverse side: one photo bleeding across the whole landscape sheet with
// zine-style overlay text. Type keeps the physical size of zine page type,
// measured against a panel width, while margins and gaps stay in millimetres.
export function drawReverse(ctx, project, width, height, paper, assets) {
  const page = project.reverse;
  if (!page) return false;
  const scale = width / paper.width;
  const background = pageBackground(page);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  const image = page.photo ? assets.photos.get(page.photo) : null;
  if (image) picture(ctx, image, page, { x: 0, y: 0, w: width, h: height });
  if (!page.title.trim() && !page.body.trim()) return false;
  const typography = pageTypography(page, project.typography);
  const panel = (paper.width / 4) * scale;
  const hasPhoto = Boolean(image);
  const autoColor = hasPhoto ? '#ffffff' : pageInk(background);
  const style = textStyle({ ...project.textStyle, color: page.titleColor ?? autoColor }, hasPhoto, background);
  const bodyStyle = textStyle({ ...project.textStyle, color: page.captionColor ?? autoColor }, hasPhoto, background);
  const textMargin = Math.max(SAFE_MM, Math.max(project.photoBorderMm, TEXT_INSET_MM)) * scale;
  const textWidth = width - 2 * textMargin;
  const available = height - 2 * textMargin;
  const gap = page.title.trim() && page.body.trim() ? typography.titleGap * scale : 0;
  const titleSpace = page.body.trim() ? Math.max(0, Math.min(available * 0.68, available - gap - available * 0.09)) : available;
  const title = measureTextBlock(ctx, page.title, typography.headlineFont, textWidth, titleSpace,
    panel * TITLE_SCALE.full * page.titleSize / 100, true, style.effect);
  const bodySize = panel * 0.068 * page.bodySize / 100;
  const body = measureTextBlock(ctx, page.body, typography.bodyFont, textWidth,
    Math.max(0, available - title.height - gap), title.lines.length ? Math.min(bodySize, title.size * 0.72) : bodySize, false, bodyStyle.effect);
  const leftOver = Math.max(0, available - title.height - gap - body.height);
  const offset = page.titlePosition === 'bottom' ? leftOver : page.titlePosition === 'middle' ? leftOver / 2 : 0;
  const y = textMargin + offset;
  drawTextBlock(ctx, title, page.alignment, { x: textMargin, y, w: textWidth }, style);
  drawTextBlock(ctx, body, page.alignment, { x: textMargin, y: y + title.height + gap, w: textWidth }, bodyStyle);
  return title.overflow || body.overflow;
}

export function reverseDragAreas(project, width, height, photos) {
  const page = project.reverse;
  const image = page?.photo ? photos.get(page.photo) : null;
  if (!image) return [];
  const size = imageSize(image, page, width, height);
  return [{ crop: page, box: { x: 0, y: 0, w: width, h: height }, travelX: width - size.width, travelY: height - size.height }];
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
