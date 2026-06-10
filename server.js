require('dotenv').config();
const express = require('express');
const webpush = require('web-push');
const fs = require('fs').promises;
const path = require('path');
const pathStatic = path.join(__dirname, 'public');

const app = express();
app.use(express.json());
app.use(express.static(pathStatic));

const PORT = process.env.PORT || 3000;

// Configuration des clés VAPID
const publicVapidKey = process.env.VAPID_PUBLIC_KEY;
const privateVapidKey = process.env.VAPID_PRIVATE_KEY;

if (!publicVapidKey || !privateVapidKey) {
    console.error('ERREUR: Les clés VAPID ne sont pas configurées dans le fichier .env');
} else {
    webpush.setVapidDetails(
        process.env.VAPID_EMAIL || 'mailto:example@yourdomain.com',
        publicVapidKey,
        privateVapidKey
    );
}

// Chemins des fichiers de données
const CONFIG_PATH = path.join(__dirname, 'data', 'config.json');
const SEEN_ITEMS_PATH = path.join(__dirname, 'data', 'seen_items.json');
const SUBS_PATH = path.join(__dirname, 'data', 'subscriptions.json');

// État initial
let config = {
    keywords: '',
    catalog_ids: '',
    brand_ids: '',
    size_ids: '',
    status_ids: '',
    price_min: '',
    price_max: '',
    colors: '',
    countries: '',
    order: 'newest_first'
};

let seenItems = [];
let subscriptions = [];
let lastScan = null;
let scanCount = 0;
let alerts = [];

// Charger les données au démarrage
async function initData() {
    try {
        const configData = await fs.readFile(CONFIG_PATH, 'utf8').catch(() => null);
        if (configData) config = JSON.parse(configData);

        const seenData = await fs.readFile(SEEN_ITEMS_PATH, 'utf8').catch(() => null);
        if (seenData) seenItems = JSON.parse(seenData);

        const subsData = await fs.readFile(SUBS_PATH, 'utf8').catch(() => null);
        if (subsData) subscriptions = JSON.parse(subsData);
        
        console.log('Données chargées avec succès');
    } catch (err) {
        console.error('Erreur lors du chargement des données:', err);
    }
}

async function saveData(filePath, data) {
    try {
        await fs.mkdir(path.dirname(filePath), { recursive: true });
        await fs.writeFile(filePath, JSON.stringify(data, null, 2));
    } catch (err) {
        console.error(`Erreur lors de la sauvegarde de ${filePath}:`, err);
    }
}

// --- LOGIQUE DE SCRAPING ---

let vintedCookie = null;

async function fetchCookie() {
    try {
        console.log('Tentative de récupération du cookie (nouvelle méthode)...');
        const response = await fetch('https://www.vinted.fr/catalog', {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
            }
        });
        const cookies = response.headers.get('set-cookie');
        if (cookies) {
            // Extraire tous les cookies pertinents
            const allCookies = cookies.split(',').map(c => c.split(';')[0]).join('; ');
            vintedCookie = allCookies;
            console.log('Cookies Vinted récupérés avec succès.');
        } else {
            console.log('Aucun cookie reçu, on essaiera sans cookie.');
            vintedCookie = '';
        }
    } catch (err) {
        console.error('Erreur cookie:', err.message);
        vintedCookie = '';
    }
}

async function scrapeVinted() {
    if (!config.keywords && !config.catalog_ids) {
        console.log('Scan sauté : Aucun critère.');
        return;
    }

    // Si on a pas de cookie, on tente d'en avoir un une seule fois
    if (vintedCookie === null) await fetchCookie();

    const params = new URLSearchParams({
        search_text: config.keywords || '',
        catalog_ids: config.catalog_ids || '',
        brand_ids: config.brand_ids || '',
        size_ids: config.size_ids || '',
        status_ids: config.status_ids || '',
        price_from: config.price_min || '',
        price_to: config.price_max || '',
        order: 'newest_first',
        per_page: '20'
    });

    try {
        console.log('Scan Vinted pour:', config.keywords);
        const url = `https://www.vinted.fr/api/v2/catalog/items?${params.toString()}`;
        
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
                'Accept': 'application/json, text/plain, */*',
                'Cookie': vintedCookie || '',
                'X-Requested-With': 'XMLHttpRequest',
                'Referer': 'https://www.vinted.fr/catalog'
            }
        });

        if (response.status === 401 || response.status === 403) {
            console.log(`Blocage Vinted (${response.status}). Renouvellement des cookies...`);
            await fetchCookie();
            return;
        }

        if (!response.ok) {
            console.log(`Erreur Vinted: ${response.status}`);
            return;
        }

        const data = await response.json();
        if (!data.items) {
            console.log('Aucun article reçu dans la réponse JSON');
            return;
        }

        const newItems = data.items.filter(item => !seenItems.includes(item.id));

        if (newItems.length > 0) {
            console.log(`${newItems.length} nouveaux articles trouvés !`);
            for (const item of newItems) {
                // Ajouter aux alertes récentes
                const alert = {
                    id: item.id,
                    title: item.title,
                    price: item.price.amount + ' ' + item.price.currency_code,
                    brand: item.brand_title,
                    size: item.size_title,
                    url: item.url,
                    image: item.photo?.url,
                    time: new Date().toISOString()
                };
                alerts.unshift(alert);
                if (alerts.length > 50) alerts.pop();

                // Envoyer notification push
                sendPushNotification(alert);

                // Marquer comme vu
                seenItems.push(item.id);
            }

            // Nettoyage et sauvegarde
            if (seenItems.length > 500) seenItems = seenItems.slice(-500);
            await saveData(SEEN_ITEMS_PATH, seenItems);
        }

        lastScan = new Date().toISOString();
        scanCount++;
    } catch (err) {
        console.error('Erreur lors du scan Vinted:', err);
    }
}

function sendPushNotification(alert) {
    const payload = JSON.stringify({
        title: alert.title,
        body: `${alert.price} - ${alert.brand} - ${alert.size}`,
        url: alert.url,
        icon: alert.image || '/icon-192.png'
    });

    subscriptions.forEach(sub => {
        webpush.sendNotification(sub, payload).catch(err => {
            console.error('Erreur envoi push:', err);
            if (err.statusCode === 410) {
                // Abonnement expiré, on le supprime
                subscriptions = subscriptions.filter(s => s.endpoint !== sub.endpoint);
                saveData(SUBS_PATH, subscriptions);
            }
        });
    });
}

// --- ENDPOINTS API ---

app.get('/api/config', (req, res) => res.json(config));

app.post('/api/config', async (req, res) => {
    console.log('Réception d\'une nouvelle configuration:', req.body);
    config = { ...config, ...req.body };
    await saveData(CONFIG_PATH, config);
    // On vide les articles vus pour forcer un scan frais avec les nouveaux critères
    seenItems = [];
    await saveData(SEEN_ITEMS_PATH, seenItems);
    res.json({ success: true, config });
    
    // Déclencher un scan immédiat après la sauvegarde
    console.log('Déclenchement d\'un scan immédiat suite au changement de config...');
    scrapeVinted();
});

app.post('/api/subscribe', async (req, res) => {
    const subscription = req.body;
    // Vérifier si déjà présent
    if (!subscriptions.find(s => s.endpoint === subscription.endpoint)) {
        subscriptions.push(subscription);
        await saveData(SUBS_PATH, subscriptions);
    }
    res.status(201).json({});
});

app.get('/api/alerts', (req, res) => res.json(alerts));

app.get('/api/status', (req, res) => {
    res.json({
        active: true,
        lastScan,
        scanCount,
        seenItemsCount: seenItems.length,
        subscriptionsCount: subscriptions.length,
        vapidPublicKey: publicVapidKey
    });
});

// Lancement
initData().then(() => {
    app.listen(PORT, () => {
        console.log(`Serveur lancé sur le port ${PORT}`);
        // Démarrer le scan toutes les 45 secondes
        setInterval(scrapeVinted, 45000);
        // Premier scan immédiat
        scrapeVinted();
    });
});
