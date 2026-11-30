export const LAYOUTS = {
  poster: 'Fotografie s výrazným nadpisem',
  editorial: 'Text nad fotografií',
  photo: 'Fotografie s popiskem',
  text: 'Textová stránka',
  full: 'Fotografie přes celou stránku',
};

export const PAGE_NAMES = ['Obálka', 'Strana 2', 'Strana 3', 'Strana 4', 'Strana 5', 'Strana 6', 'Strana 7', 'Zadní obálka'];
export const DEFAULT_TITLE_GAP = 3;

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

const headlineFont = { family: 'Fraunces', variant: '800' };
const bodyFont = { family: 'IBM Plex Mono', variant: '400' };

function page(layout, theme, title = '', body = '', extra = {}) {
  return {
    layout, theme, title, body, headlineFont, bodyFont,
    alignment: 'left', titleSize: 100, bodySize: 100, titleGap: DEFAULT_TITLE_GAP,
    photo: null, fit: 'cover', zoom: 100, panX: 0, panY: 0, spread: false,
    ...extra,
  };
}

function photoPages(theme, interiorTheme, style = {}) {
  return [
    page('poster', theme, 'Můj\nfotazin', 'Vydání č. 01', { ...style, titleSize: 112 }),
    ...Array.from({ length: 6 }, (_, index) => page(index % 3 === 1 ? 'full' : 'photo', interiorTheme, '', '', style)),
    page('photo', theme, '', '', style),
  ];
}

export const TEMPLATES = [
  {
    id: 'xerox', name: 'Xerox', tag: '01 / ČERNOBÍLÁ', theme: 'mono', glyph: '▦', title: 'Můj fotazin',
    pages: photoPages('mono', 'gray', { headlineFont: { family: 'Space Grotesk', variant: '700' } }),
  },
  {
    id: 'contact-sheet', name: 'Kontaktní arch', tag: '02 / TEPLÝ PAPÍR', theme: 'orange', glyph: '▤', title: 'Můj fotazin',
    pages: photoPages('orange', 'paper'),
  },
  {
    id: 'color-film', name: 'Barevný film', tag: '03 / PASTELOVÝ', theme: 'green', glyph: 'Aa', title: 'Můj fotazin',
    pages: photoPages('green', 'blue', { headlineFont: { family: 'Playfair Display', variant: '700i' }, bodyFont: { family: 'Space Grotesk', variant: '400' } }),
  },
  {
    id: 'blank', name: 'Čistý list', tag: '04 / PRÁZDNÁ', theme: 'white', glyph: '+', title: 'Můj zin',
    pages: Array.from({ length: 8 }, () => page('photo', 'white')),
  },
];

export function newProject(template = TEMPLATES[0], paper = 'a4') {
  return { name: template.title, paper, guides: true, pages: structuredClone(template.pages) };
}

export function createTemplate(name, project) {
  return {
    id: crypto.randomUUID(), name, title: name, tag: 'VLASTNÍ', glyph: '✦',
    theme: project.pages[0].theme,
    pages: project.pages.map(({ photo, title, body, ...style }) => ({ ...style, photo: null, title: '', body: '' })),
  };
}
