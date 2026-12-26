import { useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useVenueCity, useVenueTz } from '@/hooks/useVenueTz';
import { isOccurrenceEnded, tzZoneLabel, venueInstantMs, wall } from '@/utils/time';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Baby, Calendar, Church, ChevronRight, ChevronsUpDown, MapPin, Play, Radio, RefreshCw, Ticket } from 'lucide-react-native';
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
import { gx, toStyle } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';
import { useNowTick } from '@/hooks/useNowTick';
import { ElsEmptyIcon } from '@/components/ui/ElsEmptyIcon';
import { DeadlineCountdown } from '@/components/ui/DeadlineCountdown';
import { getStreamLink } from '@/utils/ibadahOnline';
import { SkeletonList } from '@/components/ui/Skeleton';
import { PressableScale } from '@/components/ui/PressableScale';
import { FadeIn } from '@/components/ui/FadeIn';

const DEFAULT_RANGE_DAYS = 30;
/** Garis vertikal daftar ibadah: oranye → memudar ke bawah. */
const LINE_GRADIENT = toStyle('linear-gradient(180deg, #FB923C 0%, #EA580C 55%, rgba(194,65,12,0.12) 100%)'); // Tampilkan 30 hari ke depan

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
          <SkeletonList variant="ticket" count={4} gap={14} />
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

type IbadahItem = {
  ibadahId: string;
  nama: string;
  jamMulai: string;
  jamSelesai: string;
  lokasi: string;
  kategoriIbadah?: { nama: string } | null;
  okupansi?: IbadahOkupansi | null;
  reservasiClosesAt?: string;
  isOnline?: boolean;
  linkOnline?: string | null;
  isKidsIbadah?: boolean;
};

/** Nama platform dari link online (YouTube, Zoom, …); null bila tidak dikenal. */
function streamPlatform(url: string | null): string | null {
  if (!url) return null;
  const u = url.toLowerCase();
  if (u.includes('youtu')) return 'YouTube';
  if (u.includes('zoom.')) return 'Zoom';
  if (u.includes('meet.google')) return 'Google Meet';
  if (u.includes('facebook.') || u.includes('fb.')) return 'Facebook';
  if (u.includes('instagram.')) return 'Instagram';
  if (u.includes('teams.')) return 'Microsoft Teams';
  return null;
}

/**
 * 2.5.2 — daftar ibadah satu tanggal. Urutan = urutan server (Portal → Ibadah),
 * ibadah yang sudah selesai di bawah. Ibadah berurutan dengan jam yang sama
 * digabung di bawah satu jam besar; zona waktu ditulis sekali di judul tanggal.
 */
function DateSection({ date, items, onTapItem }: { date: string; items: IbadahItem[]; onTapItem: (id: string) => void }) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language;
  const today = isToday(date);
  const venueTz = useVenueTz();
  const venueCity = useVenueCity();
  const now = useNowTick();

  const sorted = [...items].sort(
    (a, b) =>
      Number(isOccurrenceEnded(date, a.jamMulai, a.jamSelesai, venueTz, now)) -
      Number(isOccurrenceEnded(date, b.jamMulai, b.jamSelesai, venueTz, now)),
  );
  // Gabungkan ibadah berurutan yang jam mulai & selesainya sama.
  const groups: IbadahItem[][] = [];
  for (const it of sorted) {
    const last = groups[groups.length - 1];
    if (last && last[0]!.jamMulai === it.jamMulai && last[0]!.jamSelesai === it.jamSelesai) last.push(it);
    else groups.push([it]);
  }

  const durText = (ms: number) => {
    const totalMin = Math.max(1, Math.ceil(ms / 60_000));
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return h > 0 ? t('ibadah.dur_hm', { h, m: String(m).padStart(2, '0') }) : t('ibadah.dur_m', { m });
  };

  return (
    <View className="mb-6">
      {/* Judul tanggal + zona waktu (sekali) */}
      <View className="flex-row items-center gap-2 mb-3">
        {today ? (
          <View {...gx('rounded-full bg-brand-500 px-2.5 py-1')}>
            <Text className="text-[10px] font-extrabold text-white tracking-wider">{t('ibadah.today_upper')}</Text>
          </View>
        ) : null}
        <Text className={`text-xs font-bold uppercase tracking-wider ${today ? 'text-brand-600' : 'text-neutral-500'}`} numberOfLines={1}>
          {formatDateWithDay(date, lang)}
        </Text>
        <View className="flex-1 h-px bg-neutral-200" />
        <Text className="text-[11px] text-neutral-400" numberOfLines={1}>
          {tzZoneLabel(venueTz, lang, venueCity)}
        </Text>
      </View>

      {/* Garis vertikal bergradient + titik per jam (hiasan, urutan tetap dari Portal) */}
      <View style={{ paddingLeft: 26 }}>
        <View
          pointerEvents="none"
          style={[{ position: 'absolute', left: 8, top: 14, bottom: 8, width: 3, borderRadius: 2, backgroundColor: '#EA580C' }, LINE_GRADIENT]}
        />
        <View className="gap-5">
          {groups.map((g, gi) => {
            const first = g[0]!;
            const ended = isOccurrenceEnded(date, first.jamMulai, first.jamSelesai, venueTz, now);
            const startMs = venueInstantMs(date, first.jamMulai, venueTz);
            const ongoing = !ended && startMs != null && now >= startMs;
            const startsIn = !ended && !ongoing && today && startMs != null ? startMs - now : null;
            const status = ended
              ? t('ibadah.ended')
              : ongoing
                ? t('ibadah.ongoing')
                : startsIn != null
                  ? t('ibadah.starts_in', { time: durText(startsIn) })
                  : null;
            const end = first.jamSelesai && first.jamSelesai !== first.jamMulai ? wall(first.jamSelesai, lang) : '';
            return (
              <FadeIn key={`${first.ibadahId}-g`} index={gi}>
                {/* Titik di garis */}
                <View
                  pointerEvents="none"
                  {...gx(
                    `absolute w-4 h-4 rounded-full border-[3px] border-neutral-50 ${ended ? 'bg-neutral-400' : 'bg-brand-500'}`,
                    { left: -24, top: 9 },
                  )}
                />
                {ongoing ? (
                  <View pointerEvents="none" className="absolute rounded-full bg-brand-500/25" style={{ left: -28, top: 5, width: 24, height: 24 }} />
                ) : null}
                {/* Jam besar */}
                <View className="flex-row items-baseline gap-1.5 mb-2" style={ended ? { opacity: 0.5 } : undefined}>
                  <Text className="text-[26px] font-extrabold text-neutral-900" style={{ lineHeight: 30, fontVariant: ['tabular-nums'] }}>
                    {wall(first.jamMulai, lang)}
                  </Text>
                  {end ? <Text className="text-xs text-neutral-500">– {end}</Text> : null}
                  {status ? (
                    <Text className={`text-xs flex-shrink ${ongoing || startsIn != null ? 'font-bold text-brand-600' : 'text-neutral-500'}`} numberOfLines={1}>
                      · {status}
                    </Text>
                  ) : null}
                </View>
                <View className="gap-2.5" style={ended ? { opacity: 0.5 } : undefined}>
                  {g.map((item) => (
                    <IbadahBox key={`${item.ibadahId}-${date}`} item={item} ended={ended} ongoing={ongoing} onPress={() => onTapItem(item.ibadahId)} />
                  ))}
                </View>
              </FadeIn>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function IbadahBox({ item, ended, ongoing, onPress }: { item: IbadahItem; ended: boolean; ongoing: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const link = item.isOnline ? getStreamLink(item) : null;
  const online = !!link;
  // Tanpa lokasi fisik = ibadah online saja (tanpa kursi); ada lokasi = juga disiarkan.
  const onlineOnly = online && !item.lokasi?.trim();
  const live = online && ongoing;
  const platform = streamPlatform(link);
  const kategori = item.kategoriIbadah?.nama?.trim() || null;

  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.97}
      className={`bg-card rounded-2xl px-3.5 py-3 border ${live ? 'border-brand-400' : 'border-neutral-100'}`}
    >
      <View className="flex-row items-start gap-3">
        {/* Ikon bergradient: ibadah anak / online / umum */}
        <View {...gx(`w-10 h-10 rounded-xl items-center justify-center ${ended ? 'bg-neutral-500' : 'bg-brand-500'}`)}>
          {item.isKidsIbadah ? (
            <Baby size={20} color="#FFFFFF" />
          ) : onlineOnly ? (
            <Radio size={20} color="#FFFFFF" />
          ) : (
            <Church size={20} color="#FFFFFF" />
          )}
        </View>
        <View className="flex-1 min-w-0">
          <Text className="text-[15px] font-extrabold text-neutral-900" numberOfLines={2}>
            {item.nama}
          </Text>
          {kategori ? (
            <Text className="text-[11px] text-neutral-500 mt-0.5" numberOfLines={1}>
              {kategori}
            </Text>
          ) : null}
        </View>
        {online ? (
          live ? (
            <View {...gx('flex-row items-center gap-1 rounded-full bg-brand-500 px-2 py-0.5')}>
              <View className="w-1.5 h-1.5 rounded-full bg-white" />
              <Text className="text-[10px] font-bold text-white">{t('ibadah.live_badge')}</Text>
            </View>
          ) : (
            <View className="flex-row items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5">
              <Radio size={11} color={nc('#C2410C')} />
              <Text className="text-[10px] font-bold text-brand-700">{onlineOnly ? t('ibadah.online_badge') : t('ibadah.plus_online')}</Text>
            </View>
          )
        ) : (
          <ChevronRight size={16} color={nc('#A3A3A3')} />
        )}
      </View>

      {/* Lokasi / platform online */}
      {item.lokasi?.trim() || platform ? (
        <View className="flex-row items-start gap-1.5 mt-1.5">
          {onlineOnly ? (
            <Radio size={12} color={nc('#737373')} style={{ marginTop: 2 }} />
          ) : (
            <MapPin size={12} color={nc('#737373')} style={{ marginTop: 2 }} />
          )}
          <Text className="text-xs text-neutral-500 flex-1" numberOfLines={2}>
            {onlineOnly ? `${t('ibadah.online_badge')}${platform ? ` · ${platform}` : ''}` : item.lokasi}
          </Text>
        </View>
      ) : null}

      {/* Kuota kursi (bergradient) — ibadah online saja tidak punya kursi */}
      {!onlineOnly ? <OccupancyBar data={item.okupansi} compact gradient /> : null}

      {/* Sedang berlangsung + online → langsung tonton */}
      {live && link ? (
        <Pressable
          onPress={() => Linking.openURL(link).catch(() => {})}
          {...gx('mt-2.5 h-9 rounded-full bg-brand-500 flex-row items-center justify-center gap-1.5 active:opacity-80')}
          accessibilityLabel={t('ibadah.watch_now')}
        >
          <Play size={14} color="#FFFFFF" fill="#FFFFFF" />
          <Text className="text-xs font-bold text-white">{t('ibadah.watch_now')}</Text>
        </Pressable>
      ) : null}

      {/* Batas reservasi — pertemuan yang belum selesai (pesan "ditutup" dari i18n tetap tampil) */}
      {!ended ? (
        <DeadlineCountdown closesAt={item.reservasiClosesAt} kind={item.isKidsIbadah ? 'kids' : 'ibadah'} compact className="mt-2" />
      ) : null}
    </PressableScale>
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
