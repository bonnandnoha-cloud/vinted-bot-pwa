let publicVapidKey = '';

// Initialisation
document.addEventListener('DOMContentLoaded', () => {
    fetchStatus();
    fetchConfig();
    fetchAlerts();
    registerSW();
});

// Éléments DOM
const configForm = document.getElementById('config-form');
const subscribeBtn = document.getElementById('subscribe-btn');
const alertsList = document.getElementById('alerts-list');
const refreshAlertsBtn = document.getElementById('refresh-alerts');
const subStatus = document.getElementById('sub-status');
const statusBadge = document.getElementById('status');

// --- FONCTIONS API ---

async function fetchStatus() {
    try {
        const res = await fetch('/api/status');
        const data = await res.json();
        publicVapidKey = data.vapidPublicKey;
        
        if (data.scanCount > 0) {
            statusBadge.textContent = `Actif (${data.scanCount} scans)`;
            statusBadge.style.background = '#e8f7f8';
            statusBadge.style.color = '#09b1ba';
        } else {
            statusBadge.textContent = data.lastError || 'Initialisation...';
            statusBadge.style.background = '#fff3e0';
            statusBadge.style.color = '#e65100';
        }
    } catch (err) {
        statusBadge.textContent = 'Erreur serveur';
    }
}

async function fetchConfig() {
    try {
        const res = await fetch('/api/config');
        const config = await res.json();
        
        // Remplir le formulaire
        for (const key in config) {
            const input = document.getElementById(key);
            if (input) input.value = config[key];
        }
    } catch (err) {
        console.error('Erreur config:', err);
    }
}

async function fetchAlerts() {
    try {
        const res = await fetch('/api/alerts');
        const alerts = await res.json();
        
        if (alerts.length === 0) {
            alertsList.innerHTML = '<p style="text-align: center; color: #999;">Aucune alerte pour le moment.</p>';
            return;
        }

        alertsList.innerHTML = alerts.map(alert => `
            <a href="${alert.url}" target="_blank" class="alert-item">
                <img src="${alert.image || 'https://www.vinted.fr/favicon.ico'}" class="alert-img" alt="">
                <div class="alert-info">
                    <div class="alert-price">${alert.price}</div>
                    <div class="alert-title">${alert.title}</div>
                    <div class="alert-meta">${alert.brand} • ${alert.size}</div>
                    <div class="alert-meta" style="font-size: 0.7rem;">${new Date(alert.time).toLocaleTimeString()}</div>
                </div>
            </a>
        `).join('');
    } catch (err) {
        console.error('Erreur alertes:', err);
    }
}

// --- ÉVÉNEMENTS ---

configForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    console.log('CLIC DÉTECTÉ sur le bouton Enregistrer');
    
    const keywordsVal = document.getElementById('keywords').value;
    console.log('Valeur récupérée pour keywords:', keywordsVal);

    const config = {
        keywords: keywordsVal,
        catalog_ids: document.getElementById('catalog_ids').value,
        brand_ids: document.getElementById('brand_ids').value,
        size_ids: document.getElementById('size_ids').value,
        status_ids: document.getElementById('status_ids').value,
        price_min: document.getElementById('price_min').value,
        price_max: document.getElementById('price_max').value
    };

    alert('Envoi au serveur de : ' + config.keywords);

    try {
        const res = await fetch('/api/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(config)
        });
        
        const responseData = await res.json();
        console.log('Réponse du serveur:', responseData);

        if (res.ok) {
            showToast('Filtres enregistrés !');
            setTimeout(fetchStatus, 2000);
        }
    } catch (err) {
        console.error('Erreur FETCH:', err);
        alert('Erreur technique : ' + err.message);
    }
});

refreshAlertsBtn.addEventListener('click', fetchAlerts);

// --- NOTIFICATIONS PUSH ---

async function registerSW() {
    if ('serviceWorker' in navigator) {
        try {
            const register = await navigator.serviceWorker.register('/sw.js');
            console.log('Service Worker enregistré');
            checkSubscription(register);
        } catch (err) {
            console.error('SW registration failed:', err);
        }
    }
}

async function checkSubscription(register) {
    const sub = await register.pushManager.getSubscription();
    if (sub) {
        subStatus.textContent = '✅ Vous êtes abonné aux notifications';
        subscribeBtn.disabled = true;
        subscribeBtn.textContent = 'Abonnement actif';
    } else {
        subStatus.textContent = '❌ Vous n\'êtes pas encore abonné';
    }
}

subscribeBtn.addEventListener('click', async () => {
    if (!publicVapidKey) {
        alert('Clé VAPID non récupérée. Réessayez dans un instant.');
        return;
    }

    try {
        const register = await navigator.serviceWorker.ready;
        
        // Demander la permission
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
            alert('Vous devez autoriser les notifications pour utiliser cette fonction.');
            return;
        }

        const subscription = await register.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicVapidKey)
        });

        await fetch('/api/subscribe', {
            method: 'POST',
            body: JSON.stringify(subscription),
            headers: { 'Content-Type': 'application/json' }
        });

        showToast('Abonnement réussi !');
        checkSubscription(register);
    } catch (err) {
        console.error('Erreur abonnement:', err);
        alert('Erreur lors de l\'abonnement aux notifications.');
    }
});

// Utilitaires
function showToast(msg) {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.style.display = 'block';
    setTimeout(() => toast.style.display = 'none', 3000);
}

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
        .replace(/\-/g, '+')
        .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}
