/** Petugas doa — detail prayer request yang ditugaskan + tandai sudah didoakan. */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { TextInput } from '@/components/ui/ThemedTextInput';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { ChatButton, WhatsAppButton } from '@/features/chat/ChatBits';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, CircleCheck, EyeOff, RotateCcw, Sparkles } from 'lucide-react-native';

import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { deletePendoaVoice, getAssignedPrayer, markPrayed, uploadPendoaVoice } from '@/api/prayer';
import { Chip, PrayerStatusBadge, fmtDate, untukLabel } from '@/components/doa/DoaBits';
import { VoiceRecorder, voiceFileOf, type LocalVoice } from '@/components/doa/VoiceNote';
import { appAlert } from '@/components/ui/AppDialog';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { nc } from '@/theme/ThemeRoot';

export default function AssignedPrayerScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [catatan, setCatatan] = useState('');
  // Voice note pendoa untuk jemaat (2.5.2, tanpa batas durasi): rekaman lokal → Kirim.
  const [voice, setVoice] = useState<LocalVoice | null>(null);

  const q = useQuery({ queryKey: ['prayer', 'assigned', 'detail', id], queryFn: () => getAssignedPrayer(id), enabled: !!id });
  const p = q.data;
  useEffect(() => {
    if (p) setCatatan(p.catatanPetugas ?? '');
  }, [p?.id, p?.catatanPetugas]); // eslint-disable-line react-hooks/exhaustive-deps

  const prayed = p?.status === 'SUDAH_DIDOAKAN';
  const mut = useMutation({
    // Rekaman yang belum terkirim ikut dikirim dulu (jangan hilang saat menandai didoakan).
    mutationFn: async () => {
      if (voice) {
        const data = await uploadPendoaVoice(id, await voiceFileOf(voice));
        setVoice(null);
        qc.setQueryData(['prayer', 'assigned', 'detail', id], data);
      }
      return markPrayed(id, catatan.trim() || null);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['prayer'] });
      showToast(prayed ? t('doa.saved') : t('doa.prayed_done'), 'success');
      if (!prayed) goBack(router);
    },
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.generic'), 'error'),
  });

  /** Rekaman terakhir yang sudah dicoba dikirim otomatis (gagal → tombol Coba lagi, tanpa mengulang terus). */
  const autoTried = useRef<string | null>(null);
  const sendVoice = useMutation({
    mutationFn: async (v: LocalVoice) => uploadPendoaVoice(id, await voiceFileOf(v)),
    onSuccess: (data, v) => {
      setVoice((cur) => (cur?.uri === v.uri ? null : cur));
      qc.setQueryData(['prayer', 'assigned', 'detail', id], data);
      qc.invalidateQueries({ queryKey: ['prayer'] });
      showToast(t('doa.voice_sent'), 'success');
    },
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('doa.voice_send_failed'), 'error'),
  });
  // Selesai merekam → langsung dikirim ke jemaat (dulu harus menekan "Kirim" terpisah,
  // rekaman sering hilang karena pendoa langsung menekan "Tandai sudah didoakan" / kembali).
  useEffect(() => {
    if (voice && autoTried.current !== voice.uri && !sendVoice.isPending) {
      autoTried.current = voice.uri;
      sendVoice.mutate(voice);
    }
  }, [voice]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keluar saat rekaman belum terkirim → konfirmasi.
  const navigation = useNavigation();
  useEffect(() => {
    if (!voice) return;
    const unsub = navigation.addListener('beforeRemove', (e) => {
      e.preventDefault();
      appAlert(t('doa.voice_unsent_title'), t('doa.voice_unsent_body'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('doa.voice_unsent_leave'), style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsub;
  }, [navigation, voice, t]);

  const removeVoice = useMutation({
    mutationFn: () => deletePendoaVoice(id),
    onSuccess: (data) => {
      qc.setQueryData(['prayer', 'assigned', 'detail', id], data);
      qc.invalidateQueries({ queryKey: ['prayer'] });
    },
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.generic'), 'error'),
  });

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2 flex-row items-center gap-2">
          <Pressable onPress={() => goBack(router)} className="w-10 h-10 items-center justify-center">
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          <Text className="text-base font-bold text-neutral-900 flex-1">{t('doa.tab_assigned')}</Text>
        </View>
      </SafeAreaView>

      {q.isPending ? (
        <ActivityIndicator color="#F97316" style={{ marginTop: 40 }} />
      ) : !p ? (
        <Text className="text-sm text-neutral-500 text-center mt-10 px-6">
          {q.error instanceof ApiError ? q.error.message : t('error.generic')}
        </Text>
      ) : (
        <KeyboardSafeView className="flex-1">
          <ScrollView
            contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, gap: 14 }}
            keyboardShouldPersistTaps="handled"
          >
            <View className="bg-card rounded-2xl p-4 border border-neutral-100 gap-2.5">
              <View className="flex-row items-center gap-3">
                {p.pengirim ? (
                  <Avatar name={p.pengirim.namaLengkap} fotoUrl={p.pengirim.fotoUrl} size={40} />
                ) : (
                  <View className="w-10 h-10 rounded-full bg-neutral-100 items-center justify-center">
                    <EyeOff size={18} color={nc('#737373')} />
                  </View>
                )}
                <View className="flex-1 min-w-0">
                  <Text className="text-sm font-semibold text-neutral-900" numberOfLines={1}>
                    {p.pengirim?.namaLengkap ?? t('doa.anonim')}
                  </Text>
                  <Text className="text-[11px] text-neutral-500">
                    {[p.cabang?.nama, fmtDate(p.createdAt, i18n.language, true)].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <PrayerStatusBadge status={p.displayStatus} />
              </View>
              <View className="flex-row items-center gap-2 flex-wrap">
                <Chip label={t(`doa.kategori_${p.kategori}`)} muted />
                <Text className="text-xs text-neutral-500">
                  {t('doa.for')}: {untukLabel(t, p.untuk, p.untukNama)}
                </Text>
              </View>
              <Text className="text-[15px] text-neutral-900 leading-6">{p.isi}</Text>
              {/* Chat (2.5.2) — juga untuk pengirim anonim (identitas tetap tersembunyi) */}
              <View className="flex-row gap-2 mt-1">
                <ChatButton jenis="DOA" refId={p.id} label={p.isAnonim ? t('chat.reply_anon') : t('chat.btn')} full />
                {p.waNumber ? <WhatsAppButton noHp={p.waNumber} /> : null}
              </View>
            </View>

            {p.kesaksian ? (
              <View className="bg-green-50 rounded-2xl p-4 border border-green-100 gap-1">
                <View className="flex-row items-center gap-1.5">
                  <Sparkles size={15} color={nc('#15803D')} />
                  <Text className="text-xs font-semibold text-green-800">{t('doa.kesaksian_label')}</Text>
                </View>
                <Text className="text-sm text-green-900 leading-5">{p.kesaksian}</Text>
              </View>
            ) : null}

            {prayed && p.didoakanAt ? (
              <View className="flex-row items-center gap-2">
                <CircleCheck size={16} color="#16A34A" />
                <Text className="text-sm text-neutral-700">
                  {t('doa.mark_prayed_title')} · {fmtDate(p.didoakanAt, i18n.language, true)}
                </Text>
              </View>
            ) : null}

            {/* Voice note doa untuk jemaat (2.5.2) — tanpa batas durasi */}
            <View className="bg-card rounded-2xl p-4 border border-neutral-100 gap-2.5">
              <Text className="text-sm font-semibold text-neutral-800">{t('doa.voice_pendoa_title')}</Text>
              <Text className="text-xs text-neutral-500">{t('doa.voice_pendoa_desc')}</Text>
              <VoiceRecorder
                hint={t('doa.voice_pendoa_hint')}
                local={voice}
                existing={p.voiceNote ? { url: p.voiceNote.url, durasi: p.voiceNote.durasi } : null}
                onLocal={setVoice}
                busy={sendVoice.isPending || removeVoice.isPending}
                localLabel={t('doa.voice_local_label')}
                existingLabel={p.voiceNoteAt ? t('doa.voice_sent_label', { when: fmtDate(p.voiceNoteAt, i18n.language, true) }) : t('doa.voice_sent_label_plain')}
                onRemoveExisting={() =>
                  appAlert(t('doa.voice_remove'), t('doa.voice_remove_confirm'), [
                    { text: t('common.cancel'), style: 'cancel' },
                    { text: t('doa.voice_remove'), style: 'destructive', onPress: () => removeVoice.mutate() },
                  ])
                }
              />
              {sendVoice.isPending ? (
                <View className="flex-row items-center gap-2">
                  <ActivityIndicator size="small" color="#F97316" />
                  <Text className="text-xs text-neutral-600">{t('doa.voice_sending')}</Text>
                </View>
              ) : voice ? (
                <View className="gap-2">
                  <Text className="text-xs text-red-600">{t('doa.voice_send_failed')}</Text>
                  <Button
                    label={t('doa.voice_retry')}
                    onPress={() => sendVoice.mutate(voice)}
                    fullWidth
                  />
                </View>
              ) : p.voiceNote ? (
                <View className="flex-row items-start gap-1.5">
                  <RotateCcw size={12} color="#047857" style={{ marginTop: 2 }} />
                  <Text className="flex-1 text-[11px] text-emerald-700 leading-4">{t('doa.voice_sent_replay')}</Text>
                </View>
              ) : null}
            </View>

            <Text className="text-sm font-semibold text-neutral-800">{t('doa.catatan_label')}</Text>
            <TextInput
              value={catatan}
              onChangeText={setCatatan}
              multiline
              maxLength={1000}
              placeholder={t('doa.catatan_ph')}
              placeholderTextColor={nc('#A3A3A3')}
              className="bg-card rounded-2xl px-4 py-3 text-sm text-neutral-900 border border-neutral-200"
              style={{ minHeight: 110, textAlignVertical: 'top' }}
            />
            <Button
              label={prayed ? t('doa.update_note') : t('doa.mark_prayed')}
              variant={prayed ? 'secondary' : 'primary'}
              loading={mut.isPending}
              disabled={sendVoice.isPending}
              onPress={() => mut.mutate()}
              fullWidth
              size="lg"
            />
          </ScrollView>
        </KeyboardSafeView>
      )}
    </View>
  );
}
