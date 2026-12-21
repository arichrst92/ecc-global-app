/** Catatan Keuangan — catat / ubah transaksi (?dompet=…&tx=… untuk ubah). */
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Switch, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowDownLeft, ArrowUpRight, CalendarDays, Check, Plus, Trash2 } from 'lucide-react-native';

import { TextInput } from '@/components/ui/ThemedTextInput';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { Button } from '@/components/ui/Button';
import { DatePickerModal } from '@/components/ui/DatePickerModal';
import { appAlert } from '@/components/ui/AppDialog';
import { useToast } from '@/components/ui/Toast';
import { createBerulang, createTransaksi, deleteTransaksi, getDompet, getTransaksi, listTujuan, updateTransaksi, type Frekuensi, type JenisTx } from '@/api/keuangan';
import {
  KategoriIcon,
  KeuHeader,
  KeuTabs,
  dayLabel,
  decimalsOf,
  formatAmountInput,
  parseAmount,
  symbolOf,
  ymdOf,
} from '@/components/keuangan/KeuBits';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

export default function CatatTransaksi() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const p = useLocalSearchParams<{ dompet: string; tx?: string; jenis?: string; tujuan?: string }>();
  const editing = !!p.tx;

  const dq = useQuery({ queryKey: ['keu', 'dompet', p.dompet], queryFn: () => getDompet(p.dompet), enabled: !!p.dompet });
  const txq = useQuery({ queryKey: ['keu', 'txone', p.tx], queryFn: () => getTransaksi(p.tx!), enabled: editing });

  const [jenis, setJenis] = useState<JenisTx>(p.jenis === 'MASUK' ? 'MASUK' : 'KELUAR');
  const [amount, setAmount] = useState('');
  // Kolom nominal mengikuti panjang angka; angka panjang dikecilkan supaya tetap muat.
  const { width: winW } = useWindowDimensions();
  const [amountW, setAmountW] = useState(0);
  const amountFont = amount.length > 16 ? 22 : amount.length > 12 ? 26 : 32;
  const [kategoriId, setKategoriId] = useState<string | null>(null);
  const [tanggal, setTanggal] = useState(ymdOf(new Date()));
  const [catatan, setCatatan] = useState('');
  const [dateOpen, setDateOpen] = useState(false);
  const [loaded, setLoaded] = useState(!editing);
  const [tujuanId, setTujuanId] = useState<string | null>(p.tujuan ?? null);
  const [ulangi, setUlangi] = useState(false);
  const [frek, setFrek] = useState<Frekuensi>('BULANAN');
  const tq = useQuery({ queryKey: ['keu', 'tujuan', p.dompet], queryFn: () => listTujuan(p.dompet), enabled: !!p.dompet });
  const tujuanList = (tq.data ?? []).filter((g) => !g.arsip || g.id === tujuanId);

  const d = dq.data;
  const cur = d?.mataUang ?? 'IDR';
  const dec = decimalsOf(cur);

  useEffect(() => {
    const x = txq.data;
    if (!x || loaded) return;
    setJenis(x.jenis);
    setAmount(formatAmountInput(String(x.nominal).replace('.', ','), dec));
    setKategoriId(x.kategori.id);
    setTanggal(x.tanggal);
    setCatatan(x.catatan ?? '');
    setTujuanId(x.tujuan?.id ?? null);
    setLoaded(true);
  }, [txq.data, loaded, dec]);

  const kategori = useMemo(
    () => (d?.kategori ?? []).filter((k) => k.jenis === jenis && (!k.isHidden || k.id === kategoriId)),
    [d, jenis, kategoriId],
  );
  // Ganti jenis → kategori lama tidak berlaku.
  useEffect(() => {
    if (kategoriId && d && !d.kategori.some((k) => k.id === kategoriId && k.jenis === jenis)) setKategoriId(null);
  }, [jenis]); // eslint-disable-line react-hooks/exhaustive-deps

  const nominal = parseAmount(amount);
  const valid = !!kategoriId && nominal != null && nominal > 0;

  const done = () => {
    void qc.invalidateQueries({ queryKey: ['keu'] });
    goBack(router);
  };
  const save = useMutation({
    mutationFn: async () => {
      const body = { kategoriId: kategoriId!, nominal: nominal!, tanggal, catatan: catatan.trim() || null, tujuanId };
      if (editing) return updateTransaksi(p.tx!, body);
      const tx = await createTransaksi(p.dompet, body);
      // "Ulangi otomatis": transaksi ini = kejadian pertama; berikutnya dibuat server sesuai jadwal.
      if (ulangi) {
        await createBerulang(p.dompet, { kategoriId: kategoriId!, nominal: nominal!, catatan: catatan.trim() || null, frekuensi: frek, mulai: tanggal, sudahDicatat: true });
      }
      return tx;
    },
    onSuccess: () => {
      showToast(editing ? t('keu.tx_saved') : t('keu.tx_added'), 'success');
      done();
    },
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error'),
  });
  const del = useMutation({
    mutationFn: () => deleteTransaksi(p.tx!),
    onSuccess: () => {
      showToast(t('keu.tx_deleted'), 'success');
      done();
    },
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error'),
  });

  const ready = d && loaded;
  return (
    <View className="flex-1 bg-neutral-50">
      <KeuHeader
        title={editing ? t('keu.edit_tx') : t('keu.add_tx')}
        sub={d?.nama}
        onBack={() => goBack(router)}
        right={
          editing ? (
            <Pressable
              onPress={() =>
                appAlert(t('keu.delete_tx_title'), t('keu.delete_tx_body'), [
                  { text: t('common.cancel'), style: 'cancel' },
                  { text: t('keu.delete'), style: 'destructive', onPress: () => del.mutate() },
                ])
              }
              className="w-10 h-10 items-center justify-center"
              accessibilityLabel={t('keu.delete')}
            >
              <Trash2 size={19} color="#DC2626" />
            </Pressable>
          ) : null
        }
      />
      {!ready ? (
        <ActivityIndicator color="#F97316" style={{ marginTop: 40 }} />
      ) : (
        <KeyboardSafeView className="flex-1">
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 14 }} keyboardShouldPersistTaps="handled">
            <KeuTabs
              value={jenis}
              onChange={setJenis}
              options={[
                { value: 'KELUAR', label: t('keu.expense'), icon: <ArrowUpRight size={13} color={jenis === 'KELUAR' ? '#fff' : nc('#737373')} /> },
                { value: 'MASUK', label: t('keu.income'), icon: <ArrowDownLeft size={13} color={jenis === 'MASUK' ? '#fff' : nc('#737373')} /> },
              ]}
            />
            <View className="items-center">
              <View className="px-2.5 py-0.5 rounded-full bg-brand-50 border border-brand-200">
                <Text className="text-[11px] font-bold text-brand-700">{cur}</Text>
              </View>
              <View className="flex-row items-center justify-center mt-1.5 px-4 self-stretch" style={{ minHeight: 60 }}>
                {/* Pengukur lebar angka (tak terlihat): kolom input mengikuti panjang angka — tanpa ini
                    lebarnya tetap (min 80) sehingga di Android angka terpotong / bergeser setengah. */}
                <Text
                  className="font-extrabold"
                  style={{ position: 'absolute', opacity: 0, fontSize: amountFont, includeFontPadding: false }}
                  numberOfLines={1}
                  onLayout={(e) => setAmountW(Math.ceil(e.nativeEvent.layout.width))}
                  accessible={false}
                >
                  {amount || '0'}
                </Text>
                {/* Simbol sama besar dengan angka (dulu 75%) — sejajar & tidak terpotong di iPhone. */}
                <Text className="font-extrabold text-neutral-400 mr-1.5" style={{ fontSize: amountFont, lineHeight: Math.round(amountFont * 1.3), includeFontPadding: false }}>
                  {symbolOf(cur)}
                </Text>
                <TextInput
                  value={amount}
                  onChangeText={(v) => setAmount(formatAmountInput(v, dec))}
                  keyboardType={dec ? 'decimal-pad' : 'number-pad'}
                  placeholder="0"
                  placeholderTextColor={nc('#D4D4D4')}
                  autoFocus={!editing}
                  maxLength={22}
                  className="font-extrabold text-neutral-900"
                  // iPhone: tinggi kolom harus ≥ tinggi baris huruf besar, kalau tidak angka / placeholder "0"
                  // terpotong setengah. Tinggi = 1,3 × ukuran huruf (sama dengan simbol mata uang), tanpa
                  // lineHeight di TextInput (iOS menggeser teks bila lineHeight diisi).
                  style={{
                    fontSize: amountFont,
                    height: Math.round(amountFont * 1.3) + (Platform.OS === 'ios' ? 6 : 0),
                    paddingVertical: Platform.OS === 'ios' ? 3 : 0,
                    paddingHorizontal: 0,
                    textAlignVertical: 'center',
                    includeFontPadding: false,
                    // lebar = lebar angka + ruang kursor; dibatasi lebar layar
                    width: Math.min(Math.max(amountW + 16, 48), winW - 120),
                  }}
                />
              </View>
            </View>

            <View>
              <View className="flex-row justify-between mb-2">
                <Text className="text-xs font-extrabold text-neutral-600">{t('keu.category')}</Text>
                <Pressable onPress={() => router.push(`/keuangan/kategori?dompet=${p.dompet}&jenis=${jenis}` as never)}>
                  <Text className="text-xs font-bold text-brand-700">{t('keu.manage')}</Text>
                </Pressable>
              </View>
              <View className="flex-row flex-wrap" style={{ rowGap: 12 }}>
                {kategori.map((k) => {
                  const on = k.id === kategoriId;
                  return (
                    <Pressable key={k.id} onPress={() => setKategoriId(k.id)} className="items-center" style={{ width: '25%', paddingHorizontal: 3 }}>
                      <View style={on ? { borderRadius: 16, borderWidth: 2, borderColor: '#F97316', padding: 2 } : { padding: 4 }}>
                        <KategoriIcon ikon={k.ikon} size={40} radius={13} />
                        {on ? (
                          <View className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-card items-center justify-center" style={{ elevation: 2 }}>
                            <Check size={10} color="#EA580C" strokeWidth={3} />
                          </View>
                        ) : null}
                      </View>
                      <Text className={`text-[10.5px] text-center mt-1 leading-[13px] ${on ? 'font-extrabold text-brand-700' : 'text-neutral-600'}`} numberOfLines={2}>
                        {k.nama}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  onPress={() => router.push(`/keuangan/kategori?dompet=${p.dompet}&jenis=${jenis}&add=1` as never)}
                  className="items-center"
                  style={{ width: '25%', paddingHorizontal: 3 }}
                >
                  <View className="w-10 h-10 rounded-[13px] border-[1.5px] border-dashed border-brand-300 bg-card items-center justify-center" style={{ margin: 4 }}>
                    <Plus size={18} color="#EA580C" />
                  </View>
                  <Text className="text-[10.5px] text-center mt-1 text-brand-700 font-semibold" numberOfLines={2}>
                    {t('keu.add_category')}
                  </Text>
                </Pressable>
              </View>
            </View>

            <Pressable onPress={() => setDateOpen(true)} className="flex-row items-center gap-2.5 bg-card border border-neutral-200 rounded-2xl px-3 py-3">
              <Text className="text-[11px] text-neutral-500 w-16">{t('keu.date')}</Text>
              <Text className="flex-1 text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                {dayLabel(tanggal, i18n.language)}
              </Text>
              <CalendarDays size={16} color={nc('#737373')} />
            </Pressable>
            <View className="flex-row items-start gap-2.5 bg-card border border-neutral-200 rounded-2xl px-3 py-1.5">
              <Text className="text-[11px] text-neutral-500 w-16 pt-2.5">{t('keu.note')}</Text>
              <TextInput
                value={catatan}
                onChangeText={setCatatan}
                maxLength={300}
                multiline
                placeholder={t('keu.note_ph')}
                placeholderTextColor={nc('#A3A3A3')}
                className="flex-1 text-[13px] text-neutral-900 py-2"
                style={{ maxHeight: 96 }}
              />
            </View>

            {tujuanList.length ? (
              <View>
                <Text className="text-xs font-extrabold text-neutral-600 mb-1.5">{t('keu.for_goal')}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {[{ id: null as string | null, nama: t('keu.no_goal') }, ...tujuanList.map((g) => ({ id: g.id as string | null, nama: g.nama }))].map((g) => {
                    const on = tujuanId === g.id;
                    return (
                      <Pressable
                        key={g.id ?? 'none'}
                        onPress={() => setTujuanId(g.id)}
                        {...gx(`px-3 py-1.5 rounded-full border ${on ? 'bg-brand-500 border-transparent' : 'bg-card border-neutral-200'}`, { maxWidth: 180 })}
                      >
                        <Text className={`text-[11px] font-bold ${on ? 'text-white' : 'text-neutral-600'}`} numberOfLines={1}>
                          {g.nama}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {!editing ? (
              <View className="bg-card border border-neutral-200 rounded-2xl px-3 py-2.5 gap-2">
                <View className="flex-row items-center gap-2">
                  <View className="flex-1">
                    <Text className="text-[13px] font-bold text-neutral-900">{t('keu.repeat_auto')}</Text>
                    <Text className="text-[11px] text-neutral-500" numberOfLines={2}>
                      {t('keu.repeat_auto_hint')}
                    </Text>
                  </View>
                  <Switch value={ulangi} onValueChange={setUlangi} trackColor={{ true: '#F97316', false: nc('#D4D4D4') }} thumbColor="#fff" />
                </View>
                {ulangi ? (
                  <KeuTabs
                    value={frek}
                    onChange={setFrek}
                    options={[
                      { value: 'MINGGUAN', label: t('keu.freq_MINGGUAN') },
                      { value: 'BULANAN', label: t('keu.freq_BULANAN') },
                      { value: 'TAHUNAN', label: t('keu.freq_TAHUNAN') },
                    ]}
                  />
                ) : null}
              </View>
            ) : null}

            <View className="flex-row items-center gap-1.5 px-1">
              <View {...gx('w-1.5 h-1.5 rounded-full bg-brand-500')} />
              <Text className="flex-1 text-[11px] text-neutral-500" numberOfLines={2}>
                {t('keu.private_short')}
              </Text>
            </View>

            <Button label={t('keu.save')} onPress={() => save.mutate()} loading={save.isPending} disabled={!valid} fullWidth size="lg" />
          </ScrollView>
        </KeyboardSafeView>
      )}
      {dateOpen ? (
        <DatePickerModal
          value={new Date(`${tanggal}T00:00:00`)}
          maximumDate={new Date(new Date().getFullYear() + 5, 11, 31)}
          onChange={(nd) => {
            setTanggal(ymdOf(nd));
            setDateOpen(false);
          }}
          onClose={() => setDateOpen(false)}
        />
      ) : null}
    </View>
  );
}
