# MarketPilot

Logiciel Windows pour gérer une activité de dropshipping depuis la Belgique, sur eBay et Amazon. Il fonctionne sur votre ordinateur, sans serveur, sans abonnement et sans compte.

## Installer

Téléchargez `MarketPilot-Setup.exe` dans la [dernière version](https://github.com/anto99a-cpu/marketpilot-releases/releases/latest) et lancez-le (Windows 10 ou 11, 64 bits). Les mises à jour suivantes se font depuis MarketPilot, en un clic. L'installateur n'est pas signé : SmartScreen affiche un avertissement. Voir [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Ce qu'il fait

- 50 produits candidats avec leurs liens, un score sur 100 détaillé et un indice de confiance séparé
- Fiches fournisseurs, comparaison du coût rendu client, messages en anglais, suivi des réponses
- Calculateur de rentabilité, simulateur de ventes, trésorerie jour par jour, repères fiscaux belges
- Annonces eBay et Amazon en six langues, contrôle SEO, studio d'images
- Commandes, colis, retours, versements, dépenses, rapports CSV, Excel, PDF et JSON
- Navigateur de travail à onglets, avec affichage côte à côte et calculateur
- Parcours de lancement de 60 étapes, plus 19 étapes pour les publicités

## Ce qu'il ne fait pas

- Il ne publie aucune annonce, ne lance aucune campagne et ne paie aucun fournisseur.
- Aucun des 50 candidats n'est « gagnant » au départ : les prix viennent de résultats de recherche, pas des pages marchandes. Voir [docs/SOURCES.md](docs/SOURCES.md).
- Il ne remplace pas un comptable.

Liste complète : [docs/FONCTIONNALITES.md](docs/FONCTIONNALITES.md).

## Publier une version

1. Augmentez `version` dans `package.json` et résumez les changements dans `NOUVEAUTES.md`.
2. Onglet **Actions**, « Vérifier et publier MarketPilot », **Run workflow**.

GitHub construit l'installateur sous Windows, le teste (installation, lancement, mise à jour, désinstallation), puis le publie seulement si tout passe.

## Développer

Node.js 22 ou plus récent.

```bash
npm install
```

```bash
npm start
```

| Commande | Rôle |
|---|---|
| `npm run typecheck` | Contrôle TypeScript strict |
| `npm test` | Tests unitaires |
| `npm run e2e` | Tests dans l'application réelle (sous Linux, préfixer par `xvfb-run -a`) |
| `npm run dist` | Crée `release/MarketPilot-Setup.exe` (sous Linux, Wine est nécessaire) |

## Documentation

[Guide utilisateur](docs/GUIDE.md) · [Configuration des API](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) · [Sources](docs/SOURCES.md) · [Rapport de tests](docs/TESTS.md)
