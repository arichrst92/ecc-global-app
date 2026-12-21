import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useVenueCity, useVenueTz } from '@/hooks/useVenueTz';
import { formatScheduleWithZone , isOccurrenceEnded } from '@/utils/time';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Calendar, ChevronRight, ChevronsUpDown, Clock, MapPin, RefreshCw, Ticket, Video } from 'lucide-react-native';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';

import { BranchSwitcherSheet } from '@/components/branch/BranchSwitcherSheet';
import { ViewingBanner } from '@/components/branch/ViewingBanner';
import { GuestIbadahView } from '@/components/guest/GuestIbadahView';
import { OccupancyBar } from '@/components/ibadah/OccupancyBar';
import type { IbadahOkupansi } from '@/types/ibadah';
import { getIbadahCalendar } from '@/api/ibadah';
import { useAuthStore } from '@/stores/auth.store';
import { useViewingBranch } from '@/hooks/useViewingBranch';
import { todayIso, addDaysIso, formatDateWithDay, groupByDate, isToday } from '@/utils/date';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';
import { useNowTick } from '@/hooks/useNowTick';
import { ElsEmptyIcon } from '@/components/ui/ElsEmptyIcon';
import { DeadlineCountdown } from '@/components/ui/DeadlineCountdown';
import { getStreamLink } from '@/utils/ibadahOnline';

const DEFAULT_RANGE_DAYS = 30; // Tampilkan 30 hari ke depan

export default function IbadahListScreen() {
  // Guard di luar — rules-of-hooks safe. Guest pakai /public/ibadah/calendar
  // endpoint (read-only, no check-in button).
  const isGuest = useAuthStore((s) => s.isGuest);
  if (isGuest) {
    return <GuestIbadahView />;
  }
  return <IbadahListAuthenticated />;
}

function IbadahListAuthenticated() {
  const { t } = useTranslation();
  const router = useRouter();
  const { branch, viewingCabangId, isHome, isLoading } = useViewingBranch();
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const from = todayIso();
  const to = addDaysIso(DEFAULT_RANGE_DAYS);

  const query = useQuery({
    queryKey: ['ibadah', 'calendar', from, to, viewingCabangId ?? 'all'],
    queryFn: () => getIbadahCalendar({ from, to, cabangId: viewingCabangId ?? undefined }),
    enabled: !isLoading,
    // Cache dipersist ke storage — selalu ambil ulang saat layar dibuka supaya
    // ibadah yang baru dibuat/diubah (termasuk hari ini) langsung muncul.
    staleTime: 60_000,
    refetchOnMount: 'always',
  });
  useRefetchOnFocus(() => query.refetch(), !isLoading);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  async function refreshNow() {
    setManualRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setManualRefreshing(false);
    }
  }

  const grouped = groupByDate(query.data ?? []);
  const dates = Object.keys(grouped).sort();

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2.5 flex-row items-center gap-2.5">
          <View {...gx('w-9 h-9 rounded-xl bg-brand-500 items-center justify-center')}>
            <Calendar size={18} color="#FFFFFF" />
          </View>
          <View className="flex-1 min-w-0">
            <Text className="text-base font-extrabold text-neutral-900" numberOfLines={1}>
              {t('ibadah.title')}
            </Text>
            {/* Cabang yang dilihat — ketuk untuk ganti cabang */}
            <Pressable
              onPress={() => setSwitcherOpen(true)}
              className="self-start flex-row items-center gap-1 mt-0.5 max-w-full active:opacity-70"
              accessibilityLabel={branch?.nama}
            >
              <Text className="text-xs font-semibold text-brand-700 flex-shrink" numberOfLines={1}>
                {branch?.nama ?? '—'}
              </Text>
              {branch && !isHome ? (
                <View className="bg-amber-100 px-1.5 py-0.5 rounded-full">
                  <Text className="text-[9px] font-bold text-amber-700">VIEW</Text>
                </View>
              ) : null}
              <ChevronsUpDown size={12} color={nc('#C2410C')} />
            </Pressable>
          </View>
          {Platform.OS === 'web' ? (
            <Pressable
              onPress={refreshNow}
              className="w-9 h-9 rounded-full bg-neutral-100 items-center justify-center"
              accessibilityLabel={t('common.refresh')}
            >
              {manualRefreshing || query.isFetching ? (
                <ActivityIndicator size="small" color="#EA580C" />
              ) : (
                <RefreshCw size={16} color={nc('#525252')} />
              )}
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => router.push('/my-reservasi' as never)}
            {...gx('w-9 h-9 rounded-full bg-brand-500 items-center justify-center')}
            accessibilityLabel={t('ibadah.my_reservations') ?? 'Reservasi Saya'}
          >
            <Ticket size={17} color="#FFFFFF" />
          </Pressable>
        </View>
      </SafeAreaView>

      <ViewingBanner />

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={manualRefreshing} onRefresh={refreshNow} tintColor="#F97316" />
        }
      >
        {query.isPending ? (
          <View className="items-center py-16">
            <ActivityIndicator color="#F97316" />
            <Text className="text-sm text-neutral-500 mt-2">{t('common.loading')}</Text>
          </View>
        ) : query.isError ? (
          <ErrorState onRetry={() => query.refetch()} />
        ) : dates.length === 0 ? (
          <EmptyState />
        ) : (
          dates.map((date) => (
            <DateSection
              key={date}
              date={date}
              items={grouped[date]}
              onTapItem={(ibadahId) =>
                router.push(`/ibadah/${ibadahId}?tanggal=${date}` as never)
              }
            />
          ))
        )}
      </ScrollView>

      <BranchSwitcherSheet visible={switcherOpen} onClose={() => setSwitcherOpen(false)} />
    </View>
  );
}

function DateSection({
  date,
  items,
  onTapItem,
}: {
  date: string;
  items: { ibadahId: string; nama: string; jamMulai: string; jamSelesai: string; lokasi: string; kategoriIbadah?: { nama: string } | null; okupansi?: IbadahOkupansi | null; reservasiClosesAt?: string; isOnline?: boolean; linkOnline?: string | null; isKidsIbadah?: boolean }[];
  onTapItem: (id: string) => void;
}) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language;
  const today = isToday(date);
  // Zona waktu cabang yang dilihat — ditampilkan sebagai label (mis. Waktu Kuala Lumpur).
  const venueTz = useVenueTz();
  const venueCity = useVenueCity();
  const now = useNowTick();

  return (
    <View className="mb-5">
      {/* Judul tanggal: "Hari ini" = pil bergradien */}
      <View className="flex-row items-center gap-2 mb-2.5">
        {today ? (
          <View {...gx('rounded-full bg-brand-500 px-2.5 py-1')}>
            <Text className="text-[10px] font-extrabold text-white tracking-wider">{t('ibadah.today_upper')}</Text>
          </View>
        ) : null}
        <Text className={`text-xs font-bold uppercase tracking-wider ${today ? 'text-brand-600' : 'text-neutral-500'}`}>
          {formatDateWithDay(date, lang)}
        </Text>
        <View className="flex-1 h-px bg-neutral-200" />
      </View>
      <View className="gap-2.5">
        {[...items]
          // Yang sudah selesai (hari ini) di bawah.
          .sort((a, b) => Number(isOccurrenceEnded(date, a.jamMulai, a.jamSelesai, venueTz, now)) - Number(isOccurrenceEnded(date, b.jamMulai, b.jamSelesai, venueTz, now)))
          .map((item) => {
          // Jam jadwal = jam dinding di zona cabang, ditampilkan dengan label zonanya.
          const [hh, mm] = item.jamMulai.split(':');
          const ended = isOccurrenceEnded(date, item.jamMulai, item.jamSelesai, venueTz, now);
          const online = item.isOnline && !!getStreamLink(item);
          // Warna tile jam: ibadah anak = biru langit, selesai = abu-abu, lainnya oranye.
          const tile = ended ? 'bg-neutral-500' : item.isKidsIbadah ? 'bg-sky-500' : 'bg-brand-500';
          return (
          <Pressable
            key={`${item.ibadahId}-${date}`}
            onPress={() => onTapItem(item.ibadahId)}
            className="bg-card rounded-3xl p-3 flex-row gap-3 border border-neutral-100 active:opacity-80"
            style={[
              { shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
              ended ? { opacity: 0.55 } : null,
            ]}
          >
            {/* Tile jam bergradien */}
            <View {...gx(`w-14 rounded-2xl ${tile} items-center justify-center py-2.5`)} style={{ minHeight: 64 }}>
              <Text className="text-lg font-extrabold text-white" style={{ lineHeight: 22 }}>{hh}</Text>
              <View className="w-5 h-px bg-white/50 my-0.5" />
              <Text className="text-xs font-bold text-white/90">{mm}</Text>
            </View>

            <View className="flex-1 min-w-0 py-0.5">
              <Text className="text-[15px] font-extrabold text-neutral-900" numberOfLines={2}>
                {item.nama}
              </Text>
              {/* Label */}
              {item.kategoriIbadah?.nama || ended || online || item.isKidsIbadah ? (
                <View className="flex-row flex-wrap items-center gap-1.5 mt-1">
                  {item.kategoriIbadah?.nama ? (
                    <View className="rounded-full bg-brand-50 border border-brand-100 px-2 py-0.5">
                      <Text className="text-[10px] font-bold text-brand-700" numberOfLines={1}>{item.kategoriIbadah.nama}</Text>
                    </View>
                  ) : null}
                  {item.isKidsIbadah ? (
                    <View className="rounded-full bg-sky-50 border border-sky-100 px-2 py-0.5">
                      <Text className="text-[10px] font-bold text-sky-700">CKids</Text>
                    </View>
                  ) : null}
                  {online ? (
                    <View className="flex-row items-center gap-1 rounded-full bg-emerald-50 border border-emerald-100 px-2 py-0.5">
                      <Video size={10} color="#047857" />
                      <Text className="text-[10px] font-bold text-emerald-700">{t('ibadah.online_badge')}</Text>
                    </View>
                  ) : null}
                  {ended ? (
                    <View className="rounded-full bg-neutral-200 px-2 py-0.5">
                      <Text className="text-[10px] font-bold text-neutral-700">{t('ibadah.ended')}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
              {/* Jam & lokasi */}
              <View className="flex-row items-center gap-1.5 mt-1.5">
                <Clock size={12} color={nc('#737373')} />
                <Text className="text-xs text-neutral-600 flex-1" numberOfLines={1}>
                  {formatScheduleWithZone({ ymd: date, start: item.jamMulai, end: item.jamSelesai, tz: venueTz, lang, withDate: false, city: venueCity })}
                </Text>
              </View>
              {item.lokasi ? (
                <View className="flex-row items-start gap-1.5 mt-1">
                  <MapPin size={12} color={nc('#737373')} style={{ marginTop: 2 }} />
                  <Text className="text-xs text-neutral-500 flex-1" numberOfLines={2}>
                    {item.lokasi}
                  </Text>
                </View>
              ) : null}
              {/* Kuota seat pertemuan — sama dengan detail ibadah (hanya bila seat diisi) */}
              <OccupancyBar data={item.okupansi} compact />
              {/* Batas reservasi (DD:hh:mm) — pertemuan yang belum selesai */}
              {!ended ? <DeadlineCountdown closesAt={item.reservasiClosesAt} kind={item.isKidsIbadah ? 'kids' : 'ibadah'} compact className="mt-1.5" /> : null}
            </View>
            <View className="self-center w-7 h-7 rounded-full bg-neutral-100 items-center justify-center">
              <ChevronRight size={15} color={nc('#737373')} />
            </View>
          </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function EmptyState() {
  const { t } = useTranslation();
  return (
    <View className="items-center py-20 px-8">
      <ElsEmptyIcon size={64} className="mb-3" />
      <Text className="text-lg font-semibold text-neutral-700">{t('ibadah.empty_title')}</Text>
      <Text className="text-sm text-neutral-500 text-center mt-1">{t('ibadah.empty_msg')}</Text>
    </View>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View className="items-center py-20 px-8">
      <Text className="text-sm text-red-600 text-center mb-3">{t('error.generic')}</Text>
      <Pressable onPress={onRetry} {...gx('px-4 py-2 bg-brand-500 rounded-lg')}>
        <Text className="text-white font-semibold text-sm">{t('common.retry')}</Text>
      </Pressable>
    </View>
  );
}
