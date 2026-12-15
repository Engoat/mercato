# Mercato — critique

Écrite le 2026-12-16, après la remise en état (branche `nettoyage`). Les corrections viendront ensuite.

## En bref

Le cœur du jeu est sain : une fonction pure `apply(state, action, rng)` qui ne fait aucune entrée-sortie,
un tirage aléatoire injecté (donc des parties rejouables), 103 tests et 82 % des lignes couvertes.
L'interface, autrefois en un seul bloc, est rangée par fonctionnalité, et aucun composant ne dépasse
213 lignes. Les défauts restants tiennent à la frontière entre le moteur et l'interface : le moteur
produit du texte français déjà rédigé, au lieu de faits que l'interface mettrait en mots.

## Ce qui est solide

- **Moteur pur** (`src/core`) : aucun import de React, aucun accès au DOM ni au stockage ; une action
  invalide lève `GameError` sans modifier l'état.
- **Hasard injecté** : `rng` est passé à `apply`, ce qui rend chaque test déterministe.
- **Règles écrites** (`docs/REGLES.md`, `docs/SPECIFICATION.md`) et décisions tracées
  (`docs/DECISIONS.md`).
- **Parcours navigateur** (`npm run test:browser`) : une partie jouée dans Edge, sans erreur console.

## Problèmes, du plus grave au moins grave

### 1. Le moteur écrit le texte affiché — moyen

Le journal est fait de phrases françaises fabriquées dans le moteur (`log(state, "… déclare faillite
envers …")` dans `src/core/bankruptcy.ts`, `auction.ts` et les autres). Les refus de `canBuild` et
`canUnmortgage` sont aussi des phrases (`src/core/rules.ts:177` et `:207`).

Conséquences : on ne peut pas filtrer le journal par type d'événement ni le traduire, et les tests
vérifient des phrases au lieu de faits. **À faire (lot 3, en attente de ta décision) :** des événements
typés (`{ kind: "bankrupt", player, creditor }`) dans le moteur, mis en mots par
`src/features/journal`.

### 2. Les montants ne sont pas tous mis en forme — faible, visible

`money()` (`src/core/journal.ts`) écrit « 1 303 M€ » avec un espace des milliers, mais `rules.ts:177`
et `:207` écrivent le nombre brut (« Il faut 1303 M€ »). **À faire :** passer par `money()` partout ;
c'est une correction d'une ligne, et le point 1 la rendrait automatique.

### 3. Deux `describeAssets` presque identiques — faible

`src/core/offers.ts:132` et `src/features/offers/describe.tsx:5` décrivent un lot d'actifs. Seule la
version de l'interface signale « (hyp.) » pour une propriété hypothéquée : le journal ne le dit pas.
**À faire :** une seule fonction, dans le moteur, avec l'information d'hypothèque.

### 4. Les accès par indice ne sont pas vérifiés par le compilateur — moyen

Avec l'option `noUncheckedIndexedAccess`, TypeScript signale 630 endroits où un `tableau[i]` est
supposé exister (`state.players[player]`, `BOARD[space]`…). La plupart sont sûrs par construction (le
plateau a 40 cases), mais rien ne le prouve. **À décider :** activer l'option et ajouter des accès
vérifiés (`at()`, fonctions `playerOf`, `spaceOf` qui lèvent `GameError`). C'est un gros chantier, utile
surtout avec le point 5, puisqu'une partie sauvegardée est relue sans vérification complète.

### 5. Une sauvegarde est à peine vérifiée à la relecture — moyen

La partie est sauvegardée dans le navigateur à chaque coup (`src/features/game/useGame.ts`). À la
relecture, `parseSavedGame` (`src/core/save.ts`) vérifie seulement la version et la présence de trois
tableaux, puis affirme que le reste est un `GameState` complet. Une sauvegarde abîmée (ancienne
version du jeu, stockage tronqué) passe ce contrôle et fait planter la partie plus tard, loin de la
cause. **À faire :** vérifier chaque champ, comme le fait désormais Nexus (`src/lib/untrusted.ts`), et
proposer de recommencer si la sauvegarde est illisible.

### 6. Couverture inégale — faible

82 % des lignes mais 66 % des branches : les cas rares (faillite en cascade, enchère sans enchérisseur,
prêt non remboursé) sont les moins testés. **À faire :** un test par règle de `docs/REGLES.md`, en
partant des branches non couvertes (`npm run test:coverage`).

## Outils et méthodes

| Outil                             | Verdict                                                  |
| --------------------------------- | -------------------------------------------------------- |
| React 19 + reducer pur            | Le bon modèle pour un jeu au tour par tour.              |
| Vite 8, Vitest 5, Tailwind 4      | À jour, rapides.                                         |
| ESLint strict, Prettier, knip, CI | En place ; lint sans aucun avertissement toléré.         |
| Parcours Edge maison              | Utile ; il n'est pas dans la CI (il faut un navigateur). |
| Sauvegarde dans `localStorage`    | Pratique ; la relecture doit être vérifiée (point 5).    |

## Décisions qui te reviennent

1. **Lot 3, événements typés** (point 1).
2. **`noUncheckedIndexedAccess`** (point 4).
3. **Nom du dossier** : il s'appelle encore `nouveau_monopoly` (et le dépôt distant `footpoloy`) alors
   que le jeu s'appelle Mercato.
