# Mercato

Anciennement FootPoloy.

Jeu de plateau de présidents de club de football, de 2 à 6 joueurs sur le même écran, en français.
Achetez des clubs de huit championnats, construisez des Centres d'entraînement puis des Stades nouvelle
génération, encaissez les loyers. Deux mécaniques sont propres au jeu : les **prêts entre joueurs** et les
**parts de clubs**. Le dernier président qui n'a pas fait faillite gagne.

## Lancer le jeu

Il faut [Node.js](https://nodejs.org) 24 ou plus récent.

- **Windows** : double-cliquez sur `start.bat`. Au premier lancement, il installe et compile le jeu, puis
  l'ouvre dans le navigateur.
- **Ailleurs** : `npm install`, puis `npm run build`, puis `npm run preview`.
- **Développement** : `npm run dev` (rechargement à chaud).

La partie est sauvegardée après chaque action dans le navigateur. Elle se reprend depuis l'accueil, et
s'exporte ou s'importe en fichier JSON.

## Jouer

- **Espace** lance les dés, **Entrée** termine le tour.
- Cliquez sur une case pour voir ses loyers, son propriétaire et ses parts.
- Pendant votre tour (ou en mode dette), les boutons **Propriétés**, **Échange**, **Prêts** et **Parts**
  ouvrent la gestion de vos biens. Une proposition s'affiche ensuite pour l'autre joueur, à qui l'on
  passe l'écran.
- « Vitesse rapide » coupe les animations.

Le livret complet est dans [`docs/REGLES.md`](docs/REGLES.md). Les règles et les chiffres de référence sont
dans [`docs/SPECIFICATION.md`](docs/SPECIFICATION.md). Les cas que ce document ne tranchait pas sont décrits dans
[`docs/DECISIONS.md`](docs/DECISIONS.md).

## En bref

- 1 500 M€ au départ, 200 M€ à chaque passage sur les Droits TV.
- Pas assez de liquide pour un paiement : **mode dette**. On revend, on hypothèque ou on emprunte, et
  la dette se règle toute seule dès que le liquide suffit. Sinon, c'est la faillite.
- **Prêts** : montant, taux (0 à 100 %) et durée (1 à 20 tours) se négocient librement. Le prêteur prend
  tout le risque : une faillite de l'emprunteur annule le prêt.
- **Parts** : jusqu'à 49 % d'un club appartenant à un autre joueur. Elles rapportent une part des loyers
  dès que le club a au moins une construction, et disparaissent quand le club change de propriétaire.
- **Trêve Internationale** : taxes, amendes et sorties de Relégation alimentent une cagnotte, que remporte
  celui qui s'arrête sur la case.

## Code

| Dossier                           | Contenu                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/core`                        | le moteur, en TypeScript pur, sans React ni accès à l'écran. `game.ts` aiguille chaque action vers son module de règles : `turn` (dés, Relégation, fin de tour), `landing` (déplacements, cases, cartes), `purchase` et `auction` (achats, enchères), `buildings`, `offers` (échanges, prêts, parts), `bankruptcy`, `money` (paiements, mode dette). `data.ts` porte le plateau et les cartes, `rules.ts` les calculs purs, `bot.ts` un joueur automatique. |
| `src/features`                    | l'interface React, un dossier par fonctionnalité : `setup` (accueil), `game` (écran de jeu, état et animations dans `useGame`), `board`, `turn` (panneau d'action, enchère, faillite), `manage`, `offers`, `loans`, `shares`, `space`, `cards`, `players`, `journal`.                                                                                                                                                                                       |
| `src/shared/ui`                   | les composants communs : fenêtre, puces de joueur et de case, champ numérique, icônes.                                                                                                                                                                                                                                                                                                                                                                      |
| `src/styles`                      | le thème (couleurs, polices) et les styles par zone.                                                                                                                                                                                                                                                                                                                                                                                                        |
| `tests`                           | les tests du moteur (loyers, constructions, parts, prêts, faillites, enchères, les 32 cartes, Relégation, parties automatiques) et de l'interface (`tests/ui`).                                                                                                                                                                                                                                                                                             |
| `scripts/parcours-navigateur.mjs` | une partie jouée en vrais clics dans Edge sans fenêtre, avec captures et relevé des erreurs de la console.                                                                                                                                                                                                                                                                                                                                                  |
| `docs`                            | `SPECIFICATION.md` (règles et chiffres de référence), `REGLES.md` (livret), `DECISIONS.md`, `TASKS.md`.                                                                                                                                                                                                                                                                                                                                                     |

```
npm test              # tests rapides (20 parties automatiques), environ 25 s
npm run test:long     # les 200 parties automatiques demandées par la spécification, environ 2 min
npm run check         # types, lint, format, code mort et tests rapides
npm run test:browser  # parcours dans Edge (après npm run build et npx vite preview --port 4178)
```

La vérification automatique de GitHub (`.github/workflows/check.yml`) lance les types, le lint, le
format, le code mort et les 200 parties à chaque envoi.

Le moteur ne modifie jamais un état : `apply(état, action, dés)` en renvoie un nouveau. Les dés sont
passés en paramètre, si bien que chaque partie et chaque test se rejouent à l'identique.

Aucun logo ni aucune marque réelle n'apparaît dans le jeu : seuls les noms des clubs sont écrits, avec les
couleurs de leurs championnats.
