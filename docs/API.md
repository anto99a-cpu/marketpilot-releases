# Configurer les API

Tout est facultatif. Page **Réglages, onglet Connexions** : choisissez d'abord le mode.

| Mode | Ajoute |
|---|---|
| Manuel | Rien : aucun appel automatique |
| Assisté | IA de texte et d'images |
| Connecté | Assisté, plus eBay, CJdropshipping et Amazon |

Les clés sont chiffrées par Windows (DPAPI, via `safeStorage`) et ne sont jamais affichées de nouveau. Si le chiffrement est indisponible, l'enregistrement est refusé.

## IA

- **Images (Nano Banana)** : créez une clé dans [Google AI Studio](https://aistudio.google.com/apikey), collez-la, puis cliquez sur **Tester et lister les modèles**. La liste vient de votre compte : aucun nom de modèle n'est écrit dans le logiciel. Indiquez le coût par image relevé sur la page de Google pour que la limite mensuelle fonctionne. Cette limite repose sur une estimation, la facture Google fait foi.
- **Texte** : Google Gemini, Anthropic, OpenAI ou toute API compatible, y compris un modèle local (par exemple `http://localhost:11434/v1`).

## eBay

1. Ouvrez un compte sur [developer.ebay.com](https://developer.ebay.com/) et créez des clés de production.
2. Collez App ID et Cert ID, puis testez. La recherche d'annonces devient disponible.
3. Import des commandes : il faut un jeton d'actualisation avec le droit `sell.fulfillment.readonly`. eBay exige une adresse de retour HTTPS publique pour l'obtenir, ce qu'une application locale ne peut pas offrir : créez le jeton depuis la console développeur, puis collez-le. Sinon, importez le CSV du Seller Hub.

## CJdropshipping

Clé dans votre compte CJ. Elle active la recherche et l'actualisation du prix et du stock. Pour suivre une offre, inscrivez l'identifiant de variante (VID) dans sa référence et saisissez-la en USD.

## Amazon SP-API

Compte vendeur Professionnel et profil développeur validé par Amazon. MarketPilot lit le catalogue ; l'API ne renvoie pas les prix.

## Keepa et BigBuy

Services payants. MarketPilot vérifie la clé, mais n'importe pas encore leurs données.
