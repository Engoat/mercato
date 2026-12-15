# PROMPT — Construire FootPoloy de A à Z

Tu travailles dans le dossier `C:\Users\HP\Desktop\nouveau_monopoly` (vide au départ).
Ta mission : construire **FootPoloy**, un Monopoly sur le thème du football, **complet et jouable**, en local, de 2 à 6 joueurs humains sur le même écran.

Toutes les règles et tous les chiffres de ce document sont **VALIDÉS**. Tu ne les modifies pas, tu ne proposes pas d'alternatives, tu ne simplifies rien. Si un point n'est vraiment pas couvert ici, tu prends la décision la plus proche du Monopoly classique, tu la notes dans `docs/DECISIONS.md` et tu continues sans m'interrompre.

---

## 0. Contraintes techniques

- HTML + CSS + JavaScript vanilla (modules ES). Pas de framework, pas de build, pas de dépendance à installer pour jouer.
- Le jeu se lance en ouvrant `index.html` via un petit serveur local. Fournis `start.bat`, qui lance `npx serve .` ou `python -m http.server 8000`, puis ouvre le navigateur.
- Le jeu fonctionne entièrement hors ligne. Les polices et icônes sont embarquées ou système, pas de CDN obligatoire.
- Tous les textes du jeu sont en français.
- Unité monétaire : **M€** (affichée « 200 M€ »). Tous les montants sont des entiers.
- Le moteur de jeu est **séparé de l'affichage** : c'est du JS pur, sans aucun accès au DOM, testable avec Node.
- Tests : `node --test` (natif, aucune dépendance), dans `tests/`.

### Arborescence attendue

```
nouveau_monopoly/
├── index.html
├── start.bat
├── README.md                 (comment lancer, comment jouer, résumé des règles)
├── css/
│   ├── base.css              (variables, reset, typo)
│   ├── board.css
│   └── ui.css                (panneaux, modales, journal)
├── js/
│   ├── main.js               (point d'entrée)
│   ├── data/
│   │   ├── board.js          (les 40 cases avec tous les chiffres)
│   │   ├── cards.js          (16 Mercato + 16 FIFA)
│   │   └── config.js         (constantes : argent de départ, limites, taux…)
│   ├── engine/
│   │   ├── state.js          (création et sérialisation de l'état)
│   │   ├── dice.js           (RNG injectable pour les tests)
│   │   ├── turn.js           (déroulement d'un tour, machine à états)
│   │   ├── rent.js           (calcul des loyers)
│   │   ├── properties.js     (achat, construction, vente, hypothèque)
│   │   ├── auction.js
│   │   ├── trade.js
│   │   ├── cards.js          (exécution des effets de cartes)
│   │   ├── relegation.js     (prison)
│   │   ├── loans.js
│   │   ├── shares.js
│   │   ├── bankruptcy.js
│   │   └── log.js
│   └── ui/
│       ├── setup.js          (écran de configuration)
│       ├── boardView.js
│       ├── playerPanel.js
│       ├── modals.js         (achat, enchère, construction, hypothèque, échange, prêt, parts, carte)
│       ├── logView.js
│       └── animations.js     (dés, déplacement des pions)
├── tests/
│   ├── rent.test.js
│   ├── shares.test.js
│   ├── loans.test.js
│   ├── bankruptcy.test.js
│   ├── auction.test.js
│   ├── building.test.js
│   ├── cards.test.js
│   ├── relegation.test.js
│   └── simulation.test.js    (parties complètes automatiques)
└── docs/
    ├── REGLES.md             (livret de règles complet pour les joueurs)
    ├── TASKS.md              (plan de tâches coché au fur et à mesure)
    └── DECISIONS.md          (décisions prises hors du présent document)
```

---

## 1. Le plateau — les 40 cases (ordre exact, sens horaire depuis Droits TV)

Légende des loyers : **nu / 1 CE / 2 CE / 3 CE / 4 CE / SNG** (CE = Centre d'entraînement, SNG = Stade nouvelle génération).
Hyp. = valeur d'hypothèque. Constr. = coût d'un CE, identique pour un SNG.

| #   | Case                     | Type                             | Prix | Loyers (nu / 1 / 2 / 3 / 4 / SNG)                            | Constr. | Hyp. |
| --- | ------------------------ | -------------------------------- | ---- | ------------------------------------------------------------ | ------- | ---- |
| 0   | **Droits TV**            | Départ                           | —    | On touche 200 en passant ou en s'arrêtant                    | —       | —    |
| 1   | Al Nassr                 | Club — Marron (Saudi Pro League) | 60   | 2 / 10 / 30 / 90 / 160 / 250                                 | 50      | 30   |
| 2   | FIFA                     | Carte                            | —    | —                                                            | —       | —    |
| 3   | Al Hilal                 | Club — Marron                    | 60   | 4 / 20 / 60 / 180 / 320 / 450                                | 50      | 30   |
| 4   | **Fair-Play Financier**  | Taxe                             | —    | Payer 200 → cagnotte Trêve                                   | —       | —    |
| 5   | Santiago Bernabéu        | Stade                            | 200  | voir §1.2                                                    | —       | 100  |
| 6   | PSV                      | Club — Bleu clair (Eredivisie)   | 100  | 6 / 30 / 90 / 270 / 400 / 550                                | 50      | 50   |
| 7   | Mercato                  | Carte                            | —    | —                                                            | —       | —    |
| 8   | Ajax                     | Club — Bleu clair                | 100  | 6 / 30 / 90 / 270 / 400 / 550                                | 50      | 50   |
| 9   | Feyenoord                | Club — Bleu clair                | 120  | 8 / 40 / 100 / 300 / 450 / 600                               | 50      | 60   |
| 10  | **Relégation**           | Prison / simple visite           | —    | —                                                            | —       | —    |
| 11  | Sporting CP              | Club — Rose (Liga Portugal)      | 140  | 10 / 50 / 150 / 450 / 625 / 750                              | 100     | 70   |
| 12  | Nike                     | Équipementier                    | 150  | voir §1.3                                                    | —       | 75   |
| 13  | Benfica                  | Club — Rose                      | 140  | 10 / 50 / 150 / 450 / 625 / 750                              | 100     | 70   |
| 14  | Porto                    | Club — Rose                      | 160  | 12 / 60 / 180 / 500 / 700 / 900                              | 100     | 80   |
| 15  | Wembley                  | Stade                            | 200  | voir §1.2                                                    | —       | 100  |
| 16  | Lyon                     | Club — Orange (Ligue 1)          | 180  | 14 / 70 / 200 / 550 / 750 / 950                              | 100     | 90   |
| 17  | FIFA                     | Carte                            | —    | —                                                            | —       | —    |
| 18  | Marseille                | Club — Orange                    | 180  | 14 / 70 / 200 / 550 / 750 / 950                              | 100     | 90   |
| 19  | PSG                      | Club — Orange                    | 200  | 16 / 80 / 220 / 600 / 800 / 1000                             | 100     | 100  |
| 20  | **Trêve Internationale** | Parc gratuit                     | —    | Le joueur qui s'arrête ici remporte la cagnotte              | —       | —    |
| 21  | Dortmund                 | Club — Rouge (Bundesliga)        | 220  | 18 / 90 / 250 / 700 / 875 / 1050                             | 150     | 110  |
| 22  | Mercato                  | Carte                            | —    | —                                                            | —       | —    |
| 23  | Leverkusen               | Club — Rouge                     | 220  | 18 / 90 / 250 / 700 / 875 / 1050                             | 150     | 110  |
| 24  | Bayern Munich            | Club — Rouge                     | 240  | 20 / 100 / 300 / 750 / 925 / 1100                            | 150     | 120  |
| 25  | San Siro                 | Stade                            | 200  | voir §1.2                                                    | —       | 100  |
| 26  | AC Milan                 | Club — Jaune (Serie A)           | 260  | 22 / 110 / 330 / 800 / 975 / 1150                            | 150     | 130  |
| 27  | Inter                    | Club — Jaune                     | 260  | 22 / 110 / 330 / 800 / 975 / 1150                            | 150     | 130  |
| 28  | Adidas                   | Équipementier                    | 150  | voir §1.3                                                    | —       | 75   |
| 29  | Juventus                 | Club — Jaune                     | 280  | 24 / 120 / 360 / 850 / 1025 / 1200                           | 150     | 140  |
| 30  | **Relégué !**            | Aller en prison                  | —    | Envoie directement en Relégation, sans toucher les Droits TV | —       | —    |
| 31  | Liverpool                | Club — Vert (Premier League)     | 300  | 26 / 130 / 390 / 900 / 1100 / 1275                           | 200     | 150  |
| 32  | Manchester United        | Club — Vert                      | 300  | 26 / 130 / 390 / 900 / 1100 / 1275                           | 200     | 150  |
| 33  | FIFA                     | Carte                            | —    | —                                                            | —       | —    |
| 34  | Manchester City          | Club — Vert                      | 320  | 28 / 150 / 450 / 1000 / 1200 / 1400                          | 200     | 160  |
| 35  | Parc des Princes         | Stade                            | 200  | voir §1.2                                                    | —       | 100  |
| 36  | Mercato                  | Carte                            | —    | —                                                            | —       | —    |
| 37  | FC Barcelone             | Club — Bleu foncé (La Liga)      | 350  | 35 / 175 / 500 / 1100 / 1300 / 1500                          | 200     | 175  |
| 38  | **Salary Cap**           | Taxe                             | —    | Payer 100 → cagnotte Trêve                                   | —       | —    |
| 39  | Real Madrid              | Club — Bleu foncé                | 400  | 50 / 200 / 600 / 1400 / 1700 / 2000                          | 200     | 200  |

### 1.1 Couleurs des championnats (pour l'affichage)

| Championnat      | Couleur    | Hex suggéré | Nb clubs |
| ---------------- | ---------- | ----------- | -------- |
| Saudi Pro League | Marron     | #8B5A2B     | 2        |
| Eredivisie       | Bleu clair | #7EC8E3     | 3        |
| Liga Portugal    | Rose       | #E75480     | 3        |
| Ligue 1          | Orange     | #F28C28     | 3        |
| Bundesliga       | Rouge      | #D62828     | 3        |
| Serie A          | Jaune      | #F5C518     | 3        |
| Premier League   | Vert       | #2E8B57     | 3        |
| La Liga          | Bleu foncé | #1D3557     | 2        |

### 1.2 Stades (gares)

Loyer selon le nombre de stades possédés par le propriétaire : **1 → 25, 2 → 50, 3 → 100, 4 → 200**.
On ne construit pas sur un stade.

### 1.3 Équipementiers (compagnies)

Loyer = **total des dés × 4** si le propriétaire en possède 1, **total des dés × 10** s'il possède Nike et Adidas.
Si le joueur arrive par une carte (sans lancer), il lance les dés pour calculer le loyer.
On ne construit pas sur un équipementier.

### 1.4 Constantes (`config.js`)

- Argent de départ : **1500** par joueur
- Droits TV : **200**
- Stock de la banque : **32 Centres d'entraînement**, **12 Stades nouvelle génération**
- Taux de levée d'hypothèque : **10 %** (arrondi à l'entier supérieur)
- Revente d'une construction à la banque : **50 %** de son coût
- Sortie de Relégation en payant : **50**
- Durée max en Relégation : **3 tours**
- Part maximale cumulée détenue par des actionnaires sur une propriété : **49 %**
- Mise minimale en enchère : **10** ; incrément minimal : **10**

---

## 2. Les 32 cartes (texte affiché + effet exact)

Les deux paquets sont mélangés au début de la partie. Une carte tirée retourne sous le paquet, sauf « Remontée directe » : le joueur la garde jusqu'à l'utiliser ou la céder (échange ou vente à un autre joueur). Elle revient ensuite sous son paquet d'origine.
Toutes les amendes payées à la banque via une carte vont dans la **cagnotte de la Trêve Internationale**.

### 2.1 Mercato (16 cartes)

| #   | Texte                                                                                                                                                    | Effet                                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| M1  | « Signature d'un contrat TV record ! Avance jusqu'aux Droits TV. »                                                                                       | Aller case 0, toucher 200                                                 |
| M2  | « Le Real Madrid t'invite au Bernabéu pour négocier : avance jusqu'au Real Madrid. »                                                                     | Aller case 39 (si on passe par Droits TV, toucher 200)                    |
| M3  | « Match de gala en Bavière : avance jusqu'au Bayern Munich. »                                                                                            | Aller case 24 (toucher 200 si passage par Droits TV)                      |
| M4  | « Tournée au Portugal : avance jusqu'au Sporting CP. »                                                                                                   | Aller case 11 (toucher 200 si passage par Droits TV)                      |
| M5  | « Déplacement de supporters : avance jusqu'au stade le plus proche. Si un joueur le possède, paie-lui le double du loyer. Sinon tu peux l'acheter. »     | Stade suivant dans le sens du jeu ; loyer × 2                             |
| M6  | « Déplacement de supporters : avance jusqu'au stade le plus proche. Si un joueur le possède, paie-lui le double du loyer. Sinon tu peux l'acheter. »     | Identique à M5                                                            |
| M7  | « Contrat d'équipementier : avance jusqu'à l'équipementier le plus proche. S'il appartient à un joueur, lance les dés et paie-lui 10 fois le résultat. » | Équipementier suivant ; loyer = dés × 10, quel que soit le nombre possédé |
| M8  | « Prime de qualification européenne : la banque te verse 50. »                                                                                           | +50                                                                       |
| M9  | « Remontée directe — Tu peux quitter la Relégation gratuitement. Conserve cette carte. »                                                                 | Carte conservable                                                         |
| M10 | « Contre-attaque ratée : recule de 3 cases. »                                                                                                            | −3 cases, puis on résout la case d'arrivée                                |
| M11 | « Scandale de matchs truqués : Relégué ! Va directement en Relégation sans passer par les Droits TV. »                                                   | Aller en Relégation                                                       |
| M12 | « Mise aux normes UEFA de tes infrastructures : paie 25 par Centre d'entraînement et 100 par Stade nouvelle génération. »                                | Réparations 25 / 100 → cagnotte                                           |
| M13 | « Carton jaune pour contestation : amende de 15. »                                                                                                       | −15 → cagnotte                                                            |
| M14 | « Match au sommet à Wembley : avance jusqu'à Wembley. »                                                                                                  | Aller case 15 (toucher 200 si passage par Droits TV)                      |
| M15 | « Élu président de la Ligue : verse 50 à chaque joueur. »                                                                                                | −50 × (nb d'autres joueurs actifs), versés aux joueurs                    |
| M16 | « Vente d'un jeune talent au prix fort : reçois 150. »                                                                                                   | +150                                                                      |

### 2.2 FIFA (16 cartes)

| #   | Texte                                                                                                        | Effet                            |
| --- | ------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| F1  | « Le calendrier FIFA te favorise : avance jusqu'aux Droits TV. »                                             | Aller case 0, toucher 200        |
| F2  | « Erreur de la FIFA dans le calcul des primes, en ta faveur : reçois 200. »                                  | +200                             |
| F3  | « Blessure de ton capitaine, frais médicaux : paie 50. »                                                     | −50 → cagnotte                   |
| F4  | « Vente de maillots collectors : reçois 50. »                                                                | +50                              |
| F5  | « Remontée directe — Tu peux quitter la Relégation gratuitement. Conserve cette carte. »                     | Carte conservable                |
| F6  | « Contrôle antidopage positif : Relégué ! Va directement en Relégation sans passer par les Droits TV. »      | Aller en Relégation              |
| F7  | « Prime de Coupe du Monde des clubs : reçois 100. »                                                          | +100                             |
| F8  | « Remboursement de la FIFA : reçois 20. »                                                                    | +20                              |
| F9  | « Jubilé de ta légende : chaque joueur te verse 10. »                                                        | +10 de chaque autre joueur actif |
| F10 | « Fonds de solidarité FIFA : reçois 100. »                                                                   | +100                             |
| F11 | « Rénovation d'urgence du centre médical : paie 100. »                                                       | −100 → cagnotte                  |
| F12 | « Formation des jeunes, cotisation au centre de formation : paie 50. »                                       | −50 → cagnotte                   |
| F13 | « Consultant sur une chaîne sportive : reçois 25. »                                                          | +25                              |
| F14 | « Audit FIFA des infrastructures : paie 40 par Centre d'entraînement et 115 par Stade nouvelle génération. » | Réparations 40 / 115 → cagnotte  |
| F15 | « Trophée du fair-play, 2e place : reçois 10. »                                                              | +10                              |
| F16 | « Droits d'image d'un ancien joueur : reçois 100. »                                                          | +100                             |

---

## 3. Règles classiques (toutes obligatoires)

### 3.1 Mise en place

- Écran de configuration : de 2 à 6 joueurs, un nom (obligatoire, unique) et une couleur de pion (unique) par joueur.
- Ordre de jeu : chaque joueur lance les deux dés, le plus haut total commence, puis on tourne dans le sens horaire. En cas d'égalité pour la 1re place, seuls les joueurs à égalité relancent.
- Chaque joueur reçoit 1500. Tous les pions sont sur Droits TV.

### 3.2 Tour de jeu

1. Le joueur lance les deux dés et avance du total.
2. S'il passe par Droits TV ou s'y arrête, il touche 200.
3. Il résout la case d'arrivée (achat, loyer, carte, taxe, etc.).
4. **Double** : il rejoue après avoir résolu la case. **3 doubles consécutifs** : il va directement en Relégation (sans résoudre la 3e case ni toucher les Droits TV) et son tour s'arrête.
5. À tout moment pendant **son** tour (avant ou après le lancer), le joueur actif peut : construire, vendre des constructions, hypothéquer, lever une hypothèque, proposer un échange, proposer ou demander un prêt, rembourser un prêt par anticipation, acheter ou vendre des parts.
6. Il clique sur « Fin de tour ».

### 3.3 Achat et enchères

- Sur une propriété libre (club, stade, équipementier), le joueur peut l'acheter au prix indiqué.
- S'il refuse, ou s'il n'a pas assez d'argent, **enchère obligatoire** ouverte à **tous** les joueurs actifs, y compris celui qui a refusé.
- Déroulement : mise de départ 10, incrément minimal 10. Les joueurs enchérissent à tour de rôle ou passent. Un joueur qui passe ne peut plus revenir. Personne ne peut miser plus que son argent liquide. Le dernier enchérisseur gagne et paie sa mise. Si personne ne mise, la propriété reste à la banque.

### 3.4 Loyers

- Clubs : loyer selon le nombre de constructions (tableau §1). **Loyer nu doublé** si le propriétaire possède tout le championnat, qu'aucune propriété du groupe n'est hypothéquée et que celle-ci n'a aucune construction.
- Stades : §1.2. Équipementiers : §1.3.
- **Aucun loyer** sur une propriété hypothéquée.
- Le propriétaire touche le loyer même s'il est en Relégation.
- Le loyer est prélevé automatiquement. Si le joueur n'a pas assez de liquide, il passe en **mode dette** (§3.9).

### 3.5 Constructions

- On construit seulement si l'on possède **tous** les clubs du championnat et qu'**aucun** d'eux n'est hypothéqué.
- **Construction équilibrée** : l'écart de constructions entre deux clubs du même championnat ne peut jamais dépasser 1, à la construction comme à la revente.
- Un Stade nouvelle génération s'obtient à la place de 4 Centres d'entraînement, en payant le coût de construction. Les 4 CE retournent à la banque.
- Stock limité à 32 CE et 12 SNG. Quand le stock de CE est épuisé, on ne peut plus en construire. Si plusieurs joueurs veulent les derniers CE ou SNG au même moment, on fait une enchère.
- Revente : 50 % du coût, à tout moment de son tour ou en mode dette. Revendre un SNG le remplace par 4 CE si le stock le permet ; sinon, il faut tout revendre jusqu'au niveau permis par le stock.
- Pas de construction sur les stades ni les équipementiers.

### 3.6 Hypothèques

- On hypothèque une propriété **sans aucune construction dans tout son championnat**. On reçoit alors sa valeur d'hypothèque.
- Pour lever l'hypothèque, on paie la valeur d'hypothèque + 10 % (arrondi à l'entier supérieur).
- Une propriété hypothéquée transférée à un autre joueur (échange, faillite) oblige celui-ci à payer immédiatement les 10 %. Il peut ensuite lever l'hypothèque tout de suite (en payant la valeur + 10 % une nouvelle fois) ou la garder hypothéquée.

### 3.7 Échanges

- Le joueur actif peut proposer à n'importe quel joueur un échange combinant : propriétés (sans constructions dans leur championnat), argent, cartes « Remontée directe » et parts détenues.
- Le destinataire accepte ou refuse. On ne peut pas échanger une propriété qui a encore des constructions dans son championnat.
- Une propriété qui change de propriétaire perd **toutes ses parts** (§5).

### 3.8 Relégation (prison)

- On est relégué de trois façons : en tombant sur « Relégué ! », par une carte, ou après 3 doubles consécutifs. Le pion va case 10, sans toucher les Droits TV.
- Un joueur qui s'arrête normalement sur la case 10 est en **simple visite**.
- Pour sortir : (a) faire un double. On sort, on avance du total, mais on ne rejoue pas. (b) Payer 50 (vers la cagnotte) **avant** de lancer, puis jouer normalement. (c) Utiliser une carte « Remontée directe » avant de lancer. Au **3e tour** sans double, le joueur paie obligatoirement 50 et avance du total de ce lancer.
- En Relégation, le joueur peut toujours toucher des loyers, construire, échanger, prêter, emprunter et gérer ses parts.

### 3.9 Mode dette et faillite

- Quand un joueur doit payer plus que son liquide, le jeu bloque la suite et ouvre le **mode dette**. Il peut vendre des constructions, hypothéquer, vendre des parts qu'il détient, proposer des échanges, ou emprunter si un joueur accepte de lui prêter.
- S'il ne peut toujours pas payer, il déclare **faillite** :
  - **Envers un joueur** : le créancier reçoit tout son liquide, ses propriétés (constructions revendues à 50 % au préalable, le produit va au créancier), ses cartes « Remontée directe » et ses parts détenues. Pour les propriétés hypothéquées, le créancier paie les 10 % (§3.6).
  - **Envers la banque** (taxe, carte, amende) : les constructions retournent à la banque. Les propriétés sont **remises aux enchères** une par une, sans hypothèque. Les cartes « Remontée directe » retournent sous leur paquet. Ses parts détenues disparaissent.
- Le joueur en faillite est éliminé. Ses prêts suivent §4.5.
- **Fin de partie** : le dernier joueur actif gagne. Écran de victoire avec classement (ordre d'élimination) et statistiques (argent max, loyers perçus, nombre de propriétés).

### 3.10 Trêve Internationale (cagnotte)

- La cagnotte reçoit : Fair-Play Financier (200), Salary Cap (100), toutes les amendes et réparations des cartes, les 50 de sortie de Relégation.
- Elle ne reçoit jamais : les loyers, les prix d'achat, les enchères, les constructions, les hypothèques, les remboursements de prêts.
- Le joueur qui **s'arrête** case 20 remporte la totalité. Elle repart à 0. Son montant est affiché en permanence au centre du plateau.

---

## 4. Mécanique originale n°1 — Prêts entre joueurs

### 4.1 Création

- N'importe quel joueur peut proposer un prêt à un autre, en tant que prêteur ou en le demandant comme emprunteur. Ça se fait pendant le tour de l'un des deux, ou à tout moment en mode dette de l'emprunteur.
- Paramètres négociés librement : **montant** (entier > 0, au plus le liquide du prêteur), **taux d'intérêt** (en %, de 0 à 100, simple, sur la durée totale), **durée** (en nombre de tours de l'emprunteur, de 1 à 20).
- Montant à rembourser = montant × (1 + taux/100), arrondi à l'entier supérieur.
- L'autre partie accepte ou refuse. Si elle accepte, l'argent est transféré immédiatement.
- Plusieurs prêts peuvent coexister, même entre les deux mêmes joueurs.

### 4.2 Échéance

- Le compteur baisse de 1 à la fin de chaque tour de l'**emprunteur**.
- Quand il atteint 0, le montant total est prélevé automatiquement au début du tour suivant de l'emprunteur.
- Si l'emprunteur n'a pas assez de liquide, il passe en mode dette (§3.9) pour rembourser.

### 4.3 Remboursement anticipé

- L'emprunteur peut rembourser à tout moment de son tour. Il paie toujours le **montant total** (intérêts compris), sauf si le prêteur accepte une remise.

### 4.4 Renégociation

- Les deux parties peuvent, d'un commun accord, prolonger la durée ou modifier le montant restant dû.

### 4.5 Faillite — règle fondamentale

- **La dette n'est PAS prioritaire.** Le prêteur assume l'intégralité du risque.
- Si l'emprunteur fait faillite, quelle qu'en soit la cause, **tous ses prêts en cours sont annulés**. Les prêteurs ne récupèrent rien et ne passent jamais avant le créancier de la faillite ni avant la banque.
- Si la faillite est déclenchée par l'échéance d'un prêt, le prêteur est le créancier de cette faillite et récupère les actifs comme pour tout créancier (§3.9). C'est le seul cas où il récupère quelque chose.
- Si le **prêteur** fait faillite, les créances qu'il détient passent à son créancier (faillite envers un joueur) ou sont annulées (faillite envers la banque).

### 4.6 Affichage

- Dans le panneau de chaque joueur : prêts accordés et prêts reçus, avec contrepartie, montant initial, total dû, tours restants.
- Alerte visuelle quand une échéance arrive au prochain tour.

---

## 5. Mécanique originale n°2 — Parts de propriété

### 5.1 Principe

- Un joueur peut acheter des **parts** (en %) d'un **club** appartenant à un autre joueur. Les stades et les équipementiers ne sont pas concernés.
- Le pourcentage est un entier ≥ 1. Le **total cumulé** de tous les actionnaires d'un club ne dépasse jamais **49 %**. Le propriétaire garde donc toujours au moins 51 %.
- Le propriétaire ne peut pas détenir de parts sur son propre club.
- Le prix est négocié librement entre l'acheteur et le propriétaire, qui doit accepter. Le paiement va au propriétaire.
- Un actionnaire peut revendre ses parts, au prix négocié, au propriétaire (les parts disparaissent alors) ou à un autre joueur (pas au propriétaire du club), si l'acquéreur accepte.

### 5.2 Activation

- Les parts **ne rapportent rien tant que le club n'a aucune construction**. Le loyer nu (même doublé) revient alors entièrement au propriétaire, et un actionnaire qui tombe dessus paie le loyer plein.
- Les parts sont **suspendues** tant que le club est hypothéqué (de toute façon, aucun loyer n'est dû).

### 5.3 Répartition du loyer (parts actives)

Soit R le loyer dû.

- **Un tiers** (ni propriétaire, ni actionnaire) tombe sur la case : il paie R. Chaque actionnaire reçoit `floor(R × p / 100)`, le propriétaire reçoit le reste.
- **Un actionnaire** possédant p % tombe sur la case : il paie `R − floor(R × p / 100)`. Ce montant est réparti entre le propriétaire et les autres actionnaires au prorata de leurs pourcentages. Chaque autre actionnaire reçoit `floor(montant × q / (100 − p))`, le propriétaire reçoit le reste.
- Exemple 1 : R = 1000, A détient 30 %. B (tiers) tombe dessus : B paie 1000, A reçoit 300, le propriétaire 700.
- Exemple 2 : R = 1000, A détient 30 %, C détient 19 %. A tombe dessus : A paie 700 ; C reçoit floor(700 × 19 / 70) = 190 ; le propriétaire reçoit 510.

### 5.4 Disparition des parts

Toutes les parts d'un club disparaissent **sans remboursement** dès que le club change de propriétaire : vente, échange, faillite envers un joueur, enchère après faillite envers la banque.

### 5.5 Droits du propriétaire

Le propriétaire garde **tous** ses droits classiques sans demander l'avis des actionnaires : construire, revendre, hypothéquer, échanger, vendre.

### 5.6 Faillite d'un actionnaire

- Faillite envers un joueur : ses parts sont transférées au créancier. Si le créancier est le propriétaire du club, elles disparaissent.
- Faillite envers la banque : ses parts disparaissent.

### 5.7 Affichage

- Sur chaque case : petit indicateur quand des parts existent (ex. « 30 % A · 19 % C »).
- Dans le panneau joueur : la liste des parts détenues, avec le statut actif / inactif / suspendu.
- Le journal détaille chaque répartition de loyer.

---

## 6. Interface et design

### 6.1 Direction artistique

- Thème « nuit de Ligue des Champions » : fond sombre type pelouse (vert profond #0B3D2E avec rayures de tonte subtiles), lignes blanches de terrain, accents dorés pour l'argent et les trophées.
- Typographies système ou embarquées : une police de titre condensée et sportive, une police lisible pour les chiffres.
- Plateau carré centré, responsive (lisible de 1280×720 à 1920×1080). Les cases montrent : bande de couleur du championnat, nom du club, prix ; puis, si possédée, la couleur du propriétaire, les constructions (icônes CE / SNG), une marque d'hypothèque et l'indicateur de parts.
- Centre du plateau : logo texte « FOOTPOLOY », cagnotte de la Trêve, les deux dés, les paquets Mercato et FIFA.
- Aucun logo officiel de club ni de marque : uniquement les noms en texte et les couleurs.

### 6.2 Écrans et composants

- **Configuration** : nombre de joueurs, noms, couleurs, bouton « Coup d'envoi ».
- **Jeu** : plateau + panneau du joueur actif (argent, propriétés groupées par championnat, parts, prêts, cartes Remontée directe) + liste compacte des autres joueurs + journal défilant.
- **Modales** : achat, enchère (tour par tour, avec le joueur courant bien visible), construction, vente de constructions, hypothèque, échange (deux colonnes), prêt (montant, taux, durée, aperçu du total à rembourser), parts (club, %, prix, aperçu de la répartition), carte tirée (animation de retournement), mode dette (montant dû, liquide disponible, actions possibles), faillite, victoire.
- **Fiche d'une case** au clic : tous les loyers, le coût de construction, l'hypothèque, le propriétaire, les parts.
- **Animations** : lancer de dés (environ 600 ms), déplacement du pion case par case, flash vert ou rouge sur l'argent qui change.
- Option « Vitesse rapide » qui coupe les animations.
- Raccourcis clavier : Espace = lancer, Entrée = fin de tour.

### 6.3 Sauvegarde

- Sauvegarde automatique de l'état complet dans `localStorage` après chaque action. Les accès sont protégés par try/catch.
- Au lancement : « Reprendre la partie » s'il y a une sauvegarde, sinon « Nouvelle partie ».
- Bouton d'export/import de la partie en fichier JSON.

### 6.4 Journal

Chaque événement est horodaté par numéro de tour : lancers, déplacements, achats, loyers (avec la répartition des parts), cartes, taxes, cagnotte, constructions, hypothèques, échanges, prêts (création, échéance, remboursement, annulation), parts, faillites.

---

## 7. Tests obligatoires (`node --test`)

Le RNG des dés est injectable, pour que tous les tests soient déterministes.

- **rent** : loyer nu, loyer nu doublé avec le groupe complet, groupe avec une propriété hypothéquée (pas de doublement), chaque niveau de CE et SNG, stades 1 à 4, équipementiers × 4 / × 10, carte M5 (× 2), carte M7 (× 10).
- **building** : refus sans le groupe complet, construction équilibrée, stock de 32 / 12, pénurie, revente à 50 %, SNG → 4 CE.
- **shares** : plafond 49 %, inactives sans construction, suspendues en hypothèque, les deux exemples du §5.3 au centime près, disparition au changement de propriétaire, faillite d'un actionnaire.
- **loans** : calcul du total dû, décompte des tours, prélèvement à l'échéance, remboursement anticipé, annulation à la faillite de l'emprunteur, transfert des créances à la faillite du prêteur.
- **bankruptcy** : envers un joueur, envers la banque (enchères), propriétés hypothéquées (10 %), fin de partie.
- **auction** : mises minimales, passes, aucun enchérisseur, mise supérieure au liquide refusée.
- **cards** : chacune des 32 cartes produit exactement son effet ; « Remontée directe » est conservée puis retourne sous son paquet.
- **relegation** : 3 doubles, sortie par double (on ne rejoue pas), paiement de 50, sortie forcée au 3e tour, carte.
- **simulation** : 200 parties automatiques (bots aléatoires qui achètent, construisent, prêtent et prennent des parts), avec ces invariants vérifiés après chaque action : argent total du système cohérent (rien ne se crée ni ne disparaît hors banque et cagnotte), aucun argent négatif hors mode dette, stock de constructions respecté, parts ≤ 49 %, aucune partie infinie (limite de 1000 tours, puis victoire du plus riche).

---

## 8. Méthode de travail

### Phase 1 — Documentation (puis STOP)

1. Écris `docs/REGLES.md` : le livret complet destiné aux joueurs, reformulé clairement à partir de ce document, avec des exemples chiffrés pour les prêts et les parts.
2. Écris `docs/TASKS.md` : le plan découpé en tâches courtes et cochables, dans cet ordre : données → moteur → tests → UI → animations → sauvegarde → finitions.
3. **Arrête-toi et attends ma validation.**

### Phase 2 — Développement

- Avance tâche par tâche et coche `docs/TASKS.md` au fur et à mesure.
- Le moteur et ses tests passent avant toute UI.
- Après chaque module du moteur, lance `node --test`. On ne passe à la suite que si tout est vert.

### Phase 3 — Vérification finale

- `node --test` : 100 % vert, y compris les 200 simulations.
- Joue toi-même une partie à 3 joueurs dans le navigateur. Elle doit couvrir au moins un achat, une enchère, une construction complète jusqu'au SNG, une hypothèque et sa levée, un échange, un prêt remboursé, un prêt annulé par faillite, un achat de parts avec un loyer réparti, une Relégation et sa sortie, la cagnotte remportée, une faillite et la victoire.
- Aucune erreur dans la console.
- Rends-moi un compte rendu : ce qui a été vérifié, les décisions notées dans `docs/DECISIONS.md`, et les limites connues s'il y en a.

### Définition de « terminé »

Le jeu est terminé quand une partie complète de 2 à 6 joueurs peut être jouée du « Coup d'envoi » à l'écran de victoire, en appliquant **toutes** les règles de ce document, sans bug bloquant, et que tous les tests passent.
