/**
 * Muat ulang otomatis yang hemat kuota (2.5.2).
 *
 * - Saat app kembali aktif: data layar yang terbuka dimuat ulang hanya bila app berada di latar
 *   belakang ≥ RESUME_MIN_MS (bolak-balik sebentar, mis. membalas WhatsApp, tidak memicu apa-apa).
 * - Muat ulang otomatis (app aktif lagi / push masuk) TIDAK diulang bila gagal karena jaringan —
 *   data lama tetap tampil; jemaat bisa menarik layar. Muat ulang manual tetap memakai retry biasa.
 */
import { AppState, Platform } from 'react-native';
import { ApiError } from '@/types/api';

export const RESUME_MIN_MS = 90_000;
/** Jendela setelah muat ulang otomatis di mana kegagalan jaringan tidak dicoba ulang. */
const NO_RETRY_WINDOW_MS = 20_000;

let backgroundAt: number | null = null;
let lastResumeLong = false;
let autoRefreshAt = 0;

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => {
    if (s === 'active') {
      lastResumeLong = backgroundAt != null && Date.now() - backgroundAt >= RESUME_MIN_MS;
      backgroundAt = null;
      if (lastResumeLong) autoRefreshAt = Date.now();
    } else if (backgroundAt == null) {
      backgroundAt = Date.now();
    }
  });
}

/** Dipakai `refetchOnWindowFocus` global: hanya setelah di latar belakang cukup lama. */
export function shouldRefetchOnResume(): boolean {
  if (Platform.OS === 'web') return true;
  return lastResumeLong;
}

/** Tandai muat ulang otomatis (mis. dari push) → kegagalan jaringan setelahnya tidak dicoba ulang. */
export function markAutoRefresh(): void {
  autoRefreshAt = Date.now();
}

/** Kegagalan jaringan / server saat muat ulang otomatis → jangan dicoba ulang. */
export function isAutoRefreshFailure(error: unknown): boolean {
  if (Date.now() - autoRefreshAt > NO_RETRY_WINDOW_MS) return false;
  if (error instanceof ApiError) return error.status === 0 || error.status >= 500 || error.status === 408;
  return error instanceof Error && error.name !== 'AbortError';
}
