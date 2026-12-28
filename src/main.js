import './style.css';
import './editor-ui.js';
import { bindDrag } from '@ui-sdk/core';
import { canvasFont, FONT_BY_FAMILY, FONTS, FONT_PRESETS, loadFont, loadProjectFonts, PICKS } from './fonts.js';
import { PAPERS, SAFE_MM, SPREADS } from './geometry.js';
import { icon } from './icons.js';
import { escape, iconChoices, options, studioMarkup } from './interface.js';
import { onboardingMarkup, setupOnboarding } from './onboarding.js';
import { createTemplate, defaultReverse, hasPhotoGap, imageWithCrop, MAX_PAGE_PHOTOS, newProject, normalizeProject, PAGE_NAMES, pageBackground, pagePhotos, placeYearPhotos, setTypography, THEMES, TITLE_SIZE_STEPS } from './project.js';
import { decodePhoto, drawPage, drawPhotoThumbnail, drawReverse, drawSheet, photoDragAreas, preparePhotos, reverseDragAreas, spreadFor, spreadPair, spreadPhotoPage, textStyle } from './render.js';
import { prepareStickers, stickerBox, STICKER_SETS, STICKERS, stickerUrl } from './stickers.js';
import { capture } from './posthog.js';
import { isHeic, prepareImageFile } from './heic.js';
import { restore, save } from './storage.js';

const $ = selector => document.querySelector(selector);
$('#app').innerHTML = studioMarkup() + onboardingMarkup();
$('#project-dialog').append($('#project-settings'));

let project = newProject();
let customTemplates = [];
let selected = 0;
let activePhoto = 0;
let pickerTarget;
let textEditorPage;
let view = 'edit';
let bookIndex = 0;
let showSafe = false;
let dirty = false;
let storageTimer;
let writeQueue = Promise.resolve();
let toastTimer;
let frame;
let paintVersion = 0;
let photos = new Map();
let stickers = new Map();
let fontPage = 0;
let fontTarget = 'headlineFont';
let fontSampleTimer;
let fontSampleRevision = 0;
let exportInProgress = false;
let photoDrag;
let stickerDrag;
let stopStickerDrag;
let draggedCard;
let reverseFrame;
let reverseDrag;
const book = [[0], ...SPREADS, [7]];
const spreadLabels = ['Obálka', 'Strany 2–3', 'Strany 4–5', 'Strany 6–7', 'Zadní obálka'];
const pageColorPresets = ['white', 'solidBlack'];
const stickerPositions = { 'top-left': 'Nahoře vlevo', 'top-right': 'Nahoře vpravo', 'bottom-left': 'Dole vlevo', 'bottom-right': 'Dole vpravo' };
const stickerSizes = { small: 'Malá', medium: 'Střední', large: 'Velká' };
const pendingPhotos = new WeakMap();
const variantNames = {
  100: 'Thin', 200: 'Extra Light', 300: 'Light', 400: 'Regular', 500: 'Medium',
  600: 'Semi Bold', 700: 'Bold', 800: 'Extra Bold', 900: 'Black',
};
const variantLabel = value => `${parseInt(value, 10)} — ${variantNames[parseInt(value, 10)] ?? ''}${value.endsWith('i') ? ' Italic' : ''}`;

function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.hidden = true; }, 5500);
}

function markChanged() {
  dirty = true;
  $('#save-status').textContent = 'Ukládám…';
  clearTimeout(storageTimer);
  storageTimer = setTimeout(persist, 220);
}

function persist() {
  clearTimeout(storageTimer);
  storageTimer = undefined;
  const snapshot = structuredClone({ project, templates: customTemplates });
  writeQueue = writeQueue.then(() => save(snapshot.project, snapshot.templates)).then(() => {
    if (!storageTimer) $('#save-status').textContent = 'Uloženo v tomto prohlížeči';
  }).catch(() => {
    $('#save-status').textContent = 'Prohlížeč nepovolil uložení';
  });
}

function renderTemplates() {
  $('#templates').innerHTML = customTemplates.map(template => {
    const theme = THEMES[template.theme];
    return `<button class="template" data-template="${escape(template.id)}">
      <span class="template-art" style="--art:${theme.paper};--art-ink:${theme.ink}">${escape(template.glyph)}</span>
      <span class="template-copy"><small>${escape(template.tag)}</small><strong>${escape(template.name)}</strong></span>
      ${icon('chevron', 13)}
    </button>`;
  }).join('') || '<p class="hint">Zatím nemáš uloženou vlastní šablonu.</p>';
}

function renderProjectName() {
  const label = $('#zin-name');
  if (label) label.textContent = project.name.trim() || 'Můj zin';
  $('#name-zin')?.setAttribute('aria-label', `Přejmenovat zin: ${project.name || 'Můj zin'}`);
  $('#zin-name-edit').value = project.name;
}

function startRename() {
  const input = $('#zin-name-edit');
  const button = $('#name-zin');
  button.hidden = true;
  input.hidden = false;
  input.value = project.name;
  input.focus();
  input.select();
}

function finishRename(commit) {
  const input = $('#zin-name-edit');
  if (input.hidden) return;
  const name = input.value.trim();
  input.hidden = true;
  $('#name-zin').hidden = false;
  if (commit && name !== project.name) {
    project.name = name;
    renderProjectName();
    markChanged();
  } else {
    input.value = project.name;
  }
  $('#name-zin').focus({ preventScroll: true });
}

function syncProjectFields() {
  renderProjectName();
  renderPresets();
  $('#paper').value = project.paper;
  $('#photo-border').value = project.photoBorderMm;
  $('#title-gap').value = project.typography.titleGap;
  renderProjectTextStyle();
}

function pageCard(index, selectable = true) {
  const content = `<span class="page-art"><canvas data-page="${index}" aria-hidden="true"></canvas></span>`;
  return selectable
    ? `<button class="page-card" data-select-page="${index}" aria-label="${PAGE_NAMES[index]}" aria-pressed="${selected === index}">${content}</button>`
    : `<div class="page-card">${content}</div>`;
}

function pagesOnDesk() {
  const spread = spreadFor(project, selected);
  return spread?.includes(0) ? spread : book.find(pages => pages.includes(selected));
}

const SIZE_STEPS = {
  titleSize: TITLE_SIZE_STEPS,
  bodySize: [[55, 'XS'], [75, 'S'], [100, 'M'], [115, 'L']],
};

function textSizeChoices(key, label, size, context) {
  const steps = SIZE_STEPS[key];
  const active = steps.reduce((best, [value]) => Math.abs(value - size) < Math.abs(best - size) ? value : best, steps[0][0]);
  const name = `Velikost ${context}`;
  return `<div class="field text-size"><span class="field-label">${label}</span><div class="icon-group" role="group" aria-label="${name}">
    ${steps.map(([value, letter]) => `<ui-button><button type="button" class="icon-button" data-choice="${key}" data-value="${value}" aria-pressed="${active === value}" aria-label="${name}: ${letter}" title="${name}: ${letter}">${letter}</button></ui-button>`).join('')}
  </div></div>`;
}

function colorChoices(key, label, value, autoKey, display = '#ffffff', fullLabel = label) {
  return `<div class="text-colors">
    <label class="color-chip"><input type="color" data-page-color="${key}" value="${escape(value ?? display)}" aria-label="${fullLabel}"> ${label}</label>
    ${autoKey ? `<ui-button><button type="button" class="button subtle" data-auto-color="${autoKey}" aria-pressed="${value === null}" aria-label="Automatická ${fullLabel.toLowerCase()}">Auto</button></ui-button>` : ''}
  </div>`;
}

function renderTextEditor() {
  const panel = $('#text-editor');
  const page = project.pages[selected];
  const spread = spreadFor(project, selected);
  const images = page.layout === 'text' ? [] : pagePhotos(page);
  const count = spread ? 1 : images.length;
  const perPhoto = count > 1;
  const caption = perPhoto ? images[activePhoto] ?? page : page;
  const background = pageBackground(page);
  if (textEditorPage?.page === page && textEditorPage.index === selected && textEditorPage.caption === caption && textEditorPage.count === count) return;
  textEditorPage = { page, index: selected, caption, count };
  const name = PAGE_NAMES[selected];
  const captionPlaceholder = perPhoto ? 'Popisek fotky…' : 'Přidej popisek…';
  panel.innerHTML = `<section class="text-page" data-text-page="${selected}" aria-label="${name}">
        <div class="text-group">
          <h2>Nadpis</h2>
          <ui-field class="field"><ui-field-label>Nadpis<span class="sr-only"> — ${name}</span></ui-field-label><ui-textarea data-text-prop="title" default-value="${escape(page.title)}"><textarea rows="2" maxlength="160" placeholder="Nadpis"></textarea></ui-textarea></ui-field>
          <div class="text-row">
            ${textSizeChoices('titleSize', 'Velikost', page.titleSize, 'nadpisu')}
            ${colorChoices('titleColor', 'Barva', page.titleColor, 'title', '#ffffff', 'Barva nadpisu')}
          </div>
          <div class="text-row">
            ${iconChoices('Umístění nadpisu', 'titlePosition', {
              top: ['Nahoře', 'top'], middle: ['Uprostřed', 'middle'], bottom: ['Dole', 'bottom'],
            }, page.titlePosition)}
          </div>
        </div>
        <div class="text-group">
          <h2>${perPhoto ? 'Popisky fotek' : 'Popisek'}</h2>
          ${perPhoto ? `<div class="field">Fotka<div class="icon-group" role="group" aria-label="Fotka pro popisek">
            ${images.map((_, index) => `<ui-button><button type="button" class="button subtle caption-photo" data-caption-photo="${index}" aria-pressed="${index === activePhoto}">Fotka ${index + 1}</button></ui-button>`).join('')}
          </div></div>` : ''}
          <ui-field class="field"><ui-field-label>${perPhoto ? `Popisek fotky ${activePhoto + 1}` : 'Popisek'}<span class="sr-only"> — ${name}</span></ui-field-label><ui-textarea data-text-prop="body" default-value="${escape(caption.body ?? '')}"><textarea rows="2" maxlength="1600" placeholder="${captionPlaceholder}"></textarea></ui-textarea></ui-field>
          <div class="text-row">
            ${textSizeChoices('bodySize', 'Velikost', page.bodySize, `popisk${perPhoto ? 'ů' : 'u'}`)}
            ${colorChoices('captionColor', 'Barva', page.captionColor, 'caption', '#ffffff', 'Barva popisků')}
          </div>
          ${perPhoto ? iconChoices('Umístění popisku', 'captionPosition', {
            auto: ['Auto — podle okraje fotky', 'typeAuto'], top: ['Nahoře ve fotce', 'top'], middle: ['Uprostřed ve fotce', 'middle'], bottom: ['Dole ve fotce', 'bottom'],
          }, caption.captionPosition ?? 'auto') : '<p class="hint">Popisek jde s nadpisem. Mezeru mezi nimi nastavíš v Projektu.</p>'}
        </div>
        <div class="text-group">
          <h2>Zarovnání a barva</h2>
          ${iconChoices('Zarovnání', 'alignment', { left: ['Vlevo', 'leftAlign'], center: ['Na střed', 'centerAlign'], right: ['Vpravo', 'rightAlign'] }, page.alignment)}
          <div class="field">Barva stránky
            <div class="swatches" role="group" aria-label="Barva stránky">
              ${pageColorPresets.map(key => {
    const theme = THEMES[key];
    return `<ui-button><button type="button" class="swatch" data-theme="${key}" style="--swatch:${theme.paper}" aria-label="${theme.label}" title="${theme.label}"></button></ui-button>`;
  }).join('')}
              <input class="swatch custom-page-color" type="color" value="${escape(background)}" data-page-color="backgroundColor" aria-label="Vlastní barva stránky" title="Vlastní barva stránky">
            </div>
          </div>
        </div>
        <p class="hint warning" data-overflow hidden>Část textu se nevejde. Zkrať ho nebo změň rozložení.</p>
      </section>`;
  syncPageSwatches();
}

function syncPageSwatches() {
  const panel = $('#text-editor');
  const background = String(pageBackground(project.pages[selected])).toLowerCase();
  for (const swatch of panel.querySelectorAll('[data-theme]')) {
    swatch.setAttribute('aria-pressed', String(THEMES[swatch.dataset.theme].paper === background));
  }
  panel.querySelector('.custom-page-color').toggleAttribute('data-selected', !panel.querySelector('[data-theme][aria-pressed="true"]'));
}

function renderPreview() {
  stopStickerDrag?.();
  stopStickerDrag = undefined;
  stickerDrag = undefined;
  const paper = PAPERS[project.paper];
  const element = $('#preview');
  $('.studio').style.setProperty('--page-ratio', `${paper.width / 4} / ${paper.height / 2}`);
  $('.studio').style.setProperty('--paper-aspect', paper.width / (2 * paper.height));
  $('.studio').dataset.view = view;
  $('#view-mode').value = view;
  const editing = view === 'edit' || view === 'grid';
  $('#text-editor').hidden = !editing;
  $('#page-controls').hidden = !editing;
  $('.sticker-dock').hidden = !editing;
  if (editing) renderTextEditor();
  const active = book.findIndex(pages => pages.includes(selected));
  $('#page-rail').querySelectorAll('[data-spread-step]').forEach((button, index) => {
    button.setAttribute('aria-current', index === active && view === 'edit' ? 'step' : 'false');
  });
  if (view === 'edit') {
    const pages = pagesOnDesk();
    const coverWrap = pages.length === 2 && pages.includes(0);
    element.innerHTML = `<div class="edit-stage">
        <div class="stage-label">${coverWrap ? 'Zadní a přední obálka' : spreadLabels[active]}</div>
        <div class="stage-pages ${pages.length === 2 ? 'double' : ''}">${pages.map(index => pageCard(index)).join('')}</div>
    </div>`;
  } else if (view === 'grid') {
    element.innerHTML = `<div class="pages">${project.pages.map((_, index) => `<div class="grid-page">${pageCard(index)}<span>${PAGE_NAMES[index]}</span></div>`).join('')}</div>`;
  } else if (view === 'sheet') {
    element.innerHTML = `<div class="sheet-view">
      <canvas id="sheet-canvas" role="img" aria-label="Tiskový arch: nahoře strany 7, 6, 5 a 4 vzhůru nohama, dole 8, 1, 2 a 3."></canvas>
      ${project.reverse ? `<p class="hint"><strong>Druhá strana</strong> — tiskne se na rub archu při oboustranném tisku.</p><canvas id="reverse-canvas" role="img" aria-label="Druhá strana: fotka přes celou stránku na šířku s textem."></canvas>` : ''}
      <label class="checkbox"><input type="checkbox" id="safe-preview" ${showSafe ? 'checked' : ''}> Zobrazit bezpečnou zónu 5 mm</label>
      <p class="hint">Při tisku nastav skutečnou velikost 100 %. Tiskárna bez bezokrajového režimu může oříznout barvu na krajích papíru.</p>
    </div>`;
  } else {
    const pages = book[bookIndex];
    element.innerHTML = `<div class="book-view">
      <div class="book-pages ${pages.length === 2 ? 'double' : ''}">${pages.map(index => pageCard(index, false)).join('')}</div>
      <div class="book-nav">
        <button class="button subtle" data-book-step="-1" ${bookIndex === 0 ? 'disabled' : ''}>${icon('left')} Zpět</button>
        <span>${pages.length === 2 ? `Strany ${pages[0] + 1}–${pages[1] + 1}` : PAGE_NAMES[pages[0]]}</span>
        <button class="button subtle" data-book-step="1" ${bookIndex === book.length - 1 ? 'disabled' : ''}>Další ${icon('chevron')}</button>
      </div>
    </div>`;
  }
  schedulePaint();
}

function renderRail() {
  $('#page-rail').innerHTML = book.map((pair, index) => `<button type="button" class="rail-item" data-spread-step="${index}">
    <span class="rail-art ${pair.length === 2 ? 'double' : ''}">${pair.map(page => `<span class="page-art" data-rail-page="${page}"><canvas data-page="${page}" aria-hidden="true"></canvas></span>`).join('')}</span>
    <span>${spreadLabels[index]}</span>
  </button>`).join('');
}

function paint() {
  const paper = PAPERS[project.paper];
  const maxWidth = 900;
  const assets = { photos, stickers };
  let previewProject = project;
  if (stickerDrag) {
    const { source, target, original, draft } = stickerDrag;
    previewProject = { ...project, pages: project.pages.map((page, index) => {
      if (index !== source && index !== target) return page;
      const placed = page.stickers.filter(sticker => sticker !== original);
      if (index === target) placed.push(draft);
      return { ...page, stickers: placed };
    }) };
  }
  for (const canvas of document.querySelectorAll('canvas[data-page]')) {
    const thumbnail = canvas.closest('.rail-art');
    const width = Math.min(thumbnail ? 200 : maxWidth, Math.max(thumbnail ? 75 : 280, Math.round(canvas.clientWidth * devicePixelRatio)));
    const height = Math.round(width * 2 * paper.height / paper.width);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const index = Number(canvas.dataset.page);
    const card = canvas.closest('[data-select-page]');
    const overflow = drawPage(canvas.getContext('2d'), previewProject, index, width, height, paper, assets);
    canvas.classList.toggle('has-stickers', Boolean(card && project.pages[index].stickers.length));
    if (canvas.closest('.stage-pages')) {
      const areas = photoDragAreas(canvas.getContext('2d'), project, index, width, height, paper, photos);
      canvas.classList.toggle('can-pan', areas.some(area => Math.max(Math.abs(area.travelX), Math.abs(area.travelY)) > 0.5));
    }
    const warning = !thumbnail && $(`[data-text-page="${index}"] [data-overflow]`);
    if (warning) warning.hidden = !overflow;
  }
  const sheet = $('#sheet-canvas');
  if (sheet) {
    sheet.width = Math.min(1600, Math.max(640, Math.round(sheet.clientWidth * devicePixelRatio)));
    sheet.height = Math.ceil(sheet.width * paper.height / paper.width);
    drawSheet(sheet, project, paper, assets, showSafe);
  }
  const reverseCanvas = $('#reverse-canvas');
  if (reverseCanvas && project.reverse) {
    reverseCanvas.width = Math.min(1600, Math.max(640, Math.round(reverseCanvas.clientWidth * devicePixelRatio)));
    reverseCanvas.height = Math.ceil(reverseCanvas.width * paper.height / paper.width);
    drawReverse(reverseCanvas.getContext('2d'), project, reverseCanvas.width, reverseCanvas.height, paper, assets);
  }
  for (const canvas of document.querySelectorAll('canvas[data-photo-thumbnail]')) {
    drawPhotoThumbnail(canvas, project, selected, Number(canvas.dataset.photoThumbnail), paper, photos);
  }
}

function schedulePaint() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(paint);
}

async function updateAssets() {
  const version = ++paintVersion;
  const pages = project.pages.map(page => ({ ...page }));
  const reverse = project.reverse ? { ...project.reverse } : null;
  const assets = await Promise.allSettled([
    loadProjectFonts(reverse ? [...pages, reverse] : pages, project.typography),
    preparePhotos(pages, reverse ? [reverse] : []),
    prepareStickers(pages),
  ]);
  if (version !== paintVersion) return;
  if (assets[1].status === 'fulfilled') photos = assets[1].value;
  if (assets[2].status === 'fulfilled') stickers = assets[2].value;
  if (assets[0].status === 'rejected') {
    toast(`${assets[0].reason.message} Náhled může použít náhradní písmo.`);
  }
  if (assets[1].status === 'rejected') toast(assets[1].reason.message);
  if (assets[2].status === 'rejected') toast(assets[2].reason.message);
  schedulePaint();
}

function fontMarkup(key, label) {
  const { family, variant } = project.typography[key];
  const variants = FONT_BY_FAMILY.get(family)?.variants ?? [variant];
  return `<div class="font-control">
    <span class="field-label">${label}</span>
    <button class="font-pick" data-font-target="${key}" aria-label="${label}: ${escape(family)}">${icon('headline')} <span>${escape(family)}</span> ${icon('chevron', 13)}</button>
    ${variants.length > 1 ? `<select data-variant="${key}" aria-label="Řez písma: ${label}">${options(Object.fromEntries(variants.map(value => [value, variantLabel(value)])), variant)}</select>` : ''}
  </div>`;
}

function renderTypography() {
  $('#project-type').innerHTML = `
    ${fontMarkup('headlineFont', 'Písmo nadpisů')}
    ${fontMarkup('bodyFont', 'Písmo popisků a textů')}`;
}

function renderPresets() {
  const list = $('#project-presets');
  if (!list) return;
  list.innerHTML = FONT_PRESETS.map(preset => {
    const active = preset.headline.family === project.typography.headlineFont.family &&
      preset.body.family === project.typography.bodyFont.family;
    return `<button type="button" class="preset" data-preset="${preset.id}" aria-pressed="${active}" title="${escape(preset.description)}">
      <strong>${escape(preset.headline.family)}</strong><span>${escape(preset.body.family)}</span></button>`;
  }).join('');
}

function renderStickerControls(page) {
  const rows = page.stickers.map((sticker, index) => {
    const name = STICKERS[sticker.asset];
    return `<li class="sticker-row" data-sticker-index="${index}">
      <img src="${stickerUrl(sticker.asset)}" alt="${name}" title="${name}">
      <select aria-label="${name}: pozice" data-sticker-prop="position">${sticker.x === undefined
        ? options(stickerPositions, sticker.position)
        : `<option selected disabled>Vlastní</option>${options(stickerPositions)}`}</select>
      <select aria-label="${name}: velikost" data-sticker-prop="size">${options(stickerSizes, sticker.size)}</select>
      <button class="icon-button" data-remove-sticker aria-label="Odebrat nálepku: ${name}">${icon('close', 13)}</button></li>`;
  });
  return `<div class="inspector-block">
    <ui-button><button class="button subtle" id="open-stickers">${icon('sticker')} Přidat nálepku</button></ui-button>
    ${rows.length ? `<p class="hint">Nálepky můžeš táhnout přímo v náhledu.</p><ul class="sticker-list" aria-label="Nálepky na stránce">${rows.join('')}</ul>` : ''}
  </div>`;
}

function showStickerSet(index) {
  $('#sticker-sets').querySelectorAll('[data-sticker-set]').forEach((button, key) =>
    button.setAttribute('aria-pressed', String(key === index)));
  $('#sticker-grid').innerHTML = Object.entries(STICKER_SETS[index].stickers).map(([id, name]) =>
    `<button class="sticker-choice" data-sticker="${id}"><img src="${stickerUrl(id)}" alt=""><span>${name}</span></button>`).join('');
}

function renderProjectTextStyle() {
  const current = project.textStyle;
  const style = textStyle(current, true, '#ffffff');
  $('#project-text-style').innerHTML = `<div class="text-styles">
    ${iconChoices('Styl textu', 'effect', {
      auto: ['Automaticky', 'typeAuto'], plain: ['Bez efektu', 'typePlain'],
      outline: ['Obrys písma', 'typeOutline'], label: ['Podklad pod řádky', 'typeLabel'],
    }, current.effect)}
    <div class="text-colors">
      ${style.effect !== 'plain' ? `<label class="color-chip"><input type="color" value="${style.accent}" data-project-color="accent"> Barva efektu</label>` : ''}
      ${current.accent ? `<ui-button><button class="button subtle" data-reset-accent aria-label="Automatická barva efektu">Auto</button></ui-button>` : ''}
    </div>
  </div>`;
}

function backCoverShadeSlider() {
  return `<ui-field class="field project-slider back-cover-shade">
    <ui-slider id="back-cover-shade" min="0" max="100" step="1" default-value="${project.backCoverShade}">
      <div class="range-caption"><ui-field-label>Ztmavení zadní obálky</ui-field-label><ui-slider-value></ui-slider-value></div>
      <ui-slider-control><ui-slider-track><ui-slider-indicator></ui-slider-indicator><ui-slider-thumb></ui-slider-thumb></ui-slider-track></ui-slider-control>
    </ui-slider>
  </ui-field>`;
}

function renderInspector() {
  const dockMain = $('#dock-main');
  const page = project.pages[selected];
  const spread = spreadFor(project, selected);
  const spreadOwner = spread && spreadPhotoPage(spread);
  const covered = Boolean(spread && spreadOwner !== selected);
  const pair = spreadPair(selected);
  const canSpread = pair && spreadPhotoPage(pair) === selected;
  const sourcePhotos = pagePhotos(page);
  const crop = sourcePhotos[activePhoto] ?? page;
  const edge = page.photoEdge ?? (!spread && page.layout !== 'full');
  const gap = hasPhotoGap(page);
  const fillsPaper = (spread || page.layout === 'full') && !edge && (spread || sourcePhotos.length < 2 || !gap) &&
    (spread ? page.fit === 'cover' : sourcePhotos.every(image => image.fit === 'cover'));
  const canMove = direction => selected + direction >= 1 && selected + direction <= 6 &&
    !spread && !spreadFor(project, selected + direction);
  const photoControls = `<div class="dock-photo">
    <div class="dock-photo-actions">
    <div class="dock-photos-row">
    ${sourcePhotos.length ? `<div class="photo-tabs" role="group" aria-label="Náhledy fotek">
      ${(spread ? sourcePhotos.slice(0, 1) : sourcePhotos).map(({ photo }, index) => `<button class="photo-thumb" data-active-photo="${index}" title="${escape(photo.name ?? `Fotka ${index + 1}`)}" aria-label="Fotka ${index + 1}" aria-pressed="${activePhoto === index}">
        <canvas data-photo-thumbnail="${index}" width="144" height="128" aria-hidden="true"></canvas><span>${index + 1}</span></button>`).join('')}
    </div>` : ''}
    ${!spread && sourcePhotos.length < MAX_PAGE_PHOTOS ? `<ui-button><button class="upload ${page.photo ? 'add-more-photos' : ''}" id="add-page-photos" title="Přidat fotky na tuto stránku">${icon('plus')} <span class="${page.photo ? 'sr-only' : ''}">Přidat fotky na stránku</span></button></ui-button>` : ''}
    </div>
    ${page.photo ? `<div class="photo-tools">
      <label class="icon-button upload-icon" title="Vyměnit vybranou fotku">${icon('upload')}<span class="sr-only">Vyměnit vybranou fotku</span><input type="file" id="replace-photo" accept="image/*,.heic,.heif"></label>
      <ui-button><button class="icon-button" data-remove-photo aria-label="Odebrat vybranou fotku" title="Odebrat vybranou fotku">${icon('close')}</button></ui-button>
      <ui-button><button class="icon-button" data-reset-photo aria-label="Obnovit výřez" title="Obnovit výřez">${icon('reset')}</button></ui-button>
      ${canSpread ? `<ui-button><button class="icon-button choice-labeled" data-choice="spread" data-value="${!page.spread}" aria-pressed="${page.spread}">${icon('split')} ${selected === 0 ? 'Přes obě obálky' : 'Přes dvoustranu'}</button></ui-button>` : ''}
    </div>` : ''}
    </div>
    ${page.photo ? `<div class="photo-controls">
      ${spread && sourcePhotos.length > 1 ? '<p class="hint">Dvoustrana používá první fotku. Ostatní se zobrazí po vypnutí.</p>' : ''}
      ${iconChoices('Vybraná fotka', 'fit', { cover: ['Vyplnit výřez', 'crop'], contain: ['Celá fotka', 'contain'] }, crop.fit)}
      <div class="field">Okraje<div class="icon-group" role="group" aria-label="Okraje fotek">
        <ui-button><button class="icon-button" data-choice="photoEdge" data-value="${!edge}" aria-pressed="${edge}" aria-label="Okraj kolem fotek" title="Okraj kolem fotek">${icon('contain')}</button></ui-button>
        ${sourcePhotos.length > 1 && !spread ? `<ui-button><button class="icon-button" data-choice="photoGap" data-value="${!gap}" aria-pressed="${gap}" aria-label="Mezery mezi fotkami" title="Mezery mezi fotkami">${icon('split')}</button></ui-button>` : ''}
        ${sourcePhotos.length === 2 && !spread ? `<ui-button><button class="icon-button" data-choice="photoSideBySide" data-value="${!page.photoSideBySide}" aria-pressed="${Boolean(page.photoSideBySide)}" aria-label="Dvě fotky vedle sebe" title="Dvě fotky vedle sebe">${icon('columns')}</button></ui-button>` : ''}
        <ui-button><button class="icon-button" data-fill-paper aria-pressed="${Boolean(fillsPaper)}" aria-label="Vyplnit celý papír" title="Vyplnit celý papír">${icon('layoutFull')}</button></ui-button>
      </div></div>
      <label class="field">Přiblížení <input type="range" min="100" max="250" value="${crop.zoom}" data-crop="zoom"></label>
      ${selected === 7 ? backCoverShadeSlider() : ''}
    </div>` : '<p class="hint">Fotky můžeš přetáhnout přímo do náhledu.</p>'}
  </div>`;
  const pages = pagesOnDesk();
  dockMain.innerHTML = `
    <div class="dock-bar">
      <div class="dock-page-group" role="group" aria-label="Nastavení pro stránku">
        ${pages.length > 1 ? pages.map(index => `<button class="button subtle" data-dock-page="${index}" aria-pressed="${selected === index}">${PAGE_NAMES[index]}</button>`).join('') : `<strong>${PAGE_NAMES[selected]}</strong>`}
      </div>
      ${(selected > 0 && selected < 7) ? `<div class="reorder">
        <button class="icon-button" data-move="-1" aria-label="Posunout stránku dříve" ${canMove(-1) ? '' : 'disabled'}>${icon('up', 14)}</button>
        <button class="icon-button" data-move="1" aria-label="Posunout stránku později" ${canMove(1) ? '' : 'disabled'}>${icon('down', 14)}</button>
      </div>` : ''}
    </div>
    ${covered
      ? `<div class="dock-photo shared-photo">
          <p class="hint">Obě stránky mají společnou fotku.</p><button class="button subtle" data-edit-source>Upravit společnou fotku ${icon('arrow')}</button>
          ${selected === 7 ? backCoverShadeSlider() : ''}
        </div>`
      : photoControls}`;
  const shadeSlider = $('#back-cover-shade');
  if (shadeSlider) shadeSlider.format = { style: 'unit', unit: 'percent' };
  $('#dock-stickers-panel').innerHTML = renderStickerControls(page);
  renderTextEditor();
  schedulePaint();
}

function selectPage(index) {
  const previous = selected;
  selected = index;
  if (previous !== index) activePhoto = 0;
  if (view === 'edit' && !book.some(pair => pair.includes(previous) && pair.includes(index))) renderPreview();
  for (const card of document.querySelectorAll('[data-select-page]')) {
    card.setAttribute('aria-pressed', Number(card.dataset.selectPage) === index);
  }
  renderInspector();
  schedulePaint();
}

function changePage(prop, value, redrawInspector = false) {
  const page = project.pages[selected];
  page[prop] = value;
  if (prop === 'layout' && value === 'text') page.spread = false;
  markChanged();
  if (redrawInspector) {
    renderInspector();
  }
  if (prop === 'spread' || prop === 'layout') renderPreview();
  schedulePaint();
  if (prop === 'layout' || prop === 'spread') void updateAssets();
}

async function addPhoto(file, index, replaceIndex) {
  const page = project.pages[index];
  if (file.type && !file.type.startsWith('image/') && !isHeic(file)) { toast('Vyber soubor s fotografií.'); return false; }
  const original = file;
  pendingPhotos.set(page, original);
  try {
    file = await prepareImageFile(original);
    if (!project.pages.includes(page) || pendingPhotos.get(page) !== original) return false;
    const image = await decodePhoto(file);
    if (!project.pages.includes(page) || pendingPhotos.get(page) !== original) return false;
    const images = pagePhotos(page);
    if (replaceIndex === undefined && (images.length >= MAX_PAGE_PHOTOS || spreadFor(project, index))) return false;
    if (replaceIndex !== undefined && !images[replaceIndex]) return false;
    photos.set(file, image);
    if (page.layout === 'text') page.layout = 'photo';
    const crop = imageWithCrop(file);
    if (replaceIndex !== undefined) Object.assign(images[replaceIndex], crop);
    else if (!page.photo) Object.assign(page, crop);
    else page.extraPhotos.push(crop);
    markChanged();
    renderInspector();
    schedulePaint();
    void updateAssets();
    capture('photo_added');
    return true;
  } catch (error) {
    toast(error.message);
    return false;
  }
}

function openPagePicker(index) {
  pickerTarget = { project, index };
  $('#page-photo-picker').api.open();
}

async function addPhotosToPage(files, index) {
  const draft = project;
  const count = MAX_PAGE_PHOTOS - pagePhotos(project.pages[index]).length;
  if (spreadFor(project, index)) {
    toast('Vypni společnou fotku nebo ji vyměň v nastavení dvoustrany.');
    return;
  }
  for (const file of files.slice(0, count)) {
    if (draft !== project) return;
    await addPhoto(file, index);
  }
  if (files.length > count) toast(`Na stránku se vejdou nejvýš ${MAX_PAGE_PHOTOS} fotky.`);
}


const fontTypes = {
  Serif: ['Patkové', 'serif patkove patkovy'],
  'Sans Serif': ['Bezpatkové', 'sans bezpatkove bezpatkovy'],
  Display: ['Výrazné', 'display vyrazne retro dekorativni'],
  Handwriting: ['Rukopisné', 'handwriting rukopisne rukopis rucni'],
  Monospace: ['Psací stroj', 'monospace mono psaci stroj typewriter'],
};
const normalizeQuery = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\d]+/gu, ' ').trim();

function defaultVariant(font) {
  const preferred = fontTarget === 'headlineFont' && font.variants.includes('700') ? '700' : '400';
  return font.variants.includes(preferred) ? preferred : font.variants[0];
}

function queueFontSample(family, variant = defaultVariant(FONT_BY_FAMILY.get(family))) {
  const revision = ++fontSampleRevision;
  clearTimeout(fontSampleTimer);
  fontSampleTimer = setTimeout(async () => {
    const sample = $('#font-sample-text');
    const text = project.pages[selected][fontTarget === 'headlineFont' ? 'title' : 'body'].trim() || 'Příliš žluťoučký kůň';
    const snippet = Array.from(text.replace(/\s+/g, ' ')).slice(0, 65).join('');
    const font = { family, variant };
    try {
      await loadFont(font, snippet);
      if (revision !== fontSampleRevision || !$('#font-dialog').open) return;
      $('#font-sample-name').textContent = family;
      sample.textContent = snippet;
      sample.style.font = canvasFont(font, 24);
    } catch {
      if (revision === fontSampleRevision) $('#font-sample-name').textContent = `Náhled písma ${family} není dostupný`;
    }
  }, 140);
}

function renderFontList() {
  const query = normalizeQuery($('#font-search').value);
  const terms = query ? query.split(' ') : [];
  const category = $('#font-category').value;
  const onlyCzech = $('#font-czech').checked;
  const current = project.typography[fontTarget].family;
  const entries = [];
  for (const font of FONTS) {
    if ((category && font.category !== category) || (onlyCzech && !font.czech)) continue;
    const name = normalizeQuery(font.family);
    const words = `${name} ${fontTypes[font.category]?.[1] ?? ''}`.split(' ');
    if (!terms.every(term => words.some(word => word.startsWith(term)) || name.replaceAll(' ', '').includes(term))) continue;
    const pickIndex = PICKS.indexOf(font.family);
    const pick = pickIndex === -1 ? PICKS.length : pickIndex;
    const rank = query
      ? name === query ? -4 : name.startsWith(query) ? -3 : terms.every(term => name.includes(term)) ? -2 : -1
      : font.family === current ? -1 : pick;
    entries.push({ ...font, rank, pick });
  }
  entries.sort((a, b) => a.rank - b.rank || a.pick - b.pick || a.family.localeCompare(b.family, 'cs'));
  const limit = 12;
  const start = fontPage * limit;
  $('#font-count').textContent = entries.length ? `${start + 1}–${Math.min(start + limit, entries.length)} / ${entries.length} rodin` : 'Žádné odpovídající písmo.';
  $('#font-results').innerHTML = entries.slice(start, start + limit).map(font => `
    <button class="font-result" data-family="${escape(font.family)}" aria-pressed="${font.family === current}"><strong>${escape(font.family)}</strong>
      <small>${escape(fontTypes[font.category]?.[0] ?? font.category)}${font.czech ? ' · CS' : ''}</small></button>`).join('');
  $('#font-prev').disabled = fontPage === 0;
  $('#font-next').disabled = start + limit >= entries.length;
}

function startCanvasDrag(event) {
  draggedCard = undefined;
  const canvas = event.target.closest('[data-select-page] canvas');
  if (!canvas || !event.isPrimary || event.button !== 0) return;
  if (startStickerDrag(event, canvas) || !canvas.classList.contains('can-pan')) return;
  const bounds = canvas.getBoundingClientRect();
  const x = event.clientX - bounds.left;
  const y = event.clientY - bounds.top;
  const index = Number(canvas.dataset.page);
  const area = photoDragAreas(canvas.getContext('2d'), project, index, bounds.width, bounds.height, PAPERS[project.paper], photos)
    .find(({ box }) => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h);
  if (!area || Math.max(Math.abs(area.travelX), Math.abs(area.travelY)) < 0.5) return;
  photoDrag = {
    ...area, canvas, x: event.clientX, y: event.clientY,
    panX: area.crop.panX, panY: area.crop.panY, pointer: event.pointerId, moved: false,
  };
  canvas.setPointerCapture(event.pointerId);
}

function startStickerDrag(event, canvas) {
  const source = Number(canvas.dataset.page);
  const page = project.pages[source];
  if (!page.stickers.length) return false;
  const paper = PAPERS[project.paper];
  const bounds = canvas.getBoundingClientRect();
  const x = (event.clientX - bounds.left) * canvas.width / bounds.width;
  const y = (event.clientY - bounds.top) * canvas.height / bounds.height;
  const margin = SAFE_MM * canvas.width / (paper.width / 4);
  for (const original of page.stickers.toReversed()) {
    const image = stickers.get(original.asset);
    if (!image) continue;
    const box = stickerBox(original, image, canvas.width, canvas.height, margin);
    if (x < box.x || x > box.x + box.w || y < box.y || y > box.y + box.h) continue;
    const grabX = (x - box.x) / box.w;
    const grabY = (y - box.y) / box.h;
    let destination = canvas;
    const clamp = value => Math.max(0, Math.min(1, value));
    stopStickerDrag?.();
    stopStickerDrag = bindDrag(canvas, event, {
      threshold: 4,
      cancelOnEscape: true,
      onStart: () => { canvas.classList.add('panning'); },
      onMove: ({ x, y }) => {
        destination = document.elementFromPoint(x, y)?.closest('#preview [data-select-page] canvas') ?? destination;
        const bounds = destination.getBoundingClientRect();
        const { width, height } = destination;
        const { w, h } = stickerBox(original, image, width, height, 0);
        const left = (x - bounds.left) * width / bounds.width - grabX * w;
        const top = (y - bounds.top) * height / bounds.height - grabY * h;
        stickerDrag = {
          source, target: Number(destination.dataset.page), original,
          draft: { ...original, x: clamp(left / (width - w)), y: clamp(top / (height - h)) },
        };
        schedulePaint();
      },
      onEnd: (_event, canceled) => {
        const placement = stickerDrag;
        stickerDrag = undefined;
        stopStickerDrag = undefined;
        canvas.classList.remove('panning');
        if (!placement) return;
        schedulePaint();
        const index = page.stickers.indexOf(original);
        if (canceled || project.pages[source] !== page || index < 0) return;
        page.stickers.splice(index, 1);
        project.pages[placement.target].stickers.push(placement.draft);
        markChanged();
        selectPage(placement.target);
      },
    });
    return true;
  }
  return false;
}

function movePhotoDrag(event) {
  if (photoDrag?.pointer !== event.pointerId) return;
  const drag = photoDrag;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 4) return;
  drag.moved = true;
  drag.canvas.classList.add('panning');
  const pan = (start, delta, travel) => Math.abs(travel) < 0.5 ? start : Math.max(-100, Math.min(100, start + 200 * delta / travel));
  drag.crop.panX = pan(drag.panX, dx, drag.travelX);
  drag.crop.panY = pan(drag.panY, dy, drag.travelY);
  schedulePaint();
}

function finishPhotoDrag(event) {
  if (photoDrag?.pointer !== event.pointerId) return;
  const { crop, canvas, moved } = photoDrag;
  photoDrag = undefined;
  canvas.classList.remove('panning');
  if (!moved) return;
  draggedCard = canvas.closest('[data-select-page]');
  const index = pagePhotos(project.pages[selected]).indexOf(crop);
  if (index >= 0 && index !== activePhoto) {
    activePhoto = index;
    renderInspector();
  }
  markChanged();
}

function chooseSpread(index) {
  const redraw = view !== 'edit';
  view = 'edit';
  selectPage(index);
  if (redraw) renderPreview();
}

function bindFileDrop(container, selector) {
  container.addEventListener('dragover', event => {
    const card = event.target.closest(selector);
    if (!card || !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    const highlighted = container.querySelector('.drop-target');
    if (highlighted === card) return;
    highlighted?.classList.remove('drop-target');
    card.classList.add('drop-target');
  });
  container.addEventListener('dragleave', event => {
    const card = event.target.closest(selector);
    if (card && !card.contains(event.relatedTarget)) card.classList.remove('drop-target');
  });
  container.addEventListener('drop', event => {
    const card = event.target.closest(selector);
    if (!card || !event.dataTransfer.files.length) return;
    event.preventDefault();
    card.classList.remove('drop-target');
    const target = Number(card.dataset.selectPage ?? card.dataset.railPage);
    if (card.dataset.railPage !== undefined) chooseSpread(target);
    else selectPage(target);
    void addPhotosToPage([...event.dataTransfer.files], target);
  });
}

function applyTemplate(template, files = [], dimensions = []) {
  const next = newProject(template, project.paper);
  if (files.length) placeYearPhotos(next, files, dimensions, PAPERS[next.paper]);
  replaceProject(next, files.length > 0);
}

function replaceProject(next, hasContent, saveNow = false) {
  project = next;
  photos = new Map();
  stickers = new Map();
  view = 'edit';
  activePhoto = 0;
  bookIndex = 0;
  showSafe = false;
  photoDrag = undefined;
  reverseDrag = undefined;
  draggedCard = undefined;
  pickerTarget = undefined;
  $('#dock-main').replaceChildren();
  $('#dock-stickers').open = false;
  markChanged();
  dirty = hasContent;
  syncProjectFields();
  selectPage(0);
  renderPreview();
  if (saveNow) persist();
  void updateAssets();
}

function confirmReplace() {
  if (!dirty) return Promise.resolve(true);
  const dialog = $('#replace-dialog');
  dialog.returnValue = 'cancel';
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'apply'), { once: true });
    dialog.showModal();
  });
}

function confirmReverseRemove() {
  const dialog = $('#reverse-remove-dialog');
  dialog.returnValue = 'cancel';
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true });
    dialog.showModal();
  });
}

function renderReverseEditor() {
  const panel = $('#reverse-editor');
  const reverse = project.reverse;
  if (!reverse) {
    panel.innerHTML = `<p>Zatím vypnutá. Přidá jednu fotku přes celou stránku na šířku s nadpisem a popiskem jako na stránkách zinu.</p>
      <ui-button><button class="button primary" id="enable-reverse">${icon('plus')} Přidat druhou stranu</button></ui-button>`;
    return;
  }
  panel.innerHTML = `
    <div class="reverse-photo-row">
      <label class="button subtle bulk-upload">${icon('upload')} ${reverse.photo ? 'Vyměnit fotku' : 'Vybrat fotku'}<input type="file" id="reverse-photo" accept="image/*,.heic,.heif"></label>
      ${reverse.photo ? `<ui-button><button class="button subtle" id="remove-reverse-photo">${icon('close')} Odebrat fotku</button></ui-button>` : ''}
    </div>
    <canvas id="reverse-preview" class="reverse-preview" role="img" aria-label="Náhled druhé strany"></canvas>
    <p class="hint warning" data-reverse-overflow hidden>Část textu se nevejde. Zkrať ho nebo zmenši písmo.</p>
    ${reverse.photo ? `
      ${iconChoices('Fotka', 'fit', { cover: ['Vyplnit stránku', 'crop'], contain: ['Celá fotka', 'contain'] }, reverse.fit)}
      <label class="field">Přiblížení <input type="range" min="100" max="250" value="${reverse.zoom}" data-reverse-crop="zoom"></label>
      <div class="reverse-photo-row">
        <ui-button><button class="icon-button" id="reset-reverse-crop" aria-label="Obnovit výřez" title="Obnovit výřez">${icon('reset')}</button></ui-button>
        <p class="hint">Výřez posuneš tažením fotky v náhledu.</p>
      </div>` : '<p class="hint">Zatím bez fotky — vytiskne se jen pozadí a text.</p>'}
    <ui-field class="field"><ui-field-label>Nadpis</ui-field-label><ui-textarea data-reverse-text="title" default-value="${escape(reverse.title)}"><textarea rows="2" maxlength="160" placeholder="Nadpis"></textarea></ui-textarea></ui-field>
    <ui-field class="field"><ui-field-label>Popisek</ui-field-label><ui-textarea data-reverse-text="body" default-value="${escape(reverse.body)}"><textarea rows="3" maxlength="1600" placeholder="Popisek"></textarea></ui-textarea></ui-field>
    <div class="text-row">
      ${textSizeChoices('titleSize', 'Velikost', reverse.titleSize, 'nadpisu')}
      ${textSizeChoices('bodySize', 'Velikost', reverse.bodySize, 'popisku')}
    </div>
    ${iconChoices('Zarovnání', 'alignment', { left: ['Vlevo', 'leftAlign'], center: ['Na střed', 'centerAlign'], right: ['Vpravo', 'rightAlign'] }, reverse.alignment)}
    ${iconChoices('Umístění textu', 'titlePosition', { top: ['Nahoře', 'top'], middle: ['Uprostřed', 'middle'], bottom: ['Dole', 'bottom'] }, reverse.titlePosition)}
    <div class="text-row">
      ${colorChoices('titleColor', 'Barva', reverse.titleColor, 'title', '#ffffff', 'Barva nadpisu')}
      ${colorChoices('captionColor', 'Barva', reverse.captionColor, 'caption', '#ffffff', 'Barva popisku')}
    </div>
    <ui-button><button class="button subtle" id="remove-reverse">${icon('close')} Odebrat druhou stranu</button></ui-button>`;
  scheduleReversePaint();
}

function paintReversePreview() {
  const canvas = $('#reverse-preview');
  if (!canvas || !project.reverse) return;
  const paper = PAPERS[project.paper];
  const width = Math.min(1200, Math.max(280, Math.round(canvas.clientWidth * devicePixelRatio)));
  const height = Math.round(width * paper.height / paper.width);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const overflow = drawReverse(canvas.getContext('2d'), project, width, height, paper, { photos });
  const area = reverseDragAreas(project, width, height, photos)[0];
  canvas.classList.toggle('can-pan', Boolean(area && Math.max(Math.abs(area.travelX), Math.abs(area.travelY)) > 0.5));
  const warning = $('[data-reverse-overflow]');
  if (warning) warning.hidden = !overflow;
}

function scheduleReversePaint() {
  cancelAnimationFrame(reverseFrame);
  reverseFrame = requestAnimationFrame(paintReversePreview);
}

async function exportPdf(test) {
  if (exportInProgress) return;
  exportInProgress = true;
  const button = $(test ? '#test-pdf' : '#export');
  const testStatus = $('#test-status');
  if (test) testStatus.textContent = '';
  if (test) button.disabled = true;
  const snapshot = structuredClone(project);
  try {
    const { makePdf } = await import('./pdf.js');
    const blob = await makePdf(snapshot, PAPERS[snapshot.paper], test);
    const url = URL.createObjectURL(blob);
    const slug = snapshot.name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = test ? `zin-test-skladu-${snapshot.paper}.pdf` : `${slug || 'muj-zin'}.pdf`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    if (!test) capture('pdf_exported');
    if (test) testStatus.textContent = 'Test je připravený. Po vytištění přeměř kontrolní úsečku: musí mít 50 mm.';
    else toast('PDF je připravené. Tiskni na 100 %.');
  } catch (error) {
    const message = error.message || 'PDF se nepodařilo vytvořit.';
    if (test) testStatus.textContent = message;
    else toast(message);
  } finally {
    if (test) button.disabled = false;
    exportInProgress = false;
  }
}

function wireEvents() {
  const showStart = setupOnboarding(async (template, files, dimensions) => {
    if (!await confirmReplace()) return false;
    applyTemplate(template, files, dimensions);
    $('#project-dialog').close();
    return true;
  });
  showStart(false);
  $('#open-landing').addEventListener('click', () => showStart(true));
  $('#new-project').addEventListener('click', async () => {
    if (!await confirmReplace()) return;
    applyTemplate();
    $('#project-dialog').close();
  });
  const reset = $('#reset-dialog');
  reset.addEventListener('openchange', ({ detail }) => {
    if (detail.value || detail.returnValue !== 'confirm') return;
    replaceProject(newProject(), false, true);
    toast('Zin je prázdný.');
  });
  $('#name-zin').addEventListener('click', startRename);
  const nameInput = $('#zin-name-edit');
  nameInput.addEventListener('blur', () => finishRename(true));
  nameInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); finishRename(true); }
    else if (event.key === 'Escape') { event.preventDefault(); finishRename(false); }
  });
  $('#paper').addEventListener('valuechange', ({ detail }) => {
    if (!detail.value || detail.value === project.paper) return;
    project.paper = detail.value;
    renderPreview();
    markChanged();
    scheduleReversePaint();
  });
  const border = $('#photo-border');
  border.format = { style: 'unit', unit: 'millimeter', maximumFractionDigits: 1 };
  border.addEventListener('valuechange', ({ detail }) => {
    project.photoBorderMm = detail.value;
    markChanged();
    schedulePaint();
  });
  const gap = $('#title-gap');
  gap.format = { style: 'unit', unit: 'millimeter' };
  gap.addEventListener('valuechange', ({ detail }) => {
    setTypography(project, 'titleGap', detail.value);
    markChanged();
    schedulePaint();
  });
  const textSettings = $('#project-text-style');
  textSettings.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { choice, value } = button.dataset;
    let refocus;
    if (choice === 'effect') {
      project.textStyle.effect = value;
      refocus = `[data-choice="${choice}"][data-value="${value}"]`;
    } else if (button.hasAttribute('data-reset-accent')) {
      project.textStyle.accent = null;
      refocus = '[data-project-color=accent]';
    } else return;
    markChanged();
    renderProjectTextStyle();
    textSettings.querySelector(refocus)?.focus({ preventScroll: true });
    schedulePaint();
  });
  textSettings.addEventListener('input', ({ target }) => {
    if (!target.dataset.projectColor) return;
    project.textStyle[target.dataset.projectColor] = target.value;
    markChanged();
    schedulePaint();
  });
  textSettings.addEventListener('change', ({ target }) => {
    const key = target.dataset.projectColor;
    if (!key) return;
    renderProjectTextStyle();
    textSettings.querySelector(`[data-project-color="${key}"]`)?.focus({ preventScroll: true });
  });
  $('#view-mode').addEventListener('valuechange', ({ detail }) => {
    if (!detail.value || detail.value === view) return;
    view = detail.value;
    if (view === 'book') bookIndex = book.findIndex(pages => pages.includes(selected));
    renderPreview();
  });
  $('#preview').addEventListener('click', event => {
    const pageButton = event.target.closest('[data-select-page]');
    const step = event.target.closest('[data-book-step]');
    if (pageButton) {
      if (pageButton !== draggedCard || event.detail === 0) {
        selectPage(Number(pageButton.dataset.selectPage));
      }
      draggedCard = undefined;
    }
    if (step) {
      bookIndex += Number(step.dataset.bookStep);
      renderPreview();
      $(`[data-book-step="${step.dataset.bookStep}"]:not(:disabled)`)?.focus();
    }
  });
  $('#page-rail').addEventListener('click', event => {
    const button = event.target.closest('[data-spread-step]');
    if (!button) return;
    const page = event.target.closest('[data-rail-page]');
    chooseSpread(page ? Number(page.dataset.railPage) : book[Number(button.dataset.spreadStep)][0]);
  });
  $('#preview').addEventListener('change', event => {
    if (event.target.id === 'safe-preview') {
      showSafe = event.target.checked;
      schedulePaint();
    }
  });
  const preview = $('#preview');
  preview.addEventListener('pointerdown', startCanvasDrag);
  preview.addEventListener('pointermove', movePhotoDrag);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) preview.addEventListener(type, finishPhotoDrag);
  bindFileDrop(preview, '[data-select-page]');
  bindFileDrop($('#page-rail'), '[data-rail-page]');
  window.addEventListener('dragover', event => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  });
  window.addEventListener('drop', event => {
    if (event.dataTransfer.files.length) event.preventDefault();
  });
  $('#export-template').addEventListener('click', () => {
    const template = createTemplate(project.name.trim() || 'Můj zin', project);
    const slug = template.name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `zin-sablona-${slug || 'zin'}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 20_000);
    toast('Šablona je stažená.');
  });
  $('#import-template').addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || !Array.isArray(data.pages) || !data.pages.length || data.pages.some(page => !page || typeof page.layout !== 'string')) {
        throw new Error('Soubor neobsahuje šablonu zinu.');
      }
      const template = {
        id: crypto.randomUUID(),
        name: String(data.name || 'Importovaná šablona').slice(0, 45),
        title: String(data.title || data.name || 'Importovaná šablona').slice(0, 60),
        tag: 'VLASTNÍ', glyph: '✦',
        theme: data.theme ?? 'paper',
        typography: data.typography,
        textStyle: data.textStyle,
        photoBorderMm: data.photoBorderMm,
        backCoverShade: data.backCoverShade,
        reverse: data.reverse && typeof data.reverse === 'object' ? { ...data.reverse, photo: null, extraPhotos: [] } : null,
        pages: data.pages.slice(0, 8).map(({ photo, extraPhotos, ...page }) => ({ ...page, photo: null, extraPhotos: [] })),
      };
      customTemplates.push(template);
      renderTemplates();
      persist();
      toast(`Šablona „${template.name}“ naimportována.`);
    } catch (error) {
      toast(error.message || 'Šablonu se nepodařilo načíst.');
    }
  });
  $('#templates').addEventListener('click', async event => {
    const button = event.target.closest('[data-template]');
    if (!button) return;
    const template = customTemplates.find(entry => entry.id === button.dataset.template);
    if (template && await confirmReplace()) {
      applyTemplate(template);
      $('#project-dialog').close();
    }
  });
  $('#save-template').addEventListener('click', () => {
    $('#template-name').value = '';
    $('#template-dialog').showModal();
  });
  $('#template-form').addEventListener('submit', event => {
    event.preventDefault();
    const name = $('#template-name').value.trim();
    if (!name) return;
    customTemplates.push(createTemplate(name, project));
    $('#template-dialog').close();
    renderTemplates();
    markChanged();
    toast(`Šablona „${name}“ uložena.`);
  });
  $('#text-editor').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { choice, value, captionPhoto } = button.dataset;
    if (captionPhoto !== undefined) {
      activePhoto = Number(captionPhoto);
      renderInspector();
      $(`[data-caption-photo="${captionPhoto}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (button.dataset.theme) {
      project.pages[selected].theme = button.dataset.theme;
      changePage('backgroundColor', null);
      $('#text-editor [data-page-color="backgroundColor"]').value = pageBackground(project.pages[selected]);
      syncPageSwatches();
      return;
    }
    if (button.dataset.autoColor) {
      const key = button.dataset.autoColor === 'caption' ? 'captionColor' : 'titleColor';
      changePage(key, null);
      button.setAttribute('aria-pressed', 'true');
      return;
    }
    if (!choice) return;
    if (choice === 'captionPosition') {
      textEditorPage.caption.captionPosition = value;
      markChanged();
      schedulePaint();
    } else changePage(choice, choice.endsWith('Size') ? Number(value) : value);
    for (const option of button.closest('.icon-group').querySelectorAll('[data-choice]')) {
      option.setAttribute('aria-pressed', String(option === button));
    }
  });
  $('#text-editor').addEventListener('input', ({ target }) => {
    const key = target.dataset.pageColor;
    if (!key) return;
    changePage(key, target.value);
    if (key === 'backgroundColor') syncPageSwatches();
    if (key === 'titleColor' || key === 'captionColor') {
      $(`[data-auto-color="${key === 'titleColor' ? 'title' : 'caption'}"]`)?.setAttribute('aria-pressed', 'false');
    }
  });
  $('#text-editor').addEventListener('valuechange', ({ target, detail }) => {
    if (!target.matches('ui-textarea[data-text-prop]')) return;
    const key = target.dataset.textProp;
    const source = key === 'body' ? textEditorPage.caption : textEditorPage.page;
    source[key] = detail.value;
    markChanged();
    schedulePaint();
    void updateAssets();
  }, { capture: true });
  const dock = $('#page-controls');
  dock.addEventListener('valuechange', ({ target, detail }) => {
    if (target.id !== 'back-cover-shade') return;
    project.backCoverShade = detail.value;
    markChanged();
    schedulePaint();
  }, { capture: true });
  const picker = $('#page-photo-picker');
  picker.addEventListener('valuechange', ({ detail }) => {
    if (!detail.added?.length) return;
    const target = pickerTarget;
    pickerTarget = undefined;
    queueMicrotask(() => picker.api.clear());
    if (target?.project === project) void addPhotosToPage(detail.added, target.index);
  });
  picker.addEventListener('reject', () => toast('Vyber soubor s fotografií.'));
  dock.addEventListener('action', ({ target }) => {
    if (target.querySelector('#add-page-photos')) openPagePicker(selected);
  }, { capture: true });
  dock.addEventListener('input', ({ target }) => {
    if (target.dataset.crop) {
      const crop = pagePhotos(project.pages[selected])[activePhoto];
      if (!crop) return;
      crop[target.dataset.crop] = Number(target.value);
      markChanged();
      schedulePaint();
    }
  });
  dock.addEventListener('change', ({ target }) => {
    if (target.id === 'replace-photo' && target.files[0]) {
      const file = target.files[0];
      target.value = '';
      void addPhoto(file, selected, activePhoto);
    }
  });
  dock.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.dockPage !== undefined) {
      selectPage(Number(button.dataset.dockPage));
      $(`[data-dock-page="${button.dataset.dockPage}"]`)?.focus();
      return;
    }
    const page = project.pages[selected];
    if (button.dataset.activePhoto !== undefined) {
      activePhoto = Number(button.dataset.activePhoto);
      renderInspector();
      $(`[data-active-photo="${activePhoto}"]`)?.focus();
    }
    if (button.dataset.choice) {
      const { choice, value } = button.dataset;
      const toggle = ['spread', 'photoEdge', 'photoGap', 'photoSideBySide'].includes(choice);
      if (choice === 'fit') {
        pagePhotos(page)[activePhoto].fit = value;
        markChanged();
        schedulePaint();
        renderInspector();
        $(`[data-choice="fit"][data-value="${value}"]`)?.focus();
        return;
      } else {
        if (choice === 'spread') activePhoto = 0;
        changePage(choice, toggle ? value === 'true' : value, true);
        const selector = toggle ? `[data-choice="${choice}"]` : `[data-choice="${choice}"][data-value="${value}"]`;
        $(selector)?.focus({ preventScroll: true });
      }
    }
    if (button.hasAttribute('data-fill-paper')) {
      if (!spreadFor(project, selected)) page.layout = 'full';
      page.photoEdge = false;
      page.photoGap = false;
      for (const image of pagePhotos(page)) image.fit = 'cover';
      markChanged();
      renderInspector();
      $('[data-fill-paper]')?.focus();
      schedulePaint();
    }
    if (button.hasAttribute('data-remove-photo')) {
      pendingPhotos.delete(page);
      if (activePhoto === 0) {
        const next = page.extraPhotos.shift();
        page.body = next?.body ?? '';
        page.captionPosition = next?.captionPosition ?? 'auto';
        Object.assign(page, next ?? imageWithCrop(null), { spread: false });
      } else page.extraPhotos.splice(activePhoto - 1, 1);
      activePhoto = Math.max(0, Math.min(activePhoto, pagePhotos(page).length - 1));
      markChanged();
      renderInspector();
      renderPreview();
      void updateAssets();
    }
    if (button.hasAttribute('data-reset-photo')) {
      Object.assign(pagePhotos(page)[activePhoto], { panX: 0, panY: 0, zoom: 100 });
      markChanged();
      renderInspector();
      $('[data-reset-photo]')?.focus();
      schedulePaint();
    }
    if (button.hasAttribute('data-edit-source')) selectPage(spreadPhotoPage(spreadFor(project, selected)));
    if (button.dataset.move) {
      const next = selected + Number(button.dataset.move);
      [project.pages[next], project.pages[selected]] = [project.pages[selected], project.pages[next]];
      markChanged();
      selectPage(next);
    }
  });
  const stickerPanel = $('#dock-stickers-panel');
  stickerPanel.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button?.id === 'open-stickers') {
      $('#sticker-dialog').showModal();
    } else if (button?.hasAttribute('data-remove-sticker')) {
      project.pages[selected].stickers.splice(Number(button.closest('[data-sticker-index]').dataset.stickerIndex), 1);
      markChanged();
      renderInspector();
      $('#open-stickers').focus();
    }
  });
  stickerPanel.addEventListener('change', ({ target }) => {
    const prop = target.dataset.stickerProp;
    if (!prop) return;
    const sticker = project.pages[selected].stickers[Number(target.closest('[data-sticker-index]').dataset.stickerIndex)];
    sticker[prop] = target.value;
    if (prop === 'position') {
      delete sticker.x;
      delete sticker.y;
      target.querySelector('option:disabled')?.remove();
    }
    markChanged();
    schedulePaint();
  });
  $('#sticker-sets').innerHTML = STICKER_SETS.map((set, index) =>
    `<button type="button" class="button subtle" data-sticker-set="${index}">${set.name}</button>`).join('');
  showStickerSet(0);
  $('#sticker-sets').addEventListener('click', event => {
    const button = event.target.closest('[data-sticker-set]');
    if (button) showStickerSet(Number(button.dataset.stickerSet));
  });
  $('#sticker-grid').addEventListener('click', event => {
    const button = event.target.closest('[data-sticker]');
    if (!button) return;
    const list = project.pages[selected].stickers;
    const positions = Object.keys(stickerPositions);
    const position = positions.find(position => !list.some(sticker => sticker.position === position)) ?? 'top-right';
    list.push({ asset: button.dataset.sticker, position, size: 'small' });
    $('#sticker-dialog').close();
    renderInspector();
    $('.sticker-fab-button').focus();
    markChanged();
    void updateAssets();
  });
  const reverseEditor = $('#reverse-editor');
  reverseEditor.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.id === 'enable-reverse') {
      project.reverse = defaultReverse();
      markChanged();
      renderReverseEditor();
      schedulePaint();
      return;
    }
    const reverse = project.reverse;
    if (!reverse) return;
    if (button.id === 'remove-reverse-photo') {
      Object.assign(reverse, imageWithCrop(null));
      markChanged();
      renderReverseEditor();
      void updateAssets();
      schedulePaint();
      return;
    }
    if (button.id === 'reset-reverse-crop') {
      Object.assign(reverse, { panX: 0, panY: 0, zoom: 100 });
      markChanged();
      renderReverseEditor();
      return;
    }
    if (button.id === 'remove-reverse') {
      if ((reverse.photo || reverse.title.trim() || reverse.body.trim()) && !await confirmReverseRemove()) return;
      project.reverse = null;
      reverseDrag = undefined;
      markChanged();
      renderReverseEditor();
      void updateAssets();
      schedulePaint();
      return;
    }
    if (button.dataset.autoColor) {
      reverse[button.dataset.autoColor === 'caption' ? 'captionColor' : 'titleColor'] = null;
      markChanged();
      button.setAttribute('aria-pressed', 'true');
      scheduleReversePaint();
      schedulePaint();
      return;
    }
    const { choice, value } = button.dataset;
    if (!choice) return;
    reverse[choice] = choice.endsWith('Size') ? Number(value) : value;
    markChanged();
    for (const option of button.closest('.icon-group').querySelectorAll('[data-choice]')) {
      option.setAttribute('aria-pressed', String(option === button));
    }
    scheduleReversePaint();
    schedulePaint();
  });
  reverseEditor.addEventListener('input', ({ target }) => {
    const reverse = project.reverse;
    if (!reverse) return;
    if (target.dataset.reverseCrop === 'zoom') {
      reverse.zoom = Number(target.value);
      markChanged();
      scheduleReversePaint();
      return;
    }
    const key = target.dataset.pageColor;
    if (!key) return;
    reverse[key] = target.value;
    markChanged();
    reverseEditor.querySelector(`[data-auto-color="${key === 'captionColor' ? 'caption' : 'title'}"]`)?.setAttribute('aria-pressed', 'false');
    scheduleReversePaint();
    schedulePaint();
  });
  reverseEditor.addEventListener('change', async ({ target }) => {
    if (target.id !== 'reverse-photo' || !target.files[0]) return;
    const file = target.files[0];
    target.value = '';
    const reverse = project.reverse;
    if (!reverse) return;
    if (file.type && !file.type.startsWith('image/') && !isHeic(file)) { toast('Vyber soubor s fotografií.'); return; }
    try {
      const prepared = await prepareImageFile(file);
      const image = await decodePhoto(prepared);
      if (project.reverse !== reverse) return;
      Object.assign(reverse, imageWithCrop(prepared));
      photos.set(prepared, image);
      markChanged();
      renderReverseEditor();
      void updateAssets();
      schedulePaint();
    } catch (error) {
      toast(error.message);
    }
  });
  reverseEditor.addEventListener('valuechange', ({ target, detail }) => {
    if (!target.matches('ui-textarea[data-reverse-text]') || !project.reverse) return;
    project.reverse[target.dataset.reverseText] = detail.value;
    markChanged();
    scheduleReversePaint();
    schedulePaint();
  }, { capture: true });
  reverseEditor.addEventListener('pointerdown', event => {
    const canvas = event.target.closest('#reverse-preview');
    if (!canvas || !project.reverse?.photo || !event.isPrimary || event.button !== 0) return;
    const area = reverseDragAreas(project, canvas.width, canvas.height, photos)[0];
    if (!area || Math.max(Math.abs(area.travelX), Math.abs(area.travelY)) < 0.5) return;
    reverseDrag = { canvas, area, x: event.clientX, y: event.clientY, panX: area.crop.panX, panY: area.crop.panY, pointer: event.pointerId, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  reverseEditor.addEventListener('pointermove', event => {
    if (reverseDrag?.pointer !== event.pointerId) return;
    const drag = reverseDrag;
    const bounds = drag.canvas.getBoundingClientRect();
    const dx = (event.clientX - drag.x) * drag.canvas.width / bounds.width;
    const dy = (event.clientY - drag.y) * drag.canvas.height / bounds.height;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    drag.canvas.classList.add('panning');
    const pan = (start, delta, travel) => Math.abs(travel) < 0.5 ? start : Math.max(-100, Math.min(100, start + 200 * delta / travel));
    drag.area.crop.panX = pan(drag.panX, dx, drag.travelX);
    drag.area.crop.panY = pan(drag.panY, dy, drag.travelY);
    scheduleReversePaint();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) reverseEditor.addEventListener(type, event => {
    if (reverseDrag?.pointer !== event.pointerId) return;
    const { canvas, moved } = reverseDrag;
    reverseDrag = undefined;
    canvas.classList.remove('panning');
    if (moved) markChanged();
  });
  $('#open-type').addEventListener('click', () => {
    renderTypography();
    $('#type-dialog').showModal();
  });
  $('#project-settings').addEventListener('click', event => {
    const presetButton = event.target.closest('[data-preset]');
    if (!presetButton) return;
    const preset = FONT_PRESETS.find(item => item.id === presetButton.dataset.preset);
    if (!preset) return;
    setTypography(project, 'headlineFont', { ...preset.headline });
    setTypography(project, 'bodyFont', { ...preset.body });
    markChanged();
    renderPresets();
    renderTypography();
    $(`#project-presets [data-preset="${preset.id}"]`)?.focus();
    void updateAssets();
  });
  $('#project-type').addEventListener('click', event => {
    const button = event.target.closest('[data-font-target]');
    if (!button) return;
    fontTarget = button.dataset.fontTarget;
    fontPage = 0;
    $('#font-search').value = '';
    renderFontList();
    $('#font-dialog').showModal();
    const { family, variant } = project.typography[fontTarget];
    queueFontSample(family, variant);
  });
  $('#project-type').addEventListener('change', ({ target }) => {
    if (!target.dataset.variant) return;
    const key = target.dataset.variant;
    setTypography(project, key, { ...project.typography[key], variant: target.value });
    markChanged();
    void updateAssets();
  });
  function resetFontList() {
    fontPage = 0;
    renderFontList();
    const first = $('#font-results [data-family]');
    if (first) queueFontSample(first.dataset.family);
    else {
      ++fontSampleRevision;
      clearTimeout(fontSampleTimer);
      $('#font-sample-name').textContent = '';
      $('#font-sample-text').textContent = '';
    }
  }
  $('#font-search').addEventListener('input', resetFontList);
  $('#font-category').addEventListener('change', resetFontList);
  $('#font-czech').addEventListener('change', resetFontList);
  $('#font-search').addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      $('#font-results [data-family]')?.click();
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      $('#font-results [data-family]')?.focus();
    }
  });
  $('#font-prev').addEventListener('click', () => { fontPage--; renderFontList(); });
  $('#font-next').addEventListener('click', () => { fontPage++; renderFontList(); });
  for (const type of ['pointerover', 'focusin']) {
    $('#font-results').addEventListener(type, event => {
      const button = event.target.closest('[data-family]');
      if (button && !button.contains(event.relatedTarget)) queueFontSample(button.dataset.family);
    });
  }
  $('#font-results').addEventListener('click', event => {
    const button = event.target.closest('[data-family]');
    if (!button) return;
    const font = FONT_BY_FAMILY.get(button.dataset.family);
    const { family } = font;
    const variant = defaultVariant(font);
    $('#font-dialog').close();
    setTypography(project, fontTarget, { family, variant });
    renderTypography();
    markChanged();
    void updateAssets();
    $(`[data-font-target="${fontTarget}"]`)?.focus();
  });
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
  $('#project-button').addEventListener('action', () => $('#project-dialog').showModal());
  $('#open-guide').addEventListener('click', () => $('#guide').showModal());
  $('#open-reverse').addEventListener('click', () => {
    renderReverseEditor();
    $('#reverse-dialog').showModal();
  });
  $('#export-button').addEventListener('action', event => event.detail.waitUntil(exportPdf(false)));
  $('#test-pdf').addEventListener('click', () => void exportPdf(true));
  new ResizeObserver(schedulePaint).observe($('#preview'));
  window.addEventListener('pagehide', () => { if (storageTimer) persist(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && storageTimer) persist();
  });
}

try {
  const saved = await restore();
  if (saved?.project?.pages?.length === 8) {
    project = normalizeProject(saved.project);
    customTemplates = saved.templates ?? [];
    dirty = true;
  }
} catch {
  $('#save-status').textContent = 'Místní úložiště není dostupné';
}
syncProjectFields();
renderTemplates();
renderRail();
renderInspector();
renderPreview();
wireEvents();
void updateAssets();
