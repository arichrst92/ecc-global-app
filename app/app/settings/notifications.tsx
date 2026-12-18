/**
 * Profil → Pengaturan → Notifikasi (2.5.2): status izin HP ini + saklar per
 * kategori push (disimpan di server, berlaku di semua HP). Izin HP dimatikan →
 * kartu kuning + "Buka pengaturan HP"; saklar diburamkan. Notifikasi tetap
 * tercatat di lonceng app.
 */
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Baby, Bell, BookOpen, CalendarDays, Hand, Home, Lock, Megaphone, MessageSquare, Settings, Ticket, Users } from 'lucide-react-native';

import { api } from '@/api/client';
import { useToast } from '@/components/ui/Toast';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';
import { PUSH_GROUPS, getPushPermission, registerPushIfGranted, requestPushPermission, type PushGroup, type PushPermission } from '@/features/push/push';

type Prefs = { groups: { key: PushGroup; muted: boolean }[]; devices: number };
const ICON: Record<PushGroup, typeof Bell> = {
  REMINDER: CalendarDays,
  IBADAH_EVENT: Ticket,
  FAMILY: Users,
  GROUP_HOMECELL: Home,
  MINISTRY: Hand,
  ROHANI: BookOpen,
  KIDS: Baby,
  OTHER: Megaphone,
  CHAT: MessageSquare,
};

export default function NotificationSettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const [perm, setPerm] = useState<{ status: PushPermission; canAskAgain: boolean } | null>(null);

  const refreshPerm = useCallback(() => {
    void getPushPermission().then((p) => {
      setPerm(p);
      if (p.status === 'granted') void registerPushIfGranted(true);
    });
  }, []);
  useEffect(() => {
    refreshPerm();
    const s = AppState.addEventListener('change', (st) => st === 'active' && refreshPerm());
    return () => s.remove();
  }, [refreshPerm]);

  const q = useQuery({ queryKey: ['push', 'prefs'], queryFn: () => api.get<Prefs>('/admin/me/push/prefs') });
  const save = useMutation({
    mutationFn: (muted: PushGroup[]) => api.put<Prefs>('/admin/me/push/prefs', { muted }),
    onMutate: async (muted) => {
      const prev = qc.getQueryData<Prefs>(['push', 'prefs']);
      if (prev) qc.setQueryData<Prefs>(['push', 'prefs'], { ...prev, groups: prev.groups.map((g) => ({ ...g, muted: muted.includes(g.key) })) });
      return { prev };
    },
    onError: (e, _m, ctx) => {
      if (ctx?.prev) qc.setQueryData(['push', 'prefs'], ctx.prev);
      showToast(e instanceof ApiError ? e.message : t('error.generic'), 'error');
    },
  });

  const granted = perm?.status === 'granted';
  const groups = q.data?.groups ?? PUSH_GROUPS.map((key) => ({ key, muted: false }));
  const toggle = (key: PushGroup, on: boolean) => {
    const muted = groups.filter((g) => (g.key === key ? !on : g.muted)).map((g) => g.key);
    save.mutate(muted);
  };
  const enable = async () => {
    if (perm?.status === 'denied' && !perm.canAskAgain) {
      void Linking.openSettings();
      return;
    }
    const r = await requestPushPermission();
    if (r !== 'granted') void Linking.openSettings();
    refreshPerm();
  };

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2 flex-row items-center gap-2">
          <Pressable onPress={() => goBack(router)} className="w-10 h-10 items-center justify-center">
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          <Text className="text-base font-bold text-neutral-900 flex-1">{t('push.menu')}</Text>
        </View>
      </SafeAreaView>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32, gap: 12 }}>
        {!perm ? (
          <ActivityIndicator color="#F97316" />
        ) : granted ? (
          <View className="bg-card rounded-2xl border border-neutral-100 p-3 flex-row items-center gap-3">
            <View {...gx('w-10 h-10 rounded-xl bg-brand-500 items-center justify-center')}>
              <Bell size={18} color="#fff" />
            </View>
            <View className="flex-1 min-w-0">
              <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                {t('push.device_title')}
              </Text>
              <Text className="text-[11px] font-bold text-emerald-600">● {t('push.device_on')}</Text>
            </View>
            <Pressable onPress={() => void Linking.openSettings()} hitSlop={8} className="flex-row items-center gap-1" style={{ flexShrink: 0 }}>
              <Settings size={14} color={nc('#737373')} />
              <Text className="text-[11px] font-semibold text-neutral-500">{t('push.os_settings_short')}</Text>
            </Pressable>
          </View>
        ) : perm.status === 'unavailable' ? (
          <View className="bg-neutral-100 rounded-2xl p-3">
            <Text className="text-xs text-neutral-600">{t('push.unavailable')}</Text>
          </View>
        ) : (
          <View className="bg-amber-50 border border-amber-200 rounded-2xl p-3">
            <View className="flex-row items-center gap-3">
              <View className="w-10 h-10 rounded-xl bg-amber-500 items-center justify-center">
                <Bell size={18} color="#fff" />
              </View>
              <View className="flex-1 min-w-0">
                <Text className="text-[13px] font-bold text-amber-900" numberOfLines={2}>
                  {perm.status === 'denied' ? t('push.off_title') : t('push.not_yet_title')}
                </Text>
                <Text className="text-[11px] text-amber-800 leading-4">{t('push.off_body')}</Text>
              </View>
            </View>
            <Pressable onPress={() => void enable()} {...gx('mt-2.5 h-10 rounded-xl bg-brand-500 flex-row items-center justify-center gap-1.5')}>
              {perm.status === 'denied' ? <Settings size={15} color="#fff" /> : <Bell size={15} color="#fff" />}
              <Text className="text-xs font-extrabold text-white">{perm.status === 'denied' ? t('push.open_os_settings') : t('push.prompt_enable')}</Text>
            </Pressable>
          </View>
        )}

        <Text className="text-[10.5px] font-extrabold text-neutral-500 uppercase tracking-wider mt-1 px-1">{t('push.send_to_my_phone')}</Text>
        <View className="bg-card rounded-2xl border border-neutral-100" style={granted ? undefined : { opacity: 0.45 }} pointerEvents={granted ? 'auto' : 'none'}>
          {groups.map((g, i) => {
            const Icon = ICON[g.key] ?? Bell;
            return (
              <View key={g.key} className={`flex-row items-center gap-3 px-3 py-2.5 ${i ? 'border-t border-neutral-100' : ''}`}>
                <View {...gx('w-8 h-8 rounded-[10px] bg-brand-500 items-center justify-center')}>
                  <Icon size={16} color="#fff" />
                </View>
                <View className="flex-1 min-w-0">
                  <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                    {t(`push.group_${g.key}`)}
                  </Text>
                  <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                    {t(`push.group_${g.key}_sub`)}
                  </Text>
                </View>
                <Switch value={!g.muted} onValueChange={(v) => toggle(g.key, v)} disabled={!granted || !q.data} trackColor={{ true: '#F97316', false: nc('#D4D4D4') }} thumbColor="#fff" />
              </View>
            );
          })}
        </View>
        <View className="flex-row items-start gap-2 bg-neutral-100 rounded-2xl px-3 py-2.5">
          <Lock size={14} color={nc('#525252')} />
          <Text className="flex-1 text-[11px] text-neutral-600 leading-4">{t('push.privacy_note')}</Text>
        </View>
      </ScrollView>
    </View>
  );
}
