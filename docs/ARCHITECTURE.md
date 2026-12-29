# Architecture

```
src/shared     Calculs, schéma, types, catalogue, guide. Aucune dépendance à Electron.
src/main       Base, règles, fichiers, réseau, secrets, navigateur intégré.
src/preload    Pont minimal : window.mp.invoke et deux événements.
src/renderer   Interface React.
drizzle        Migrations SQL.
tests          Unitaires (Vitest) et fonctionnels (Playwright).
```

## Choix

- **SQLite par `node:sqlite`**, intégré à Electron, avec Drizzle. Aucun module natif à compiler, donc un seul paquet Windows simple.
- **Un point d'écriture** : `Repo.put` valide (Zod), applique les règles métier, écrit l'historique des prix, recalcule le score, crée les alertes et le journal. L'interface ne peut pas contourner ces règles.
- **Calculs purs** dans `src/shared`, partagés entre interface, alertes et tests.
- **Contrat unique** dans `src/shared/api.ts` : tout canal non déclaré est refusé.

## Données

27 tables, clés étrangères actives, identifiants UUID, dates de création et de modification. Les migrations s'appliquent au démarrage. Une sauvegarde `.mpbackup` est une archive ZIP (base et images) contrôlée avant restauration ; l'état actuel est copié juste avant.

## Sécurité

| Risque | Mesure |
|---|---|
| Page distante hostile | `WebContentsView` sans preload, bac à sable, session séparée, permissions refusées, schémas autres que http(s) bloqués |
| Code injecté dans l'interface | CSP sans script externe, isolation du contexte, Node désactivé, connexions réseau impossibles depuis l'interface |
| Appel interne abusif | Liste blanche de canaux, contrôle de l'expéditeur, validation des arguments |
| Vol de clés | `safeStorage` ; l'interface ne reçoit que « enregistrée » ou non |
| Données des clients | Adresse chiffrée, numéros de carte refusés, effacement en un clic |
| Injection SQL ou CSV | Requêtes paramétrées, cellules de formule neutralisées à l'export |

## Mises à jour

`src/main/update.ts` (electron-updater) lit les versions publiées dans un dépôt GitHub public. L'adresse du dépôt est dans `build.publish` de `package.json` et inscrite dans le paquet. Le fichier est refusé si son empreinte SHA-512 diffère de celle publiée. Le paquet n'étant pas signé, la confiance repose sur le compte GitHub : protégez-le par une double authentification.

Publication : `.github/workflows/publier.yml`, voir le README. Chaque version doit garder les trois fichiers `MarketPilot-Setup.exe`, `MarketPilot-Setup.exe.blockmap` et `latest.yml`.

`syncContent` (`src/main/seed.ts`) ajoute ensuite les nouveautés du catalogue sans toucher aux choix de l'utilisateur.

## TVA dans les calculs

- **Franchise** : prix encaissé en entier, TVA des achats non récupérée, TVA autoliquidée sur les frais étrangers comptée comme un coût.
- **Ordinaire** : ventes et achats ramenés hors TVA une seule fois.
- **Hors TVA** : ordre de grandeur, utilisé par l'exemple de référence de 12,25 €.
