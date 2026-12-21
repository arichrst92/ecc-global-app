/** Catatan Keuangan — transaksi berulang (?dompet=…). Dibuat otomatis oleh server sesuai jadwal. */
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Plus, Repeat } from 'lucide-react-native';

import { TextInput } from '@/components/ui/ThemedTextInput';
import { Button } from '@/components/ui/Button';
import { DatePickerModal } from '@/components/ui/DatePickerModal';
import { appAlert } from '@/components/ui/AppDialog';
import { useToast } from '@/components/ui/Toast';
import { createBerulang, deleteBerulang, getDompet, listBerulang, updateBerulang, type Berulang, type Frekuensi, type JenisTx } from '@/api/keuangan';
import {
  AmountField,
  KategoriIcon,
  KeuHeader,
  KeuSheet,
  KeuTabs,
  PrivacyNote,
  dayLabel,
  decimalsOf,
  fmtMoney,
  formatAmountInput,
  parseAmount,
  ymdOf,
} from '@/components/keuangan/KeuBits';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

export default function BerulangScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const { dompet: dompetId } = useLocalSearchParams<{ dompet: string }>();
  const dq = useQuery({ queryKey: ['keu', 'dompet', dompetId], queryFn: () => getDompet(dompetId), enabled: !!dompetId });
  const q = useQuery({ queryKey: ['keu', 'berulang', dompetId], queryFn: () => listBerulang(dompetId), enabled: !!dompetId });
  const [form, setForm] = useState<{ edit: Berulang | null } | null>(null);
  const cur = dq.data?.mataUang ?? 'IDR';
  const toggle = useMutation({
    mutationFn: (b: Berulang) => updateBerulang(b.id, { aktif: !b.aktif }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['keu', 'berulang', dompetId] }),
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error'),
  });

  return (
    <View className="flex-1 bg-neutral-50">
      <KeuHeader title={t('keu.recurring')} sub={dq.data?.nama} onBack={() => goBack(router)} />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 28, gap: 10 }}>
        <Text className="text-[11.5px] text-neutral-500 leading-4 px-1">{t('keu.recurring_hint')}</Text>
        {q.isPending ? (
          <ActivityIndicator color="#F97316" style={{ marginTop: 24 }} />
        ) : (q.data ?? []).length === 0 ? (
          <View className="bg-card border border-neutral-100 rounded-2xl p-5 items-center">
            <View {...gx('w-11 h-11 rounded-2xl bg-brand-500 items-center justify-center')}>
              <Repeat size={20} color="#fff" />
            </View>
            <Text className="text-xs text-neutral-500 text-center mt-2.5">{t('keu.recurring_empty')}</Text>
          </View>
        ) : (
          <View className="bg-card border border-neutral-100 rounded-2xl px-3 py-1">
            {(q.data ?? []).map((b, i) => (
              <Pressable key={b.id} onPress={() => setForm({ edit: b })} className={`flex-row items-center gap-2.5 py-2.5 ${i ? 'border-t border-neutral-100' : ''}`} style={b.aktif ? undefined : { opacity: 0.55 }}>
                <KategoriIcon ikon={b.kategori.ikon} size={34} radius={11} />
                <View className="flex-1">
                  <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                    {b.catatan || b.kategori.nama}
                  </Text>
                  <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                    {t(`keu.freq_${b.frekuensi}`)} · {b.aktif ? t('keu.next_on', { date: dayLabel(b.berikutnya, i18n.language) }) : t('keu.paused')}
                  </Text>
                  <Text className={`text-[12px] font-extrabold mt-0.5 ${b.jenis === 'MASUK' ? 'text-emerald-700' : 'text-red-700'}`} numberOfLines={1}>
                    {fmtMoney(b.jenis === 'MASUK' ? b.nominal : -b.nominal, cur, { sign: true })}
                  </Text>
                </View>
                <Switch value={b.aktif} onValueChange={() => toggle.mutate(b)} trackColor={{ true: '#F97316', false: nc('#D4D4D4') }} thumbColor="#fff" />
              </Pressable>
            ))}
          </View>
        )}
        <Pressable onPress={() => setForm({ edit: null })} className="flex-row items-center justify-center gap-2 h-12 rounded-2xl bg-card border border-brand-200">
          <Plus size={16} color={nc('#C2410C')} />
          <Text className="text-[13px] font-bold text-brand-700">{t('keu.recurring_add')}</Text>
        </Pressable>
        <PrivacyNote />
      </ScrollView>
      {form && dq.data ? <BerulangForm d={dq.data} edit={form.edit} cur={cur} onClose={() => setForm(null)} /> : null}
    </View>
  );
}

function BerulangForm({
  d,
  edit,
  cur,
  onClose,
}: {
  d: NonNullable<Awaited<ReturnType<typeof getDompet>>>;
  edit: Berulang | null;
  cur: string;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const [jenis, setJenis] = useState<JenisTx>(edit?.jenis ?? 'KELUAR');
  const [kategoriId, setKategoriId] = useState<string | null>(edit?.kategori.id ?? null);
  const [amount, setAmount] = useState(edit ? formatAmountInput(String(edit.nominal).replace('.', ','), decimalsOf(cur)) : '');
  const [frek, setFrek] = useState<Frekuensi>(edit?.frekuensi ?? 'BULANAN');
  const [mulai, setMulai] = useState(edit?.mulai ?? ymdOf(new Date()));
  const [catatan, setCatatan] = useState(edit?.catatan ?? '');
  const [pick, setPick] = useState(false);
  const kats = d.kategori.filter((k) => k.jenis === jenis && (!k.isHidden || k.id === kategoriId));
  const n = parseAmount(amount);
  const onErr = (e: unknown) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error');
  const done = () => {
    void qc.invalidateQueries({ queryKey: ['keu'] });
    onClose();
  };
  const save = useMutation({
    mutationFn: () => {
      const body = { kategoriId: kategoriId!, nominal: n!, catatan: catatan.trim() || null, frekuensi: frek, mulai };
      return edit ? updateBerulang(edit.id, body) : createBerulang(d.id, body);
    },
    onSuccess: () => {
      showToast(t('keu.saved'), 'success');
      done();
    },
    onError: onErr,
  });
  const del = useMutation({ mutationFn: () => deleteBerulang(edit!.id), onSuccess: done, onError: onErr });

  return (
    <KeuSheet title={edit ? t('keu.recurring_edit') : t('keu.recurring_add')} onClose={onClose}>
      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 6 }} keyboardShouldPersistTaps="handled">
        <KeuTabs
          value={jenis}
          onChange={(v) => {
            setJenis(v);
            setKategoriId(null);
          }}
          options={[
            { value: 'KELUAR', label: t('keu.expense') },
            { value: 'MASUK', label: t('keu.income') },
          ]}
        />
        <AmountField value={amount} onChange={setAmount} cur={cur} />
        <View>
          <Text className="text-[11px] font-extrabold text-neutral-600 mb-1.5">{t('keu.category')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {kats.map((k) => {
              const on = k.id === kategoriId;
              return (
                <Pressable key={k.id} onPress={() => setKategoriId(k.id)} {...gx(`flex-row items-center gap-1.5 px-3 py-1.5 rounded-full border ${on ? 'bg-brand-500 border-transparent' : 'bg-card border-neutral-200'}`, { maxWidth: 170 })}>
                  <Text className={`text-[11px] font-bold ${on ? 'text-white' : 'text-neutral-600'}`} numberOfLines={1}>
                    {k.nama}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
        <View>
          <Text className="text-[11px] font-extrabold text-neutral-600 mb-1.5">{t('keu.frequency')}</Text>
          <KeuTabs
            value={frek}
            onChange={setFrek}
            options={[
              { value: 'MINGGUAN', label: t('keu.freq_MINGGUAN') },
              { value: 'BULANAN', label: t('keu.freq_BULANAN') },
              { value: 'TAHUNAN', label: t('keu.freq_TAHUNAN') },
            ]}
          />
        </View>
        <Pressable onPress={() => setPick(true)} className="flex-row items-center gap-2.5 bg-neutral-50 border border-neutral-200 rounded-2xl px-3 py-3">
          <Text className="text-[11px] text-neutral-500 w-20">{t('keu.start_date')}</Text>
          <Text className="flex-1 text-[13px] font-bold text-neutral-900" numberOfLines={1}>
            {dayLabel(mulai, i18n.language)}
          </Text>
          <CalendarDays size={16} color={nc('#737373')} />
        </Pressable>
        <TextInput
          value={catatan}
          onChangeText={setCatatan}
          maxLength={300}
          placeholder={t('keu.recurring_note_ph')}
          placeholderTextColor={nc('#A3A3A3')}
          className="bg-neutral-50 border border-neutral-200 rounded-2xl px-3 py-3 text-[13px] text-neutral-900"
        />
        <Text className="text-[11px] text-neutral-500 leading-4">{t('keu.recurring_form_hint')}</Text>
        <Button label={t('keu.save')} onPress={() => save.mutate()} loading={save.isPending} disabled={!kategoriId || !n || n <= 0} fullWidth size="lg" />
        {edit ? (
          <Pressable
            onPress={() =>
              appAlert(t('keu.recurring_delete_title'), t('keu.recurring_delete_body'), [
                { text: t('common.cancel'), style: 'cancel' },
                { text: t('keu.delete'), style: 'destructive', onPress: () => del.mutate() },
              ])
            }
            className="h-10 items-center justify-center"
          >
            <Text className="text-[13px] font-bold text-red-600">{t('keu.recurring_delete')}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {pick ? (
        <DatePickerModal
          value={new Date(`${mulai}T00:00:00`)}
          maximumDate={new Date(new Date().getFullYear() + 5, 11, 31)}
          onChange={(nd) => {
            setMulai(ymdOf(nd));
            setPick(false);
          }}
          onClose={() => setPick(false)}
        />
      ) : null}
    </KeuSheet>
  );
}
