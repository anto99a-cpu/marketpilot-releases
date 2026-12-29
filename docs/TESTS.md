# Rapport de tests

29/12/2026, version 1.1.0.

| Série | Résultat |
|---|---|
| Contrôle TypeScript strict | Aucun défaut |
| Tests unitaires | 42 sur 42 |
| Tests dans l'application réelle (Linux) | 14 sur 14 |
| Paquet empaqueté, lancé sous Linux | Démarre, 50 produits, 12,25 € affichés |
| Installateur Windows sous Wine 9 | S'installe et crée ses raccourcis, voir ci-dessous |

## Couverture

| Demandé | Vérifié par |
|---|---|
| Navigation entre toutes les pages | 34 pages, en 1280, 1920 et 3440 px : aucune erreur, aucun débordement |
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
| Mise à jour | Serveur local : proposition, fichier altéré refusé, aucun téléchargement sans clic. Installation réelle non testée |
| Confirmation avant paiement fournisseur | Bouton inactif sans case cochée |

## Windows

L'installateur a été construit et exécuté sous Wine : fichiers copiés, raccourcis créés, base initialisée avec les 50 produits, chiffrement Windows des clés fonctionnel.

**Non vérifié :**

- L'affichage de la fenêtre sous Windows. Sous Wine 9, Electron se bloque à la création d'une fenêtre, même avec une application vide ; ce n'est donc pas propre à MarketPilot, mais un essai sur un vrai Windows reste nécessaire.
- La désinstallation : le désinstalleur s'ouvre, mais la suppression n'a pas abouti sous Wine.
- La mise à jour par-dessus une version déjà installée : non aboutie sous Wine, car elle passe par ce même désinstalleur.
- Les notifications Windows.

Particularité de Wine : son `powershell.exe` factice a dû être retiré pour que l'installateur ne croie pas le logiciel déjà ouvert.

## Défauts trouvés et corrigés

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
