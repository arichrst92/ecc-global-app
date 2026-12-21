/**
 * Chat keluarga (2.5.2): kartu di halaman Keluarga + pemilih anggota keluarga.
 * Ruang dibuat jemaat sendiri dari daftar keluarganya yang sudah memakai Els App.
 */
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight, Heart, MessageSquare, Plus } from 'lucide-react-native';

import { listChatRooms, type KeluargaKandidat } from '@/api/chat';
import { Avatar } from '@/components/ui/Avatar';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';
import { CHAT_KEY, useChatUnread } from './ChatBits';

/** Kartu "Chat keluarga" di halaman Keluarga. Tidak tampil bila chat dimatikan admin. */
export function FamilyChatCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const u = useChatUnread();
  const enabled = !!u.data?.enabled;
  const q = useQuery({ queryKey: [...CHAT_KEY, 'rooms', 'ruang'], queryFn: () => listChatRooms('ruang'), enabled });
  if (!enabled) return null;
  const rooms = (q.data ?? []).filter((r) => r.jenis === 'KELUARGA');
  return (
    <View className="mb-4 gap-2.5">
      <View className="flex-row items-center">
        <Text className="flex-1 text-xs font-bold text-neutral-500 uppercase tracking-wider">{t('chat.fam_title')}</Text>
        {rooms.length ? (
          <Pressable onPress={() => router.push('/chat/keluarga-baru' as never)} hitSlop={8} className="flex-row items-center gap-1">
            <Plus size={13} color={nc('#C2410C')} />
            <Text className="text-xs font-bold text-brand-700">{t('chat.fam_new_short')}</Text>
          </Pressable>
        ) : null}
      </View>
      {rooms.length === 0 ? (
        <View className="bg-card border border-brand-200 rounded-[20px] p-3">
          <View className="flex-row items-center gap-2.5">
            <View {...gx('w-10 h-10 rounded-xl bg-brand-500 items-center justify-center')}>
              <Heart size={19} color="#fff" />
            </View>
            <View className="flex-1 min-w-0">
              <Text className="text-[13px] font-extrabold text-neutral-900" numberOfLines={1}>
                {t('chat.fam_cta_title')}
              </Text>
              <Text className="text-[11px] text-neutral-500 leading-4" numberOfLines={2}>
                {t('chat.fam_cta_body')}
              </Text>
            </View>
            <Pressable
              onPress={() => router.push('/chat/keluarga-baru' as never)}
              {...gx('h-9 px-3.5 rounded-full bg-brand-500 flex-row items-center justify-center gap-1.5', { flexShrink: 0 })}
            >
              <MessageSquare size={14} color="#fff" />
              <Text className="text-xs font-extrabold text-white">{t('chat.fam_create')}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        rooms.map((r) => (
          <Pressable key={r.id} onPress={() => router.push(`/chat/${r.id}` as never)} className="bg-card border border-neutral-100 rounded-2xl p-3 flex-row items-center gap-3 active:bg-neutral-50">
            <View {...gx('w-10 h-10 rounded-xl bg-brand-500 items-center justify-center')}>
              <Heart size={18} color="#fff" />
            </View>
            <View className="flex-1 min-w-0">
              <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                {r.title}
              </Text>
              <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                {r.lastMessage ? `${r.lastMessage.senderName ? `${r.lastMessage.senderName}: ` : ''}${r.lastMessage.preview}` : t('chat.fam_empty_msg')}
              </Text>
            </View>
            {r.unread > 0 ? (
              <View className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 items-center justify-center" style={{ flexShrink: 0 }}>
                <Text className="text-[10px] font-bold text-white">{r.unread > 99 ? '99+' : r.unread}</Text>
              </View>
            ) : (
              <ChevronRight size={16} color={nc('#A3A3A3')} />
            )}
          </Pressable>
        ))
      )}
    </View>
  );
}

/** Daftar keluarga yang bisa dipilih (yang tidak bisa tampil redup dengan alasannya). */
export function KandidatPicker({ items, selected, onToggle }: { items: KeluargaKandidat[]; selected: Set<string>; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  if (!items.length) return <Text className="text-xs text-neutral-500 text-center py-6">{t('chat.fam_no_family')}</Text>;
  return (
    <View className="bg-card border border-neutral-100 rounded-2xl">
      {items.map((k, i) => {
        const on = selected.has(k.id);
        return (
          <Pressable
            key={k.id}
            disabled={!k.bisa}
            onPress={() => onToggle(k.id)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on, disabled: !k.bisa }}
            className={`flex-row items-center gap-3 px-3 py-2.5 ${i ? 'border-t border-neutral-100' : ''}`}
            style={k.bisa ? undefined : { opacity: 0.5 }}
          >
            <Avatar name={k.nama} fotoUrl={k.fotoUrl} size={36} />
            <View className="flex-1 min-w-0">
              <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                {k.nama}
              </Text>
              <Text className={`text-[11px] ${k.bisa ? 'text-neutral-500' : 'text-amber-700'}`} numberOfLines={2}>
                {k.bisa ? k.relasi : `${k.relasi} · ${k.alasan}`}
              </Text>
            </View>
            {k.bisa ? (
              on ? (
                <View {...gx('w-6 h-6 rounded-full bg-brand-500 items-center justify-center', { flexShrink: 0 })}>
                  <Check size={14} color="#fff" />
                </View>
              ) : (
                <View className="w-6 h-6 rounded-full border-2 border-neutral-300" style={{ flexShrink: 0 }} />
              )
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
