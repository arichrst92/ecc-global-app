/**
 * Simulasi di Els App (2026-12, hanya Els App web) — tim perbaikan membuka app
 * sebagai jemaat lain dari Portal (detail jemaat → "Simulasi di Els App").
 *
 * Tab simulasi memakai sessionStorage sebagai pengganti localStorage (skrip di
 * <head> index.html, dipasang scripts/deploy-web.sh) → login & cache simulasi
 * tidak bercampur dengan login Els App web pemilik browser, dan hilang saat tab
 * ditutup. Server menolak semua perubahan (SIMULASI_READONLY).
 */
import { Platform } from 'react-native';

export const SIM_KEY = 'ecc.simulasi';
export type SimInfo = { namaLengkap: string; oleh: string; expiresAt: string };

const ss = (): Storage | null => {
  try {
    return Platform.OS === 'web' && typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
};

export function getSimInfo(): SimInfo | null {
  const raw = ss()?.getItem(SIM_KEY);
  if (!raw || raw === '1') return null;
  try {
    return JSON.parse(raw) as SimInfo;
  } catch {
    return null;
  }
}

export const isSimulasi = (): boolean => !!ss()?.getItem(SIM_KEY);

export function setSimInfo(info: SimInfo): void {
  ss()?.setItem(SIM_KEY, JSON.stringify(info));
}

/** Akhiri simulasi: bersihkan semua data tab ini lalu coba tutup tab. */
export function clearSimulasi(): void {
  try {
    ss()?.clear();
    ss()?.setItem(SIM_KEY, JSON.stringify({ namaLengkap: '', oleh: '', expiresAt: new Date(0).toISOString() }));
  } catch {
    // abaikan
  }
}
