const steps = [
  {
    title: 'Přelož arch',
    text: 'Přelož dlouhé hrany k sobě a papír zase rozevři. Pak ho přelož napříč a oba krátké okraje přehni ke středové rýze. Po rozložení máš osm polí.',
    drawing: `<svg viewBox="0 0 180 130" class="guide-fold-sheet" aria-hidden="true">
      <rect class="guide-paper" x="22" y="18" width="136" height="94"/>
      <g class="guide-panel-numbers">
        ${['8', '1', '2', '3'].map((number, index) => `<text x="${39 + index * 34}" y="93">${number}</text>`).join('')}
      </g>
      <path class="guide-crease" d="M56 18v94M90 18v94M124 18v94M22 65h136"/>
      <g class="guide-fold-top">
        <rect class="guide-paper" x="22" y="18" width="136" height="47"/>
        <path class="guide-crease" d="M56 18v47M90 18v47M124 18v47"/>
        <g class="guide-panel-numbers">
          ${['7', '6', '5', '4'].map((number, index) => `<text x="${39 + index * 34}" y="44">${number}</text>`).join('')}
        </g>
      </g>
      <path class="guide-crease guide-crease-hot" d="M22 65h136"/>
    </svg>`,
  },
  {
    title: 'Udělej jeden střih',
    text: 'Přelož arch napříč na polovinu. Od ohnuté hrany střihni po vodorovné rýze k první svislé rýze. Po rozevření vede řez jen dvěma prostředními poli.',
    drawing: `<svg viewBox="0 0 180 130" class="guide-cut" aria-hidden="true">
      <rect class="guide-paper" x="60" y="18" width="60" height="94"/>
      <path class="guide-crease" d="M60 65h60M90 18v94"/>
      <path class="guide-cut-line" d="M60 65h30"/>
      <circle class="guide-stop" cx="90" cy="65" r="2.6"/>
      <g class="guide-scissors">
        <path d="M40 65 52 59M40 65 52 71"/>
        <circle cx="36" cy="61" r="3.4"/><circle cx="36" cy="69" r="3.4"/>
      </g>
    </svg>`,
  },
  {
    title: 'Stlač oba konce',
    text: 'Přelož arch podélně tiskem ven. Zatlač krátké konce k sobě, až se otvor rozevře a papír vytvoří kříž. Drž ho tak a přiklop listy.',
    drawing: `<svg viewBox="0 0 180 130" class="guide-open" aria-hidden="true">
      <path class="guide-arm guide-arm-left" d="M34 65h38"/>
      <path class="guide-arm guide-arm-right" d="M108 65h38"/>
      <path class="guide-arrow" d="M18 65h12m-5-4 5 4-5 4"/>
      <path class="guide-arrow" d="M162 65h-12m5-4-5 4 5 4"/>
      <g class="guide-wings">
        <path class="guide-paper" d="M72 65 90 43l18 22-18 22z"/>
        <path class="guide-crease" d="M72 65h36"/>
      </g>
    </svg>`,
  },
  {
    title: 'Zavři sešit',
    text: 'Přiklop všechny čtyři listy k sobě tak, aby obálka zůstala vpředu. Zin je hotový a vejde se do kapsy.',
    drawing: `<svg viewBox="0 0 180 130" class="guide-close" aria-hidden="true">
      <rect class="guide-paper" x="86" y="24" width="56" height="88"/>
      <path class="guide-crease" d="M92 24v88M98 24v88"/>
      <rect class="guide-paper" x="78" y="19" width="56" height="89"/>
      <path class="guide-crease" d="M84 19v89M90 19v89"/>
      <g class="guide-cover">
        <rect class="guide-paper" x="65" y="13" width="56" height="92"/>
        <path class="guide-cut-line" d="M79 77h22M79 84h14"/>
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
  </section>`;
}

export function setupFoldGuide(landing) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const steps = [...landing.querySelectorAll('.fold-step')];
  if (!steps.length) return;
  if (reduced.matches) {
    for (const step of steps) step.dataset.inview = '';
    return;
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.dataset.inview = '';
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.45 });
  for (const step of steps) observer.observe(step);
}
