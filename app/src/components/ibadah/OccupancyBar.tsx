/**
 * Progress bar okupansi seat ibadah (hadir ÷ jumlah seat).
 * Hanya pendataan — check-in tidak dibatasi, jadi bisa > 100%:
 * bar tetap penuh (tidak keluar kartu), warna merah, + label "+N di atas seat".
 * Tidak tampil kalau seat belum diisi admin.
 */
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Armchair } from 'lucide-react-native';

import type { IbadahOkupansi } from '@/types/ibadah';
import { nc } from '@/theme/ThemeRoot';
import { QuotaBar } from '@/components/ui/QuotaBar';
import { useNowTick } from '@/hooks/useNowTick';
import { BAR_GRADIENT_STYLE } from '@/theme/gradient';

export function OccupancyBar({
  data,
  compact = false,
  gradient = false,
}: {
  data: IbadahOkupansi | null | undefined;
  compact?: boolean;
  /** 2.5.2 daftar ibadah: bar oranye bergradient + "Hampir penuh" (≥ 85%). */
  gradient?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const now = useNowTick(30_000);
  if (!data || !data.seat || data.persen == null) return null;
  const nf = (n: number) => n.toLocaleString(i18n.language === 'en' ? 'en-US' : 'id-ID', { maximumFractionDigits: 1 });
  // Sebelum self check-in dibuka → jumlah reservasi; sesudahnya → jumlah hadir.
  const opens = data.checkinOpensAt ? Date.parse(data.checkinOpensAt) : NaN;
  const reservedMode = data.reservasi != null && Number.isFinite(opens) && now < opens;
  const count = reservedMode ? data.reservasi! : data.hadir;
  const pct = reservedMode ? Math.round((count / data.seat) * 1000) / 10 : data.persen;
  const label = reservedMode
    ? t('ibadah.occupancy_reserved', { count: nf(count), seat: nf(data.seat) })
    : t('ibadah.occupancy_count', { hadir: nf(data.hadir), seat: nf(data.seat) });
  const over = count > data.seat;
  const color = over ? '#EF4444' : pct >= 80 ? '#F59E0B' : '#10B981';

  if (compact && gradient && count === 0) {
    // 2.5.2: belum ada reservasi / hadir → tanpa bar kosong, cukup jumlah kursi.
    return (
      <View className="mt-2.5 flex-row items-center gap-2" accessible accessibilityLabel={label}>
        <View className="w-6 h-6 rounded-full bg-brand-50 items-center justify-center">
          <Armchair size={13} color={nc('#EA580C')} />
        </View>
        <Text className="flex-1 text-xs text-neutral-600" numberOfLines={1}>
          {t(reservedMode ? 'ibadah.occupancy_empty_reserved' : 'ibadah.occupancy_empty_hadir', { seat: nf(data.seat) })}
        </Text>
      </View>
    );
  }
  if (compact) {
    // Ringkas: [kursi] ▓▓▓░░ 148/300 — angka sejajar bar.
    return (
      <View className={gradient ? 'mt-2.5' : 'mt-3'}>
        <QuotaBar
          count={count}
          total={data.seat}
          attending={!reservedMode}
          label={label}
          barColor={gradient && !over ? '#F97316' : color}
          barStyle={gradient && !over ? BAR_GRADIENT_STYLE : undefined}
          trackClass={gradient ? 'bg-neutral-200' : undefined}
          icon={<Armchair size={13} color={nc('#737373')} />}
        />
        {over ? (
          <Text className="text-[11px] text-red-600 mt-1">{t('ibadah.occupancy_over', { count: count - data.seat })}</Text>
        ) : gradient && pct >= 85 ? (
          <Text className="text-[11px] font-semibold text-brand-600 mt-1">{t('ibadah.almost_full')}</Text>
        ) : null}
      </View>
    );
  }

  return (
    <View className="bg-card rounded-2xl p-4 border border-neutral-100 mb-3">
      <View className="flex-row items-center gap-3 mb-3">
        <View className="w-10 h-10 rounded-xl bg-emerald-50 items-center justify-center">
          <Armchair size={18} color="#059669" />
        </View>
        <Text className="flex-1 text-sm font-semibold text-neutral-900" numberOfLines={1}>
          {t('ibadah.occupancy')}
        </Text>
        <Text className="text-lg font-bold" style={{ color: over ? '#DC2626' : nc('#171717') }}>
          {nf(pct)}%
        </Text>
      </View>
      <QuotaBar count={count} total={data.seat} attending={!reservedMode} label={label} barColor={color} icon={null} size="md" />
      {over ? (
        <Text className="text-xs text-red-600 mt-2">{t('ibadah.occupancy_over', { count: count - data.seat })}</Text>
      ) : null}
    </View>
  );
}
