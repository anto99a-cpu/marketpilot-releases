# Installation

1. Copiez `MarketPilot-Setup.exe` sur l'ordinateur et lancez-le.
2. Windows affiche « Windows a protégé votre ordinateur », car le fichier n'a pas de certificat de signature. Choisissez **Informations complémentaires**, puis **Exécuter quand même**. Un certificat payant supprimerait ce message.
3. Choisissez le dossier. Aucun droit d'administrateur n'est nécessaire.
4. Ouvrez MarketPilot depuis le Bureau ou le menu Démarrer.

## Où sont mes données ?

Dans `%APPDATA%\MarketPilot` : base `marketpilot.db`, dossier `images`, dossier `sauvegardes`, clés chiffrées `coffre.json`. La désinstallation ne supprime pas ce dossier. Effacez-le vous-même pour tout retirer.

## Mettre à jour

À partir de la version 1.1.0, MarketPilot regarde au démarrage si une nouvelle version existe et affiche **Mise à jour disponible** en haut de la fenêtre. Un clic télécharge, sauvegarde vos données, installe et redémarre. Rien n'est installé sans votre accord. La vérification au démarrage se désactive dans **Paramètres**.

Produits, commandes, réglages et clés sont conservés. Les nouveaux produits candidats et repères fiscaux s'ajoutent ; ceux que vous avez modifiés ou supprimés restent comme vous les avez laissés.

Pour passer de la version 1.0.0 à la 1.1.0, lancez l'installateur par-dessus l'ancienne version, sans désinstaller.

## Changer d'ordinateur

Page **Sauvegardes**, **Exporter vers un disque**, puis **Restaurer un fichier** sur le nouvel ordinateur. Deux choses ne suivent pas, car Windows les chiffre pour votre session : les clés API et les adresses des clients.
