# Mercato — Décisions hors document

Cas que `SPECIFICATION.md` ne tranche pas, et la décision retenue (la plus proche du jeu classique).

## Version 2 (décembre 2026) : même jeu, code neuf

### D-001 — TypeScript, React et Vite au lieu de JavaScript sans compilation

**Contexte** : le document demandait du JavaScript pur, sans compilation. Le 2026-12-10, Enzo a choisi de garder les mêmes règles et les mêmes chiffres, mais avec un code neuf : moteur en TypeScript testé, interface React.
**Décision** : moteur en TypeScript pur, sans accès au DOM (`src/engine`). Tests avec `vitest`. Interface en React (`src/ui`). `npm run build` produit un dossier `dist/` qui s'ouvre sans serveur particulier, et `start.bat` le lance.

### D-002 — Un état figé, une action à la fois

**Décision** : `apply(état, action, dés)` renvoie un nouvel état et ne modifie jamais le précédent. Le générateur de dés est injecté, ce qui rend chaque partie rejouable et chaque test déterministe.

### D-003 — Paiement automatique dès que le liquide suffit

**Contexte** : en mode dette, le document ne dit pas si le joueur doit cliquer sur « Payer ».
**Décision** : la dette est réglée automatiquement dès que le liquide la couvre (après une vente, une hypothèque ou un prêt). Le jeu reprend là où il s'était arrêté.

### D-004 — Carte M15 (verser 50 à chaque joueur) et faillite

**Contexte** : on doit alors de l'argent à plusieurs joueurs à la fois.
**Décision** : une faillite causée par cette carte est traitée comme une faillite envers la banque.

### D-005 — Liquide restant lors d'une faillite envers la banque

**Décision** : le liquide va à qui la dette était due : la cagnotte pour une taxe, une amende ou la sortie de Relégation, la banque sinon. Rien ne se crée ni ne se perd.

### D-006 — Enchères des derniers Centres ou Stades

**Contexte** : §3.5 prévoit une enchère si plusieurs joueurs veulent les dernières constructions au même moment.
**Décision** : on ne construit que pendant son propre tour, donc deux joueurs ne peuvent jamais en vouloir au même moment. Le premier qui construit les obtient.

### D-007 — Revente d'un SNG quand le stock manque de Centres

**Décision** : le club redescend au niveau que permet le stock (4 Centres au plus). Le joueur touche 50 % du SNG, plus 50 % de chaque Centre qui ne peut pas revenir. L'écart avec les autres clubs du championnat peut alors dépasser 1 : c'est la seule exception, imposée par le stock.

### D-008 — Ordre des enchères

**Décision** : le joueur dont c'est le tour parle en premier, puis les autres dans l'ordre de jeu. Après une faillite, on commence par le joueur suivant.

### D-009 — Propositions

**Décision** : c'est le joueur qui gère ses biens qui propose, c'est-à-dire le joueur actif pendant son tour, ou le débiteur en mode dette. Tant qu'une proposition attend une réponse, rien d'autre ne se joue. On ne cède pas un club et des parts du même club dans un même échange. Des parts reçues par le propriétaire du club disparaissent.

### D-010 — Prêts

**Décision** : le décompte d'un prêt baisse aussi à la fin du tour où il a été accordé. Un prêt sur 1 tour est donc dû au début du tour suivant de l'emprunteur. Un prêt renégocié à 0 M€ est soldé.

### D-011 — Journal

**Décision** : la partie garde les 400 dernières entrées du journal. C'est assez pour relire la partie, et assez léger pour la sauvegarder après chaque action.

### D-012 — Limite de 1000 tours

**Décision** : un tour est un tour de table complet. Au-delà de 1000, le joueur à la plus grande valeur nette l'emporte. La valeur nette compte le liquide, les propriétés à leur prix (diminué de l'hypothèque si elles sont hypothéquées) et les constructions à leur coût.

### D-013 — Carte tirée affichée avant son effet

**Décision** : le moteur applique l'effet d'une carte dès qu'elle est tirée. L'interface montre la carte d'abord (pion arrêté sur la case, argent inchangé) et n'affiche l'effet (déplacement, paiement) qu'une fois la carte fermée, ou après quelques secondes pour une carte tirée par l'ordinateur.

### D-014 — Propositions de l'ordinateur

**Décision** : un joueur ordinateur fait au plus 1 à 3 propositions par tour selon son niveau, chacune cédant un peu plus que la précédente, puis attend au moins deux tours avant de reprendre l'initiative (sauf en mode dette). Le moteur compte ces propositions dans son profil (`proposals`).
