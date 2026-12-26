/**
 * Skeleton (2.5.3) — kerangka isi halaman selama data dimuat, menggantikan
 * spinner di layar utama. Satu animasi denyut (opacity) dipakai bersama oleh
 * semua blok di dalam satu <SkeletonGroup> supaya ringan di HP kelas bawah.
 * "Kurangi gerakan" aktif → blok diam (tanpa denyut).
 *
 *   <SkeletonList variant="card" count={3} />
 *   <SkeletonGroup><SkeletonBlock h={14} w="60%" /></SkeletonGroup>
 */
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { View, type DimensionValue, type ViewStyle } from 'react-native';
import i18next from 'i18next';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

const PulseCtx = createContext<SharedValue<number> | null>(null);

function usePulse(): SharedValue<number> {
  const reduce = useReducedMotion();
  const v = useSharedValue(1);
  useEffect(() => {
    if (reduce) {
      v.value = 1;
      return;
    }
    v.value = withRepeat(withTiming(0.45, { duration: 750, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(v);
  }, [reduce, v]);
  return v;
}

/** Bungkus beberapa blok supaya berdenyut serempak (satu animasi). */
export function SkeletonGroup({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const pulse = usePulse();
  return (
    <PulseCtx.Provider value={pulse}>
      <View style={style} accessible accessibilityLabel={i18next.t('common.loading')} accessibilityRole="progressbar">
        {children}
      </View>
    </PulseCtx.Provider>
  );
}

function Block({ w, h, r, style }: { w?: DimensionValue; h: number; r: number; style?: ViewStyle }) {
  const pulse = useContext(PulseCtx);
  const a = useAnimatedStyle(() => ({ opacity: pulse ? pulse.value : 1 }));
  // NativeWind tidak memproses className pada Animated.View Reanimated →
  // warna (bertema terang/gelap) di View biasa di dalamnya.
  return (
    <Animated.View style={[{ width: w ?? '100%', height: h, borderRadius: r, overflow: 'hidden' }, a, style]}>
      <View className="flex-1 bg-neutral-200" />
    </Animated.View>
  );
}

/** Satu blok kerangka. Di luar SkeletonGroup → berdenyut sendiri. */
export function SkeletonBlock({ w, h, r = 8, style }: { w?: DimensionValue; h: number; r?: number; style?: ViewStyle }) {
  const ctx = useContext(PulseCtx);
  if (ctx) return <Block w={w} h={h} r={r} style={style} />;
  return (
    <SkeletonGroup>
      <Block w={w} h={h} r={r} style={style} />
    </SkeletonGroup>
  );
}

/** Kartu kosong setinggi `height` (pengganti SkeletonCard lama di Beranda). */
export function SkeletonCard({ height, radius = 16 }: { height: number; radius?: number }) {
  return <SkeletonBlock h={height} r={radius} />;
}

function RowItem({ avatar = true }: { avatar?: boolean }) {
  return (
    <View className="flex-row items-center gap-3 bg-card rounded-2xl border border-neutral-100 p-3.5">
      {avatar ? <Block h={44} w={44} r={14} /> : null}
      <View className="flex-1 gap-2">
        <Block h={13} w="62%" r={6} />
        <Block h={10} w="40%" r={5} />
      </View>
      <Block h={24} w={24} r={12} />
    </View>
  );
}

function CardItem() {
  return (
    <View className="bg-card rounded-3xl border border-neutral-100 overflow-hidden">
      <Block h={140} r={0} />
      <View className="p-4 gap-2.5">
        <Block h={15} w="70%" r={7} />
        <Block h={11} w="45%" r={5} />
        <View className="flex-row items-center justify-between mt-1">
          <Block h={10} w="35%" r={5} />
          <Block h={28} w={88} r={14} />
        </View>
      </View>
    </View>
  );
}

function TicketItem() {
  return (
    <View className="bg-card rounded-3xl border border-neutral-100 p-4 gap-3">
      <View className="flex-row items-center gap-3">
        <Block h={52} w={52} r={16} />
        <View className="flex-1 gap-2">
          <Block h={14} w="65%" r={7} />
          <Block h={10} w="45%" r={5} />
        </View>
      </View>
      <Block h={40} r={20} />
    </View>
  );
}

/**
 * Daftar kerangka siap pakai.
 *  - row:    baris ber-avatar (chat, notifikasi, anggota, doa)
 *  - card:   kartu bergambar (event, berita, renungan)
 *  - ticket: kartu tiket / ibadah
 */
export function SkeletonList({
  variant = 'row',
  count = 4,
  gap = 10,
  avatar = true,
}: {
  variant?: 'row' | 'card' | 'ticket';
  count?: number;
  gap?: number;
  avatar?: boolean;
}) {
  return (
    <SkeletonGroup style={{ gap }}>
      {Array.from({ length: count }, (_, i) =>
        variant === 'card' ? <CardItem key={i} /> : variant === 'ticket' ? <TicketItem key={i} /> : <RowItem key={i} avatar={avatar} />,
      )}
    </SkeletonGroup>
  );
}

/** Baris-baris kerangka TANPA grup sendiri — untuk disusun di dalam <SkeletonGroup> lain (denyut serempak). */
export function SkeletonRows({ count = 4, gap = 10, avatar = true }: { count?: number; gap?: number; avatar?: boolean }) {
  return (
    <View style={{ gap }}>
      {Array.from({ length: count }, (_, i) => (
        <RowItem key={i} avatar={avatar} />
      ))}
    </View>
  );
}

/** Halaman detail: gambar besar + judul + paragraf. */
export function SkeletonDetail({ hero = true }: { hero?: boolean }) {
  return (
    <SkeletonGroup style={{ gap: 12 }}>
      {hero ? <Block h={220} r={0} /> : null}
      <View className="px-5 gap-3 mt-2">
        <Block h={22} w="80%" r={8} />
        <Block h={12} w="45%" r={6} />
        <View className="h-2" />
        {[100, 96, 92, 98, 70].map((w, i) => (
          <Block key={i} h={12} w={`${w}%`} r={6} />
        ))}
      </View>
    </SkeletonGroup>
  );
}

/** Kepala profil: avatar bulat + nama + baris info. */
export function SkeletonProfile() {
  return (
    <SkeletonGroup style={{ alignItems: 'center', gap: 10, paddingVertical: 16 }}>
      <Block h={84} w={84} r={42} />
      <Block h={18} w={160} r={8} />
      <Block h={12} w={110} r={6} />
    </SkeletonGroup>
  );
}
