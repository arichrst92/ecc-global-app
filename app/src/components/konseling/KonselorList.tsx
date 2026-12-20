/**
 * "Konselor kami" (2.5.2) — hanya informasi: diatur admin di Portal (Konseling → Pengaturan →
 * Profil konselor, saklar "Tampil ke jemaat" + cakupan cabang). Jemaat tidak memilih; penugasan
 * tetap dari admin. Dipakai di halaman Konseling (tab Konseling Saya) & form pengajuan.
 * Kosong → tidak tampil; gagal dimuat → baris kecil "Coba lagi" (dulu tersembunyi tanpa jejak).
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { listKonselorInfo, type KonselorInfo } from '@/api/konseling';
import { Avatar } from '@/components/ui/Avatar';

export const KONSELOR_INFO_KEY = ['konseling', 'konselor-info'] as const;

export function KonselorList({ initial = 3 }: { initial?: number }) {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: KONSELOR_INFO_KEY, queryFn: listKonselorInfo, staleTime: 60_000 });
  const [all, setAll] = useState(false);
  if (q.isError) {
    return (
      <Pressable onPress={() => q.refetch()} hitSlop={6} className="self-start">
        <Text className="text-xs text-neutral-500">
          {t('konseling.counselors_error')} <Text className="font-bold text-brand-700">{t('common.retry')}</Text>
        </Text>
      </Pressable>
    );
  }
  const list = q.data ?? [];
  if (!list.length) return null;
  const shown = all ? list : list.slice(0, initial);
  return (
    <View className="bg-card border border-neutral-100 rounded-2xl p-3 gap-2.5">
      <View>
        <Text className="text-sm font-bold text-neutral-900">{t('konseling.counselors_title')}</Text>
        <Text className="text-[11px] text-neutral-500 leading-4">{t('konseling.counselors_sub')}</Text>
      </View>
      {shown.map((k) => (
        <KonselorRow key={k.id} k={k} />
      ))}
      {list.length > initial ? (
        <Pressable onPress={() => setAll((x) => !x)} hitSlop={6} className="self-start">
          <Text className="text-xs font-bold text-brand-700">{all ? t('konseling.counselors_less') : t('konseling.counselors_more', { count: list.length })}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function KonselorRow({ k }: { k: KonselorInfo }) {
  return (
    <View className="flex-row items-start gap-3 border-t border-neutral-100 pt-2.5">
      <Avatar name={k.nama} fotoUrl={k.fotoUrl} size={40} />
      <View className="flex-1 min-w-0">
        <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={2}>
          {k.nama}
        </Text>
        {k.profesi ? (
          <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
            {k.profesi}
          </Text>
        ) : null}
        {k.bidang.length ? (
          <View className="flex-row flex-wrap gap-1 mt-1.5">
            {k.bidang.map((b) => (
              <View key={b.id} className="px-2 py-0.5 rounded-full bg-brand-50 border border-brand-200" style={{ maxWidth: '100%' }}>
                <Text className="text-[10.5px] font-semibold text-brand-700" numberOfLines={1}>
                  {b.nama}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}
