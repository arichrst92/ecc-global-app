/**
 * Kotak chat (2.5.2) — dibuka dari ikon Chat di sebelah lonceng.
 * Tab: Semua / Ruang (homecell, pelayanan, group, admin) / Pribadi (dengan petugas).
 * Waktu pesan memakai zona waktu HP.
 */
import { useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, BellOff, Hand, Heart, Home, Lock, MessageSquare, Users } from 'lucide-react-native';

import { clearChat, listChatRooms, type ChatRoomRow } from '@/api/chat';
import { Avatar } from '@/components/ui/Avatar';
import { appAlert } from '@/components/ui/AppDialog';
import { useToast } from '@/components/ui/Toast';
import { CHAT_KEY } from '@/features/chat/ChatBits';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';
import { PullRefreshControl } from '@/components/ui/PullRefreshControl';
import { ElsEmptyIcon } from '@/components/ui/ElsEmptyIcon';
import { SkeletonList } from '@/components/ui/Skeleton';
import { FadeIn } from '@/components/ui/FadeIn';

type Scope = 'semua' | 'ruang' | 'pribadi';

function listTime(iso: string, lang: string) {
  const d = new Date(iso);
  const loc = lang.startsWith('en') ? 'en-GB' : 'id-ID';
  if (d.toDateString() === new Date().toDateString()) return d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date(Date.now() - 86_400_000).toDateString()) return lang.startsWith('en') ? 'Yesterday' : 'Kemarin';
  return d.toLocaleDateString(loc, { day: 'numeric', month: 'short' });
}

export default function ChatInbox() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [scope, setScope] = useState<Scope>('semua');
  const q = useQuery({ queryKey: [...CHAT_KEY, 'rooms', scope], queryFn: () => listChatRooms(scope), refetchInterval: 60_000 });
  const rows = q.data ?? [];
  const qc = useQueryClient();
  const show = useToast((s) => s.show);
  // Hapus chat pribadi (untuk saya saja) — tekan lama baris percakapan.
  const clear = useMutation({
    mutationFn: (id: string) => clearChat(id),
    onSuccess: () => {
      show(t('chat.cleared'), 'success');
      void qc.invalidateQueries({ queryKey: CHAT_KEY });
    },
    onError: (e) => show(e instanceof ApiError ? e.message : t('error.generic'), 'error'),
  });
  const askClear = (r: ChatRoomRow) =>
    appAlert(t('chat.clear_title'), t('chat.clear_body', { name: r.title }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('chat.clear'), style: 'destructive', onPress: () => clear.mutate(r.id) },
    ]);

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2 flex-row items-center gap-2">
          <Pressable onPress={() => goBack(router)} className="w-10 h-10 items-center justify-center">
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          <Text className="text-base font-bold text-neutral-900 flex-1">{t('chat.title')}</Text>
        </View>
        <View className="flex-row gap-1.5 px-4 pb-2.5">
          {(['semua', 'ruang', 'pribadi'] as const).map((s) => (
            <Pressable key={s} onPress={() => setScope(s)} {...gx(`px-3 py-1.5 rounded-full border ${scope === s ? 'bg-brand-500 border-transparent' : 'bg-card border-neutral-200'}`)}>
              <Text className={`text-xs ${scope === s ? 'text-white font-bold' : 'text-neutral-600'}`}>{t(`chat.tab_${s}`)}</Text>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
      {q.isPending ? (
        <View className="px-4 pt-3">
          <SkeletonList variant="row" count={7} gap={8} />
        </View>
      ) : q.isError ? (
        <Text className="text-sm text-red-600 text-center mt-8 px-6">{q.error instanceof ApiError ? q.error.message : t('error.generic')}</Text>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 24, gap: 8, flexGrow: 1 }}
          refreshControl={<PullRefreshControl onRefresh={() => q.refetch()} tintColor="#F97316" />}
          ListEmptyComponent={
            <View className="items-center py-14 px-6">
              <ElsEmptyIcon size={56} />
              <Text className="text-sm font-semibold text-neutral-800 mt-3 text-center">{t('chat.empty_title')}</Text>
              <Text className="text-xs text-neutral-500 mt-1 text-center leading-5">{t('chat.empty_body')}</Text>
            </View>
          }
          ListHeaderComponent={
            scope === 'pribadi' && rows.some((r) => r.bisaHapus) ? (
              <Text className="text-[11px] text-neutral-500 text-center mb-0.5">{t('chat.clear_hint')}</Text>
            ) : null
          }
          renderItem={({ item, index }) => (
            <FadeIn index={index}>
              <Row
                r={item}
                lang={i18n.language}
                onPress={() => router.push(`/chat/${item.id}` as never)}
                onLongPress={item.bisaHapus ? () => askClear(item) : undefined}
              />
            </FadeIn>
          )}
        />
      )}
    </View>
  );
}

function Row({ r, lang, onPress, onLongPress }: { r: ChatRoomRow; lang: string; onPress: () => void; onLongPress?: () => void }) {
  const Icon = r.jenis === 'KELUARGA' ? Heart : r.jenis === 'HOMECELL' ? Home : r.jenis.startsWith('PELAYANAN') ? Hand : r.ruang ? Users : MessageSquare;
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} delayLongPress={350} className="bg-card border border-neutral-100 rounded-2xl px-3 py-2.5 flex-row items-center gap-3 active:bg-neutral-50">
      {r.ruang ? (
        <View {...gx('w-10 h-10 rounded-xl bg-brand-500 items-center justify-center')}>
          <Icon size={18} color="#fff" />
        </View>
      ) : r.avatar ? (
        // Percakapan pribadi: foto profil lawan chat (inisial bila tanpa foto).
        <Avatar name={r.avatar.nama} fotoUrl={r.avatar.fotoUrl} size={40} />
      ) : (
        <View {...gx('w-10 h-10 rounded-full bg-brand-500 items-center justify-center')}>
          <Icon size={18} color="#fff" />
        </View>
      )}
      <View className="flex-1 min-w-0">
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 text-[13.5px] font-bold text-neutral-900" numberOfLines={1}>
            {r.title}
          </Text>
          <Text className="text-[10px] text-neutral-400" style={{ flexShrink: 0 }}>
            {r.lastMessage ? listTime(r.lastMessage.at, lang) : ''}
          </Text>
        </View>
        <View className="flex-row items-center gap-1.5 mt-0.5">
          {r.ditutup ? <Lock size={11} color={nc('#A3A3A3')} /> : null}
          <Text className="flex-1 text-[11.5px] text-neutral-500" numberOfLines={1}>
            {r.lastMessage ? `${r.lastMessage.senderName ? `${r.lastMessage.senderName}: ` : ''}${r.lastMessage.preview}` : '—'}
          </Text>
          {r.muted ? <BellOff size={12} color={nc('#A3A3A3')} /> : null}
          {r.mention ? <Text className="text-[11px] font-extrabold text-brand-700">@</Text> : null}
          {r.unread > 0 ? (
            <View className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 items-center justify-center" style={{ flexShrink: 0 }}>
              <Text className="text-[10px] font-bold text-white">{r.unread > 99 ? '99+' : r.unread}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
