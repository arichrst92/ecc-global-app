/**
 * Getaran halus (2.5.3) — pembungkus `expo-haptics`.
 *
 * Dipanggil dari layar lewat nama momen (bukan jenis getaran) supaya rasa
 * getaran seragam di seluruh app. Modul dimuat malas & aman: di web, build
 * lama tanpa modul, atau HP tanpa motor getar → tidak melakukan apa-apa.
 *
 *   haptic.tap()       ketukan ringan (tombol utama, tile, tab)
 *   haptic.select()    klik halus (saklar, chip, pilihan)
 *   haptic.impact()    ketukan sedang (geser check-in sampai ujung)
 *   haptic.heavy()     ketukan kuat (cap Buku Hadir)
 *   haptic.success()   pola sukses (check-in / simpan berhasil)
 *   haptic.warning()   pola peringatan
 *   haptic.error()     pola gagal / ditolak
 */
import { Platform } from 'react-native';

type HapticsModule = {
  impactAsync: (style: unknown) => Promise<void>;
  selectionAsync: () => Promise<void>;
  notificationAsync: (type: unknown) => Promise<void>;
  ImpactFeedbackStyle: { Light: unknown; Medium: unknown; Heavy: unknown };
  NotificationFeedbackType: { Success: unknown; Warning: unknown; Error: unknown };
};

let mod: HapticsModule | null | undefined;

function load(): HapticsModule | null {
  if (mod !== undefined) return mod;
  if (Platform.OS === 'web') return (mod = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-haptics') as HapticsModule;
  } catch {
    mod = null;
  }
  return mod;
}

let enabled = true;
/** Matikan semua getaran (mis. pengaturan pengguna di masa depan). */
export function setHapticsEnabled(on: boolean) {
  enabled = on;
}

function run(fn: (m: HapticsModule) => Promise<void>) {
  if (!enabled) return;
  const m = load();
  if (!m) return;
  fn(m).catch(() => {});
}

export const haptic = {
  tap: () => run((m) => m.impactAsync(m.ImpactFeedbackStyle.Light)),
  select: () => run((m) => m.selectionAsync()),
  impact: () => run((m) => m.impactAsync(m.ImpactFeedbackStyle.Medium)),
  heavy: () => run((m) => m.impactAsync(m.ImpactFeedbackStyle.Heavy)),
  success: () => run((m) => m.notificationAsync(m.NotificationFeedbackType.Success)),
  warning: () => run((m) => m.notificationAsync(m.NotificationFeedbackType.Warning)),
  error: () => run((m) => m.notificationAsync(m.NotificationFeedbackType.Error)),
};
