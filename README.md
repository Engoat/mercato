# Mercato

Anciennement FootPoloy.

Jeu de plateau de présidents de club de football, de 2 à 6 joueurs sur le même écran, en français.
Achetez des clubs de huit championnats, construisez des Centres d'entraînement puis des Stades nouvelle
génération, encaissez les loyers. Deux mécaniques sont propres au jeu : les **prêts entre joueurs** et les
**parts de clubs**. Le dernier président qui n'a pas fait faillite gagne.

## Lancer le jeu

Il faut [Node.js](https://nodejs.org) 20 ou plus récent.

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
dans [`PROMPT_FOOTPOLOY.md`](PROMPT_FOOTPOLOY.md). Les cas que ce document ne tranchait pas sont décrits dans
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

| Dossier                           | Contenu                                                                                                                                                               |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/engine`                      | le moteur, en TypeScript pur, sans accès à l'écran : données, règles, réducteur `apply`, bot                                                                          |
| `src/ui`                          | l'interface React : accueil, plateau, panneaux, fenêtres                                                                                                              |
| `tests`                           | 92 tests `vitest` : loyers, constructions, parts, prêts, faillites, enchères, les 32 cartes, Relégation, et 200 parties automatiques avec vérification des invariants |
| `scripts/parcours-navigateur.mjs` | une partie jouée en vrais clics dans Edge sans fenêtre, avec captures et relevé des erreurs de la console                                                             |

```
npm test          # tous les tests (environ 2 minutes à cause des 200 parties)
npm run typecheck
```

Le moteur ne modifie jamais un état : `apply(état, action, dés)` en renvoie un nouveau. Les dés sont
injectés, si bien que chaque partie et chaque test se rejouent à l'identique.

Aucun logo ni aucune marque réelle n'apparaît dans le jeu : seuls les noms des clubs sont écrits, avec les
couleurs de leurs championnats.
