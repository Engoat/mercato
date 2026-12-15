# Mercato — Plan de tâches (version 2, TypeScript et React)

Légende : `[ ]` à faire · `[x]` terminé

## Moteur (`src/engine`)

- [x] Données : les 40 cases, les 32 cartes, les constantes (`data.ts`)
- [x] Règles pures : loyers, répartition des parts, constructions, hypothèques (`rules.ts`)
- [x] Réducteur `apply` : tour, doubles, Relégation, cartes, achats, enchères, mode dette, faillites, prêts, parts, échanges (`game.ts`)
- [x] Dés injectables (`rng.ts`), bot aléatoire mais légal (`bot.ts`)

## Tests (`tests`, vitest)

- [x] loyers, constructions et hypothèques, parts, prêts, faillites, enchères, 32 cartes, Relégation
- [x] 200 parties automatiques avec vérification des invariants après chaque action

## Interface (`src/ui`)

- [x] Accueil : 2 à 6 joueurs, noms et couleurs uniques, reprise, import JSON
- [x] Plateau : bandes de championnat, propriétaire, constructions, hypothèque, parts, pions
- [x] Centre : logo, cagnotte, dés, paquets Mercato et FIFA
- [x] Panneau d'action selon la phase : lancer, achat, enchère, fin de tour, mode dette, réponse aux propositions
- [x] Fenêtres : propriétés, échange, prêts (création, remboursement, remise, renégociation), parts avec aperçu, fiche de case, carte, victoire
- [x] Animations : dés (600 ms), pion case par case, argent qui clignote ; vitesse rapide
- [x] Raccourcis : Espace, Entrée
- [x] Sauvegarde automatique, export et import JSON

## Lancement et vérification

- [x] `start.bat`, `README.md`
- [x] Parcours en vrais clics dans Edge sans fenêtre (`scripts/parcours-navigateur.mjs`) : aucune erreur de console
- [ ] Partie complète à 3 joueurs jouée à la main par Enzo
