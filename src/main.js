import './style.css';
import { FONT_BY_FAMILY, FONTS, loadProjectFonts, PICKS } from './fonts.js';
import { PAPERS, SPREADS } from './geometry.js';
import { icon } from './icons.js';
import { appearanceMarkup, escape, options, studioMarkup } from './interface.js';
import { createTemplate, newProject, PAGE_NAMES, TEMPLATES, THEMES } from './project.js';
import { decodePhoto, drawPage, drawSheet, preparePhotos, spreadFor } from './render.js';
import { restore, save } from './storage.js';

const $ = selector => document.querySelector(selector);
$('#app').innerHTML = studioMarkup();
$('#project-dialog').append($('#project-settings'));

let project = newProject();
let customTemplates = [];
let selected = 0;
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
let fontPage = 0;
let fontTarget = 'headlineFont';
let exportInProgress = false;
const book = [[0], ...SPREADS, [7]];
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
  $('#templates').innerHTML = [...TEMPLATES, ...customTemplates].map(template => {
    const theme = THEMES[template.theme];
    return `<button class="template" data-template="${escape(template.id)}">
      <span class="template-art" style="--art:${theme.paper};--art-ink:${theme.ink}">${escape(template.glyph)}</span>
      <span class="template-copy"><small>${escape(template.tag)}</small><strong>${escape(template.name)}</strong></span>
      ${icon('chevron', 13)}
    </button>`;
  }).join('');
}

function syncProjectFields() {
  $('#project-name').value = project.name;
  $('#paper').value = project.paper;
  $('#guides').checked = project.guides;
  $('#paper-tag').textContent = PAPERS[project.paper].label;
}

function pageCard(index, selectable = true) {
  const number = String(index + 1).padStart(2, '0');
  const content = `<span class="page-art"><canvas data-page="${index}" aria-hidden="true"></canvas></span>
    <span class="page-caption"><span>${number} / ${escape(PAGE_NAMES[index])}</span><span class="page-indicator">●</span></span>`;
  return selectable
    ? `<button class="page-card" data-select-page="${index}" aria-pressed="${selected === index}">${content}</button>`
    : `<div class="page-card">${content}</div>`;
}

function renderPreview() {
  const paper = PAPERS[project.paper];
  const element = $('#preview');
  element.style.setProperty('--page-ratio', `${paper.width / 4} / ${paper.height / 2}`);
  document.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', button.dataset.view === view));
  $('#view-meta').textContent = view === 'edit' || view === 'grid' ? '08 STRÁNEK' : `${paper.width} × ${paper.height} MM`;
  if (view === 'edit') {
    const active = book.findIndex(pages => pages.includes(selected));
    const labels = ['Obálka', 'Strany 2–3', 'Strany 4–5', 'Strany 6–7', 'Zadní obálka'];
    const pages = book[active];
    element.innerHTML = `<div class="edit-view">
      <nav class="page-rail" aria-label="Stránky a dvoustrany">
        ${book.map((pair, index) => `<button type="button" class="rail-item" data-spread-step="${index}" aria-current="${index === active ? 'step' : 'false'}">
          <span class="rail-art ${pair.length === 2 ? 'double' : ''}">${pair.map(page => `<span class="page-art"><canvas data-page="${page}" aria-hidden="true"></canvas></span>`).join('')}</span>
          <span>${labels[index]}</span>
        </button>`).join('')}
      </nav>
      <div class="edit-stage">
        <div class="stage-label">${labels[active]} ${pages.length === 2 ? '<span>· Vyber levou nebo pravou stránku</span>' : ''}</div>
        <div class="stage-pages ${pages.length === 2 ? 'double' : ''}">${pages.map(index => pageCard(index)).join('')}</div>
        <p class="hint stage-hint">Přetáhni fotku na stránku nebo ji nahraj v panelu úprav.</p>
      </div>
    </div>`;
  } else if (view === 'grid') {
    element.innerHTML = `<div class="pages">${project.pages.map((_, index) => pageCard(index)).join('')}</div>`;
  } else if (view === 'sheet') {
    element.innerHTML = `<div class="sheet-view">
      <canvas id="sheet-canvas" role="img" aria-label="Tiskový arch: nahoře strany 7, 6, 5 a 4 vzhůru nohama, dole 8, 1, 2 a 3."></canvas>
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

function paint() {
  const paper = PAPERS[project.paper];
  const maxWidth = 900;
  for (const canvas of document.querySelectorAll('canvas[data-page]')) {
    const thumbnail = canvas.closest('.rail-art');
    const width = Math.min(thumbnail ? 200 : maxWidth, Math.max(thumbnail ? 75 : 280, Math.round(canvas.clientWidth * devicePixelRatio)));
    const height = Math.round(width * 2 * paper.height / paper.width);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const index = Number(canvas.dataset.page);
    const overflow = drawPage(canvas.getContext('2d'), project, index, width, height, paper, photos, view === 'grid' || view === 'edit');
    if (!thumbnail && index === selected && $('#overflow')) $('#overflow').hidden = !overflow;
  }
  const sheet = $('#sheet-canvas');
  if (sheet) {
    sheet.width = Math.min(1600, Math.max(640, Math.round(sheet.clientWidth * devicePixelRatio)));
    sheet.height = Math.ceil(sheet.width * paper.height / paper.width);
    drawSheet(sheet, project, paper, photos, showSafe);
  }
}

function schedulePaint() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(paint);
}

async function updateAssets() {
  const version = ++paintVersion;
  const pages = project.pages.map(page => ({ ...page }));
  const visibleText = pages.filter((_, index) => !spreadFor(project, index));
  const assets = await Promise.allSettled([loadProjectFonts(visibleText), preparePhotos(pages)]);
  if (version !== paintVersion) return;
  if (assets[1].status === 'fulfilled') photos = assets[1].value;
  if (assets[0].status === 'rejected') {
    toast(`${assets[0].reason.message} Náhled může použít náhradní písmo.`);
  }
  if (assets[1].status === 'rejected') toast(assets[1].reason.message);
  schedulePaint();
}

function fontMarkup(page, key, label) {
  const { family, variant } = page[key];
  const variants = FONT_BY_FAMILY.get(family)?.variants ?? [variant];
  return `<div class="font-control">
    <span class="field-label">${label}</span>
    <button class="font-pick" data-font-target="${key}" aria-label="${label}: ${escape(family)}">${escape(family)} ${icon('chevron', 13)}</button>
    ${variants.length > 1 ? `<select data-variant="${key}" aria-label="Řez písma: ${label}">${options(Object.fromEntries(variants.map(value => [value, variantLabel(value)])), variant)}</select>` : ''}
  </div>`;
}

function renderInspector() {
  const page = project.pages[selected];
  const spread = spreadFor(project, selected);
  const spreadRight = spread?.[1] === selected;
  const textVisible = page.layout !== 'full' && !spread;
  const artVisible = page.layout !== 'text' || Boolean(spread);
  const canSpread = SPREADS.some(pair => pair[0] === selected);
  const canMove = direction => selected + direction >= 1 && selected + direction <= 6 &&
    !spread && !spreadFor(project, selected + direction);
  const photoControls = `<div class="inspector-block">
    <div class="section-kicker">FOTOGRAFIE</div>
    <label class="upload">${icon('upload')} ${page.photo ? 'Vyměnit fotku' : 'Přidat fotku'}<input type="file" id="photo-input" accept="image/*"></label>
    ${page.photo ? `<div class="photo-controls">
      <button class="text-button" data-remove-photo>Odebrat fotku</button>
      ${canSpread ? `<label class="checkbox"><input data-prop="spread" type="checkbox" ${page.spread ? 'checked' : ''}> Přes celou dvoustranu</label>` : ''}
      <label class="field">Přizpůsobení <select data-prop="fit">${options({ cover: 'Vyplnit výřez', contain: 'Zobrazit celou fotku' }, page.fit)}</select></label>
      <details class="inspector-details crop-details">
        <summary>Výřez a posun</summary>
        <label class="field">Přiblížení <input type="range" min="100" max="250" value="${page.zoom}" data-prop="zoom"></label>
        <label class="field">Posun vodorovně <input type="range" min="-100" max="100" value="${page.panX}" data-prop="panX"></label>
        <label class="field">Posun svisle <input type="range" min="-100" max="100" value="${page.panY}" data-prop="panY"></label>
      </details>
    </div>` : '<p class="hint">Fotku můžeš i přetáhnout na stránku.</p>'}
  </div>`;
  $('#inspector').innerHTML = `
    <div class="section-kicker">03 / ÚPRAVY</div>
    <div class="inspector-heading">
      <div><h2>${PAGE_NAMES[selected]}</h2><p>STRANA ${String(selected + 1).padStart(2, '0')} / 08</p></div>
      ${(selected > 0 && selected < 7) ? `<div class="reorder">
        <button class="icon-button" data-move="-1" aria-label="Posunout stránku dříve" ${canMove(-1) ? '' : 'disabled'}>${icon('up', 14)}</button>
        <button class="icon-button" data-move="1" aria-label="Posunout stránku později" ${canMove(1) ? '' : 'disabled'}>${icon('down', 14)}</button>
      </div>` : ''}
    </div>
    ${spreadRight
      ? `<p class="hint">Tuto stránku právě pokrývá fotka z levé strany dvoustrany.</p><button class="button subtle" data-edit-left>Upravit levou stránku ${icon('arrow')}</button>`
      : `${artVisible ? photoControls : ''}<div class="inspector-block">
          ${appearanceMarkup(page)}
          ${!artVisible && page.photo && canSpread ? `<label class="checkbox"><input data-prop="spread" type="checkbox"> Přes celou dvoustranu</label>` : ''}
        </div>
        ${textVisible ? `<div class="inspector-block">
          <label class="field">Nadpis <textarea rows="2" maxlength="160" data-prop="title">${escape(page.title)}</textarea></label>
          <label class="field">Text a popisek <textarea rows="3" maxlength="1600" data-prop="body">${escape(page.body)}</textarea></label>
          <p class="hint warning" id="overflow" hidden>Část textu se nevejde. Zkrať ho nebo změň rozložení.</p>
          <details class="inspector-details typography-details" open>
            <summary>Typografie a zarovnání</summary>
            ${fontMarkup(page, 'headlineFont', 'Písmo nadpisu')}
            ${fontMarkup(page, 'bodyFont', 'Písmo textu')}
            <label class="field">Zarovnání <select data-prop="alignment">${options({ left: 'Vlevo', center: 'Na střed', right: 'Vpravo' }, page.alignment)}</select></label>
            <label class="field">Velikost nadpisu <input type="range" min="55" max="145" value="${page.titleSize}" data-prop="titleSize"></label>
            <label class="field">Velikost textu <input type="range" min="65" max="145" value="${page.bodySize}" data-prop="bodySize"></label>
          </details>
        </div>` : ''}`}`;
}

function selectPage(index) {
  const previous = selected;
  selected = index;
  if (view === 'edit' && !book.some(pair => pair.includes(previous) && pair.includes(index))) renderPreview();
  for (const card of document.querySelectorAll('[data-select-page]')) {
    card.setAttribute('aria-pressed', Number(card.dataset.selectPage) === index);
  }
  renderInspector();
  schedulePaint();
}

function changePage(prop, value, redrawInspector = false) {
  const detailsOpen = $('.typography-details')?.open;
  project.pages[selected][prop] = value;
  markChanged();
  if (redrawInspector) {
    renderInspector();
    if (detailsOpen !== undefined && $('.typography-details')) $('.typography-details').open = detailsOpen;
  }
  schedulePaint();
  if (['title', 'body', 'headlineFont', 'bodyFont', 'layout', 'spread'].includes(prop)) void updateAssets();
}

async function addPhoto(file, index, replace = false) {
  const page = project.pages[index];
  if (!file.type.startsWith('image/') && file.type) { toast('Vyber soubor s fotografií.'); return false; }
  if (file.size > 24 * 1024 * 1024) { toast('Vyber fotku menší než 24 MB.'); return false; }
  pendingPhotos.set(page, file);
  try {
    const image = await decodePhoto(file);
    if (!project.pages.includes(page) || pendingPhotos.get(page) !== file || (!replace && page.photo)) return false;
    photos.set(file, image);
    if (page.layout === 'text') page.layout = 'photo';
    Object.assign(page, { photo: file, zoom: 100, panX: 0, panY: 0 });
    markChanged();
    renderInspector();
    schedulePaint();
    void updateAssets();
    return true;
  } catch (error) {
    toast(error.message);
    return false;
  }
}

async function addPhotos(files, start = 0, replaceFirst = false) {
  const draft = project;
  const targets = [start, ...project.pages.map((_, index) => index).filter(index => index > start)]
    .filter(index => (replaceFirst && start === index || !project.pages[index].photo) && spreadFor(project, index)?.[1] !== index);
  let added = 0;
  for (const [fileIndex, index] of targets.entries()) {
    if (draft !== project || !files[fileIndex]) break;
    if (await addPhoto(files[fileIndex], index, replaceFirst && start === index)) added++;
    else if (draft !== project) break;
  }
  if (!targets.length || files.length > targets.length) {
    toast(added ? `Přidáno: ${added}. Pro další fotky tu nejsou volné stránky.` : 'Pro další fotky tu nejsou volné stránky.');
  }
}

function renderFontList() {
  const query = $('#font-search').value.trim().toLowerCase();
  const onlyCzech = $('#font-czech').checked;
  const filtered = FONTS.filter(font => {
    const category = { Serif: 'patkové', 'Sans Serif': 'bezpatkové', Handwriting: 'rukopisné', Monospace: 'psací stroj' }[font.category] ?? '';
    return (!onlyCzech || font.czech) && `${font.family} ${font.category} ${category}`.toLowerCase().includes(query);
  });
  const entries = query ? filtered : [
    ...PICKS.map(name => filtered.find(font => font.family === name)).filter(Boolean),
    ...filtered.filter(font => !PICKS.includes(font.family)),
  ];
  const limit = 16;
  const start = fontPage * limit;
  $('#font-count').textContent = entries.length ? `${start + 1}–${Math.min(start + limit, entries.length)} / ${entries.length} rodin` : 'Žádné odpovídající písmo.';
  $('#font-results').innerHTML = entries.slice(start, start + limit).map(font => `
    <button class="font-result" data-family="${escape(font.family)}"><strong>${escape(font.family)}</strong>
      <small>${escape(font.category)}${font.czech ? ' · CS' : ''}</small></button>`).join('');
  $('#font-prev').disabled = fontPage === 0;
  $('#font-next').disabled = start + limit >= entries.length;
}

function applyTemplate(template) {
  project = newProject(template, project.paper);
  project.guides = $('#guides').checked;
  markChanged();
  dirty = false;
  syncProjectFields();
  selectPage(0);
  bookIndex = 0;
  renderPreview();
  void updateAssets();
}

async function exportPdf(test) {
  if (exportInProgress) return;
  exportInProgress = true;
  const button = $(test ? '#test-pdf' : '#export');
  const testStatus = $('#test-status');
  if (test) testStatus.textContent = '';
  const original = button.innerHTML;
  button.disabled = true;
  button.textContent = 'Připravuji PDF…';
  const snapshot = { ...project, pages: project.pages.map(page => ({ ...page })) };
  try {
    const { makePdf } = await import('./pdf.js');
    const blob = await makePdf(snapshot, PAPERS[snapshot.paper], test);
    const url = URL.createObjectURL(blob);
    const slug = snapshot.name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = test ? `zajn-test-skladu-${snapshot.paper}.pdf` : `${slug || 'muj-zin'}.pdf`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    if (test) testStatus.textContent = 'Test je připravený. Po vytištění přeměř kontrolní úsečku: musí mít 50 mm.';
    else toast('PDF je připravené. Tiskni na 100 %.');
  } catch (error) {
    const message = error.message || 'PDF se nepodařilo vytvořit.';
    if (test) testStatus.textContent = message;
    else toast(message);
  } finally {
    button.disabled = false;
    button.innerHTML = original;
    exportInProgress = false;
  }
}

function wireEvents() {
  $('#project-name').addEventListener('input', ({ target }) => {
    project.name = target.value;
    markChanged();
  });
  $('#paper').addEventListener('change', ({ target }) => {
    project.paper = target.value;
    $('#paper-tag').textContent = PAPERS[project.paper].label;
    renderPreview();
    markChanged();
  });
  $('#guides').addEventListener('change', ({ target }) => {
    project.guides = target.checked;
    schedulePaint();
    markChanged();
  });
  $('.view-buttons').addEventListener('click', event => {
    const button = event.target.closest('[data-view]');
    if (!button || view === button.dataset.view) return;
    view = button.dataset.view;
    if (view === 'book') bookIndex = book.findIndex(pages => pages.includes(selected));
    renderPreview();
  });
  $('#preview').addEventListener('click', event => {
    const pageButton = event.target.closest('[data-select-page]');
    const step = event.target.closest('[data-book-step]');
    const spreadButton = event.target.closest('[data-spread-step]');
    if (pageButton) selectPage(Number(pageButton.dataset.selectPage));
    if (spreadButton) {
      selectPage(book[Number(spreadButton.dataset.spreadStep)][0]);
      $(`[data-spread-step="${spreadButton.dataset.spreadStep}"]`)?.focus();
    }
    if (step) {
      bookIndex += Number(step.dataset.bookStep);
      renderPreview();
      $(`[data-book-step="${step.dataset.bookStep}"]:not(:disabled)`)?.focus();
    }
  });
  $('#preview').addEventListener('change', event => {
    if (event.target.id === 'safe-preview') {
      showSafe = event.target.checked;
      schedulePaint();
    }
  });
  const preview = $('#preview');
  preview.addEventListener('dragover', event => {
    const card = event.target.closest('[data-select-page]');
    if (!card || !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    preview.querySelector('.drop-target')?.classList.remove('drop-target');
    card.classList.add('drop-target');
  });
  preview.addEventListener('dragleave', event => {
    const card = event.target.closest('[data-select-page]');
    if (card && !card.contains(event.relatedTarget)) card.classList.remove('drop-target');
  });
  preview.addEventListener('drop', event => {
    const card = event.target.closest('[data-select-page]');
    if (!card || !event.dataTransfer.files.length) return;
    event.preventDefault();
    card.classList.remove('drop-target');
    const target = Number(card.dataset.selectPage);
    if (spreadFor(project, target)?.[1] === target) { toast('Tuhle stránku pokrývá fotka z levé strany dvoustrany.'); return; }
    selectPage(target);
    void addPhotos([...event.dataTransfer.files], target, true);
  });
  window.addEventListener('dragover', event => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  });
  window.addEventListener('drop', event => {
    if (event.dataTransfer.files.length) event.preventDefault();
  });
  $('#bulk-photos').addEventListener('change', event => {
    const files = [...event.target.files];
    event.target.value = '';
    if (!files.length) return;
    if (view !== 'grid' && view !== 'edit') { view = 'edit'; renderPreview(); }
    void addPhotos(files);
  });
  $('#templates').addEventListener('click', event => {
    const button = event.target.closest('[data-template]');
    if (!button) return;
    const template = [...TEMPLATES, ...customTemplates].find(entry => entry.id === button.dataset.template);
    if (!dirty) {
      applyTemplate(template);
      $('#project-dialog').close();
      return;
    }
    const dialog = $('#replace-dialog');
    dialog.returnValue = 'cancel';
    dialog.addEventListener('close', () => {
      if (dialog.returnValue === 'apply') {
        applyTemplate(template);
        $('#project-dialog').close();
      }
    }, { once: true });
    dialog.showModal();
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
  $('#inspector').addEventListener('input', event => {
    const { target } = event;
    if (target.matches('textarea[data-prop], input[type=range][data-prop]')) {
      changePage(target.dataset.prop, target.type === 'range' ? Number(target.value) : target.value);
    }
  });
  $('#inspector').addEventListener('change', ({ target }) => {
    if (target.matches('select[data-prop], input[type=checkbox][data-prop]')) {
      const prop = target.dataset.prop;
      changePage(prop, target.type === 'checkbox' ? target.checked : target.value, prop === 'layout' || prop === 'spread');
    } else if (target.matches('select[data-variant]')) {
      const key = target.dataset.variant;
      changePage(key, { ...project.pages[selected][key], variant: target.value });
    } else if (target.id === 'photo-input' && target.files[0]) {
      const file = target.files[0];
      target.value = '';
      void addPhoto(file, selected, true);
    }
  });
  $('#inspector').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.theme) {
      changePage('theme', button.dataset.theme);
      for (const swatch of document.querySelectorAll('[data-theme]')) {
        swatch.setAttribute('aria-pressed', String(swatch === button));
      }
    }
    if (button.dataset.fontTarget) {
      fontTarget = button.dataset.fontTarget;
      fontPage = 0;
      $('#font-search').value = '';
      renderFontList();
      $('#font-dialog').showModal();
    }
    if (button.hasAttribute('data-remove-photo')) {
      const page = project.pages[selected];
      pendingPhotos.delete(page);
      page.spread = false;
      changePage('photo', null, true);
      void updateAssets();
    }
    if (button.hasAttribute('data-edit-left')) selectPage(spreadFor(project, selected)[0]);
    if (button.dataset.move) {
      const next = selected + Number(button.dataset.move);
      [project.pages[next], project.pages[selected]] = [project.pages[selected], project.pages[next]];
      markChanged();
      selectPage(next);
    }
  });
  $('#font-search').addEventListener('input', () => { fontPage = 0; renderFontList(); });
  $('#font-czech').addEventListener('change', () => { fontPage = 0; renderFontList(); });
  $('#font-prev').addEventListener('click', () => { fontPage--; renderFontList(); });
  $('#font-next').addEventListener('click', () => { fontPage++; renderFontList(); });
  $('#font-results').addEventListener('click', event => {
    const button = event.target.closest('[data-family]');
    if (!button) return;
    const { family, variants } = FONT_BY_FAMILY.get(button.dataset.family);
    const preferred = fontTarget === 'headlineFont' && variants.includes('700') ? '700' : '400';
    const variant = variants.includes(preferred) ? preferred : variants[0];
    $('#font-dialog').close();
    changePage(fontTarget, { family, variant }, true);
    $(`[data-font-target="${fontTarget}"]`)?.focus();
  });
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
  $('#open-project').addEventListener('click', () => $('#project-dialog').showModal());
  $('#open-guide').addEventListener('click', () => $('#guide').showModal());
  $('#export').addEventListener('click', () => void exportPdf(false));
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
    project = saved.project;
    customTemplates = saved.templates ?? [];
    dirty = true;
  }
} catch {
  $('#save-status').textContent = 'Místní úložiště není dostupné';
}
syncProjectFields();
renderTemplates();
renderInspector();
renderPreview();
wireEvents();
void updateAssets();
