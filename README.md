# RemPodo — Pédicurie par cœur

Application web hors ligne (PWA) pour **apprendre par cœur les 25 fiches de pédicurie** de l'oral (24 + onychogryphose), toutes sur le plan officiel en 8 parties. Elle s'installe sur l'écran d'accueil (Safari → Partager → « Sur l'écran d'accueil ») et s'ouvre en plein écran.

## Apprendre « par cœur »
Chaque partie d'une fiche passe par 4 étapes, avec de moins en moins d'aide :
1. **Découvre** : lire la partie à voix haute (bouton *Écouter* pour l'entendre), mots-clés surlignés, dessins de la vidéo.
2. **Complète** : les mots-clés sont cachés, on les dit puis on touche le trou.
3. **Initiales** : il ne reste que la 1re lettre de chaque mot.
4. **Récite** : page blanche, on récite à voix haute puis on **coche chaque idée dite**. À 80 % la partie est **sue** ; sinon elle revient plus tard dans la séance.

Les parties apprises dans une séance sont entrelacées (A lire, A trous, B lire, B trous, A initiales…) pour espacer les répétitions. Une partie sue revient à réciter juste avant d'être oubliée (FSRS, resserré avant la date de l'oral).

- **Séance du jour** : les parties à réciter + 2 nouvelles parties de la fiche en cours (réglable), objectif quotidien, XP, série de jours.
- **Mes 25 fiches** : chaque fiche est un anneau de 8 arcs, un par partie, aux couleurs du plan (les mêmes que dans les vidéos).
- **Mots-clés express**, **Oral blanc** (tirage au sort, 15 min ; les oublis se retravaillent ensuite), **Quiz et photos** (cartes FSRS), **Images à trous**.
- Lecture complète de chaque fiche (texte de l'oral, dessins, photos, livret), recherche, thème sombre, sauvegarde JSON PC ↔ téléphone.

## Fichiers
- `index.html`, `ui.css` (interface), `styles.css` (composants hérités : lecture, oral blanc, cartes, images à trous).
- `js/learn.js` : le mode « Par cœur » ; `js/app.js` : accueil, fiches, réglages, navigation ; `js/store.js` : progression (localStorage).
- `data/` : contenu des fiches ; `illus/`, `photos/` : images ; `fonts/` : Nunito (licence OFL).
- Nouvelle version : changer `?v=` dans `index.html` et `CACHE_NAME` dans `sw.js`.
