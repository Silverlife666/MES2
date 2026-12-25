import { SourceTextModule } from 'node:vm';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const entry = new URL('../src/main.js?v=' + pkg.mesImportVersion, import.meta.url);
const modules = new Map();
const urlsByFile = new Map();

async function load(url) {
  if (url.protocol !== 'file:') throw new Error('Unexpected module: ' + url);
  const file = resolve(fileURLToPath(url));
  const previous = urlsByFile.get(file);
  if (previous && previous !== url.href) throw new Error('Duplicate module URL: ' + file);
  urlsByFile.set(file, url.href);
  if (!modules.has(url.href)) {
    modules.set(
      url.href,
      readFile(file, 'utf8').then(
        (source) => new SourceTextModule(source, { identifier: url.href }),
      ),
    );
  }
  return modules.get(url.href);
}

const main = await load(entry);
await main.link((specifier, parent) => load(new URL(specifier, parent.identifier)));
console.log('Połączono moduły:', modules.size);
