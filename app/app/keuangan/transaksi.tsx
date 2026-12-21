/** Catatan Keuangan — semua transaksi: cari & filter (?dompet=…). */
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Search, SlidersHorizontal, X } from 'lucide-react-native';

import { TextInput } from '@/components/ui/ThemedTextInput';
import { Modal } from '@/components/ui/Modal';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { Button } from '@/components/ui/Button';
import { DatePickerModal } from '@/components/ui/DatePickerModal';
import { getDompet, listTransaksi, type JenisTx, type KeuTx, type TxFilter } from '@/api/keuangan';
import { KeuHeader, KeuTabs, TxRow, dayLabel, fmtMoney, monthLabel, parseAmount, ymOfDate, ymdOf } from '@/components/keuangan/KeuBits';
import { useDebounce } from '@/hooks/useDebounce';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

type Periode = 'ALL' | 'BULAN' | '3' | '6' | 'TAHUN' | 'CUSTOM';
type F = { jenis?: JenisTx; kategori: string[]; oleh?: string; periode: Periode; from?: string; to?: string; min: string; max: string; sort: NonNullable<TxFilter['sort']> };
const EMPTY: F = { kategori: [], periode: 'ALL', min: '', max: '', sort: 'TERBARU' };

function rangeOf(f: F): { from?: string; to?: string } {
  const now = new Date();
  const today = ymdOf(now);
  if (f.periode === 'BULAN') return { from: `${ymOfDate(now)}-01`, to: today };
  if (f.periode === '3' || f.periode === '6') {
    const d = new Date(now.getFullYear(), now.getMonth() - (Number(f.periode) - 1), 1);
    return { from: ymdOf(d), to: today };
  }
  if (f.periode === 'TAHUN') return { from: `${now.getFullYear()}-01-01`, to: today };
  if (f.periode === 'CUSTOM') return { from: f.from, to: f.to };
  return {};
}

export default function SemuaTransaksi() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { dompet: dompetId } = useLocalSearchParams<{ dompet: string }>();
  const dq = useQuery({ queryKey: ['keu', 'dompet', dompetId], queryFn: () => getDompet(dompetId), enabled: !!dompetId });
  const d = dq.data;
  const cur = d?.mataUang ?? 'IDR';
  const [q, setQ] = useState('');
  const dq2 = useDebounce(q.trim(), 350);
  const [f, setF] = useState<F>(EMPTY);
  const [sheet, setSheet] = useState(false);

  const filter: TxFilter = useMemo(() => {
    const r = rangeOf(f);
    return {
      q: dq2 || undefined,
      jenis: f.jenis,
      kategori: f.kategori,
      oleh: f.oleh,
      ...r,
      min: parseAmount(f.min) ?? undefined,
      max: parseAmount(f.max) ?? undefined,
      sort: f.sort,
    };
  }, [f, dq2]);

  const list = useInfiniteQuery({
    queryKey: ['keu', 'tx', dompetId, 'list', filter],
    queryFn: ({ pageParam }) => listTransaksi(dompetId, filter, pageParam, 30),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta?.hasMore ? (last.meta.page ?? 1) + 1 : undefined),
    enabled: !!dompetId,
  });
  const rows = list.data?.pages.flatMap((pg) => pg.data) ?? [];
  const meta = list.data?.pages[0]?.meta ?? null;

  // Kelompok per bulan (urutan tanggal) — tidak dipakai saat urut nominal.
  const items = useMemo(() => {
    const out: ({ kind: 'h'; key: string; label: string } | { kind: 't'; key: string; tx: KeuTx; first: boolean })[] = [];
    let last = '';
    for (const x of rows) {
      const ym = x.tanggal.slice(0, 7);
      const head = f.sort === 'NOMINAL' ? '' : ym;
      if (head !== last && head) out.push({ kind: 'h', key: `h${ym}`, label: monthLabel(ym, i18n.language) });
      out.push({ kind: 't', key: x.id, tx: x, first: head !== last || out.length === 0 });
      last = head;
    }
    return out;
  }, [rows, f.sort, i18n.language]);

  const katName = (id: string) => d?.kategori.find((k) => k.id === id)?.nama ?? '';
  const anggotaName = (id: string) => d?.anggota.find((a) => a.jemaatId === id)?.namaLengkap ?? '';
  const chips: { key: string; label: string; clear: () => void }[] = [];
  if (f.jenis) chips.push({ key: 'j', label: f.jenis === 'MASUK' ? t('keu.income') : t('keu.expense'), clear: () => setF({ ...f, jenis: undefined }) });
  for (const k of f.kategori) chips.push({ key: `k${k}`, label: katName(k), clear: () => setF({ ...f, kategori: f.kategori.filter((x) => x !== k) }) });
  if (f.oleh) chips.push({ key: 'o', label: anggotaName(f.oleh), clear: () => setF({ ...f, oleh: undefined }) });
  if (f.periode !== 'ALL') {
    const r = rangeOf(f);
    chips.push({ key: 'p', label: r.from || r.to ? `${r.from ? dayLabel(r.from, i18n.language) : '…'} – ${r.to ? dayLabel(r.to, i18n.language) : '…'}` : t('keu.period'), clear: () => setF({ ...f, periode: 'ALL' }) });
  }
  if (f.min || f.max) chips.push({ key: 'n', label: `${f.min || '0'} – ${f.max || '∞'}`, clear: () => setF({ ...f, min: '', max: '' }) });
  const activeCount = chips.length + (f.sort !== 'TERBARU' ? 1 : 0);

  return (
    <View className="flex-1 bg-neutral-50">
      <KeuHeader title={t('keu.all_tx')} sub={d ? `${d.nama} · ${d.mataUang}` : null} onBack={() => goBack(router)} />
      <View className="px-3.5 pt-3 gap-2.5">
        <View className="flex-row items-center gap-2 bg-card border-[1.5px] border-brand-300 rounded-2xl px-3">
          <Search size={16} color="#EA580C" />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={t('keu.search_ph')}
            placeholderTextColor={nc('#A3A3A3')}
            className="flex-1 py-2.5 text-[13px] text-neutral-900"
            returnKeyType="search"
          />
          {q ? (
            <Pressable onPress={() => setQ('')} className="w-5 h-5 rounded-full bg-neutral-200 items-center justify-center">
              <X size={11} color={nc('#525252')} />
            </Pressable>
          ) : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <Pressable onPress={() => setSheet(true)} {...gx('flex-row items-center gap-1 px-3 py-1.5 rounded-full bg-brand-500')}>
            <SlidersHorizontal size={12} color="#fff" />
            <Text className="text-[11px] font-bold text-white">
              {t('keu.filter')}
              {activeCount ? ` · ${activeCount}` : ''}
            </Text>
          </Pressable>
          {chips.map((c) => (
            <Pressable key={c.key} onPress={c.clear} className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-full bg-brand-50 border border-brand-300" style={{ maxWidth: 180 }}>
              <Text className="text-[11px] font-bold text-brand-700" numberOfLines={1} style={{ flexShrink: 1 }}>
                {c.label}
              </Text>
              <X size={11} color={nc('#C2410C')} />
            </Pressable>
          ))}
        </ScrollView>
        {meta ? (
          <View className="flex-row items-center gap-2 bg-card border border-neutral-100 rounded-2xl px-3 py-2">
            <Text className="flex-1 text-[11.5px] text-neutral-600" numberOfLines={1}>
              {t('keu.found', { count: meta.total })}
            </Text>
            {meta.ringkasan.masuk ? <Text className="text-[11.5px] font-extrabold text-emerald-700">{fmtMoney(meta.ringkasan.masuk, cur, { sign: true })}</Text> : null}
            {meta.ringkasan.keluar ? <Text className="text-[11.5px] font-extrabold text-red-700">{fmtMoney(-meta.ringkasan.keluar, cur, { sign: true })}</Text> : null}
          </View>
        ) : null}
      </View>
      <FlatList
        data={items}
        keyExtractor={(x) => x.key}
        contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 24 }}
        onEndReachedThreshold={0.4}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        ListEmptyComponent={
          list.isPending ? (
            <ActivityIndicator color="#F97316" style={{ marginTop: 24 }} />
          ) : (
            <Text className="text-xs text-neutral-500 text-center mt-8">{t('keu.no_result')}</Text>
          )
        }
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color="#F97316" style={{ marginVertical: 12 }} /> : null}
        renderItem={({ item }) =>
          item.kind === 'h' ? (
            <Text className="text-[11px] font-bold text-neutral-400 mt-2 mb-0.5">{item.label}</Text>
          ) : (
            <View className="bg-card px-3 border-x border-neutral-100">
              <TxRow
                tx={item.tx}
                cur={cur}
                first={item.first}
                showOleh={d?.jenis === 'KELUARGA'}
                onPress={() => router.push(`/keuangan/catat?dompet=${dompetId}&tx=${item.tx.id}` as never)}
              />
            </View>
          )
        }
      />
      {sheet && d ? <FilterSheet value={f} onClose={() => setSheet(false)} onApply={(v) => { setF(v); setSheet(false); }} d={d} /> : null}
    </View>
  );
}

function FilterSheet({ value, onClose, onApply, d }: { value: F; onClose: () => void; onApply: (f: F) => void; d: NonNullable<Awaited<ReturnType<typeof getDompet>>> }) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const kbH = useKeyboardHeight();
  const [f, setF] = useState<F>(value);
  const [pick, setPick] = useState<'from' | 'to' | null>(null);
  const kats = d.kategori.filter((k) => !f.jenis || k.jenis === f.jenis);
  const Opt = ({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) => (
    <Pressable onPress={onPress} {...gx(`px-3 py-1.5 rounded-full border ${on ? 'bg-brand-500 border-transparent' : 'bg-card border-neutral-200'}`, { maxWidth: '100%' })}>
      <Text className={`text-[11px] font-bold ${on ? 'text-white' : 'text-neutral-600'}`} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
  const Label = ({ text, right }: { text: string; right?: string }) => (
    <View className="flex-row justify-between mb-1.5">
      <Text className="text-[11px] font-extrabold text-neutral-600">{text}</Text>
      {right ? <Text className="text-[11px] font-bold text-brand-700">{right}</Text> : null}
    </View>
  );
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 bg-black/40" onPress={onClose} />
      <View className="bg-card rounded-t-3xl px-4 pt-2.5" style={{ maxHeight: '88%', paddingBottom: (kbH > 0 ? kbH : insets.bottom) + 12 }}>
        <View className="w-10 h-1.5 rounded-full bg-neutral-300 self-center mb-2" />
        <View className="flex-row items-center mb-2">
          <Text className="flex-1 text-[15px] font-extrabold text-neutral-900">{t('keu.filter')}</Text>
          <Pressable onPress={() => setF(EMPTY)}>
            <Text className="text-xs font-bold text-brand-700">{t('keu.reset')}</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 12 }}>
          <View>
            <Label text={t('keu.type')} />
            <KeuTabs
              value={f.jenis ?? 'ALL'}
              onChange={(v) => setF({ ...f, jenis: v === 'ALL' ? undefined : (v as JenisTx), kategori: [] })}
              options={[
                { value: 'ALL', label: t('keu.all') },
                { value: 'KELUAR', label: t('keu.expense') },
                { value: 'MASUK', label: t('keu.income') },
              ]}
            />
          </View>
          <View>
            <Label text={t('keu.category')} right={f.kategori.length ? t('keu.n_selected', { count: f.kategori.length }) : undefined} />
            <View className="flex-row flex-wrap gap-1.5">
              {kats.map((k) => (
                <Opt
                  key={k.id}
                  on={f.kategori.includes(k.id)}
                  label={k.nama}
                  onPress={() => setF({ ...f, kategori: f.kategori.includes(k.id) ? f.kategori.filter((x) => x !== k.id) : [...f.kategori, k.id] })}
                />
              ))}
            </View>
          </View>
          {d.jenis === 'KELUARGA' ? (
            <View>
              <Label text={t('keu.recorded_by')} />
              <View className="flex-row flex-wrap gap-1.5">
                <Opt on={!f.oleh} label={t('keu.all')} onPress={() => setF({ ...f, oleh: undefined })} />
                {d.anggota
                  .filter((a) => a.status === 'AKTIF')
                  .map((a) => (
                    <Opt key={a.jemaatId} on={f.oleh === a.jemaatId} label={a.namaLengkap} onPress={() => setF({ ...f, oleh: a.jemaatId })} />
                  ))}
              </View>
            </View>
          ) : null}
          <View>
            <Label text={t('keu.date')} />
            <View className="flex-row flex-wrap gap-1.5">
              {(['ALL', 'BULAN', '3', '6', 'TAHUN', 'CUSTOM'] as Periode[]).map((pv) => (
                <Opt key={pv} on={f.periode === pv} label={t(`keu.period_${pv}`)} onPress={() => setF({ ...f, periode: pv })} />
              ))}
            </View>
            {f.periode === 'CUSTOM' ? (
              <View className="flex-row gap-2 mt-2">
                {(['from', 'to'] as const).map((k) => (
                  <Pressable key={k} onPress={() => setPick(k)} className="flex-1 flex-row items-center gap-2 bg-card border border-neutral-200 rounded-xl px-2.5 py-2">
                    <Text className="flex-1 text-xs font-semibold text-neutral-900" numberOfLines={1}>
                      {f[k] ? dayLabel(f[k]!, i18n.language) : k === 'from' ? t('keu.from') : t('keu.to')}
                    </Text>
                    <CalendarDays size={14} color={nc('#737373')} />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
          <View>
            <Label text={`${t('keu.amount')} (${d.mataUang})`} />
            <View className="flex-row gap-2">
              <TextInput value={f.min} onChangeText={(v) => setF({ ...f, min: v })} keyboardType="number-pad" placeholder={t('keu.min')} placeholderTextColor={nc('#A3A3A3')} className="flex-1 bg-card border border-neutral-200 rounded-xl px-3 py-2 text-xs text-neutral-900" />
              <TextInput value={f.max} onChangeText={(v) => setF({ ...f, max: v })} keyboardType="number-pad" placeholder={t('keu.max')} placeholderTextColor={nc('#A3A3A3')} className="flex-1 bg-card border border-neutral-200 rounded-xl px-3 py-2 text-xs text-neutral-900" />
            </View>
          </View>
          <View>
            <Label text={t('keu.sort')} />
            <View className="flex-row flex-wrap gap-1.5">
              {(['TERBARU', 'TERLAMA', 'NOMINAL'] as const).map((s) => (
                <Opt key={s} on={f.sort === s} label={t(`keu.sort_${s}`)} onPress={() => setF({ ...f, sort: s })} />
              ))}
            </View>
          </View>
        </ScrollView>
        <Button label={t('keu.apply')} onPress={() => onApply(f)} fullWidth size="lg" />
      </View>
      {pick ? (
        <DatePickerModal
          value={f[pick] ? new Date(`${f[pick]}T00:00:00`) : new Date()}
          maximumDate={new Date(new Date().getFullYear() + 5, 11, 31)}
          onChange={(nd) => {
            setF({ ...f, [pick]: ymdOf(nd) });
            setPick(null);
          }}
          onClose={() => setPick(null)}
        />
      ) : null}
    </Modal>
  );
}
