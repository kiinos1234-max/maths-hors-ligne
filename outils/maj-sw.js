// Met à jour la liste des fichiers et la version du service worker.
// À lancer après chaque modification :  node outils/maj-sw.js
import { readFileSync, writeFileSync, readdirSync, statSync } from 'fs';
import { createHash } from 'crypto';
import { join, relative } from 'path';
const racine = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const garder = ['index.html', 'manifest.webmanifest', 'css', 'js', 'vendor', 'icons'];
const out = [];
const walk = (p) => statSync(p).isDirectory() ? readdirSync(p).forEach((f) => walk(join(p, f))) : out.push(p);
garder.forEach((g) => walk(join(racine, g)));
const fichiers = out.map((p) => relative(racine, p).split('\\').join('/')).filter((f) => !/\.(map|md)$/.test(f)).sort();
const h = createHash('sha256');
for (const f of fichiers) h.update(f).update(readFileSync(join(racine, f)));
const version = h.digest('hex').slice(0, 10);
let sw = readFileSync(join(racine, 'sw.js'), 'utf8');
sw = sw.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`)
  .replace(/const FICHIERS = \[[\s\S]*?\];/, `const FICHIERS = [/*LISTE*/\n${fichiers.map((f) => `  './${f}',`).join('\n')}\n];`);
writeFileSync(join(racine, 'sw.js'), sw);
console.log(`sw.js : ${fichiers.length} fichiers, version ${version}`);
