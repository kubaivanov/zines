import { PAPERS, sheetLayout } from './geometry.js';
import { icon } from './icons.js';

const paper = PAPERS.a4;
const { width, height } = paper;
const { panels, cut } = sheetLayout(paper);
const panelWidth = panels[0].width;
const panelHeight = panels[0].height;
const middle = width / 2;
const coverLines = ['Než se moře', 'probudí'];
const photos = panels.map((_, index) => `/demo/photo-zines/coast-0${index + 1}.webp`);
const steps = [
  ['Arch A4', 'Polož arch na šířku, tiskem nahoru.', 2400],
  ['Podélný přehyb', 'Přelož dlouhé hrany k sobě a arch zase rozevři.', 3100],
  ['Osm polí', 'Vyznač svislý střed a přehni k němu oba krátké okraje. Rozevři.', 4000],
  ['Jeden střih', 'Přelož napříč. Od ohnuté hrany střihni po vodorovné rýze k první svislé rýze.', 4600],
  ['Kontrola řezu', 'Rozevři arch. Řez vede jen přes dva prostřední sloupce.', 3000],
  ['Tiskem ven', 'Přelož arch podélně podél řezu, tiskem ven.', 3000],
  ['Stlač konce k sobě', 'Otvor se rozevře do kosočtverce a pak do kříže. Pohled shora.', 3800],
  ['Hotový zin', 'Přiklop všechny čtyři listy k sobě. Pak otevři obálku šipkou a prolistuj si zin.', 0],
];
const lastStep = steps.length - 1;

function panelMarkup(panel) {
  const { page, x, y, width: w, height: h, rotated } = panel;
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <g${rotated ? ` transform="rotate(180 ${w / 2} ${h / 2})"` : ''}>
      <image href="${photos[page]}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>
      ${page === 0 ? `<text class="fold-cover-title">${coverLines.map((line, index) => `<tspan x="7" y="${h - 19 + index * 9}">${line}</tspan>`).join('')}</text>` : ''}
      <circle cx="${w - 10}" cy="10" r="6.5" fill="#fffdf7"/>
      <text x="${w - 10}" y="10" class="fold-page-no" text-anchor="middle" dominant-baseline="central">${page + 1}</text>
    </g>
    <rect x=".35" y=".35" width="${w - .7}" height="${h - .7}" fill="none" stroke="#26231d" stroke-width=".7"/>
  </svg>`;
}

function sheetHalf(start) {
  return `<g class="fold-${start === 0 ? 'left' : 'right'}-half">
    <g class="fold-top">${panels.slice(start, start + 2).map(panelMarkup).join('')}</g>
    ${panels.slice(start + 4, start + 6).map(panelMarkup).join('')}
  </g>`;
}

function demoPage(index, flipped = false) {
  return `<div class="demo-page${flipped ? ' demo-page-inverted' : ''}">
    <img src="${photos[index]}" alt="">
    ${index === 0 ? `<strong class="demo-page-title">${coverLines.join('<br>')}</strong>` : ''}
    <span>${index + 1}</span>
  </div>`;
}

function spatialSheet() {
  const pages = items => items.map(({ page, rotated }) => demoPage(page, rotated)).join('');
  return `<div class="fold-spatial">
    <div class="fold-spatial-sheet">
      <div class="fold-spatial-length">
        <div class="fold-hinge fold-hinge-long">
          <div class="fold-surface">${pages(panels.slice(0, 4))}</div>
          <div class="fold-paper-back"></div>
        </div>
        <div class="fold-hinge fold-hinge-bottom"><div class="fold-surface">${pages(panels.slice(4))}</div></div>
      </div>
      <div class="fold-spatial-quarters">
        ${[0, 1, 2, 3].map(col => `<div class="fold-hinge fold-hinge-col fold-hinge-col-${col}">
          <div class="fold-surface">${pages([panels[col], panels[col + 4]])}</div>
          <div class="fold-paper-back"></div>
        </div>`).join('')}
      </div>
    </div>
  </div>`;
}

function collapseMarkup() {
  const position = (x, y) => `${(middle + x * panelWidth).toFixed(2)},${(panelHeight + y * panelWidth).toFixed(2)}`;
  const pointList = (coordinates) => coordinates.map(([x, y]) => position(x, y)).join(' ');
  const push = direction => [0, 15, 30, 45, 60, 75, 90].map(degrees => {
    const angle = degrees * Math.PI / 180;
    return pointList([[-1 - Math.cos(angle), 0], [-Math.cos(angle), 0], [0, direction * Math.sin(angle)],
      [Math.cos(angle), 0], [1 + Math.cos(angle), 0]]);
  }).join(';');
  const wrap = degrees => {
    const angle = degrees * Math.PI / 180;
    return pointList([[Math.cos(angle), Math.sin(angle)], [0, 0]]);
  };
  const arrow = (x, direction) => {
    const tip = x + 24 * direction;
    return `<path d="M${x} ${panelHeight + 16}H${tip}m${-6 * direction} -6 ${6 * direction} 6 ${-6 * direction} 6"/>`;
  };
  return `<g class="fold-collapse">
    <g class="fold-push-arrows">${arrow(18, 1)}${arrow(width - 18, -1)}</g>
    ${[-1, 1].map(direction => `<polyline points="${pointList([[-1, 0], [0, 0], [0, direction], [0, 0], [1, 0]])}">
      <animate class="fold-push-motion" attributeName="points" begin="indefinite" dur="1.8s" fill="freeze" values="${push(direction)}"/>
    </polyline>`).join('')}
  </g>
  <g class="fold-wrap">
    ${[0, 90, 180, -90].map(degrees => `<polyline points="${wrap(degrees)}">
      <animate class="fold-wrap-motion" attributeName="points" begin="indefinite" dur="1.2s" fill="freeze"
        values="${[degrees, degrees * .66, degrees * .33, 0].map(wrap).join(';')}"/>
    </polyline>`).join('')}
  </g>`;
}

export function foldDemoMarkup() {
  return `<section class="landing-guide" aria-labelledby="fold-guide-title">
    <header class="fold-guide-heading">
      <div class="section-kicker">NÁVOD / 8 KROKŮ</div>
      <h2 id="fold-guide-title" tabindex="-1">Jak složit zin</h2>
      <p>Vytiskni PDF jednostranně na šířku ve skutečné velikosti (100 %). Připrav si nůžky.</p>
    </header>
    <ol class="fold-instructions">
        ${steps.map(([title, caption], index) => `<li>
          <button type="button" class="fold-instruction" data-fold-step="${index}" aria-controls="fold-diagram">
            <span class="fold-instruction-number" aria-hidden="true">0${index + 1}</span>
            <span><strong>${title}</strong><span>${caption}</span></span>
          </button>
        </li>`).join('')}
    </ol>
    <div class="fold-stage" id="fold-diagram" aria-label="Ukázka skládání">
    <div class="fold-details" aria-live="polite">
      <div class="fold-counter"><span class="sr-only">Krok </span><strong class="fold-current">01</strong><span> / 0${steps.length}</span></div>
      <div>
        <h3 class="fold-step">${steps[0][0]}</h3>
        <p class="fold-caption">${steps[0][1]}</p>
      </div>
    </div>
    <div class="fold-scene" data-step="0" aria-hidden="true">
      <svg class="fold-illustration" viewBox="-18 -14 ${width + 36} ${height + 28}">
        <g class="fold-paper" style="--quarter-width:${panelWidth}px;--quarter-height:${panelHeight / 2}px">
          ${sheetHalf(0)}${sheetHalf(2)}
          <path class="fold-cut-guide" d="M${middle} ${cut.y1}H${cut.x2}"/>
          <circle class="fold-cut-stop" cx="${cut.x2}" cy="${cut.y2}" r="2.8"/>
          <path class="fold-cut-progress" pathLength="1" d="M${middle} ${cut.y1}H${cut.x2}"/>
          <path class="fold-slit" d="M${cut.x1} ${cut.y1}H${cut.x2}"/>
          <g class="fold-scissors" style="--cut-start:${middle}px;--cut-end:${cut.x2}px;--cut-y:${cut.y1}px">
            <path d="M0 0 -19-10m19 10-19 10M-19-10l-6-4m6 24-6 4"/>
            <circle cx="-29" cy="-16" r="4.6"/><circle cx="-29" cy="16" r="4.6"/>
          </g>
        </g>
        ${collapseMarkup()}
      </svg>
      ${spatialSheet()}
      <div class="fold-booklet">
        <div class="sample-book" data-spread="0">
          ${[0, 2, 4, 6].map((page, leaf) => `<div class="sample-leaf" style="--leaf:${leaf}">
            <div class="sample-face sample-front">${demoPage(page)}</div>
            <div class="sample-face sample-back">${demoPage(page + 1)}</div>
          </div>`).join('')}
        </div>
      </div>
    </div>
    <div class="fold-preview-footer">
      <div class="fold-edition">${coverLines.join(' ')}</div>
      <div class="fold-controls" data-fold-controls>
        <button type="button" class="icon-button" data-fold-move="-1" aria-label="Předchozí krok">${icon('left')}</button>
        <button type="button" class="button subtle" id="fold-play"></button>
        <button type="button" class="icon-button" data-fold-move="1" aria-label="Další krok">${icon('chevron')}</button>
      </div>
      <div class="sample-controls" hidden>
        <div class="fold-controls">
          <button type="button" class="icon-button" data-book-turn="-1" aria-label="Předchozí strany" disabled>${icon('left')}</button>
          <span class="sample-position" aria-live="polite">Obálka</span>
          <button type="button" class="icon-button" data-book-turn="1" aria-label="Další strany">${icon('chevron')}</button>
        </div>
        <button type="button" class="button subtle" data-fold-restart>${icon('reset', 13)} Přehrát skládání znovu</button>
      </div>
    </div>
    </div>
  </section>`;
}

function setupDemoBook(stage, reduced) {
  const scene = stage.querySelector('.fold-scene');
  const book = stage.querySelector('.sample-book');
  const leaves = [...book.querySelectorAll('.sample-leaf')];
  const previous = stage.querySelector('[data-book-turn="-1"]');
  const next = stage.querySelector('[data-book-turn="1"]');
  const position = stage.querySelector('.sample-position');
  const labels = ['Obálka', 'Strany 2–3', 'Strany 4–5', 'Strany 6–7', 'Zadní obálka'];
  let spread = 0;

  function show(index) {
    spread = index;
    book.dataset.spread = spread;
    position.textContent = labels[spread];
    previous.disabled = spread === 0;
    next.disabled = spread === leaves.length;
  }

  for (const leaf of leaves) {
    leaf.addEventListener('transitionend', ({ target, propertyName }) => {
      if (target === leaf && propertyName === 'transform') leaf.removeAttribute('data-turning');
    });
  }
  for (const button of [previous, next]) {
    button.addEventListener('click', () => {
      scene.setAttribute('data-skip', '');
      const destination = spread + Number(button.dataset.bookTurn);
      const leaf = leaves[Math.min(spread, destination)];
      book.querySelector('.sample-leaf[data-turning]')?.removeAttribute('data-turning');
      leaf.toggleAttribute('data-turning', !reduced.matches);
      leaf.toggleAttribute('data-turned', destination > spread);
      show(destination);
      if (button.disabled) (button === previous ? next : previous).focus();
    });
  }
  return () => {
    for (const leaf of leaves) {
      leaf.removeAttribute('data-turned');
      leaf.removeAttribute('data-turning');
    }
    show(0);
  };
}

export function setupFoldDemo(landing) {
  const stage = landing.querySelector('.fold-stage');
  const scene = stage.querySelector('.fold-scene');
  const details = stage.querySelector('.fold-details');
  const current = stage.querySelector('.fold-current');
  const title = stage.querySelector('.fold-step');
  const caption = stage.querySelector('.fold-caption');
  const play = stage.querySelector('#fold-play');
  const previousStep = stage.querySelector('[data-fold-move="-1"]');
  const foldControls = stage.querySelector('[data-fold-controls]');
  const bookControls = stage.querySelector('.sample-controls');
  const bookNext = stage.querySelector('[data-book-turn="1"]');
  const stepButtons = [...landing.querySelectorAll('[data-fold-step]')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const resetBook = setupDemoBook(stage, reduced);
  let step = 0;
  let playing = false;
  let timer;

  function stop() {
    clearTimeout(timer);
    playing = false;
    play.textContent = 'Přehrát';
    details.setAttribute('aria-live', 'polite');
  }

  function advance() {
    timer = setTimeout(() => show(step + 1), steps[step][2]);
  }

  function show(index) {
    const finished = index === lastStep;
    const moveFocus = foldControls.contains(document.activeElement);
    step = index;
    scene.removeAttribute('data-skip');
    scene.dataset.step = index;
    for (const [position, button] of stepButtons.entries()) {
      if (position === index) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    }
    previousStep.disabled = index === 0;
    foldControls.hidden = finished;
    bookControls.hidden = !finished;
    current.textContent = `0${index + 1}`;
    title.textContent = steps[index][0];
    caption.textContent = steps[index][1];
    if (!reduced.matches) {
      const animation = index === 6 ? '.fold-push-motion' : index === 7 ? '.fold-wrap-motion' : null;
      if (animation) for (const element of scene.querySelectorAll(animation)) element.beginElement();
    }
    if (finished) {
      resetBook();
      stop();
      if (moveFocus) bookNext.focus({ preventScroll: true });
    } else if (playing) advance();
  }

  function start() {
    playing = true;
    play.textContent = 'Pozastavit';
    details.setAttribute('aria-live', 'off');
  }

  for (const button of stage.querySelectorAll('[data-fold-move]')) {
    button.addEventListener('click', () => {
      stop();
      show(Math.max(0, step + Number(button.dataset.foldMove)));
    });
  }
  for (const button of stepButtons) {
    button.addEventListener('click', () => {
      stop();
      const index = Number(button.dataset.foldStep);
      if (index !== step) show(index);
      if (stage.getBoundingClientRect().top < 0 || stage.getBoundingClientRect().top > innerHeight * .55) {
        stage.scrollIntoView({ block: 'center', behavior: reduced.matches ? 'instant' : 'smooth' });
      }
    });
  }
  play.addEventListener('click', () => {
    if (playing) stop();
    else {
      start();
      advance();
    }
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches) stop();
  });
  landing.addEventListener('close', stop);
  function reset() {
    stop();
    show(0);
    resetBook();
  }
  stage.querySelector('[data-fold-restart]').addEventListener('click', () => {
    reset();
    if (!reduced.matches) {
      start();
      advance();
    }
    play.focus({ preventScroll: true });
  });
  return reset;
}
