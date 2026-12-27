/**
 * Notifications du bureau (Web Push) : demandes d'adhésion et copies remises. Permission demandée sur un
 * geste seulement. Les noms de stockage sont propres à JokkoNote : SeNote partage le même domaine.
 */
import { removePush, savePush } from './senote';

// Même paire de clés que SeNote (supabase/functions/push-message) : la clé publique n'a rien de secret.
const VAPID_PUBLIC_KEY = 'BHS-pfRS-n7xGF_bjNotu3ZxrrzAXw8am715NnIgZQTn6SmFFWLXtRqtTupc5TVrf9SXbQNRJvrJhxC-XeCF1Tk';
const PREF = 'jokko-push';

const scope = () => `${process.env.PUBLIC_URL || ''}/`;
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const installed = () => navigator.standalone === true || Boolean(window.matchMedia?.('(display-mode: standalone)').matches);
const capable = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const keyBytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** 'unsupported' · 'install' (iPhone/iPad : d'abord sur l'écran d'accueil) · 'denied' · 'on' · 'off'. */
export const pushState = () => {
  if (isIOS() && !installed()) return 'install';
  if (!capable()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && localStorage.getItem(PREF) === 'on' ? 'on' : 'off';
};

const subscribe = async () => {
  await navigator.serviceWorker.register(`${scope()}sw.js`, { scope: scope() });
  const registration = await navigator.serviceWorker.ready;
  const subscription = (await registration.pushManager.getSubscription())
    || (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
  const { endpoint, keys } = subscription.toJSON();
  await savePush(endpoint, keys.p256dh, keys.auth);
};

/** À appeler depuis un clic. Rend le nouvel état. */
export const enablePush = async () => {
  if (!capable() || (await Notification.requestPermission()) !== 'granted') return pushState();
  await subscribe();
  localStorage.setItem(PREF, 'on');
  return pushState();
};

export const syncPush = async () => {
  if (pushState() === 'on') await subscribe();
};

/** Coupées, ou déconnexion : cet appareil ne reçoit plus rien. À appeler tant que la session est ouverte. */
export const disablePush = async () => {
  localStorage.removeItem(PREF);
  if (!capable()) return;
  const registration = await navigator.serviceWorker.getRegistration(scope());
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await Promise.allSettled([removePush(subscription.endpoint), subscription.unsubscribe()]);
};
