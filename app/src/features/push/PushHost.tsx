/**
 * Push notifikasi (2.5.2) di root layout:
 *  - pasang penangan notifikasi & daftarkan HP saat login (bila izin sudah ada)
 *  - ketuk push (app tertutup / latar belakang) → tandai dibaca → buka layar tujuan
 *    (belum login → setelah login; tujuan tak dikenal → daftar lonceng)
 *  - push saat app terbuka → banner kecil di atas (bisa diketuk)
 *  - ajakan menyalakan notifikasi (sekali setelah login; "Nanti saja" → 14 hari)
 *  - angka di ikon app = notifikasi belum dibaca
 */
import { invalidateForNotif } from '@/lib/pushInvalidate';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Platform, Pressable, Text, View } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import * as WebBrowser from 'expo-web-browser';
import { Bell, CalendarDays, Hand, Megaphone, Users, X } from 'lucide-react-native';

import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { api } from '@/api/client';
import { markNotificationRead } from '@/api/notification';
import { useChatUnread } from '@/features/chat/ChatBits';
import { useNotificationBadge } from '@/hooks/useNotifications';
import { CKIDS_KEYS, CKIDS_NOTIF_TYPES } from '@/hooks/useCKids';
import { useAuthStore } from '@/stores/auth.store';
import { resolveNotifRoute } from '@/utils/notifRouting';
import type { InAppNotification } from '@/types/notification';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';
import {
  installNotificationHandler,
  loadNotifications,
  registerPushIfGranted,
  requestPushPermission,
  setAppBadge,
  shouldShowPushPrompt,
  snoozePushPrompt,
  usePushBanner,
  type PushData,
} from './push';

export function PushHost() {
  const router = useRouter();
  const segments = useSegments();
  const qc = useQueryClient();
  const isAuthed = useAuthStore((s) => s.isAuthenticated && !s.isGuest);
  const needsOnboarding = useAuthStore((s) => s.user?.needsOnboarding === true);
  const ready = isAuthed && !needsOnboarding;
  const pending = useRef<PushData | null>(null);
  const handled = useRef(new Set<string>());
  const [prompt, setPrompt] = useState(false);

  const open = useCallback(
    (data: PushData) => {
      if (data.notificationId) {
        void markNotificationRead(data.notificationId)
          .catch(() => {})
          .finally(() => void qc.invalidateQueries({ queryKey: ['notifications'] }));
      }
      if (data.broadcastId) void api.post('/admin/me/push/opened', { broadcastId: data.broadcastId }).catch(() => {});
      if (data.url && /^https:\/\//i.test(data.url)) {
        void WebBrowser.openBrowserAsync(data.url, { toolbarColor: '#F97316', showTitle: true }).catch(() => {});
        return;
      }
      const route =
        resolveNotifRoute({
          id: data.notificationId ?? '',
          jemaatId: '',
          type: (data.type ?? 'ANNOUNCEMENT') as InAppNotification['type'],
          title: '',
          body: '',
          actionUrl: data.actionUrl ?? null,
          metadata: (data.metadata ?? null) as InAppNotification['metadata'],
          readAt: null,
          createdAt: '',
        }) ?? '/notifications';
      router.push(route as never);
    },
    [qc, router],
  );

  // Penangan + pendengar ketukan.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let sub: { remove: () => void } | null = null;
    void (async () => {
      await installNotificationHandler();
      const Nt = await loadNotifications();
      if (!Nt) return;
      const onResponse = (r: { notification: { request: { identifier: string; content: { data: unknown }; trigger: unknown } } }) => {
        const id = r.notification.request.identifier;
        if (handled.current.has(id)) return;
        handled.current.add(id);
        if ((r.notification.request.trigger as { type?: string } | null)?.type !== 'push') {
          // Notifikasi lokal (pengingat Bible 365) membawa data.url rute app.
          const u = (r.notification.request.content.data as { url?: string } | null)?.url;
          if (u && u.startsWith('/')) router.push(u as never);
          return;
        }
        pending.current = (r.notification.request.content.data ?? {}) as PushData;
      };
      sub = Nt.addNotificationResponseReceivedListener(onResponse as never);
      const last = await Nt.getLastNotificationResponseAsync().catch(() => null);
      if (last) onResponse(last as never);
    })();
    return () => sub?.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Buka tujuan yang tertunda begitu sudah login & di dalam app.
  const inTabsOrScreen = segments[0] !== '(auth)';
  useEffect(() => {
    if (!ready || !inTabsOrScreen) return;
    const tick = setInterval(() => {
      const d = pending.current;
      if (!d) return;
      pending.current = null;
      open(d);
    }, 400);
    return () => clearInterval(tick);
  }, [ready, inTabsOrScreen, open]);

  // Daftarkan HP saat login & saat app kembali ke depan (izin bisa berubah di pengaturan HP).
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    void registerPushIfGranted();
    const s = AppState.addEventListener('change', (st) => {
      if (st === 'active') void registerPushIfGranted();
    });
    return () => s.remove();
  }, [ready]);

  // Ajakan sekali setelah login (di halaman utama, jeda 4 detik).
  const onTabs = segments[0] === '(tabs)';
  useEffect(() => {
    if (!ready || !onTabs || Platform.OS === 'web') return;
    let alive = true;
    const t = setTimeout(() => {
      void shouldShowPushPrompt().then((v) => alive && v && setPrompt(true));
    }, 4000);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [ready, onTabs]);

  // Angka di ikon app = lonceng + chat belum dibaca (sama dengan angka dari server di push).
  const badge = useNotificationBadge();
  // Notifikasi baru masuk (juga tanpa izin push, lewat lonceng) → point CKids bisa berubah.
  const lastUnread = useRef<number | null>(null);
  useEffect(() => {
    const n = badge.data?.count;
    if (n == null) return;
    if (lastUnread.current != null && n > lastUnread.current) void qc.invalidateQueries({ queryKey: CKIDS_KEYS.all });
    lastUnread.current = n;
  }, [badge.data?.count, qc]);
  const chat = useChatUnread();
  const chatN = chat.data?.enabled ? (chat.data.unread ?? 0) : 0;
  useEffect(() => {
    if (!isAuthed) void setAppBadge(0);
    else if (badge.data) void setAppBadge((badge.data.count ?? 0) + chatN);
  }, [badge.data, chatN, isAuthed]);

  return (
    <>
      <PushBanner onOpen={open} />
      {prompt ? <PushPromptModal onClose={() => setPrompt(false)} /> : null}
    </>
  );
}

function PushBanner({ onOpen }: { onOpen: (d: PushData) => void }) {
  const item = usePushBanner((s) => s.item);
  const hide = usePushBanner((s) => s.hide);
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(-160)).current;
  const qc = useQueryClient();

  useEffect(() => {
    if (!item) return;
    void qc.invalidateQueries({ queryKey: ['notifications'] });
    // Point / check-in / tukar hadiah CKids → saldo & riwayat langsung dimuat ulang.
    if (CKIDS_NOTIF_TYPES.has(String(item.data?.type ?? ''))) void qc.invalidateQueries({ queryKey: CKIDS_KEYS.all });
    // Data terkait push ini (tiket, jadwal pelayanan, kabar, dll.) ikut diperbarui di layar yang terbuka.
    invalidateForNotif(qc, String(item.data?.type ?? ''));
    Animated.spring(y, { toValue: 0, useNativeDriver: true, friction: 8 }).start();
    const t = setTimeout(() => hide(), 5000);
    return () => clearTimeout(t);
  }, [item, y, hide, qc]);
  useEffect(() => {
    if (!item) y.setValue(-160);
  }, [item, y]);

  if (!item) return null;
  return (
    <Animated.View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 6, left: 10, right: 10, zIndex: 9999, elevation: 12, transform: [{ translateY: y }] }}>
      <Pressable
        onPress={() => {
          hide();
          onOpen(item.data);
        }}
        className="bg-card rounded-2xl border border-neutral-100 px-3 py-2.5 flex-row items-start gap-2.5"
        style={{ shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }}
      >
        <View {...gx('w-9 h-9 rounded-xl bg-brand-500 items-center justify-center')}>
          <Bell size={17} color="#fff" />
        </View>
        <View className="flex-1 min-w-0">
          <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
            {item.title}
          </Text>
          <Text className="text-xs text-neutral-600 leading-4" numberOfLines={2}>
            {item.body}
          </Text>
        </View>
        <Pressable onPress={hide} hitSlop={10} className="pt-0.5">
          <X size={16} color={nc('#A3A3A3')} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

function PushPromptModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const later = () => {
    void snoozePushPrompt();
    onClose();
  };
  const enable = async () => {
    setBusy(true);
    await snoozePushPrompt(); // ditolak di dialog HP → tidak ditanya lagi 14 hari
    await requestPushPermission();
    setBusy(false);
    onClose();
  };
  const rows = [
    { Icon: CalendarDays, title: t('push.prompt_r1'), sub: t('push.prompt_r1_sub') },
    { Icon: Users, title: t('push.prompt_r2'), sub: t('push.prompt_r2_sub') },
    { Icon: Hand, title: t('push.prompt_r3'), sub: t('push.prompt_r3_sub') },
    { Icon: Megaphone, title: t('push.prompt_r4'), sub: t('push.prompt_r4_sub') },
  ];
  return (
    <Modal visible animationType="slide" onRequestClose={later}>
      <View className="flex-1 bg-neutral-50 px-5" style={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }}>
        <View className="items-center">
          <View {...gx('w-[76px] h-[76px] rounded-[24px] bg-brand-500 items-center justify-center')}>
            <Bell size={36} color="#fff" />
          </View>
          <Text className="text-xl font-extrabold text-neutral-900 mt-4 text-center">{t('push.prompt_title')}</Text>
          <Text className="text-[13px] text-neutral-600 mt-1.5 text-center leading-5">{t('push.prompt_body')}</Text>
        </View>
        <View className="bg-card rounded-2xl border border-neutral-100 mt-5">
          {rows.map(({ Icon, title, sub }, i) => (
            <View key={title} className={`flex-row items-center gap-3 px-3 py-2.5 ${i ? 'border-t border-neutral-100' : ''}`}>
              <View {...gx('w-8 h-8 rounded-[10px] bg-brand-500 items-center justify-center')}>
                <Icon size={16} color="#fff" />
              </View>
              <View className="flex-1 min-w-0">
                <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                  {title}
                </Text>
                <Text className="text-[11px] text-neutral-500" numberOfLines={2}>
                  {sub}
                </Text>
              </View>
            </View>
          ))}
        </View>
        <View className="flex-1" />
        <Button label={t('push.prompt_enable')} onPress={() => void enable()} loading={busy} fullWidth size="lg" />
        <Pressable onPress={later} disabled={busy} className="h-11 items-center justify-center mt-1">
          <Text className="text-sm font-semibold text-neutral-500">{t('push.prompt_later')}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}
