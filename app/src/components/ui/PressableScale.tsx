/**
 * PressableScale (2.5.3) — Pressable yang sedikit mengecil saat ditekan lalu
 * memantul kembali saat dilepas, opsional dengan getaran halus.
 *
 * Bentuk & tata letak tetap diatur lewat `className` / `style` Pressable seperti
 * biasa; animasi dipasang pada pembungkus. Untuk tata letak luar (lebar %, flex)
 * pakai `containerStyle`.
 * "Kurangi gerakan" aktif → tanpa skala (tetap bisa ditekan).
 */
import { forwardRef } from 'react';
import { Pressable, type GestureResponderEvent, type PressableProps, type StyleProp, type View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';

type Props = PressableProps & {
  className?: string;
  /** Skala saat ditekan (bawaan 0.96; tile kecil 0.92). */
  scaleTo?: number;
  /** Getaran saat ditekan: 'tap' (ringan) | 'select' (klik halus) | false. */
  haptics?: 'tap' | 'select' | false;
  containerStyle?: StyleProp<ViewStyle>;
};

export const PressableScale = forwardRef<View, Props>(function PressableScale(
  { scaleTo = 0.96, haptics = false, containerStyle, onPressIn, onPressOut, onPress, disabled, ...rest },
  ref,
) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const pressIn = (e: GestureResponderEvent) => {
    if (!reduce && !disabled) scale.value = withTiming(scaleTo, { duration: 90 });
    onPressIn?.(e);
  };
  const pressOut = (e: GestureResponderEvent) => {
    if (!reduce) scale.value = withSpring(1, { damping: 12, stiffness: 320, mass: 0.6 });
    onPressOut?.(e);
  };

  // Getaran saat ketukan benar-benar jadi (onPress) — bukan saat jari menyentuh,
  // supaya tidak bergetar ketika pengguna mulai menggulir di atas tile.
  const press = (e: GestureResponderEvent) => {
    if (haptics) haptic[haptics]();
    onPress?.(e);
  };

  return (
    <Animated.View style={[a, containerStyle]}>
      <Pressable ref={ref} disabled={disabled} onPressIn={pressIn} onPressOut={pressOut} onPress={onPress || haptics ? press : undefined} {...rest} />
    </Animated.View>
  );
});
