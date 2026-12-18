/**
 * Chat (2.5.2): ikon di sebelah lonceng, tombol "Chat" dari fitur, host realtime.
 *
 * Aturan ikon: Chat = oranye terisi + gelembung + tulisan "Chat" (di dalam app);
 * WhatsApp = hijau bergaris + ikon telepon + panah keluar + tulisan "WhatsApp" (keluar app).
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ExternalLink, MessageSquare, Phone } from 'lucide-react-native';

import { getChatUnread, getRoomFor, type ChatJenis } from '@/api/chat';
import { useAuthStore } from '@/stores/auth.store';
import { useToast } from '@/components/ui/Toast';
import { ApiError } from '@/types/api';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';
import { onChatEvent, startChatSocket } from './socket';

export const CHAT_KEY = ['chat'] as const;

export function useChatUnread() {
  const authed = useAuthStore((s) => s.isAuthenticated && !s.isGuest && !!s.accessToken);
  return useQuery({ queryKey: [...CHAT_KEY, 'unread'], queryFn: getChatUnread, enabled: authed, refetchInterval: 120_000, staleTime: 20_000, retry: false });
}

/** Host di root: sambungan realtime + segarkan daftar/angka saat ada pesan. */
export function ChatHost() {
  const qc = useQueryClient();
  const u = useChatUnread();
  const enabled = !!u.data?.enabled;
  useEffect(() => {
    startChatSocket(enabled);
  }, [enabled]);
  useEffect(
    () =>
      onChatEvent((e) => {
        if (e.t === 'msg' || e.t === 'edit' || e.t === 'del' || e.t === 'read' || e.t === 'pin') {
          void qc.invalidateQueries({ queryKey: [...CHAT_KEY, 'unread'] });
          void qc.invalidateQueries({ queryKey: [...CHAT_KEY, 'rooms'] });
        }
      }),
    [qc],
  );
  return null;
}

/** Ikon Chat di sebelah lonceng (semua header yang punya lonceng). Tidak tampil bila chat dimatikan. */
export function ChatHeaderButton({ variant = 'dark', size = 20, badgeBorderColor }: { variant?: 'light' | 'dark'; size?: number; badgeBorderColor?: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const u = useChatUnread();
  if (!u.data?.enabled) return null;
  const n = u.data.unread;
  const isLight = variant === 'light';
  return (
    <Pressable
      onPress={() => router.push('/chat' as never)}
      className={`${isLight ? 'bg-white/15' : 'bg-neutral-100'} rounded-full p-2`}
      accessibilityLabel={t('chat.title')}
      accessibilityRole="button"
    >
      <MessageSquare size={size} color={isLight ? '#fff' : nc('#171717')} />
      {n > 0 ? (
        <View className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 items-center justify-center" style={{ borderWidth: 2, borderColor: badgeBorderColor ?? (isLight ? '#F97316' : nc('#F5F5F5')) }}>
          <Text className="text-[10px] font-bold text-white">{n > 99 ? '99+' : n}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Tombol "Chat" (oranye, terisi) — membuka / membuat percakapan dari fitur. */
export function ChatButton({
  jenis,
  refId,
  cabangId,
  label,
  mention,
  size = 'md',
  full,
  onHero,
}: {
  jenis: ChatJenis;
  refId: string;
  cabangId?: string | null;
  label?: string;
  mention?: { id: string; nama: string } | null;
  size?: 'sm' | 'md';
  full?: boolean;
  /** Di atas header oranye: tombol putih bertulisan oranye (tetap terbaca & beda dari latar). */
  onHero?: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const show = useToast((s) => s.show);
  const u = useChatUnread();
  const [busy, setBusy] = useState(false);
  if (!u.data?.enabled) return null;
  const go = async () => {
    setBusy(true);
    try {
      const r = await getRoomFor(jenis, refId, cabangId);
      const q = mention ? `?mention=${mention.id}&mentionName=${encodeURIComponent(mention.nama)}` : '';
      router.push(`/chat/${r.roomId}${q}` as never);
    } catch (e) {
      show(e instanceof ApiError ? e.message : t('error.generic'), 'error');
    } finally {
      setBusy(false);
    }
  };
  const h = size === 'sm' ? 'h-8 px-3' : 'h-10 px-4';
  const fg = onHero ? '#C2410C' : '#fff';
  const box = `${h} rounded-full flex-row items-center justify-center gap-1.5 ${full ? 'flex-1' : ''}`;
  const inner = (
    <>
      {busy ? <ActivityIndicator size="small" color={fg} /> : <MessageSquare size={size === 'sm' ? 13 : 15} color={fg} />}
      {/* flexShrink: label panjang dipotong "…" di dalam tombol, tidak keluar dari tombol */}
      <Text className={`${size === 'sm' ? 'text-[11.5px]' : 'text-[13px]'} font-extrabold ${onHero ? 'text-brand-700' : 'text-white'}`} numberOfLines={1} style={{ flexShrink: 1 }}>
        {label ?? t('chat.btn')}
      </Text>
    </>
  );
  if (onHero)
    return (
      <Pressable onPress={() => void go()} disabled={busy} accessibilityRole="button" accessibilityLabel={label ?? t('chat.btn')} className={`${box} bg-white`} style={full ? undefined : { flexShrink: 0 }}>
        {inner}
      </Pressable>
    );
  return (
    <Pressable
      onPress={() => void go()}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label ?? t('chat.btn')}
      {...gx(`${box} bg-brand-500`, full ? undefined : { flexShrink: 0 })}
    >
      {inner}
    </Pressable>
  );
}

/** Tombol WhatsApp (hijau bergaris, ikon telepon + panah keluar) — pasangan ChatButton. */
export function WhatsAppButton({ noHp, text, size = 'md', full }: { noHp: string; text?: string; size?: 'sm' | 'md'; full?: boolean }) {
  const d = noHp.replace(/\D/g, '').replace(/^0/, '62');
  const h = size === 'sm' ? 'h-8 px-3' : 'h-10 px-4';
  return (
    <Pressable
      onPress={() => Linking.openURL(`https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`).catch(() => {})}
      accessibilityRole="link"
      accessibilityLabel="WhatsApp"
      className={`${h} rounded-full bg-card border-[1.5px] border-green-700 flex-row items-center justify-center gap-1.5 ${full ? 'flex-1' : ''}`}
      style={{ flexShrink: 0 }}
    >
      <Phone size={size === 'sm' ? 13 : 15} color="#15803D" />
      <Text className={`${size === 'sm' ? 'text-[11.5px]' : 'text-[13px]'} font-extrabold text-green-700`}>WhatsApp</Text>
      <ExternalLink size={11} color="#15803D" />
    </Pressable>
  );
}
