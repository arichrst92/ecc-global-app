/**
 * Kartu acara online / hybrid (2.5.2) di detail event. Link dari server hanya ada saat
 * status OPEN (sudah waktunya, boleh melihat, dan — bila kehadiran dicatat — sudah self check-in).
 * Menekan "Gabung online" TIDAK mencatat kehadiran (self check-in tetap lewat tombolnya sendiri).
 */
import { Linking, Pressable, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Copy, Lock, Video } from 'lucide-react-native';

import { gx } from '@/theme/gradient';
import { useToast } from '@/components/ui/Toast';
import { formatInstantDate, localTime } from '@/utils/time';
import type { EventOnline } from '@/types/event';

export function EventOnlineCard({ online, guest }: { online: EventOnline; guest?: boolean }) {
  const { t, i18n } = useTranslation();
  const showToast = useToast((s) => s.show);
  const lang = i18n.language?.startsWith('en') ? 'en' : 'id';
  const at = (iso: string) => `${formatInstantDate(iso, lang)} ${localTime(iso)}`;
  const open = online.status === 'OPEN' && !!online.url;
  const sub =
    online.status === 'NOT_YET'
      ? t(online.needCheckin ? 'event.online_not_yet_checkin' : 'event.online_not_yet', { time: at(online.opensAt) })
      : online.status === 'ENDED'
        ? t('event.online_ended')
        : online.status === 'NEED_CHECKIN'
          ? guest
            ? t('event.online_need_login')
            : online.needRegister
              ? t('event.online_need_register')
              : t('event.online_need_checkin')
          : online.status === 'LOCKED'
            ? t('event.online_locked')
            : t('event.online_open', { time: at(online.closesAt) });

  return (
    <View className="bg-card rounded-2xl p-4 border border-neutral-100 gap-3">
      <View className="flex-row items-center gap-3">
        <View {...gx('w-10 h-10 rounded-xl bg-brand-500 items-center justify-center')}>
          {online.status === 'LOCKED' ? <Lock size={18} color="#FFFFFF" /> : <Video size={18} color="#FFFFFF" />}
        </View>
        <View className="flex-1 min-w-0">
          <Text className="text-sm font-bold text-neutral-900">
            {online.mode === 'HYBRID' ? t('event.online_title_hybrid') : t('event.online_title')}
          </Text>
          <Text className="text-xs text-neutral-600 mt-0.5">{sub}</Text>
        </View>
      </View>

      {open ? (
        <>
          {online.info ? (
            <View className="flex-row items-start gap-2 bg-neutral-50 rounded-xl p-3 border border-neutral-100">
              <Text selectable className="flex-1 text-xs text-neutral-700">
                {online.info}
              </Text>
              <Pressable
                hitSlop={10}
                accessibilityLabel={t('common.copy')}
                onPress={() => {
                  void Clipboard.setStringAsync(online.info ?? '');
                  showToast(t('event.online_copied'), 'success');
                }}
              >
                <Copy size={16} color="#737373" />
              </Pressable>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(online.url!).catch(() => showToast(t('event.online_open_failed'), 'error'))}
            {...gx('flex-row items-center justify-center gap-2 bg-brand-500 rounded-xl py-3 active:opacity-80')}
          >
            <Video size={16} color="#FFFFFF" />
            <Text className="text-sm font-bold text-white">{t('event.online_join')}</Text>
          </Pressable>
          {online.needCheckin ? (
            <View className="flex-row items-center gap-1.5">
              <CheckCircle2 size={13} color="#059669" />
              <Text className="text-[11px] text-emerald-700">{t('event.online_checked_in')}</Text>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
