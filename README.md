# Maths hors ligne : nombres complexes

Appli pour téléphone qui résout les exercices de nombres complexes (notation j) **étape par étape, sans internet**.

**Ouvrir l'appli : https://kiinos1234-max.github.io/maths-hors-ligne/**

## Ce qu'elle fait
- Saisie au clavier (clavier maths intégré) ou **photo d'un énoncé imprimé**.
- Calcul **exact** par les règles du cours (pas d'IA qui devine) : partie réelle et imaginaire, formes algébrique, exponentielle et trigonométrique, module et argument dans ]−π ; π], conjugué, quotients et puissances, valeur exacte d'arctan, géométrie (rectangle, carré, parallélogramme, triangle, milieu, rotation…).
- Une phrase de réponse claire, puis toutes les étapes, avec les valeurs exactes et à 10⁻² près.
- La photo est lue sur le téléphone même (modèle Pix2Text-MFR compressé, ~31 Mo) : rien n'est envoyé sur internet.

## L'installer sur un téléphone
1. Ouvrir l'adresse ci-dessus une fois avec internet.
2. Attendre « ✅ Prête hors ligne » en bas de la page (environ 43 Mo à télécharger la première fois).
3. Menu du navigateur → « Ajouter à l'écran d'accueil ». Ensuite, elle marche sans internet.

## Pour les développeurs
- Aucune étape de construction : modules JavaScript servis tels quels.
- Après toute modification : `node outils/maj-sw.js` (met à jour la liste des fichiers mis en cache et les versions). La liste vient de git : un nouveau fichier doit d'abord être ajouté (`git add`).
- Une nouvelle version s'installe en arrière-plan et sert à l'ouverture suivante. Le modèle (.onnx et .wasm, ~42 Mo) a son propre cache : il n'est retéléchargé que s'il change.
- En local (`localhost`), le service worker sert d'abord les fichiers du disque : les modifications se voient tout de suite.

## Licences des éléments inclus
- KaTeX (affichage des formules) : MIT — `vendor/katex/LICENCE-katex.md`
- ONNX Runtime Web (calcul du modèle) : MIT — `vendor/ort/LICENCE-onnxruntime.md`, composants tiers — `vendor/ort/ThirdPartyNotices.txt`
- Modèle Pix2Text-MFR 1.5 (lecture des formules), converti et compressé : MIT — `vendor/mfr/LICENCE.md` (fiche du modèle : `vendor/mfr/LICENCE-pix2text-mfr.md`)
