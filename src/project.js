export const LAYOUTS = {
  photo: 'Fotky a text',
  text: 'Jen text',
};

export const PAGE_NAMES = ['Obálka', 'Strana 2', 'Strana 3', 'Strana 4', 'Strana 5', 'Strana 6', 'Strana 7', 'Zadní obálka'];
export const DEFAULT_TITLE_GAP = 3;
export const DEFAULT_PHOTO_BORDER = 1.6;
const DEFAULT_BACK_COVER_SHADE = 25;
export const MAX_PAGE_PHOTOS = 4;
export const DEFAULT_TEXT_STYLE = { effect: 'auto', color: '#ffffff', accent: null, mode: 'overlay' };

export const THEMES = {
  paper: { label: 'Krémová', paper: '#f1e7cf', ink: '#282519', accent: '#a73825' },
  orange: { label: 'Rumělková', paper: '#eb6949', ink: '#2c1f17', accent: '#f8eaca' },
  black: { label: 'Inkoustová', paper: '#29261f', ink: '#f3e7cf', accent: '#ed7759' },
  green: { label: 'Olivová', paper: '#dce0bb', ink: '#28371f', accent: '#526537' },
  blue: { label: 'Modrá', paper: '#d9e3ed', ink: '#243748', accent: '#24548b' },
  white: { label: 'Bílá', paper: '#ffffff', ink: '#25231e', accent: '#a73825' },
  gray: { label: 'Šedá', paper: '#dfdfdf', ink: '#191919', accent: '#444444' },
  mono: { label: 'Černobílá', paper: '#161616', ink: '#ffffff', accent: '#cccccc' },
  solidBlack: { label: 'Černá', paper: '#000000', ink: '#ffffff', accent: '#cccccc' },
};

export const CODA_PRESET = {
  id: 'coda-cutive', description: 'Tlustý geometrický titulek a psací stroj',
  headline: { family: 'Coda', variant: '800' }, body: { family: 'Cutive', variant: '400' },
};

const defaultTypography = {
  headlineFont: { family: 'Fraunces', variant: '800' },
  bodyFont: { family: 'IBM Plex Mono', variant: '400' },
  titleGap: DEFAULT_TITLE_GAP,
};

function page(layout, theme, title = '', body = '', extra = {}) {
  return {
    layout, theme, title, body, alignment: 'center', titlePosition: 'middle', backgroundColor: null,
    titleSize: 100, bodySize: 100, stickers: [], titleColor: null, captionColor: null,
    photo: null, extraPhotos: [], photoGap: null, photoEdge: null,
    fit: 'cover', zoom: 100, panX: 0, panY: 0, spread: false,
    ...extra,
  };
}

const sticker = (asset, position) => ({ asset, position, size: 'small' });
export const YEAR_TEMPLATE = {
  id: 'year-2026', name: '2026', title: 'Můj rok 2026', theme: 'mono',
  typography: { ...defaultTypography },
  textStyle: { ...DEFAULT_TEXT_STYLE, mode: 'caption' },
  pages: [
    page('full', 'mono', 'Rok\n2026', '', { titleMode: 'overlay', titlePosition: 'bottom', alignment: 'left', titleSize: 112, stickers: [sticker('sparkle', 'top-right')] }),
    page('photo', 'paper', 'Detail', '', { alignment: 'left', stickers: [sticker('star', 'top-right')] }),
    page('photo', 'paper', 'Místo', '', { alignment: 'left', stickers: [sticker('heart', 'bottom-right')] }),
    page('full', 'mono', 'Světlo', '', { titleMode: 'overlay', titlePosition: 'top', alignment: 'right', stickers: [sticker('bolt', 'top-left')] }),
    page('photo', 'paper', 'Lidé', '', { alignment: 'left', stickers: [sticker('film', 'top-right')] }),
    page('full', 'mono', 'Cesta', '', { titleMode: 'overlay', titlePosition: 'bottom', alignment: 'left', stickers: [sticker('moon', 'bottom-right')] }),
    page('photo', 'paper', 'Klid', '', { alignment: 'left', stickers: [sticker('camera', 'top-right')] }),
    page('poster', 'mono', 'A zase\ndál.', '', { alignment: 'left', titlePosition: 'bottom', stickers: [sticker('planet', 'top-right')] }),
  ],
};

const blank = {
  title: 'Můj zin',
  typography: { headlineFont: CODA_PRESET.headline, bodyFont: CODA_PRESET.body, titleGap: DEFAULT_TITLE_GAP },
  textStyle: { ...DEFAULT_TEXT_STYLE, effect: 'plain' },
  pages: Array.from({ length: 8 }, () => page('photo', 'white')),
};

export function newProject(template = blank, paper = 'a4') {
  return normalizeProject({
    name: template.title, paper, guides: true,
    typography: template.typography,
    textStyle: template.textStyle, photoBorderMm: template.photoBorderMm,
    backCoverShade: template.backCoverShade,
    pages: structuredClone(template.pages),
  });
}

export function normalizeProject(project) {
  const first = project.pages[0];
  const legacy = !project.textStyle;
  const previousStyle = project.pages.find(page => page.textColor || page.textAccent || (page.textEffect && page.textEffect !== 'auto'));
  const customColor = project.textStyle?.color && project.textStyle.color !== DEFAULT_TEXT_STYLE.color ? project.textStyle.color : null;
  return {
    ...project,
    typography: structuredClone(project.typography ?? pageTypography(first, defaultTypography)),
    textStyle: project.textStyle ? { ...DEFAULT_TEXT_STYLE, ...project.textStyle } : {
      ...DEFAULT_TEXT_STYLE,
      effect: previousStyle?.textEffect ?? DEFAULT_TEXT_STYLE.effect,
      color: previousStyle?.textColor ?? DEFAULT_TEXT_STYLE.color,
      accent: previousStyle?.textAccent ?? DEFAULT_TEXT_STYLE.accent,
    },
    photoBorderMm: project.photoBorderMm ?? DEFAULT_PHOTO_BORDER,
    backCoverShade: Number.isFinite(project.backCoverShade)
      ? Math.min(100, Math.max(0, Math.round(project.backCoverShade)))
      : DEFAULT_BACK_COVER_SHADE,
    pages: project.pages.map(({ textEffect, textColor, textAccent, ...page }) => {
      const empty = !page.title.trim() && !page.body.trim();
      const revive = page.titleMode === 'hidden' || (legacy && empty);
      return {
        stickers: [], extraPhotos: [], photoEdge: null, backgroundColor: null, ...page,
        photoGap: page.titleColor === undefined && page.photoGap === true ? null : page.photoGap ?? null,
        titleColor: page.titleColor !== undefined ? page.titleColor : textColor ?? customColor,
        captionColor: page.captionColor !== undefined ? page.captionColor : textColor ?? customColor,
        alignment: revive ? 'center' : page.alignment ?? 'center',
        titlePosition: revive ? 'middle' : page.titlePosition ?? 'middle',
        titleSize: revive ? 100 : page.titleSize ?? 100,
        bodySize: revive ? 100 : page.bodySize ?? 100,
        titleMode: page.titleMode === 'overlay' || page.titleMode === 'caption' ? page.titleMode
          : legacy && !revive && ['poster', 'editorial', 'photo'].includes(page.layout) ? 'caption' : undefined,
      };
    }),
  };
}

export function placeYearPhotos(project, files, dimensions, paper) {
  const pageRatio = paper.width / (2 * paper.height);
  files.forEach((photo, index) => {
    const page = project.pages[index];
    const { width, height } = dimensions[index];
    const ratio = width / height;
    page.photo = photo;
    if (ratio >= 1) return;
    // Keep portrait slots portrait-shaped, and preserve the whole image
    // when it is appreciably narrower (e.g. a phone's 9:16 frame).
    page.photoEdge = page.layout !== 'full';
    page.layout = 'full';
    if (effectiveTextMode(project, page) !== 'overlay') page.titlePosition = 'bottom';
    page.titleMode = 'overlay';
    page.fit = ratio < pageRatio * 0.88 ? 'contain' : 'cover';
  });
}

export function pageTypography(page, typography) {
  // Keep the typography of old saved pages until the user next sets each
  // corresponding project-wide control.
  return {
    headlineFont: page.headlineFont ?? typography.headlineFont,
    bodyFont: page.bodyFont ?? typography.bodyFont,
    titleGap: page.titleGap ?? typography.titleGap,
  };
}

export function setTypography(project, key, value) {
  project.typography[key] = value;
  for (const page of project.pages) delete page[key];
}

export function effectiveTextMode(project, page) {
  return page.titleMode ?? project.textStyle.mode;
}

export function setTextMode(project, mode) {
  project.textStyle.mode = mode;
  for (const page of project.pages) delete page.titleMode;
}

export function pageBackground(page) {
  return page.backgroundColor ?? THEMES[page.theme].paper;
}

export function pagePhotos(page) {
  return page.photo ? [page, ...page.extraPhotos] : [];
}

export function hasPhotoGap(page) {
  return page.photoGap ?? false;
}

export function imageWithCrop(photo) {
  return { photo, fit: 'cover', zoom: 100, panX: 0, panY: 0 };
}

export function createTemplate(name, project) {
  return {
    id: crypto.randomUUID(), name, title: name, tag: 'VLASTNÍ', glyph: '✦',
    theme: project.pages[0].theme,
    typography: structuredClone(project.typography),
    textStyle: { ...project.textStyle },
    photoBorderMm: project.photoBorderMm,
    backCoverShade: project.backCoverShade,
    pages: project.pages.map(({ photo, extraPhotos, title, body, ...style }) => ({ ...style, photo: null, extraPhotos: [], title: '', body: '' })),
  };
}
