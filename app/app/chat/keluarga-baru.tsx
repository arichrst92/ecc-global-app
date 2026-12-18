/**
 * Buat chat keluarga (2.5.2): nama ruang + pilih anggota keluarga yang sudah memakai Els App.
 * Anak < 13 tahun hanya bisa dipilih oleh orang tua / wali (server yang memutuskan).
 */
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Lock } from 'lucide-react-native';

import { createKeluargaChat, getKeluargaKandidat } from '@/api/chat';
import { TextInput } from '@/components/ui/ThemedTextInput';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { CHAT_KEY } from '@/features/chat/ChatBits';
import { KandidatPicker } from '@/features/chat/KeluargaBits';
import { useAuthStore } from '@/stores/auth.store';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { nc } from '@/theme/ThemeRoot';

export default function KeluargaChatBaru() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const show = useToast((s) => s.show);
  const user = useAuthStore((s) => s.user);
  const last = (user?.namaLengkap ?? '').trim().split(/\s+/).pop() ?? '';
  const [nama, setNama] = useState(last ? t('chat.fam_default_name', { name: last }) : '');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: [...CHAT_KEY, 'keluarga', 'kandidat'], queryFn: () => getKeluargaKandidat() });

  const toggle = (id: string) =>
    setSel((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await createKeluargaChat(nama.trim(), [...sel]);
      void qc.invalidateQueries({ queryKey: CHAT_KEY });
      router.replace(`/chat/${r.roomId}` as never);
    } catch (e) {
      show(e instanceof ApiError ? e.message : t('error.generic'), 'error');
    } finally {
      setBusy(false);
    }
  };
  const valid = nama.trim().length >= 3 && sel.size > 0;

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2 flex-row items-center gap-2">
          <Pressable onPress={() => goBack(router)} className="w-10 h-10 items-center justify-center">
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          <Text className="text-base font-bold text-neutral-900 flex-1" numberOfLines={1}>
            {t('chat.fam_create')}
          </Text>
        </View>
      </SafeAreaView>
      <KeyboardSafeView className="flex-1">
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, gap: 12 }} keyboardShouldPersistTaps="handled">
          <Text className="text-sm font-semibold text-neutral-800">{t('chat.fam_name_label')}</Text>
          <TextInput
            value={nama}
            onChangeText={setNama}
            maxLength={60}
            placeholder={t('chat.fam_name_ph')}
            className="bg-card rounded-xl px-4 py-3 text-sm text-neutral-900 border border-neutral-200"
          />
          <View className="gap-0.5 mt-1">
            <Text className="text-sm font-semibold text-neutral-800">{t('chat.fam_members_label', { count: sel.size })}</Text>
            <Text className="text-[11px] text-neutral-500 leading-4">{t('chat.fam_members_hint')}</Text>
          </View>
          {q.isPending ? <ActivityIndicator color="#F97316" style={{ marginTop: 16 }} /> : <KandidatPicker items={q.data ?? []} selected={sel} onToggle={toggle} />}
          <View className="flex-row items-start gap-2 bg-neutral-100 rounded-2xl px-3 py-2.5">
            <Lock size={14} color={nc('#525252')} />
            <Text className="flex-1 text-[11px] text-neutral-600 leading-4">{t('chat.fam_privacy')}</Text>
          </View>
          <Button label={t('chat.fam_create')} disabled={!valid} loading={busy} onPress={() => void submit()} fullWidth size="lg" />
        </ScrollView>
      </KeyboardSafeView>
    </View>
  );
}
