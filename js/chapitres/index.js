// Liste des chapitres. Pour en ajouter un : créer js/chapitres/<nom>/index.js qui exporte
// id, nom, TACHES, detecter(texte) et resoudre(texte, tache), puis l'ajouter ici.
import * as complexes from './complexes/index.js';

export const CHAPITRES = [complexes];

export function choisirChapitre(texte, id = 'auto') {
  if (id !== 'auto') return CHAPITRES.find((c) => c.id === id) || CHAPITRES[0];
  let best = CHAPITRES[0], s = -1;
  for (const c of CHAPITRES) { const v = c.detecter(texte); if (v > s) { s = v; best = c; } }
  return best;
}
