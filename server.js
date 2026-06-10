require('dotenv').config();
const express = require('express');
const webpush = require('web-push');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;

webpush.setVapidDetails(
    process.env.VAPID_EMAIL || 'mailto:example@yourdomain.com',
    process.env.VAPID_PUBLIC_KEY || '',
    process.env.VAPID_PRIVATE_KEY || ''
);

let config = { keywords: '' };
let seenItems = [];
let subscriptions = [];
let scanCount = 0;
let lastError = "Aucun scan effectué";
let vintedCookie = null;

async function fetchCookie() {
    try {
        const response = await fetch('https://www.vinted.fr/catalog', {
            headers: { 
                'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
            }
        });
        const cookies = response.headers.get('set-cookie');
        vintedCookie = cookies ? cookies.split(',').map(c => c.split(';')[0]).join('; ') : '';
        return true;
    } catch (e) {
        lastError = "Erreur de connexion Vinted";
        return false;
    }
}

async function scrapeVinted() {
    if (!config.keywords) return;
    if (!vintedCookie) await fetchCookie();

    try {
        const url = `https://www.vinted.fr/api/v2/catalog/items?search_text=${encodeURIComponent(config.keywords)}&order=newest_first`;
        const res = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
                'Cookie': vintedCookie,
                'Accept': 'application/json'
            }
        });

        if (res.status === 401 || res.status === 403) {
            lastError = "Vinted nous bloque (403/401)";
            vintedCookie = null;
            return;
        }

        if (!res.ok) {
            lastError = `Erreur Vinted ${res.status}`;
            return;
        }

        const data = await res.json();
        scanCount++;
        lastError = "En cours... ✅";

        const items = data.items || [];
        const newItems = items.filter(item => !seenItems.includes(item.id));
        
        if (newItems.length > 0 && seenItems.length > 0) {
            newItems.forEach(item => {
                const payload = JSON.stringify({
                    title: item.title,
                    body: `${item.price.amount}€ - ${item.brand_title}`,
                    url: item.url
                });
                subscriptions.forEach(sub => webpush.sendNotification(sub, payload).catch(() => {}));
            });
        }
        seenItems = [...new Set([...seenItems, ...items.map(i => i.id)])].slice(-500);
    } catch (err) {
        lastError = "Erreur technique";
    }
}

app.post('/api/config', (req, res) => {
    config = req.body;
    seenItems = [];
    scanCount = 0;
    scrapeVinted();
    res.json({ success: true });
});

app.post('/api/subscribe', (req, res) => {
    subscriptions.push(req.body);
    res.status(201).json({});
});

app.get('/api/status', (req, res) => {
    res.json({ scanCount, lastError, vapidPublicKey: process.env.VAPID_PUBLIC_KEY });
});

setInterval(scrapeVinted, 30000);

app.listen(PORT, () => console.log(`Serveur prêt`));
