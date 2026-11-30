import { PAPERS } from './geometry.js';
import { icon } from './icons.js';
import { LAYOUTS, THEMES } from './project.js';

export function escape(text) {
  return String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

export function options(items, selected) {
  return Object.entries(items).map(([key, label]) => `<option value="${escape(key)}" ${key === selected ? 'selected' : ''}>${escape(label)}</option>`).join('');
}

export function studioMarkup() {
  return `
    <header class="masthead">
      <a class="brand" href="./" aria-label="Zajn, úvod editoru"><img src="/mark.svg" alt="" width="34" height="34"><span>zajn<span class="brand-dot">.</span></span></a>
      <span class="mast-tag">MALÁ ZINOVÁ DÍLNA</span>
      <div class="mast-actions">
        <button class="button subtle" id="open-project">${icon('grid')} <span>Projekt a šablony</span></button>
        <button class="button subtle" id="open-guide">${icon('help')} <span>Jak složit</span></button>
        <button class="button primary" id="export">${icon('download')} <span>Stáhnout PDF</span></button>
      </div>
    </header>
    <main class="studio">
      <div id="project-settings" class="sidebar">
        <section>
          <div class="section-kicker">01 / PŘÍPRAVA</div>
          <h2>Projekt</h2>
          <label class="field">Název zinu <input id="project-name" maxlength="100" placeholder="Můj zin"></label>
          <label class="field">Formát papíru <select id="paper">${options(Object.fromEntries(Object.entries(PAPERS).map(([key, item]) => [key, item.label])))}</select></label>
          <label class="checkbox"><input type="checkbox" id="guides"> Značky řezu a ohybu</label>
        </section>
        <section class="library">
          <div class="section-kicker">02 / INSPIRACE</div>
          <h2>Šablony</h2>
          <div id="templates" class="templates"></div>
          <button class="button save-template" id="save-template">${icon('plus')} Uložit jako šablonu</button>
        </section>
        <div class="sidebar-note"><span class="status-dot"></span><span id="save-status" role="status">Uloženo v tomto prohlížeči</span></div>
      </div>
      <section class="workspace" aria-label="Náhled zinu">
        <div class="workspace-header">
          <div class="workspace-kicker"><span class="index-stamp">◆</span> ZINOVÁ DÍLNA / <span id="paper-tag">A4</span></div>
          <h1>Pracovní stůl<span>.</span></h1>
          <p>Vlastní fotky, osm stránek, jeden list papíru.</p>
        </div>
        <div class="viewbar">
          <div class="view-buttons" role="group" aria-label="Zobrazení">
            <button data-view="edit" aria-pressed="true">${icon('edit')} Editor</button>
            <button data-view="grid" aria-pressed="false">${icon('grid')} Všechny stránky</button>
            <button data-view="sheet" aria-pressed="false">${icon('sheet')} Tiskový arch</button>
            <button data-view="book" aria-pressed="false">${icon('book')} Listování</button>
          </div>
          <label class="button bulk-upload">${icon('upload')} Přidat fotky <input type="file" id="bulk-photos" accept="image/*" multiple></label>
          <span id="view-meta"></span>
        </div>
        <div id="preview"></div>
        <div class="workspace-footer"><span>✦ &nbsp; VYROBENO DOMA</span><span>ZAJN.CZ / 01</span></div>
      </section>
      <aside id="inspector" class="inspector" aria-label="Úpravy stránky"></aside>
    </main>
    <p id="toast" class="toast" role="status" hidden></p>
    <dialog id="project-dialog" aria-labelledby="project-title">
      <div class="dialog-heading"><div><div class="section-kicker">DÍLNA / NASTAVENÍ</div><h2 id="project-title">Projekt a šablony</h2></div><button class="icon-button" data-close aria-label="Zavřít">${icon('close')}</button></div>
    </dialog>
    <dialog id="guide" aria-labelledby="guide-title">
      <div class="dialog-heading"><div><div class="section-kicker">DÍLNA / 01</div><h2 id="guide-title">Jak složit zin</h2></div><button class="icon-button" data-close aria-label="Zavřít">${icon('close')}</button></div>
      <div class="fold-diagram" aria-label="Horní řada vzhůru nohama: 7, 6, 5, 4. Dolní řada: 8, 1, 2, 3. Řez mezi prostředními sloupci.">
        <span>7</span><span>6</span><span>5</span><span>4</span><span>8</span><span>1</span><span>2</span><span>3</span><i></i>
      </div>
      <ol class="guide-steps">
        <li>Vytiskni jednostranně na šířku, ve <strong>skutečné velikosti (100 %)</strong>.</li>
        <li>Přelož list napůl podélně, rozevři ho a přelož napůl napříč. Kratší kraje ještě přehni dovnitř ke středu, abys získal osm polí.</li>
        <li>V rozloženém archu prořízni čáru uprostřed, jen přes <strong>dva prostřední sloupce</strong>.</li>
        <li>Přehni list podélně tiskem ven a zatlač kratší konce k sobě, až se řez otevře do kříže. Slož stránky k sobě tak, aby obálka byla vpředu.</li>
      </ol>
      <button id="test-pdf" class="button primary">${icon('download')} Stáhnout očíslovaný test</button>
      <div class="hint" id="test-status" role="status"></div>
    </dialog>
    <dialog id="template-dialog" aria-labelledby="template-title">
      <form id="template-form">
        <div class="dialog-heading"><div><div class="section-kicker">VLASTNÍ ŠABLONY</div><h2 id="template-title">Uložit šablonu</h2></div><button type="button" class="icon-button" data-close aria-label="Zavřít">${icon('close')}</button></div>
        <p>Šablona uloží rozložení, barvy a typografii všech osmi stránek. Text i fotky se do ní nepřenášejí.</p>
        <label class="field">Název šablony <input id="template-name" required maxlength="45" placeholder="Např. Městský zin" autofocus></label>
        <button class="button primary" type="submit">Uložit šablonu ${icon('check')}</button>
      </form>
    </dialog>
    <dialog id="replace-dialog" aria-labelledby="replace-title">
      <form method="dialog">
        <div class="dialog-heading"><h2 id="replace-title">Použít šablonu?</h2><button class="icon-button" value="cancel" aria-label="Zavřít">${icon('close')}</button></div>
        <p>Nová šablona nahradí obsah tohoto zinu. Pokud si chceš současnou verzi nechat pro tisk, nejdřív si stáhni PDF.</p>
        <div class="dialog-actions"><button class="button subtle" value="cancel" autofocus>Zrušit</button><button class="button primary" value="apply">Použít šablonu</button></div>
      </form>
    </dialog>
    <dialog id="font-dialog" class="font-dialog" aria-labelledby="font-title">
      <div class="dialog-heading"><div><div class="section-kicker">TYPOGRAFIE / GOOGLE FONTS</div><h2 id="font-title">Vybrat písmo</h2></div><button class="icon-button" data-close aria-label="Zavřít">${icon('close')}</button></div>
      <label class="field">Rodina nebo styl <input type="search" id="font-search" placeholder="Např. Fraunces, serif, mono…" autofocus></label>
      <label class="checkbox"><input type="checkbox" id="font-czech"> Jen rodiny s českou diakritikou</label>
      <p class="font-count" id="font-count" aria-live="polite"></p>
      <div class="font-results" id="font-results"></div>
      <div class="font-pagination"><button id="font-prev" class="button subtle">${icon('left')} Zpět</button><button id="font-next" class="button subtle">Další ${icon('chevron')}</button></div>
    </dialog>`;
}

export function appearanceMarkup(page) {
  return `
    <label class="field">Rozložení <select data-prop="layout">${options(LAYOUTS, page.layout)}</select></label>
    <div class="field">Barva stránky
      <div class="swatches" role="group" aria-label="Barva stránky">
        ${Object.entries(THEMES).map(([key, theme]) => `<button type="button" class="swatch" data-theme="${key}" style="--swatch:${theme.paper}" aria-pressed="${page.theme === key}" aria-label="${theme.label}" title="${theme.label}"></button>`).join('')}
      </div>
    </div>`;
}
