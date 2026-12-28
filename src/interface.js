import { PAPERS } from './geometry.js';
import { icon } from './icons.js';
import { DEFAULT_PHOTO_BORDER, DEFAULT_TITLE_GAP } from './project.js';

export function escape(text) {
  return String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

export function options(items, selected) {
  return Object.entries(items).map(([key, label]) => `<option value="${escape(key)}" ${key === selected ? 'selected' : ''}>${escape(label)}</option>`).join('');
}

function uiSelect(id, label, items, selected, hideLabel = false) {
  return `<ui-select id="${id}" default-value="${selected}" align-item-with-trigger="false">
    <ui-select-label${hideLabel ? ' class="sr-only"' : ''}>${label}</ui-select-label>
    <ui-select-trigger><button type="button" class="button select-trigger"><ui-select-value></ui-select-value>${icon('down', 12)}</button></ui-select-trigger>
    <ui-select-content class="editor-select-list" align="start" side-offset="4" hidden>
      ${Object.entries(items).map(([key, name]) => `<ui-select-item value="${escape(key)}">${escape(name)}</ui-select-item>`).join('')}
    </ui-select-content>
  </ui-select>`;
}

function stickerFab() {
  return `<ui-popover id="dock-stickers" aria-label="Nálepky">
    <ui-popover-trigger><button type="button" class="sticker-fab-button" aria-label="Nálepky" title="Nálepky">${icon('sticker')}</button></ui-popover-trigger>
    <ui-popover-content class="dock-popup" side="top" align="end" side-offset="10" collision-padding="12" initial-focus="none" hidden>
      <div class="dock-popup-heading">
        <ui-popover-title>Nálepky</ui-popover-title>
        <ui-popover-close><button class="icon-button" aria-label="Zavřít: Nálepky">${icon('close', 14)}</button></ui-popover-close>
      </div>
      <div class="dock-panel" id="dock-stickers-panel"></div>
    </ui-popover-content>
  </ui-popover>`;
}

export function iconChoices(label, prop, choices, current, showLabels = false) {
  return `<div class="field">${label}<div class="icon-group" role="group" aria-label="${label}">
    ${Object.entries(choices).map(([key, [name, glyph]]) => `<ui-button><button type="button" class="icon-button${showLabels ? ' choice-labeled' : ''}" data-choice="${prop}" data-value="${key}" aria-label="${name}" title="${name}" aria-pressed="${key === String(current)}">${icon(glyph)}${showLabels ? ` ${escape(name)}` : ''}</button></ui-button>`).join('')}
  </div></div>`;
}

export function studioMarkup() {
  return `
    <header class="masthead">
      <div class="mast-left">
        <button type="button" class="brand" id="open-landing" aria-label="Zines – zpět na úvod"><span>zines</span></button>
        <button type="button" class="zin-name" id="name-zin" title="Přejmenovat zin"><span id="zin-name">Můj zin</span></button>
        <input class="zin-name-edit" id="zin-name-edit" hidden maxlength="100" aria-label="Název zinu" placeholder="Můj zin">
      </div>
      <div class="mast-actions">
        ${uiSelect('view-mode', 'Zobrazení', {
          edit: 'Editor', grid: 'Všechny stránky', sheet: 'Tiskový arch', book: 'Listování',
        }, 'edit', true)}
        <ui-button id="project-button"><button class="button subtle top-icon" id="open-project" aria-label="Projekt a šablony" title="Projekt a šablony">${icon('settings')} <span>Projekt</span></button></ui-button>
        <ui-button id="export-button" pending-announcement="Připravuji PDF"><button class="button primary" id="export">${icon('download')} <span data-show="idle">Stáhnout PDF</span><span data-show="pending">Připravuji PDF…</span></button></ui-button>
      </div>
    </header>
    <main class="studio">
      <div id="project-settings" class="sidebar">
        <section>
          <div class="section-kicker">01 / PÍSMO</div>
          <h2>Písmo zinu</h2>
          <div id="project-presets" class="preset-list" role="group" aria-label="Připravené dvojice písem"></div>
          <button class="button save-template" id="open-type">${icon('headline')} Vlastní písma a řezy</button>
        </section>
        <section class="library">
          <div class="section-kicker">02 / TEXT</div>
          <h2>Vzhled textu</h2>
          <div id="project-text-style"></div>
        </section>
        <section class="library">
          <div class="section-kicker">03 / MEZERY</div>
          <h2>Mezery a okraje</h2>
          <ui-field class="field project-slider">
            <ui-slider id="title-gap" min="0" max="12" step="1" default-value="${DEFAULT_TITLE_GAP}">
              <div class="range-caption"><ui-field-label>Mezera mezi nadpisem a popiskem</ui-field-label><ui-slider-value></ui-slider-value></div>
              <ui-slider-control><ui-slider-track><ui-slider-indicator></ui-slider-indicator><ui-slider-thumb></ui-slider-thumb></ui-slider-track></ui-slider-control>
            </ui-slider>
          </ui-field>
          <ui-field class="field project-slider">
            <ui-slider id="photo-border" min="0" max="10" step="0.1" default-value="${DEFAULT_PHOTO_BORDER}">
              <div class="range-caption"><ui-field-label>Šířka okraje fotek</ui-field-label><ui-slider-value></ui-slider-value></div>
              <ui-slider-control><ui-slider-track><ui-slider-indicator></ui-slider-indicator><ui-slider-thumb></ui-slider-thumb></ui-slider-track></ui-slider-control>
            </ui-slider>
            <p class="hint">Platí pro zapnuté okraje a mezery. Fotky na spad zůstanou bez okraje.</p>
          </ui-field>
        </section>
        <section class="library">
          <div class="section-kicker">04 / STRÁNKA</div>
          <h2>Formát a tisk</h2>
          <div class="field">${uiSelect('paper', 'Formát papíru', Object.fromEntries(Object.entries(PAPERS).map(([key, item]) => [key, item.label])), 'a4')}</div>
          <div class="project-actions">
            <button class="button subtle" id="open-guide">${icon('help')} Jak složit</button>
            <button class="button subtle" id="open-reverse">${icon('sheet')} Druhá strana</button>
          </div>
        </section>
        <section class="library">
          <div class="section-kicker">05 / ŠABLONY</div>
          <h2>Šablony a nový zin</h2>
          <div id="templates" class="templates"></div>
          <button class="button save-template" id="save-template">${icon('plus')} Uložit jako šablonu</button>
          <div class="template-transfer">
            <label class="button subtle bulk-upload">${icon('upload')} Import šablony<input type="file" id="import-template" accept="application/json,.json"></label>
            <button class="button subtle" id="export-template">${icon('download')} Export šablony</button>
          </div>
          <button class="button subtle new-project" id="new-project">${icon('plus')} Nový zin</button>
        </section>
        <div class="sidebar-note"><span class="status-dot"></span><span id="save-status" role="status">Uloženo v tomto prohlížeči</span></div>
      </div>
      <aside class="page-rail">
        <nav id="page-rail" aria-label="Stránky a dvoustrany"></nav>
        <ui-alert-dialog id="reset-dialog">
          <ui-alert-dialog-trigger><button class="button subtle reset-zine" id="reset-zine">${icon('reset')} Vymazat zin</button></ui-alert-dialog-trigger>
          <ui-alert-dialog-backdrop class="confirm-backdrop" hidden></ui-alert-dialog-backdrop>
          <ui-alert-dialog-content class="confirm-content" hidden>
            <ui-alert-dialog-title>Vymazat celý zin?</ui-alert-dialog-title>
            <ui-alert-dialog-description>Smažou se všechny fotky, texty, nálepky a nastavení rozepsaného zinu. Vlastní uložené šablony zůstanou.</ui-alert-dialog-description>
            <div class="dialog-actions">
              <ui-alert-dialog-close><button class="button subtle">Zrušit</button></ui-alert-dialog-close>
              <ui-alert-dialog-close value="confirm" data-agent-confirm="Smaže všechny fotky, texty, nálepky a nastavení rozepsaného zinu."><button class="button danger">Vymazat obsah zinu</button></ui-alert-dialog-close>
            </div>
          </ui-alert-dialog-content>
        </ui-alert-dialog>
      </aside>
      <section class="workspace" aria-label="Náhled zinu">
        <h1 class="sr-only">Editor zinu</h1>
        <div id="preview"></div>
        <div class="sticker-dock">${stickerFab()}</div>
      </section>
      <aside id="text-editor" class="inspector" aria-label="Texty a vzhled stránky"></aside>
      <section id="page-controls" class="page-controls" aria-label="Fotografie a nastavení stránky">
        <ui-file-input id="page-photo-picker" multiple accept="image/*,.heic,.heif" data-agent-hidden></ui-file-input>
        <div id="dock-main"></div>
      </section>
    </main>
    <p id="toast" class="toast" role="status" hidden></p>
    <dialog id="project-dialog" aria-labelledby="project-title">
      <div class="dialog-heading"><div><div class="section-kicker">DÍLNA / NASTAVENÍ</div><h2 id="project-title">Projekt a šablony</h2></div><button class="icon-button" data-close aria-label="Zavřít">${icon('close')}</button></div>
    </dialog>
    <dialog id="type-dialog" aria-labelledby="type-title">
      <div class="dialog-heading"><div><div class="section-kicker">CELÝ ZIN / 08 STRÁNEK</div><h2 id="type-title">Typografie</h2></div><button class="icon-button" data-close aria-label="Zavřít">${icon('close')}</button></div>
       <p class="hint">Písma platí pro všech osm stránek.</p>
      <div id="project-type"></div>
    </dialog>
    <dialog id="sticker-dialog" aria-labelledby="sticker-title">
      <div class="dialog-heading"><div><div class="section-kicker">PAPÍROVÉ NÁLEPKY</div><h2 id="sticker-title">Vyber nálepku</h2></div><button class="icon-button" data-close aria-label="Zavřít">${icon('close')}</button></div>
      <div class="sticker-sets icon-group" id="sticker-sets" role="group" aria-label="Sada nálepek"></div>
      <div class="sticker-grid" id="sticker-grid"></div>
    </dialog>
    <dialog id="guide" aria-labelledby="guide-title">
      <div class="dialog-heading"><div><div class="section-kicker">DÍLNA / 01</div><h2 id="guide-title">Jak složit zin</h2></div><button class="icon-button" data-close aria-label="Zavřít">${icon('close')}</button></div>
      <div class="fold-diagram" aria-label="Horní řada vzhůru nohama: 7, 6, 5, 4. Dolní řada: 8, 1, 2, 3. Řez mezi prostředními sloupci.">
        <span>7</span><span>6</span><span>5</span><span>4</span><span>8</span><span>1</span><span>2</span><span>3</span><i></i>
      </div>
      <ol class="guide-steps">
        <li>Vytiskni jednostranně na šířku, ve <strong>skutečné velikosti (100 %)</strong>.</li>
        <li>Přelož arch podélně a rozevři ho. Udělej svislou rýhu uprostřed a oba kratší okraje přehni k ní. Po rozevření uvidíš osm polí.</li>
        <li>Přelož arch napříč po svislé středové rýze. Od ohnuté hrany střihni po vodorovné rýze jen k první svislé rýze. Po rozevření vede řez přes <strong>dva prostřední sloupce</strong>.</li>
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
        <div class="dialog-heading"><h2 id="replace-title">Nahradit rozepsaný zin?</h2><button class="icon-button" value="cancel" aria-label="Zavřít">${icon('close')}</button></div>
        <p>Nový zin nahradí rozepsaný projekt. Pokud si ho chceš nechat pro tisk, nejdřív si stáhni PDF.</p>
        <div class="dialog-actions"><button class="button subtle" value="cancel" autofocus>Zrušit</button><button class="button primary" value="apply">Nahradit zin</button></div>
      </form>
    </dialog>
    <dialog id="reverse-dialog" aria-labelledby="reverse-title">
      <div class="dialog-heading"><div><div class="section-kicker">OBOUSTRANNÝ TISK</div><h2 id="reverse-title">Druhá strana</h2></div><button class="icon-button" data-close aria-label="Zavřít">${icon('close')}</button></div>
      <p class="hint">Jedna fotka přes celou stránku na šířku, s nadpisem a popiskem jako na stránkách zinu. Export PDF bude mít dvě stránky — arch zinu a druhou stranu. Při tisku zvol oboustranný tisk s převracením na krátké hraně.</p>
      <div id="reverse-editor"></div>
    </dialog>
    <dialog id="reverse-remove-dialog" aria-labelledby="reverse-remove-title">
      <form method="dialog">
        <div class="dialog-heading"><h2 id="reverse-remove-title">Odebrat druhou stranu?</h2><button class="icon-button" value="cancel" aria-label="Zavřít">${icon('close')}</button></div>
        <p>Fotka a texty druhé strany se smažou. Stránky zinu zůstanou beze změny.</p>
        <div class="dialog-actions"><button class="button subtle" value="cancel" autofocus>Zrušit</button><button class="button danger" value="confirm">Odebrat druhou stranu</button></div>
      </form>
    </dialog>
    <dialog id="font-dialog" class="font-dialog" aria-labelledby="font-title">
      <div class="dialog-heading"><div><div class="section-kicker">TYPOGRAFIE / GOOGLE FONTS</div><h2 id="font-title">Vybrat písmo</h2></div><button class="icon-button" data-close aria-label="Zavřít">${icon('close')}</button></div>
      <label class="field">Rodina nebo styl <input type="search" id="font-search" placeholder="Např. Fraunces, serif, mono…" autofocus></label>
      <div class="font-filters">
        <label class="field">Typ písma <select id="font-category">
          ${options({ '': 'Všechny typy', Serif: 'Patkové', 'Sans Serif': 'Bezpatkové', Display: 'Výrazné', Handwriting: 'Rukopisné', Monospace: 'Psací stroj / mono' })}
        </select></label>
        <label class="checkbox"><input type="checkbox" id="font-czech"> Česká diakritika</label>
      </div>
      <div class="font-sample"><span id="font-sample-name"></span><p id="font-sample-text">Příliš žluťoučký kůň</p></div>
      <p class="font-count" id="font-count" aria-live="polite"></p>
      <div class="font-results" id="font-results"></div>
      <div class="font-pagination"><button id="font-prev" class="button subtle">${icon('left')} Zpět</button><button id="font-next" class="button subtle">Další ${icon('chevron')}</button></div>
    </dialog>`;
}
