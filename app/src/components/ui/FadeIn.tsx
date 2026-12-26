/**
 * FadeIn (2.5.3) — isi muncul memudar sambil naik sedikit; dalam daftar,
 * berurutan (jeda 40 ms per baris, maks 8 baris supaya daftar panjang tidak
 * menunggu lama). Hanya saat pertama muncul (mount), bukan setiap re-render.
 * "Kurangi gerakan" aktif → langsung tampil.
 *
 *   {items.map((it, i) => <FadeIn key={it.id} index={i}><Row … /></FadeIn>)}
 */
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

export function FadeIn({
  index = 0,
  children,
  style,
  delayStep = 40,
  maxAnimated = 10,
}: {
  index?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  delayStep?: number;
  /** Baris ke-n ke atas tampil tanpa animasi (FlatList memasang baris baru saat digulir). */
  maxAnimated?: number;
}) {
  const reduce = useReducedMotion();
  if (reduce || index >= maxAnimated) return <Animated.View style={style}>{children}</Animated.View>;
  return (
    <Animated.View style={style} entering={FadeInDown.delay(Math.min(index, 8) * delayStep).duration(280).withInitialValues({ transform: [{ translateY: 10 }] })}>
      {children}
    </Animated.View>
  );
}
