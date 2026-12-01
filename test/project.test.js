import test from 'node:test';
import assert from 'node:assert/strict';
import { PAPERS } from '../src/geometry.js';
import { createTemplate, imageWithCrop, newProject, normalizeProject, pagePhotos, pageTypography, placeYearPhotos, setTypography, YEAR_TEMPLATE } from '../src/project.js';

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

test('šablona 2026 připraví osm stránek a vlastní šablona neuloží uživatelské fotografie', () => {
  const project = newProject(YEAR_TEMPLATE);
  assert.equal(project.pages.length, 8);
  assert.equal(new Set(project.pages.flatMap(page => page.stickers.map(sticker => sticker.asset))).size, 8);
  project.pages[0].photo = new Blob(['cover']);
  project.pages[0].extraPhotos.push(imageWithCrop(new Blob(['detail'])));
  assert.equal(pagePhotos(project.pages[0]).length, 2);
  const template = createTemplate('Moje', project);
  const fromTemplate = newProject(template);
  assert.equal(pagePhotos(fromTemplate.pages[0]).length, 0);
  assert.deepEqual(fromTemplate.typography, project.typography);
  assert.deepEqual(fromTemplate.pages[0].stickers, project.pages[0].stickers);
});

test('šablona 2026 zachová pořadí a přizpůsobí výřez fotkám na výšku', () => {
  const project = newProject(YEAR_TEMPLATE);
  const files = Array.from({ length: 8 }, (_, index) => new Blob([`foto-${index + 1}`]));
  const dimensions = files.map(() => ({ width: 1200, height: 800 }));
  dimensions[1] = { width: 800, height: 1200 };
  dimensions[3] = { width: 900, height: 1600 };
  placeYearPhotos(project, files, dimensions, PAPERS.a4);
  assert.deepEqual(project.pages.map(page => page.photo), files);
  assert.equal(project.pages[1].layout, 'full');
  assert.equal(project.pages[1].titleMode, 'overlay');
  assert.equal(project.pages[1].fit, 'cover');
  assert.equal(project.pages[3].fit, 'contain');
  assert.equal(project.pages[5].layout, YEAR_TEMPLATE.pages[5].layout);
});
