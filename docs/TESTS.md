# Rapport de tests

29/12/2026, version 1.2.0.

| Série | Résultat |
|---|---|
| Contrôle TypeScript strict | Aucun défaut |
| Tests unitaires | 48 sur 48 |
| Tests dans l'application réelle (Linux) | 16 sur 16 |
| Paquet empaqueté, lancé sous Linux | Démarre, 50 produits, 12,25 € affichés |
| Mêmes tests sous Windows (GitHub Actions) | 48 sur 48 et 16 sur 16 |
| Essai de l'installateur sous Windows | Réussi, voir ci-dessous |

## Couverture

| Demandé | Vérifié par |
|---|---|
| Navigation entre toutes les pages | 36 vues, en 1280, 1920 et 3440 px : aucune erreur, aucun débordement |
| Créer, modifier, supprimer un produit | Interface réelle |
| Persistance après fermeture | Fermeture puis relance |
| Import CSV, export Excel et PDF | Fichiers relus après écriture |
| Marges, commissions, publicité, TVA, trésorerie | Tests unitaires, dont 25 € : 12,25 € |
| Données manquantes | Score plafonné, champs vides jamais remplacés |
| Lien ou schéma invalide | `file:`, `javascript:` et `mp:` refusés |
| Panne réseau, clé invalide | Message clair, aucune donnée créée |
| Génération d'images | Faux serveur Gemini : envoi de la photo, limite de dépenses, validation, export JPEG |
| Sauvegarde et restauration | 10 produits supprimés puis récupérés ; archive corrompue refusée |
| Pages distantes hostiles | Page piège sans accès au pont interne, à Node, aux fichiers ni aux images locales |
| Mise à jour | Serveur local : proposition, fichier altéré refusé, aucun téléchargement sans clic ; installation réelle essayée sous Windows |
| Confirmation avant paiement fournisseur | Bouton inactif sans case cochée |

## Windows

`scripts/essai-windows.mjs`, exécuté sur une machine Windows de GitHub à chaque envoi de code et avant chaque publication :

- installation silencieuse et version installée ;
- fenêtre affichée, 50 produits, clé API chiffrée par Windows ;
- mise à jour en un clic vers une version d'essai, redémarrage automatique ;
- données et clés conservées, sauvegarde créée avant la mise à jour ;
- désinstallation, données conservées.

La mise à jour est servie par un serveur local pendant l'essai. Non vérifiés : les notifications Windows et le téléchargement depuis GitHub.

## Défauts trouvés et corrigés

- Tableaux sans filtre recalculés sans fin : la page Paramètres se figeait dès qu'on changeait une valeur (présent en 1.0.0 et 1.1.0, corrigé en 1.2.0, testé sur chaque page)
- Tableau de bord qui plantait au premier affichage
- Débordement du simulateur à 1280 px
- Téléchargement inutile de dictionnaires par Chromium
- Texte du taux publicitaire conseillé différent du calcul
- Journal rempli par les données initiales
- Note fiscale incomplète sur le dépassement du seuil de franchise, corrigée d'après la page du SPF Finances
- Commission eBay arrondie à l'affichage (11,4 % au lieu de 11,35 %)

## Limites restantes

- Aucune API réelle n'a été appelée : pas de clé disponible.
- Les fiches des candidats n'ont pas pu être contrôlées : eBay refuse l'accès automatisé, AliExpress affiche une protection anti-robot.
- L'installateur n'est pas signé.
