export const LAYOUTS = {
  poster: 'Plakát',
  editorial: 'Text a ilustrace',
  photo: 'Fotografie s popiskem',
  text: 'Textová stránka',
  full: 'Obraz přes celou stránku',
};

export const PAGE_NAMES = ['Obálka', 'Strana 2', 'Strana 3', 'Strana 4', 'Strana 5', 'Strana 6', 'Strana 7', 'Zadní obálka'];

export const THEMES = {
  paper: { label: 'Krémová', paper: '#f1e7cf', ink: '#282519', accent: '#a73825' },
  orange: { label: 'Rumělková', paper: '#eb6949', ink: '#2c1f17', accent: '#f8eaca' },
  black: { label: 'Inkoustová', paper: '#29261f', ink: '#f3e7cf', accent: '#ed7759' },
  green: { label: 'Olivová', paper: '#dce0bb', ink: '#28371f', accent: '#526537' },
  blue: { label: 'Modrá', paper: '#d9e3ed', ink: '#243748', accent: '#24548b' },
  white: { label: 'Bílá', paper: '#ffffff', ink: '#25231e', accent: '#a73825' },
};

const headlineFont = { family: 'Fraunces', variant: '800' };
const bodyFont = { family: 'IBM Plex Mono', variant: '400' };

function page(layout, theme, title, body, motif = 'none', extra = {}) {
  return {
    layout, theme, title, body, motif, headlineFont, bodyFont,
    alignment: 'left', titleSize: 100, bodySize: 100,
    photo: null, fit: 'cover', zoom: 100, panX: 0, panY: 0, spread: false,
    ...extra,
  };
}

export const TEMPLATES = [
  {
    id: 'xerox', name: 'Xeroxový zin', tag: '01 / KOLÁŽ', theme: 'orange', glyph: '✳', title: 'Malý velký zin',
    pages: [
      page('poster', 'orange', 'Malý\nvelký zin', 'Vydání č. 01', 'star', { titleSize: 124 }),
      page('editorial', 'paper', 'Na okraj', 'Věci, které obvykle zůstávají na okraji stránky. Zapsané jen tak, aby nezmizely.', 'circle'),
      page('photo', 'black', 'Ve městě', 'Ráno ještě voní deštěm.', 'city'),
      page('text', 'paper', 'Výstřižky', 'Kousek včerejška v kapse kabátu.\n\nPapír si pamatuje i to, co už dávno nevíme.', 'none'),
      page('full', 'orange', '', '', 'grid'),
      page('editorial', 'paper', 'Ticho', 'Pár minut mezi dvěma zastávkami. Ani méně, ani víc.', 'waves'),
      page('poster', 'green', 'Co dál?', 'Příště to zkus trochu jinak.', 'star'),
      page('text', 'black', 'Konec?', 'Složeno doma.\nVyrobeno na zajn.cz.', 'none'),
    ],
  },
  {
    id: 'photo', name: 'Fotodeník', tag: '02 / FOTO', theme: 'black', glyph: '◉', title: 'Na cestě',
    pages: Array.from({ length: 8 }, (_, index) => {
      if (index === 0) return page('poster', 'black', 'Na cestě', 'Fotodeník · 01', 'circle');
      if (index === 7) return page('text', 'black', 'Tiráž', 'Místo pro autora a rok vydání.');
      return page('photo', index % 2 ? 'paper' : 'white', '', '', 'none');
    }),
  },
  {
    id: 'text', name: 'Slova na papíře', tag: '03 / TEXT', theme: 'green', glyph: 'Aa', title: 'Slova na papíře',
    pages: Array.from({ length: 8 }, (_, index) => page(
      index === 0 ? 'poster' : 'text', index === 0 ? 'green' : 'paper',
      index === 0 ? 'Slova na papíře' : '', '', index === 0 ? 'waves' : 'none',
      { headlineFont: { family: 'Special Elite', variant: '400' } },
    )),
  },
  {
    id: 'blank', name: 'Čistý list', tag: '04 / PRÁZDNÁ', theme: 'white', glyph: '+', title: 'Můj zin',
    pages: Array.from({ length: 8 }, () => page('text', 'white', '', '')),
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
