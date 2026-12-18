/** Kartu tujuan menabung: progres, sisa, tenggat & saran per bulan. */
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CircleCheck } from 'lucide-react-native';

import type { Tujuan } from '@/api/keuangan';
import { KategoriIcon, ProgressBar, dayLabel, fmtMoney } from '@/components/keuangan/KeuBits';

export function GoalCard({ g, cur, onPress }: { g: Tujuan; cur: string; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  return (
    <Pressable onPress={onPress} className="bg-card border border-neutral-100 rounded-2xl p-3" style={g.arsip ? { opacity: 0.6 } : undefined}>
      <View className="flex-row items-center gap-2.5">
        <KategoriIcon ikon={g.ikon} size={38} radius={12} />
        <View className="flex-1">
          <Text className="text-[13.5px] font-extrabold text-neutral-900" numberOfLines={1}>
            {g.nama}
          </Text>
          <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
            {fmtMoney(g.terkumpul, cur)} / {fmtMoney(g.target, cur)}
          </Text>
        </View>
        {g.tercapai ? (
          <View className="flex-row items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50" style={{ flexShrink: 0 }}>
            <CircleCheck size={12} color="#047857" />
            <Text className="text-[10px] font-extrabold text-emerald-700">{t('keu.reached')}</Text>
          </View>
        ) : (
          <Text className="text-sm font-extrabold text-brand-700" style={{ flexShrink: 0 }}>
            {Math.min(g.persen, 100)}%
          </Text>
        )}
      </View>
      <View className="mt-2.5">
        <ProgressBar persen={g.persen} tone={g.tercapai ? 'ok' : 'brand'} />
      </View>
      <Text className={`text-[11px] mt-1.5 ${g.lewatTenggat ? 'text-red-600 font-bold' : 'text-neutral-500'}`} numberOfLines={2}>
        {g.tercapai
          ? t('keu.goal_reached_note')
          : [
              t('keu.goal_left', { amount: fmtMoney(g.sisa, cur) }),
              g.tenggat ? t('keu.goal_deadline', { date: dayLabel(g.tenggat, i18n.language) }) : null,
              g.perBulan && !g.lewatTenggat ? t('keu.goal_per_month', { amount: fmtMoney(g.perBulan, cur) }) : null,
              g.lewatTenggat ? t('keu.goal_overdue') : null,
            ]
              .filter(Boolean)
              .join(' · ')}
      </Text>
    </Pressable>
  );
}
