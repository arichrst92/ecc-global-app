import '../global.css';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { ThemeRoot, isDark } from '@/theme/ThemeRoot';
import { QueryClient, focusManager } from '@tanstack/react-query';
import { shouldRefetchOnResume } from '@/lib/autoRefresh';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import {
  ErrorBoundary as RouterErrorBoundary,
  Stack,
  usePathname,
  useRouter,
  useSegments,
  type ErrorBoundaryProps,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { AnimatedSplash } from '@/components/splash/AnimatedSplash';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useWorshipPlayer } from '@/stores/worship-player.store';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '@/i18n';
// Web: Alert.alert react-native-web = no-op → map ke dialog browser. No-op di native.
import '@/utils/webAlertPolyfill';
import { useAuthStore } from '@/stores/auth.store';
import { useSignupStore } from '@/stores/signup.store';
import { ConsentGate } from '@/features/consent/ConsentGate';
import { AnnouncementPopupHost } from '@/components/announcement/AnnouncementPopupHost';
import { SimulasiBanner } from '@/features/simulasi/SimulasiBanner';
import { isSimulasi } from '@/features/simulasi/simulasi';
import { ImageCropHost } from '@/components/ui/ImageCropHost';
import { usePreferencesStore } from '@/stores/preferences.store';
import { useBranchStore } from '@/stores/branch.store';
import { useEventFlowStore } from '@/stores/event-flow.store';
import { useNotificationsStore } from '@/stores/notifications.store';
import { useBibleStore } from '@/stores/bible.store';
import { ToastContainer } from '@/components/ui/Toast';
import { DialogContainer } from '@/components/ui/AppDialog';
import { ShareCardHost } from '@/features/share/shareStore';
import { CelebrationHost } from '@/components/ui/Celebration';
import { PushHost } from '@/features/push/PushHost';
import { ChatHost } from '@/features/chat/ChatBits';
import { initAnalytics, setAnalyticsMode, setAnalyticsServerRate, trackScreen } from '@/features/analytics/tracker';
import { ForceUpdateModal } from '@/components/ForceUpdateModal';
import { SoftUpdatePrompt } from '@/components/SoftUpdatePrompt';
import { MiniPlayer } from '@/components/worship/MiniPlayer';
import { installChunkReloadHandler } from '@/utils/chunkReload';
import { MaintenanceModal } from '@/components/MaintenanceModal';
import { prefetchBranches } from '@/hooks/useBranches';
import { prefetchMaintenance, useMaintenanceMode } from '@/hooks/useMaintenanceMode';
import { prefetchAppVersion, useAppVersion } from '@/hooks/useAppVersion';
import { prefetchAppConfig, useAppConfig } from '@/hooks/useAppConfig';
import { applyAppRulesConfig, hydrateAppRules } from '@/config/appRules';
import {
  addBreadcrumb,
  initErrorReporting,
  reportError,
  setReportingUser,
} from '@/services/errorReporting';
import {
  retryBackoffDelay,
  shouldRetryMutation,
  shouldRetryQuery,
} from '@/lib/retryPolicy';
import { createQueryPersister, persistOptions } from '@/lib/queryPersistence';
// Web: chunk lama 404 setelah deploy baru → reload sekali ke versi terbaru.
installChunkReloadHandler();

/**
 * ErrorBoundary root: laporkan crash render ke Diagnostics, lalu tampilkan
 * layar error bawaan expo-router (tombol coba lagi).
 */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  useEffect(() => {
    reportError(props.error, { source: 'ErrorBoundary' });
  }, [props.error]);
  return <RouterErrorBoundary {...props} />;
}

SplashScreen.preventAutoHideAsync();

// Smart retry policy: 4xx no retry (client bug), 5xx + network with exponential
// backoff + jitter. Lihat src/lib/retryPolicy.ts untuk classification rules.
//
// gcTime 25 jam — perlu lebih lama dari maxAge persist (24 jam) supaya React
// Query tidak garbage-collect query yang sedang di-persist. Otherwise pas
// restore, query yang baru di-write akan langsung di-evict.
// React Native tidak punya event "window focus" — tanpa ini react-query menganggap
// app selalu aktif: polling (refetchInterval) tetap berjalan saat app di
// background (mis. memutar ECC Worship) dan refetchOnWindowFocus tidak pernah
// terpicu saat app dibuka kembali.
if (Platform.OS !== 'web') {
  focusManager.setEventListener((handleFocus) => {
    const sub = AppState.addEventListener('change', (s) => handleFocus(s === 'active'));
    return () => sub.remove();
  });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 25 * 60 * 60 * 1000,
      retry: shouldRetryQuery,
      retryDelay: retryBackoffDelay,
      // App kembali aktif setelah ≥ 90 dtk di latar belakang → data layar yang terbuka & sudah lewat
      // masa segarnya dimuat ulang di belakang layar (src/lib/autoRefresh.ts). Dulu false → data lama
      // tetap tampil sampai layar ditarik.
      refetchOnWindowFocus: () => shouldRefetchOnResume(),
    },
    mutations: {
      retry: shouldRetryMutation,
      retryDelay: retryBackoffDelay,
    },
  },
});

// Persister singleton — survive cache to AsyncStorage. Lihat
// src/lib/queryPersistence.ts untuk exclusion logic + maxAge config.
const queryPersister = createQueryPersister();

// Initialize Sentry (no-op kalau EXPO_PUBLIC_SENTRY_DSN tidak set).
// Async tapi kita fire-and-forget — tidak block app boot.
void initErrorReporting();

export default function RootLayout() {
  // Font SpaceMono (sisa template Expo) tidak dipakai di mana pun — dulu dimuat di sini dan
  // `if (error) throw error` membuat app crash di layar pembuka bila aset font gagal dibaca
  // (Diagnostics Des 2026, Android). Tanpa font khusus → tidak ada yang perlu ditunggu.
  const loaded = true;

  const [hydrated, setHydrated] = useState(false);
  const darkMode = usePreferencesStore((s) => s.darkMode);
  const hydrateAuth = useAuthStore((s) => s.hydrate);
  const hydratePrefs = usePreferencesStore((s) => s.hydrate);
  const hydrateBranch = useBranchStore((s) => s.hydrate);
  const hydrateEventFlow = useEventFlowStore((s) => s.hydrate);
  const hydrateNotifications = useNotificationsStore((s) => s.hydrate);
  const hydrateBible = useBibleStore((s) => s.hydrate);

  // Penangan notifikasi (lokal Bible 365 + push 2.5.2) dipasang oleh <PushHost /> di RootLayoutNav.

  useEffect(() => {
    Promise.all([
      hydrateAuth(),
      hydratePrefs(),
      hydrateBranch(),
      hydrateEventFlow(),
      hydrateNotifications(),
      hydrateBible(),
      // Aturan & teks dari server (konfigurasi terakhir) sebelum layar pertama.
      hydrateAppRules(),
    ]).then(() => setHydrated(true));
    // Splash pre-warm — parallel dengan hydration. Gate decisions
    // (maintenance, force-update) ready by time splash hides supaya tidak
    // ada flash app → modal pops jarring UX. All silent fail kalau gateway
    // down — hook setelah mount akan retry sendiri.
    prefetchBranches(queryClient);
    prefetchMaintenance(queryClient);
    prefetchAppVersion(queryClient);
    prefetchAppConfig(queryClient);
  }, [
    hydrateAuth,
    hydratePrefs,
    hydrateBranch,
    hydrateEventFlow,
    hydrateNotifications,
    hydrateBible,
  ]);

  useEffect(() => {
    if (loaded && hydrated) {
      SplashScreen.hideAsync();
    }
  }, [loaded, hydrated]);

  if (!loaded || !hydrated) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{ persister: queryPersister, ...persistOptions }}
      >
        {/* AppEffects: hooks yang butuh QueryClient context (mis. useAppConfig)
            harus di-render INSIDE PersistQueryClientProvider — jangan di RootLayout
            karena provider belum mounted saat hook ke-call. */}
        <AppEffects />
        {/* Default StatusBar — 'auto' adapt ke system color scheme (light mode = dark icons).
            Individual screens dengan orange header pakai <StatusBar style="light" />
            untuk override (icons putih supaya visible di atas orange). */}
        <StatusBar style={darkMode ? 'light' : 'dark'} translucent backgroundColor="transparent" />
        {/* Tema Terang/Gelap dari Profil → Tampilan (tidak mengikuti HP) */}
        <ThemeRoot>
        <MaintenanceGate>
          <ForceUpdateGate>
            <RootLayoutNav />
            {/* ECC Worship — mini-player global */}
            <MiniPlayer />
            {/* Update tidak wajib → popup sekali per versi (Nanti / Update) */}
            <SoftUpdatePrompt />
          </ForceUpdateGate>
        </MaintenanceGate>
        <ShareCardHost />
        {/* Crop gambar di dalam app (Android) — pengganti layar crop bawaan */}
        <ImageCropHost />
        <ToastContainer />
        {/* Momen perayaan 2.5.3 (check-in berhasil, doa terjawab, cap CKids) */}
        <CelebrationHost />
        {/* Popup pemberitahuan Els App (pengganti Alert sistem) */}
        <DialogContainer />
        {/* Splash beranimasi (sekali per buka app) — menutup sendiri ≤ 5,5 dtk, ketuk untuk lewati */}
        <AnimatedSplash />
        </ThemeRoot>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}

/**
 * AppEffects — pure side-effect component, no render. Tempat untuk hooks yang
 * butuh QueryClient context (mis. useAppConfig). Tidak bisa di RootLayout
 * karena PersistQueryClientProvider mount di JSX return RootLayout itu
 * sendiri — hook akan crash "No QueryClient set".
 */
function AppEffects() {
  // Sync auth user → error reporting context. Subscribe ke store supaya
  // update saat login/logout/refresh tanpa wire di setiap login site.
  const authUser = useAuthStore((s) => s.user);
  useEffect(() => {
    // Akun tanpa nomor HP (daftar dengan email) → kenali lewat kode jemaat.
    setReportingUser(authUser ? { noHp: authUser.noHp || (authUser.kode ? `kode:${authUser.kode}` : undefined) } : null);
  }, [authUser]);

  // Breadcrumb navigasi — supaya laporan error menunjukkan layar sebelumnya.
  const pathname = usePathname();
  useEffect(() => {
    if (pathname) addBreadcrumb(pathname, 'navigation');
  }, [pathname]);

  // Analitik anonim: pola halaman (mis. /event/[id]) tanpa grup (tabs)/(auth).
  const segments = useSegments() as string[];
  const screen = '/' + segments.filter((s) => !(s.startsWith('(') && s.endsWith(')')) && s !== 'index').join('/');
  useEffect(() => {
    void initAnalytics();
  }, []);
  useEffect(() => {
    trackScreen(screen);
  }, [screen]);
  const isGuest = useAuthStore((s) => s.isGuest);
  const hasToken = useAuthStore((s) => !!s.accessToken);
  useEffect(() => {
    setAnalyticsMode(hasToken && !isGuest ? 'login' : 'tamu');
  }, [hasToken, isGuest]);
  // Sesi berakhir otomatis (token kedaluwarsa → logout dari api client):
  // hentikan ECC Worship supaya tidak terus memutar & memanggil API tanpa akun.
  const hadToken = useRef(hasToken);
  useEffect(() => {
    if (hadToken.current && !hasToken) useWorshipPlayer.getState().close();
    hadToken.current = hasToken;
  }, [hasToken]);

  // Pre-warm /public/app-config — meskipun field-nya (faceMatchThreshold,
  // lowConfidenceWarnThreshold) sudah dormant pasca face login removal,
  // endpoint masih dipakai untuk telemetrySamplingRate + errorReportingEnabled
  // (general telemetry config). Hook call cukup untuk trigger cache prime.
  const appConfig = useAppConfig();
  useEffect(() => {
    setAnalyticsServerRate(appConfig.data.telemetrySamplingRate);
  }, [appConfig.data.telemetrySamplingRate]);
  // Aturan & teks app dari server (label tanpa build baru).
  useEffect(() => {
    applyAppRulesConfig(appConfig.data);
  }, [appConfig.data]);

  return null;
}

/**
 * MaintenanceGate — wrapper yang poll /public/maintenance.
 * Kalau isEnabled=true → full-screen blocking modal (no dismiss).
 * Kalau false/error/loading → render children normal app.
 *
 * Sengaja tidak blocking saat loading/error supaya app tidak stuck — kalau
 * gateway down, user lihat normal app UI (yang akan tampil network error
 * di per-query level). Hanya BLOCK kalau BE explicitly say maintenance ON.
 */
function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const { data, refetch, isFetching } = useMaintenanceMode();
  if (data?.isEnabled) {
    return <MaintenanceModal data={data} onRetry={refetch} checking={isFetching} />;
  }
  return <>{children}</>;
}

/**
 * ForceUpdateGate — block app kalau current version < minSupportedVersion.
 * BE return `forceUpdate: true` di `/public/app-version` kalau admin set
 * minVersion lebih tinggi dari current build.
 *
 * Tidak blocking saat loading/error (sama prinsip dengan MaintenanceGate) —
 * supaya app tidak stuck kalau network issue. Hanya BLOCK kalau BE explicit
 * forceUpdate=true.
 *
 * Data sudah pre-warmed di splash via prefetchAppVersion — kalau jaringan
 * sehat, decision instant available saat splash hide. Kalau jaringan flaky,
 * hook akan retry sendiri.
 */
function ForceUpdateGate({ children }: { children: React.ReactNode }) {
  const { data } = useAppVersion();
  if (data?.forceUpdate) {
    return <ForceUpdateModal data={data} />;
  }
  return <>{children}</>;
}

const ELS_DARK_THEME = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, primary: '#F97316', background: '#0F0F10', card: '#1C1C1E', border: '#2A2A2D', text: '#F5F5F5' },
};

function RootLayoutNav() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const jemaatId = useAuthStore((s) => s.user?.jemaatId);
  const needsOnboarding = useAuthStore((s) => s.user?.needsOnboarding === true);
  const segments = useSegments();
  const router = useRouter();
  const rehydrateEventFlow = useEventFlowStore((s) => s.hydrate);

  // Setelah ganti tema, UI di-mount ulang → buka lagi layar asal (mis. Tampilan).
  const afterThemeRoute = usePreferencesStore((s) => s.afterThemeRoute);
  const clearAfterThemeRoute = usePreferencesStore((s) => s.clearAfterThemeRoute);
  useEffect(() => {
    if (!afterThemeRoute || !isAuthenticated) return;
    const route = afterThemeRoute;
    clearAfterThemeRoute();
    const id = setTimeout(() => {
      router.push('/(tabs)/profile' as never);
      if (route !== '/(tabs)/profile') router.push(route as never);
    }, 50);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [afterThemeRoute, isAuthenticated]);

  // Auth-aware redirect logic.
  // Public routes yang allowed tanpa auth (T&C, Privacy linked dari welcome
  // screen) di-whitelist di sini supaya tidak kena redirect loop ke welcome.
  //
  // Note: segments[0] === 'auth' (tanpa kurung) adalah URL-level segment untuk
  // deeplink handler seperti /auth/email/verify (magic link). Ini BEDA dengan
  // '(auth)' group yang di-render di stack. Kita whitelist supaya deeplink
  // magic link bisa consume token TANPA session dulu.
  //
  // Onboarding gate: authed user dengan user.needsOnboarding=true di-force ke
  // /(auth)/onboarding sebelum bisa masuk main app. Legacy jemaat dari
  // Shiftsoft migration akan trigger flow ini first-login. Per BE notice
  // magic-link 2026-07-28.
  useEffect(() => {
    const inAuthGroup = segments[0] === '(auth)';
    const inOnboarding = inAuthGroup && (segments as string[])[1] === 'onboarding';
    const inPublicLegal = segments[0] === 'legal';
    // Cast: 'auth' segment adalah URL-level (file di app/auth/email/verify.tsx),
    // typed routes typegen belum tentu ada 'auth' di union — cast ke string.
    const inDeeplinkAuth = (segments[0] as string) === 'auth';
    const publicAllowed = inAuthGroup || inPublicLegal || inDeeplinkAuth;

    if (!isAuthenticated && !publicAllowed) {
      // Not authed, not on auth/legal screen → redirect ke welcome
      router.replace('/(auth)/welcome');
    } else if (isAuthenticated && needsOnboarding && !inOnboarding && !inDeeplinkAuth) {
      // Authed but wizard belum selesai → force ke onboarding.
      // Exception: inDeeplinkAuth supaya kalau user klik magic link ulang saat
      // sudah authed, verify screen tetap consume token + set needsOnboarding.
      router.replace('/(auth)/onboarding' as never);
    } else if (
      isAuthenticated &&
      inAuthGroup &&
      !inOnboarding &&
      !needsOnboarding &&
      // Baru selesai daftar → biarkan layar "Pendaftaran berhasil" tampil dulu.
      !((segments as string[])[1] === 'signup' && useSignupStore.getState().justRegistered)
    ) {
      // Authed, onboarding done, but on auth screen (welcome/login) → tabs
      router.replace('/(tabs)');
    }
  }, [isAuthenticated, needsOnboarding, segments, router]);

  // Re-hydrate event-flow + notifications stores saat jemaatId berubah
  // (login/logout/switch user) supaya data milik user yang benar di-load
  const rehydrateNotifications = useNotificationsStore((s) => s.hydrate);
  useEffect(() => {
    rehydrateEventFlow();
    rehydrateNotifications();
  }, [jemaatId, rehydrateEventFlow, rehydrateNotifications]);

  return (
    <ThemeProvider value={isDark() ? ELS_DARK_THEME : DefaultTheme}>
      {/* Simulasi di Els App (web, 2026-12): banner tetap "hanya lihat". */}
      <SimulasiBanner />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: isDark() ? '#0F0F10' : '#FFFFFF' } }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        {/* Magic link deeplink handler (ecc://auth/email/verify?token=xxx).
            File at app/auth/email/verify.tsx; routed via URL segment. */}
        <Stack.Screen name="auth/email/verify" />
      </Stack>
      {/* Kepatuhan no. 2 — minta persetujuan S&K/Privasi versi terbaru.
          Mode simulasi: tidak ditampilkan (persetujuan tidak bisa disimpan & bukan milik admin). */}
      {isSimulasi() ? null : <ConsentGate />}
      {/* Pengumuman dari Portal (Broadcast → Announcement) — popup sekali; simulasi: tidak (tidak bisa ditandai dibaca) */}
      {isSimulasi() ? null : <AnnouncementPopupHost />}
      {/* Push notifikasi (2.5.2): ketuk → buka layar, banner saat app terbuka, ajakan izin */}
      {isSimulasi() ? null : <PushHost />}
      {/* Chat realtime (2.5.2) */}
      {isSimulasi() ? null : <ChatHost />}
    </ThemeProvider>
  );
}
