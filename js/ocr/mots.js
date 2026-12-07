// Correction des mots mal lus sur une photo (sans IA) : chaque mot inconnu est remplacé par le mot
// le plus proche de la liste des mots des énoncés, s'il est assez proche.
//   « partic reclle » -> « partie réelle », « Ditermincr » -> « Déterminer », « largument » -> « l'argument »

const LISTE = `exercice exercices donner déterminer calculer écrire placer représenter résoudre montrer démontrer
vérifier justifier exprimer simplifier développer factoriser déduire préciser mettre trouver utiliser
utilisant passant considère soit pose posons sachant partie parties réelle réelles imaginaire imaginaires
nombre nombres complexe complexes suivant suivants suivante suivantes chacun chacune puis point points
affixe affixes module modules argument arguments conjugué conjuguée conjugués valeur valeurs exacte exactes
approchée arctan conj forme formes algébrique exponentielle trigonométrique polaire cartésienne rectangle
triangle carré losange parallélogramme quadrilatère cercle centre rayon milieu segment segments droite
droites vecteur vecteurs distance distances longueur longueurs angle angles rotation translation image
images isocèle équilatéral nature plan repère orthonormé origine abscisse ordonnée pour avec dans sous
tels telle telles quelle quelles sont leur leurs cette chaque ainsi alors donc aussi entre équation
équations solution solutions ensemble inverse produit quotient somme différence racine racines carrée
degré degrés radian radians près arrondi aide partir calcul calculs modulo aligné alignés réel réels pur
purs pure entier entiers positif négatif cosinus sinus exponentiel donnée données figure zéro unité
orienté mesure mesures principal principale intervalle écriture géométrique interprétation propriété
parallèle parallèles perpendiculaire perpendiculaires symétrique homothétie rapport sens direct indirect`.split(/\s+/);
// petits mots qu'on peut trouver collés à la fin d'un autre (« Déterminerles »)
const COLLES = new Set(['le', 'la', 'les', 'de', 'des', 'du', 'un', 'une', 'et', 'en', 'que']);
// petits mots où le lecteur confond e et c
const PETITS = { lc: 'le', lcs: 'les', dcs: 'des', dc: 'de', quc: 'que', cn: 'en', ct: 'et', st: 'et', unc: 'une', cst: 'est', ccs: 'ces', ic: 'le', ea: 'en', is: 'le', ue: 'un' };
// mots qu'on trouve après « l' » dans un énoncé (« la partie limaginaire » n'est pas « l'imaginaire »)
const ELIDES = new Set(['argument', 'arguments', 'affixe', 'affixes', 'image', 'angle', 'origine', 'axe', 'equation', 'ensemble', 'ecriture', 'inverse', 'intervalle', 'unite']);

const base = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const DICO = new Map(LISTE.map((m) => [base(m), m]));
// confusions fréquentes du lecteur sur une photo floue : elles coûtent moitié moins
const PROCHES = new Set(['ce', 'ec', 'ie', 'ei', 'il', 'li', 'un', 'nu', 'ao', 'oa', 'lt', 'tl', 'fl', 'lf']);

function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const sub = a[i - 1] === b[j - 1] ? 0 : PROCHES.has(a[i - 1] + b[j - 1]) ? 0.5 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + sub);
    }
    prev = cur;
  }
  return prev[b.length];
}
const permis = (n) => (n <= 4 ? 0.5 : n <= 6 ? 1.5 : n <= 9 ? 2 : 3);

// mot de la liste le plus proche (forme sans accents), ou null ; un ex æquo entre deux mots : null
function proche(b) {
  if (DICO.has(b)) return b;
  let best = null, bd = Infinity, egal = false;
  for (const m of DICO.keys()) {
    if (Math.abs(m.length - b.length) > 2) continue;
    const d = distance(b, m);
    if (d < bd) { bd = d; best = m; egal = false; } else if (d === bd) egal = true;
  }
  return best && !egal && bd <= permis(best.length) ? best : null;
}

const casse = (modele, mot) => (/^[A-ZÀ-Ý]/.test(modele) ? mot[0].toUpperCase() + mot.slice(1) : mot);

function corrigerMot(mot) {
  // sigles et noms de points (ABCD, AB) : on n'y touche pas
  if (/[A-ZÀ-Ý]/.test(mot.slice(1))) return mot;
  const b = base(mot);
  if (b.length <= 3) return PETITS[b] ? casse(mot, PETITS[b]) : mot;
  if (DICO.has(b)) return casse(mot, DICO.get(b));
  // « largument », « fargument », « laffixe » : l' perdu ou mal lu devant une voyelle
  if (/^[ldfi]/.test(b) && b.length >= 5) {
    const r = proche(b.slice(1));
    if (r && ELIDES.has(r)) return casse(mot, (b[0] === 'd' ? "d'" : "l'") + DICO.get(r));
  }
  const r = proche(b);
  if (r) return casse(mot, DICO.get(r));
  // deux mots collés : « Déterminerles » -> « Déterminer les », « lavaleur » -> « la valeur »
  for (let k = b.length - 2; k >= 4; k--) {
    if (COLLES.has(b.slice(k)) && DICO.has(b.slice(0, k))) return `${casse(mot, DICO.get(b.slice(0, k)))} ${b.slice(k)}`;
  }
  for (const k of [2, 3]) {
    if (COLLES.has(b.slice(0, k)) && DICO.has(b.slice(k))) return `${casse(mot, b.slice(0, k))} ${DICO.get(b.slice(k))}`;
  }
  return mot;
}

export function corrigerMots(t) {
  return t
    .replace(/[’`´]/g, "'")
    // titre « Exercice 2 » abîmé : « E3ercice1 », « Excrcicc 2 », « 8xcroice2 »
    .replace(/^[ \t]*(\S{6,10}?)[ \t]*(\d{1,2})[ \t]*$/gm, (m, mot, n) => (distance(base(mot), 'exercice') <= 2.5 ? `Exercice ${n}` : m))
    // mots, avec un éventuel « l' » / « d' » devant
    .replace(/(?:\b([A-Za-z]{1,2})')?([A-Za-zÀ-ÿ]+)/g, (m, el, mot, k, s) => {
      // un mot collé à un chiffre ou à un « \ » fait partie d'une formule
      if (/[\d\\]/.test(s[k - 1] || '') || /\d/.test(s[k + m.length] || '')) return m;
      const c = corrigerMot(mot);
      if (el == null) return c;
      const e = /^[iIl]$/.test(el) ? 'l' : el; // « I'argument » -> « l'argument »
      return `${e}'${c.replace(/^[ld]'/, '')}`;
    });
}
