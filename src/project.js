export const LAYOUTS = {
  poster: 'Fotografie s výrazným nadpisem',
  editorial: 'Text nad fotografií',
  photo: 'Fotografie s popiskem',
  text: 'Textová stránka',
  full: 'Fotografie přes celou stránku',
};

export const PAGE_NAMES = ['Obálka', 'Strana 2', 'Strana 3', 'Strana 4', 'Strana 5', 'Strana 6', 'Strana 7', 'Zadní obálka'];
export const DEFAULT_TITLE_GAP = 3;
export const MAX_PAGE_PHOTOS = 4;

export const THEMES = {
  paper: { label: 'Krémová', paper: '#f1e7cf', ink: '#282519', accent: '#a73825' },
  orange: { label: 'Rumělková', paper: '#eb6949', ink: '#2c1f17', accent: '#f8eaca' },
  black: { label: 'Inkoustová', paper: '#29261f', ink: '#f3e7cf', accent: '#ed7759' },
  green: { label: 'Olivová', paper: '#dce0bb', ink: '#28371f', accent: '#526537' },
  blue: { label: 'Modrá', paper: '#d9e3ed', ink: '#243748', accent: '#24548b' },
  white: { label: 'Bílá', paper: '#ffffff', ink: '#25231e', accent: '#a73825' },
  gray: { label: 'Šedá', paper: '#dfdfdf', ink: '#191919', accent: '#444444' },
  mono: { label: 'Černobílá', paper: '#161616', ink: '#ffffff', accent: '#cccccc' },
};

const defaultTypography = {
  headlineFont: { family: 'Fraunces', variant: '800' },
  bodyFont: { family: 'IBM Plex Mono', variant: '400' },
  titleGap: DEFAULT_TITLE_GAP,
};

function page(layout, theme, title = '', body = '', extra = {}) {
  return {
    layout, theme, title, body, alignment: 'left', titleMode: 'auto', titlePosition: 'top',
    textEffect: 'auto', textColor: null, textAccent: null,
    titleSize: 100, bodySize: 100, stickers: [],
    photo: null, extraPhotos: [], photoGap: true, photoEdge: null,
    fit: 'cover', zoom: 100, panX: 0, panY: 0, spread: false,
    ...extra,
  };
}

const sticker = (asset, position) => ({ asset, position, size: 'small' });
export const YEAR_TEMPLATE = {
  id: 'year-2026', name: '2026', title: 'Můj rok 2026', theme: 'mono',
  typography: { ...defaultTypography },
  pages: [
    page('full', 'mono', 'Rok\n2026', '', { titleMode: 'overlay', titlePosition: 'bottom', titleSize: 112, stickers: [sticker('sparkle', 'top-right')] }),
    page('photo', 'paper', 'Začátek roku', '', { stickers: [sticker('star', 'top-right')] }),
    page('full', 'mono', 'Na cestách', '', { titleMode: 'overlay', titlePosition: 'bottom', stickers: [sticker('bolt', 'top-left')] }),
    page('editorial', 'paper', 'Lidi kolem mě', '', { stickers: [sticker('heart', 'bottom-right')] }),
    page('full', 'mono', 'Dlouhé léto', '', { titleMode: 'overlay', titlePosition: 'top', stickers: [sticker('moon', 'bottom-right')] }),
    page('photo', 'paper', 'Malé radosti', '', { stickers: [sticker('film', 'top-right')] }),
    page('full', 'mono', 'Co si beru dál', '', { titleMode: 'overlay', titlePosition: 'bottom', stickers: [sticker('camera', 'top-right')] }),
    page('poster', 'mono', 'A zase dál.', '', { stickers: [sticker('planet', 'top-right')] }),
  ],
};

const blank = { title: 'Můj zin', pages: Array.from({ length: 8 }, () => page('photo', 'white')) };

export function newProject(template = blank, paper = 'a4') {
  return normalizeProject({
    name: template.title, paper, guides: true,
    typography: template.typography,
    pages: structuredClone(template.pages),
  });
}

export function normalizeProject(project) {
  const first = project.pages[0];
  return {
    ...project,
    typography: structuredClone(project.typography ?? pageTypography(first, defaultTypography)),
    pages: project.pages.map(page => ({
      titleMode: 'auto', titlePosition: 'top', textEffect: 'auto', textColor: null, textAccent: null,
      stickers: [], extraPhotos: [], photoGap: true, photoEdge: null, ...page,
    })),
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
    if (page.titleMode !== 'overlay') page.titlePosition = 'bottom';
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

export function hasPageText(page) {
  return page.titleMode !== 'hidden';
}

export function pagePhotos(page) {
  return page.photo ? [page, ...page.extraPhotos] : [];
}

export function imageWithCrop(photo) {
  return { photo, fit: 'cover', zoom: 100, panX: 0, panY: 0 };
}

export function createTemplate(name, project) {
  return {
    id: crypto.randomUUID(), name, title: name, tag: 'VLASTNÍ', glyph: '✦',
    theme: project.pages[0].theme,
    typography: structuredClone(project.typography),
    pages: project.pages.map(({ photo, extraPhotos, title, body, ...style }) => ({ ...style, photo: null, extraPhotos: [], title: '', body: '' })),
  };
}
