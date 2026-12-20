/**
 * Buku Hadir CKids (2.5.2) — tab "Hadir" di CKids.
 * Satu cap "HADIR" berlogo CKids untuk setiap pertemuan ibadah anak / event anak yang dihadiri
 * (dari check-in, tanpa isian guru). Satu buku = satu tahun (Jan–Des), mulai tahun anak terdaftar.
 * Unduh → print view server (Simpan sebagai PDF), link 10 menit.
 */
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { Download } from 'lucide-react-native';
import { createAttendanceBookLink, getChildAttendanceBook, type AttendanceStamp } from '@/api/ckids';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/Toast';
import { useScreenInterval } from '@/hooks/useScreenInterval';
import { gx } from '@/theme/gradient';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const STAMP = require('../../../assets/images/ckids-stamp.png');

/** Kemiringan cap tetap per id — sama dengan PDF server (`stampAngle`). */
function stampAngle(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 17) - 8;
}

export function AttendanceBook({ anakId }: { anakId: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.startsWith('en') ? 'en' : 'id';
  const showToast = useToast((s) => s.show);
  const [tahun, setTahun] = useState<number | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const interval = useScreenInterval(60_000);
  useEffect(() => setTahun(undefined), [anakId]);

  const q = useQuery({
    queryKey: ['ckids', 'attendance-book', anakId, tahun ?? 0],
    queryFn: () => getChildAttendanceBook(anakId, tahun),
    staleTime: 15_000,
    refetchInterval: interval,
    placeholderData: (prev) => (prev?.anak.id === anakId ? prev : undefined),
  });
  const b = q.data;

  const months = useMemo(() => {
    const m = new Map<number, AttendanceStamp[]>();
    for (const s of b?.stamps ?? []) {
      const k = Number(s.tanggal.slice(5, 7)) - 1;
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return [...m.entries()].sort((x, y) => x[0] - y[0]);
  }, [b]);

  const locale = lang === 'en' ? 'en-GB' : 'id-ID';
  const monthName = (m: number) => new Date(Date.UTC(2000, m, 1)).toLocaleDateString(locale, { month: 'long', timeZone: 'UTC' });
  const dayLabel = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

  async function unduh() {
    if (!b) return;
    setBusy(true);
    try {
      const { url } = await createAttendanceBookLink(anakId, b.tahun, lang);
      if (Platform.OS === 'web') window.open(url, '_blank');
      else await WebBrowser.openBrowserAsync(url, { toolbarColor: '#F97316', showTitle: true, enableBarCollapsing: false });
    } catch (e) {
      showToast(e instanceof ApiError ? e.message : t('error.network'), 'error');
    } finally {
      setBusy(false);
    }
  }

  if (q.isPending) return <ActivityIndicator color="#F97316" style={{ marginVertical: 24 }} />;
  if (q.isError || !b)
    return (
      <View className="items-center py-6">
        <Text className="text-xs text-neutral-500 text-center">{t('ckids.book_error')}</Text>
        <Pressable onPress={() => q.refetch()} {...gx('mt-3 px-4 py-2 bg-brand-500 rounded-lg')}>
          <Text className="text-white font-semibold text-xs">{t('common.retry')}</Text>
        </Pressable>
      </View>
    );

  return (
    <View>
      {/* Pilih tahun (buku per tahun, mulai tahun anak terdaftar) */}
      {b.tahunList.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
          {b.tahunList.map((y) => {
            const on = y === b.tahun;
            return (
              <Pressable
                key={y}
                onPress={() => setTahun(y)}
                {...gx(`px-4 py-1.5 rounded-full ${on ? 'bg-brand-500' : 'bg-neutral-100'}`)}
              >
                <Text className={`text-xs font-bold ${on ? 'text-white' : 'text-neutral-600'}`}>{y}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {/* Ringkasan + unduh */}
      <View {...gx('rounded-2xl bg-brand-500 p-4')}>
        <Text className="text-[11px] font-bold text-white/80 uppercase tracking-wider">{t('ckids.book_title', { year: b.tahun })}</Text>
        <View className="flex-row items-end mt-1">
          <Text className="text-3xl font-extrabold text-white">{b.total}</Text>
          <Text className="text-sm font-semibold text-white/85 ml-1.5 mb-1">{t('ckids.book_stamps')}</Text>
        </View>
        <Text className="text-xs text-white/85 mt-0.5">
          {t('ckids.book_split', { ibadah: b.ibadahCount, event: b.eventCount })}
        </Text>
        <Pressable
          onPress={unduh}
          disabled={busy}
          className="mt-3 self-start flex-row items-center gap-1.5 rounded-full bg-white px-3.5 py-2 active:opacity-80"
        >
          {busy ? <ActivityIndicator size="small" color="#C2410C" /> : <Download size={14} color="#C2410C" />}
          <Text className="text-xs font-bold text-brand-700">{t('ckids.book_download')}</Text>
        </Pressable>
      </View>

      {months.length === 0 ? (
        <View className="items-center py-8 px-4">
          <Image source={STAMP} style={{ width: 84, height: 84, opacity: 0.25 }} />
          <Text className="text-xs text-neutral-500 text-center mt-3 leading-5">{t('ckids.book_empty')}</Text>
        </View>
      ) : (
        months.map(([m, list]) => (
          <View key={m} className="mt-4">
            <View className="flex-row items-center justify-between mb-2">
              <Text className="text-sm font-bold text-neutral-900">
                {monthName(m)} {b.tahun}
              </Text>
              <Text className="text-xs font-bold text-brand-700">{t('ckids.book_month_count', { count: list.length })}</Text>
            </View>
            <View className="flex-row flex-wrap rounded-2xl border border-neutral-100 bg-neutral-50 py-2">
              {list.map((s) => (
                <View key={s.id} style={{ width: '33.333%' }} className="items-center px-1.5 py-2">
                  <Image source={STAMP} style={{ width: 76, height: 76, transform: [{ rotate: `${stampAngle(s.id)}deg` }] }} />
                  <Text className="text-[11px] font-bold text-neutral-900 mt-1 text-center" numberOfLines={1}>
                    {dayLabel(s.tanggal)}
                    {s.jam ? ` · ${s.jam}` : ''}
                  </Text>
                  <Text className="text-[10px] text-neutral-500 text-center leading-[13px]" numberOfLines={2}>
                    {s.jenis === 'EVENT' ? `${t('ckids.book_event')} · ` : ''}
                    {s.judul}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ))
      )}
      <Text className="text-[10px] text-neutral-400 text-center mt-4">{t('ckids.book_note')}</Text>
    </View>
  );
}
