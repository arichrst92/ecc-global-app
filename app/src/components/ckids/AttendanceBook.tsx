/**
 * Buku Hadir CKids (2.5.2) — tab "Hadir" di CKids, gaya buku anak-anak.
 * Satu cap "HADIR" berlogo CKids untuk setiap pertemuan ibadah anak / event anak yang dihadiri
 * (dari check-in, tanpa isian guru). Satu buku = satu tahun (Jan–Des), mulai tahun anak terdaftar.
 * Sampul: foto & usia anak. Halaman per bulan berwarna, cap berganti warna (tintColor).
 * Unduh → print view server (Simpan sebagai PDF), link 10 menit.
 */
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { ChevronDown, ChevronUp, Download, Sparkles, Star } from 'lucide-react-native';
import { createAttendanceBookLink, getChildAttendanceBook, type AttendanceStamp } from '@/api/ckids';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/Toast';
import { Avatar } from '@/components/ui/Avatar';
import { useScreenInterval } from '@/hooks/useScreenInterval';
import { gx } from '@/theme/gradient';
import { CountUpText } from '@/components/ui/CountUpText';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const STAMP = require('../../../assets/images/ckids-stamp.png');

/** Warna cap & halaman bulan bergantian — sama dengan PDF (`lib/ckids-book.ts` KID_COLORS). */
export const KID_COLORS = [
  { ink: '#F97316', page: '#FFF7ED', edge: '#FDBA74', title: '#C2410C' },
  { ink: '#EC4899', page: '#FDF2F8', edge: '#F9A8D4', title: '#BE185D' },
  { ink: '#0EA5E9', page: '#F0F9FF', edge: '#7DD3FC', title: '#0369A1' },
  { ink: '#22C55E', page: '#F0FDF4', edge: '#86EFAC', title: '#15803D' },
  { ink: '#8B5CF6', page: '#F5F3FF', edge: '#C4B5FD', title: '#6D28D9' },
  { ink: '#EAB308', page: '#FEFCE8', edge: '#FDE047', title: '#A16207' },
] as const;

/** Bulan yang dilipat menampilkan sekian cap pertama. */
const PREVIEW = 4;

/** Kemiringan cap tetap per id — sama dengan PDF server (`stampAngle`). */
function stampAngle(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 17) - 8;
}

/** Titik-titik warna (konfeti) di sampul. */
const CONFETTI = [
  { l: '6%', t: 14, s: 10, c: '#FDE047' },
  { l: '22%', t: 6, s: 6, c: '#F9A8D4' },
  { l: '78%', t: 10, s: 8, c: '#7DD3FC' },
  { l: '90%', t: 40, s: 12, c: '#FDE047' },
  { l: '64%', t: 4, s: 5, c: '#86EFAC' },
  { l: '84%', t: 96, s: 7, c: '#F9A8D4' },
  { l: '3%', t: 90, s: 7, c: '#86EFAC' },
] as const;

export function AttendanceBook({
  anakId,
  nama,
  fotoUrl,
  usia,
}: {
  anakId: string;
  nama: string;
  fotoUrl?: string | null;
  usia?: string | null;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.startsWith('en') ? 'en' : 'id';
  const showToast = useToast((s) => s.show);
  const [tahun, setTahun] = useState<number | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  /** Bulan yang dibuka penuh selain bulan terbaru (bulan lain tampil ringkas: 4 cap pertama). */
  const [opened, setOpened] = useState<Set<number>>(new Set());
  const interval = useScreenInterval(60_000);
  useEffect(() => setTahun(undefined), [anakId]);
  useEffect(() => setOpened(new Set()), [anakId, tahun]);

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

  // Warna cap mengikuti urutan cap dalam setahun (sama dengan PDF), juga saat bulan dilipat.
  const inkStart = new Map<number, number>();
  {
    let n = 0;
    for (const [m, list] of months) {
      inkStart.set(m, n);
      n += list.length;
    }
  }
  const latestMonth = months.length ? months[months.length - 1]![0] : -1;
  const toggle = (m: number) =>
    setOpened((prev) => {
      const next = new Set(prev);
      if (next.has(m)) next.delete(m);
      else next.add(m);
      return next;
    });
  return (
    <View>
      {/* ================= Sampul buku ================= */}
      <View {...gx('rounded-[28px] bg-brand-500 overflow-hidden')}>
        {CONFETTI.map((c, i) => (
          <View
            key={i}
            pointerEvents="none"
            style={{ position: 'absolute', left: c.l, top: c.t, width: c.s, height: c.s, borderRadius: c.s / 2, backgroundColor: c.c, opacity: 0.9 }}
          />
        ))}
        <View pointerEvents="none" style={{ position: 'absolute', right: -30, bottom: -40, width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.12)' }} />
        <View className="p-5">
          <View className="flex-row items-center gap-1.5 self-start rounded-full bg-white/20 px-3 py-1">
            <Star size={12} color="#FDE047" fill="#FDE047" />
            <Text className="text-[11px] font-extrabold text-white tracking-wider">{t('ckids.book_cover', { year: b.tahun })}</Text>
          </View>
          <View className="flex-row items-center mt-4">
            <View className="rounded-full bg-white p-1" style={{ transform: [{ rotate: '-4deg' }] }}>
              <Avatar name={nama} fotoUrl={fotoUrl ?? undefined} size={72} gradient />
              <View className="absolute -right-1 -bottom-1 w-7 h-7 rounded-full bg-yellow-300 items-center justify-center border-2 border-white">
                <Star size={14} color="#A16207" fill="#A16207" />
              </View>
            </View>
            <View className="flex-1 ml-4 min-w-0">
              <Text className="text-xl font-extrabold text-white" numberOfLines={2}>
                {nama}
              </Text>
              {usia ? (
                <View className="self-start mt-1.5 rounded-full bg-yellow-300 px-3 py-0.5">
                  <Text className="text-xs font-extrabold" style={{ color: '#713F12' }}>{usia}</Text>
                </View>
              ) : null}
            </View>
          </View>

          {/* Jumlah cap */}
          <View className="flex-row items-center gap-3 mt-5">
            <View className="rounded-2xl bg-white px-4 py-2.5 items-center" style={{ transform: [{ rotate: '-2deg' }] }}>
              <CountUpText value={b.total} className="text-3xl font-extrabold" style={{ color: '#EA580C' }} />
              <Text className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: '#C2410C' }}>{t('ckids.book_stamps')}</Text>
            </View>
            <View className="flex-1 gap-1.5">
              <View className="self-start rounded-full bg-white/20 px-3 py-1">
                <Text className="text-xs font-bold text-white">{t('ckids.book_ibadah_n', { count: b.ibadahCount })}</Text>
              </View>
              <View className="self-start rounded-full bg-white/20 px-3 py-1">
                <Text className="text-xs font-bold text-white">{t('ckids.book_event_n', { count: b.eventCount })}</Text>
              </View>
            </View>
          </View>

          <Pressable
            onPress={unduh}
            disabled={busy}
            className="mt-4 flex-row items-center justify-center gap-2 rounded-full bg-white py-3 active:opacity-80"
          >
            {busy ? <ActivityIndicator size="small" color="#C2410C" /> : <Download size={16} color="#C2410C" />}
            <Text className="text-sm font-extrabold" style={{ color: '#C2410C' }}>{t('ckids.book_download')}</Text>
          </Pressable>
        </View>
      </View>

      {/* Pilih tahun (buku per tahun, mulai tahun anak terdaftar) */}
      {b.tahunList.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 14 }}>
          {b.tahunList.map((y) => {
            const on = y === b.tahun;
            return (
              <Pressable key={y} onPress={() => setTahun(y)} {...gx(`px-4 py-2 rounded-full ${on ? 'bg-brand-500' : 'bg-neutral-100'}`)}>
                <Text className={`text-xs font-extrabold ${on ? 'text-white' : 'text-neutral-600'}`}>
                  {t('ckids.book_year_chip', { year: y })}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {months.length === 0 ? (
        <View className="items-center mt-4 rounded-[24px] border-2 border-dashed border-brand-200 bg-brand-50 py-8 px-6">
          <Image source={STAMP} style={{ width: 92, height: 92, opacity: 0.3, transform: [{ rotate: '-8deg' }] }} />
          <Text className="text-sm font-extrabold text-brand-700 mt-3 text-center">{t('ckids.book_empty_title')}</Text>
          <Text className="text-xs text-brand-800 text-center mt-1 leading-5">{t('ckids.book_empty')}</Text>
        </View>
      ) : (
        months.map(([m, list]) => {
          const col = KID_COLORS[m % KID_COLORS.length]!;
          const full = m === latestMonth || opened.has(m);
          const shown = full ? list : list.slice(0, PREVIEW);
          const base = inkStart.get(m) ?? 0;
          return (
            <View
              key={m}
              className="mt-4 rounded-[24px] px-2 pt-3 pb-2"
              style={{ backgroundColor: col.page, borderWidth: 2, borderStyle: 'dashed', borderColor: col.edge }}
            >
              <View className="flex-row items-center justify-between px-2 mb-1">
                <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
                  <Sparkles size={16} color={col.ink} />
                  <Text className="text-base font-extrabold" style={{ color: col.title }} numberOfLines={1}>
                    {monthName(m)}
                  </Text>
                </View>
                <View className="rounded-full px-2.5 py-0.5" style={{ backgroundColor: col.ink }}>
                  <Text className="text-[11px] font-extrabold text-white">{t('ckids.book_month_count', { count: list.length })}</Text>
                </View>
              </View>
              <View className="flex-row flex-wrap">
                {shown.map((s, i) => {
                  const ink = KID_COLORS[(base + i) % KID_COLORS.length]!.ink;
                  return (
                    <View key={s.id} style={{ width: '25%' }} className="items-center px-0.5 py-1.5">
                      <Image
                        source={STAMP}
                        style={{ width: 62, height: 62, tintColor: ink, transform: [{ rotate: `${stampAngle(s.id)}deg` }] }}
                      />
                      <Text className="text-[10px] font-extrabold mt-0.5 text-center" style={{ color: '#262626' }} numberOfLines={1}>
                        {dayLabel(s.tanggal)}
                      </Text>
                      <Text className="text-[9.5px] text-center leading-[12px]" style={{ color: '#525252' }} numberOfLines={2}>
                        {s.jenis === 'EVENT' ? `${t('ckids.book_event')} · ` : ''}
                        {s.judul}
                      </Text>
                    </View>
                  );
                })}
              </View>
              {m !== latestMonth && list.length > PREVIEW ? (
                <Pressable
                  onPress={() => toggle(m)}
                  className="mx-2 mt-1 mb-1 flex-row items-center justify-center gap-1 rounded-full bg-white py-2 active:opacity-80"
                  style={{ borderWidth: 1, borderColor: col.edge }}
                >
                  <Text className="text-xs font-extrabold" style={{ color: col.title }}>
                    {full ? t('ckids.book_show_less') : t('ckids.book_show_all', { count: list.length })}
                  </Text>
                  {full ? <ChevronUp size={14} color={col.title} /> : <ChevronDown size={14} color={col.title} />}
                </Pressable>
              ) : null}
            </View>
          );
        })
      )}
      <Text className="text-[11px] text-neutral-400 text-center mt-4">{t('ckids.book_note')}</Text>
    </View>
  );
}
