import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const html = await readFile('dist/index.html', 'utf8');
const match = html.match(/window.INKBYTE=(.*);<\/script>/);
if (!match) throw new Error('Build the catalogue with python build.py before preparing the storefront.');
const data = JSON.parse(match[1]);
if (data.products.length !== 223) throw new Error('Unexpected catalogue count; review the data before publishing.');
await mkdir('generated', { recursive: true });
await mkdir('public/runtime', { recursive: true });
await writeFile('generated/catalogue.json', JSON.stringify(data));
await cp('dist/assets', 'public/assets', { recursive: true });
for (const name of ['favicon.svg', 'favicon.png', 'favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'robots.txt', 'site.webmanifest']) {
  await cp(`dist/${name}`, `public/${name}`).catch(error => { if (error.code !== 'ENOENT') throw error; });
}
const scripts = [];
for (const name of ['artwork.js', 'cards.js', 'app.js']) {
  const source = await readFile(`dist/${name}`);
  const version = createHash('sha256').update(source).digest('hex').slice(0, 12);
  await writeFile(`public/runtime/${name}`, source);
  scripts.push(`/runtime/${name}?v=${version}`);
}
await writeFile('generated/runtime.json', JSON.stringify(scripts));
console.log(`Prepared ${data.products.length} products and their existing galleries for Next.js.`);
