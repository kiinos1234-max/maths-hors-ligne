// Interface : saisie, clavier maths, aperçu de ce qui est compris, affichage des étapes.
import { CHAPITRES, choisirChapitre } from '../chapitres/index.js';

const $ = (id) => document.getElementById(id);
const ta = $('enonce');

// ---------- rendu LaTeX (KaTeX embarqué, hors ligne) ----------
export function renderInline(el) {
  window.renderMathInElement?.(el, {
    delimiters: [{ left: '\\(', right: '\\)', display: false }, { left: '\\[', right: '\\]', display: true }],
    throwOnError: false,
  });
}
function mathBlock(latex) {
  const div = document.createElement('div');
  div.className = 'm';
  // une ligne par « \\ » de premier niveau
  for (const line of latex.split(/\\\\(?![a-zA-Z])/)) {
    const d = document.createElement('div');
    // mode « en ligne » + \displaystyle : même taille, mais KaTeX peut couper aux = et + sur un petit écran
    try { window.katex.render('\\displaystyle ' + line, d, { displayMode: false, throwOnError: false }); }
    catch { d.textContent = line; }
    div.appendChild(d);
  }
  return div;
}
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

function etapesList(S) {
  const ol = el('ol', 'et');
  for (const s of S) {
    const li = el('li');
    if (s.texte) li.appendChild(el('div', 't', esc(s.texte)));
    if (s.sub && s.sub.length) li.appendChild(etapesList(s.sub));
    if (s.math) li.appendChild(mathBlock(s.math));
    ol.appendChild(li);
  }
  return ol;
}

export function afficher(blocs, cible = $('resultats')) {
  cible.innerHTML = '';
  for (const b of blocs) {
    if (b.titreExo) {
      const h = el('h2', 'exo-titre', esc(b.titreExo));
      cible.appendChild(h);
      if (b.consigne) cible.appendChild(el('p', 'aide', esc(b.consigne)));
      continue;
    }
    const card = el('article', 'bloc');
    const tete = el('div', 'tete');
    if (b.titre) tete.appendChild(el('span', 'marque', esc(b.titre)));
    if (b.enonce) tete.appendChild(el('span', 'enonce', `\\(${esc(b.enonce)}\\)`));
    if (b.tache) tete.appendChild(el('span', 'tache', esc(b.tache)));
    card.appendChild(tete);
    if (b.erreur) {
      card.appendChild(el('div', 'erreur', `<b>Je n'ai pas pu résoudre :</b> ${esc(b.erreur)}`));
    } else {
      const rep = el('div', 'reponse', esc(b.phrase || ''));
      if (b.complement) rep.appendChild(el('div', 'comp', esc(b.complement)));
      card.appendChild(rep);
      if (b.etapes && b.etapes.length) {
        const det = el('details', 'etapes');
        det.open = true;
        det.appendChild(el('summary', '', `Les étapes (${compte(b.etapes)})`));
        det.appendChild(etapesList(b.etapes));
        card.appendChild(det);
      }
    }
    cible.appendChild(card);
  }
  renderInline(cible);
}
const compte = (S) => S.reduce((n, s) => n + 1 + (s.sub ? compte(s.sub) : 0), 0);

// ---------- chapitres et types de questions ----------
const selC = $('chapitre'), selT = $('tache');
selC.innerHTML = `<option value="auto">Chapitre : automatique</option>` + CHAPITRES.map((c) => `<option value="${c.id}">${esc(c.nom)}</option>`).join('');
function remplirTaches() {
  const ch = choisirChapitre(ta.value, selC.value);
  const cur = selT.value;
  selT.innerHTML = ch.TACHES.map((t) => `<option value="${t.id}">${esc(t.nom)}</option>`).join('');
  if ([...selT.options].some((o) => o.value === cur)) selT.value = cur;
}
selC.addEventListener('change', () => { remplirTaches(); apercu(); });
remplirTaches();

export function resoudreTexte(texte) {
  const ch = choisirChapitre(texte, selC.value);
  try { return ch.resoudre(texte, selT.value || 'auto'); }
  catch (e) { return [{ erreur: e.message }]; }
}

// ---------- aperçu « ce que j'ai compris » ----------
let tAp = null;
export function apercuDe(texte, cible) {
  cible.innerHTML = '';
  if (!texte.trim()) return;
  const blocs = resoudreTexte(texte);
  for (const b of blocs) {
    if (b.titreExo) continue;
    const d = el('div', 'item' + (b.erreur ? ' pb' : ''));
    d.innerHTML = `${b.titre ? `<b>${esc(b.titre)}</b> ` : ''}${b.tache ? `<b>${esc(b.tache)}</b> : ` : ''}${b.enonce ? `\\(${esc(b.enonce)}\\)` : ''}${b.erreur ? ` ⚠️ ${esc(b.erreur)}` : ''}`;
    cible.appendChild(d);
  }
  if (cible.childNodes.length) cible.insertBefore(el('div', '', 'Ce que j\'ai compris :'), cible.firstChild);
  renderInline(cible);
}
function apercu() { clearTimeout(tAp); tAp = setTimeout(() => apercuDe(ta.value, $('apercu')), 250); }
ta.addEventListener('input', () => { remplirTaches(); apercu(); });
selT.addEventListener('change', apercu);

$('resoudre').addEventListener('click', () => {
  afficher(resoudreTexte(ta.value));
  $('resultats').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

// ---------- clavier maths ----------
const TOUCHES = [
  ['j', 'j'], ['√', '√'], ['π', 'π'], ['e^□', 'e^{', '}'], ['x^□', '^'], ['x²', '²'], ['(', '('], [')', ')'],
  ['a/b', '(', ')/()'], ['×', '*'], ['−', '-'], ['+', '+'], ['=', '='], ['arctan', 'arctan(', ')'], ['z₁', 'z1'], ['z₂', 'z2'],
  ['←', 'GAUCHE'], ['→', 'DROITE'], ['⌫', 'EFFACE'], ['↵', '\n'],
];
const clav = $('clavier');
for (const [lab, ins, apres] of TOUCHES) {
  const b = el('button', ins.length > 1 && !/^[A-Z]+$/.test(ins) ? 'f' : '', esc(lab));
  b.type = 'button';
  b.setAttribute('aria-label', { '⌫': 'Effacer', '←': 'Gauche', '→': 'Droite', '↵': 'Nouvelle ligne' }[lab] || lab);
  // on garde le focus (et le curseur) dans la zone de texte
  b.addEventListener('mousedown', (e) => e.preventDefault());
  b.addEventListener('click', () => taper(ins, apres));
  clav.appendChild(b);
}
function taper(ins, apres = '') {
  const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
  if (ins === 'GAUCHE') { ta.setSelectionRange(Math.max(0, s - 1), Math.max(0, s - 1)); return ta.focus(); }
  if (ins === 'DROITE') { ta.setSelectionRange(s + 1, s + 1); return ta.focus(); }
  if (ins === 'EFFACE') {
    const a = s === e ? Math.max(0, s - 1) : s;
    ta.value = v.slice(0, a) + v.slice(e);
    ta.setSelectionRange(a, a);
  } else {
    const sel = v.slice(s, e);
    ta.value = v.slice(0, s) + ins + sel + apres + v.slice(e);
    const pos = s + ins.length + sel.length;
    ta.setSelectionRange(pos, pos);
  }
  ta.focus();
  ta.dispatchEvent(new Event('input'));
}

// ---------- exemples ----------
const EXEMPLES = [
  'Module et argument de -3+4j',
  'Forme exponentielle de -27+27j',
  'Partie réelle et partie imaginaire de (j-5)²/(-j-5)²',
  'Forme algébrique de 2e^{jπ/6}',
  'Module et argument de -2e^{jπ/6}/(je^{-jπ/4})',
  'z1 = -2-√3j et z2 = 10-2√3j.\na) Module et argument de z1.\nb) Pareil pour z2.\nc) Déduis-en module et argument de z2/z1.\nd) Recalcule z2/z1 avec le conjugué.\ne) Déduis-en arctan(-√3/5) - arctan(√3/2).',
  'A a pour affixe 1+4j, B a pour affixe 2-3j. Trouve C et D pour que ABCD soit un rectangle avec AD = 2 × AB.',
  'A = 1+j, B = 3+2j, C = 2+4j. Nature du triangle ABC.',
  'Image de A = 2+j par la rotation de centre O et d\'angle π/2',
];
const exBox = $('exemples');
exBox.innerHTML = EXEMPLES.map((x, i) => `<button type="button" data-i="${i}">${esc(x.split('\n')[0])}${x.includes('\n') ? ' …' : ''}</button>`).join('');
exBox.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  ta.value = EXEMPLES[+b.dataset.i];
  exBox.hidden = true;
  ta.dispatchEvent(new Event('input'));
  $('resoudre').click();
});
$('exemples-btn').addEventListener('click', () => { exBox.hidden = !exBox.hidden; });

// ---------- photo (chargée seulement quand on l'ouvre) ----------
$('photo-btn').addEventListener('click', async () => {
  $('photo').hidden = false;
  const m = await import('./photo.js');
  m.ouvrir({ apercuDe, onTexte: (t) => { ta.value = t; $('photo').hidden = true; ta.dispatchEvent(new Event('input')); $('resoudre').click(); } });
});
$('photo-fermer').addEventListener('click', () => { $('photo').hidden = true; });

// ---------- hors ligne ----------
const hl = $('etat-hl');
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const coupe = "Téléchargement interrompu : rouvre l'appli avec internet.";
  // première visite (avant et juste après le rechargement automatique) : le modèle se télécharge
  if (!navigator.serviceWorker.controller || sessionStorage.getItem('rechargé')) hl.textContent = 'Téléchargement pour le hors ligne en cours (environ 43 Mo la première fois)…';
  navigator.serviceWorker.register('sw.js').then((reg) => {
    // première installation ratée (coupure) : le service worker est abandonné
    const w = reg.installing;
    w?.addEventListener('statechange', () => { if (w.state === 'redundant' && !reg.active) hl.textContent = coupe; });
  }, () => { hl.textContent = 'Mode hors ligne indisponible ici (il faut une adresse https).'; });
  // le service worker complète ce qui manque (modèle ~42 Mo compris), puis dit si tout est en cache
  navigator.serviceWorker.addEventListener('message', (e) => {
    hl.textContent = e.data.complet ? '✅ Prête hors ligne : tu peux couper internet.' : coupe;
  });
  navigator.serviceWorker.ready.then((reg) => {
    navigator.storage?.persist?.();
    reg.active.postMessage('etat');
  });
  // première installation : on recharge une fois pour activer le calcul sur plusieurs cœurs,
  // mais pas si l'élève est en train de travailler (texte tapé ou écran photo ouvert)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!self.crossOriginIsolated && !sessionStorage.getItem('rechargé') && !ta.value.trim() && $('photo').hidden) { sessionStorage.setItem('rechargé', '1'); location.reload(); }
  });
} else hl.textContent = "Ouvre l'appli depuis son adresse internet pour l'installer.";
window.__solveur = { resoudreTexte, afficher };
