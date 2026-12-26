import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import type { PressableProps } from 'react-native';

import { brandGradient, colorGradient } from '@/theme/gradient';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { haptic } from '@/lib/haptics';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

type ButtonProps = Omit<PressableProps, 'children'> & {
  label: string;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  /** Label 1 baris (dipotong "…" kalau tidak muat) — untuk tombol berdampingan. */
  singleLine?: boolean;
};

const variantClasses: Record<Variant, { bg: string; text: string; pressed: string }> = {
  primary: { bg: 'bg-brand-500', text: 'text-white', pressed: 'opacity-80' },
  secondary: { bg: 'bg-card border border-neutral-200', text: 'text-neutral-900', pressed: 'bg-neutral-50' },
  ghost: { bg: 'bg-transparent', text: 'text-brand-600', pressed: 'opacity-60' },
  danger: { bg: 'bg-red-500', text: 'text-white', pressed: 'opacity-80' },
};

const sizeClasses: Record<Size, { padding: string; text: string; rounded: string }> = {
  sm: { padding: 'px-3 py-2', text: 'text-sm', rounded: 'rounded-lg' },
  md: { padding: 'px-4 py-3', text: 'text-base', rounded: 'rounded-xl' },
  lg: { padding: 'px-5 py-4', text: 'text-base font-semibold', rounded: 'rounded-xl' },
};

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  leftIcon,
  rightIcon,
  disabled,
  singleLine,
  ...rest
}: ButtonProps) {
  const v = variantClasses[variant];
  const s = sizeClasses[size];
  const isDisabled = disabled || loading;
  // Catatan: style Pressable sengaja BUKAN fungsi ({ pressed }) — NativeWind
  // menggabungkan className + style jadi array, dan style berbentuk fungsi di
  // dalam array diabaikan (gradient & efek tekan hilang). Efek tekan memakai state.
  const [pressed, setPressed] = useState(false);
  const { onPressIn, onPressOut, onPress, style: _ignoredStyle, ...pressableRest } = rest;
  // 2.5.3: sedikit mengecil saat ditekan & memantul saat dilepas (mati bila "Kurangi gerakan").
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const aScale = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={[aScale, fullWidth ? { width: '100%' } : null]}>
    <Pressable
      {...pressableRest}
      disabled={isDisabled}
      onPressIn={(e) => {
        setPressed(true);
        if (!reduce) scale.value = withTiming(0.97, { duration: 90 });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        if (!reduce) scale.value = withSpring(1, { damping: 12, stiffness: 320, mass: 0.6 });
        onPressOut?.(e);
      }}
      onPress={
        onPress
          ? (e) => {
              if (variant === 'primary' || variant === 'danger') haptic.tap();
              onPress(e);
            }
          : undefined
      }
      className={[
        v.bg,
        s.padding,
        s.rounded,
        fullWidth ? 'w-full' : '',
        'flex-row items-center justify-center gap-2',
        isDisabled ? 'opacity-50' : '',
      ].join(' ')}
      // Primary: gradient oranye brand (sama dengan dock portal).
      // Danger: gradient merah (2.5.1).
      style={[
        variant === 'primary' ? brandGradient() : variant === 'danger' ? colorGradient('red') : null,
        pressed && !isDisabled ? { opacity: 0.85 } : null,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={variant === 'primary' || variant === 'danger' ? '#fff' : '#F97316'} />
      ) : (
        <>
          {leftIcon ? <View>{leftIcon}</View> : null}
          <Text
            className={`${v.text} ${s.text} font-semibold ${singleLine ? 'flex-shrink' : ''}`}
            numberOfLines={singleLine ? 1 : undefined}
          >
            {label}
          </Text>
          {rightIcon ? <View>{rightIcon}</View> : null}
        </>
      )}
    </Pressable>
    </Animated.View>
  );
}
