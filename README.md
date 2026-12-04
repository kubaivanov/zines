# <img src="public/favicon.svg" alt="" width="42" height="42" align="absmiddle"> Zines

**Osm stran, jeden arch papíru, jeden střih.**

Zines je česká webová dílna pro tvorbu malých fotozinů. Poskládej fotky a texty v prohlížeči, stáhni tiskové PDF a doma ho přeměň v kapesní sešit. Hodí se na fotopříběh z výletu, roční výběr snímků nebo malý náklad pro přátele.

![Afterglow: otevřený fotozin s večerní ulicí v Kjótu a krátkým popiskem](public/demo/zines/afterglow.webp)

*Afterglow — jedna z ukázek v galerii Ziny z dílny.*

## Od fotek k hotovému zinu

1. Na úvodní stránce klikni na **Vytvořit zin**, nebo zvol **Novoroční zin 2026**. Šablona 2026 ze sedmi fotek sestaví fotoknihu: první snímek se ukáže uvnitř číslic na černé obálce, druhý vyplní vnitřní dvojstranu.
2. V editoru uprav rozložení fotek, přidej nadpisy, popisky nebo nálepky a projdi si zin v čtecím náhledu. Typografii můžeš nastavit pro celý zin. Vlastní šablony lze ukládat, exportovat a importovat jako JSON.
3. Klikni na **Stáhnout PDF**. Zines uspořádá všech osm stran na jeden arch, aby po složení následovaly ve správném pořadí.

Rozpracovaný zin, fotky a vlastní šablony se ukládají do IndexedDB v prohlížeči. Aplikace nemá účet ani serverové úložiště. Písma se načítají z Google Fonts; text zinu se v těchto požadavcích neposílá.

Při první návštěvě si můžeš vybrat **Odmítnout cookies** (jen návštěvnost v režimu PostHog cookieless) nebo **Přijmout vše** (návštěvnost a vybrané akce v editoru). Volbu lze kdykoliv změnit v patičce pod **Nastavení cookies**. Pro sestavení s měřením nastav `VITE_POSTHOG_KEY` na projektový klíč PostHogu (`phc_…`) a `VITE_POSTHOG_HOST` na `https://eu.i.posthog.com`. V Cloudflare Workers Builds patří tyto hodnoty mezi proměnné pro sestavení. Bez nich se měření nezapne a lišta se nezobrazí. Pro základní režim musí být v projektu PostHogu zapnuté **Web analytics → Enable cookieless tracking**.

## Tisk a složení

- **Papír:** A4, A3 nebo US Letter. Tiskni jednostranně, na šířku, ve skutečné velikosti (**100 %**). Vypni volbu „Přizpůsobit stránce“.
- **Zkouška:** V editoru otevři **Jak složit → Stáhnout očíslovaný test**. Získáš arch s čísly stran, značkami a kontrolní úsečkou o délce 50 mm. Finální PDF je bez značek.
- **Složení:** Udělej přehyby na osm polí a střihni po vodorovné středové rýze přes dva prostřední sloupce. Pak přelož arch podélně tiskem ven, stlač kratší konce k sobě a přiklop listy k obálce. Pohyb papíru krok za krokem ukazuje animovaný návod na úvodní stránce.

Pokud tiskárna netiskne až k okraji, může oříznout část fotky nebo podkladu. Editor při sazbě textu počítá s 5mm bezpečnou zónou.

## Lokální spuštění

Potřebuješ **Node.js 22.12+ (řada 22) nebo Node.js 24** a npm.

```sh
git clone https://github.com/kubaivanov/zines.git
cd zines
npm ci
npm run dev
```

Otevři adresu vypsanou Vite, výchozí je `http://127.0.0.1:5173`.

| Příkaz | Co dělá |
| --- | --- |
| `npm test` | Ověří tiskové rozložení a chování projektu a šablon. |
| `npm run build` | Vytvoří produkční soubory v `dist/`. |
| `npm run preview` | Spustí lokální náhled sestavené aplikace. |
| `npm run fonts:update` | Aktualizuje katalog rodin a řezů Google Fonts. |

## Nasazení na Cloudflare

Projekt je připravený pro [Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/). `wrangler.jsonc` publikuje výstup Vite z `dist/` pod názvem `zines`. Aplikace nepotřebuje serverový Worker, databázi ani vlastní proměnné prostředí.

V Cloudflare otevři **Workers & Pages → Create application → Import a repository** a vyber `kubaivanov/zines`. Nastav:

| Nastavení | Hodnota |
| --- | --- |
| Worker name | `zines` |
| Production branch | `main` |
| Root directory | kořen repozitáře |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |

Verzi Node.js pro sestavení určuje `.node-version`. Po propojení repozitáře Cloudflare při každém pushi do `main` vytvoří nové nasazení. Vlastní doménu lze přidat v **Settings → Domains & Routes**.

Pro ruční nasazení ze složky projektu:

```sh
npm ci
npm run build
npx wrangler login
npx wrangler deploy
```

Rozpracované ziny z jiné adresy se na novou doménu automaticky nepřenesou. Prohlížeč pro každou adresu drží samostatnou IndexedDB.

## Jak to funguje

Zines používá JavaScript, Vite a webové komponenty [`@ui-sdk/web`](https://ui-sdk.dev/). Náhled a tiskový export sdílejí vykreslování na Canvasu.

| Soubor | Odpovědnost |
| --- | --- |
| [`src/project.js`](src/project.js) | Datový model zinu, rozložení stran a šablony. |
| [`src/geometry.js`](src/geometry.js) | Rozměry archu, pozice panelů a střihu. |
| [`src/render.js`](src/render.js) | Kreslení textu, fotek a nálepek na Canvas. |
| [`src/pdf.js`](src/pdf.js) | Export přes jsPDF; každý panel se vkládá jako bezztrátové PNG při přibližně 300 DPI. |
| [`src/storage.js`](src/storage.js) | Ukládání a obnovení rozepsaného zinu a šablon v IndexedDB. |

Na archu jsou nahoře strany `7 6 5 4` otočené o 180°, dole `8 1 2 3` vzpřímeně. Strana 1 je přední obálka, strana 8 zadní.

## Autor

Vytvořil [Jakub Ivanov](https://jakubivanov.cz/). Referencí pro skládání a tiskové rozložení byl [Dirty Little Zine](https://dirtylittlezine.com/). Ukázkové snímky zinů vznikly pomocí generování a úprav obrázků v Codexu.
