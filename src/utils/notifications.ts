const NOTIF_PREF_KEY = 'froidops_notif_enabled';
const SOUND_PREF_KEY = 'froidops_sound_enabled';

export function isNotificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationEnabled(): boolean {
  if (typeof localStorage === 'undefined') return true;
  const saved = localStorage.getItem(NOTIF_PREF_KEY);
  return saved !== 'false';
}

export function setNotificationEnabled(enabled: boolean): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(NOTIF_PREF_KEY, enabled ? 'true' : 'false');
  }
}

export function getSoundEnabled(): boolean {
  if (typeof localStorage === 'undefined') return true;
  const saved = localStorage.getItem(SOUND_PREF_KEY);
  return saved !== 'false';
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!isNotificationsSupported()) return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function playAlertChime(severity: 'critical' | 'info' = 'info'): void {
  if (!getSoundEnabled() || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = severity === 'critical' ? [880, 660, 880] : [587.33, 880];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = severity === 'critical' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.14);
      gain.gain.setValueAtTime(0.08, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.13);
    });
  } catch {
    // Audio playback may be blocked until first user gesture
  }
}

export async function sendAppNotification(
  title: string,
  body: string,
  options?: { tag?: string; severity?: 'critical' | 'info' }
): Promise<void> {
  if (!getNotificationEnabled()) return;

  playAlertChime(options?.severity || 'info');

  if (!isNotificationsSupported() || Notification.permission !== 'granted') {
    return;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: options?.tag || `froidops_${Date.now()}`,
        });
        return;
      }
    }
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: options?.tag,
    });
  } catch {
    // Ignore browser notification exceptions in restricted iframes
  }
}

export function buildWhatsAppShareUrl(phone: string, text: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  let cleanDigits = digits.replace(/^\+/, '');
  if (cleanDigits.startsWith('0') && cleanDigits.length === 10) {
    cleanDigits = `212${cleanDigits.slice(1)}`;
  }
  const encodedText = encodeURIComponent(text);
  return cleanDigits
    ? `https://wa.me/${cleanDigits}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}
