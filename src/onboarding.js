import { icon } from './icons.js';
import { foldDemoMarkup, setupFoldDemo } from './fold-demo.js';
import { escape } from './interface.js';
import { PAGE_NAMES, YEAR_TEMPLATE } from './project.js';
import { decodePhoto } from './render.js';

export function onboardingMarkup() {
  return `
    <dialog id="start-dialog" class="landing" aria-labelledby="start-title">
      <div class="landing-inner">
        <header class="landing-bar">
          <span class="brand"><span>zines</span></span>
          <span class="landing-tag">ziny z jednoho archu</span>
          <button class="icon-button" id="close-start" aria-label="Pokračovat v rozepsaném zinu" hidden>${icon('close')}</button>
        </header>
        <div class="landing-main">
          <section class="landing-copy">
            <h2 id="start-title">Slož si <em>vlastní zin</em>.</h2>
            <p>Vytiskni arch A4, přelož ho, udělej jeden střih – a máš osmistránkový sešit do kapsy. Fotky, texty a nálepky poskládáš tady, v prohlížeči.</p>
            <div class="landing-actions">
              <button class="button primary landing-cta" id="resume-zine" hidden>Pokračovat v editoru</button>
              <button class="button primary landing-cta" id="start-blank">Začít od nuly</button>
              <button class="button subtle landing-cta" id="start-year">Novoroční zin 2026</button>
              <button type="button" class="button subtle landing-cta" id="skip-fold">Prolistovat ukázku ${icon('book')}</button>
            </div>
            <p class="landing-note">Nic se neposílá na server. Rozepsaný zin zůstává v tomhle prohlížeči.</p>
          </section>
          ${foldDemoMarkup()}
        </div>
        <section class="landing-steps">
          <div><b>01</b> Vyber osm fotek nebo začni prázdným archem.</div>
          <div><b>02</b> Napiš nadpisy a popisky, přidej nálepky.</div>
          <div><b>03</b> Stáhni PDF, vytiskni na 100 % a slož.</div>
        </section>
        <section class="landing-examples" aria-labelledby="examples-title">
          <div class="section-kicker">INSPIRACE</div>
          <h2 id="examples-title">Jak může vypadat tvůj zin</h2>
          <div class="zine-examples">
            <figure>
              <div class="zine-example zine-example-market" aria-hidden="true">
                <div class="zine-example-page"><small>FOTODENÍK / 01</small><span class="example-market-title">Mezi<br>stánky</span><small>Jedno sobotní ráno.</small></div>
                <div class="zine-example-page"><img src="/demo/foto-2.jpg" alt="" loading="lazy"><small>02 / RANNÍ TRH</small></div>
              </div>
              <figcaption><strong>Mezi stánky</strong><span>Fotodeník s celostránkovou fotografií</span></figcaption>
            </figure>
            <figure>
              <div class="zine-example zine-example-city" aria-hidden="true">
                <div class="zine-example-page"><img src="/demo/foto-4.jpg" alt="" loading="lazy"><small>02 / PODÉL KOLEJÍ</small></div>
                <div class="zine-example-page"><small>PROCHÁZKA / 02</small><span class="example-city-title">Město<br>pěšky</span><small>Pomalu od zastávky k náměstí.</small></div>
              </div>
              <figcaption><strong>Město pěšky</strong><span>Malý průvodce oblíbenou trasou</span></figcaption>
            </figure>
            <figure>
              <div class="zine-example zine-example-summer" aria-hidden="true">
                <div class="zine-example-page"><small>ČERVENEC / 03</small><span class="example-summer-title">Zápisky<br>z léta</span><small>Pod sluncem, bez budíku.</small></div>
                <div class="zine-example-page"><small>15. ČERVENCE</small><div class="example-sun"></div><small>Dneska jsme nikam nespěchali.</small></div>
              </div>
              <figcaption><strong>Zápisky z léta</strong><span>Krátké texty a kresby</span></figcaption>
            </figure>
          </div>
        </section>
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
  const resume = document.querySelector('#resume-zine');
  const blank = document.querySelector('#start-blank');
  const playFold = setupFoldDemo(start);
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
  resume.addEventListener('click', () => start.close());
  start.addEventListener('cancel', event => { if (!canCloseStart) event.preventDefault(); });
  blank.addEventListener('click', async () => {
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
      build.disabled = photos.length !== YEAR_TEMPLATE.pages.length;
    }
  });

  return function showStart(allowClose) {
    canCloseStart = allowClose;
    closeStart.hidden = !allowClose;
    resume.hidden = !allowClose;
    blank.classList.toggle('primary', !allowClose);
    blank.classList.toggle('subtle', allowClose);
    start.showModal();
    playFold();
  };
}
