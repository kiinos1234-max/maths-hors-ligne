// Comprendre un énoncé SANS IA : mots-clés + repérage des expressions mathématiques.
// Découpe : exercices -> consigne + questions a) b) c)… ; définitions z1 = …, A = …

import { parse, normalize } from '../../parse/parser.js';

const KNOWN = ['arctan', 'atan', 'sqrt', 'exp', 'conj', 'arg', 'cos', 'sin', 'tan', 'pi', 'frac', 'dfrac', 'left', 'right', 'cdot', 'times', 'mathrm', 'overline', 'text'];

export const sansAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

// un « mot » ressemble-t-il à des maths ?
function isMathWord(w) {
  if (!w) return false;
  const letters = w.match(/[A-Za-zÀ-ÿ]{3,}/g) || [];
  if (letters.some((l) => !KNOWN.some((k) => l.toLowerCase().includes(k) && l.length <= k.length + 2))) return false;
  if (/[0-9π√²³^=+\-*/()|{}\\×·−]/.test(w)) return true;
  if (/^(arctan|atan|sqrt|exp|conj|cos|sin|tan)$/i.test(w)) return true;
  return /^(j|i|e|z\d*|z_\{?\w+\}?|[A-Z]|[A-Z]'|pi|Ω)$/.test(w);
}

// plus longue suite de mots « maths » qui se lit comme une expression
export function extraireExpression(seg) {
  const words = seg.replace(/\s+/g, ' ').trim().split(' ');
  let best = null;
  for (let i = 0; i < words.length; i++) {
    if (!isMathWord(words[i].replace(/[.,;:?!]+$/, ''))) continue;
    let j = i;
    while (j + 1 < words.length && isMathWord(words[j + 1].replace(/[.,;:?!]+$/, ''))) j++;
    // on essaie du plus long au plus court
    for (let k = j; k >= i; k--) {
      let cand = words.slice(i, k + 1).join(' ').replace(/[.,;:?!]+$/, '');
      if (cand.includes('=')) cand = cand.slice(cand.lastIndexOf('=') + 1);
      cand = cand.trim();
      if (!cand || /^[A-Z]$/.test(cand) && false) continue;
      try {
        const tree = parse(cand);
        if (!best || cand.length > best.src.length) best = { src: cand, tree };
        break;
      } catch { /* on raccourcit */ }
    }
    i = j;
  }
  return best;
}

// --------- définitions : z1 = …, A = …, A(1+4j), A a pour affixe …
export function definitions(texte) {
  const defs = {};
  const t = texte.replace(/\n/g, ' ; ');
  // morceaux séparés par ; , (suivie d'un espace) ou « et »
  const pieces = t.split(/;|,\s|\s+et\s+|\.\s/);
  for (const p of pieces) {
    let m = p.match(/(?:^|\s|\()(z\s*_?\s*\{?\s*[0-9A-Z]+\s*\}?|Z\s*_?\s*\{?\s*[A-Z]\s*\}?|z|[A-Z]|Ω)\s*=\s*(.+)$/);
    let name, rhs;
    if (m) { name = m[1]; rhs = m[2]; }
    else {
      m = p.match(/(?:^|\s)([A-Z]|Ω)\s+(?:a pour affixe|d['’]affixe|est le point d['’]affixe|:)\s*(.+)$/i);
      if (m) { name = m[1]; rhs = m[2]; }
      else {
        m = p.match(/(?:^|\s|point\s)([A-Z])\s*\(\s*([^()]*(?:\([^()]*\)[^()]*)*)\)/);
        if (m && /[0-9j]/.test(m[2])) { name = m[1]; rhs = m[2]; }
      }
    }
    if (!name) continue;
    const ex = extraireExpression(rhs);
    if (!ex) continue;
    name = name.replace(/[\s_{}]/g, '');
    // z_A -> A (affixe du point A)
    const pm = name.match(/^[zZ]([A-Z])$/);
    if (pm) name = pm[1];
    defs[name] = ex;
  }
  return defs;
}

// --------- type de question
export function detecterTache(txt) {
  const low = sansAccents(txt.toLowerCase());
  // version sans espaces : la photo donne parfois « d e duire »
  const ns = low.replace(/\s+/g, '');
  const has = (re) => re.test(low) || re.test(ns);
  const t = { };
  if (has(/arctan|atan/) && has(/dedui|valeur exacte|calcul|simplifi|en deduire|exprim/)) t.arctan = true;
  if (has(/partie reelle|partie imaginaire|\bre\s*\(|\bim\s*\(|\bre\b.*\bim\b/)) t.reim = true;
  // « |z1| » et « arg(z1) » s'écrivent aussi sans les mots module / argument
  if (has(/module/) || /\|[^|]+\|/.test(txt)) t.module = true;
  if (has(/argument|\barg\b/)) t.argument = true;
  // « en passant par la forme exponentielle » : c'est la méthode, pas la forme demandée
  // (« Donner la forme exponentielle de (1+j)⁵ en utilisant la forme exponentielle de 1+j » la demande quand même)
  const sansMethode = low.replace(/(par|utilisant|l.aide de|grace a|avec)\s+((la|les)\s+)?formes?\s+expo\w*/g, '');
  if (sansMethode !== low) t.viaExp = true;
  if (/forme exponentielle|forme expo|forme polaire|forme euler|re\^/.test(sansMethode) || /re\^/.test(ns)) t.exp = true;
  if (has(/forme trigo/)) t.trig = true;
  if (has(/forme algebrique|forme cartesienne|a\s*\+\s*[bi]?j|sous la forme a|calcul|simplifi|developp|recalcul/)) t.alg = true;
  if (has(/conjugu/) && !has(/(avec|par|grace a|en utilisant|en multipliant)\s+(le|par le)?\s*conjugu/)) t.conj = true;
  if (has(/dedui|en deduire|a l'aide de|a partir de/)) t.deduire = true;
  if (has(/rectangle|carre\b|parallelogramme|losange|milieu|distance|longueur|vecteur|rotation|triangle|angle\s*\(|isocele|equilateral|nature/)) t.geo = true;
  if (has(/place|placer/)) t.placer = true;
  if (has(/pareil|de meme|idem|meme question|meme chose/)) t.pareil = true;
  return t;
}

// --------- découpage d'un énoncé
// ligne d'en-tête du sujet (« DS novembre 2023 », « BUT GEII, durée 1 h ») : rien à calculer,
// sinon « 2023 » serait pris pour un nombre à étudier
const ENTETE = /\b(ds|devoir|controle|examen|interro\w*|partiel|but|geii|iut|semestre|annee|duree|calculatrices?|documents?|nom|prenom|groupe|classe|bareme|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\b|\d{1,2}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*\d{2,4}|^\s*(19|20)\d\d\s*$/;
function estEntete(l) {
  const low = sansAccents(l.toLowerCase());
  return ENTETE.test(low) && !/\dj|\bj\b|e\^|√|π|=|\bz\d?\b/.test(low) && !Object.keys(detecterTache(l)).length;
}

export function decouper(texte) {
  texte = texte.split('\n').map((l) => l.split(/(?=\bExercice\s*\d+)/i).filter((s) => !estEntete(s)).join('')).join('\n');
  // plusieurs exercices ?
  const exos = texte.split(/(?=\bExercice\s*\d+)/i).map((s) => s.trim()).filter(Boolean);
  return exos.map((ex) => {
    const titre = (ex.match(/^Exercice\s*\d+/i) || [''])[0];
    const corps = ex.replace(/^Exercice\s*\d+\s*[—:.\-–]?\s*/i, '');
    // marqueurs a) b) … ou 1) 2) … en début de ligne ou après une espace
    const parts = corps.split(/(?:^|\s)(?=(?:[a-h]|[1-9])\s*\)\s)/);
    let consigne = '';
    const items = [];
    for (const p of parts) {
      const m = p.match(/^([a-h]|[1-9])\s*\)\s*([\s\S]*)$/);
      if (m) items.push({ marque: m[1] + ')', texte: m[2].trim() });
      else consigne += (consigne ? ' ' : '') + p.trim();
    }
    return { titre, consigne, items };
  });
}
