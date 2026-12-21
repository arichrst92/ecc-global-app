/**
 * Anggota chat keluarga (2.5.2): daftar anggota; pengelola bisa mengganti nama, menambah dari
 * keluarganya, dan mengeluarkan; semua anggota bisa keluar dari chat.
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, LogOut, Pencil, UserPlus, X } from 'lucide-react-native';

import { addKeluargaAnggota, getKeluargaKandidat, getKeluargaRuang, leaveKeluargaChat, removeKeluargaAnggota, renameKeluargaChat } from '@/api/chat';
import { Avatar } from '@/components/ui/Avatar';
import { TextInput } from '@/components/ui/ThemedTextInput';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { appAlert } from '@/components/ui/AppDialog';
import { CHAT_KEY } from '@/features/chat/ChatBits';
import { KandidatPicker } from '@/features/chat/KeluargaBits';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { nc } from '@/theme/ThemeRoot';

export default function KeluargaAnggota() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const show = useToast((s) => s.show);
  const { id } = useLocalSearchParams<{ id: string }>();
  const roomId = String(id);
  const q = useQuery({ queryKey: [...CHAT_KEY, 'keluarga', roomId], queryFn: () => getKeluargaRuang(roomId) });
  const d = q.data;
  const [nama, setNama] = useState('');
  useEffect(() => {
    if (d) setNama(d.nama);
  }, [d]);
  const [adding, setAdding] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const kand = useQuery({ queryKey: [...CHAT_KEY, 'keluarga', 'kandidat', roomId], queryFn: () => getKeluargaKandidat(roomId), enabled: adding });
  const [busy, setBusy] = useState(false);

  const errText = (e: unknown) => (e instanceof ApiError ? e.message : t('error.generic'));
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: CHAT_KEY });
  };
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      if (ok) show(ok, 'success');
      refresh();
      return true;
    } catch (e) {
      show(errText(e), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const leave = () =>
    appAlert(t('chat.fam_leave_title'), t('chat.fam_leave_body'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('chat.fam_leave'),
        style: 'destructive',
        onPress: () =>
          void run(() => leaveKeluargaChat(roomId)).then((ok) => {
            if (ok) router.replace('/chat' as never);
          }),
      },
    ]);

  const kick = (jemaatId: string, n: string) =>
    appAlert(t('chat.fam_remove_title', { name: n }), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('chat.fam_remove'), style: 'destructive', onPress: () => void run(() => removeKeluargaAnggota(roomId, jemaatId)) },
    ]);

  const toAdd = (kand.data ?? []).filter((k) => !k.sudahAnggota);

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2 flex-row items-center gap-2">
          <Pressable onPress={() => goBack(router)} className="w-10 h-10 items-center justify-center">
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          <Text className="text-base font-bold text-neutral-900 flex-1" numberOfLines={1}>
            {t('chat.fam_members_title')}
          </Text>
        </View>
      </SafeAreaView>
      {!d ? (
        <ActivityIndicator color="#F97316" style={{ marginTop: 32 }} />
      ) : (
        <KeyboardSafeView className="flex-1">
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, gap: 12 }} keyboardShouldPersistTaps="handled">
            {d.moderator ? (
              <View className="gap-2">
                <Text className="text-sm font-semibold text-neutral-800">{t('chat.fam_name_label')}</Text>
                <View className="flex-row items-center gap-2">
                  <TextInput
                    value={nama}
                    onChangeText={setNama}
                    maxLength={60}
                    className="flex-1 bg-card rounded-xl px-4 py-3 text-sm text-neutral-900 border border-neutral-200"
                  />
                  {nama.trim() !== d.nama && nama.trim().length >= 3 ? (
                    <Pressable
                      onPress={() => void run(() => renameKeluargaChat(roomId, nama.trim()), t('chat.fam_renamed'))}
                      className="h-11 px-3 rounded-xl bg-brand-50 border border-brand-200 flex-row items-center gap-1"
                    >
                      <Pencil size={13} color={nc('#C2410C')} />
                      <Text className="text-xs font-bold text-brand-700">{t('common.save')}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : (
              <Text className="text-base font-bold text-neutral-900">{d.nama}</Text>
            )}

            <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider mt-1">{t('chat.members_n', { count: d.anggota.length })}</Text>
            <View className="bg-card border border-neutral-100 rounded-2xl">
              {d.anggota.map((m, i) => (
                <View key={m.id} className={`flex-row items-center gap-3 px-3 py-2.5 ${i ? 'border-t border-neutral-100' : ''}`}>
                  <Avatar name={m.nama} fotoUrl={m.fotoUrl} size={36} />
                  <View className="flex-1 min-w-0">
                    <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                      {m.nama}
                      {m.saya ? ` (${t('chat.fam_you')})` : ''}
                    </Text>
                    <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                      {[m.relasi, m.moderator ? t('chat.fam_manager') : null].filter(Boolean).join(' · ') || '—'}
                    </Text>
                  </View>
                  {d.moderator && !m.saya ? (
                    <Pressable onPress={() => kick(m.id, m.nama)} hitSlop={8} accessibilityLabel={t('chat.fam_remove')} className="w-8 h-8 items-center justify-center">
                      <X size={16} color={nc('#737373')} />
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>

            {d.moderator ? (
              adding ? (
                <View className="gap-2">
                  <Text className="text-sm font-semibold text-neutral-800">{t('chat.fam_add')}</Text>
                  {kand.isPending ? (
                    <ActivityIndicator color="#F97316" />
                  ) : toAdd.length ? (
                    <KandidatPicker
                      items={toAdd}
                      selected={sel}
                      onToggle={(id2) =>
                        setSel((cur) => {
                          const n = new Set(cur);
                          if (n.has(id2)) n.delete(id2);
                          else n.add(id2);
                          return n;
                        })
                      }
                    />
                  ) : (
                    <Text className="text-xs text-neutral-500">{t('chat.fam_all_added')}</Text>
                  )}
                  <Button
                    label={t('chat.fam_add_n', { count: sel.size })}
                    disabled={!sel.size}
                    loading={busy}
                    onPress={() =>
                      void run(() => addKeluargaAnggota(roomId, [...sel])).then((ok) => {
                        if (ok) {
                          setSel(new Set());
                          setAdding(false);
                        }
                      })
                    }
                    fullWidth
                  />
                </View>
              ) : (
                <Pressable onPress={() => setAdding(true)} className="flex-row items-center justify-center gap-1.5 h-11 rounded-xl border border-brand-200 bg-brand-50">
                  <UserPlus size={15} color={nc('#C2410C')} />
                  <Text className="text-[13px] font-bold text-brand-700">{t('chat.fam_add')}</Text>
                </Pressable>
              )
            ) : null}

            <Pressable onPress={leave} className="flex-row items-center justify-center gap-1.5 h-11 rounded-xl border border-red-200 bg-card mt-2">
              <LogOut size={15} color="#DC2626" />
              <Text className="text-[13px] font-bold text-red-600">{t('chat.fam_leave')}</Text>
            </Pressable>
          </ScrollView>
        </KeyboardSafeView>
      )}
    </View>
  );
}
