export const STICKER_SETS = [
  { name: 'Xerox', stickers: {
    sparkle: 'Jiskra', star: 'Hvězda', bolt: 'Blesk', heart: 'Srdce',
    moon: 'Měsíc', film: 'Film', camera: 'Foťák', planet: 'Planeta',
  } },
  { name: 'Fixou', stickers: {
    'ink-pennant': 'Praporek', 'ink-sun': 'Slunce', 'ink-daisy': 'Sedmikráska', 'ink-arrow': 'Šipka',
    'ink-hearts': 'Srdíčka', 'ink-cloud': 'Oblak', 'ink-comet': 'Kometa', 'ink-smile': 'Úsměv',
  } },
  { name: 'Sítotisk', stickers: {
    'print-cassette': 'Kazeta', 'print-sunburst': 'Rozeta', 'print-rainbow': 'Duha', 'print-flag': 'Šachovnice',
    'print-skate': 'Brusle', 'print-cherries': 'Třešně', 'print-pin': 'Špendlík', 'print-peace': 'Mír',
  } },
];

export const STICKERS = Object.assign({}, ...STICKER_SETS.map(set => set.stickers));

export function stickerUrl(id) {
  return `/stickers/${id}.png`;
}

const cache = new Map();

export async function prepareStickers(pages) {
  const ids = new Set(pages.flatMap(page => (page.stickers ?? []).map(sticker => sticker.asset)));
  return new Map(await Promise.all([...ids].map(async id => {
    if (!cache.has(id)) {
      cache.set(id, new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Nepodařilo se načíst nálepku: ${STICKERS[id]}.`));
        image.src = stickerUrl(id);
      }).catch(error => {
        cache.delete(id);
        throw error;
      }));
    }
    return [id, await cache.get(id)];
  })));
}

const sizes = { small: 0.19, medium: 0.27, large: 0.38 };

export function stickerBox(sticker, image, width, height, margin) {
  const scale = width * sizes[sticker.size] / Math.max(image.naturalWidth, image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  const x = sticker.x === undefined
    ? (sticker.position.endsWith('right') ? width - margin - w : margin)
    : sticker.x * (width - w);
  const y = sticker.y === undefined
    ? (sticker.position.startsWith('bottom') ? height - margin - h : margin)
    : sticker.y * (height - h);
  return { x, y, w, h };
}

export function drawStickers(ctx, page, width, height, margin, images) {
  for (const sticker of page.stickers) {
    const image = images.get(sticker.asset);
    if (!image) continue;
    const { x, y, w, h } = stickerBox(sticker, image, width, height, margin);
    ctx.drawImage(image, x, y, w, h);
  }
}
