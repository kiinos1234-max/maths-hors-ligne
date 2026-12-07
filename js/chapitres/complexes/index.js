// Chapitre « Nombres complexes » : point d'entrée.
// resoudre(texte, forcer) -> liste de blocs { titre, enonce, phrase, complement, etapes, erreur }

import { toLatex, substitute, freeVars } from '../../parse/parser.js';
import { decouper, definitions, extraireExpression, detecterTache, sansAccents } from './comprendre.js';
import { tReIm, tAlg, tConj, tModArg, tExp, tTout, tArctan } from './taches.js';
import { resoudreGeometrie } from './geometrie.js';
import { evalAlg, isLiteral, moduleOf, argumentOf, expLatex } from './calcul.js';

export const id = 'complexes';
export const nom = 'Nombres complexes';

// score : ce chapitre est-il concerné ?
export function detecter(texte) {
  const low = sansAccents(texte.toLowerCase());
  let s = 0;
  if (/\bj\b|\dj|j\)|e\^|module|argument|affixe|conjugu|exponentielle|algebrique|partie reelle/.test(low)) s += 2;
  return s;
}

export const TACHES = [
  { id: 'auto', nom: 'Automatique' },
  { id: 'tout', nom: 'Tout (formes, module, argument)' },
  { id: 'reim', nom: 'Partie réelle et imaginaire' },
  { id: 'alg', nom: 'Forme algébrique' },
  { id: 'modarg', nom: 'Module et argument' },
  { id: 'exp', nom: 'Forme exponentielle' },
  { id: 'trig', nom: 'Forme trigonométrique' },
  { id: 'conj', nom: 'Conjugué' },
  { id: 'arctan', nom: 'Valeur exacte d\'arctan' },
];

function choisir(t, prev) {
  if (t.arctan) return 'arctan';
  if (t.pareil && prev) return prev;
  if (t.exp) return 'exp';
  if (t.trig) return 'trig';
  if (t.module && t.argument) return 'modarg';
  if (t.module) return 'module';
  if (t.argument) return 'argument';
  if (t.reim) return 'reim';
  if (t.conj) return 'conj';
  if (t.alg) return 'alg';
  return null;
}

// on garde le nom d'origine (z_1…) sur les nœuds remplacés
function withLabels(env) {
  const o = {};
  for (const [k, v] of Object.entries(env)) o[k] = { ...v.tree, label: toLatex({ t: 'var', name: k }) };
  return o;
}

export function resoudre(texte, forcer = 'auto') {
  const blocs = [];
  for (const ex of decouper(texte)) {
    const defsTxt = definitions(ex.consigne + ' ' + ex.items.map((i) => i.texte).join(' ; '));
    const vars = {}, pts = {};
    for (const [k, v] of Object.entries(defsTxt)) {
      if (/^[A-Z]$|^Ω$/.test(k)) pts[k] = v; else vars[k] = v;
    }
    // les points aussi : « Placer A » ne doit pas laisser A sans valeur
    const env = withLabels(defsTxt);
    const ptsVal = {};
    for (const [k, v] of Object.entries(pts)) {
      try { ptsVal[k] = evalAlg(substitute(v.tree, env), []); } catch { /* ignoré */ }
    }
    const tc = detecterTache(ex.consigne);
    const items = ex.items.length ? ex.items : [{ marque: '', texte: ex.consigne, seul: true }];
    let prev = null;
    const memoire = [];
    if (ex.titre) blocs.push({ titreExo: ex.titre, consigne: ex.consigne });

    for (const it of items) {
      const bloc = { titre: it.marque };
      try {
        const ti = detecterTache(it.texte);
        const geo = (ti.geo || (tc.geo && !ex.items.length)) && Object.keys(ptsVal).length > 0;
        let ex1 = extraireExpressionHors(it.texte, defsTxt);
        // « A', image de A par r » : une question qui ne cite que des points est de la géométrie
        const vq = ex1 ? [...freeVars(ex1.tree)] : [];
        const quePoints = !ex1 || (vq.length > 0 && vq.every((v) => pts[v]));
        if (geo || (tc.geo && Object.keys(ptsVal).length && quePoints)) {
          const txt = it.seul ? it.texte : `${ex.consigne} ${it.texte}`;
          const res = resoudreGeometrie(txt, ptsVal, sansAccents(txt.toLowerCase()), it.texte);
          // une seule réponse par question (« les longueurs AC et BC » donne deux résultats)
          blocs.push({ titre: it.marque, phrase: res.map((r) => r.phrase).join(' '), etapes: res.flatMap((r) => r.etapes) });
          continue;
        }
        let tache = forcer !== 'auto' ? forcer : choisir(ti, prev) || choisir(tc, null) || 'tout';
        if (ti.arctan) tache = 'arctan';
        // « |z1| et arg(z1) » : on étudie z1 (la tâche module / argument est déjà repérée)
        if (ex1 && ex1.tree.t === 'fn' && (ex1.tree.name === 'abs' || ex1.tree.name === 'arg')) ex1 = { ...ex1, tree: ex1.tree.a };
        if (!ex1) {
          // seulement une définition (z = …) : on la traite
          const ks = Object.keys(vars);
          if (it.seul && ks.length === 1) {
            const k = ks[0];
            Object.assign(bloc, run(tache, vars[k].tree, toLatex({ t: 'var', name: k }), memoire, ti, tc));
            bloc.enonce = `${toLatex({ t: 'var', name: k })}=${toLatex(vars[k].tree)}`;
            blocs.push(bloc);
            continue;
          }
          throw new Error('Je ne trouve pas de nombre à calculer dans cette question.');
        }
        const unknown = [...freeVars(ex1.tree)].filter((v) => !vars[v] && !pts[v]);
        if (unknown.length) throw new Error(`Je ne connais pas la valeur de ${unknown.join(', ')}. Écris par exemple « ${unknown[0]} = 1+2j ».`);
        const tree = substitute(ex1.tree, env);
        const nm = ex1.tree.t === 'var' ? toLatex(ex1.tree) : (Object.keys(vars).length ? toLatex(ex1.tree) : 'z');
        bloc.enonce = ex1.tree.t === 'var' ? `${nm}=${toLatex(defsTxt[ex1.tree.name].tree)}` : toLatex(ex1.tree);
        bloc.tache = (TACHES.find((x) => x.id === tache) || { nom: { module: 'Module', argument: 'Argument' }[tache] || tache }).nom;
        Object.assign(bloc, run(tache, tree, nm, memoire, ti, tc));
        if (ti.placer || tc.placer) bloc.complement = (bloc.complement || '') + ' Pour placer le point : abscisse = partie réelle, ordonnée = partie imaginaire.';
        prev = tache;
      } catch (e) {
        bloc.erreur = e.message || String(e);
      }
      blocs.push(bloc);
    }
  }
  return blocs;
}

// expression de la question, en ignorant ce qui n'est qu'une définition (z1 = …)
// la définition s'arrête à « , », « ; », au retour à la ligne ou à un point de fin de phrase (pas au point décimal)
function extraireExpressionHors(t, defs) {
  const cleaned = t.replace(/(?:^|\s)(z\s*_?\s*\{?\s*\w*\s*\}?|[A-Z])\s*=\s*(?:[^,;.\n]|\.(?=\S))+/g, ' ');
  return extraireExpression(cleaned);
}

function run(tache, tree, nm, memoire, ti, tc) {
  switch (tache) {
    case 'reim': return tReIm(tree, nm);
    case 'alg': {
      const r = tAlg(tree, nm, ti.viaExp || tc.viaExp);
      // si on avait trouvé l'argument « avec des arctan », on complète avec l'angle exact
      const f = memoire.find((m) => m.nom === nm && m.brut && !m.exact);
      if (f) {
        const T = [];
        const z = r.valeur;
        const m = moduleOf(z, T, nm), th = argumentOf(z, T, nm, m);
        T.push({ texte: 'Forme exponentielle :', math: `${nm}=${expLatex(m, th)}` });
        f.exact = th;
        r.etapes.push({ texte: 'On en profite pour trouver la forme exponentielle exacte :', sub: T });
        r.complement = `Forme exponentielle : \\(${nm}=${expLatex(m, th)}\\).`;
      }
      return r;
    }
    case 'conj': return tConj(tree, nm);
    case 'module': case 'argument': case 'modarg': {
      const methode = (ti.deduire || tc.deduire) && (tree.t === 'div' || tree.t === 'mul') && !isLiteral(tree) ? 'regle' : 'auto';
      const r = tModArg(tree, nm, tache, methode);
      memoire.push({ nom: nm, brut: r.brut || (r.th.atans.length ? r.th : null), exact: r.th.atans.length ? null : r.th });
      return r;
    }
    case 'exp': case 'trig': return tExp(tree, nm, tache === 'trig');
    case 'arctan': return tArctan(tree, memoire);
    default: return tTout(tree, nm);
  }
}
