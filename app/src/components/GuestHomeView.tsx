import { Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  BookOpen,
  ChevronRight,
  Globe,
  Heart,
  MapPin,
  Users,
} from 'lucide-react-native';

import { GuestModeBanner } from '@/components/GuestModeBanner';
import { HomeEventCard, HomeNewsRow, HomeRenunganCard, HomeSection, SkeletonCard } from '@/components/home/HomeContentCards';
import { useNowTick } from '@/hooks/useNowTick';
import { usePublicEvents, usePublicNews, usePublicRenungan } from '@/hooks/usePublicGuest';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

/**
 * Home tab UI khusus guest mode.
 *
 * Per BE handoff 2026-05-24 — sekarang fetch:
 * - 3 latest upcoming events (/public/event)
 * - 3 latest news (/public/news)
 * - 1 latest renungan as 'Renungan Hari Ini' (/public/renungan)
 */
export function GuestHomeView() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const eventsQuery = usePublicEvents(null);
  const newsQuery = usePublicNews({ limit: 3 });
  const renunganQuery = usePublicRenungan({ limit: 1 });
  const upcomingEvents = (eventsQuery.data?.data ?? []).slice(0, 5);
  const now = useNowTick();
  const latestNews = newsQuery.data?.data ?? [];
  const latestRenungan = renunganQuery.data?.data[0];

  return (
    <View className="flex-1 bg-neutral-50">
      <StatusBar style="light" />

      {/* Hero brand header */}
      <View {...gx('bg-brand-500 rounded-b-3xl')}>
        <SafeAreaView edges={['top']}>
          <View className="px-5 pt-4 pb-8 items-center">
            <Image
              source={require('../../assets/images/ecc-icon-ios.png')}
              style={{ width: 64, height: 64, borderRadius: 14 }}
              resizeMode="cover"
            />
            <Text className="text-white text-xl font-bold mt-3">Els App</Text>
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32 }}
      >
        <GuestModeBanner />

        {/* About ECC */}
        <View className="bg-card rounded-2xl p-5 border border-neutral-100 mt-2">
          <View className="flex-row items-center gap-2 mb-3">
            <View {...gx('w-8 h-8 rounded-xl bg-brand-500 items-center justify-center')}>
              <Heart size={16} color="#FFFFFF" />
            </View>
            <Text className="text-sm font-bold text-neutral-900">
              {t('guest.about_title')}
            </Text>
          </View>
          <Text className="text-sm text-neutral-700 leading-relaxed">
            {t('guest.about_body')}
          </Text>
        </View>

        {/* Cari homecell — mode tamu bisa minta bergabung sebagai tamu */}
        <Pressable
          onPress={() => router.push('/homecell/guest' as never)}
          className="bg-card rounded-2xl p-4 border border-brand-100 mt-3 flex-row items-center gap-3"
        >
          <View {...gx('w-11 h-11 rounded-xl bg-brand-500 items-center justify-center')}>
            <Users size={20} color="#fff" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-bold text-neutral-900">{t('hcg.home_title')}</Text>
            <Text className="text-xs text-neutral-500 mt-0.5">{t('hcg.home_sub')}</Text>
          </View>
          <ChevronRight size={16} color={nc('#A3A3A3')} />
        </Pressable>

        {/* Renungan · Event · News — kartu sama dengan Beranda jemaat (2.5.2, HomeContentCards) */}
        <View style={{ marginHorizontal: -20 }}>
          {latestRenungan ? (
            <HomeSection title={t('home.today_devotional')} onSeeAll={() => router.push('/content?tab=renungan' as never)}>
              <HomeRenunganCard r={latestRenungan} onPress={() => router.push(`/content/renungan/${latestRenungan.slug}` as never)} />
            </HomeSection>
          ) : renunganQuery.isPending ? (
            <HomeSection title={t('home.today_devotional')}>
              <SkeletonCard height={140} />
            </HomeSection>
          ) : null}

          {eventsQuery.isPending ? (
            <HomeSection title={t('home.upcoming_events')}>
              <SkeletonCard height={140} />
            </HomeSection>
          ) : upcomingEvents.length > 0 ? (
            <HomeSection title={t('home.upcoming_events')} onSeeAll={() => router.push('/(tabs)/event' as never)}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 5, alignItems: 'stretch' }}>
                {upcomingEvents.map((ev) => (
                  <HomeEventCard key={ev.id} e={ev} now={now} lang={i18n.language} onPress={() => router.push(`/event/${ev.slug}` as never)} />
                ))}
              </ScrollView>
            </HomeSection>
          ) : null}

          {newsQuery.isPending ? (
            <HomeSection title={t('home.latest_news')}>
              <SkeletonCard height={80} />
            </HomeSection>
          ) : latestNews.length > 0 ? (
            <HomeSection title={t('home.latest_news')} onSeeAll={() => router.push('/content?tab=news' as never)}>
              <View className="gap-2.5">
                {latestNews.map((n) => (
                  <HomeNewsRow key={n.id} n={n} onPress={() => router.push(`/content/news/${n.slug}` as never)} />
                ))}
              </View>
            </HomeSection>
          ) : null}
        </View>

        {/* Links */}
        <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider mt-5 mb-2">
          {t('guest.links_title')}
        </Text>
        <View className="bg-card rounded-2xl border border-neutral-100 divide-y divide-neutral-100">
          <Pressable
            onPress={() => router.push('/bible' as never)}
            className="p-4 flex-row items-center gap-3"
          >
            <View {...gx('w-10 h-10 rounded-xl bg-blue-500 items-center justify-center')}>
              <BookOpen size={18} color="#FFFFFF" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-medium text-neutral-900">
                {t('guest.nav_bible')}
              </Text>
              <Text className="text-xs text-neutral-500">{t('guest.nav_bible_sub')}</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => router.push('/branch-list' as never)}
            className="p-4 flex-row items-center gap-3"
          >
            <View {...gx('w-10 h-10 rounded-xl bg-emerald-500 items-center justify-center')}>
              <MapPin size={18} color="#FFFFFF" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-medium text-neutral-900">
                {t('guest.nav_branch')}
              </Text>
              <Text className="text-xs text-neutral-500">
                {t('guest.nav_branch_sub')}
              </Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => Linking.openURL('https://eccchurch.global')}
            className="p-4 flex-row items-center gap-3"
          >
            <View {...gx('w-10 h-10 rounded-xl bg-neutral-500 items-center justify-center')}>
              <Globe size={18} color="#FFFFFF" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-medium text-neutral-900">Website</Text>
              <Text className="text-xs text-neutral-500">eccchurch.global</Text>
            </View>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
