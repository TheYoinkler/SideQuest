// Thin wrapper over the Android shell's JavaScript interface (window.SideQuestNative).
// Every call degrades gracefully in a normal browser, so the same app runs as a web app too.

const N = typeof window !== 'undefined' ? window.SideQuestNative : null;

function call(name, ...args) {
  try {
    if (N && typeof N[name] === 'function') return N[name](...args);
  } catch (e) { /* the shell may be older than this web bundle */ }
  return undefined;
}

let visible = true;
const lifecycle = new Set();
if (typeof window !== 'undefined') {
  window.__sqLifecycle = (state) => {
    visible = state === 'resume';
    lifecycle.forEach((fn) => fn(state));
  };
  document.addEventListener('visibilitychange', () => {
    visible = !document.hidden;
    lifecycle.forEach((fn) => fn(visible ? 'resume' : 'pause'));
  });
}

export const native = {
  isApp: !!N,
  version: () => call('appVersion') || 'web',
  isVisible: () => visible && !(typeof document !== 'undefined' && document.hidden),
  onLifecycle(fn) { lifecycle.add(fn); return () => lifecycle.delete(fn); },

  notify(title, body, tag) {
    if (N) return call('notify', String(title || ''), String(body || ''), String(tag || ''));
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification(title, { body, tag });
    } catch (e) { /* not available */ }
    return undefined;
  },
  notificationsEnabled() {
    if (N) return call('notificationsEnabled') === true;
    return typeof Notification !== 'undefined' && Notification.permission === 'granted';
  },
  requestNotifications() {
    if (N) return call('requestNotificationPermission');
    try { if (typeof Notification !== 'undefined') Notification.requestPermission(); } catch (e) { /* ignore */ }
    return undefined;
  },
  vibrate(pattern) {
    const ms = Array.isArray(pattern) ? pattern.join(',') : String(pattern || 30);
    if (N) return call('vibrate', ms);
    try { if (navigator.vibrate) navigator.vibrate(Array.isArray(pattern) ? pattern : Number(pattern) || 30); } catch (e) { /* ignore */ }
    return undefined;
  },
  hasStepSensor: () => call('hasStepSensor') === true,
  stepPermission: () => (N ? call('stepPermissionGranted') === true : false),
  startSteps: () => call('startStepSensor'),
  stepTotal() {
    const v = Number(call('getStepTotal'));
    return Number.isFinite(v) ? v : -1;
  },
  localIp: () => call('getLocalIp') || '',
  openUrl(url) {
    if (N) return call('openUrl', url);
    window.open(url, '_blank');
    return undefined;
  },
  exit: () => call('exitApp'),
};
