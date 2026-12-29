# Fonctionnalités

## Opérationnelles sans connexion ni clé

Accueil, parcours illustré, tri des idées par cartes, étapes de chaque fiche, points et trophées, chiffres, objectifs, catalogue, score, comparateur, concurrence, favoris, créateur et suivi d'annonces, SEO, commandes, fournisseurs, stocks saisis, logistique, retours, simulateurs publicitaires, suivi manuel des campagnes, calculateur, simulateur de ventes, trésorerie, revenus et dépenses, fiscalité, rapports, notifications, sauvegarde et restauration, assistant par calcul local, retouche et export d'images.

## Demandent seulement Internet

Navigateur de travail, liens officiels, contrôle des liens.

## Demandent une clé ou une autorisation

| Fonction | Condition | Testé avec |
|---|---|---|
| Images IA | Clé Gemini, facturation selon Google | Faux serveur |
| Assistant et annonces par IA | Clé Gemini, Anthropic, OpenAI ou API compatible | Non testé en fonctionnement réel |
| Recherche eBay | Clés développeur eBay | Faux serveur |
| Commandes eBay | Jeton vendeur créé dans la console eBay | Non testé en fonctionnement réel |
| Recherche, prix et stock CJ | Clé CJdropshipping | Faux serveur (prix et stock) |
| Catalogue Amazon | Compte Professionnel, application approuvée | Non testé en fonctionnement réel |

« Faux serveur » : serveur local de test qui imite les réponses de l'API. Aucune vraie clé n'était disponible pendant le développement.

## Non réalisées, et leur remplacement

| Fonction | Raison | À la place |
|---|---|---|
| Publier une annonce par API | Consentement vendeur avec adresse publique, politiques propres à chaque compte | Copie et export, puis publication manuelle |
| Gérer les campagnes eBay ou Amazon par API | Même contrainte ; accès Amazon Ads accordé au cas par cas | Simulateur, pas à pas, saisie des résultats |
| eBay Product Research | Pas d'API publique | Ouverture dans le navigateur de travail |
| Recherche AliExpress par API | Application à faire approuver | Capture assistée d'une fiche |
| Import Keepa et BigBuy | Abonnement payant, non développé | Saisie ou CSV |
| Contrôles quand le logiciel est fermé | Aucun service d'arrière-plan | Contrôle au démarrage, puis toutes les 30 minutes |
| Règles modifiant une marketplace automatiquement | Aucune écriture externe | Proposition à confirmer, puis report manuel |
