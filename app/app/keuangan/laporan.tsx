/** Catatan Keuangan — laporan & analisa (?dompet=…). */
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, FileDown } from 'lucide-react-native';

import { createLaporanPdfLink, getDompet, getLaporan } from '@/api/keuangan';
import { useToast } from '@/components/ui/Toast';
import { ApiError } from '@/types/api';
import {
  CHART_COLORS,
  Donut,
  KategoriIcon,
  KeuHeader,
  KeuTabs,
  PairBars,
  PrivacyNote,
  fmtCompact,
  fmtMoney,
  monthLabel,
  shiftYm,
  ymOfDate,
} from '@/components/keuangan/KeuBits';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

export default function LaporanKeuangan() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { dompet: dompetId } = useLocalSearchParams<{ dompet: string }>();
  const [periode, setPeriode] = useState<'BULAN' | 'TAHUN'>('BULAN');
  const [bulan, setBulan] = useState(ymOfDate(new Date()));
  const [tahun, setTahun] = useState(new Date().getFullYear());
  const [oleh, setOleh] = useState<string | undefined>(undefined);
  const [jenisK, setJenisK] = useState<'KELUAR' | 'MASUK'>('KELUAR');
  const [pdfBusy, setPdfBusy] = useState(false);
  const showToast = useToast((s) => s.show);

  // PDF mengikuti periode & saringan anggota yang sedang dipilih (berisi daftar transaksi lengkap).
  async function unduhPdf() {
    setPdfBusy(true);
    try {
      const { url } = await createLaporanPdfLink(dompetId, {
        periode,
        bulan: periode === 'BULAN' ? bulan : undefined,
        tahun: periode === 'TAHUN' ? tahun : undefined,
        oleh,
        lang: i18n.language?.startsWith('en') ? 'en' : 'id',
      });
      if (Platform.OS === 'web') window.open(url, '_blank');
      else await WebBrowser.openBrowserAsync(url, { toolbarColor: '#F97316', showTitle: true, enableBarCollapsing: false });
    } catch (e) {
      showToast(e instanceof ApiError ? e.message : t('error.network'), 'error');
    } finally {
      setPdfBusy(false);
    }
  }

  const dq = useQuery({ queryKey: ['keu', 'dompet', dompetId], queryFn: () => getDompet(dompetId), enabled: !!dompetId });
  const lq = useQuery({
    queryKey: ['keu', 'laporan', dompetId, periode, bulan, tahun, oleh],
    queryFn: () => getLaporan(dompetId, { periode, bulan, tahun, oleh }),
    enabled: !!dompetId,
  });
  const d = dq.data;
  const r = lq.data;
  const cur = r?.mataUang ?? d?.mataUang ?? 'IDR';

  const list = (jenisK === 'KELUAR' ? r?.pengeluaranPerKategori : r?.pemasukanPerKategori) ?? [];
  const total = jenisK === 'KELUAR' ? r?.totalKeluar ?? 0 : r?.totalMasuk ?? 0;
  // 5 kategori terbesar + "Lainnya".
  const top = list.slice(0, 5);
  const rest = list.slice(5).reduce((s, x) => s + x.total, 0);
  const parts = [...top.map((x, i) => ({ value: x.total, color: CHART_COLORS[i]! })), ...(rest > 0 ? [{ value: rest, color: CHART_COLORS[5]! }] : [])];
  const label = periode === 'BULAN' ? monthLabel(bulan, i18n.language) : String(tahun);
  const prevLabel = periode === 'BULAN' ? monthLabel(shiftYm(bulan, -1), i18n.language) : String(tahun - 1);

  return (
    <View className="flex-1 bg-neutral-50">
      <KeuHeader
        title={t('keu.report')}
        sub={d ? `${d.nama} · ${d.mataUang}` : null}
        onBack={() => goBack(router)}
        right={
          <Pressable
            onPress={() => void unduhPdf()}
            disabled={pdfBusy || !d}
            accessibilityLabel={t('keu.download_pdf')}
            {...gx('flex-row items-center gap-1 h-9 px-3 rounded-full bg-brand-500')}
          >
            {pdfBusy ? <ActivityIndicator size="small" color="#fff" /> : <FileDown size={15} color="#fff" />}
            <Text className="text-xs font-extrabold text-white">PDF</Text>
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 28, gap: 10 }}>
        <KeuTabs
          value={periode}
          onChange={setPeriode}
          options={[
            { value: 'BULAN', label: t('keu.month') },
            { value: 'TAHUN', label: t('keu.year') },
          ]}
        />
        <View className="flex-row items-center justify-between bg-card border border-neutral-100 rounded-2xl px-2 py-1.5">
          <Pressable onPress={() => (periode === 'BULAN' ? setBulan(shiftYm(bulan, -1)) : setTahun(tahun - 1))} className="p-1.5">
            <ChevronLeft size={18} color={nc('#525252')} />
          </Pressable>
          <Text className="text-[13px] font-extrabold text-neutral-900">{label}</Text>
          <Pressable onPress={() => (periode === 'BULAN' ? setBulan(shiftYm(bulan, 1)) : setTahun(tahun + 1))} className="p-1.5">
            <ChevronRight size={18} color={nc('#525252')} />
          </Pressable>
        </View>
        {d?.jenis === 'KELUARGA' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {[{ id: undefined as string | undefined, nama: t('keu.all_members') }, ...d.anggota.filter((a) => a.status === 'AKTIF').map((a) => ({ id: a.jemaatId as string | undefined, nama: a.namaLengkap }))].map((a) => {
              const on = oleh === a.id;
              return (
                <Pressable key={a.id ?? 'all'} onPress={() => setOleh(a.id)} {...gx(`px-3 py-1.5 rounded-full border ${on ? 'bg-brand-500 border-transparent' : 'bg-card border-neutral-200'}`, { maxWidth: 160 })}>
                  <Text className={`text-[11px] font-bold ${on ? 'text-white' : 'text-neutral-600'}`} numberOfLines={1}>
                    {a.nama}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {lq.isPending ? (
          <ActivityIndicator color="#F97316" style={{ marginTop: 24 }} />
        ) : r ? (
          <>
            <View className="flex-row gap-2">
              <Stat label={t('keu.income')} value={fmtMoney(r.totalMasuk, cur)} tone="text-emerald-700" />
              <Stat label={t('keu.expense')} value={fmtMoney(r.totalKeluar, cur)} tone="text-red-700" />
            </View>
            <Stat label={t('keu.balance')} value={fmtMoney(r.selisih, cur, { sign: true })} tone="text-neutral-900" />

            <View className="bg-card border border-neutral-100 rounded-2xl p-3">
              <KeuTabs
                value={jenisK}
                onChange={setJenisK}
                options={[
                  { value: 'KELUAR', label: t('keu.expense') },
                  { value: 'MASUK', label: t('keu.income') },
                ]}
              />
              {list.length === 0 ? (
                <Text className="text-xs text-neutral-500 text-center py-6">{t('keu.no_data_period')}</Text>
              ) : (
                <View className="flex-row items-center gap-3 mt-3">
                  <Donut
                    parts={parts}
                    size={118}
                    stroke={20}
                    center={
                      <View className="items-center px-6">
                        <Text className="text-[10px] text-neutral-500">{t('keu.total')}</Text>
                        <Text className="text-[13px] font-extrabold text-neutral-900" numberOfLines={1} adjustsFontSizeToFit>
                          {fmtCompact(total, cur)}
                        </Text>
                      </View>
                    }
                  />
                  <View className="flex-1 gap-1.5">
                    {top.map((x, i) => (
                      <Legend key={x.kategoriId} color={CHART_COLORS[i]!} nama={x.nama} pct={total ? Math.round((x.total / total) * 100) : 0} />
                    ))}
                    {rest > 0 ? <Legend color={CHART_COLORS[5]!} nama={t('keu.others')} pct={Math.round((rest / total) * 100)} /> : null}
                  </View>
                </View>
              )}
              {list.length ? (
                <View className="mt-3">
                  {list.map((x, i) => (
                    <View key={x.kategoriId} className={`flex-row items-center gap-2.5 py-2 ${i ? 'border-t border-neutral-100' : ''}`}>
                      <KategoriIcon ikon={x.ikon} size={30} radius={10} />
                      <View className="flex-1">
                        <Text className="text-[12.5px] font-bold text-neutral-900" numberOfLines={1}>
                          {x.nama}
                        </Text>
                        <Text className="text-[10.5px] text-neutral-500">{t('keu.n_tx', { count: x.jumlah })}</Text>
                      </View>
                      <Text className="text-[12.5px] font-extrabold text-neutral-900" style={{ flexShrink: 0 }}>
                        {fmtMoney(x.total, cur)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            <View className="bg-card border border-neutral-100 rounded-2xl p-3">
              <View className="flex-row items-center justify-between">
                <Text className="text-[13px] font-extrabold text-neutral-900">{periode === 'BULAN' ? t('keu.trend6') : t('keu.trend12')}</Text>
                <View className="flex-row items-center gap-2">
                  <View className="flex-row items-center gap-1">
                    <View className="w-2 h-2 rounded-sm" style={{ backgroundColor: '#FDBA74' }} />
                    <Text className="text-[10px] text-neutral-500">{t('keu.in_short')}</Text>
                  </View>
                  <View className="flex-row items-center gap-1">
                    <View className="w-2 h-2 rounded-sm" style={{ backgroundColor: '#C2410C' }} />
                    <Text className="text-[10px] text-neutral-500">{t('keu.out_short')}</Text>
                  </View>
                </View>
              </View>
              <PairBars data={r.tren} lang={i18n.language} />
            </View>

            {r.banding.length ? (
              <View className="bg-card border border-neutral-100 rounded-2xl px-3 py-2">
                <Text className="text-[13px] font-extrabold text-neutral-900 mb-1" numberOfLines={1}>
                  {t('keu.compare_with', { period: prevLabel })}
                </Text>
                {r.banding.map((b, i) => (
                  <View key={b.kategoriId} className={`flex-row items-center gap-2 py-1.5 ${i ? 'border-t border-neutral-100' : ''}`}>
                    <Text className="flex-1 text-xs text-neutral-700" numberOfLines={1}>
                      {b.nama}
                    </Text>
                    <Text className="text-xs font-bold text-neutral-900" style={{ flexShrink: 0 }}>
                      {fmtCompact(b.kini, cur)}
                    </Text>
                    <Text className={`text-[10.5px] font-extrabold ${b.selisih > 0 ? 'text-red-700' : 'text-emerald-700'}`} style={{ flexShrink: 0, minWidth: 48, textAlign: 'right' }}>
                      {b.persen == null ? t('keu.new_cat') : `${b.selisih > 0 ? '▲' : '▼'} ${Math.abs(b.persen)}%`}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : null}
        {r ? (
          <Pressable
            onPress={() => void unduhPdf()}
            disabled={pdfBusy}
            {...gx('flex-row items-center justify-center gap-2 h-12 rounded-2xl bg-brand-500')}
          >
            {pdfBusy ? <ActivityIndicator size="small" color="#fff" /> : <FileDown size={17} color="#fff" />}
            <Text className="text-[13.5px] font-extrabold text-white">{t('keu.download_pdf')}</Text>
          </Pressable>
        ) : null}
        {r ? <Text className="text-[11px] text-neutral-500 text-center -mt-1 px-4">{t('keu.download_pdf_hint')}</Text> : null}
        <PrivacyNote />
      </ScrollView>
    </View>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <View className="flex-1 bg-card border border-neutral-100 rounded-2xl px-3 py-2.5">
      <Text className="text-[10.5px] text-neutral-500">{label}</Text>
      <Text className={`text-[14px] font-extrabold ${tone}`} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

function Legend({ color, nama, pct }: { color: string; nama: string; pct: number }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <View className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: color }} />
      <Text className="flex-1 text-[11px] text-neutral-700" numberOfLines={1}>
        {nama}
      </Text>
      <Text className="text-[11px] font-bold text-neutral-900" style={{ flexShrink: 0 }}>
        {pct}%
      </Text>
    </View>
  );
}
