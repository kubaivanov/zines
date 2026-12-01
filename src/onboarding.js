import { icon } from './icons.js';
import { foldGuideMarkup } from './fold-guide.js';
import { escape } from './interface.js';
import { PAGE_NAMES, templatePhotoSlots, YEAR_TEMPLATE } from './project.js';
import { decodePhoto } from './render.js';

const photoExamples = [
  ['kyoto', 'Afterglow', 'Postava s červeným deštníkem v tiché ulici v Kjótu po dešti'],
  ['quiet', 'Circles', 'Keramická miska a stín větvičky na stěně'],
  ['concrete', 'Soul', 'Chodec v černobílé kompozici betonu a ostrých stínů'],
  ['glass', 'Echo', 'Modré a jantarové odlesky v rýhovaném skle'],
  ['coast', 'Drift', 'Drobná silueta na molu proti rozbouřenému moři'],
  ['ridge', 'Hush', 'Horský svah s několika stromy v nízké oblačnosti'],
  ['city', 'Life', 'Chodec s novinami míjí červené dveře v nízkém slunci'],
];

function photoGridMarkup() {
  return `<section class="landing-examples" aria-labelledby="examples-title">
    <header class="examples-bar">
      <h2 id="examples-title">Fotografické ziny</h2>
      <div class="fold-controls">
        <button type="button" class="icon-button" data-grid-scroll="-1" aria-label="Předchozí ukázky" aria-controls="zine-grid" disabled>${icon('left')}</button>
        <button type="button" class="icon-button" data-grid-scroll="1" aria-label="Další ukázky" aria-controls="zine-grid">${icon('chevron')}</button>
      </div>
    </header>
    <div class="zine-examples" id="zine-grid" role="region" aria-label="Posuvná galerie fotografických zinů" tabindex="0">
      ${photoExamples.map(([key, title, alt], index) => `<figure>
        <div class="zine-example zine-example-${key}">
          <img src="/demo/photo-zines/editorial-${key}.webp" alt="${alt}" decoding="async"${index >= 4 ? ' loading="lazy"' : ''}>
          <span class="zine-example-title" aria-hidden="true">${title}</span>
        </div>
        <figcaption><span>0${index + 1}</span> <strong lang="en">${title}</strong></figcaption>
      </figure>`).join('')}
    </div>
  </section>`;
}

export function onboardingMarkup() {
  return `
    <dialog id="start-dialog" class="landing" aria-labelledby="start-title">
      <div class="landing-inner">
        <header class="landing-bar">
          <span class="brand"><span>zines</span></span>
          <span class="landing-tag">ziny z jednoho archu</span>
          <button type="button" class="button subtle" id="landing-open-editor">Otevřít editor ${icon('arrow')}</button>
        </header>
        <div class="landing-main">
          <section class="landing-copy">
            <h2 id="start-title">Slož si <em>vlastní zin</em>.</h2>
            <p>Vytiskni arch A4, přelož ho, udělej jeden střih – a máš osmistránkový sešit do kapsy. Fotky, texty a nálepky poskládáš tady, v prohlížeči.</p>
            <div class="landing-actions">
              <button type="button" class="button primary landing-cta" id="resume-zine">Vytvořit zin ${icon('arrow')}</button>
              <button class="button subtle landing-cta" id="start-year">Novoroční zin 2026</button>
              <button type="button" class="button subtle landing-cta" id="open-fold-guide">Jak se skládá ${icon('down')}</button>
            </div>
            <p class="landing-note">Nic se neposílá na server. Rozepsaný zin zůstává v tomhle prohlížeči.</p>
          </section>
          ${photoGridMarkup()}
        </div>
        <section class="landing-about" aria-label="Co je to zin">
          <div class="landing-about-copy">
            <p><strong>Zin je malá brožurka, kterou si vydáš sám.</strong> V Zines si z fotek připravíš PDF a z jednoho archu A4 si doma složíš osmistránkový sešit do kapsy.</p>
            <p>Na fotopříběh z výletu, vlastní minisérii nebo dárek, který můžeš vytisknout a rozdat.</p>
          </div>
          <div class="landing-about-diagram" aria-hidden="true">
            <div>${icon('sheet', 48)}<span>1 arch A4</span></div>
            ${icon('arrow', 24)}
            <div>${icon('book', 48)}<span>8 stránek</span></div>
          </div>
        </section>
        ${foldGuideMarkup()}
        <footer class="landing-footer">
          Vytvořil <a href="https://jakubivanov.cz/">Jakub Ivanov</a>
        </footer>
      </div>
    </dialog>
    <dialog id="year-dialog" class="year-dialog" aria-labelledby="year-title">
      <div class="dialog-heading"><div><div class="section-kicker">ŠABLONA / 2026</div><h2 id="year-title">Tvůj rok v sedmi fotkách</h2></div><button class="icon-button" data-close aria-label="Zpět">${icon('left')}</button></div>
      <p>Vyber 7 fotek, klidně najednou. První roztáhne obě obálky, druhá dvoustranu. Jedna stránka unese dvě fotky s okraji, zbytek jde přes celý papír. Pořadí můžeš upravit šipkami.</p>
      <label class="button bulk-upload year-upload">${icon('upload')} Vybrat fotky <input id="year-files" type="file" accept="image/*" multiple></label>
      <p id="year-status" role="status" class="hint"></p>
      <ol class="year-slots" id="year-slots" aria-label="Pořadí fotek"></ol>
      <button class="button primary" id="build-year" disabled>${icon('arrow')} Vytvořit zin</button>
    </dialog>`;
}

export function setupOnboarding(onStart) {
  const start = document.querySelector('#start-dialog');
  const year = document.querySelector('#year-dialog');
  const resume = document.querySelector('#resume-zine');
  const openEditor = document.querySelector('#landing-open-editor');
  const gallery = start.querySelector('#zine-grid');
  const previous = start.querySelector('[data-grid-scroll="-1"]');
  const next = start.querySelector('[data-grid-scroll="1"]');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const slots = document.querySelector('#year-slots');
  const status = document.querySelector('#year-status');
  const files = document.querySelector('#year-files');
  const build = document.querySelector('#build-year');
  const openYear = document.querySelector('#start-year');
  let canCloseStart = false;
  const photos = [];
  const yearSlots = templatePhotoSlots(YEAR_TEMPLATE);
  const yearSlotLabel = ({ index, position }) => {
    if (index === 0) return 'Obálka a zadní obálka';
    if (index === 1) return 'Strany 2–3';
    const capacity = YEAR_TEMPLATE.pages[index].photoCapacity ?? 1;
    return capacity > 1 ? `${PAGE_NAMES[index]} · ${position === 1 ? 'druhá' : 'první'} fotka` : PAGE_NAMES[index];
  };

  function syncGallery() {
    previous.disabled = gallery.scrollLeft <= 1;
    next.disabled = gallery.scrollLeft + gallery.clientWidth >= gallery.scrollWidth - 1;
  }
  for (const button of [previous, next]) {
    button.addEventListener('click', () => {
      const gap = parseFloat(getComputedStyle(gallery).columnGap);
      const columnWidth = gallery.firstElementChild.offsetWidth + gap;
      const column = Math.round(gallery.scrollLeft / columnWidth) + Number(button.dataset.gridScroll);
      gallery.scrollTo({ left: column * columnWidth, behavior: reduced.matches ? 'instant' : 'smooth' });
    });
  }
  gallery.addEventListener('scroll', syncGallery, { passive: true });
  new ResizeObserver(syncGallery).observe(gallery);
  const guideHeading = start.querySelector('#fold-guide-title');
  start.querySelector('#open-fold-guide').addEventListener('click', () => {
    guideHeading.focus({ preventScroll: true });
    guideHeading.scrollIntoView({ block: 'start', behavior: reduced.matches ? 'instant' : 'smooth' });
  });

  function render(error = '') {
    status.textContent = `${photos.length} / ${yearSlots.length} fotek${error ? ` · ${error}` : ''}`;
    build.disabled = photos.length !== yearSlots.length;
    slots.innerHTML = yearSlots.map((slot, index) => {
      const name = yearSlotLabel(slot);
      const photo = photos[index];
      return `<li><span class="slot-preview">${photo ? `<img src="${photo.url}" alt="">` : icon('layoutPhoto', 25)}</span>
        <div class="slot-name"><strong>${name}</strong><small>${photo ? escape(photo.file.name) : 'Čeká na fotku'}</small></div>
        ${photo ? `<div class="slot-actions">
          <button type="button" class="icon-button" data-slot="${index}" data-shift="-1" aria-label="${name}: posunout dříve" ${index === 0 ? 'disabled' : ''}>${icon('up', 13)}</button>
          <button type="button" class="icon-button" data-slot="${index}" data-shift="1" aria-label="${name}: posunout později" ${index === photos.length - 1 ? 'disabled' : ''}>${icon('down', 13)}</button>
          <button type="button" class="icon-button" data-slot="${index}" data-remove aria-label="${name}: odebrat fotku">${icon('close', 13)}</button>
        </div>` : ''}</li>`;
    }).join('');
  }

  for (const button of [resume, openEditor]) button.addEventListener('click', () => start.close());
  start.addEventListener('cancel', event => { if (!canCloseStart) event.preventDefault(); });
  openYear.addEventListener('click', () => { render(); year.showModal(); });
  year.addEventListener('close', () => {
    for (const { url } of photos.splice(0)) URL.revokeObjectURL(url);
    files.value = '';
  });
  files.addEventListener('change', () => {
    let message = '';
    for (const file of files.files) {
      if (photos.length === yearSlots.length) {
        message = 'Pro další fotku nejdřív uvolni místo.';
        break;
      }
      if (file.type && !file.type.startsWith('image/')) {
        message = 'Vyber soubor s fotografií.';
        continue;
      }
      photos.push({ file, url: URL.createObjectURL(file) });
    }
    files.value = '';
    render(message);
  });
  slots.addEventListener('click', event => {
    const control = event.target.closest('[data-slot]');
    if (!control) return;
    const index = Number(control.dataset.slot);
    const shift = Number(control.dataset.shift);
    if (control.hasAttribute('data-remove')) {
      const [removed] = photos.splice(index, 1);
      URL.revokeObjectURL(removed.url);
      render();
      files.focus();
    } else {
      const next = index + shift;
      [photos[index], photos[next]] = [photos[next], photos[index]];
      render();
      (slots.querySelector(`[data-slot="${next}"][data-shift="${shift}"]:not(:disabled)`) ?? slots.querySelector(`[data-slot="${next}"][data-remove]`))?.focus();
    }
  });
  build.addEventListener('click', async () => {
    build.disabled = true;
    files.disabled = true;
    slots.inert = true;
    const selection = photos.map(photo => photo.file);
    try {
      const checks = await Promise.allSettled(selection.map(decodePhoto));
      if (!year.open || selection.some((file, index) => photos[index]?.file !== file)) return;
      const invalid = checks.findIndex(check => check.status === 'rejected');
      if (invalid !== -1) {
        render(`Fotka ${invalid + 1} nejde otevřít. Nahraď ji jiným souborem.`);
      } else if (await onStart(YEAR_TEMPLATE, selection, checks.map(({ value }) => (
        { width: value.naturalWidth, height: value.naturalHeight }
      )))) {
        year.close();
        start.close();
      }
    } finally {
      files.disabled = false;
      slots.inert = false;
      build.disabled = photos.length !== yearSlots.length;
    }
  });

  return function showStart(allowClose) {
    canCloseStart = allowClose;
    start.showModal();
    start.scrollTop = 0;
    gallery.scrollLeft = 0;
    syncGallery();
  };
}
