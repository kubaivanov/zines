# Zajn

Česká dílna pro osmistránkové ziny z jediného listu. Nabízí retro šablony, vlastní šablony, texty a fotografie, katalog Google Fonts, čtecí náhled a tiskové PDF. Obrázky, texty a šablony se ukládají do IndexedDB v prohlížeči. Vybraná písma se načítají z Google Fonts; text zinu se do těchto požadavků nepřidává.

## Spuštění

S Node.js 22.12+ nebo 24:

```sh
npm ci
npm run dev
npm test
npm run build
```

Obsah `dist/` lze nasadit na statický hosting s HTTPS a připojit k němu doménu `zajn.cz`. `npm run fonts:update` stáhne nový katalog rodin a řezů Google Fonts.

## Tisk a složení

- Jedna stránka PDF na šířku, přesně A4, A3 nebo US Letter. Panely jsou v PDF v bezztrátovém rastru kolem 300 DPI, značky řezu a ohybu jsou vektorové.
- Nahoře jsou stránky `7 6 5 4` otočené o 180°, dole `8 1 2 3` vzpřímeně. Řez je po vodorovném středovém přehybu mezi první a třetí svislou rýhou.
- Tiskni jednostranně a na 100 % / ve skutečné velikosti. V dialogu **Jak složit** je očíslovaný kontrolní PDF arch s úsečkou o délce 50 mm. Na domácí tiskárně bez bezokrajového režimu se může oříznout barva na okrajích papíru; důležitý text drží editor uvnitř 5mm bezpečné zóny.

Referencí pro skládání a tiskové rozložení byl [Dirty Little Zine](https://dirtylittlezine.com/).
