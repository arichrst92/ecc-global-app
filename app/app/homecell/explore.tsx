/**
 * "Lihat homecell di ECC" (2.5.1) — untuk jemaat yang SUDAH tergabung di
 * homecell: lihat daftar homecell di cabang aktif, diurutkan dari yang
 * terdekat (bila izin lokasi diberikan). Hanya melihat — tidak ada tombol
 * bergabung (server menolak bergabung ke homecell kedua: ALREADY_IN_HOMECELL).
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Locate, MapPinOff, Search } from 'lucide-react-native';

import { TextInput } from '@/components/ui/ThemedTextInput';
import { HomecellListCard } from '@/components/homecell/HomecellListCard';
import { ElsEmptyIcon } from '@/components/ui/ElsEmptyIcon';
import { PullRefreshControl } from '@/components/ui/PullRefreshControl';
import { useBrowseHomecells } from '@/hooks/useHomecell';
import { useViewingBranch } from '@/hooks/useViewingBranch';
import { useDebounce } from '@/hooks/useDebounce';
import { homecellKategoriLabel } from '@/utils/homecellSegmen';
import { getCurrentCoords, LocationError, type Coords } from '@/utils/location';
import { goBack } from '@/utils/nav';
import { nc } from '@/theme/ThemeRoot';

export default function HomecellExploreScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { branch, viewingCabangId, isLoading: branchLoading } = useViewingBranch();

  const [coords, setCoords] = useState<Coords | null>(null);
  const [locState, setLocState] = useState<'loading' | 'ok' | 'denied' | 'unavailable'>('loading');
  const [search, setSearch] = useState('');
  const [kategori, setKategori] = useState<'SINGLE' | 'COUPLE' | 'ANAK' | null>(null);
  const q = useDebounce(search.trim(), 300);

  async function locate() {
    setLocState('loading');
    try {
      const c = await getCurrentCoords();
      setCoords(c);
      setLocState('ok');
    } catch (e) {
      setLocState(e instanceof LocationError && e.reason === 'DENIED' ? 'denied' : 'unavailable');
    }
  }
  useEffect(() => {
    void locate();
    // Sekali saat layar dibuka; locate() hanya memakai setter state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tunggu hasil lokasi dulu supaya daftar langsung terurut dari yang terdekat.
  const browse = useBrowseHomecells(
    { cabangId: viewingCabangId, q, lat: coords?.lat, lng: coords?.lng, kategori },
    !branchLoading && locState !== 'loading',
  );
  const rows = browse.data ?? [];

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2 flex-row items-center">
          <Pressable onPress={() => goBack(router)} className="w-10 h-10 items-center justify-center">
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          <View className="flex-1">
            <Text className="text-base font-bold text-neutral-900">{t('hcj.explore_title')}</Text>
            <Text className="text-xs text-neutral-500">
              {branch ? t('hcj.explore_sub', { cabang: branch.nama }) : t('hcj.explore_sub_nocabang')}
            </Text>
          </View>
        </View>
      </SafeAreaView>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<PullRefreshControl onRefresh={() => browse.refetch()} tintColor="#F97316" />}
        keyboardShouldPersistTaps="handled"
      >
        {/* Status lokasi */}
        {locState === 'ok' ? (
          <View className="flex-row items-center gap-2 mb-3">
            <Locate size={14} color="#059669" />
            <Text className="flex-1 text-xs text-emerald-700">{t('hcj.explore_sorted')}</Text>
          </View>
        ) : locState === 'denied' || locState === 'unavailable' ? (
          <View className="flex-row items-center gap-2 mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
            <MapPinOff size={16} color={nc('#B45309')} />
            <Text className="flex-1 text-xs text-amber-900">
              {locState === 'denied' ? t('hcj.loc_denied') : t('hcj.loc_unavailable')}
            </Text>
            <Pressable onPress={locate} hitSlop={8}>
              <Text className="text-xs font-bold text-brand-600">{t('common.retry')}</Text>
            </Pressable>
          </View>
        ) : null}

        <View className="flex-row items-center bg-card border border-neutral-200 rounded-xl px-3 mb-3">
          <Search size={16} color={nc('#A3A3A3')} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('hcj.search_placeholder')}
            placeholderTextColor={nc('#A3A3A3')}
            className="flex-1 px-2 py-3 text-sm text-neutral-900"
          />
        </View>
        <View className="flex-row gap-2 mb-3">
          {([null, 'SINGLE', 'COUPLE', 'ANAK'] as const).map((k) => {
            const on = kategori === k;
            return (
              <Pressable
                key={k ?? 'all'}
                onPress={() => setKategori(k)}
                className={`px-3 py-1.5 rounded-full border ${on ? 'bg-brand-500 border-brand-500' : 'bg-card border-neutral-200'}`}
              >
                <Text className={`text-xs font-semibold ${on ? 'text-white' : 'text-neutral-700'}`}>
                  {k === null ? t('hcj.kategori_all') : homecellKategoriLabel(k)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {locState === 'loading' || browse.isPending ? (
          <View className="items-center py-10">
            <ActivityIndicator color="#F97316" />
            {locState === 'loading' ? <Text className="text-xs text-neutral-500 mt-2">{t('hcj.locating')}</Text> : null}
          </View>
        ) : rows.length === 0 ? (
          <View className="items-center py-10 px-6">
            <ElsEmptyIcon size={48} />
            <Text className="text-sm text-neutral-500 text-center mt-2">{t('hcj.list_empty')}</Text>
          </View>
        ) : (
          <View className="gap-2">
            {rows.map((h) => (
              <HomecellListCard key={h.id} item={h} onPress={() => router.push(`/homecell/view/${h.id}?browse=1` as never)} />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
