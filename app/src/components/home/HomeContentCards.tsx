/**
 * Kartu konten Beranda (Renungan hari ini, Event mendatang, News terbaru) — dipakai Beranda jemaat
 * DAN Beranda mode tamu (2.5.2) supaya tampilannya sama persis.
 */
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CalendarDays, ChevronRight, MapPin } from 'lucide-react-native';

import { HeroImage } from '@/components/ui/HeroImage';
import { QuotaBar } from '@/components/ui/QuotaBar';
import { DeadlineCountdown } from '@/components/ui/DeadlineCountdown';
import type { TipeBayar } from '@/types/event';
import { cabangCity, formatScheduleWithZone, ymdInTz } from '@/utils/time';
import { eventCount } from '@/utils/eventCount';
import { eventPriceLabel, eventPriceTone } from '@/utils/eventPrice';
import { nc } from '@/theme/ThemeRoot';
import { PressableScale } from '@/components/ui/PressableScale';

/** Event Beranda: jemaat (EventListItem) & tamu (/public/event, tanpa kuota & batas daftar). */
export type HomeEventLike = {
  id: string;
  judul: string;
  ringkasan?: string | null;
  heroImageUrl?: string | null;
  tanggalMulai: string;
  tanggalSelesai?: string | null;
  jamMulai?: string | null;
  jamSelesai?: string | null;
  lokasi?: string | null;
  tipeBayar: TipeBayar;
  nominal?: string | number | null;
  cabang?: { nama?: string | null; timezone?: string | null } | null;
  quotaPeserta?: number | null;
  pesertaCount?: number | null;
  hadirCount?: number | null;
  checkinOpensAt?: string | null;
  registrationClosesAt?: string | null;
};

export function HomeSection({
  title,
  onSeeAll,
  children,
}: {
  title: string;
  onSeeAll?: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <View className="px-5 mt-5">
      <View className="flex-row items-center justify-between mb-2.5">
        <Text className="font-bold text-neutral-900">{title}</Text>
        {onSeeAll ? (
          <Pressable onPress={onSeeAll} className="flex-row items-center gap-0.5">
            <Text className="text-xs text-brand-600 font-semibold">{t('home.see_all')}</Text>
            <ChevronRight size={14} color="#EA580C" />
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** Kartu kerangka (2.5.3: berdenyut — `components/ui/Skeleton`). */
export { SkeletonCard } from '@/components/ui/Skeleton';

/**
 * Status saya di kartu event Beranda (server ≥ 2026-11 mengirim `myStatus`).
 * Menempel di bawah kartu (mt-auto) — 1 baris. Event sukarela tanpa partisipasi → ajakan memberi.
 */
/**
 * Kartu event di Beranda (geser horizontal). Tata letak tetap supaya rapi &
 * tidak ada teks bertumpuk di HP mana pun:
 *  - gambar mengikuti rasio asli (tidak terpotong); poster potret dibatasi 4:5, tampil utuh di atas latar buram;
 *  - judul selalu memakan 2 baris (kartu sejajar);
 *  - baris info ber-ikon (tanggal, lokasi) dengan tinggi baris eksplisit;
 *  - flag harga di pojok kanan atas gambar; kuota satu baris + bar; batas pendaftaran singkat.
 */
export function HomeEventCard({ e, now, lang, onPress }: { e: HomeEventLike; now: number; lang: string; onPress: () => void }) {
  const { t } = useTranslation();
  // Warna & label sama dengan daftar/detail event (utils/eventPrice).
  const priceText = eventPriceLabel(e, t);
  const tone = eventPriceTone(e.tipeBayar);
  const jadwal = formatScheduleWithZone({
    ymd: ymdInTz(e.tanggalMulai, e.cabang?.timezone),
    endYmd: ymdInTz(e.tanggalSelesai, e.cabang?.timezone),
    start: e.jamMulai,
    end: e.jamSelesai,
    tz: e.cabang?.timezone,
    city: cabangCity(e.cabang?.nama),
    lang,
  });
  const lokasi = e.lokasi?.trim() && e.lokasi.trim() !== '-' ? e.lokasi.trim() : null;
  const shown = e.quotaPeserta && e.pesertaCount != null ? eventCount({ ...e, pesertaCount: e.pesertaCount }, now) : null;
  return (
    <PressableScale
      onPress={onPress}
      containerStyle={{ alignSelf: 'stretch' }}
      className="w-60 flex-1 bg-card rounded-2xl overflow-hidden border border-neutral-100"
      accessibilityRole="button"
      accessibilityLabel={e.judul}
    >
      <View>
        {/* Rasio asli gambar (tidak terpotong); poster potret dibatasi 4:5 dan tampil utuh. */}
        <HeroImage url={e.heroImageUrl} fallbackEmoji="🎉" emojiSize={40} fitToWidth minAspect={4 / 5} style={{ width: '100%' }} />
        {/* Flag harga Gratis / Sukarela / Rp… di pojok kanan atas gambar */}
        <View
          className={`absolute top-2 right-2 px-2.5 py-1 rounded-full ${tone.soft}`}
          style={{ shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2, maxWidth: '70%' }}
        >
          <Text className={`text-[11px] leading-4 font-bold ${tone.text}`} numberOfLines={1}>
            {priceText}
          </Text>
        </View>
      </View>
      <View className="p-3 flex-1">
        {/* Judul — selalu setinggi 2 baris supaya semua kartu sejajar */}
        <Text className="font-semibold text-sm leading-5 text-neutral-900" numberOfLines={2} style={{ minHeight: 40 }}>
          {e.judul}
        </Text>

        <View className="mt-2 gap-1">
          <View className="flex-row items-start gap-1.5">
            <CalendarDays size={12} color={nc('#A3A3A3')} style={{ marginTop: 2 }} />
            <Text className="flex-1 text-[11px] leading-4 text-neutral-600" numberOfLines={2}>
              {jadwal}
            </Text>
          </View>
          {lokasi ? (
            <View className="flex-row items-start gap-1.5">
              <MapPin size={12} color={nc('#A3A3A3')} style={{ marginTop: 2 }} />
              <Text className="flex-1 text-[11px] leading-4 text-neutral-600" numberOfLines={1}>
                {lokasi}
              </Text>
            </View>
          ) : null}
          {/* Event sukarela: ringkasan singkat (kartu tidak kosong). */}
          {e.tipeBayar === 'NOMINAL_BEBAS' && e.ringkasan?.trim() ? (
            <Text className="text-[11px] leading-4 text-neutral-500" numberOfLines={2}>
              {e.ringkasan.trim()}
            </Text>
          ) : null}
        </View>

        {shown && e.quotaPeserta ? (
          // Sebelum check-in dibuka → terdaftar; sesudahnya → hadir. Angka sejajar bar.
          <QuotaBar
            className="mt-2"
            count={shown.count}
            total={e.quotaPeserta}
            attending={shown.attending}
            label={t(shown.attending ? 'event.quota_attending' : 'event.quota_registered', { count: shown.count, quota: e.quotaPeserta })}
            barClass={shown.count >= e.quotaPeserta ? 'bg-red-500' : 'bg-brand-500'}
          />
        ) : null}
        {e.tipeBayar === 'NOMINAL_BEBAS' ? null : (
          <DeadlineCountdown closesAt={e.registrationClosesAt ?? null} kind="event" compact short className="mt-2" />
        )}
      </View>
    </PressableScale>
  );
}

/** Renungan hari ini — kartu bergambar (rasio asli). */
export function HomeRenunganCard({ r, onPress }: { r: { judul: string; ringkasan?: string | null; heroImageUrl?: string | null }; onPress: () => void }) {
  return (
    <Pressable className="bg-card rounded-2xl overflow-hidden border border-neutral-100" onPress={onPress}>
      {/* Fit-to-width: tinggi proporsional sesuai aspect rasio asli image */}
      <HeroImage url={r.heroImageUrl ?? null} fallbackEmoji="📖" emojiSize={36} fitToWidth />
      <View className="p-3.5">
        <Text className="font-bold text-neutral-900" numberOfLines={1}>
          {r.judul}
        </Text>
        {r.ringkasan ? (
          <Text className="text-sm text-neutral-500 mt-1" numberOfLines={2}>
            {r.ringkasan}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Satu baris News terbaru. */
export function HomeNewsRow({ n, onPress }: { n: { judul: string; ringkasan?: string | null; heroImageUrl?: string | null }; onPress: () => void }) {
  return (
    <Pressable className="bg-card rounded-2xl p-3 flex-row items-center gap-3 border border-neutral-100" onPress={onPress}>
      {/* Ikuti rasio asli gambar (lebar tetap, tinggi menyesuaikan; poster potret dibatasi). */}
      <HeroImage url={n.heroImageUrl ?? null} fallbackEmoji="📰" emojiSize={22} fitToWidth minAspect={3 / 4} className="w-24 rounded-xl overflow-hidden" />
      <View className="flex-1">
        <Text className="font-semibold text-sm text-neutral-900" numberOfLines={1}>
          {n.judul}
        </Text>
        {n.ringkasan ? (
          <Text className="text-xs text-neutral-500 mt-0.5" numberOfLines={2}>
            {n.ringkasan}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
