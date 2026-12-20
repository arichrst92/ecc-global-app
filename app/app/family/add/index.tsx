import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ChevronRight, QrCode, Search, UserPlus } from 'lucide-react-native';
import { goBack } from '@/utils/nav';
import { nc } from '@/theme/ThemeRoot';
import { gx } from '@/theme/gradient';

export default function FamilyAddOptionsScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const router = useRouter();

  const options = [
    {
      key: 'scan',
      icon: <QrCode size={22} color="#FFFFFF" />,
      iconBg: 'bg-blue-500',
      label: t('family.add_via_scan'),
      sub: t('family.add_via_scan_sub'),
      onPress: () => router.push('/family/add/scan'),
    },
    {
      // 2.4.6 — cari nama / email / no HP (menggantikan "Cari via Nomor HP").
      key: 'search',
      icon: <Search size={22} color="#FFFFFF" />,
      iconBg: 'bg-brand-500',
      label: t('family.add_via_search'),
      sub: t('family.add_via_search_sub'),
      onPress: () => router.push('/family/add/search' as never),
    },
    {
      key: 'new',
      icon: <UserPlus size={22} color="#FFFFFF" />,
      iconBg: 'bg-emerald-500',
      label: t('family.add_via_new'),
      sub: t('family.add_via_new_sub'),
      onPress: () => router.push('/family/add/new'),
    },
  ];

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2 flex-row items-center">
          <Pressable
            onPress={() => goBack(router)}
            className="w-10 h-10 items-center justify-center"
          >
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          <Text className="flex-1 text-base font-bold text-neutral-900">
            {t('family.add_title')}
          </Text>
        </View>
      </SafeAreaView>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24, paddingHorizontal: 20, paddingVertical: 16 }}
      >
        <Text className="text-sm text-neutral-600 mb-4 leading-relaxed">
          {t('family.add_intro')}
        </Text>

        <View className="gap-2.5">
          {options.map((o) => (
            <Pressable
              key={o.key}
              onPress={o.onPress}
              className="bg-card rounded-2xl p-4 flex-row items-center gap-3 border border-neutral-100"
            >
              <View {...gx(`w-12 h-12 rounded-xl ${o.iconBg} items-center justify-center`)}>
                {o.icon}
              </View>
              <View className="flex-1">
                <Text className="font-semibold text-neutral-900">{o.label}</Text>
                <Text className="text-xs text-neutral-500 mt-0.5">{o.sub}</Text>
              </View>
              <ChevronRight size={18} color={nc('#A3A3A3')} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
