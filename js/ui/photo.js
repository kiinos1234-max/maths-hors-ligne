// Écran photo : on charge la photo, on lit chaque ligne (modèle hors ligne),
// on montre le texte lu pour le corriger, puis on résout.
import { chargerImage, preparer, lignes, extraire } from '../ocr/page.js';
import { charger, lire } from '../ocr/mfr.js';
import { latexVersTexte } from '../ocr/latex2texte.js';
import { corrigerMots } from '../ocr/mots.js';

const $ = (id) => document.getElementById(id);
let prep = null, cadre = null, boites = [], ctx = null, occupe = false, cb = null;

export function ouvrir(callbacks) {
  cb = callbacks;
  if (ouvrir.fait) return;
  ouvrir.fait = true;
  // le modèle se charge en arrière-plan pendant que l'élève prend la photo
  charger().catch((e) => etat('Le lecteur de formules n\'a pas pu démarrer : ' + e.message));
  $('photo-input').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    etat('Préparation de la photo…');
    try {
      prep = preparer(await chargerImage(f));
    } catch (err) {
      etat('Photo illisible (' + err.message + '). Reprends-la.');
      return;
    }
    cadre = null; boites = [];
    $('photo-zone').hidden = false;
    dessiner();
    const angle = Math.abs(prep.angle) >= 0.25 ? `${prep.angle.toFixed(1).replace('.', ',')}°` : '';
    etat(prep.feuille ? `Feuille repérée et remise à plat${angle ? `, puis redressée de ${angle}` : ''}.`
      : angle ? `Photo redressée de ${angle}.` : 'Photo prête.');
    lireTout();
  });
  installerCadre();
  $('ocr-tout').addEventListener('click', lireTout);
  $('ocr-cadre').addEventListener('click', lireCadre);
  $('ocr-texte').addEventListener('input', () => cb.apercuDe($('ocr-texte').value, $('ocr-apercu')));
  $('ocr-ok').addEventListener('click', () => cb.onTexte($('ocr-texte').value));
}

const etat = (t) => { $('ocr-etat').textContent = t; };

function dessiner() {
  const cv = $('photo-canvas');
  cv.width = prep.w; cv.height = prep.h;
  ctx = cv.getContext('2d');
  ctx.drawImage(prep.canvas, 0, 0);
  ctx.lineWidth = Math.max(2, prep.w / 500);
  for (const b of boites) {
    ctx.strokeStyle = b.fait ? 'rgba(47,138,87,.8)' : 'rgba(31,79,168,.5)';
    ctx.strokeRect(b.x0 - 3, b.y0 - 3, b.x1 - b.x0 + 6, b.y1 - b.y0 + 6);
  }
  if (cadre) {
    ctx.strokeStyle = '#c8323a'; ctx.setLineDash([12, 8]);
    ctx.strokeRect(cadre.x0, cadre.y0, cadre.x1 - cadre.x0, cadre.y1 - cadre.y0);
    ctx.setLineDash([]);
  }
}

function installerCadre() {
  const cv = $('photo-canvas');
  let d = null;
  const pos = (e) => {
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * cv.width, y: ((e.clientY - r.top) / r.height) * cv.height };
  };
  cv.addEventListener('pointerdown', (e) => { if (!prep) return; d = pos(e); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => {
    if (!d) return;
    const p = pos(e);
    cadre = { x0: Math.min(d.x, p.x), y0: Math.min(d.y, p.y), x1: Math.max(d.x, p.x), y1: Math.max(d.y, p.y) };
    dessiner();
  });
  cv.addEventListener('pointerup', () => {
    d = null;
    const ok = cadre && cadre.x1 - cadre.x0 > 15 && cadre.y1 - cadre.y0 > 10;
    if (!ok) cadre = null;
    $('ocr-cadre').disabled = !ok;
    dessiner();
  });
}

async function lireTout() {
  if (!prep || occupe) return;
  occupe = true;
  try {
    boites = lignes(prep);
    dessiner();
    if (!boites.length) { etat('Je ne vois pas de texte sur la photo.'); return; }
    etat('Chargement du lecteur de formules (la première fois, quelques secondes)…');
    await charger();
    const parLigne = new Map();
    const t0 = performance.now();
    for (let i = 0; i < boites.length; i++) {
      const b = boites[i];
      etat(`Lecture : morceau ${i + 1} sur ${boites.length}…`);
      const lx = await lire(extraire(prep, b));
      b.fait = true;
      b.texte = latexVersTexte(lx);
      if (!parLigne.has(b.ligne)) parLigne.set(b.ligne, []);
      parLigne.get(b.ligne).push(b.texte);
      dessiner();
      $('ocr-texte').value = [...parLigne.values()].map((l) => l.join(' ')).join('\n');
    }
    $('ocr-texte').value = nettoyer($('ocr-texte').value);
    cb.apercuDe($('ocr-texte').value, $('ocr-apercu'));
    etat(`Lu en ${Math.round((performance.now() - t0) / 1000)} s. `
      + (prep.flou ? 'La photo est floue : j\'ai renforcé la netteté, mais vérifie bien (sinon, reprends-la sans bouger, bien éclairée). ' : '')
      + 'Vérifie le texte ci-dessous et corrige ce qui est faux, puis « Résoudre ce texte ».');
  } catch (e) {
    etat('Erreur pendant la lecture : ' + e.message);
  } finally { occupe = false; }
}

async function lireCadre() {
  if (!prep || !cadre || occupe) return;
  occupe = true;
  try {
    etat('Lecture de la zone encadrée…');
    const lx = await lire(extraire(prep, cadre));
    const t = latexVersTexte(lx);
    const ta = $('ocr-texte');
    const s = ta.selectionStart, e = ta.selectionEnd;
    ta.value = ta.value.slice(0, s) + t + ta.value.slice(e);
    ta.setSelectionRange(s, s + t.length);
    cb.apercuDe(ta.value, $('ocr-apercu'));
    etat('Zone lue et insérée à l\'endroit du curseur (sélectionne d\'abord le passage faux pour le remplacer).');
  } catch (e) {
    etat('Erreur pendant la lecture : ' + e.message);
  } finally { occupe = false; }
}

// lettres que le lecteur confond, pour un repère « x) » : on attend e) et on lit c), etc.
const CONFUS = { e: 'c', c: 'e', f: 'lt', h: 'b', b: 'h', g: 'q' };
const suivante = (l) => String.fromCharCode(l.charCodeAt(0) + 1);
const confondu = (lu, attendu) => lu !== attendu && (CONFUS[attendu] || '').includes(lu);

// dans une liste « a) … b) … c) … », un repère abîmé (« ex », « e> », « e] ») ou confondu (« c) »)
// juste après le précédent est forcément la lettre suivante : « d) 10 ex -27+27j » -> « d) 10 e) -27+27j »
function reparerListe(ligne) {
  if ((ligne.match(/\b[a-h]\)/g) || []).length < 2) return ligne;
  const mots = ligne.split(' ');
  let der = null;
  for (let k = 0; k < mots.length; k++) {
    const m = mots[k].match(/^([a-z])\)$/);
    if (m && der && confondu(m[1], suivante(der))) { der = suivante(der); mots[k] = der + ')'; continue; }
    if (m) { if (m[1] <= 'h') der = m[1]; continue; }
    if (!der || k === 0 || k + 1 >= mots.length) continue;
    const suiv = String.fromCharCode(der.charCodeAt(0) + 1);
    // le mot d'avant doit être un nombre de la liste, le mot d'après le début d'une expression
    if (new RegExp(`^${suiv}[x>}\\]|1l]$`).test(mots[k]) && /[\dj)²]$/.test(mots[k - 1]) && /^[-−(√\dj]/.test(mots[k + 1])) {
      mots[k] = suiv + ')';
      der = suiv;
    }
  }
  return mots.join(' ');
}

// petites corrections fréquentes après lecture
export function nettoyer(t) {
  const L = corrigerMots(t)
    .replace(/^\s*[eé]?xercice\s*(\d+)/gim, 'Exercice $1')
    // « g )-3+4j » -> « g) -3+4j » ; après un repère, « =3+4j » -> « -3+4j » et « I0 » -> « 10 »
    .replace(/(^|\s)([a-h])\s+\)/gm, '$1$2)')
    .replace(/(^|\s)([a-h]\))\s*=\s*(?=[\d√(j])/gm, '$1$2 -')
    .replace(/(^|\s)([a-h]\))\s*[Il](?=\d)/gm, '$1$2 1')
    // définitions abîmées : « On pose z1 -2-√3j z2=… » -> « On pose z1=-2-√3j et z2=… » ; « √3jctz2= » -> « √3j et z2= »
    .replace(/\b(pose|[sS]oit)\s+(z\d?)\s+(?=[-−+]?[\d√(j])/g, '$1 $2=')
    .replace(/([\dj)])\s*ct\s*(?=z\d?\s*=)/g, '$1 et ')
    .replace(/(\bz\d\s*=\s*[^\s=,;]+)\s+(?=z\d\s*=)/g, '$1 et ')
    // « f argument » -> « l'argument » ; « Ea déduire » -> « En déduire »
    .replace(/(^|\s)[fiIl]\s+(?=(?:argument|affixe)\b)/gm, "$1l'")
    .replace(/\b[EÉ][anu]\s+(?=déduire)/g, 'En ')
    // débris avant « a) » : « ( a) », « & c) »
    .replace(/^[\s(&{|.,]+(?=[a-h]\s*\))/gim, '')
    .replace(/^([a-h])\s*\)/gim, '$1)')
    // confusions fréquentes du lecteur : « ct » pour « et », « diduire » pour « déduire »
    .replace(/\bct\b/g, 'et')
    .replace(/\bd[iíì]duire/g, 'déduire')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .split('\n')
    .map(reparerListe);
  // repère confondu en début de ligne : après « d) Calculer… », la ligne « c) En déduire… » est la e)
  for (let k = 1; k < L.length; k++) {
    const m = L[k].match(/^\s*([a-z])\)/);
    const avant = [...L[k - 1].matchAll(/\b([a-h])\)/g)].pop();
    if (m && avant && confondu(m[1], suivante(avant[1]))) L[k] = L[k].replace(/^(\s*)[a-z]\)/, `$1${suivante(avant[1])})`);
  }
  // marqueur perdu en début de ligne : après « … e) … », la ligne « 02√3-2j g) … » devient « f) 2√3-2j g) … »
  for (let k = 1; k < L.length; k++) {
    if (/^\s*[a-h]\)/.test(L[k])) continue;
    const avant = [...L[k - 1].matchAll(/\b([a-h])\)/g)].pop();
    const apres = L[k].match(/\b([a-h])\)/);
    if (!avant || !apres || apres[1].charCodeAt(0) - avant[1].charCodeAt(0) !== 2) continue;
    const manque = String.fromCharCode(avant[1].charCodeAt(0) + 1);
    L[k] = `${manque}) ` + L[k].replace(/^\s*(?:[0oO](?=\s*[\d√(-])|[(|.,&]+)?\s*/, '');
  }
  return L.join('\n');
}
