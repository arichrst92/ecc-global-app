/**
 * Celebration (2.5.3) — momen perayaan layar penuh: lingkaran centang memantul,
 * konfeti jatuh, judul & keterangan, getaran sukses. Dipanggil dari mana saja:
 *
 *   celebrate({ title: 'Check-in berhasil!', subtitle: 'Selamat beribadah, Budi' });
 *
 * Satu <CelebrationHost /> dipasang di root layout. Menutup sendiri ±2,2 dtk
 * atau saat diketuk. "Kurangi gerakan" aktif → tanpa konfeti & pantulan
 * (centang memudar saja). Tidak memakai modul native baru (Reanimated).
 */
import { useEffect, useMemo } from 'react';
import { AccessibilityInfo, Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { create } from 'zustand';
import { Check, Sparkles, Star, type LucideIcon } from 'lucide-react-native';

import { haptic } from '@/lib/haptics';
import { gx } from '@/theme/gradient';

type Kind = 'check' | 'sparkles' | 'star';
type Payload = { title: string; subtitle?: string; icon?: Kind; durationMs?: number; confetti?: boolean };
type Options = { /** Jeda sebelum tampil — pakai ±350 ms bila dipanggil sambil menutup Modal (iOS menolak dua presentasi bersamaan). */ delayMs?: number };

const useStore = create<{ p: Payload | null; key: number; show: (p: Payload) => void; hide: () => void }>((set) => ({
  p: null,
  key: 0,
  show: (p) => set((s) => ({ p, key: s.key + 1 })),
  hide: () => set({ p: null }),
}));

/** Tampilkan perayaan. Aman dipanggil berulang (yang terbaru menggantikan). */
export function celebrate(p: Payload, opts: Options = {}) {
  const run = () => useStore.getState().show(p);
  if (opts.delayMs && opts.delayMs > 0) setTimeout(run, opts.delayMs);
  else run();
}

const ICONS: Record<Kind, LucideIcon> = { check: Check, sparkles: Sparkles, star: Star };
const COLORS = ['#F97316', '#FDE047', '#34D399', '#60A5FA', '#F472B6', '#A78BFA', '#FB923C'];

function Piece({ i, w, h }: { i: number; w: number; h: number }) {
  const seed = useMemo(() => {
    const r = (n: number) => ((Math.sin(i * 9301 + n * 49297) + 1) / 2) % 1;
    return { x: r(1) * w, drift: (r(2) - 0.5) * 120, delay: r(3) * 260, dur: 1300 + r(4) * 900, rot: (r(5) - 0.5) * 720, size: 6 + r(6) * 6, round: r(7) > 0.6 };
  }, [i, w]);
  const y = useSharedValue(-30);
  const x = useSharedValue(0);
  const rot = useSharedValue(0);
  const op = useSharedValue(1);
  useEffect(() => {
    y.value = withDelay(seed.delay, withTiming(h * 0.75, { duration: seed.dur, easing: Easing.out(Easing.quad) }));
    x.value = withDelay(seed.delay, withTiming(seed.drift, { duration: seed.dur }));
    rot.value = withDelay(seed.delay, withTiming(seed.rot, { duration: seed.dur }));
    op.value = withDelay(seed.delay + seed.dur * 0.7, withTiming(0, { duration: seed.dur * 0.3 }));
  }, [seed, h, y, x, rot, op]);
  const a = useAnimatedStyle(() => ({
    opacity: op.value,
    transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${rot.value}deg` }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: 0,
          left: seed.x,
          width: seed.size,
          height: seed.round ? seed.size : seed.size * 0.5,
          borderRadius: seed.round ? seed.size / 2 : 1.5,
          backgroundColor: COLORS[i % COLORS.length],
        },
        a,
      ]}
    />
  );
}

function Burst({ p, onDone }: { p: Payload; onDone: () => void }) {
  const reduce = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const scale = useSharedValue(reduce ? 1 : 0.3);
  const ring = useSharedValue(reduce ? 1 : 0.6);
  const Icon = ICONS[p.icon ?? 'check'];

  useEffect(() => {
    haptic.success();
    AccessibilityInfo.announceForAccessibility([p.title, p.subtitle].filter(Boolean).join('. '));
    if (!reduce) {
      scale.value = withSpring(1, { damping: 9, stiffness: 180 });
      ring.value = withTiming(1.25, { duration: 700, easing: Easing.out(Easing.quad) });
    }
    const t = setTimeout(onDone, p.durationMs ?? 2200);
    return () => clearTimeout(t);
  }, [p, reduce, onDone, scale, ring]);

  const aIcon = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const aRing = useAnimatedStyle(() => ({ transform: [{ scale: ring.value }], opacity: 1.25 - ring.value }));

  return (
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(220)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9000 }}>
      <Pressable onPress={onDone} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={p.title}>
        <View className="flex-1 items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}>
          {!reduce && p.confetti !== false
            ? Array.from({ length: 42 }, (_, i) => <Piece key={i} i={i} w={width} h={height} />)
            : null}
          <View className="items-center justify-center" style={{ width: 150, height: 150 }}>
            <Animated.View style={[{ position: 'absolute', width: 132, height: 132, borderRadius: 66, backgroundColor: 'rgba(255,255,255,0.25)' }, aRing]} />
            <Animated.View style={aIcon}>
              <View {...gx('w-24 h-24 rounded-full bg-brand-500 items-center justify-center', { borderWidth: 4, borderColor: '#FFFFFF' })}>
                <Icon size={48} color="#FFFFFF" strokeWidth={3} />
              </View>
            </Animated.View>
          </View>
          <Text className="text-2xl font-extrabold text-white mt-4 text-center px-8">{p.title}</Text>
          {p.subtitle ? <Text className="text-base text-white/85 mt-1.5 text-center px-10">{p.subtitle}</Text> : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function CelebrationHost() {
  const p = useStore((s) => s.p);
  const key = useStore((s) => s.key);
  const hide = useStore((s) => s.hide);
  if (!p) return null;
  // Modal transparan → tampil juga di atas Modal lain yang sedang terbuka (mis. popup self check-in).
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={hide}>
      <Burst key={key} p={p} onDone={hide} />
    </Modal>
  );
}
