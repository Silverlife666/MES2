import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function obsolete(files, manifest) {
  const packages = files.flatMap(path => {
    const match = /^desktop3\/(3\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))\/Emburn-MES-Desktop-\1\.zip$/.exec(path);
    if (!match) return [];
    const [, minor, patch] = match[1].split('.').map(Number);
    return [{ path, version: match[1], minor, patch }];
  }).sort((a, b) => b.minor - a.minor || b.patch - a.patch);

  // A package can be pushed before the manifest, or a release rolled back.
  if (packages[0]?.path !== manifest.path || packages[0]?.version !== manifest.version || !packages.length)
    throw new Error('Latest ZIP and desktop3-release.json disagree. Cleanup stopped.');
  return packages.slice(2).map(pkg => pkg.path);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const files = execFileSync('git', ['ls-files', '-z', '--', 'desktop3/'], { encoding: 'utf8' });
  const manifest = JSON.parse(readFileSync('desktop3-release.json', 'utf8'));
  const old = obsolete(files.split('\0'), manifest);
  if (old.length)
    execFileSync('git', ['rm', '--cached', '--sparse', '--', ...old], { stdio: 'inherit' });
  else console.log('No obsolete Desktop 3 packages.');
}
