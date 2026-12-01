import catalog from './font-catalog.json';
import { pageTypography } from './project.js';

export const FONTS = catalog.map(([family, category, czech, variants]) => ({ family, category, czech, variants }));
export const FONT_BY_FAMILY = new Map(FONTS.map(font => [font.family, font]));
export const PICKS = ['Fraunces', 'Special Elite', 'IBM Plex Mono', 'Space Grotesk', 'Bebas Neue', 'Abril Fatface', 'Playfair Display', 'Caveat', 'Courier Prime', 'Syne'];

export const FONT_PRESETS = [
  {
    id: 'archivo-jost', description: 'Plakátový titulek a čistý geometrický text',
    headline: { family: 'Archivo Black', variant: '400' }, body: { family: 'Jost', variant: '400' },
  },
  {
    id: 'oswald-courier', description: 'Úzký titulek, psací stroj na popisky',
    headline: { family: 'Oswald', variant: '500' }, body: { family: 'Courier Prime', variant: '400' },
  },
  {
    id: 'playfair-barlow', description: 'Elegantní patky nad úzkým bezpatkovým textem',
    headline: { family: 'Playfair Display', variant: '800' }, body: { family: 'Barlow Condensed', variant: '400' },
  },
  {
    id: 'barlow-jost', description: 'Úzký titulek, neutrální tělo stránky',
    headline: { family: 'Barlow Condensed', variant: '700' }, body: { family: 'Jost', variant: '400' },
  },
  {
    id: 'coda-cutive', description: 'Tlustý geometrický titulek a psací stroj',
    headline: { family: 'Coda', variant: '800' }, body: { family: 'Cutive', variant: '400' },
  },
  {
    id: 'elite-courier', description: 'Dvě psací stroje, zinová klasika',
    headline: { family: 'Special Elite', variant: '400' }, body: { family: 'Courier Prime', variant: '400' },
  },
  {
    id: 'syncopate-barlow', description: 'Široká techno kapitálka nad úzkým textem',
    headline: { family: 'Syncopate', variant: '700' }, body: { family: 'Barlow Condensed', variant: '500' },
  },
  {
    id: 'pressstart-cutive', description: 'Pixelový titulek a psací stroj',
    headline: { family: 'Press Start 2P', variant: '400' }, body: { family: 'Cutive Mono', variant: '400' },
  },
  {
    id: 'fraunces-plex', description: 'Výchozí dvojice dílny',
    headline: { family: 'Fraunces', variant: '800' }, body: { family: 'IBM Plex Mono', variant: '400' },
  },
];

const stylesheets = new Map();

export function canvasFont({ family, variant }, size, fallback = 'serif') {
  const italic = variant.endsWith('i') ? 'italic ' : '';
  return `${italic}${parseInt(variant, 10)} ${size}px ${JSON.stringify(family)}, ${fallback}`;
}

function stylesheet(font) {
  const { family, variant } = font;
  const key = `${family}/${variant}`;
  if (!stylesheets.has(key)) {
    const sheet = document.createElement('link');
    const weight = parseInt(variant, 10);
    const axes = variant.endsWith('i') ? `ital,wght@1,${weight}` : `wght@${weight}`;
    sheet.rel = 'stylesheet';
    sheet.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:${axes}&display=swap`;
    const ready = new Promise((resolve, reject) => {
      const timer = setTimeout(fail, 7000);
      function fail() {
        clearTimeout(timer);
        sheet.remove();
        stylesheets.delete(key);
        reject(new Error(`Nepodařilo se načíst písmo ${family}.`));
      }
      sheet.onload = () => { clearTimeout(timer); resolve(); };
      sheet.onerror = fail;
    });
    stylesheets.set(key, ready);
    document.head.append(sheet);
  }
  return stylesheets.get(key);
}

export async function loadFont(font, text) {
  if (!text.trim()) return;
  await stylesheet(font);
  const descriptor = canvasFont(font, 24);
  const faces = await document.fonts.load(descriptor, text);
  if (!faces.length) {
    // A symbol outside the selected family can fall back; still verify that the
    // selected face itself is registered by the browser.
    const matching = [...document.fonts].find(face => face.family.replace(/^["']|["']$/g, '') === font.family);
    if (!matching) throw new Error(`Písmo ${font.family} není dostupné.`);
  }
}

export async function loadProjectFonts(pages, typography) {
  const fonts = new Map();
  for (const page of pages) {
    const { headlineFont, bodyFont } = pageTypography(page, typography);
    const captions = [page.body, ...page.extraPhotos.map(photo => photo.body ?? '')].join('\n');
    for (const [font, text] of [[headlineFont, page.title], [bodyFont, captions]]) {
      const key = `${font.family}/${font.variant}`;
      fonts.set(key, [font, (fonts.get(key)?.[1] ?? '') + text]);
    }
  }
  await Promise.all([...fonts.values()].map(([font, text]) => loadFont(font, text)));
}
