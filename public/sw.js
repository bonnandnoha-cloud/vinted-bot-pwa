self.addEventListener('push', event => {
    const data = event.data.json();
    console.log('Push reçu:', data);

    const options = {
        body: data.body,
        icon: data.icon,
        badge: 'https://www.vinted.fr/favicon.ico',
        data: {
            url: data.url
        },
        vibrate: [100, 50, 100],
        actions: [
            { action: 'open', title: 'Voir sur Vinted' }
        ]
    };

    event.waitUntil(
        self.registration.showNotification(data.title, options)
    );
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    event.waitUntil(
        clients.openWindow(event.notification.data.url)
    );
});
