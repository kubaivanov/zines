import { PAPERS, sheetLayout } from './geometry.js';

const { width, height } = PAPERS.a4;
const { cut } = sheetLayout(PAPERS.a4);
const sheetWidth = 124;
const sheetHeight = Math.round(sheetWidth * height / width);
const left = 28;
const top = 16;
const middle = left + sheetWidth / 2;
const creaseY = top + sheetHeight / 2;
const quarter = sheetWidth * cut.x1 / width;

const steps = [
  {
    title: 'Přelož arch.',
    text: 'Přelož dlouhé hrany k sobě a papír rozevři. Přelož ho napříč, znovu rozevři a oba krátké okraje přehni ke středové rýze. Po rozložení máš osm polí.',
    drawing: `<rect class="guide-paper" x="${left}" y="${top}" width="${sheetWidth}" height="${sheetHeight}"/>
      <path class="guide-crease" d="M${left} ${creaseY}h${sheetWidth} ${[left + quarter, middle, left + 3 * quarter].map(x => `M${x} ${top}v${sheetHeight}`).join(' ')}"/>`,
  },
  {
    title: 'Udělej jeden střih.',
    text: 'Přelož arch napříč na polovinu. Od ohnuté hrany střihni po vodorovné rýze k první svislé rýze. Po rozevření řez prochází dvěma prostředními poli.',
    drawing: `<rect class="guide-paper" x="59" y="${top}" width="${sheetWidth / 2}" height="${sheetHeight}"/>
      <path class="guide-crease" d="M59 ${creaseY}h${sheetWidth / 2} M${59 + quarter} ${top}v${sheetHeight}"/>
      <path class="guide-cut" d="M59 ${creaseY}h${quarter}"/>
      <circle class="guide-stop" cx="${59 + quarter}" cy="${creaseY}" r="2.5"/>
      <path class="guide-line" d="M46 54l12 6-12 6"/>
      <circle class="guide-paper" cx="42" cy="52" r="4"/>
      <circle class="guide-paper" cx="42" cy="68" r="4"/>`,
  },
  {
    title: 'Stlač oba konce.',
    text: 'Přelož arch podélně tiskem ven. Zatlač krátké konce k sobě, až se otvor rozevře a papír vytvoří kříž.',
    drawing: `<path class="guide-paper" d="M50 60l40-30 40 30-40 30z"/>
      <path class="guide-line" d="M31 60h19m80 0h19"/>
      <path class="guide-cut" d="M14 60h11m-4-4 4 4-4 4m145-4h-11m4-4-4 4 4 4"/>`,
  },
  {
    title: 'Zavři sešit.',
    text: 'Přiklop všechny čtyři listy k sobě tak, aby obálka zůstala vpředu. Zin je hotový.',
    drawing: `<path class="guide-paper" d="M65 19h53v84H65z"/>
      <path class="guide-paper" d="M62 15h51v84H62z"/>
      <path class="guide-line" d="M70 15v84"/>
      <path class="guide-cut" d="M80 71h23m-23 7h15"/>`,
  },
];

export function foldGuideMarkup() {
  return `<section class="landing-guide" aria-labelledby="fold-guide-title">
    <header class="fold-guide-heading">
      <h2 id="fold-guide-title" tabindex="-1">Jak složit zin</h2>
      <p>Vytiskni PDF jednostranně na šířku ve skutečné velikosti (100&nbsp;%). Připrav si nůžky.</p>
    </header>
    <ol class="fold-instructions">
      ${steps.map(({ title, text, drawing }, index) => `<li>
        <svg viewBox="0 0 180 120" aria-hidden="true">${drawing}</svg>
        <div class="fold-instruction-heading"><span>0${index + 1}</span><h3>${title}</h3></div>
        <p>${text}</p>
      </li>`).join('')}
    </ol>
  </section>`;
}
