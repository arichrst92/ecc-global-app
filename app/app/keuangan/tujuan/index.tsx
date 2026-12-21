/** Catatan Keuangan — tujuan menabung (?dompet=…). */
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { PiggyBank, Plus } from 'lucide-react-native';

import { getDompet, listTujuan } from '@/api/keuangan';
import { KeuHeader, PrivacyNote } from '@/components/keuangan/KeuBits';
import { GoalCard } from '@/components/keuangan/GoalCard';
import { TujuanForm } from '@/components/keuangan/TujuanForm';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

export default function TujuanScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { dompet: dompetId } = useLocalSearchParams<{ dompet: string }>();
  const dq = useQuery({ queryKey: ['keu', 'dompet', dompetId], queryFn: () => getDompet(dompetId), enabled: !!dompetId });
  const q = useQuery({ queryKey: ['keu', 'tujuan', dompetId], queryFn: () => listTujuan(dompetId), enabled: !!dompetId });
  const [adding, setAdding] = useState(false);
  const [showArsip, setShowArsip] = useState(false);
  const cur = dq.data?.mataUang ?? 'IDR';
  const aktif = (q.data ?? []).filter((x) => !x.arsip);
  const arsip = (q.data ?? []).filter((x) => x.arsip);

  return (
    <View className="flex-1 bg-neutral-50">
      <KeuHeader title={t('keu.goals')} sub={dq.data?.nama} onBack={() => goBack(router)} />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 28, gap: 10 }}>
        {q.isPending ? (
          <ActivityIndicator color="#F97316" style={{ marginTop: 24 }} />
        ) : aktif.length === 0 ? (
          <View className="bg-card border border-neutral-100 rounded-2xl p-5 items-center">
            <View {...gx('w-12 h-12 rounded-2xl bg-brand-500 items-center justify-center')}>
              <PiggyBank size={22} color="#fff" />
            </View>
            <Text className="text-[13px] font-extrabold text-neutral-900 mt-2.5">{t('keu.goals_empty_title')}</Text>
            <Text className="text-xs text-neutral-500 text-center mt-1 leading-4">{t('keu.goals_empty_body')}</Text>
          </View>
        ) : (
          aktif.map((g) => <GoalCard key={g.id} g={g} cur={cur} onPress={() => router.push(`/keuangan/tujuan/${g.id}` as never)} />)
        )}
        <Pressable onPress={() => setAdding(true)} className="flex-row items-center justify-center gap-2 h-12 rounded-2xl bg-card border border-brand-200">
          <Plus size={16} color={nc('#C2410C')} />
          <Text className="text-[13px] font-bold text-brand-700">{t('keu.goal_add')}</Text>
        </Pressable>
        {arsip.length ? (
          <Pressable onPress={() => setShowArsip(!showArsip)} className="py-1.5">
            <Text className="text-xs font-bold text-neutral-500 text-center">{showArsip ? t('keu.hide_archive') : t('keu.show_archive', { count: arsip.length })}</Text>
          </Pressable>
        ) : null}
        {showArsip ? arsip.map((g) => <GoalCard key={g.id} g={g} cur={cur} onPress={() => router.push(`/keuangan/tujuan/${g.id}` as never)} />) : null}
        <PrivacyNote />
      </ScrollView>
      {adding && dq.data ? <TujuanForm dompetId={dq.data.id} cur={cur} onClose={() => setAdding(false)} /> : null}
    </View>
  );
}

