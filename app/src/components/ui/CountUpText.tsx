/**
 * CountUpText (2.5.3) — <Text> yang angkanya berjalan ke nilai baru (useCountUp).
 * Sebagai komponen supaya aman dipakai di layar yang punya `return` awal
 * (hook tetap terpanggil dengan urutan yang sama).
 *
 *   <CountUpText value={pts} format={(v) => v.toLocaleString('id-ID')} className="…" />
 */
import { Text, type TextProps } from 'react-native';

import { useCountUp } from '@/hooks/useCountUp';

type Props = Omit<TextProps, 'children'> & {
  value: number;
  format?: (v: number) => string;
  className?: string;
  durationMs?: number;
};

export function CountUpText({ value, format, durationMs, ...rest }: Props) {
  const v = useCountUp(value, durationMs);
  return <Text {...rest}>{format ? format(v) : String(Math.round(v))}</Text>;
}
