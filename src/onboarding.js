import { icon } from './icons.js';
import { escape } from './interface.js';
import { PAGE_NAMES, YEAR_TEMPLATE } from './project.js';
import { decodePhoto } from './render.js';

export function onboardingMarkup() {
  return `
    <dialog id="start-dialog" class="start-dialog" aria-labelledby="start-title">
      <div class="dialog-heading">
        <div><h2 id="start-title">Jak začneš?</h2></div>
        <button class="icon-button" id="close-start" aria-label="Pokračovat v rozepsaném zinu" hidden>${icon('close')}</button>
      </div>
      <div class="start-choices">
        <button class="start-choice" id="start-blank">
          <span class="start-icon">${icon('plus', 29)}</span>
          <strong>Začít od nuly</strong>
          <small>Osm prázdných stránek.</small>
        </button>
        <button class="start-choice year-choice" id="start-year">
          <span class="start-icon year-art"><img alt="" src="/stickers/sparkle.png">2026</span>
          <strong>Šablona 2026</strong>
          <small>Osm fotek. Jeden rok.</small>
        </button>
      </div>
    </dialog>
    <dialog id="year-dialog" class="year-dialog" aria-labelledby="year-title">
      <div class="dialog-heading"><div><div class="section-kicker">ŠABLONA / 2026</div><h2 id="year-title">Tvůj rok v osmi fotkách</h2></div><button class="icon-button" data-close aria-label="Zpět">${icon('left')}</button></div>
      <p>Vyber 8 fotek na výšku nebo na šířku, klidně najednou. Rozložení se přizpůsobí každé fotce. Pořadí můžeš upravit šipkami.</p>
      <label class="button bulk-upload year-upload">${icon('upload')} Vybrat fotky <input id="year-files" type="file" accept="image/*" multiple></label>
      <p id="year-status" role="status" class="hint"></p>
      <ol class="year-slots" id="year-slots" aria-label="Pořadí fotek"></ol>
      <button class="button primary" id="build-year" disabled>${icon('arrow')} Vytvořit zin</button>
    </dialog>`;
}

export function setupOnboarding(onStart) {
  const start = document.querySelector('#start-dialog');
  const year = document.querySelector('#year-dialog');
  const closeStart = document.querySelector('#close-start');
  const slots = document.querySelector('#year-slots');
  const status = document.querySelector('#year-status');
  const files = document.querySelector('#year-files');
  const build = document.querySelector('#build-year');
  const openYear = document.querySelector('#start-year');
  let canCloseStart = false;
  const photos = [];

  function render(error = '') {
    status.textContent = `${photos.length} / ${YEAR_TEMPLATE.pages.length} fotek${error ? ` · ${error}` : ''}`;
    build.disabled = photos.length !== YEAR_TEMPLATE.pages.length;
    slots.innerHTML = PAGE_NAMES.map((name, index) => {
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

  closeStart.addEventListener('click', () => start.close());
  start.addEventListener('cancel', event => { if (!canCloseStart) event.preventDefault(); });
  document.querySelector('#start-blank').addEventListener('click', async () => {
    if (await onStart()) start.close();
  });
  openYear.addEventListener('click', () => { render(); year.showModal(); });
  year.addEventListener('close', () => {
    for (const { url } of photos.splice(0)) URL.revokeObjectURL(url);
    files.value = '';
  });
  files.addEventListener('change', () => {
    let message = '';
    for (const file of files.files) {
      if (photos.length === YEAR_TEMPLATE.pages.length) {
        message = 'Pro další fotku nejdřív uvolni místo.';
        break;
      }
      if ((file.type && !file.type.startsWith('image/')) || file.size > 24 * 1024 * 1024) {
        message = 'Vyber fotografie do 24 MB.';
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
      build.disabled = photos.length !== YEAR_TEMPLATE.pages.length;
    }
  });
  return function showStart(allowClose) {
    canCloseStart = allowClose;
    closeStart.hidden = !allowClose;
    start.showModal();
  };
}
