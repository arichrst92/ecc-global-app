/**
 * Kabar Jemaat (2.5.2) — Profil → Keluarga → Kabarkan ke gereja.
 * Tab "Kabar saya" + "Untuk saya dampingi" (pastor zona / PIC zona / pemimpin homecell
 * / diteruskan admin). Kabar homecell untuk anggota tampil di halaman Homecell.
 */
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Lock, Plus } from 'lucide-react-native';

import { Button } from '@/components/ui/Button';
import { KABAR_KEY, KabarRow } from '@/components/kabar/KabarBits';
import { listKabar } from '@/api/kabar';
import { goBack } from '@/utils/nav';
import { nc } from '@/theme/ThemeRoot';
import { PullRefreshControl } from '@/components/ui/PullRefreshControl';
import { ElsEmptyIcon } from '@/components/ui/ElsEmptyIcon';

type Tab = 'mine' | 'untuk';

export default function KabarScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'untuk' ? 'untuk' : 'mine');
  const q = useQuery({ queryKey: [...KABAR_KEY, 'list'], queryFn: listKabar });
  const untuk = q.data?.untukSaya ?? [];
  const showUntuk = untuk.length > 0;
  const active: Tab = showUntuk ? tab : 'mine';
  const rows = active === 'mine' ? (q.data?.milikSaya ?? []) : untuk;
  const openUntuk = untuk.filter((k) => k.status !== 'DITUTUP').length;

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2 flex-row items-center gap-2">
          <Pressable onPress={() => goBack(router)} className="w-10 h-10 items-center justify-center">
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          <View className="flex-1">
            <Text className="text-base font-bold text-neutral-900">{t('kabar.title')}</Text>
            <Text className="text-xs text-neutral-500" numberOfLines={1}>
              {t('kabar.subtitle')}
            </Text>
          </View>
          <Pressable onPress={() => router.push('/kabar/baru' as never)} className="w-10 h-10 items-center justify-center" hitSlop={8}>
            <Plus size={22} color="#EA580C" />
          </Pressable>
        </View>
        {showUntuk ? (
          <View className="flex-row">
            {(['mine', 'untuk'] as const).map((k) => {
              const on = active === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => setTab(k)}
                  className={`flex-1 py-2.5 items-center flex-row justify-center gap-1.5 border-b-2 ${on ? 'border-brand-500' : 'border-transparent'}`}
                >
                  <Text className={`text-sm font-semibold flex-shrink ${on ? 'text-brand-600' : 'text-neutral-500'}`} numberOfLines={1}>
                    {k === 'mine' ? t('kabar.tab_mine') : t('kabar.tab_untuk')}
                  </Text>
                  {k === 'untuk' && openUntuk > 0 ? (
                    <View className="bg-red-500 rounded-full px-1.5 min-w-[18px] items-center">
                      <Text className="text-[10px] font-bold text-white">{openUntuk}</Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </SafeAreaView>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, gap: 8 }}
        refreshControl={<PullRefreshControl onRefresh={() => q.refetch()} tintColor="#F97316" />}
      >
        {q.isPending ? (
          <View className="items-center py-16">
            <ActivityIndicator color="#F97316" />
          </View>
        ) : rows.length === 0 ? (
          <View className="items-center py-12 px-6">
            <ElsEmptyIcon />
            <Text className="text-sm font-semibold text-neutral-800 mt-3 text-center">{t('kabar.empty_title')}</Text>
            <Text className="text-xs text-neutral-500 mt-1 text-center">{t('kabar.empty_body')}</Text>
            <View className="mt-4 self-stretch">
              <Button label={t('kabar.send_btn')} onPress={() => router.push('/kabar/baru' as never)} fullWidth />
            </View>
          </View>
        ) : (
          rows.map((k) => <KabarRow key={k.id} k={k} showPelapor={active === 'untuk'} />)
        )}
        <View className="flex-row items-start gap-2 mt-3 px-1">
          <Lock size={13} color={nc('#737373')} />
          <Text className="flex-1 text-[11px] text-neutral-500 leading-4">{t('kabar.privacy_note')}</Text>
        </View>
      </ScrollView>
    </View>
  );
}
