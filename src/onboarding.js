import { icon } from './icons.js';
import { foldGuideMarkup, setupFoldGuide } from './fold-guide.js';
import { isHeic, prepareImageFile } from './heic.js';
import { escape } from './interface.js';
import { PAGE_NAMES, templatePhotoSlots, YEAR_TEMPLATE } from './project.js';
import { capture, setupAnalytics } from './posthog.js';
import { decodePhoto } from './render.js';

const photoExamples = [
  { key: 'afterglow', title: 'Afterglow', alt: 'Otevřený zin: postava s červeným deštníkem v mokré kjótské ulici a prázdná strana s nápisem afterglow' },
  { key: 'circles', title: 'Circles', alt: 'Zavřený zin s kruhovou fotkou keramické misky a nápisem Circles na obálce' },
  { key: 'soul', title: 'Soul', alt: 'Otevřený zin: černobílé ruce s fotografií a tři řádky textu na protější straně' },
  { key: 'echo', title: 'Echo', alt: 'Otevřený zin s abstraktní fotkou modrého a jantarového světla přes celou dvoustranu' },
  { key: 'drift', title: 'Drift', alt: 'Otevřený zin s panoramatickou fotkou moře a mola přes obě strany' },
  { key: 'hush', title: 'Hush', alt: 'Zin otevřený do tvaru V: horská fotka v mlze a tichá strana s krátkým textem' },
  { key: 'life', title: 'Life', alt: 'Zavřený zin postavený na hranu, na obálce velký nápis Life a malá fotka muže s novinami' },
];

function photoGridMarkup() {
  return `<section class="landing-sheet" aria-labelledby="examples-title">
    <header class="sheet-head">
      <h2 id="examples-title">Ziny z dílny</h2>
      <p class="sheet-count">${photoExamples.length} ukázek</p>
      <div class="sheet-nav">
        <button type="button" class="icon-button" data-grid-scroll="-1" aria-label="Předchozí ukázky" aria-controls="zine-grid" disabled>${icon('left')}</button>
        <button type="button" class="icon-button" data-grid-scroll="1" aria-label="Další ukázky" aria-controls="zine-grid">${icon('chevron')}</button>
      </div>
    </header>
    <div class="zine-examples" id="zine-grid" role="region" aria-label="Ukázky zinů" tabindex="0">
      ${photoExamples.map((example, index) => `<figure>
        <img class="zine-example" src="/demo/zines/${example.key}.webp" alt="${example.alt}" decoding="async"${index >= 3 ? ' loading="lazy"' : ''}>
        <figcaption><span>${String(index + 1).padStart(2, '0')}</span> <strong lang="en">${example.title}</strong></figcaption>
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
          <button type="button" class="landing-open" id="landing-open-editor">Otevřít editor</button>
        </header>
        <section class="landing-hero" aria-labelledby="start-title">
          <div class="landing-hero-copy">
            <h2 id="start-title" tabindex="-1">Poskládejte si<br><em>svůj zin</em>.</h2>
            <p>Vyber fotky, poskládej osm stran a stáhni tiskové PDF. Doma ho vytiskneš na A4, přeložíš a jednou střihneš.</p>
            <div class="landing-actions">
              <button type="button" class="button primary landing-cta" id="resume-zine">Vytvořit zin</button>
              <button type="button" class="landing-link" id="start-year">Novoroční zin 2026</button>
            </div>
            <p class="landing-note">Všechno zůstává v tomhle prohlížeči.</p>
          </div>
          <figure class="landing-hero-photo">
            <img src="/demo/zines-open.webp" alt="Otevřený fotozin s černobílou dvoustranou" width="1440" height="960">
          </figure>
        </section>
        ${photoGridMarkup()}
        <section class="landing-about" aria-labelledby="about-title">
          <h2 id="about-title">Co je to zin?</h2>
          <div class="about-copy">
            <p>Zin je malá brožurka, kterou si vydáš sám. V Zines z fotek připravíš tiskové PDF a z jednoho archu A4 si doma složíš osmistránkový sešit do kapsy.</p>
            <p>Hodí se na fotopříběh z výletu, malou sérii nebo dárek, který můžeš vytisknout víckrát a rozdat.</p>
            <p class="about-facts"><span>1 arch A4</span><span>8 stran</span><span>1 střih</span></p>
          </div>
        </section>
        ${foldGuideMarkup()}
        <footer class="landing-footer">
          <span class="footer-mark">zines</span>
          <button type="button" class="analytics-settings-link" data-analytics-settings aria-haspopup="dialog" hidden>Nastavení cookies</button>
          <span>Vytvořil <a href="https://jakubivanov.cz/">Jakub Ivanov</a></span>
        </footer>
      </div>
      <form class="analytics-banner" aria-labelledby="analytics-banner-title" hidden>
        <h2 id="analytics-banner-title">Cookies a soukromí</h2>
        <p>Pokud odmítneš cookies, změříme jen návštěvnost bez cookies. Po přijetí měříme i používání editoru.</p>
        <div class="analytics-actions">
          <button type="submit" class="button" value="basic">Odmítnout cookies</button>
          <button type="submit" class="button" value="allow">Přijmout vše</button>
          <button type="button" class="analytics-settings-link" data-analytics-settings aria-haspopup="dialog">Upravit nastavení</button>
        </div>
      </form>
      <dialog id="analytics-settings" class="analytics-settings" aria-labelledby="analytics-settings-title">
        <header class="dialog-heading">
          <h2 id="analytics-settings-title">Nastavení cookies</h2>
          <form method="dialog"><button class="icon-button" aria-label="Zavřít nastavení">${icon('close')}</button></form>
        </header>
        <form class="analytics-preferences">
          <div class="analytics-category">
            <div class="analytics-category-head"><strong>Nezbytné</strong><span>Vždy aktivní</span></div>
            <p>Ukládají rozpracovaný zin a tvoji volbu soukromí v prohlížeči.</p>
          </div>
          <div class="analytics-category">
            <fieldset class="analytics-modes">
              <legend><strong>Analytické</strong></legend>
              <label><input type="radio" name="analytics" value="basic" required> Jen návštěvnost bez cookies</label>
              <label><input type="radio" name="analytics" value="allow"> Návštěvnost a používání editoru</label>
            </fieldset>
          </div>
          <details class="analytics-details">
            <summary>Podrobnosti o soukromí</summary>
            <p>Po odmítnutí cookies posíláme evropské službě PostHog pouze zobrazení stránky. PostHog počítá návštěvníky pomocí denně obměňovaného otisku z IP adresy, údajů o prohlížeči a domény. Do prohlížeče v tomto režimu neukládá identifikátor.</p>
            <p>Po přijetí všeho měříme také otevření editoru, přidání fotky, použití šablony 2026 a export PDF. Náhodné ID v tomto režimu platí jen do obnovení nebo zavření stránky. Žádný režim neposílá fotky, texty ani názvy souborů.</p>
            <p>Dotazy k soukromí: <a href="https://jakubivanov.cz/">Jakub Ivanov</a> · <a href="https://posthog.com/privacy">Zásady PostHogu</a></p>
          </details>
          <button type="submit" class="button primary">Uložit nastavení</button>
        </form>
      </dialog>
    </dialog>
    <dialog id="year-dialog" class="year-dialog" aria-labelledby="year-title">
      <div class="dialog-heading"><div><div class="section-kicker">ŠABLONA / 2026</div><h2 id="year-title">Tvůj rok v sedmi fotkách</h2></div><button class="icon-button" data-close aria-label="Zpět">${icon('left')}</button></div>
      <p>Vyber 7 fotek, klidně najednou. První se ukáže uvnitř číslic 2026 na černé obálce, druhá vyplní dvoustranu. Zadní obálka zůstane černá. Pořadí můžeš upravit šipkami.</p>
      <label class="button bulk-upload year-upload">${icon('upload')} Vybrat fotky <input id="year-files" type="file" accept="image/*,.heic,.heif" multiple></label>
      <p id="year-status" role="status" class="hint"></p>
      <ol class="year-slots" id="year-slots" aria-label="Pořadí fotek"></ol>
      <button class="button primary" id="build-year" disabled>${icon('arrow')} Vytvořit zin</button>
    </dialog>`;
}

export function setupOnboarding(onStart) {
  const start = document.querySelector('#start-dialog');
  setupAnalytics(start);
  setupFoldGuide(start);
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
    if (index === 0) return 'Obálka · uvnitř číslic 2026';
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

  for (const button of [resume, openEditor]) button.addEventListener('click', () => {
    capture('editor_opened');
    start.close();
  });
  start.addEventListener('cancel', event => { if (!canCloseStart) event.preventDefault(); });
  openYear.addEventListener('click', () => { render(); year.showModal(); });
  year.addEventListener('close', () => {
    for (const { url } of photos.splice(0)) URL.revokeObjectURL(url);
    files.value = '';
  });
  files.addEventListener('change', async () => {
    let message = '';
    for (const file of files.files) {
      if (photos.length === yearSlots.length) {
        message = 'Pro další fotku nejdřív uvolni místo.';
        break;
      }
      if (file.type && !file.type.startsWith('image/') && !isHeic(file)) {
        message = 'Vyber soubor s fotografií.';
        continue;
      }
      try {
        const prepared = await prepareImageFile(file);
        if (!year.open) return;
        photos.push({ file: prepared, url: URL.createObjectURL(prepared) });
      } catch (error) {
        message = error.message;
      }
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
        capture('year_template_created');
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
    start.querySelector('#start-title').focus({ preventScroll: true });
    start.scrollTop = 0;
    gallery.scrollLeft = 0;
    syncGallery();
  };
}
