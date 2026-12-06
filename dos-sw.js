/* DOS-ATLAS-MGMT-20261203 · Dispatch OS · the service worker for Calendar reminders - and for nothing else.
   It shows a notification when the server sends one, and brings the app to the front when the notification is pressed.
   It has NO fetch handler and caches NO page: the page, its update check and every request work exactly as they do without it.
   Owner 2026-12-06: a management reminder must never be shown to a dispatcher. Before ANYTHING is shown this worker needs two yeses:
   1. the page's mark in this browser's cache storage ("a management account is signed in here"; the page removes it at sign-out, on
      the sign-in screen and for a dispatcher's sign-in);
   2. the server's answer, asked at this very moment, that this browser may still show reminders (the manager's sign-in that set it
      up still exists - it may have ended on another computer while this reminder was on its way).
   Without the mark, or with a "no" from the server: nothing is shown, listed reminders are closed, the subscription and the mark are
   given up. If the server cannot be asked: nothing is shown (the reminder is lost rather than shown wrongly). */
var REM_CACHE = 'dos-reminders', REM_MARK = '/__dos_reminder_owner';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
function remGiveUp() {
  return self.registration.getNotifications().then(function (l) { l.forEach(function (n) { try { n.close(); } catch (x) {} }); }, function () {})
    .then(function () { return caches.delete(REM_CACHE); }).then(function () {}, function () {})
    .then(function () { return self.registration.pushManager.getSubscription(); })
    .then(function (s) { return s ? s.unsubscribe() : null; }).then(function () {}, function () {});
}
/* true = show; false = this browser may not show reminders any more (give everything up); null = could not ask (show nothing) */
function remAllowed() {
  return caches.match(REM_MARK, { cacheName: REM_CACHE }).then(function (mark) {
    if (!mark) return false;
    return mark.json().then(function (m) {
      if (!m || typeof m.url !== 'string' || typeof m.key !== 'string' || !m.url || !m.key) return false;
      return self.registration.pushManager.getSubscription().then(function (s) {
        if (!s) return false;
        var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 8000);
        return fetch(m.url + '/rest/v1/rpc/push_show_check_v1', { method: 'POST', cache: 'no-store', signal: ctl.signal,
          headers: { 'Content-Type': 'application/json', apikey: m.key, Authorization: 'Bearer ' + m.key }, body: JSON.stringify({ p_endpoint: s.endpoint }) })
          .then(function (r) { clearTimeout(timer); return r.ok ? r.json() : null; })
          .then(function (v) { return v === true ? true : (v === false ? false : null); });
      });
    });
  }).then(function (v) { return v; }, function () { return null; });
}
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = {}; }
  e.waitUntil(remAllowed().then(function (allowed) {
    if (allowed === false) return remGiveUp();
    if (allowed !== true) return null;
    var title = typeof d.title === 'string' && d.title ? d.title.slice(0, 120) : 'Melos Dispatch · შეხსენება';
    return self.registration.showNotification(title, { body: typeof d.body === 'string' ? d.body.slice(0, 400) : '', tag: typeof d.tag === 'string' && d.tag ? d.tag.slice(0, 80) : 'uim-task', lang: 'ka' });
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if ('focus' in list[i]) return list[i].focus(); }
    return self.clients.openWindow(self.registration.scope);
  }));
});
