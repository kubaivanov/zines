import test from 'node:test';
import assert from 'node:assert/strict';
import { PAPERS } from '../src/geometry.js';
import { CODA_PRESET, createTemplate, DEFAULT_TITLE_SIZE, defaultReverse, effectiveTextMode, hasPhotoGap, imageWithCrop, newProject, normalizeProject, pageBackground, pagePhotos, pageTypography, placeYearPhotos, setTextMode, setTypography, templatePhotoPages, templatePhotoSlots, TITLE_SIZE_STEPS, YEAR_TEMPLATE } from '../src/project.js';

test('prázdný zin používá písma Coda a Cutive a text bez efektů', () => {
  const project = newProject();
  assert.deepEqual(project.typography.headlineFont, CODA_PRESET.headline);
  assert.deepEqual(project.typography.bodyFont, CODA_PRESET.body);
  assert.equal(project.textStyle.effect, 'plain');
  assert.equal(project.photoBorderMm, 3);
  assert.equal(project.typography.titleGap, 3);
  assert.equal(newProject(YEAR_TEMPLATE).textStyle.effect, 'plain');
});

test('ztmavení zadní obálky má výchozích 25 % a vlastní hodnota přežije uložení i šablonu', () => {
  const project = newProject();
  assert.equal(project.backCoverShade, 25);
  delete project.backCoverShade;
  assert.equal(normalizeProject(project).backCoverShade, 25);
  project.backCoverShade = 0;
  assert.equal(normalizeProject(project).backCoverShade, 0);
  assert.equal(newProject(createTemplate('Bez ztmavení', project)).backCoverShade, 0);
  assert.equal(normalizeProject({ ...project, backCoverShade: 110 }).backCoverShade, 100);
});

test('změna projektu přepíše starší samostatné nastavení na všech osmi stranách', () => {
  const legacy = newProject();
  delete legacy.typography;
  legacy.pages[0].headlineFont = { family: 'Fraunces', variant: '800' };
  legacy.pages[1].headlineFont = { family: 'Bungee', variant: '400' };
  legacy.pages[1].titleGap = 9;
  const project = normalizeProject(legacy);
  assert.equal(pageTypography(project.pages[1], project.typography).headlineFont.family, 'Bungee');
  assert.equal(pageTypography(project.pages[1], project.typography).titleGap, 9);
  const font = { family: 'Courier Prime', variant: '700' };
  setTypography(project, 'headlineFont', font);
  setTypography(project, 'titleGap', 5);
  for (const page of project.pages) {
    assert.deepEqual(pageTypography(page, project.typography).headlineFont, font);
    assert.equal(pageTypography(page, project.typography).titleGap, 5);
  }
});

test('šablona 2026 má číslice jako masku fotky a černou zadní obálku bez fotky', () => {
  const project = newProject(YEAR_TEMPLATE);
  assert.equal(project.pages.length, 8);
  assert.equal(project.pages[0].title, '2026');
  assert.equal(project.pages[0].body, '');
  assert.equal(project.pages[0].titleMask, true);
  assert.equal(pageBackground(project.pages[0]), '#000000');
  assert.equal(pageBackground(project.pages[7]), '#000000');
  assert.ok(project.pages.every(page => page.stickers.length === 0));
  assert.ok(project.pages.slice(1).every(page => !page.title && !page.body));
  assert.deepEqual(project.pages.flatMap((page, index) => page.spread ? [index] : []), [1]);
  assert.deepEqual(templatePhotoPages(project), [0, 1, 3, 4, 5, 6]);
  assert.equal(project.pages.filter(page => page.photoEdge).length, 1);
  assert.equal(project.pages.filter(page => page.photoEdge)[0].photoCapacity, 2);
  assert.equal(templatePhotoSlots(project).length, 7);
  project.pages[0].photo = new Blob(['cover']);
  project.pages[0].extraPhotos.push(imageWithCrop(new Blob(['detail'])));
  assert.equal(pagePhotos(project.pages[0]).length, 2);
  const template = createTemplate('Moje', project);
  const fromTemplate = newProject(template);
  assert.equal(pagePhotos(fromTemplate.pages[0]).length, 0);
  assert.deepEqual(fromTemplate.typography, project.typography);
  assert.equal(fromTemplate.pages[0].titleCard, false);
  assert.equal(fromTemplate.pages[0].titleMask, undefined);
});

test('šablona 2026 naplní sedm slotů v pořadí a rámečky přizpůsobí fotkám na výšku', () => {
  const project = newProject(YEAR_TEMPLATE);
  const files = Array.from({ length: 7 }, (_, index) => new Blob([`foto-${index + 1}`]));
  const dimensions = files.map(() => ({ width: 1200, height: 800 }));
  dimensions[2] = { width: 800, height: 1200 };
  placeYearPhotos(project, files, dimensions, PAPERS.a4);
  assert.equal(project.pages[0].photo, files[0]);
  assert.equal(project.pages[1].photo, files[1]);
  assert.equal(project.pages[3].photo, files[2]);
  assert.equal(project.pages[3].extraPhotos[0].photo, files[3]);
  assert.deepEqual([4, 5, 6].map(index => project.pages[index].photo), files.slice(4));
  assert.equal(project.pages[2].photo, null);
  assert.equal(project.pages[7].photo, null);
  assert.equal(project.pages[3].layout, YEAR_TEMPLATE.pages[3].layout);
});

test('nové stránky i starší skrytý text používají výchozí zarovnání na střed', () => {
  const project = newProject();
  for (const page of project.pages) {
    assert.equal(page.alignment, 'center');
    assert.equal(page.titlePosition, 'middle');
    assert.equal(page.titleSize, DEFAULT_TITLE_SIZE);
    assert.equal(effectiveTextMode(project, page), 'overlay');
  }
  assert.equal(project.textStyle.color, '#ffffff');
  delete project.textStyle;
  Object.assign(project.pages[0], { title: 'Starší nadpis', titleMode: 'hidden', alignment: 'left', titlePosition: 'top' });
  const restored = normalizeProject(project);
  assert.equal(restored.pages[0].title, 'Starší nadpis');
  assert.equal(restored.pages[0].titlePosition, 'middle');
  assert.equal(effectiveTextMode(restored, restored.pages[0]), 'overlay');
});

test('vlastní šablona zachová společný styl, okraje a vlastní barvu stránky', () => {
  const project = newProject(YEAR_TEMPLATE);
  setTextMode(project, 'overlay');
  project.textStyle.color = '#8f35c9';
  project.photoBorderMm = 4;
  project.pages[0].backgroundColor = '#a4f061';
  const restored = newProject(createTemplate('Moje', project));
  assert.deepEqual(restored.textStyle, project.textStyle);
  assert.ok(restored.pages.every(page => effectiveTextMode(restored, page) === 'overlay'));
  assert.equal(restored.photoBorderMm, 4);
  assert.equal(pageBackground(restored.pages[0]), '#a4f061');
});

test('popisky patří fotkám a mezeru mezi dvěma fotkami nově nezobrazují', () => {
  const project = newProject();
  const page = project.pages[0];
  assert.equal(page.titleColor, null);
  assert.equal(page.captionColor, null);
  assert.equal(page.photoGap, null);
  assert.equal(hasPhotoGap(page), false);
  page.photo = new Blob(['prvni']);
  page.body = 'Popisek první fotky';
  page.extraPhotos.push({ ...imageWithCrop(new Blob(['druha'])), body: 'Popisek druhé fotky' });
  page.extraPhotos.push({ ...imageWithCrop(new Blob(['treti'])), body: '' });
  page.extraPhotos.push({ ...imageWithCrop(new Blob(['ctvrta'])), body: '' });
  assert.equal(hasPhotoGap(page), false);
  page.photoGap = true;
  assert.equal(hasPhotoGap(page), true);
  page.captionPosition = 'top';
  const template = newProject(createTemplate('Popisky', project));
  assert.equal(template.pages[0].captionPosition, 'top');
  assert.equal(template.pages[0].body, '');
  assert.equal(template.pages[0].titleColor, null);
});

test('volba dvou fotek vedle sebe je výchozí vypnutá a přežije uložení i šablonu', () => {
  const project = newProject();
  assert.ok(project.pages.every(page => page.photoSideBySide === false));
  project.pages[2].photoSideBySide = true;
  const restored = normalizeProject(structuredClone(project));
  assert.equal(restored.pages[2].photoSideBySide, true);
  assert.equal(restored.pages[0].photoSideBySide, false);
  const legacy = structuredClone(project);
  delete legacy.pages[1].photoSideBySide;
  assert.equal(normalizeProject(legacy).pages[1].photoSideBySide, false);
  const fromTemplate = newProject(createTemplate('Dvojice', project));
  assert.equal(fromTemplate.pages[2].photoSideBySide, true);
  assert.equal(fromTemplate.pages[0].photoSideBySide, false);
});

test('druhá strana je výchozí vypnutá a její nastavení přežije uložení i šablonu', () => {
  const project = newProject();
  assert.equal(project.reverse, null);
  assert.equal(newProject(YEAR_TEMPLATE).reverse, null);
  project.reverse = defaultReverse();
  project.reverse.title = 'Rub';
  project.reverse.photo = new Blob(['foto']);
  project.reverse.titleSize = 89;
  const restored = normalizeProject(structuredClone(project));
  assert.equal(restored.reverse.title, 'Rub');
  assert.equal(restored.reverse.titleSize, 89);
  assert.equal(restored.reverse.fit, 'cover');
  const legacy = structuredClone(project);
  legacy.reverse = { title: 'Rub' };
  const normalized = normalizeProject(legacy).reverse;
  assert.equal(normalized.title, 'Rub');
  assert.equal(normalized.titleSize, DEFAULT_TITLE_SIZE);
  assert.equal(normalized.alignment, 'center');
  assert.equal(normalized.titlePosition, 'middle');
  assert.deepEqual(normalized.extraPhotos, []);
  const fromTemplate = newProject(createTemplate('S rubem', project));
  assert.equal(fromTemplate.reverse.title, '');
  assert.equal(fromTemplate.reverse.photo, null);
  assert.equal(fromTemplate.reverse.titleSize, 89);
  const without = newProject(createTemplate('Bez rubu', { ...project, reverse: null }));
  assert.equal(without.reverse, null);
});

test('velikosti nadpisu drží Fibonacciho řadu a staré uložené hodnoty se přepnou na nové', () => {
  assert.deepEqual(TITLE_SIZE_STEPS.map(([value]) => value), [34, 55, 89]);
  assert.equal(DEFAULT_TITLE_SIZE, 55);
  const golden = (1 + Math.sqrt(5)) / 2;
  assert.ok(Math.abs(TITLE_SIZE_STEPS[1][0] / TITLE_SIZE_STEPS[0][0] - golden) < 0.01);
  assert.ok(Math.abs(TITLE_SIZE_STEPS[2][0] / TITLE_SIZE_STEPS[1][0] - golden) < 0.01);
  const old = newProject();
  old.pages[0].titleSize = 75;
  old.pages[1].titleSize = 100;
  old.pages[2].titleSize = 115;
  const migrated = normalizeProject(old);
  assert.deepEqual(migrated.pages.slice(0, 3).map(page => page.titleSize), [34, 55, 89]);
  assert.deepEqual(normalizeProject(migrated).pages.slice(0, 3).map(page => page.titleSize), [34, 55, 89]);
});

test('starší barva textu se rozdělí na barvu nadpisu a popisků', () => {
  const legacy = newProject();
  delete legacy.textStyle;
  legacy.pages[0].textColor = '#8f35c9';
  legacy.pages[0].photoGap = true;
  delete legacy.pages[0].titleColor;
  delete legacy.pages[0].captionColor;
  const page = normalizeProject(legacy).pages[0];
  assert.equal(page.titleColor, '#8f35c9');
  assert.equal(page.captionColor, '#8f35c9');
  assert.equal(page.photoGap, null);
  assert.equal(page.captionPosition, undefined);
});
