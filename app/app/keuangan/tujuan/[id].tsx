/** Catatan Keuangan — detail tujuan menabung: progres, setor / ambil, riwayat. */
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Archive, ArrowDownToLine, ArrowUpFromLine, CalendarDays, Pencil, Trash2 } from 'lucide-react-native';

import { TextInput } from '@/components/ui/ThemedTextInput';
import { Button } from '@/components/ui/Button';
import { DatePickerModal } from '@/components/ui/DatePickerModal';
import { appAlert } from '@/components/ui/AppDialog';
import { useToast } from '@/components/ui/Toast';
import { deleteTujuan, getTujuan, setorTujuan, updateTujuan } from '@/api/keuangan';
import { AmountField, KeuHeader, KeuSheet, PrivacyNote, TxRow, dayLabel, parseAmount, ymdOf } from '@/components/keuangan/KeuBits';
import { GoalCard } from '@/components/keuangan/GoalCard';
import { TujuanForm } from '@/components/keuangan/TujuanForm';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

export default function TujuanDetail() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['keu', 'tujuan-detail', id], queryFn: () => getTujuan(id), enabled: !!id });
  const g = q.data;
  const [arah, setArah] = useState<'SETOR' | 'AMBIL' | null>(null);
  const [editing, setEditing] = useState(false);
  const onErr = (e: unknown) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error');
  const arsip = useMutation({
    mutationFn: () => updateTujuan(id, { arsip: !g?.arsip }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['keu'] }),
    onError: onErr,
  });
  const del = useMutation({
    mutationFn: () => deleteTujuan(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['keu'] });
      goBack(router);
    },
    onError: onErr,
  });

  return (
    <View className="flex-1 bg-neutral-50">
      <KeuHeader
        title={g?.nama ?? t('keu.goals')}
        sub={g ? `${g.dompet.nama} · ${g.mataUang}` : null}
        onBack={() => goBack(router)}
        right={
          g ? (
            <Pressable onPress={() => setEditing(true)} className="w-10 h-10 items-center justify-center" accessibilityLabel={t('keu.edit')}>
              <Pencil size={17} color={nc('#525252')} />
            </Pressable>
          ) : null
        }
      />
      {!g ? (
        <ActivityIndicator color="#F97316" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 28, gap: 10 }}>
          <GoalCard g={g} cur={g.mataUang} onPress={() => setEditing(true)} />
          {!g.arsip ? (
            <View className="flex-row gap-2">
              <Pressable onPress={() => setArah('SETOR')} {...gx('flex-1 h-12 rounded-2xl bg-brand-500 flex-row items-center justify-center gap-1.5')}>
                <ArrowDownToLine size={16} color="#fff" />
                <Text className="text-[13px] font-extrabold text-white">{t('keu.deposit')}</Text>
              </Pressable>
              <Pressable onPress={() => setArah('AMBIL')} className="flex-1 h-12 rounded-2xl bg-card border border-brand-200 flex-row items-center justify-center gap-1.5">
                <ArrowUpFromLine size={16} color={nc('#C2410C')} />
                <Text className="text-[13px] font-extrabold text-brand-700">{t('keu.withdraw')}</Text>
              </Pressable>
            </View>
          ) : null}
          <Text className="text-[11px] text-neutral-500 leading-4 px-1">{t('keu.goal_hint')}</Text>
          <View className="bg-card border border-neutral-100 rounded-2xl px-3 py-1">
            <Text className="text-[13px] font-extrabold text-neutral-900 pt-2">{t('keu.history')}</Text>
            {g.riwayat.length === 0 ? (
              <Text className="text-xs text-neutral-500 py-4 text-center">{t('keu.goal_no_history')}</Text>
            ) : (
              g.riwayat.map((x, i) => (
                <TxRow
                  key={x.id}
                  tx={{ ...x, tujuan: null }}
                  cur={g.mataUang}
                  first={i === 0}
                  showOleh={g.dompet.jenis === 'KELUARGA'}
                  onPress={() => router.push(`/keuangan/catat?dompet=${g.dompet.id}&tx=${x.id}` as never)}
                />
              ))
            )}
          </View>
          <View className="flex-row gap-2">
            <Pressable onPress={() => arsip.mutate()} className="flex-1 h-11 rounded-2xl bg-card border border-neutral-200 flex-row items-center justify-center gap-1.5">
              <Archive size={15} color={nc('#525252')} />
              <Text className="text-xs font-bold text-neutral-700">{g.arsip ? t('keu.unarchive') : t('keu.archive')}</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                appAlert(t('keu.goal_delete_title'), t('keu.goal_delete_body', { name: g.nama }), [
                  { text: t('common.cancel'), style: 'cancel' },
                  { text: t('keu.delete'), style: 'destructive', onPress: () => del.mutate() },
                ])
              }
              className="flex-1 h-11 rounded-2xl bg-card border border-red-200 flex-row items-center justify-center gap-1.5"
            >
              <Trash2 size={15} color="#DC2626" />
              <Text className="text-xs font-bold text-red-600">{t('keu.delete')}</Text>
            </Pressable>
          </View>
          <PrivacyNote />
        </ScrollView>
      )}
      {arah && g ? <SetorSheet id={g.id} arah={arah} cur={g.mataUang} onClose={() => setArah(null)} /> : null}
      {editing && g ? <TujuanForm dompetId={g.dompet.id} cur={g.mataUang} edit={g} onClose={() => setEditing(false)} /> : null}
    </View>
  );
}

function SetorSheet({ id, arah, cur, onClose }: { id: string; arah: 'SETOR' | 'AMBIL'; cur: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const [amount, setAmount] = useState('');
  const [tanggal, setTanggal] = useState(ymdOf(new Date()));
  const [catatan, setCatatan] = useState('');
  const [pick, setPick] = useState(false);
  const n = parseAmount(amount);
  const save = useMutation({
    mutationFn: () => setorTujuan(id, { arah, nominal: n!, tanggal, catatan: catatan.trim() || null }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['keu'] });
      showToast(arah === 'SETOR' ? t('keu.deposit_done') : t('keu.withdraw_done'), 'success');
      onClose();
    },
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error'),
  });
  return (
    <KeuSheet title={arah === 'SETOR' ? t('keu.deposit') : t('keu.withdraw')} onClose={onClose}>
      <View className="gap-3">
        <AmountField value={amount} onChange={setAmount} cur={cur} autoFocus />
        <Pressable onPress={() => setPick(true)} className="flex-row items-center gap-2.5 bg-neutral-50 border border-neutral-200 rounded-2xl px-3 py-3">
          <Text className="text-[11px] text-neutral-500 w-16">{t('keu.date')}</Text>
          <Text className="flex-1 text-[13px] font-bold text-neutral-900" numberOfLines={1}>
            {dayLabel(tanggal, i18n.language)}
          </Text>
          <CalendarDays size={16} color={nc('#737373')} />
        </Pressable>
        <TextInput
          value={catatan}
          onChangeText={setCatatan}
          maxLength={300}
          placeholder={t('keu.note_ph_short')}
          placeholderTextColor={nc('#A3A3A3')}
          className="bg-neutral-50 border border-neutral-200 rounded-2xl px-3 py-3 text-[13px] text-neutral-900"
        />
        <Text className="text-[11px] text-neutral-500 leading-4">{arah === 'SETOR' ? t('keu.deposit_hint') : t('keu.withdraw_hint')}</Text>
        <Button label={t('keu.save')} onPress={() => save.mutate()} loading={save.isPending} disabled={!n || n <= 0} fullWidth size="lg" />
      </View>
      {pick ? (
        <DatePickerModal
          value={new Date(`${tanggal}T00:00:00`)}
          onChange={(nd) => {
            setTanggal(ymdOf(nd));
            setPick(false);
          }}
          onClose={() => setPick(false)}
        />
      ) : null}
    </KeuSheet>
  );
}
