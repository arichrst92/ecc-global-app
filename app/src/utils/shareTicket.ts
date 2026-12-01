/**
 * "Share tiket" (2.5.1) — kirim gambar tiket keluarga / tamu beserta teks
 * jadwal + link download Els App (Android & iOS dari Portal → App Versions,
 * web = elsapp.eccchurch.global).
 *
 * Android: react-native-share mengirim gambar + teks (caption) sekaligus,
 * bahkan langsung ke chat WhatsApp nomor tujuan. iOS: share sheet (gambar +
 * teks; aplikasi tujuan yang menentukan apakah teks ikut). Modul dimuat saat
 * dipakai — bila tidak ada (build lama / web) jatuh ke expo-sharing (gambar
 * saja) dan teks selalu disalin ke clipboard sebagai cadangan.
 */
import { Platform, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { checkAppVersion } from '@/api/appVersion';
import { ELS_APP_LINKS } from '@/utils/shareApp';

export type DownloadLinks = { android: string; ios: string; web: string };

let cached: DownloadLinks | null = null;

/** Link download dari Portal → App Versions (cadangan: link bawaan). */
export async function getDownloadLinks(): Promise<DownloadLinks> {
  if (cached) return cached;
  const pick = async (platform: 'ios' | 'android') => {
    try {
      const v = await checkAppVersion({ platform });
      return v.downloadUrl?.trim() || null;
    } catch {
      return null;
    }
  };
  const [android, ios] = await Promise.all([pick('android'), pick('ios')]);
  cached = {
    android: android ?? ELS_APP_LINKS.android,
    ios: ios ?? ELS_APP_LINKS.ios,
    web: ELS_APP_LINKS.web,
  };
  return cached;
}

export function buildTicketShareText(
  t: (k: string, o?: Record<string, unknown>) => string,
  p: { acara: string; nama: string; waktu: string; lokasi?: string | null; withQr: boolean },
  links: DownloadLinks,
): string {
  return [
    t('tiket.share_text_head', { acara: p.acara, nama: p.nama }),
    p.waktu,
    p.lokasi ? p.lokasi : null,
    p.withQr ? t('tiket.share_text_qr') : null,
    '',
    t('tiket.share_text_download'),
    `Android: ${links.android}`,
    `iOS: ${links.ios}`,
    `Web: ${links.web}`,
  ]
    .filter((x) => x !== null)
    .join('\n');
}

type RNShareModule = {
  open: (o: Record<string, unknown>) => Promise<unknown>;
  shareSingle: (o: Record<string, unknown>) => Promise<unknown>;
  Social: { WHATSAPP: string };
};

async function loadRNShare(): Promise<RNShareModule | null> {
  if (Platform.OS === 'web') return null;
  try {
    // Modul native baru (2.5.1) — dipasang lewat `npx expo install react-native-share`.
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore tipe tersedia setelah paket terpasang
    const m = (await import('react-native-share')) as unknown as { default?: RNShareModule } & RNShareModule;
    return m.default ?? m;
  } catch {
    return null;
  }
}

const isCancel = (e: unknown) => /cancel|dismiss/i.test(e instanceof Error ? e.message : String(e ?? ''));

/**
 * Bagikan gambar tiket + teks. `phone` (E.164) + `whatsapp` → langsung ke chat
 * WhatsApp nomor itu (Android); iOS membuka WhatsApp/sheet tanpa memilih nomor.
 * Return 'shared' | 'cancelled' | 'image_only' (teks perlu ditempel manual).
 */
export async function shareTicketImage(o: {
  uri: string;
  text: string;
  phone?: string | null;
  whatsapp?: boolean;
}): Promise<'shared' | 'cancelled' | 'image_only'> {
  await Clipboard.setStringAsync(o.text).catch(() => {});
  const url = o.uri.startsWith('file://') ? o.uri : `file://${o.uri}`;
  const RNS = await loadRNShare();
  if (RNS) {
    try {
      if (o.whatsapp) {
        await RNS.shareSingle({
          social: RNS.Social.WHATSAPP,
          url,
          type: 'image/png',
          filename: 'tiket-els-app',
          message: o.text,
          ...(Platform.OS === 'android' && o.phone ? { whatsAppNumber: o.phone.replace(/\D/g, '') } : {}),
        });
      } else {
        await RNS.open({ url, type: 'image/png', filename: 'tiket-els-app', message: o.text, failOnCancel: false });
      }
      return 'shared';
    } catch (e) {
      if (isCancel(e)) return 'cancelled';
      // WhatsApp tidak terpasang / gagal → share sheet biasa di bawah.
    }
  }
  if (Platform.OS === 'ios') {
    const r = await Share.share({ url, message: o.text });
    return r.action === Share.dismissedAction ? 'cancelled' : 'shared';
  }
  const sharing = await import('expo-sharing');
  await sharing.shareAsync(url, { mimeType: 'image/png', UTI: 'public.png' });
  return 'image_only';
}
