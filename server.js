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
let lastError = "Initialisation...";
let vintedCookie = null;

async function fetchCookie() {
    try {
        const response = await fetch('https://www.vinted.fr', {
            headers: { 
                'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4.1 Mobile/15E148 Safari/604.1',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'fr-FR,fr;q=0.9',
                'Accept-Encoding': 'gzip, deflate, br',
                'Connection': 'keep-alive'
            }
        });
        const cookies = response.headers.get('set-cookie');
        if (cookies) {
            vintedCookie = cookies.split(',').map(c => c.split(';')[0]).join('; ');
            return true;
        }
        return false;
    } catch (e) {
        return false;
    }
}

async function scrapeVinted() {
    if (!config.keywords) return;
    
    // On essaie de récupérer un cookie si on n'en a pas
    if (!vintedCookie) {
        const ok = await fetchCookie();
        if (!ok) {
            lastError = "Vinted refuse la connexion (IP bloquée)";
            return;
        }
        // Petite pause pour imiter un humain (2 secondes)
        await new Promise(resolve => setTimeout(resolve, 2000));
    }

    try {
        const params = new URLSearchParams({
            search_text: config.keywords,
            order: 'newest_first',
            per_page: '10' // On en demande moins pour être discret
        });

        const res = await fetch(`https://www.vinted.fr/api/v2/catalog/items?${params.toString()}`, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4.1 Mobile/15E148 Safari/604.1',
                'Cookie': vintedCookie,
                'Accept': 'application/json, text/plain, */*',
                'Accept-Language': 'fr-FR,fr;q=0.9',
                'Referer': 'https://www.vinted.fr/catalog',
                'X-Requested-With': 'XMLHttpRequest'
            }
        });

        if (res.status === 401 || res.status === 403) {
            lastError = "Blocage Vinted (403). Tentative de contournement...";
            vintedCookie = null; // On force le renouvellement au prochain tour
            return;
        }

        if (!res.ok) {
            lastError = `Erreur ${res.status}`;
            return;
        }

        const data = await res.json();
        scanCount++;
        lastError = "Scan en cours... ✅";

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
        lastError = "Erreur de réseau";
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
    if (!subscriptions.find(s => s.endpoint === req.body.endpoint)) {
        subscriptions.push(req.body);
    }
    res.status(201).json({});
});

app.get('/api/status', (req, res) => {
    res.json({ scanCount, lastError, vapidPublicKey: process.env.VAPID_PUBLIC_KEY });
});

app.get('/api/alerts', (req, res) => res.json([]));

setInterval(scrapeVinted, 40000); // 40 secondes pour être prudent

app.listen(PORT, () => console.log(`Serveur prêt`));
