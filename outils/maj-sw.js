// Met à jour la liste des fichiers et les versions du service worker.
// À lancer après chaque modification :  node outils/maj-sw.js
// La liste vient de git (fichiers suivis = fichiers publiés) : un nouveau fichier doit d'abord être ajouté (git add).
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { execSync } from 'child_process';
import { createHash } from 'crypto';
import { join } from 'path';
import { fileURLToPath } from 'url';
const racine = fileURLToPath(new URL('..', import.meta.url));
// ni documentation, ni cartes de sources, ni textes de licence
const liste = (options) => execSync(`git ls-files -z ${options} -- index.html manifest.webmanifest css js vendor icons`, { cwd: racine, encoding: 'utf8' })
  .split('\0').filter((f) => f && !/\.(md|map)$|(licen[cs]e|notice)[^/]*\.txt$/i.test(f));
// pas un fichier effacé mais encore suivi
const fichiers = liste('').filter((f) => existsSync(join(racine, f)));
// un fichier pas encore ajouté à git ne serait pas mis en cache et manquerait hors ligne : on prévient
const oublies = liste('--others --exclude-standard');
if (oublies.length) console.warn(`ATTENTION, pas encore suivis par git, donc absents du cache hors ligne : ${oublies.join(', ')}\n  -> « git add » de ces fichiers, puis relance « node outils/maj-sw.js ».`);
const gros = (f) => /\.(onnx|wasm)$/.test(f); // même règle que estGros dans sw.js
const empreinte = (liste) => {
  const h = createHash('sha256');
  for (const f of liste) h.update(f).update(readFileSync(join(racine, f)));
  return h.digest('hex').slice(0, 10);
};
const version = empreinte(fichiers.filter((f) => !gros(f)));
const versionGros = empreinte(fichiers.filter(gros));
let sw = readFileSync(join(racine, 'sw.js'), 'utf8');
sw = sw.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`)
  .replace(/const VERSION_GROS = '[^']*';/, `const VERSION_GROS = '${versionGros}';`)
  .replace(/const FICHIERS = \[[\s\S]*?\];/, `const FICHIERS = [/*LISTE*/\n${fichiers.map((f) => `  './${f}',`).join('\n')}\n];`);
writeFileSync(join(racine, 'sw.js'), sw);
console.log(`sw.js : ${fichiers.length} fichiers, version du code ${version}, version du modèle ${versionGros}`);
