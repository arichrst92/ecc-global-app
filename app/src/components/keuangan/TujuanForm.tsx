/** Form buat / ubah tujuan menabung (lembar bawah). */
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CalendarDays, X } from 'lucide-react-native';

import { TextInput } from '@/components/ui/ThemedTextInput';
import { Button } from '@/components/ui/Button';
import { DatePickerModal } from '@/components/ui/DatePickerModal';
import { useToast } from '@/components/ui/Toast';
import { createTujuan, updateTujuan, type Tujuan } from '@/api/keuangan';
import { AmountField, KEU_ICONS, KeuSheet, dayLabel, decimalsOf, formatAmountInput, parseAmount, ymdOf } from '@/components/keuangan/KeuBits';
import { ApiError } from '@/types/api';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

const GOAL_ICONS = ['piggy-bank', 'graduation', 'home', 'car', 'plane', 'baby', 'heart-pulse', 'gift', 'church', 'phone', 'sparkles', 'tag'];

export function TujuanForm({ dompetId, cur, edit, onClose }: { dompetId: string; cur: string; edit?: Tujuan | null; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const [nama, setNama] = useState(edit?.nama ?? '');
  const [target, setTarget] = useState(edit ? formatAmountInput(String(edit.target).replace('.', ','), decimalsOf(cur)) : '');
  const [tenggat, setTenggat] = useState<string | null>(edit?.tenggat ?? null);
  const [ikon, setIkon] = useState(edit?.ikon ?? 'piggy-bank');
  const [pick, setPick] = useState(false);
  const n = parseAmount(target);
  const save = useMutation({
    mutationFn: () => {
      const body = { nama: nama.trim(), target: n!, tenggat, ikon };
      return edit ? updateTujuan(edit.id, body) : createTujuan(dompetId, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['keu'] });
      showToast(t('keu.saved'), 'success');
      onClose();
    },
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error'),
  });
  return (
    <KeuSheet title={edit ? t('keu.goal_edit') : t('keu.goal_add')} onClose={onClose}>
      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 6 }} keyboardShouldPersistTaps="handled">
        <View>
          <Text className="text-[11px] font-extrabold text-neutral-600 mb-1.5">{t('keu.goal_name')}</Text>
          <View className="flex-row items-center bg-neutral-50 border border-neutral-200 rounded-2xl px-3">
            <TextInput
              value={nama}
              onChangeText={setNama}
              maxLength={60}
              placeholder={t('keu.goal_name_ph')}
              placeholderTextColor={nc('#A3A3A3')}
              className="flex-1 py-3 text-[13px] font-semibold text-neutral-900"
            />
            <Text className="text-[10px] text-neutral-400">{nama.length}/60</Text>
          </View>
        </View>
        <View>
          <Text className="text-[11px] font-extrabold text-neutral-600 mb-1.5">{t('keu.goal_target')}</Text>
          <AmountField value={target} onChange={setTarget} cur={cur} />
        </View>
        <View>
          <Text className="text-[11px] font-extrabold text-neutral-600 mb-1.5">{t('keu.goal_deadline_label')}</Text>
          <View className="flex-row items-center gap-2">
            <Pressable onPress={() => setPick(true)} className="flex-1 flex-row items-center gap-2 bg-neutral-50 border border-neutral-200 rounded-2xl px-3 py-3">
              <Text className={`flex-1 text-[13px] ${tenggat ? 'font-bold text-neutral-900' : 'text-neutral-400'}`} numberOfLines={1}>
                {tenggat ? dayLabel(tenggat, i18n.language) : t('keu.optional')}
              </Text>
              <CalendarDays size={16} color={nc('#737373')} />
            </Pressable>
            {tenggat ? (
              <Pressable onPress={() => setTenggat(null)} className="w-10 h-10 rounded-full bg-neutral-100 items-center justify-center">
                <X size={15} color={nc('#525252')} />
              </Pressable>
            ) : null}
          </View>
        </View>
        <View>
          <Text className="text-[11px] font-extrabold text-neutral-600 mb-1.5">{t('keu.icon')}</Text>
          <View className="flex-row flex-wrap" style={{ rowGap: 8 }}>
            {GOAL_ICONS.map((k) => {
              const Icon = KEU_ICONS[k]!;
              const on = k === ikon;
              return (
                <View key={k} style={{ width: `${100 / 6}%`, alignItems: 'center' }}>
                  <Pressable onPress={() => setIkon(k)} {...gx(`w-10 h-10 rounded-xl items-center justify-center ${on ? 'bg-brand-500' : 'bg-neutral-100'}`)}>
                    <Icon size={17} color={on ? '#fff' : nc('#525252')} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
        <Button label={t('keu.save')} onPress={() => save.mutate()} loading={save.isPending} disabled={nama.trim().length < 2 || !n || n <= 0} fullWidth size="lg" />
      </ScrollView>
      {pick ? (
        <DatePickerModal
          value={tenggat ? new Date(`${tenggat}T00:00:00`) : new Date()}
          minimumDate={new Date()}
          maximumDate={new Date(new Date().getFullYear() + 30, 11, 31)}
          onChange={(nd) => {
            setTenggat(ymdOf(nd));
            setPick(false);
          }}
          onClose={() => setPick(false)}
        />
      ) : null}
    </KeuSheet>
  );
}
