import { cloneElement, isValidElement, useState } from 'react';
import { Linking, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Modal } from '@/components/ui/Modal';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  Building2,
  Calendar,
  CalendarCheck,
  ChevronRight,
  Download,
  FileText,
  Globe,
  HandHelping,
  HeartHandshake,
  Info,
  LogOut,
  MessageSquareText,
  MessageSquareHeart,
  Moon,
  NotebookPen,
  Sun,
  Pencil,
  Share2,
  Star,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Store,
  Target,
  Trash2,
  Users,
  Users2,
  UserPlus,
  UserRound,
  Footprints,
  CalendarClock,
  Settings,
  MapPinned,
  BookOpenText,
  Wallet,
  Bell,
} from 'lucide-react-native';
import { manualUrl } from '@/config/appRules';
import { MinistryIcon } from '@/components/ministry/MinistryIcon';
import { useRouter } from 'expo-router';

import { Avatar } from '@/components/ui/Avatar';
import { JourneyCard } from '@/components/spiritual/JourneyCard';
import { PersonalDataCard } from '@/components/profile/PersonalDataCard';
import { ContactHint } from '@/components/profile/ContactHint';
import { useMyFamily } from '@/hooks/useFamily';
import { Button } from '@/components/ui/Button';
import { GuestProfileView } from '@/components/GuestProfileView';
import { NotificationBell } from '@/components/NotificationBell';
import { useAuthStore } from '@/stores/auth.store';
import { useToast } from '@/components/ui/Toast';
import { buildShareAppMessage, openStoreRating, shareElsApp } from '@/utils/shareApp';
import { openShareCard } from '@/features/share/shareStore';
import { usePreferencesStore } from '@/stores/preferences.store';
import { useLogout } from '@/hooks/useLogout';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { useScannerEvents, useScannerIbadah } from '@/hooks/useScanner';
import { getMyProfile, getMySertifikat, sertifikatFileUrl } from '@/api/me';
import { useManagedAreas, useMyHomecellOverview } from '@/hooks/useHomecell';
import * as WebBrowser from 'expo-web-browser';
import { formatPhoneDisplay } from '@/utils/phone';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

export default function ProfileTab() {
  // Guard di luar — supaya rules-of-hooks tidak violated. Guest path tidak
  // pakai protected hooks (family, scanner, getMyProfile).
  const isGuest = useAuthStore((s) => s.isGuest);
  if (isGuest) {
    return <GuestProfileView />;
  }
  return <ProfileTabAuthenticated />;
}

function ProfileTabAuthenticated() {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const showToast = useToast((s) => s.show);
  const router = useRouter();
  const logoutMutation = useLogout();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const language = usePreferencesStore((s) => s.language);
  const languageLabel = language === 'id' ? 'Bahasa Indonesia' : 'English';
  const darkMode = usePreferencesStore((s) => s.darkMode);
  // Family + Scanner mode visible kalau user authorized untuk minimal 1 event/ibadah
  const familyQuery = useMyFamily();
  const scannerEventsQuery = useScannerEvents();
  const scannerIbadahQuery = useScannerIbadah();
  const isScannerAuthorized =
    (scannerEventsQuery.data?.length ?? 0) > 0 ||
    (scannerIbadahQuery.data?.length ?? 0) > 0;

  // Pull-to-refresh: refetch semua query yang feed profile page (family info,
  // scanner authorization, plus invalidate any cached me data).
  const queryClient = useQueryClient();
  // Spinner hanya saat ditarik (fetch otomatis saat tab dibuka tidak menggeser konten).
  const { refreshing: isRefreshing, onRefresh: handleRefresh } = usePullToRefresh(() =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['me'] }),
      familyQuery.refetch(),
      scannerEventsQuery.refetch(),
      scannerIbadahQuery.refetch(),
    ]),
  );

  // Tab tetap ter-mount → saat dibuka lagi, data profil yang sudah lewat masa segarnya dimuat ulang
  // (perubahan dari Portal: data diri, pelayanan, homecell, keluarga, spiritual journey).
  useRefetchOnFocus(() =>
    Promise.all([
      queryClient.refetchQueries({ queryKey: ['me'], type: 'active', stale: true }),
      queryClient.refetchQueries({ queryKey: ['homecell', 'me'], type: 'active', stale: true }),
      queryClient.refetchQueries({ queryKey: ['ministry'], type: 'active', stale: true }),
      familyQuery.isStale ? familyQuery.refetch() : null,
    ]),
  );

  function confirmLogout() {
    setConfirmOpen(false);
    logoutMutation.mutate();
  }

  if (!user) return null;

  const appVersion =
    (Constants.expoConfig?.version as string | undefined) ?? '1.0.0';

  return (
    <View className="flex-1 bg-neutral-50">
      <StatusBar style="light" />
      {/* Header */}
      <View {...gx('bg-brand-500 rounded-b-3xl')}>
        <SafeAreaView edges={['top']}>
          <View className="px-5 pt-4 pb-8">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-white text-lg font-bold">{t('profile.title')}</Text>
              <View className="flex-row items-center gap-2">
                {/* Resolusi Tahunan — diakses dari header Profil (sebelah Kalender) */}
                <Pressable
                  onPress={() => router.push('/(tabs)/resolution' as never)}
                  className="bg-white/15 rounded-full p-2"
                  accessibilityRole="button"
                  accessibilityLabel={t('profile.resolusi_menu')}
                >
                  <Target size={20} color="#fff" />
                </Pressable>
                <Pressable
                  onPress={() => router.push('/calendar' as never)}
                  className="bg-white/15 rounded-full p-2"
                  accessibilityLabel={t('profile.calendar')}
                >
                  <Calendar size={20} color="#fff" />
                </Pressable>
                <NotificationBell variant="light" badgeBorderColor="#F97316" />
              </View>
            </View>
            <View className="flex-row items-center gap-4">
              <Avatar
                name={user.namaLengkap}
                fotoUrl={user.fotoUrl}
                size={72}
                className="bg-white/20"
              />
              <View className="flex-1">
                <Text className="text-white text-lg font-bold">{user.namaLengkap}</Text>
                <Text className="text-white/80 text-sm mb-2">
                  {user.noHp ? formatPhoneDisplay(user.noHp) : user.email ?? ''}
                </Text>
                <Pressable
                  onPress={() => router.push('/settings/edit-profile' as never)}
                  className="self-start bg-white/20 rounded-full px-3 py-1.5 flex-row items-center gap-1.5"
                >
                  <Pencil size={12} color="#fff" />
                  <Text className="text-white text-xs font-semibold">
                    {t('profile.edit_profile')}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor="#F97316"
            colors={['#F97316']}
          />
        }
      >

        <ContactHint className="mb-4" />

        {/* ============ 1. Akun & Keluarga ============ */}
        <Cluster bg="bg-brand-50" icon={<UserRound size={16} color="#EA580C" />} title={t('profile.cluster_account')} sub={t('profile.cluster_account_sub')}>
          <PersonalDataCard />
          <BranchCard onPress={() => router.push('/settings/change-branch')} />
          <FamilyCard onPress={() => router.push('/family' as never)} />
          <MenuBox>
            <MenuRow
              icon={<Wallet size={18} color="#EA580C" />}
              iconBg="bg-brand-50"
              label={t('keu.title')}
              sub={t('keu.menu_sub')}
              onPress={() => router.push('/keuangan' as never)}
              isLast
            />
          </MenuBox>
        </Cluster>

        {/* ============ 2. Pertumbuhan Rohani ============ */}
        <Cluster bg="bg-emerald-50" icon={<Footprints size={16} color="#059669" />} title={t('profile.cluster_growth')} sub={t('profile.cluster_growth_sub')}>
          <JourneyCard />
          <SertifikatCard />
          <MenuBox>
            <MenuRow
              icon={<NotebookPen size={18} color="#059669" />}
              iconBg="bg-emerald-50"
              label={t('catatan.title')}
              sub={t('catatan.menu_sub')}
              onPress={() => router.push('/catatan' as never)}
            />
            <MenuRow
              icon={<HandHelping size={18} color="#059669" />}
              iconBg="bg-emerald-50"
              label={t('profile.prayer_menu')}
              sub={t('profile.prayer_menu_sub')}
              onPress={() => router.push('/doa' as never)}
            />
            <MenuRow
              icon={<MessageSquareHeart size={18} color="#059669" />}
              iconBg="bg-emerald-50"
              label={t('profile.konseling_menu')}
              sub={t('profile.konseling_menu_sub')}
              onPress={() => router.push('/konseling' as never)}
              isLast
            />
          </MenuBox>
        </Cluster>

        {/* ============ 3. Pelayanan ============ */}
        <Cluster bg="bg-pink-50" icon={<HeartHandshake size={16} color="#DB2777" />} title={t('profile.cluster_service')} sub={t('profile.cluster_service_sub')}>
          <MinistryCard />
          <MenuBox>
            <MenuRow
              icon={<CalendarClock size={18} color="#DB2777" />}
              iconBg="bg-pink-50"
              label={t('service.menu')}
              sub={t('service.menu_sub')}
              onPress={() => router.push('/profile/my-service' as never)}
              isLast={!isScannerAuthorized}
            />
            {isScannerAuthorized ? (
              <MenuRow
                icon={<ScanLine size={18} color="#DB2777" />}
                iconBg="bg-pink-50"
                label={t('profile.scanner_mode')}
                sub={t('profile.scanner_mode_sub')}
                onPress={() => router.push('/scanner')}
                isLast
              />
            ) : null}
          </MenuBox>
        </Cluster>

        {/* ============ 4. Komunitas ============ */}
        <Cluster bg="bg-violet-50" icon={<Users2 size={16} color="#7C3AED" />} title={t('profile.cluster_community')} sub={t('profile.cluster_community_sub')}>
          <HomecellProfileCard />
          <MenuBox>
            <MenuRow
              icon={<Users size={18} color="#7C3AED" />}
              iconBg="bg-violet-50"
              label={t('profile.my_groups')}
              sub={t('profile.my_groups_sub')}
              onPress={() => router.push('/profile/my-groups' as never)}
            />
            <MenuRow
              icon={<Users2 size={18} color="#7C3AED" />}
              iconBg="bg-violet-50"
              label={t('profile.group_browse')}
              sub={t('profile.group_browse_sub')}
              onPress={() => router.push('/group' as never)}
              isLast
            />
          </MenuBox>
        </Cluster>

        {/* ============ 5. Ibadah & Kegiatan ============ */}
        <Cluster bg="bg-sky-50" icon={<CalendarCheck size={16} color={nc('#0369A1')} />} title={t('profile.cluster_activity')} sub={t('profile.cluster_activity_sub')}>
          <MenuBox>
            <MenuRow
              icon={<CalendarCheck size={18} color={nc('#0369A1')} />}
              iconBg="bg-sky-50"
              label={t('profile.my_reservasi')}
              sub={t('profile.my_reservasi_sub')}
              onPress={() => router.push('/my-reservasi' as never)}
            />
            <MenuRow
              icon={<UserPlus size={18} color={nc('#0369A1')} />}
              iconBg="bg-sky-50"
              label={t('guests.menu')}
              sub={t('guests.menu_sub')}
              onPress={() => router.push('/profile/my-guests' as never)}
              isLast
            />
          </MenuBox>
        </Cluster>

        {/* ============ 6. Lainnya ============ */}
        <Cluster bg="bg-amber-50" icon={<Sparkles size={16} color="#CA8A04" />} title={t('profile.cluster_more')} sub={t('profile.cluster_more_sub')}>
          <MenuBox>
            <MenuRow
              icon={<Store size={18} color="#CA8A04" />}
              iconBg="bg-amber-50"
              label={t('profile.my_business')}
              sub={t('profile.my_business_sub')}
              onPress={() => router.push('/profile/businesses' as never)}
            />
            <MenuRow
              icon={<MessageSquareText size={18} color="#CA8A04" />}
              iconBg="bg-amber-50"
              label={t('feedback.menu')}
              sub={t('feedback.menu_sub')}
              onPress={() => router.push('/feedback' as never)}
            />
            <MenuRow
              icon={<Share2 size={18} color="#CA8A04" />}
              iconBg="bg-amber-50"
              label={t('share_app.menu')}
              sub={t('share_app.menu_sub')}
              onPress={async () => {
                if (Platform.OS === 'web') {
                  try {
                    const r = await shareElsApp(user?.namaLengkap);
                    if (r === 'copied') showToast(t('share_app.copied'), 'success');
                  } catch {
                    showToast(t('error.generic'), 'error');
                  }
                  return;
                }
                openShareCard({ kind: 'app', caption: buildShareAppMessage(user?.namaLengkap) });
              }}
              isLast={Platform.OS === 'web'}
            />
            {/* Beri rating (2.5.2): Android → Google Play, iOS → App Store; tidak di versi web */}
            {Platform.OS !== 'web' ? (
              <MenuRow
                icon={<Star size={18} color="#CA8A04" />}
                iconBg="bg-amber-50"
                label={t('profile.rate_app')}
                sub={Platform.OS === 'ios' ? t('profile.rate_app_sub_ios') : t('profile.rate_app_sub_android')}
                onPress={() => void openStoreRating().catch(() => showToast(t('error.generic'), 'error'))}
                isLast
              />
            ) : null}
          </MenuBox>
        </Cluster>

        {/* ============ 7. Pengaturan ============ */}
        <ClusterTitle bg="bg-neutral-100" icon={<Settings size={16} color={nc('#525252')} />} title={t('profile.settings_title')} sub={t('profile.cluster_settings_sub')} />
        <View className="bg-card rounded-2xl border border-neutral-100 divide-y divide-neutral-100">
          <MenuRow
            icon={<ShieldCheck size={18} color={nc('#525252')} />}
            iconBg="bg-neutral-100"
            label={t('privacy.menu')}
            sub={t('privacy.menu_sub')}
            onPress={() => router.push('/settings/privacy' as never)}
          />
          {/* Push notifikasi (2.5.2) — tidak ada di versi web */}
          {Platform.OS !== 'web' && (
            <MenuRow
              icon={<Bell size={18} color={nc('#525252')} />}
              iconBg="bg-neutral-100"
              label={t('push.menu')}
              sub={t('push.menu_sub')}
              onPress={() => router.push('/settings/notifications' as never)}
            />
          )}
          <MenuRow
            icon={<Globe size={18} color={nc('#525252')} />}
            iconBg="bg-neutral-100"
            label={t('profile.language')}
            sub={languageLabel}
            onPress={() => router.push('/settings/language')}
          />
          <MenuRow
            icon={darkMode ? <Moon size={18} color={nc('#525252')} /> : <Sun size={18} color={nc('#525252')} />}
            iconBg="bg-neutral-100"
            label={t('appearance.title')}
            sub={darkMode ? t('appearance.dark') : t('appearance.light')}
            onPress={() => router.push('/settings/appearance' as never)}
          />
          {/* Versi web selalu terbaru — menu cek update hanya untuk app store. */}
          {Platform.OS !== 'web' && (
            <MenuRow
              icon={<Download size={18} color={nc('#525252')} />}
              iconBg="bg-neutral-100"
              label={t('profile.check_update')}
              sub={t('profile.check_update_sub')}
              onPress={() => router.push('/settings/check-update' as never)}
            />
          )}
          {/* User Manual (PDF) sesuai bahasa app — tautan dari server (app-config links). */}
          <MenuRow
            icon={<BookOpenText size={18} color={nc('#525252')} />}
            iconBg="bg-neutral-100"
            label={t('profile.user_manual')}
            sub={t('profile.user_manual_sub')}
            onPress={() => {
              const url = manualUrl(i18n.language);
              // Android: in-app browser tidak menampilkan PDF → buka lewat aplikasi PDF / browser HP.
              if (Platform.OS === 'android') void Linking.openURL(url);
              else void WebBrowser.openBrowserAsync(url);
            }}
          />
          <MenuRow
            icon={<Info size={18} color={nc('#525252')} />}
            iconBg="bg-neutral-100"
            label={t('profile.about')}
            sub={`v${appVersion}`}
            onPress={() => router.push('/settings/about')}
            isLast
          />
        </View>

        <View className="mt-6">
          <Button
            label={t('auth.logout')}
            variant="danger"
            onPress={() => setConfirmOpen(true)}
            loading={logoutMutation.isPending}
            leftIcon={<LogOut size={16} color="#fff" />}
            fullWidth
          />
        </View>

        {/* Danger zone — hapus akun di paling bawah supaya tidak ke-tap accidental */}
        <Text className="text-xs font-bold text-red-500 uppercase tracking-wider mt-8 mb-2">
          {t('profile.danger_zone')}
        </Text>
        <View className="bg-card rounded-2xl border border-red-100 mb-4">
          <MenuRow
            icon={<Trash2 size={18} color="#DC2626" />}
            iconBg="bg-red-50"
            label={t('profile.delete_account')}
            sub={t('profile.delete_account_sub')}
            onPress={() => router.push('/settings/delete-account' as never)}
            isLast
          />
        </View>

        <Text className="text-xs text-neutral-400 text-center mt-4">
          Els App v{appVersion}
        </Text>
      </ScrollView>

      {/* Confirm logout modal */}
      <Modal
        visible={confirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmOpen(false)}
      >
        <View className="flex-1 items-center justify-center px-6">
<Pressable onPress={() => setConfirmOpen(false)} className="absolute inset-0 bg-black/50" />
          <View
            className="bg-card rounded-2xl p-5 w-full max-w-sm" style={{ maxHeight: '85%' }}>
            <ScrollView bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View className="mb-3 self-start">
              <GradTile bg="bg-red-50" size="w-12 h-12" icon={<AlertTriangle size={24} color="#DC2626" />} />
            </View>
            <Text className="text-lg font-bold text-neutral-900 mb-1">
              {t('auth.logout_confirm_title')}
            </Text>
            <Text className="text-sm text-neutral-500 mb-4 leading-relaxed">
              {t('auth.logout_confirm_msg')}
            </Text>
            <View className="flex-row gap-2">
              <View className="flex-1">
                <Button
                  label={t('common.cancel')}
                  variant="secondary"
                  onPress={() => setConfirmOpen(false)}
                  fullWidth
                  disabled={logoutMutation.isPending}
                />
              </View>
              <View className="flex-1">
                <Button
                  label={t('auth.logout')}
                  variant="danger"
                  onPress={confirmLogout}
                  fullWidth
                  loading={logoutMutation.isPending}
                />
              </View>
            </View>
                      </ScrollView>
</View>
        </View>
      </Modal>
    </View>
  );
}

function MenuRow({
  label,
  sub,
  isLast: _isLast,
  onPress,
  icon,
  iconBg,
}: {
  label: string;
  sub?: string;
  isLast?: boolean;
  onPress?: () => void;
  icon?: React.ReactNode;
  /** Tailwind class untuk background icon (mis. "bg-brand-50") */
  iconBg?: string;
}) {
  return (
    <Pressable onPress={onPress} className="p-4 flex-row items-center gap-3">
      {icon ? <GradTile bg={iconBg ?? 'bg-neutral-100'} size="w-10 h-10" icon={icon} /> : null}
      <View className="flex-1">
        <Text className="text-sm font-semibold text-neutral-900">{label}</Text>
        {sub ? <Text className="text-xs text-neutral-500 mt-0.5">{sub}</Text> : null}
      </View>
      <ChevronRight size={16} color={nc('#A3A3A3')} />
    </Pressable>
  );
}

/**
 * BranchCard — tampil cabang home current user, tap → /settings/change-branch.
 * Section sendiri (bukan di dalam Pengaturan) supaya data cabang aktif
 * lebih prominent.
 */
function BranchCard({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const meQuery = useQuery({
    queryKey: ['me', 'profile-tab'],
    queryFn: getMyProfile,
    staleTime: 5 * 60_000,
  });
  const cabang = meQuery.data?.cabang;

  return (
    <View className="mb-4">
      <Pressable
        onPress={onPress}
        className="bg-card rounded-2xl border border-neutral-100 overflow-hidden"
      >
        <View className="flex-row items-center gap-3 p-4">
          <GradTile bg="bg-brand-50" size="w-10 h-10" icon={<Building2 size={18} color="#EA580C" />} />
          <View className="flex-1 min-w-0">
            <Text className="text-xs text-neutral-500 mb-0.5">
              {t('profile.branch_home_label')}
            </Text>
            <Text className="text-sm font-semibold text-neutral-900" numberOfLines={1}>
              {cabang?.nama ?? '—'}
            </Text>
            {cabang?.kode ? (
              <Text className="text-[10px] text-neutral-400 mt-0.5 font-mono tracking-wider">
                {cabang.kode}
              </Text>
            ) : null}
          </View>
          <View className="flex-row items-center gap-1">
            <Text className="text-xs text-brand-600 font-semibold">
              {t('profile.branch_change_cta')}
            </Text>
            <ChevronRight size={14} color="#EA580C" />
          </View>
        </View>
      </Pressable>
    </View>
  );
}

/**
 * FamilyCard — preview anggota keluarga di profile screen.
 * Tampil count + 3 avatar preview + "Lihat semua" CTA.
 * Tap card → navigate ke /family. Empty state → CTA tambah anggota pertama.
 */
function FamilyCard({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const familyQuery = useMyFamily();
  const family = familyQuery.data ?? [];
  const previewCount = Math.min(family.length, 3);
  const previewItems = family.slice(0, previewCount);
  const extraCount = Math.max(0, family.length - previewCount);

  return (
    <View className="mb-4">
      <Pressable
        onPress={onPress}
        className="bg-card rounded-2xl border border-neutral-100 overflow-hidden"
      >
        <View className="flex-row items-center gap-3 p-4">
          <GradTile bg="bg-brand-50" size="w-10 h-10" icon={family.length > 0 ? <Users size={18} color="#EA580C" /> : <UserPlus size={18} color="#EA580C" />} />
          <View className="flex-1 min-w-0">
            {family.length > 0 ? (
              <>
                <Text className="text-sm font-semibold text-neutral-900">
                  {t('profile.family_count', { count: family.length })}
                </Text>
                <View className="flex-row items-center gap-1.5 mt-1.5">
                  {previewItems.map((rel, idx) => (
                    <Avatar
                      key={rel.jemaat.id}
                      name={rel.jemaat.namaLengkap}
                      fotoUrl={rel.jemaat.fotoUrl ?? undefined}
                      size={22}
                      className={idx > 0 ? '-ml-2' : ''}
                    />
                  ))}
                  {extraCount > 0 ? (
                    <View className="-ml-2 w-[22px] h-[22px] rounded-full bg-brand-100 items-center justify-center border border-white">
                      <Text className="text-[9px] font-bold text-brand-700">
                        +{extraCount}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </>
            ) : (
              <>
                <Text className="text-sm font-semibold text-neutral-900">
                  {t('profile.family_empty')}
                </Text>
                <Text className="text-xs text-neutral-500 mt-0.5">
                  {t('profile.family_empty_sub')}
                </Text>
              </>
            )}
          </View>
          <ChevronRight size={14} color={nc('#A3A3A3')} />
        </View>
      </Pressable>
    </View>
  );
}

/**
 * MinistryCard — tampil daftar ministry / pelayanan current user.
 * Per BE patch 2026-05-22a — `me.ministries` field active.
 *
 * Visual: tiap ministry sebagai mini-card row, icon HeartHandshake brand,
 * nama bold + posisi sebagai subtitle. Tap row → navigate ke detail
 * ministry. Empty state CTA → /ministry explore page.
 */
function SertifikatCard() {
  const { t, i18n } = useTranslation();
  const q = useQuery({
    queryKey: ['me', 'sertifikat'],
    queryFn: getMySertifikat,
    staleTime: 5 * 60_000,
  });
  const items = q.data ?? [];

  return (
    <View className="mb-4">
      {items.length === 0 ? (
        <Pressable
          onPress={() => q.isError && void q.refetch()}
          className="bg-card rounded-2xl p-4 border border-neutral-100 flex-row items-center gap-3"
        >
          <GradTile bg="bg-emerald-50" size="w-10 h-10" icon={<Award size={18} color="#059669" />} />
          <Text className="flex-1 text-sm text-neutral-600">
            {q.isLoading
              ? t('common.loading')
              : q.isError
                ? t('profile.certificate_error')
                : t('profile.certificate_empty')}
          </Text>
        </Pressable>
      ) : (
      <View className="bg-card rounded-2xl border border-neutral-100 overflow-hidden">
        {items.map((s, idx) => {
          const isPdf = s.fileMime === 'application/pdf';
          const tanggal = new Date(s.tanggal.slice(0, 10) + 'T00:00:00').toLocaleDateString(
            i18n.language === 'en' ? 'en-US' : 'id-ID',
            { day: 'numeric', month: 'long', year: 'numeric' },
          );
          return (
            <Pressable
              key={s.id}
              disabled={!s.fileUrl}
              onPress={() => s.fileUrl && void WebBrowser.openBrowserAsync(sertifikatFileUrl(s.fileUrl))}
              className={`flex-row items-center gap-3 p-4 ${idx > 0 ? 'border-t border-neutral-100' : ''}`}
            >
              <GradTile bg="bg-emerald-50" size="w-10 h-10" icon={isPdf ? <FileText size={18} color="#059669" /> : <Award size={18} color="#059669" />} />
              <View className="flex-1 min-w-0">
                <Text className="text-sm font-semibold text-neutral-900" numberOfLines={1}>
                  {s.nama}
                </Text>
                <Text className="text-xs text-neutral-500 mt-0.5">{tanggal}</Text>
              </View>
              {s.fileUrl ? <ChevronRight size={14} color={nc('#A3A3A3')} /> : null}
            </Pressable>
          );
        })}
      </View>
      )}
    </View>
  );
}

function HomecellProfileCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const q = useMyHomecellOverview();
  // Zona yang dipimpin (Zone Leader / Pastor) — sering bukan anggota homecell mana pun.
  const areasQ = useManagedAreas();
  const zonas = areasQ.data ?? [];
  // PIC yang juga tercatat anggota homecell yang sama → tampil sekali (sebagai pemimpin).
  const managed = q.data?.managed ?? [];
  const managedIds = new Set(managed.map((h) => h.id));
  const rows = [
    ...managed.map((h) => ({ h, role: 'LEADER' as const })),
    ...(q.data?.memberships ?? [])
      .filter((m) => !managedIds.has(m.homecell.id))
      .map((m) => ({ h: m.homecell, role: 'MEMBER' as const })),
  ];

  return (
    <View className="mb-4">
      {zonas.length ? (
        <View className="bg-card rounded-2xl border border-neutral-100 overflow-hidden mb-3">
          {zonas.map((z, idx) => (
            <Pressable
              key={`zona-${z.id}`}
              onPress={() => router.push('/area' as never)}
              className={`flex-row items-center gap-3 p-4 ${idx > 0 ? 'border-t border-neutral-100' : ''}`}
            >
              <GradTile bg="bg-violet-50" size="w-10 h-10" icon={<MapPinned size={18} color="#7C3AED" />} />
              <View className="flex-1 min-w-0">
                <Text className="text-sm font-semibold text-neutral-900" numberOfLines={1}>
                  {z.nama}
                </Text>
                <Text className="text-xs text-neutral-500 mt-0.5" numberOfLines={1}>
                  {z.myRole === 'PASTOR' ? t('profile.zona_role_pastor') : t('profile.zona_role_leader')} ·{' '}
                  {t('profile.zona_homecells', { count: z.homecellCount })}
                </Text>
              </View>
              <ChevronRight size={14} color={nc('#A3A3A3')} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {rows.length === 0 && zonas.length ? null : rows.length === 0 ? (
        <Pressable
          onPress={() => router.push('/homecell')}
          className="bg-card rounded-2xl p-4 border border-neutral-100 flex-row items-center gap-3"
        >
          <GradTile bg="bg-violet-50" size="w-10 h-10" icon={<Users size={18} color="#7C3AED" />} />
          <View className="flex-1">
            <Text className="text-sm font-semibold text-neutral-900">
              {q.isLoading ? t('common.loading') : t('hcj.profile_none')}
            </Text>
            <Text className="text-xs text-neutral-500 mt-0.5">{t('hcj.profile_none_sub')}</Text>
          </View>
          <ChevronRight size={16} color={nc('#A3A3A3')} />
        </Pressable>
      ) : (
        <View className="bg-card rounded-2xl border border-neutral-100 overflow-hidden">
          {rows.map(({ h, role }, idx) => (
            <Pressable
              key={`${role}-${h.id}`}
              onPress={() =>
                router.push((role === 'LEADER' ? `/homecell/${h.id}` : `/homecell/view/${h.id}`) as never)
              }
              className={`flex-row items-center gap-3 p-4 ${idx > 0 ? 'border-t border-neutral-100' : ''}`}
            >
              <GradTile bg="bg-violet-50" size="w-10 h-10" icon={<Users size={18} color="#7C3AED" />} />
              <View className="flex-1 min-w-0">
                <Text className="text-sm font-semibold text-neutral-900" numberOfLines={1}>
                  {h.nama}
                </Text>
                <Text className="text-xs text-neutral-500 mt-0.5" numberOfLines={1}>
                  {role === 'LEADER' ? t('hcj.profile_role_leader') : t('hcj.profile_role_member')} · {h.area.nama}
                  {' · '}
                  {t('hcj.members', { count: h.memberCount })}
                </Text>
              </View>
              <ChevronRight size={14} color={nc('#A3A3A3')} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

function MinistryCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const meQuery = useQuery({
    queryKey: ['me', 'profile-tab'],
    queryFn: getMyProfile,
    staleTime: 5 * 60_000,
  });
  const ministries = meQuery.data?.ministries ?? [];

  return (
    <View className="mb-4">
      {ministries.length === 0 ? (
        <Pressable
          onPress={() => router.push('/ministry' as never)}
          className="bg-card rounded-2xl p-4 border border-neutral-100 flex-row items-center gap-3"
        >
          <GradTile bg="bg-pink-50" size="w-10 h-10" icon={<Sparkles size={18} color="#DB2777" />} />
          <View className="flex-1">
            <Text className="text-sm font-semibold text-neutral-900">
              {t('profile.ministry_empty')}
            </Text>
            <Text className="text-xs text-neutral-500 mt-0.5">
              {t('profile.ministry_explore_sub')}
            </Text>
          </View>
          <ChevronRight size={16} color={nc('#A3A3A3')} />
        </Pressable>
      ) : (
        <View className="bg-card rounded-2xl border border-neutral-100 overflow-hidden">
          {ministries.map((m, idx) => (
            <Pressable
              key={m.id}
              onPress={() => router.push(`/ministry/${m.pelayananId}` as never)}
              className={`flex-row items-center gap-3 p-4 ${
                idx > 0 ? 'border-t border-neutral-100' : ''
              }`}
            >
              <MinistryIcon ikon={m.ikon} warna="pink" size={40} solid />
              <View className="flex-1 min-w-0">
                <Text className="text-sm font-semibold text-neutral-900" numberOfLines={1}>
                  {m.nama}
                </Text>
                {m.posisi ? (
                  <Text className="text-xs text-neutral-500 mt-0.5" numberOfLines={1}>
                    {m.posisi}
                  </Text>
                ) : null}
              </View>
              <ChevronRight size={14} color={nc('#A3A3A3')} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/* ==============================================================
 * Cluster — pengelompokan menu Profil (judul ber-ikon + isi)
 * ============================================================== */
/**
 * Kotak ikon bergradien (2.5.2, persona): warna pastel lama (bg-amber-50, bg-sky-50, …) →
 * gradien warna yang sama (500 → 700) + ikon putih. bg-brand-50 → oranye, bg-neutral-100 → abu-abu.
 */
function GradTile({ bg, size, icon }: { bg: string; size: string; icon: React.ReactNode }) {
  const m = /bg-([a-z]+)-(?:50|100)/.exec(bg);
  const color = m?.[1] ?? 'neutral';
  // orange = oranye brand (gx hanya mengenal bg-brand-500 untuk oranye).
  const solid = `bg-${color === 'orange' ? 'brand' : color}-500`;
  const white = isValidElement(icon) ? cloneElement(icon as React.ReactElement<{ color?: string }>, { color: '#FFFFFF' }) : icon;
  return <View {...gx(`${size} rounded-xl items-center justify-center ${solid}`)}>{white}</View>;
}

function ClusterTitle({ icon, title, sub, bg }: { icon: React.ReactNode; title: string; sub?: string; bg: string }) {
  return (
    <View className="flex-row items-center gap-2.5 mb-3 mt-2">
      <GradTile bg={bg} size="w-9 h-9" icon={icon} />
      <View className="flex-1">
        <Text className="text-sm font-bold text-neutral-900">{title}</Text>
        {sub ? <Text className="text-[11px] text-neutral-500">{sub}</Text> : null}
      </View>
    </View>
  );
}

function Cluster({
  icon,
  title,
  sub,
  bg,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  sub?: string;
  /** Latar ikon judul — sama dengan latar ikon menu di dalamnya. */
  bg: string;
  children: React.ReactNode;
}) {
  return (
    <View className="mb-5">
      <ClusterTitle icon={icon} title={title} sub={sub} bg={bg} />
      {children}
    </View>
  );
}

function MenuBox({ children }: { children: React.ReactNode }) {
  return <View className="bg-card rounded-2xl border border-neutral-100 divide-y divide-neutral-100 mb-4">{children}</View>;
}
