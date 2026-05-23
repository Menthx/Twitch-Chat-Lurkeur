# Twitch Chat Lurkeur

Extension Chrome qui envoie automatiquement un message dans le chat Twitch à intervalles aléatoires. Pratique pour lurker sans se faire oublier.

## Installation

> Aucune publication sur le Chrome Web Store — l'extension se charge manuellement en mode développeur.

1. **Télécharger le code**
   - Clique sur le bouton vert **Code** > **Download ZIP**, puis décompresse l'archive.
   - *Ou* clone le dépôt : `git clone https://github.com/<ton-pseudo>/twitch-chat-lurkeur.git`

2. **Ouvrir la page des extensions Chrome**
   - Dans Chrome (ou tout navigateur basé sur Chromium), va à l'adresse : `chrome://extensions`

3. **Activer le mode développeur**
   - En haut à droite, active le toggle **Mode développeur**.

4. **Charger l'extension**
   - Clique sur **Charger l'extension non empaquetée**.
   - Sélectionne le dossier que tu viens de décompresser (celui qui contient `manifest.json`).

L'extension apparaît maintenant dans ta barre d'outils Chrome.

## Utilisation

1. Ouvre un stream sur [twitch.tv](https://www.twitch.tv).
2. Clique sur l'icône de l'extension dans la barre d'outils.
3. Remplis les champs :
   - **Message** — le texte qui sera envoyé dans le chat.
   - **Min (min)** — délai minimum entre deux envois (en minutes).
   - **Max (min)** — délai maximum entre deux envois (en minutes).
4. Clique sur **Démarrer**.

Un compteur affiche le temps restant avant le prochain envoi. Clique sur **Arrêter** pour interrompre à tout moment. Les paramètres sont sauvegardés automatiquement.

> L'extension ne fonctionne que sur les onglets `twitch.tv`. Si tu l'ouvres ailleurs, un message te le signale.
