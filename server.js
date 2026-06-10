require('dotenv').config();
const express = require('express');
const webpush = require('web-push');
const fs = require('fs').promises;
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;

// Configuration des notifications
webpush.setVapidDetails(
    process.env.VAPID_EMAIL || 'mailto:example@yourdomain.com',
    process.env.VAPID_PUBLIC_KEY || '',
    process.env.VAPID_PRIVATE_KEY || ''
);

let config = { keywords: '' };
let seenItems = [];
let subscriptions = [];
let scanCount = 0;
let vintedCookie = null;

// Fonction pour récupérer l'accès à Vinted
async function fetchCookie() {
    try {
        console.log('Récupération de la session...');
        const response = await fetch('https://www.vinted.fr', {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0.0.0 Safari/537.36' }
        });
        const cookies = response.headers.get('set-cookie');
        vintedCookie = cookies ? cookies.split(',').map(c => c.split(';')[0]).join('; ') : '';
        console.log('Session Vinted : OK');
    } catch (e) { 
        console.log('Erreur session Vinted');
        vintedCookie = ''; 
    }
}

// Fonction qui cherche les articles
async function scrapeVinted() {
    if (!config.keywords) return;
    if (vintedCookie === null) await fetchCookie();

    try {
        const url = `https://www.vinted.fr/api/v2/catalog/items?search_text=${encodeURIComponent(config.keywords)}&order=newest_first&per_page=20`;
        const res = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0.0.0 Safari/537.36',
                'Cookie': vintedCookie,
                'Accept': 'application/json'
            }
        });

        if (res.status === 401 || res.status === 403) {
            vintedCookie = null; // Session expirée, on recommencera au prochain tour
            return;
        }

        const data = await res.json();
        const items = data.items || [];
        
        scanCount++; // On augmente le compteur si ça marche

        // Si on trouve des nouveaux trucs
        const newItems = items.filter(item => !seenItems.includes(item.id));
        
        if (newItems.length > 0 && seenItems.length > 0) {
            console.log(newItems.length + ' nouveaux articles !');
            newItems.forEach(item => {
                const payload = JSON.stringify({
                    title: item.title,
                    body: `${item.price.amount}€ - ${item.brand_title}`,
                    url: item.url
                });
                subscriptions.forEach(sub => webpush.sendNotification(sub, payload).catch(() => {}));
            });
        }
        
        // On mémorise les articles vus
        seenItems = [...new Set([...seenItems, ...items.map(i => i.id)])].slice(-500);
    } catch (err) {
        console.log('Erreur lors du scan');
    }
}

// --- LES ROUTES ---
app.post('/api/config', (req, res) => {
    config = req.body;
    seenItems = []; // On vide pour forcer un nouveau scan
    scanCount = 0;
    scrapeVinted();
    res.json({ success: true });
});

app.post('/api/subscribe', (req, res) => {
    subscriptions.push(req.body);
    res.status(201).json({});
});

app.get('/api/status', (req, res) => {
    res.json({ scanCount, vapidPublicKey: process.env.VAPID_PUBLIC_KEY });
});

app.get('/api/alerts', (req, res) => res.json([])); // Pour éviter les erreurs d'interface

// Démarrage du scan toutes les 30 secondes
setInterval(scrapeVinted, 30000);

app.listen(PORT, () => console.log(`Le bot est prêt sur le port ${PORT}`));
