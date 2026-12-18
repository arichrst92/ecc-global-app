/**
 * Atur jadwal pelayanan (2.4.6) — untuk pemegang OTORITAS di Portal
 * (Pelayanan → anggota → Otoritas approval), per cabang otoritasnya.
 *
 * Daftar ibadah (yang memakai pelayanan ini) & event cabang beberapa minggu ke
 * depan → ketuk untuk mengubah petugas. Ibadah: ubah "tanggal ini saja" atau
 * "setiap jadwal" (susunan tetap), dan "kembalikan ke susunan tetap".
 * Petugas mendapat notifikasi & melihatnya di Jadwal Pelayanan Saya.
 */
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, ChevronRight, ScanLine, UserCheck } from 'lucide-react-native';

import { MinistryIcon } from '@/components/ministry/MinistryIcon';
import { PullRefreshControl } from '@/components/ui/PullRefreshControl';
import { getMinistryJadwal, type JadwalIbadah } from '@/api/ministry';
import { JadwalEditSheet, type JadwalEditing } from '@/components/ministry/JadwalEditSheet';
import { ApiError } from '@/types/api';
import { formatDateWithDay } from '@/utils/date';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { isDark, nc } from '@/theme/ThemeRoot';


export default function MinistryJadwalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [cabangId, setCabangId] = useState<string | null>(null);
  const [editing, setEditing] = useState<JadwalEditing | null>(null);
  // Ibadah & event dipisah dalam 2 tab.
  const [tab, setTab] = useState<'ibadah' | 'event'>('ibadah');

  const q = useQuery({
    queryKey: ['ministry', 'jadwal', id, cabangId ?? 'auto'],
    queryFn: () => getMinistryJadwal(id!, cabangId),
    enabled: !!id,
    retry: false,
  });
  const d = q.data;

  // Ibadah dikelompokkan per tanggal.
  const byDate = useMemo(() => {
    const m = new Map<string, JadwalIbadah[]>();
    for (const x of d?.ibadah ?? []) m.set(x.tanggal, [...(m.get(x.tanggal) ?? []), x]);
    return [...m.entries()];
  }, [d]);

  const errMsg = q.error instanceof ApiError ? q.error.message : q.isError ? t('error.generic') : null;

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2 flex-row items-center">
          <Pressable onPress={() => goBack(router)} className="w-10 h-10 items-center justify-center">
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          {d ? (
            <View className="mr-2">
              <MinistryIcon ikon={d.pelayanan.ikon} warna={d.pelayanan.warna} size={32} />
            </View>
          ) : null}
          <View className="flex-1">
            <Text className="text-base font-bold text-neutral-900">{t('ministry.jadwal_title')}</Text>
            <Text className="text-xs text-neutral-500" numberOfLines={1}>
              {d?.pelayanan.nama ?? ''}
            </Text>
          </View>
        </View>
        {d && d.cabang.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 10, gap: 6 }}>
            {d.cabang.map((c) => {
              const on = (cabangId ?? d.cabangId) === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCabangId(c.id)}
                  {...gx(`px-3 py-1.5 rounded-full border ${on ? 'bg-brand-500 border-brand-500' : 'bg-card border-neutral-200'}`)}
                >
                  <Text className={`text-xs font-semibold ${on ? 'text-white' : 'text-neutral-700'}`}>{c.nama}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
        {d ? (
          <View className="flex-row bg-neutral-100 rounded-xl p-1 mx-4 mb-3">
            {(['ibadah', 'event'] as const).map((k) => {
              const on = tab === k;
              const n = k === 'ibadah' ? d.ibadah.length : d.events.length;
              return (
                <Pressable
                  key={k}
                  onPress={() => setTab(k)}
                  className={`flex-1 py-2 rounded-lg items-center ${on ? 'bg-card' : ''}`}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                >
                  <Text className={`text-sm font-semibold ${on ? 'text-brand-600' : 'text-neutral-500'}`}>
                    {t(k === 'ibadah' ? 'ministry.jadwal_ibadah' : 'ministry.jadwal_event')} ({n})
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </SafeAreaView>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<PullRefreshControl onRefresh={() => q.refetch()} />}
      >
        {q.isPending ? (
          <View className="py-16 items-center">
            <ActivityIndicator color="#F97316" />
          </View>
        ) : errMsg ? (
          <Text className="text-sm text-red-600 text-center py-16 px-6">{errMsg}</Text>
        ) : d ? (
          <>
            <Text className="text-xs text-neutral-500 mb-3 leading-relaxed">
              {t('ministry.jadwal_intro', { cabang: d.cabang.find((c) => c.id === d.cabangId)?.nama ?? '' })}
            </Text>
            {tab === 'ibadah' ? (byDate.length === 0 ? (
              <Text className="text-sm text-neutral-500 bg-card rounded-2xl p-4 border border-neutral-100 mb-4">
                {t('ministry.jadwal_ibadah_empty')}
              </Text>
            ) : (
              byDate.map(([tanggal, list]) => (
                <View key={tanggal} className="mb-3">
                  <Text className="text-xs font-semibold text-neutral-600 mb-1.5">{formatDateWithDay(tanggal, i18n.language)}</Text>
                  <View className="gap-2">
                    {list.map((x) => (
                      <SlotCard
                        key={x.key}
                        title={x.nama}
                        sub={`${x.jamMulai}–${x.jamSelesai}${x.source === 'TANGGAL' ? ` · ${t('ministry.jadwal_khusus')}` : ''}`}
                        count={x.petugas.length}
                        names={x.petugas.map((p) => p.jemaat.namaLengkap)}
                        scanCount={x.petugas.filter((p) => p.canScanAttendance).length}
                        onPress={() => setEditing({ kind: 'ibadah', item: x })}
                      />
                    ))}
                  </View>
                </View>
              ))
            )) : d.events.length === 0 ? (
              <Text className="text-sm text-neutral-500 bg-card rounded-2xl p-4 border border-neutral-100">{t('ministry.jadwal_event_empty')}</Text>
            ) : (
              <View className="gap-2">
                {d.events.map((e) => (
                  <SlotCard
                    key={e.eventId}
                    title={e.judul}
                    sub={`${formatDateWithDay(e.tanggalMulai.slice(0, 10), i18n.language)}${e.jamMulai ? ` · ${e.jamMulai}` : ''}`}
                    count={e.petugas.length}
                    names={e.petugas.map((p) => p.jemaat.namaLengkap)}
                    scanCount={e.petugas.filter((p) => p.canScanAttendance).length}
                    onPress={() => setEditing({ kind: 'event', item: e })}
                  />
                ))}
              </View>
            )}
          </>
        ) : null}
      </ScrollView>

      {editing && d ? <JadwalEditSheet ministryId={id!} data={d} editing={editing} onClose={() => setEditing(null)} /> : null}
    </View>
  );
}

function SlotCard({
  title,
  sub,
  count,
  names,
  scanCount = 0,
  onPress,
}: {
  title: string;
  sub: string;
  count: number;
  names: string[];
  scanCount?: number;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={onPress}
      // Mode gelap: tanpa border kuning (penanda cukup ikon & teks "Belum ada petugas").
      className={`bg-card rounded-2xl p-3 flex-row items-center gap-3 border ${count || isDark() ? 'border-neutral-100' : 'border-amber-300'}`}
    >
      <View className={`w-10 h-10 rounded-xl items-center justify-center ${count ? 'bg-emerald-50' : 'bg-amber-50'}`}>
        {count ? <UserCheck size={18} color="#059669" /> : <CalendarDays size={18} color="#B45309" />}
      </View>
      <View className="flex-1 min-w-0">
        <Text className="font-semibold text-neutral-900" numberOfLines={1}>
          {title}
        </Text>
        <Text className="text-xs text-neutral-500" numberOfLines={1}>
          {sub}
        </Text>
        <Text className={`text-xs mt-0.5 ${count ? 'text-emerald-700' : 'text-amber-700 font-semibold'}`} numberOfLines={1}>
          {count ? `${t('ministry.jadwal_n_petugas', { count })} · ${names.join(', ')}` : t('ministry.jadwal_belum_ada')}
        </Text>
        {scanCount ? (
          <View className="flex-row items-center gap-1 mt-0.5">
            <ScanLine size={11} color="#2563EB" />
            <Text className="text-[11px] text-blue-700">{t('ministry.jadwal_n_scan', { count: scanCount })}</Text>
          </View>
        ) : null}
      </View>
      <ChevronRight size={16} color={nc('#A3A3A3')} />
    </Pressable>
  );
}
