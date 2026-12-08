// Shows deadline notifications. No fetch handler, so the site is never served from a cache.
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch (err) {}
  e.waitUntil(self.registration.showNotification(m.title || 'Ledger', { body: m.body || 'Your VLE calendar changed.', icon: '/apple-touch-icon.png' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(open => open.length ? open[0].focus() : clients.openWindow('/')));
});
