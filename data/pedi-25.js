// Fiche 25 — sujet officiel du livret 2025 sans chapitre dédié (le livret n'en parle que dans les onychodystrophies).
// Contenu rédigé à partir du livret + notions générales : à relire avec tes cours.
window.PEDI.push({
  n: 25,
  id: 'onychogryphose',
  title: 'Onychogryphose et onychosis',
  cat: 'ongle',
  catName: 'Ongle',
  planTitle: null,
  intro: "Fiche numéro vingt-cinq : l'onychogryphose et l'onychosis. Deux ongles trop épais : l'un est juste épais, l'autre est épais ET recourbé. On suit le plan officiel en huit parties.",
  outro: "Bravo, fiche numéro vingt-cinq bouclée ! Récite-la à voix haute, partie par partie, sans regarder.",
  parts: [
    {
      title: 'Introduction / contexte',
      q: "C'est quoi ?",
      say: "L'**onychosis**, aussi appelée **pachyonychie**, est une **hypertrophie de la tablette unguéale** : l'ongle devient épais. Elle est **très fréquente**, surtout sur **O1 et O2**. L'**onychogryphose**, c'est une hypertrophie de la tablette **associée à une incurvation** de l'ongle, qui prend une forme de **corne de bélier**. Ce sont des onychodystrophies : attention, **toutes ne sont pas des onychomycoses**.",
      blocks: [
        { t: 'li', term: 'Onychosis (pachyonychie)', d: 'hypertrophie = épaississement de la tablette · très fréquente · O1 et O2' },
        { t: 'li', term: 'Onychogryphose', d: 'hypertrophie + INCURVATION · ongle en « corne de bélier »' },
        { t: 'badge', text: "Toutes ne sont pas des onychomycoses !" }
      ]
    },
    {
      title: 'Étiologie & facteurs de risque',
      q: 'Pourquoi ? Chez qui ?',
      say: "Il existe des **formes idiopathiques**, sans cause retrouvée, et des **formes secondaires** à des **affections vasculaires** ou **rhumatismales**. Les facteurs de risque sont les **microtraumatismes répétés** par le **chaussage**, un traumatisme de la matrice, les **troubles statiques** comme l'hallux valgus, l'**âge avancé**, le **diabète**, et le **manque de soins** quand la personne ne peut plus couper ses ongles.",
      blocks: [
        { t: 'li', term: 'Formes', d: 'idiopathiques · secondaires (vasculaires, rhumatismales)' },
        { t: 'chips', items: ['microtraumas du chaussage', 'trauma matriciel', 'troubles statiques', 'sujet âgé', 'diabète', 'manque de soins'] }
      ]
    },
    {
      title: 'Physiopathologie',
      q: 'Comment ? (dans le corps)',
      say: "La **matrice** souffre : elle produit une **kératine en excès** et désorganisée, donc la tablette **s'épaissit**. Dans l'onychogryphose, la pousse devient **asymétrique** : un côté pousse plus vite que l'autre, et l'ongle **s'incurve** au lieu d'avancer droit. L'ongle perd son adhérence au lit, avec souvent une **hyperkératose sous-unguéale**.",
      blocks: [
        { t: 'li', term: 'Onychosis', d: 'matrice lésée → kératine en excès → tablette épaisse' },
        { t: 'li', term: 'Onychogryphose', d: 'pousse ASYMÉTRIQUE → incurvation' },
        { t: 'li', term: 'Associé', d: 'perte d’adhérence · hyperkératose sous-unguéale' }
      ]
    },
    {
      title: 'Signes cliniques & symptômes',
      q: "Qu'est-ce qu'on voit ?",
      say: "On voit un ongle **épais**, **dur**, **opaque**, de couleur **jaune à brun**, souvent strié. Le patient a une **douleur à la pression du chaussage** et une gêne à la marche. On peut trouver un **hématome sous-unguéal** ou une **onycholyse**. Dans l'onychogryphose, l'ongle est **recourbé en corne de bélier** et peut **blesser les orteils voisins**, avec un risque d'**ulcération** et d'**infection**.",
      blocks: [
        { t: 'card', title: 'Onychosis', items: ['Ongle épais, dur, opaque', 'Jaune → brun, strié', 'Douleur au chaussage', 'Hématome / onycholyse possibles'] },
        { t: 'card', title: 'Onychogryphose', items: ['Ongle recourbé « corne de bélier »', 'Blesse les orteils voisins', 'Risque ulcération & infection'] }
      ]
    },
    {
      title: 'Diagnostic',
      q: 'Comment on en est sûr ?',
      say: "Le diagnostic est **clinique** : interrogatoire (chaussage, traumatisme, âge, diabète, troubles circulatoires) et examen de l'ongle. Le diagnostic différentiel principal est l'**onychomycose** : en cas de doute, on oriente pour un **prélèvement mycologique**. On pense aussi au **psoriasis unguéal**.",
      blocks: [
        { t: 'li', term: 'Clinique', d: 'interrogatoire (chaussage, trauma, âge, diabète, circulation) + examen' },
        { t: 'badge', text: 'Différentiel n°1 : ONYCHOMYCOSE → prélèvement mycologique' },
        { t: 'li', term: 'Autre différentiel', d: 'psoriasis unguéal' }
      ]
    },
    {
      title: 'Traitement & prise en charge',
      q: "Qu'est-ce qu'on fait ?",
      say: "En pédicurie, je **réduis l'épaisseur** de l'ongle par **fraisage** et je **coupe** à la pince, sans blesser le lit. Les soins sont **réguliers**, toutes les quatre à huit semaines. Je protège les orteils avec une **orthoplastie** si besoin et je conseille un **chaussage adapté**. Si l'onychogryphose est sévère ou récidivante, j'oriente vers le **médecin** pour une **ablation** de l'ongle. Chez le **diabétique** ou l'**artéritique**, je redouble de prudence.",
      blocks: [
        { t: 'li', term: 'Soin', d: 'FRAISAGE pour réduire l’épaisseur + coupe à la pince' },
        { t: 'li', term: 'Suivi', d: 'soins réguliers (4 à 8 semaines) · orthoplastie · chaussage adapté' },
        { t: 'li', term: 'Si sévère', d: 'orientation MÉDECIN (ablation de l’ongle)' },
        { t: 'badge', text: 'Diabétique / artéritique : prudence, aucune plaie' }
      ]
    },
    {
      title: 'Pronostic',
      q: 'Et après ?',
      say: "C'est une affection **bénigne** mais **chronique** : la matrice reste abîmée, donc l'ongle **repousse épais**, d'où l'intérêt de soins réguliers. Sans soins, le risque est l'**ulcération** et l'**infection**, plus grave chez le **diabétique** et l'**artéritique**.",
      blocks: [
        { t: 'li', term: 'Évolution', d: 'BÉNIGNE mais CHRONIQUE · repousse épaisse' },
        { t: 'li', term: 'Sans soins', d: 'ulcération, infection (grave si diabète / AOMI)' }
      ]
    },
    {
      title: 'Prévention & dépistage',
      q: "Comment l'éviter ?",
      say: "Je conseille un **chaussage adapté**, assez large et haut à l'avant-pied, une **coupe droite** des ongles et des **soins de pédicurie réguliers**. Je **dépiste** chez les personnes **âgées** et **diabétiques** qui ne peuvent plus entretenir leurs ongles, et je fais prendre en charge les **troubles statiques**.",
      blocks: [
        { t: 'chips', items: ['chaussage large et haut', 'coupe droite', 'soins réguliers'] },
        { t: 'li', term: 'Dépistage', d: 'sujets âgés · diabétiques · troubles statiques' }
      ]
    }
  ],
  memo: [
    { q: "C'est quoi ?", k: 'onychosis = ongle épais (O1-O2) · onychogryphose = épais + incurvé (corne de bélier)' },
    { q: 'Pourquoi ? Chez qui ?', k: 'idiopathique · vasculaire, rhumatismale · chaussage · âgé · diabète · manque de soins' },
    { q: 'Comment ?', k: 'matrice lésée → kératine en excès · pousse asymétrique → incurvation' },
    { q: 'On voit quoi ?', k: 'épais, dur, jaune-brun · douleur chaussage · corne de bélier · blesse orteils voisins' },
    { q: 'Sûr comment ?', k: 'clinique · ≠ ONYCHOMYCOSE (prélèvement) · ≠ psoriasis' },
    { q: 'On fait quoi ?', k: 'fraisage + coupe · soins 4-8 sem · orthoplastie · médecin si sévère' },
    { q: 'Et après ?', k: 'bénin mais chronique · repousse épaisse · risque ulcération si négligé' },
    { q: "L'éviter ?", k: 'chaussage adapté · coupe droite · soins réguliers · dépister âgés / diabétiques' }
  ],
  quiz: [
    { q: 'Onychosis vs onychogryphose ?', a: 'onychosis = épaississement seul · onychogryphose = épaississement + incurvation' },
    { q: 'Quels orteils sont le plus touchés par l’onychosis ?', a: 'O1 et O2' },
    { q: 'Diagnostic différentiel à éliminer ?', a: 'l’onychomycose → prélèvement mycologique' },
    { q: 'Le soin du pédicure ?', a: 'fraisage pour réduire l’épaisseur + coupe, soins réguliers' }
  ],
  photos: [],
  livret: "<p><strong>Onychosis (ou pachyonychie)</strong> : hypertrophie unguéale fréquente +++ (O1 et O2). Le diagnostic différentiel doit être fait avec une onychomycose et une onychogryphose /!\\ toutes ne sont pas des onychomycoses.</p><p>Étiologie : formes idiopathiques, ou formes secondaires à des affections vasculaires, rhumatismales.</p><p><strong>Onychogryphose</strong> : hypertrophie de la tablette associée à une incurvation unguéale.</p>",
  video: ''
});
