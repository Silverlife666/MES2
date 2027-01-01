import { readFile, writeFile, readdir } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const version = pkg.mesImportVersion;
if (!/^[a-zA-Z0-9._-]+$/.test(version || '')) throw new Error('Nieprawidlowa wersja importow.');
const write = process.argv.includes('--write');
const problems = [];
async function walk(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path)));
    else if (entry.name.endsWith('.js')) files.push(path);
  }
  return files;
}
async function update(path, transform) {
  const old = await readFile(path, 'utf8');
  const next = transform(old);
  if (next === old) return;
  if (write) await writeFile(path, next, 'utf8');
  else problems.push(relative(root, path));
}
const imports =
  /(\bfrom\s*|\bimport\s*(?:\(\s*)?)(['"])(\.{1,2}\/[^'"?#]+\.js)(?:\?[^'"#]*)?(['"])/g;
for (const path of await walk(join(root, 'src'))) {
  await update(path, (source) =>
    source.replace(
      imports,
      (_, prefix, quote, target, end) => prefix + quote + target + '?v=' + version + end,
    ),
  );
}
await update(join(root, 'index.html'), (s) =>
  s.replace(/src="\.\/src\/main\.js(?:\?[^"]*)?"/g, 'src="./src/main.js?v=' + version + '"'),
);
await update(join(root, 'sw.js'), (s) =>
  s
    .replace(/const IMPORT_VERSION = '[^']*';/, "const IMPORT_VERSION = '" + version + "';")
    .replace(/const CACHE = '[^']*';/, "const CACHE = 'emburn-mes-shell-" + version + "';"),
);
await update(join(root, 'src/releases.js'), (s) =>
  s.replace(/const CURRENT = '[^']*';/, "const CURRENT = '" + pkg.version + "';"),
);
if (problems.length) {
  console.error('Niespojne wersje importow:', problems.join(', '));
  process.exitCode = 1;
} else console.log('Importy:', version, write ? '(zapisano)' : '(zgodne)');
