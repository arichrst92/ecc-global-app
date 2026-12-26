/**
 * Notifications screen — real BE-backed feed via /admin/me/notifications.
 * Per BE notice `backend-notice-in-app-notifications.md` (2026-08-03).
 *
 * Features:
 * - Cursor-based infinite scroll
 * - Group by Today / Yesterday / Earlier
 * - Tap notif → mark read + navigate ke actionUrl
 * - Header action: Mark all read
 * - Empty state
 *
 * Previous version pakai local zustand `notifications.store` — di-deprecate
 * karena BE deliver real in-app feed.
 */
import { useMemo } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  Archive,
  ArrowLeft,
  Baby,
  Bell,
  CheckCheck,
  Eye,
  Gift,
  Handshake,
  Home,
  MapPin,
  MapPinOff,
  Megaphone,
  Settings,
  Sliders,
  Star,
  Ticket,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react-native';

import {
  useFlatNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from '@/hooks/useNotifications';
import {
  notifIconColors,
  notifIconKey,
  resolveNotifRoute,
  type NotifIconKey,
} from '@/utils/notifRouting';
import type { InAppNotification } from '@/types/notification';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';
import { PullRefreshControl } from '@/components/ui/PullRefreshControl';
import { ElsEmptyIcon } from '@/components/ui/ElsEmptyIcon';
import { SkeletonList } from '@/components/ui/Skeleton';
import { FadeIn } from '@/components/ui/FadeIn';

/* ==============================================================
 * ICON RENDERER
 * ============================================================== */
function NotifIcon({ iconKey, color }: { iconKey: NotifIconKey; color: string }) {
  switch (iconKey) {
    case 'baby-check':
      return <Baby size={18} color={color} />;
    case 'handshake':
      return <Handshake size={18} color={color} />;
    case 'gift':
      return <Gift size={18} color={color} />;
    case 'star':
      return <Star size={18} color={color} />;
    case 'sliders':
      return <Sliders size={18} color={color} />;
    case 'family':
      return <Users size={18} color={color} />;
    case 'group-add':
      return <UserPlus size={18} color={color} />;
    case 'group-remove':
      return <UserX size={18} color={color} />;
    case 'archive':
      return <Archive size={18} color={color} />;
    case 'ticket-plus':
    case 'ticket-check':
    case 'ticket-qr':
      return <Ticket size={18} color={color} />;
    case 'home-check':
      return <Home size={18} color={color} />;
    case 'user-eye':
      return <Eye size={18} color={color} />;
    case 'map-check':
      return <MapPin size={18} color={color} />;
    case 'map-x':
      return <MapPinOff size={18} color={color} />;
    case 'megaphone':
      return <Megaphone size={18} color={color} />;
    default:
      return <Bell size={18} color={color} />;
  }
}

/**
 * 2.5.2: kotak ikon bergradien + ikon putih. Warna pastel dari notifIconColors (bg-amber-50, …)
 * → gradien warna yang sama (purple → violet, cyan → sky, orange → oranye brand).
 */
const SOLID: Record<string, string> = { purple: 'violet', cyan: 'sky', orange: 'brand' };
function solidBg(bgClass: string): string {
  const c = /bg-([a-z]+)-/.exec(bgClass)?.[1] ?? 'brand';
  return `bg-${SOLID[c] ?? c}-500`;
}

/* ==============================================================
 * TIME AGO
 * ============================================================== */
type TFn = (key: string, opts?: { count?: number }) => string;

function timeAgo(iso: string, t: TFn): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1) return t('notifications.now');
  if (m < 60) return t('notifications.minutes_ago', { count: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('notifications.hours_ago', { count: h });
  const d = Math.floor(h / 24);
  return t('notifications.days_ago', { count: d });
}

/* ==============================================================
 * GROUP BY DATE
 * ============================================================== */
type Section = { title: string; data: InAppNotification[] };

function groupSections(items: InAppNotification[], t: TFn): Section[] {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterday = today - 24 * 60 * 60 * 1000;

  const buckets = { today: [] as InAppNotification[], yesterday: [] as InAppNotification[], earlier: [] as InAppNotification[] };
  for (const n of items) {
    const ts = new Date(n.createdAt).getTime();
    if (ts >= today) buckets.today.push(n);
    else if (ts >= yesterday) buckets.yesterday.push(n);
    else buckets.earlier.push(n);
  }

  const sections: Section[] = [];
  if (buckets.today.length)
    sections.push({ title: t('notifications.section_today'), data: buckets.today });
  if (buckets.yesterday.length)
    sections.push({ title: t('notifications.section_yesterday'), data: buckets.yesterday });
  if (buckets.earlier.length)
    sections.push({ title: t('notifications.section_earlier'), data: buckets.earlier });
  return sections;
}

/* ==============================================================
 * MAIN SCREEN
 * ============================================================== */
export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const router = useRouter();

  const query = useFlatNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const items = query.items;
  const hasUnread = items.some((n) => !n.readAt);

  const sections = useMemo(() => groupSections(items, t as TFn), [items, t]);

  // Flatten sections back to a single list with header rows untuk FlatList.
  const listData = useMemo(() => {
    const rows: (| { kind: 'section'; title: string }
      | { kind: 'row'; notif: InAppNotification })[] = [];
    for (const s of sections) {
      rows.push({ kind: 'section', title: s.title });
      for (const n of s.data) rows.push({ kind: 'row', notif: n });
    }
    return rows;
  }, [sections]);

  function handleTap(notif: InAppNotification) {
    if (!notif.readAt) markRead.mutate(notif.id);
    // Push dari Portal dengan tujuan "Tautan" (2.5.2) → buka di browser dalam app.
    const url = typeof notif.metadata?.url === 'string' ? notif.metadata.url : null;
    if (url && /^https:\/\//i.test(url)) {
      void WebBrowser.openBrowserAsync(url, { toolbarColor: '#F97316', showTitle: true }).catch(() => {});
      return;
    }
    const route = resolveNotifRoute(notif);
    if (route) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      router.push(route as any);
    }
  }

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2 flex-row items-center gap-2">
          <Pressable
            onPress={() => goBack(router)}
            className="w-10 h-10 items-center justify-center"
            accessibilityLabel={t('common.back')}
          >
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          <Text className="flex-1 text-base font-bold text-neutral-900" numberOfLines={1}>
            {t('notifications.title')}
          </Text>
          {hasUnread ? (
            <Pressable
              onPress={() => markAllRead.mutate()}
              {...gx('flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-500 flex-shrink')}
              disabled={markAllRead.isPending}
            >
              <CheckCheck size={14} color="#FFFFFF" />
              <Text className="text-xs font-semibold text-white flex-shrink" numberOfLines={1}>
                {t('notifications.mark_all_read')}
              </Text>
            </Pressable>
          ) : null}
          {/* Pengaturan notifikasi (2.5.2): jenis push yang diterima, izin HP */}
          <Pressable
            onPress={() => router.push('/settings/notifications' as never)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('push.menu')}
            {...gx('w-9 h-9 rounded-full bg-brand-500 items-center justify-center')}
          >
            <Settings size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </SafeAreaView>

      {query.isPending ? (
        <View className="px-4 pt-3">
          <SkeletonList variant="row" count={8} gap={8} />
        </View>
      ) : query.isError ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-sm text-red-600 text-center mb-3">
            {t('error.generic')}
          </Text>
          <Pressable onPress={() => query.refetch()}>
            <Text className="text-sm font-bold text-brand-600">
              {t('common.retry')}
            </Text>
          </Pressable>
        </View>
      ) : items.length === 0 ? (
        <EmptyState />
      ) : (
        <FlatList
          data={listData}
          keyExtractor={(item, idx) =>
            item.kind === 'section' ? `s-${item.title}-${idx}` : `n-${item.notif.id}`
          }
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: insets.bottom + 32 }}
          refreshControl={<PullRefreshControl onRefresh={() => query.refetch()} />}
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) {
              query.fetchNextPage();
            }
          }}
          renderItem={({ item, index }) => {
            if (item.kind === 'section') {
              return (
                <Text className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider mt-4 mb-2 px-1">
                  {item.title}
                </Text>
              );
            }
            return (
              <FadeIn index={index}>
                <NotifRow item={item.notif} onPress={() => handleTap(item.notif)} />
              </FadeIn>
            );
          }}
          ListFooterComponent={
            query.isFetchingNextPage ? (
              <View className="py-4 items-center">
                <ActivityIndicator color="#F97316" size="small" />
              </View>
            ) : null
          }
          ItemSeparatorComponent={() => <View className="h-2" />}
        />
      )}
    </View>
  );
}

/* ==============================================================
 * NOTIFICATION ROW
 * ============================================================== */
function NotifRow({
  item,
  onPress,
}: {
  item: InAppNotification;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const iconKey = notifIconKey(item.type);
  const colors = notifIconColors(iconKey);
  const isUnread = !item.readAt;

  return (
    <Pressable
      onPress={onPress}
      className={`p-3 rounded-2xl flex-row items-start gap-3 ${
        isUnread
          ? 'bg-brand-50 border border-brand-100'
          : 'bg-card border border-neutral-100'
      }`}
    >
      <View {...gx(`w-10 h-10 rounded-xl ${solidBg(colors.bgClass)} items-center justify-center`)}>
        <NotifIcon iconKey={iconKey} color="#FFFFFF" />
      </View>
      <View className="flex-1 min-w-0">
        {item.type === 'ANNOUNCEMENT' ? (
          <Text className="text-[10px] font-bold text-brand-700 uppercase tracking-wider">{t('announcement.label')}</Text>
        ) : null}
        <View className="flex-row items-start gap-2">
          <Text
            className={`flex-1 text-sm font-semibold ${
              isUnread ? 'text-neutral-900' : 'text-neutral-700'
            }`}
            numberOfLines={1}
          >
            {item.title}
          </Text>
          <Text className="text-[10px] text-neutral-400">
            {timeAgo(item.createdAt, t as TFn)}
          </Text>
        </View>
        <Text
          className={`text-xs mt-0.5 ${
            isUnread ? 'text-neutral-700' : 'text-neutral-500'
          }`}
          numberOfLines={2}
        >
          {item.body}
        </Text>
      </View>
      {isUnread ? (
        <View {...gx('w-2 h-2 rounded-full bg-brand-500 mt-1')} />
      ) : null}
    </Pressable>
  );
}

/* ==============================================================
 * EMPTY STATE
 * ============================================================== */
function EmptyState() {
  const { t } = useTranslation();
  return (
    <View className="flex-1 items-center justify-center px-8">
      <ElsEmptyIcon size={80} className="mb-4" />
      <Text className="text-lg font-semibold text-neutral-700">
        {t('notifications.empty_title')}
      </Text>
      <Text className="text-sm text-neutral-500 text-center mt-1">
        {t('notifications.empty_msg')}
      </Text>
    </View>
  );
}
