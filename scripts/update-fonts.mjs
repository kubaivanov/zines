import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const response = execFileSync('curl', ['--fail', '--silent', '--show-error', 'https://fonts.google.com/metadata/fonts'], {
  encoding: 'utf8',
  maxBuffer: 20 * 1024 * 1024,
});
const { familyMetadataList } = JSON.parse(response);
const catalog = familyMetadataList
  .filter(({ fonts }) => Object.keys(fonts).length)
  .map(({ family, category, subsets, fonts }) => [family, category, subsets.includes('latin-ext'), Object.keys(fonts)]);

if (catalog.length < 1000) throw new Error('Google Fonts vrátil neúplný katalog.');
const lines = catalog.map(family => `  ${JSON.stringify(family)}`).join(',\n');
writeFileSync(new URL('../src/font-catalog.json', import.meta.url), `[\n${lines}\n]\n`);
console.log(`Uloženo ${catalog.length} rodin.`);
