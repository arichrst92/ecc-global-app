/**
 * Push notifikasi (2.5.2) — Expo push token, izin, saluran Android, buka layar
 * saat diketuk. Server: /admin/me/push (lihat core-api lib/push.ts).
 *
 * Modul native (expo-notifications) dimuat saat dipakai; web / build tanpa modul
 * → semua fungsi diam-diam tidak melakukan apa-apa (app tidak boleh crash).
 */
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { api } from '@/api/client';
import { env } from '@/config/env';
import { useAuthStore } from '@/stores/auth.store';
import i18n, { getCurrentLanguage } from '@/i18n';

export const PUSH_GROUPS = ['REMINDER', 'IBADAH_EVENT', 'FAMILY', 'GROUP_HOMECELL', 'MINISTRY', 'ROHANI', 'KIDS', 'OTHER', 'CHAT'] as const;
export type PushGroup = (typeof PUSH_GROUPS)[number];

const TOKEN_KEY = 'push:token';
const PROMPT_KEY = 'push:prompt:next';
const SNOOZE_MS = 14 * 86_400_000;

type N = typeof import('expo-notifications');
let mod: N | null | undefined;
export async function loadNotifications(): Promise<N | null> {
  if (Platform.OS === 'web') return null;
  if (mod !== undefined) return mod;
  try {
    mod = await import('expo-notifications');
  } catch {
    mod = null;
  }
  return mod;
}

export type PushPermission = 'granted' | 'denied' | 'undetermined' | 'unavailable';

export async function getPushPermission(): Promise<{ status: PushPermission; canAskAgain: boolean }> {
  const Nt = await loadNotifications();
  if (!Nt) return { status: 'unavailable', canAskAgain: false };
  try {
    const p = await Nt.getPermissionsAsync();
    return { status: p.granted ? 'granted' : (p.status as PushPermission), canAskAgain: p.canAskAgain };
  } catch {
    return { status: 'unavailable', canAskAgain: false };
  }
}

/** Saluran Android (id = kategori huruf kecil, sama dengan server). */
async function ensureChannels(Nt: N) {
  if (Platform.OS !== 'android') return;
  for (const g of PUSH_GROUPS) {
    await Nt.setNotificationChannelAsync(g.toLowerCase(), {
      name: i18n.t(`push.group_${g}`),
      importance: g === 'OTHER' || g === 'GROUP_HOMECELL' ? Nt.AndroidImportance.DEFAULT : Nt.AndroidImportance.HIGH,
      lightColor: '#F97316',
      vibrationPattern: [0, 200, 120, 200],
      showBadge: true,
    }).catch(() => {});
  }
}

async function obtainToken(Nt: N): Promise<string | null> {
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  const t = await Nt.getExpoPushTokenAsync({ projectId });
  return t.data ?? null;
}

let registeredThisSession = false;

/** Daftarkan HP ini ke server (bila izin sudah diberikan). Aman dipanggil berulang. */
export async function registerPushIfGranted(force = false): Promise<boolean> {
  if (registeredThisSession && !force) return true;
  const { isAuthenticated, isGuest } = useAuthStore.getState();
  if (!isAuthenticated || isGuest) return false;
  const Nt = await loadNotifications();
  if (!Nt) return false;
  try {
    const p = await Nt.getPermissionsAsync();
    if (!p.granted) return false;
    await ensureChannels(Nt);
    const token = await obtainToken(Nt);
    if (!token) return false;
    await api.post('/admin/me/push/token', {
      token,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      appVersion: Constants.expoConfig?.version ?? null,
      // Bahasa push & notifikasi (server menerjemahkan teks bawaan ke English bila 'en').
      lang: getCurrentLanguage(),
    });
    await AsyncStorage.setItem(TOKEN_KEY, token);
    registeredThisSession = true;
    return true;
  } catch {
    return false;
  }
}

/** Minta izin (dialog Android/iPhone) lalu daftarkan. */
export async function requestPushPermission(): Promise<PushPermission> {
  const Nt = await loadNotifications();
  if (!Nt) return 'unavailable';
  try {
    await ensureChannels(Nt); // Android 13+: dialog izin baru muncul setelah ada saluran
    const r = await Nt.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } });
    if (r.granted) {
      await registerPushIfGranted(true);
      return 'granted';
    }
    return r.status as PushPermission;
  } catch {
    return 'unavailable';
  }
}

/**
 * Lepas HP ini dari akun (dipanggil saat logout, sebelum token login dihapus).
 * Memakai fetch langsung (tanpa refresh token) supaya tidak memicu logout berulang.
 */
export async function unregisterPush(): Promise<void> {
  registeredThisSession = false;
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    await AsyncStorage.removeItem(TOKEN_KEY);
    const { accessToken } = useAuthStore.getState();
    if (!token || !accessToken) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 3000);
    await fetch(`${env.apiBaseUrl}/admin/me/push/token`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json', 'X-Client': 'mobile' },
      body: JSON.stringify({ token }),
      signal: ctl.signal,
    }).catch(() => {});
    clearTimeout(timer);
  } catch {
    /* abaikan */
  }
}

// ------------------------------------------------------------------ ajakan (sekali, lalu 14 hari)

export async function shouldShowPushPrompt(): Promise<boolean> {
  const p = await getPushPermission();
  if (p.status === 'granted' || p.status === 'unavailable') return false;
  if (p.status === 'denied' && !p.canAskAgain) return false;
  const next = Number((await AsyncStorage.getItem(PROMPT_KEY)) ?? 0);
  return Date.now() >= next;
}
export async function snoozePushPrompt(): Promise<void> {
  await AsyncStorage.setItem(PROMPT_KEY, String(Date.now() + SNOOZE_MS));
}

// ------------------------------------------------------------------ data push & banner

export type PushData = {
  type?: string;
  actionUrl?: string | null;
  notificationId?: string | null;
  broadcastId?: string | null;
  url?: string | null;
  metadata?: Record<string, unknown>;
};
export type PushBannerItem = { id: string; title: string; body: string; data: PushData };

/** Banner di dalam app untuk push yang datang saat app sedang dibuka. */
export const usePushBanner = create<{ item: PushBannerItem | null; show: (i: PushBannerItem) => void; hide: () => void }>((set) => ({
  item: null,
  show: (item) => set({ item }),
  hide: () => set({ item: null }),
}));

/**
 * Penangan notifikasi saat app terbuka: push dari server → banner di dalam app
 * (bukan notifikasi sistem); notifikasi lokal (pengingat Bible 365) tetap tampil biasa.
 */
export async function installNotificationHandler(): Promise<void> {
  const Nt = await loadNotifications();
  if (!Nt) return;
  try {
    Nt.setNotificationHandler({
      handleNotification: async (n) => {
        const isPush = (n.request.trigger as { type?: string } | null)?.type === 'push';
        if (isPush) {
          const c = n.request.content;
          // Push senyap dari server (hanya angka ikon, saat dibaca di Portal / HP lain) → tanpa banner.
          if (!c.title && !c.body) return { shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: true };
          usePushBanner.getState().show({
            id: n.request.identifier,
            title: c.title ?? '',
            body: c.body ?? '',
            data: (c.data ?? {}) as PushData,
          });
          return { shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: true };
        }
        return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false };
      },
    });
  } catch {
    /* abaikan */
  }
}

/** Angka di ikon app (iPhone & sebagian Android) = notifikasi lonceng + chat belum dibaca. */
export async function setAppBadge(count: number): Promise<void> {
  const Nt = await loadNotifications();
  if (!Nt) return;
  await Nt.setBadgeCountAsync(Math.max(0, count)).catch(() => {});
}
