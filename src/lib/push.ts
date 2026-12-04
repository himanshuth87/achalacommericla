/** Customer-side push notifications (standard Web Push). */
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';
import { isIOS, isStandalone } from './pwa';
import { getSettings } from './settings';

const KEY_USED = 'push-key-used';

export type PushState =
  | 'unsupported' // browser can't do push at all
  | 'needs-install' // iPhone: only works from the home-screen app
  | 'not-ready' // shop hasn't set up notifications yet
  | 'off' // can be enabled
  | 'denied' // customer blocked notifications
  | 'on';

export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function rpc(fn: string, args: Record<string, unknown>) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`Could not save (${res.status})`);
}

async function saveSubscription(sub: PushSubscription) {
  const j = sub.toJSON();
  await rpc('save_push_subscription', {
    p_endpoint: j.endpoint,
    p_p256dh: j.keys?.p256dh,
    p_auth: j.keys?.auth,
    p_user_agent: navigator.userAgent,
  });
}

export async function getPushState(): Promise<PushState> {
  if (isIOS() && !isStandalone()) return 'needs-install';
  if (!pushSupported()) return 'unsupported';
  const { vapid_public_key } = await getSettings();
  if (!vapid_public_key) return 'not-ready';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'off';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

/** Must be called from a tap (browsers only show the permission box after a tap). */
export async function enablePush(): Promise<PushState> {
  const { vapid_public_key } = await getSettings();
  if (!vapid_public_key) return 'not-ready';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && localStorage.getItem(KEY_USED) !== vapid_public_key) {
    await sub.unsubscribe(); // made with an old key
    sub = null;
  }
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(vapid_public_key) });
  }
  await saveSubscription(sub);
  localStorage.setItem(KEY_USED, vapid_public_key);
  return 'on';
}

/** On each app start: keep an existing subscription registered (re-adds it if it was cleaned up). */
export async function refreshPush(): Promise<void> {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) await saveSubscription(sub);
  } catch {
    /* ignore: tried again next time */
  }
}
