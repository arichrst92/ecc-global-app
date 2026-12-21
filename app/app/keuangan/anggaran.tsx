/** Catatan Keuangan — anggaran bulanan per kategori pengeluaran (?dompet=…). */
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react-native';

import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { getAnggaran, setAnggaran, type AnggaranItem } from '@/api/keuangan';
import {
  AmountField,
  KategoriIcon,
  KeuHeader,
  KeuSheet,
  PrivacyNote,
  ProgressBar,
  decimalsOf,
  fmtMoney,
  formatAmountInput,
  monthLabel,
  parseAmount,
  shiftYm,
  ymOfDate,
} from '@/components/keuangan/KeuBits';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { nc } from '@/theme/ThemeRoot';

export default function AnggaranScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { dompet: dompetId } = useLocalSearchParams<{ dompet: string }>();
  const [bulan, setBulan] = useState(ymOfDate(new Date()));
  const [edit, setEdit] = useState<AnggaranItem | null>(null);
  const q = useQuery({ queryKey: ['keu', 'anggaran', dompetId, bulan], queryFn: () => getAnggaran(dompetId, bulan), enabled: !!dompetId });
  const d = q.data;
  const cur = d?.mataUang ?? 'IDR';
  const withB = (d?.items ?? []).filter((i) => i.anggaran != null);
  const without = (d?.items ?? []).filter((i) => i.anggaran == null);

  return (
    <View className="flex-1 bg-neutral-50">
      <KeuHeader title={t('keu.budget')} sub={t('keu.budget_sub')} onBack={() => goBack(router)} />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 28, gap: 10 }}>
        <View className="flex-row items-center justify-between bg-card border border-neutral-100 rounded-2xl px-2 py-1.5">
          <Pressable onPress={() => setBulan(shiftYm(bulan, -1))} className="p-1.5">
            <ChevronLeft size={18} color={nc('#525252')} />
          </Pressable>
          <Text className="text-[13px] font-extrabold text-neutral-900">{monthLabel(bulan, i18n.language)}</Text>
          <Pressable onPress={() => setBulan(shiftYm(bulan, 1))} className="p-1.5">
            <ChevronRight size={18} color={nc('#525252')} />
          </Pressable>
        </View>
        {q.isPending ? (
          <ActivityIndicator color="#F97316" style={{ marginTop: 24 }} />
        ) : d ? (
          <>
            <View className="bg-card border border-neutral-100 rounded-2xl p-3.5">
              <Text className="text-[11px] text-neutral-500">{t('keu.budget_total')}</Text>
              <View className="flex-row items-end gap-2 mt-0.5">
                <Text className="text-xl font-extrabold text-neutral-900" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {fmtMoney(d.totalTerpakai, cur)}
                </Text>
                <Text className="text-xs text-neutral-500 mb-0.5" numberOfLines={1} style={{ flexShrink: 1 }}>
                  / {fmtMoney(d.totalAnggaran, cur)}
                </Text>
              </View>
              <View className="mt-2">
                <ProgressBar persen={d.persen ?? 0} height={10} />
              </View>
              <Text className="text-[11px] text-neutral-500 mt-1.5">
                {d.totalAnggaran ? t('keu.budget_left', { amount: fmtMoney(Math.max(0, d.totalAnggaran - d.totalTerpakai), cur), pct: d.persen ?? 0 }) : t('keu.budget_none')}
              </Text>
            </View>

            {withB.length ? (
              <View className="bg-card border border-neutral-100 rounded-2xl px-3 py-1">
                {withB.map((i, idx) => (
                  <Pressable key={i.kategori.id} onPress={() => setEdit(i)} className={`py-2.5 ${idx ? 'border-t border-neutral-100' : ''}`}>
                    <View className="flex-row items-center gap-2.5">
                      <KategoriIcon ikon={i.kategori.ikon} size={32} radius={10} />
                      <View className="flex-1">
                        <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                          {i.kategori.nama}
                        </Text>
                        <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                          {fmtMoney(i.terpakai, cur)} / {fmtMoney(i.anggaran!, cur)}
                        </Text>
                      </View>
                      <Text
                        className={`text-xs font-extrabold ${i.status === 'LEWAT' ? 'text-red-600' : i.status === 'HAMPIR' ? 'text-amber-600' : 'text-brand-700'}`}
                        style={{ flexShrink: 0 }}
                      >
                        {i.persen}%
                      </Text>
                    </View>
                    <View className="mt-2 ml-[42px]">
                      <ProgressBar persen={i.persen ?? 0} />
                      <Text className={`text-[10.5px] mt-1 ${i.status === 'LEWAT' ? 'text-red-600 font-bold' : 'text-neutral-500'}`} numberOfLines={1}>
                        {i.status === 'LEWAT'
                          ? t('keu.budget_over', { amount: fmtMoney(-(i.sisa ?? 0), cur) })
                          : t('keu.budget_remaining', { amount: fmtMoney(i.sisa ?? 0, cur) })}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {without.length ? (
              <>
                <Text className="text-xs font-extrabold text-neutral-600 mt-1 px-1">{t('keu.budget_add_for')}</Text>
                <View className="bg-card border border-neutral-100 rounded-2xl px-3 py-1">
                  {without.map((i, idx) => (
                    <Pressable key={i.kategori.id} onPress={() => setEdit(i)} className={`flex-row items-center gap-2.5 py-2.5 ${idx ? 'border-t border-neutral-100' : ''}`}>
                      <KategoriIcon ikon={i.kategori.ikon} size={30} radius={10} />
                      <View className="flex-1">
                        <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                          {i.kategori.nama}
                        </Text>
                        {i.terpakai ? (
                          <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                            {t('keu.spent_this_month', { amount: fmtMoney(i.terpakai, cur) })}
                          </Text>
                        ) : null}
                      </View>
                      <Plus size={16} color={nc('#C2410C')} />
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
            <Text className="text-[11px] text-neutral-500 leading-4 px-1">{t('keu.budget_hint')}</Text>
            <PrivacyNote />
          </>
        ) : q.isError ? (
          <Text className="text-sm text-red-600 text-center mt-6">{q.error instanceof ApiError ? q.error.message : t('error.generic')}</Text>
        ) : null}
      </ScrollView>
      {edit && d ? <BudgetSheet item={edit} dompetId={dompetId} cur={cur} onClose={() => setEdit(null)} /> : null}
    </View>
  );
}

function BudgetSheet({ item, dompetId, cur, onClose }: { item: AnggaranItem; dompetId: string; cur: string; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const [amount, setAmount] = useState(item.anggaran != null ? formatAmountInput(String(item.anggaran).replace('.', ','), decimalsOf(cur)) : '');
  const save = useMutation({
    mutationFn: (v: number | null) => setAnggaran(dompetId, item.kategori.id, v),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['keu'] });
      showToast(t('keu.saved'), 'success');
      onClose();
    },
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error'),
  });
  const n = parseAmount(amount);
  return (
    <KeuSheet title={t('keu.budget_for', { name: item.kategori.nama })} onClose={onClose}>
      <View className="flex-row items-center gap-2.5 mb-3">
        <KategoriIcon ikon={item.kategori.ikon} size={34} radius={11} />
        <Text className="flex-1 text-xs text-neutral-500" numberOfLines={2}>
          {t('keu.spent_this_month', { amount: fmtMoney(item.terpakai, cur) })}
        </Text>
        <Pencil size={14} color={nc('#A3A3A3')} />
      </View>
      <Text className="text-[11px] font-extrabold text-neutral-600 mb-1.5">{t('keu.budget_per_month')}</Text>
      <AmountField value={amount} onChange={setAmount} cur={cur} autoFocus />
      <View className="mt-4 gap-2">
        <Button label={t('keu.save')} onPress={() => save.mutate(n)} loading={save.isPending} disabled={!n || n <= 0} fullWidth size="lg" />
        {item.anggaran != null ? (
          <Pressable onPress={() => save.mutate(null)} className="h-11 items-center justify-center">
            <Text className="text-[13px] font-bold text-red-600">{t('keu.budget_remove')}</Text>
          </Pressable>
        ) : null}
      </View>
    </KeuSheet>
  );
}
