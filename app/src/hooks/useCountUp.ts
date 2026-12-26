/**
 * useCountUp (2.5.3) — angka berjalan naik/turun ke nilai baru (point CKids,
 * saldo, kuota, jumlah cap). Pertama kali: dari 0. Berikutnya: dari nilai
 * sebelumnya. "Kurangi gerakan" aktif atau nilai bukan angka → langsung nilai akhir.
 *
 *   const shown = useCountUp(points);  <Text>{shown.toLocaleString('id-ID')}</Text>
 */
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

export function useCountUp(target: number | null | undefined, duration = 700): number {
  const reduce = useReducedMotion();
  const end = typeof target === 'number' && Number.isFinite(target) ? target : 0;
  const [value, setValue] = useState(reduce ? end : 0);
  const from = useRef(reduce ? end : 0);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (reduce || from.current === end) {
      from.current = end;
      setValue(end);
      return;
    }
    const start = from.current;
    const t0 = Date.now();
    const step = () => {
      const p = Math.min(1, (Date.now() - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
      const v = start + (end - start) * eased;
      setValue(Number.isInteger(end) && Number.isInteger(start) ? Math.round(v) : v);
      if (p < 1) raf.current = requestAnimationFrame(step);
      else from.current = end;
    };
    raf.current = requestAnimationFrame(step);
    return () => {
      if (raf.current != null) cancelAnimationFrame(raf.current);
      from.current = end;
    };
  }, [end, duration, reduce]);

  return value;
}
