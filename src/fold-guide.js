import { icon } from './icons.js';

const steps = [
  {
    title: 'Přelož arch',
    text: 'Přelož dlouhé hrany k sobě a papír zase rozevři. Pak ho přelož napříč a oba krátké okraje přehni ke středové rýze. Po rozložení máš osm polí.',
    drawing: `<svg viewBox="0 0 200 145" class="guide-fold-sheet" aria-hidden="true">
      <g class="guide-scene">
        <rect class="guide-paper" x="30" y="72.5" width="140" height="49.5" rx="1"/>
        <path class="guide-crease" d="M65 72.5v49.5M100 72.5v49.5M135 72.5v49.5"/>
        <g class="guide-fold-top">
          <rect class="guide-paper" x="30" y="23" width="140" height="49.5" rx="1"/>
          <path class="guide-crease" d="M65 23v49.5M100 23v49.5M135 23v49.5"/>
        </g>
        <path class="guide-crease guide-crease-hot" d="M30 72.5h140"/>
        <path class="guide-hint" d="M100 7v11m-4.5-4.5L100 18l4.5-4.5"/>
      </g>
    </svg>`,
  },
  {
    title: 'Udělej jeden střih',
    text: 'Přelož arch napříč na polovinu. Od ohnuté hrany střihni po vodorovné rýze k první svislé rýze. Po rozevření vede řez jen dvěma prostředními poli.',
    drawing: `<svg viewBox="0 0 200 145" class="guide-cut" aria-hidden="true">
      <g class="guide-scene">
        <rect class="guide-paper" x="65" y="23" width="70" height="99" rx="1"/>
        <path class="guide-crease" d="M65 72.5h70M100 23v99"/>
        <path class="guide-cut-line" d="M65 72.5h35"/>
        <circle class="guide-stop" cx="100" cy="72.5" r="2.4"/>
        <g class="guide-scissors">
          <path d="M47 64 64 72.5M47 81 64 72.5"/>
          <circle cx="43" cy="60.5" r="3.2"/>
          <circle cx="43" cy="84.5" r="3.2"/>
        </g>
      </g>
    </svg>`,
  },
  {
    title: 'Stlač oba konce',
    text: 'Přelož arch podélně tiskem ven. Zatlač krátké konce k sobě, až se otvor rozevře a papír vytvoří kříž. Drž ho tak a přiklop listy.',
    drawing: `<svg viewBox="0 0 200 145" class="guide-open" aria-hidden="true">
      <defs>
        <clipPath id="guide-cross-clip"><rect class="guide-reveal" x="44" y="50" width="112" height="40"/></clipPath>
      </defs>
      <g class="guide-scene">
        <g clip-path="url(#guide-cross-clip)">
          <path class="guide-paper" d="M80 20h40v30h30v40h-30v30h-40v-30h-30v-40h30z"/>
          <path class="guide-crease" d="M80 50v40M120 50v40M80 50h40M80 90h40"/>
        </g>
        <path class="guide-arrow guide-arrow-left" d="M34 43h14m-5-4 5 4-5 4"/>
        <path class="guide-arrow guide-arrow-right" d="M166 43h-14m5-4-5 4 5 4"/>
      </g>
    </svg>`,
  },
  {
    title: 'Zavři sešit',
    text: 'Přiklop všechny čtyři listy k sobě tak, aby obálka zůstala vpředu. Zin je hotový a vejde se do kapsy.',
    drawing: `<svg viewBox="0 0 200 145" class="guide-close" aria-hidden="true">
      <g class="guide-scene">
        <g class="guide-book">
          <rect class="guide-page" x="88" y="30" width="68" height="94" rx="1"/>
          <rect class="guide-page" x="82" y="25" width="68" height="94" rx="1"/>
          <g class="guide-cover">
            <rect class="guide-paper" x="76" y="21" width="68" height="94" rx="1.5"/>
            <path class="guide-ink" d="M90 88h24M90 95h15"/>
          </g>
        </g>
      </g>
    </svg>`,
  },
];

export function foldGuideMarkup() {
  return `<section class="landing-guide" aria-labelledby="fold-guide-title">
    <header class="fold-guide-heading">
      <h2 id="fold-guide-title" tabindex="-1">Jak složit zin</h2>
      <p>Vytiskni PDF jednostranně na šířku ve skutečné velikosti (100&nbsp;%). Připrav si nůžky a rovnou hranu.</p>
    </header>
    <div class="fold-options">
    <figure class="fold-preview">
      <button type="button" class="fold-preview-open" aria-haspopup="dialog" aria-controls="fold-steps-dialog">
        ${steps[0].drawing}
        <span>Otevřít animovaný návod</span>
      </button>
      <figcaption>Čtyři kroky od archu k hotovému zinu</figcaption>
    </figure>
    <figure class="fold-video">
      <button type="button" class="fold-video-play">
        <img src="/demo/zine-fold-video.webp" alt="" width="960" height="540" loading="lazy" decoding="async">
        <span><span aria-hidden="true">▶</span> Přehrát videonávod</span>
      </button>
      <template>
        <iframe src="https://www.youtube-nocookie.com/embed/MKM3PfFhsbQ?autoplay=1"
          title="Jak složit osmistránkový zin z archu A4"
          referrerpolicy="strict-origin-when-cross-origin"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>
      </template>
      <figcaption>
        <span>Alison Spence Montillet</span>
        <a href="https://www.youtube.com/watch?v=MKM3PfFhsbQ" target="_blank" rel="noopener">Otevřít na YouTube</a>
      </figcaption>
    </figure>
    </div>
    <dialog id="fold-steps-dialog" class="fold-steps-dialog" aria-labelledby="fold-steps-title">
      <header class="dialog-heading">
        <h2 id="fold-steps-title">Jak složit zin krok za krokem</h2>
        <form method="dialog">
          <button type="submit" class="icon-button" aria-label="Zavřít animovaný návod" autofocus>${icon('close')}</button>
        </form>
      </header>
    <ol class="fold-steps">
      ${steps.map(({ title, text, drawing }, index) => `<li class="fold-step">
        <figure class="fold-figure">${drawing}</figure>
        <div class="fold-copy">
          <span class="fold-number">${String(index + 1).padStart(2, '0')}</span>
          <h3>${title}</h3>
          <p>${text}</p>
        </div>
      </li>`).join('')}
    </ol>
    </dialog>
  </section>`;
}

export function setupFoldGuide(landing) {
  const dialog = landing.querySelector('#fold-steps-dialog');
  landing.querySelector('.fold-preview-open').addEventListener('click', () => {
    dialog.scrollTop = 0;
    dialog.showModal();
  });
  const video = landing.querySelector('.fold-video');
  const play = video.querySelector('button');
  const template = video.querySelector('template');
  play.addEventListener('click', () => {
    const player = template.content.firstElementChild.cloneNode(true);
    play.after(player);
    play.hidden = true;
    player.focus({ preventScroll: true });
  });
  landing.addEventListener('close', () => {
    if (landing.open) return;
    video.querySelector('iframe')?.remove();
    play.hidden = false;
  });
}
