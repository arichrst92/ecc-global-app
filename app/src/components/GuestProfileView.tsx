import { cloneElement, isValidElement } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  BookOpen,
  ChevronRight,
  Eye,
  HandHeart,
  Calendar,
  Church,
  MapPin,
  UserPlus,
} from 'lucide-react-native';

import { useAuthStore } from '@/stores/auth.store';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

/**
 * Profile tab UI khusus untuk guest mode.
 *
 * Replace full ProfileTab rendering — tidak ada avatar, family, scanner,
 * settings, dll. Hanya CTA daftar/login + value prop ringkas.
 */
export function GuestProfileView() {
  const { t } = useTranslation();
  const router = useRouter();
  const exitGuestMode = useAuthStore((s) => s.exitGuestMode);

  async function goToWelcome() {
    await exitGuestMode();
    router.replace('/(auth)/welcome');
  }

  return (
    <View className="flex-1 bg-neutral-50">
      <StatusBar style="light" />

      {/* Header — branded orange seperti profile tab biasa, tapi tanpa user data */}
      <View {...gx('bg-brand-500 rounded-b-3xl')}>
        <SafeAreaView edges={['top']}>
          <View className="px-5 pt-4 pb-8 items-center">
            <View className="w-20 h-20 rounded-full bg-white/20 items-center justify-center mb-4">
              <Eye size={40} color="#fff" />
            </View>
            <Text className="text-white text-xl font-bold">
              {t('guest.profile_title')}
            </Text>
            <Text className="text-white/80 text-sm mt-1 text-center">
              {t('guest.profile_login_hint')}
            </Text>
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 }}
      >
        {/* Brand banner */}
        <View className="bg-card rounded-2xl p-5 items-center border border-neutral-100">
          <Image
            source={require('../../assets/images/ecc-icon-ios.png')}
            style={{ width: 72, height: 72, borderRadius: 16 }}
            resizeMode="cover"
          />
          <Text className="text-lg font-bold text-neutral-900 mt-3 text-center">
            Els App
          </Text>
          <Text className="text-sm text-neutral-500 mt-1 text-center leading-relaxed">
            {t('guest.profile_body')}
          </Text>
        </View>

        {/* Yang bisa diakses guest tanpa daftar */}
        <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider mt-6 mb-2">
          {t('guest.explore_title')}
        </Text>
        <View className="bg-card rounded-2xl border border-neutral-100 divide-y divide-neutral-100">
          <NavRow
            icon={<BookOpen size={20} color="#2563EB" />}
            label={t('guest.nav_bible')}
            sub={t('guest.nav_bible_sub')}
            onPress={() => router.push('/bible' as never)}
          />
          <NavRow
            icon={<MapPin size={20} color="#059669" />}
            label={t('guest.nav_branch')}
            sub={t('guest.nav_branch_sub')}
            onPress={() => router.push('/branch-list' as never)}
          />
        </View>

        {/* Value prop — features yang user dapat setelah daftar */}
        <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider mt-6 mb-2">
          {t('guest.unlock_title')}
        </Text>
        <View className="bg-card rounded-2xl border border-neutral-100 divide-y divide-neutral-100">
          <Feature icon={<Church size={20} color="#EA580C" />} label={t('guest.feature_ibadah')} />
          <Feature icon={<HandHeart size={20} color="#059669" />} label={t('guest.feature_giving')} />
          <Feature icon={<Calendar size={20} color="#2563EB" />} label={t('guest.feature_event')} />
        </View>

        {/* CTA */}
        <Pressable
          onPress={goToWelcome}
          {...gx('mt-6 bg-brand-500 py-4 rounded-2xl flex-row items-center justify-center gap-2')}
        >
          <UserPlus size={20} color="#fff" />
          <Text className="text-white font-bold text-base">
            {t('guest.cta_signup')}
          </Text>
        </Pressable>

        <Text className="text-xs text-neutral-400 text-center mt-3">
          {t('guest.profile_login_hint')}
        </Text>
      </ScrollView>
    </View>
  );
}

/** Kotak ikon bergradien oranye + ikon putih (2.5.2, sama dengan menu Profil). */
function whiteIcon(icon: React.ReactNode) {
  return isValidElement(icon) ? cloneElement(icon as React.ReactElement<{ color?: string }>, { color: '#FFFFFF' }) : icon;
}

function Feature({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <View className="p-4 flex-row items-center gap-3">
      <View {...gx('w-10 h-10 rounded-xl bg-brand-500 items-center justify-center')}>{whiteIcon(icon)}</View>
      <Text className="text-sm text-neutral-800 flex-1">{label}</Text>
    </View>
  );
}

function NavRow({
  icon,
  label,
  sub,
  onPress,
}: {
  icon: React.ReactNode;
  label: string;
  sub: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} className="p-4 flex-row items-center gap-3">
      <View {...gx('w-10 h-10 rounded-xl bg-brand-500 items-center justify-center')}>{whiteIcon(icon)}</View>
      <View className="flex-1">
        <Text className="text-sm font-semibold text-neutral-900">{label}</Text>
        <Text className="text-xs text-neutral-500 mt-0.5">{sub}</Text>
      </View>
      <ChevronRight size={14} color={nc('#A3A3A3')} />
    </Pressable>
  );
}
