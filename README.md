# Vinted Bot PWA 🚀

Un bot Vinted open-source qui tourne 24h/24 et vous envoie des notifications push sur votre téléphone (PWA) dès qu'un article correspond à vos critères.

## Fonctionnalités
- 🕵️ **Scraping automatique** toutes les 45 secondes.
- 📱 **PWA installable** sur iOS et Android.
- 🔔 **Notifications Push** en temps réel via Web Push API.
- ⚙️ **Interface de configuration** simple pour vos filtres Vinted.
- ☁️ **Déploiement Gratuit** sur Koyeb.

---

## 🛠 Installation Locale

1. **Cloner le projet**
   ```bash
   git clone <votre-repo>
   cd vinted-bot
   ```

2. **Installer les dépendances**
   ```bash
   npm install
   ```

3. **Générer les clés VAPID** (Indispensable pour les notifications)
   ```bash
   npx web-push generate-vapid-keys
   ```
   Copiez les clés affichées.

4. **Configurer l'environnement**
   - Créez un fichier `.env` à la racine (utilisez `.env.example` comme modèle).
   - Collez vos clés VAPID :
     ```env
     PORT=3000
     VAPID_PUBLIC_KEY=VOTRE_CLE_PUBLIQUE
     VAPID_PRIVATE_KEY=VOTRE_CLE_PRIVEE
     VAPID_EMAIL=mailto:votre@email.com
     ```

5. **Lancer le bot**
   ```bash
   npm start
   ```
   Ouvrez `http://localhost:3000` dans votre navigateur.

---

## 🚀 Déploiement sur Koyeb (Gratuit)

1. **Pousser sur GitHub** : Créez un repo sur GitHub et poussez votre code.
2. **Créer un compte Koyeb** : Allez sur [koyeb.com](https://www.koyeb.com) (plan gratuit "Nano" sans carte bancaire).
3. **Nouvelle App** : Sélectionnez "GitHub" comme source et choisissez votre repo.
4. **Configuration** :
   - Nom de l'instance : `Nano` (gratuit).
   - **Variables d'environnement** : Ajoutez celles du `.env` :
     - `VAPID_PUBLIC_KEY`
     - `VAPID_PRIVATE_KEY`
     - `VAPID_EMAIL`
5. **Déployer** : Koyeb va builder et lancer votre bot automatiquement.

---

## 📱 Utilisation sur Mobile

1. Ouvrez l'URL fournie par Koyeb sur votre téléphone (Safari sur iOS, Chrome sur Android).
2. **Installer l'app** :
   - **iOS** : Bouton Partager -> "Sur l'écran d'accueil".
   - **Android** : Menu (3 points) -> "Installer l'application".
3. Ouvrez l'application depuis votre écran d'accueil.
4. Cliquez sur **"S'abonner aux alertes"** et autorisez les notifications.
5. Configurez vos filtres et profitez !

---

## ⚠️ Notes Importantes
- **Stockage éphémère** : Koyeb réinitialise les fichiers (IDs vus, abonnements) lors des redéploiements ou redémarrages (tous les ~2-3 jours). Vous devrez peut-être vous réabonner si cela arrive.
- **Limites Vinted** : Le délai est réglé sur 45s pour éviter d'être banni par Vinted. Ne descendez pas en dessous.
- **IDs Vinted** : Pour trouver les IDs des marques/catégories, inspectez le réseau sur Vinted.fr lors d'une recherche.

---
Développé avec ❤️ pour la communauté.
