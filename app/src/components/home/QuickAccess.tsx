import { useState } from 'react';
import { Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  BookOpen,
  CalendarDays,
  Church,
  HandHeart,
  HandHelping,
  Handshake,
  HeartHandshake,
  House,
  MapPinned,
  Newspaper,
  Sparkles,
  Store,
  Users,
  UsersRound,
  Clapperboard,
  MessageSquareHeart,
  type LucideIcon,
} from 'lucide-react-native';

import { openGiving } from '@/utils/giving';
import { useViewingBranch } from '@/hooks/useViewingBranch';
import { getPrayerSummary } from '@/api/prayer';
import { getKonselingHome } from '@/api/konseling';
import { useWorshipSummary } from '@/hooks/useWorship';
import { useVideoSummary } from '@/hooks/useVideos';
import { PressableScale } from '@/components/ui/PressableScale';

type QuickAccessTile = {
  key: string;
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  badge?: string;
};

const ICON_COLOR = '#EA580C';
/** Minimal 4 kolom (HP); layar lebih lebar (tablet/web) → lebih banyak kolom. */
const MIN_COLS = 4;
/** Lebar minimum satu tile (ikon 56 + label) termasuk padding. */
const MIN_TILE_WIDTH = 84;

/**
 * Quick Access grid di dashboard (min 4 kolom), urutan lihat `tiles`.
 * Jumlah kolom menyesuaikan lebar layar (min 4); tile mengalir ke kanan
 * lalu turun, baris terakhir dibiarkan apa adanya (tanpa placeholder).
 * Scanner → ikon di header Home; Kalender & Resolusi → header Profil.
 * Tamu (guest mode) memakai GuestHomeView, jadi grid ini hanya untuk login.
 */
export function QuickAccess() {
  const { t } = useTranslation();
  const router = useRouter();
  const { branch: viewingBranch } = useViewingBranch();


  // Badge jumlah doa yang belum didoakan untuk petugas doa.
  const prayerQ = useQuery({ queryKey: ['prayer', 'summary'], queryFn: getPrayerSummary, staleTime: 60_000 });
  const pendingDoa = prayerQ.data?.isPetugas ? prayerQ.data.assignedPending : 0;

  // Badge konseling yang ditugaskan & masih berjalan untuk konselor.
  const konselingQ = useQuery({ queryKey: ['konseling', 'home'], queryFn: getKonselingHome, staleTime: 60_000 });
  const pendingKonseling = konselingQ.data?.isKonselor ? konselingQ.data.assignedOpen : 0;

  // Media (2.5.1) = ECC Worship + Video Channel — tile tampil bila salah satunya berisi
  // (Worship: lagu terpublikasi / pengelola: draft; Video Channel: ada video tayang).
  const worshipQ = useWorshipSummary();
  const videoQ = useVideoSummary();
  const showMedia = !!worshipQ.data?.hasSongs || (videoQ.data?.total ?? 0) > 0;
  const mediaHref = worshipQ.data?.hasSongs ? '/media' : '/media?tab=video';

  const go = (href: string) => () => router.push(href as never);

  // Urutan (2026-12): Bible · Services · Homecell · Ministry · Family · Groups ·
  // Media · Devotion · Prayer · Giving · Events · News · Zone · Visit ·
  // Konseling · Local Market (Tamu pindah ke Profil saja, 2.5.1). Media hanya tampil bila Worship / Video Channel berisi.
  const tiles: QuickAccessTile[] = [
    { key: 'bible', icon: Sparkles, label: t('quickaccess.bible'), onPress: go('/bible') },
    { key: 'ibadah', icon: Church, label: t('quickaccess.ibadah'), onPress: go('/(tabs)/ibadah') },
    // Homecell — untuk SEMUA jemaat (anggota: lihat; belum punya: cari & minta bergabung; PIC: kelola).
    { key: 'homecell', icon: House, label: t('quickaccess.homecell'), onPress: go('/homecell') },
    { key: 'ministry', icon: HeartHandshake, label: t('quickaccess.ministry'), onPress: go('/ministry') },
    { key: 'family', icon: Users, label: t('quickaccess.family'), onPress: go('/family') },
    { key: 'group', icon: UsersRound, label: t('quickaccess.group'), onPress: go('/profile/my-groups') },
    ...(showMedia ? [{ key: 'media', icon: Clapperboard, label: t('quickaccess.media'), onPress: go(mediaHref) }] : []),
    { key: 'renungan', icon: BookOpen, label: t('quickaccess.renungan'), onPress: go('/content?tab=renungan') },
    {
      key: 'doa',
      icon: HandHelping,
      label: t('quickaccess.doa'),
      onPress: go(pendingDoa > 0 ? '/doa?tab=assigned' : '/doa'),
      badge: pendingDoa > 0 ? (pendingDoa > 99 ? '99+' : String(pendingDoa)) : undefined,
    },
    // Persembahan: web per-cabang (iOS Safari; Android in-app browser) —
    // halaman web punya tombol "Kembali ke Els App". Lihat utils/giving.ts.
    { key: 'persembahan', icon: HandHeart, label: t('quickaccess.persembahan'), onPress: () => void openGiving(viewingBranch?.kode) },
    { key: 'event', icon: CalendarDays, label: t('quickaccess.event'), onPress: go('/(tabs)/event') },
    { key: 'berita', icon: Newspaper, label: t('quickaccess.berita'), onPress: go('/content?tab=news') },
    // Zona — untuk SEMUA jemaat (2.4.6): PIC/pastor kelola, lainnya lihat zona homecell-nya.
    { key: 'area', icon: MapPinned, label: t('quickaccess.area'), onPress: go('/area') },
    { key: 'visit', icon: Handshake, label: t('quickaccess.visit'), onPress: go('/visit') },
    {
      key: 'konseling',
      icon: MessageSquareHeart,
      label: t('quickaccess.konseling'),
      onPress: go(pendingKonseling > 0 ? '/konseling?tab=assigned' : '/konseling'),
      badge: pendingKonseling > 0 ? (pendingKonseling > 99 ? '99+' : String(pendingKonseling)) : undefined,
    },
    { key: 'market', icon: Store, label: t('quickaccess.market'), onPress: go('/market') },
  ];

  // Lebar grid diukur langsung (bukan lebar window) supaya tetap benar di
  // web yang kontennya dibatasi max-width.
  const [gridWidth, setGridWidth] = useState(0);
  const cols = Math.max(MIN_COLS, Math.floor(gridWidth / MIN_TILE_WIDTH) || MIN_COLS);

  return (
    <View className="px-5 mt-4">
      <View
        className="flex-row flex-wrap"
        style={{ marginHorizontal: -4, rowGap: 12 }}
        onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
      >
        {tiles.map((tile) => (
          <View key={tile.key} style={{ width: `${100 / cols}%`, paddingHorizontal: 4 }}>
            <Tile tile={tile} />
          </View>
        ))}
      </View>
    </View>
  );
}

function Tile({ tile }: { tile: QuickAccessTile }) {
  const Icon = tile.icon;
  return (
    <PressableScale onPress={tile.onPress} scaleTo={0.9} haptics="tap" className="items-center" accessibilityRole="button" accessibilityLabel={tile.label}>
      <View className="w-14 h-14 rounded-2xl bg-brand-50 items-center justify-center relative">
        {/* 2.4.7: ikon & label sedikit lebih besar; kotak 56 & jarak antar tile tetap. */}
        <Icon size={25} color={ICON_COLOR} />
        {tile.badge ? (
          <View className="absolute -top-1 -right-1 px-1 py-0.5 rounded-full bg-red-500 min-w-[16px] items-center">
            <Text className="text-[8px] font-bold text-white">{tile.badge}</Text>
          </View>
        ) : null}
      </View>
      <Text
        className="text-[11.5px] font-semibold text-neutral-700 text-center mt-1.5"
        style={{ lineHeight: 14 }}
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
      >
        {tile.label}
      </Text>
    </PressableScale>
  );
}
