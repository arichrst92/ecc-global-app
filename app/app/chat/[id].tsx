/**
 * Ruang / percakapan chat (2.5.2): pesan realtime, gambar & voice note (batas ukuran
 * ditampilkan sebelum memilih), @nama, balas, sematkan (moderator, maks 3), hapus,
 * laporkan, bisukan. ✓✓ hanya di 1-lawan-1. Jam & pemisah hari = zona waktu HP.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { ArrowLeft, BellOff, Camera, Check, Copy, FileText, Flag, Image as ImageIcon, Lock, Mic, Paperclip, Pencil, Pin, Play, Reply, Send, Trash2, Users, X } from 'lucide-react-native';

import { TextInput } from '@/components/ui/ThemedTextInput';
import { Avatar } from '@/components/ui/Avatar';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { appAlert } from '@/components/ui/AppDialog';
import { VoicePlayer, fmtDur, pauseWorship, useKeepAwakeWhile, voiceFileOf } from '@/components/doa/VoiceNote';
import {
  chatFileUrl,
  deleteChat,
  editChat,
  getChatConfig,
  getChatMembers,
  getChatMessages,
  getChatRoom,
  markChatRead,
  muteChat,
  clearChat,
  pinChat,
  reportChat,
  sendChatFile,
  sendChatText,
  type ChatMember,
  type ChatMessage,
} from '@/api/chat';
import { CHAT_KEY } from '@/features/chat/ChatBits';
import { onChatEvent, setOpenRoom } from '@/features/chat/socket';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { gx } from '@/theme/gradient';
import { nc, useThemeMode } from '@/theme/ThemeRoot';
import { launchCameraCropped } from '@/components/ui/ImageCropHost';

const loc = (lang: string) => (lang.startsWith('en') ? 'en-GB' : 'id-ID');
const jam = (iso: string, lang: string) => new Date(iso).toLocaleTimeString(loc(lang), { hour: '2-digit', minute: '2-digit' });
function dayLabel(iso: string, lang: string, t: (k: string) => string) {
  const d = new Date(iso);
  if (d.toDateString() === new Date().toDateString()) return t('chat.today');
  if (d.toDateString() === new Date(Date.now() - 86_400_000).toDateString()) return t('chat.yesterday');
  return d.toLocaleDateString(loc(lang), { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}
/** "diedit 14.32" (hari ini) / "diedit 12 Des 14.32" — zona waktu HP. */
function editedLabel(iso: string, lang: string) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(loc(lang), { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return time;
  return `${d.toLocaleDateString(loc(lang), { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) })} ${time}`;
}
/** Jenis dokumen yang boleh dilampirkan (sama dengan server). */
const DOC_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.oasis.opendocument.presentation',
  'application/rtf',
  'text/plain',
  'text/csv',
  'application/zip',
];
const mbLabel = (bytes: number) => `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB`;

export default function ChatRoomScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const show = useToast((s) => s.show);
  const params = useLocalSearchParams<{ id: string; mention?: string; mentionName?: string }>();
  const id = String(params.id);
  const room = useQuery({ queryKey: [...CHAT_KEY, 'room', id], queryFn: () => getChatRoom(id) });
  const cfg = useQuery({ queryKey: [...CHAT_KEY, 'config'], queryFn: getChatConfig, staleTime: 60_000 });
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingOld, setLoadingOld] = useState(false);
  const [text, setText] = useState(params.mentionName ? `@${params.mentionName} ` : '');
  const [mentions, setMentions] = useState<{ id: string; nama: string }[]>(params.mention && params.mentionName ? [{ id: params.mention, nama: params.mentionName }] : []);
  const [reply, setReply] = useState<ChatMessage | null>(null);
  /** Pesan teks sendiri yang sedang diubah (kotak tulis berisi teks lamanya). */
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [menu, setMenu] = useState<ChatMessage | null>(null);
  const [attach, setAttach] = useState(false);
  const [muteOpen, setMuteOpen] = useState(false);
  const [sending, setSending] = useState(false);
  /** Jumlah file yang sedang diunggah (gambar / voice note) — tampil sebagai baris "Mengirim…". */
  const [uploading, setUploading] = useState(0);
  /** Hanya satu voice note yang dipasang pemutarnya (hemat data & memori di Android). */
  const [playingId, setPlayingId] = useState<string | null>(null);
  const kbH = useKeyboardHeight();
  const d = room.data;

  const errText = (e: unknown) => (e instanceof ApiError ? e.message : t('error.generic'));
  const upsert = useCallback((m: ChatMessage) => setMsgs((old) => (old.some((x) => x.id === m.id) ? old.map((x) => (x.id === m.id ? m : x)) : [...old, m])), []);

  const read = useCallback(() => {
    void markChatRead(id)
      .then(() => qc.invalidateQueries({ queryKey: [...CHAT_KEY, 'unread'] }))
      .catch(() => {});
  }, [id, qc]);

  // Muat awal + tandai dibaca + beri tahu server ruang ini sedang dibuka (tanpa push).
  useEffect(() => {
    let alive = true;
    setOpenRoom(id);
    getChatMessages(id)
      .then((r) => {
        if (!alive) return;
        setMsgs(r.data);
        setHasMore(r.meta?.hasMore ?? false);
        read();
      })
      .catch((e) => show(errText(e), 'error'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
      setOpenRoom(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Kejadian realtime.
  useEffect(
    () =>
      onChatEvent((e) => {
        if (e.roomId !== id && e.t !== 'connected') return;
        if (e.t === 'msg' && e.message) {
          upsert(e.message as ChatMessage);
          read();
        } else if (e.t === 'edit' && e.message) {
          upsert(e.message as ChatMessage);
          void qc.invalidateQueries({ queryKey: [...CHAT_KEY, 'room', id] }); // pesan tersemat ikut berubah
        } else if (e.t === 'del') setMsgs((o) => o.map((m) => (m.id === e.messageId ? { ...m, deleted: true, isi: null, file: null, pinned: false } : m)));
        else if (e.t === 'pin' || e.t === 'read') void qc.invalidateQueries({ queryKey: [...CHAT_KEY, 'room', id] });
        else if (e.t === 'connected') {
          // Sambung ulang: ambil pesan yang mungkin terlewat.
          void getChatMessages(id)
            .then((r) => {
              setMsgs((o) => [...o.filter((m) => !r.data.some((x) => x.id === m.id) && !m.pending), ...r.data].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
              read();
            })
            .catch(() => {});
        }
      }),
    [id, upsert, read, qc],
  );

  const loadOlder = async () => {
    if (!hasMore || loadingOld || !msgs.length) return;
    setLoadingOld(true);
    try {
      const r = await getChatMessages(id, msgs[0]!.createdAt);
      setMsgs((o) => [...r.data, ...o]);
      setHasMore(r.meta?.hasMore ?? false);
    } catch {
      /* sinyal lemah — dicoba lagi saat digulir ke atas */
    } finally {
      setLoadingOld(false);
    }
  };

  // ---------------- kirim teks
  const sendText = async () => {
    const isi = text.trim();
    if (!isi || sending) return;
    setSending(true);
    if (editing) {
      try {
        if (isi !== (editing.isi ?? '').trim()) upsert(await editChat(editing.id, isi));
        setEditing(null);
        setText('');
      } catch (e) {
        show(errText(e), 'error');
      } finally {
        setSending(false);
      }
      return;
    }
    try {
      const m = await sendChatText(id, { isi, replyToId: reply?.id ?? null, mentions: mentions.filter((x) => isi.includes(`@${x.nama}`)).map((x) => x.id) });
      upsert(m);
      setText('');
      setMentions([]);
      setReply(null);
    } catch (e) {
      show(errText(e), 'error');
    } finally {
      setSending(false);
    }
  };

  // ---------------- gambar
  const maxImg = (cfg.data?.maxImageMb ?? 10) * 1048576;
  const maxVoice = (cfg.data?.maxVoiceMb ?? 10) * 1048576;
  const pickImage = async (camera: boolean) => {
    setAttach(false);
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return show(t('chat.perm_denied'), 'error');
    // Kamera (2.5.2): setelah memotret → layar Atur gambar (crop, rasio bebas). Galeri: pilih hingga 10 tanpa crop.
    const r = camera
      ? await launchCameraCropped({ quality: 0.9, maxWidth: 2048 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, allowsMultipleSelection: true, selectionLimit: 10 });
    if (r.canceled) return;
    const ok = r.assets.filter((a) => {
      if (a.fileSize && a.fileSize > maxImg) {
        show(t('chat.too_big', { name: a.fileName ?? t('chat.image'), size: mbLabel(a.fileSize), max: cfg.data?.maxImageMb ?? 10 }), 'error');
        return false;
      }
      return true;
    });
    let replyToId = reply?.id ?? null;
    setReply(null);
    setUploading((n) => n + ok.length);
    for (const a of ok) {
      const name = a.fileName ?? `gambar-${Date.now()}.jpg`;
      try {
        const file = Platform.OS === 'web' ? { uri: a.uri, name, type: a.mimeType ?? 'image/jpeg', blob: await (await fetch(a.uri)).blob() } : { uri: a.uri, name, type: a.mimeType ?? 'image/jpeg' };
        upsert(await sendChatFile(id, 'GAMBAR', file, { replyToId }));
        replyToId = null; // balasan hanya untuk gambar pertama
      } catch (e) {
        show(errText(e), 'error');
      } finally {
        setUploading((n) => Math.max(0, n - 1));
      }
    }
  };

  // ---------------- dokumen (2.5.2): PDF, Office, teks, CSV, ZIP — maks 20 MB
  const maxFile = (cfg.data?.maxFileMb ?? 20) * 1048576;
  const pickDoc = async () => {
    setAttach(false);
    const r = await DocumentPicker.getDocumentAsync({ type: DOC_TYPES, copyToCacheDirectory: true, multiple: false }).catch(() => null);
    if (!r || r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    if (a.size && a.size > maxFile) return show(t('chat.too_big', { name: a.name, size: mbLabel(a.size), max: cfg.data?.maxFileMb ?? 20 }), 'error');
    const replyToId = reply?.id ?? null;
    setReply(null);
    setUploading((n) => n + 1);
    try {
      const type = a.mimeType ?? 'application/octet-stream';
      const file = Platform.OS === 'web' && a.file ? { uri: a.uri, name: a.name, type, blob: a.file as Blob } : { uri: a.uri, name: a.name, type };
      upsert(await sendChatFile(id, 'FILE', file, { replyToId }));
    } catch (e) {
      show(errText(e), 'error');
    } finally {
      setUploading((n) => Math.max(0, n - 1));
    }
  };

  // ---------------- voice note (tanpa batas durasi; hanya ukuran file)
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 });
  const rs = useAudioRecorderState(recorder, 500);
  useKeepAwakeWhile(rs.isRecording, 'chat-voice-rec');
  const stopping = useRef(false);
  const startRec = async () => {
    setPlayingId(null); // hentikan voice note yang sedang diputar
    const p = await requestRecordingPermissionsAsync();
    if (!p.granted) return show(t('chat.mic_denied'), 'error');
    pauseWorship(); // lagu Worship tidak ikut terekam
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      show(t('chat.rec_failed'), 'error');
    }
  };
  const stopRec = async (sendIt: boolean) => {
    // Cegah dua kali berhenti (ketuk + batas ukuran tercapai bersamaan → terkirim dua kali).
    if (stopping.current) return;
    stopping.current = true;
    let uploadingNow = false;
    try {
      const dur = Math.max(1, Math.round((rs.durationMillis ?? 0) / 1000));
      await recorder.stop();
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
      if (!sendIt || !recorder.uri) return;
      const f = await voiceFileOf({ uri: recorder.uri, durasi: dur });
      if (f.blob && f.blob.size > maxVoice) return show(t('chat.voice_too_big', { max: cfg.data?.maxVoiceMb ?? 10 }), 'error');
      const replyToId = reply?.id ?? null;
      setReply(null);
      uploadingNow = true;
      setUploading((n) => n + 1);
      upsert(await sendChatFile(id, 'VOICE', f, { replyToId }));
    } catch (e) {
      show(errText(e), 'error');
    } finally {
      if (uploadingNow) setUploading((n) => Math.max(0, n - 1));
      stopping.current = false;
    }
  };
  // Keluar dari ruang saat merekam → rekaman dibuang & mode audio dikembalikan.
  useEffect(
    () => () => {
      try {
        if (recorder.isRecording) void recorder.stop().catch(() => {});
      } catch {
        /* pemutar sudah dilepas */
      }
      void setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  // Batas ukuran tercapai saat merekam (±64 kbps) → berhenti & kirim.
  const recBytes = ((rs.durationMillis ?? 0) / 1000) * 8000;
  useEffect(() => {
    if (rs.isRecording && recBytes >= maxVoice * 0.97) void stopRec(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rs.isRecording, recBytes, maxVoice]);

  // ---------------- @nama
  const mentionQ = /(?:^|\s)@([^\s@]{0,30})$/.exec(text)?.[1];
  const sug = useQuery({ queryKey: [...CHAT_KEY, 'members', id, mentionQ], queryFn: () => getChatMembers(id, mentionQ ?? ''), enabled: mentionQ !== undefined && !!d?.ruang });
  const pickMention = (m: ChatMember) => {
    setText((s) => s.replace(/@([^\s@]{0,30})$/, `@${m.nama} `));
    setMentions((x) => (x.some((y) => y.id === m.id) ? x : [...x, { id: m.id, nama: m.nama }]));
  };

  // ---------------- tindakan pesan
  const act = useMutation({
    mutationFn: async (a: { kind: 'pin' | 'unpin' | 'delete' | 'report'; m: ChatMessage; alasan?: 'TIDAK_PANTAS' | 'SPAM' | 'BAHAYA' | 'LAINNYA' }) => {
      if (a.kind === 'delete') return deleteChat(a.m.id);
      if (a.kind === 'report') return reportChat(a.m.id, a.alasan ?? 'TIDAK_PANTAS');
      return pinChat(a.m.id, a.kind === 'pin');
    },
    onSuccess: (_r, a) => {
      if (a.kind === 'report') show(t('chat.reported'), 'success');
      if (a.kind === 'delete') setMsgs((o) => o.map((m) => (m.id === a.m.id ? { ...m, deleted: true, isi: null, file: null, pinned: false } : m)));
      void qc.invalidateQueries({ queryKey: [...CHAT_KEY, 'room', id] });
    },
    onError: (e) => show(errText(e), 'error'),
  });
  const mute = useMutation({
    mutationFn: (s: '8j' | '1m' | 'selalu' | null) => muteChat(id, s),
    onSuccess: () => {
      setMuteOpen(false);
      void qc.invalidateQueries({ queryKey: CHAT_KEY });
    },
  });
  const muted = !!d?.saya.mutedUntil && new Date(d.saya.mutedUntil).getTime() > Date.now();

  const data = useMemo(() => [...msgs].reverse(), [msgs]);
  const themeMode = useThemeMode();
  const canSend = !!d?.bisaKirim;

  return (
    // Latar percakapan: krem hangat di mode terang, gelap di mode gelap (gelembung bg-card tetap kontras).
    <View className="flex-1" style={{ backgroundColor: themeMode === 'dark' ? '#0F0F10' : '#FBF7F3' }}>
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-3 py-2 flex-row items-center gap-2">
          <Pressable onPress={() => goBack(router)} className="w-10 h-10 items-center justify-center">
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          <View className="flex-1 min-w-0">
            <Text className="text-[15px] font-bold text-neutral-900" numberOfLines={1}>
              {d?.title ?? ''}
            </Text>
            <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
              {d ? (d.ruang ? t('chat.members_n', { count: d.jumlahAnggota }) : t(`chat.jenis_${d.jenis}`, { defaultValue: t('chat.private') })) : ''}
            </Text>
          </View>
          {d?.jenis === 'KELUARGA' ? (
            <Pressable onPress={() => router.push(`/chat/keluarga-anggota?id=${id}` as never)} className="w-10 h-10 items-center justify-center" accessibilityLabel={t('chat.fam_members_title')}>
              <Users size={19} color={nc('#737373')} />
            </Pressable>
          ) : null}
          {d && !d.viaPortal ? (
            <Pressable onPress={() => setMuteOpen(true)} className="w-10 h-10 items-center justify-center" accessibilityLabel={t('chat.mute')}>
              <BellOff size={19} color={muted ? '#EA580C' : nc('#737373')} />
            </Pressable>
          ) : null}
        </View>
        {d?.pinned?.length ? (
          <View className="mx-3 mb-2 bg-brand-50 border border-brand-200 rounded-xl px-2.5 py-1.5 gap-1">
            {d.pinned.map((p) => (
              <View key={p.id} className="flex-row items-center gap-1.5">
                <Pin size={12} color={nc('#C2410C')} />
                <Text className="flex-1 text-[11.5px] text-neutral-800" numberOfLines={1}>
                  <Text className="font-bold">{p.sender?.nama}: </Text>
                  {p.isi ?? (p.jenis === 'GAMBAR' ? t('chat.image') : p.jenis === 'FILE' ? (p.file?.nama ?? t('chat.file')) : t('chat.voice_note'))}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </SafeAreaView>

      <KeyboardSafeView className="flex-1">
        {loading ? (
          <ActivityIndicator color="#F97316" style={{ marginTop: 32 }} />
        ) : (
          <FlatList
            inverted
            data={data}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10, gap: 6 }}
            onEndReached={() => void loadOlder()}
            onEndReachedThreshold={0.3}
            ListFooterComponent={loadingOld ? <ActivityIndicator color="#F97316" /> : null}
            renderItem={({ item, index }) => {
              const older = data[index + 1];
              const newer = data[index - 1];
              const newDay = !older || new Date(older.createdAt).toDateString() !== new Date(item.createdAt).toDateString();
              // Foto pengirim di pesan terakhir dari rangkaian pesan orang yang sama (seperti WhatsApp).
              const sameSender = (a?: ChatMessage, b?: ChatMessage) =>
                !!a && !!b && !a.self && !b.self && a.jenis !== 'SISTEM' && b.jenis !== 'SISTEM' && (a.sender?.id ?? a.sender?.nama) === (b.sender?.id ?? b.sender?.nama) &&
                new Date(a.createdAt).toDateString() === new Date(b.createdAt).toDateString();
              const showAvatar = !sameSender(item, newer);
              return (
                <View>
                  {newDay ? (
                    <View className="items-center my-1.5">
                      <Text className="text-[10.5px] text-neutral-600 bg-card border border-neutral-200 rounded-full px-2.5 py-0.5">{dayLabel(item.createdAt, i18n.language, t)}</Text>
                    </View>
                  ) : null}
                  <Bubble
                    m={item}
                    lang={i18n.language}
                    ruang={!!d?.ruang}
                    read={!d?.ruang && item.self && !!d?.lainDibacaAt && d.lainDibacaAt >= item.createdAt}
                    onLong={() => !item.deleted && setMenu(item)}
                    playing={playingId === item.id}
                    onPlay={() => setPlayingId(item.id)}
                    showAvatar={showAvatar}
                  />
                </View>
              );
            }}
          />
        )}

        {mentionQ !== undefined && (sug.data?.length ?? 0) > 0 ? (
          <View className="mx-3 mb-1 bg-card border border-neutral-200 rounded-xl max-h-48">
            {sug.data!.slice(0, 6).map((m) => (
              <Pressable key={m.id} onPress={() => pickMention(m)} className="px-3 py-2 border-b border-neutral-100 flex-row items-center gap-2">
                <Text className="flex-1 text-[13px] text-neutral-900" numberOfLines={1}>
                  {m.nama}
                </Text>
                {m.cabang ? (
                  <Text className="text-[10.5px] text-neutral-500" numberOfLines={1} style={{ maxWidth: '45%' }}>
                    {m.cabang}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        ) : null}

        {!d ? null : !canSend ? (
          <View className="flex-row items-center gap-2 px-4 py-3 bg-card border-t border-neutral-100" style={{ paddingBottom: (kbH > 0 ? 0 : insets.bottom) + 10 }}>
            <Lock size={14} color={nc('#737373')} />
            <Text className="flex-1 text-xs text-neutral-500">{d.ditutup ? t('chat.closed') : t('chat.read_only')}</Text>
          </View>
        ) : (
          <View className="bg-card border-t border-neutral-100 px-2.5 pt-2 gap-1.5" style={{ paddingBottom: (kbH > 0 ? 0 : insets.bottom) + 8 }}>
            {uploading > 0 ? (
              <View className="flex-row items-center gap-2 bg-brand-50 border border-brand-100 rounded-xl px-2.5 py-1.5">
                <ActivityIndicator size="small" color="#EA580C" />
                <Text className="flex-1 text-[11.5px] font-semibold text-brand-800" numberOfLines={1}>
                  {t('chat.uploading', { count: uploading })}
                </Text>
              </View>
            ) : null}
            {editing ? (
              <View className="flex-row items-center gap-2 bg-brand-50 border border-brand-100 rounded-xl px-2.5 py-1.5">
                <Pencil size={13} color={nc('#C2410C')} />
                <Text className="flex-1 text-[11.5px] text-neutral-700" numberOfLines={1}>
                  <Text className="font-bold text-brand-800">{t('chat.editing')} </Text>
                  {editing.isi}
                </Text>
                <Pressable
                  onPress={() => {
                    setEditing(null);
                    setText('');
                  }}
                  hitSlop={8}
                  accessibilityLabel={t('common.cancel')}
                >
                  <X size={14} color={nc('#737373')} />
                </Pressable>
              </View>
            ) : null}
            {reply ? (
              <View className="flex-row items-center gap-2 bg-neutral-100 rounded-xl px-2.5 py-1.5">
                <Reply size={13} color={nc('#525252')} />
                <Text className="flex-1 text-[11.5px] text-neutral-700" numberOfLines={1}>
                  <Text className="font-bold">{reply.sender?.nama}: </Text>
                  {reply.isi ?? (reply.jenis === 'GAMBAR' ? t('chat.image') : reply.jenis === 'FILE' ? (reply.file?.nama ?? t('chat.file')) : t('chat.voice_note'))}
                </Text>
                <Pressable onPress={() => setReply(null)} hitSlop={8}>
                  <X size={14} color={nc('#737373')} />
                </Pressable>
              </View>
            ) : null}
            {rs.isRecording ? (
              <View className="flex-row items-center gap-2">
                <Pressable onPress={() => void stopRec(false)} className="w-10 h-10 rounded-full items-center justify-center">
                  <Trash2 size={18} color="#DC2626" />
                </Pressable>
                <View className="flex-1 h-10 rounded-full bg-red-50 border border-red-100 flex-row items-center px-3 gap-2">
                  <View className="w-2 h-2 rounded-full bg-red-500" />
                  <Text className="flex-1 text-[12.5px] font-semibold text-red-700" numberOfLines={1}>
                    {t('chat.recording', { dur: fmtDur((rs.durationMillis ?? 0) / 1000), max: cfg.data?.maxVoiceMb ?? 10 })}
                  </Text>
                </View>
                <Pressable onPress={() => void stopRec(true)} {...gx('w-10 h-10 rounded-full bg-brand-500 items-center justify-center')}>
                  <Send size={17} color="#fff" />
                </Pressable>
              </View>
            ) : (
              <View className="flex-row items-end gap-1.5">
                <Pressable onPress={() => setAttach(true)} className="w-10 h-10 rounded-full items-center justify-center" style={{ marginBottom: 1 }} accessibilityLabel={t('chat.attach')}>
                  <ImageIcon size={20} color={nc('#525252')} />
                </Pressable>
                <TextInput
                  value={text}
                  onChangeText={setText}
                  multiline
                  maxLength={4000}
                  placeholder={t('chat.placeholder')}
                  placeholderTextColor={nc('#A3A3A3')}
                  className="flex-1 bg-neutral-100 rounded-[21px] text-sm text-neutral-900"
                  // Satu baris saat kosong (tinggi 42 = sejajar tombol 40 px), tumbuh sampai 120 px.
                  // Web: textarea bawaan 2 baris → rows 1. Padding eksplisit supaya teks di tengah di Android & iOS.
                  style={{ minHeight: 42, maxHeight: 120, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 11, fontSize: 14, lineHeight: 20, textAlignVertical: 'center' }}
                  {...(Platform.OS === 'web' ? ({ rows: 1 } as object) : null)}
                />
                {text.trim() || editing ? (
                  <Pressable onPress={() => void sendText()} disabled={sending || !text.trim()} accessibilityLabel={editing ? t('chat.edit_save') : t('chat.send')} {...gx('w-10 h-10 rounded-full bg-brand-500 items-center justify-center', { marginBottom: 1 })}>
                    {sending ? <ActivityIndicator size="small" color="#fff" /> : editing ? <Check size={18} color="#fff" /> : <Send size={17} color="#fff" />}
                  </Pressable>
                ) : (
                  <Pressable onPress={() => void startRec()} className="w-10 h-10 rounded-full items-center justify-center" style={{ marginBottom: 1 }} accessibilityLabel={t('chat.voice')}>
                    <Mic size={20} color={nc('#525252')} />
                  </Pressable>
                )}
              </View>
            )}
          </View>
        )}
      </KeyboardSafeView>

      {/* Lampiran — batas ukuran tampil sebelum memilih */}
      {attach ? (
        <Sheet onClose={() => setAttach(false)} title={t('chat.attach')}>
          <SheetRow icon={<ImageIcon size={18} color="#fff" />} title={t('chat.from_gallery')} sub={t('chat.limit_image', { max: cfg.data?.maxImageMb ?? 10 })} onPress={() => void pickImage(false)} />
          {Platform.OS !== 'web' ? <SheetRow icon={<Camera size={18} color="#fff" />} title={t('chat.take_photo')} sub={t('chat.limit_image_one', { max: cfg.data?.maxImageMb ?? 10 })} onPress={() => void pickImage(true)} /> : null}
          <SheetRow icon={<Paperclip size={18} color="#fff" />} title={t('chat.attach_file')} sub={t('chat.limit_file', { max: cfg.data?.maxFileMb ?? 20 })} onPress={() => void pickDoc()} />
          <SheetRow
            icon={<Mic size={18} color="#fff" />}
            title={t('chat.voice')}
            sub={t('chat.limit_voice', { max: cfg.data?.maxVoiceMb ?? 10, menit: Math.round(((cfg.data?.maxVoiceMb ?? 10) * 1048576) / 8000 / 60) })}
            onPress={() => {
              setAttach(false);
              void startRec();
            }}
          />
        </Sheet>
      ) : null}

      {/* Tekan lama pesan */}
      {menu ? (
        <Sheet onClose={() => setMenu(null)} title={t('chat.message')}>
          <SheetRow icon={<Reply size={18} color="#fff" />} title={t('chat.reply')} onPress={() => (setReply(menu), setMenu(null))} />
          {menu.self && menu.jenis === 'TEKS' && canSend ? (
            <SheetRow
              icon={<Pencil size={18} color="#fff" />}
              title={t('chat.edit')}
              sub={t('chat.edit_sub')}
              onPress={() => {
                setEditing(menu);
                setReply(null);
                setText(menu.isi ?? '');
                setMenu(null);
              }}
            />
          ) : null}
          {menu.isi ? <SheetRow icon={<Copy size={18} color="#fff" />} title={t('chat.copy')} onPress={() => (void Clipboard.setStringAsync(menu.isi ?? ''), setMenu(null), show(t('chat.copied'), 'success'))} /> : null}
          {d?.saya.moderator ? <SheetRow icon={<Pin size={18} color="#fff" />} title={menu.pinned ? t('chat.unpin') : t('chat.pin')} onPress={() => (act.mutate({ kind: menu.pinned ? 'unpin' : 'pin', m: menu }), setMenu(null))} /> : null}
          {menu.self || d?.saya.moderator ? (
            <SheetRow
              icon={<Trash2 size={18} color="#fff" />}
              title={t('chat.delete')}
              danger
              onPress={() => {
                const m = menu;
                setMenu(null);
                appAlert(t('chat.delete_title'), undefined, [
                  { text: t('common.cancel'), style: 'cancel' },
                  { text: t('chat.delete'), style: 'destructive', onPress: () => act.mutate({ kind: 'delete', m }) },
                ]);
              }}
            />
          ) : null}
          {!menu.self ? (
            <SheetRow
              icon={<Flag size={18} color="#fff" />}
              title={t('chat.report')}
              danger
              onPress={() => {
                const m = menu;
                setMenu(null);
                appAlert(t('chat.report_title'), t('chat.report_body'), [
                  { text: t('chat.r_TIDAK_PANTAS'), onPress: () => act.mutate({ kind: 'report', m, alasan: 'TIDAK_PANTAS' }) },
                  { text: t('chat.r_SPAM'), onPress: () => act.mutate({ kind: 'report', m, alasan: 'SPAM' }) },
                  { text: t('chat.r_BAHAYA'), onPress: () => act.mutate({ kind: 'report', m, alasan: 'BAHAYA' }) },
                  { text: t('common.cancel'), style: 'cancel' },
                ]);
              }}
            />
          ) : null}
        </Sheet>
      ) : null}

      {muteOpen ? (
        <Sheet onClose={() => setMuteOpen(false)} title={t('chat.mute')}>
          <Text className="text-[11.5px] text-neutral-500 mb-1">{t('chat.mute_hint')}</Text>
          {muted ? <SheetRow icon={<BellOff size={18} color="#fff" />} title={t('chat.unmute')} onPress={() => mute.mutate(null)} /> : null}
          <SheetRow icon={<BellOff size={18} color="#fff" />} title={t('chat.mute_8j')} onPress={() => mute.mutate('8j')} />
          <SheetRow icon={<BellOff size={18} color="#fff" />} title={t('chat.mute_1m')} onPress={() => mute.mutate('1m')} />
          <SheetRow icon={<BellOff size={18} color="#fff" />} title={t('chat.mute_selalu')} onPress={() => mute.mutate('selalu')} />
          {/* Hapus chat (2.5.2) — hanya percakapan pribadi, untuk saya saja */}
          {d && !d.ruang && !d.viaPortal ? (
            <SheetRow
              icon={<Trash2 size={18} color="#fff" />}
              title={t('chat.clear')}
              sub={t('chat.clear_sub')}
              danger
              onPress={() => {
                setMuteOpen(false);
                appAlert(t('chat.clear_title'), t('chat.clear_body', { name: d.title }), [
                  { text: t('common.cancel'), style: 'cancel' },
                  {
                    text: t('chat.clear'),
                    style: 'destructive',
                    onPress: () =>
                      void clearChat(id)
                        .then(() => {
                          show(t('chat.cleared'), 'success');
                          void qc.invalidateQueries({ queryKey: CHAT_KEY });
                          goBack(router);
                        })
                        .catch((e) => show(errText(e), 'error')),
                  },
                ]);
              }}
            />
          ) : null}
        </Sheet>
      ) : null}
    </View>
  );
}

function Bubble({
  m,
  lang,
  ruang,
  read,
  onLong,
  playing,
  onPlay,
  showAvatar,
}: {
  m: ChatMessage;
  lang: string;
  ruang: boolean;
  read: boolean;
  onLong: () => void;
  playing: boolean;
  onPlay: () => void;
  showAvatar: boolean;
}) {
  const { t } = useTranslation();
  if (m.jenis === 'SISTEM')
    return (
      // Pesan sistem bisa panjang (nama-nama anggota) → kotak membulat, teks di tengah, tidak selebar layar.
      <View className="items-center">
        <View className="bg-card border border-neutral-200 rounded-xl px-2.5 py-1" style={{ maxWidth: '88%' }}>
          <Text className="text-[10.5px] leading-4 text-neutral-600 text-center">{m.isi}</Text>
        </View>
      </View>
    );
  const me = m.self;
  const img = m.file && m.jenis === 'GAMBAR' ? m.file : null;
  const ratio = img?.width && img?.height ? Math.min(1.6, Math.max(0.6, img.width / img.height)) : 1.33;
  return (
    <View className={`flex-row items-end gap-1.5 ${me ? 'justify-end' : 'justify-start'}`}>
      {/* Foto profil pengirim (pesan orang lain); anonim / tanpa foto → inisial. Tempat tetap dijaga supaya gelembung sejajar. */}
      {!me ? (
        <View style={{ width: 28 }}>{showAvatar && m.sender ? <Avatar name={m.sender.nama} fotoUrl={m.sender.anonim ? null : m.sender.fotoUrl} size={28} /> : null}</View>
      ) : null}
      {/* Pesan saya: gradien oranye (seperti tombol); pesan orang lain: kartu mengikuti mode terang/gelap. */}
      <Pressable
        onLongPress={onLong}
        delayLongPress={300}
        {...(me ? gx('rounded-2xl px-3 py-2 bg-brand-500', { maxWidth: '80%' }) : { className: 'rounded-2xl px-3 py-2 bg-card border border-neutral-100', style: { maxWidth: '76%' } })}
      >
        {ruang && !me && m.sender ? (
          <Text className="text-[11px] font-extrabold text-brand-700" numberOfLines={1}>
            {m.sender.nama}
            {m.sender.cabang ? <Text className="font-normal text-neutral-500"> · {m.sender.cabang}</Text> : null}
            {m.sender.peran === 'MODERATOR' ? <Text className="text-[9px] text-brand-800"> · {t('chat.moderator')}</Text> : null}
          </Text>
        ) : null}
        {m.replyTo ? (
          <View className={`border-l-2 pl-2 mb-1 ${me ? 'border-white/60' : 'border-brand-300'}`}>
            <Text className={`text-[11px] ${me ? 'text-white/85' : 'text-neutral-500'}`} numberOfLines={2}>
              <Text className="font-bold">{m.replyTo.nama}: </Text>
              {m.replyTo.cuplikan}
            </Text>
          </View>
        ) : null}
        {m.deleted ? (
          <Text className={`text-[13px] italic ${me ? 'text-white/80' : 'text-neutral-400'}`}>{t('chat.deleted')}</Text>
        ) : (
          <>
            {img ? (
              <Pressable onPress={() => void WebBrowser.openBrowserAsync(chatFileUrl(img.url)).catch(() => {})} onLongPress={onLong}>
                <Image source={{ uri: chatFileUrl(img.thumbUrl ?? img.url) }} style={{ width: 210, height: 210 / ratio, borderRadius: 10, marginBottom: m.isi ? 4 : 0 }} resizeMode="cover" />
              </Pressable>
            ) : null}
            {m.file && m.jenis === 'VOICE' ? (
              <View style={{ width: 220, maxWidth: '100%' }}>
                {playing ? (
                  <VoicePlayer uri={chatFileUrl(m.file.url)} durasi={m.file.durasi} label={t('chat.voice_note')} autoPlay />
                ) : (
                  // Pemutar baru dipasang saat diketuk: tidak mengunduh semua voice note di ruang.
                  <Pressable onPress={onPlay} onLongPress={onLong} accessibilityLabel={t('doa.voice_play')} className="flex-row items-center gap-3 bg-orange-50 border border-orange-100 rounded-2xl px-3 py-2.5">
                    <View {...gx('w-10 h-10 rounded-full bg-brand-500 items-center justify-center')}>
                      <Play size={18} color="#fff" fill="#fff" style={{ marginLeft: 2 }} />
                    </View>
                    <View className="flex-1 gap-1">
                      <Text className="text-xs font-semibold text-neutral-800" numberOfLines={1}>
                        {t('chat.voice_note')}
                      </Text>
                      <View className="h-1.5 rounded-full bg-orange-100" />
                    </View>
                    <Text className="text-xs text-neutral-600 tabular-nums">{fmtDur(m.file.durasi ?? 0)}</Text>
                  </Pressable>
                )}
              </View>
            ) : null}
            {m.file && m.jenis === 'FILE' ? (
              <Pressable
                onPress={() => void WebBrowser.openBrowserAsync(chatFileUrl(m.file!.url)).catch(() => {})}
                onLongPress={onLong}
                accessibilityRole="link"
                accessibilityLabel={m.file.nama ?? t('chat.file')}
                className={`flex-row items-center gap-2.5 rounded-xl px-2.5 py-2 ${m.isi ? 'mb-1' : ''} ${me ? 'bg-white/15' : 'bg-neutral-50 border border-neutral-100'}`}
                style={{ width: 230, maxWidth: '100%' }}
              >
                <View {...gx(`w-9 h-9 rounded-lg items-center justify-center ${me ? 'bg-white/25' : 'bg-brand-500'}`)}>
                  <FileText size={17} color="#fff" />
                </View>
                <View className="flex-1 min-w-0">
                  <Text className={`text-[13px] font-semibold ${me ? 'text-white' : 'text-neutral-900'}`} numberOfLines={2}>
                    {m.file.nama ?? t('chat.file')}
                  </Text>
                  <Text className={`text-[10.5px] ${me ? 'text-white/80' : 'text-neutral-500'}`} numberOfLines={1}>
                    {[m.file.size ? mbLabel(m.file.size) : null, t('chat.file_open')].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </Pressable>
            ) : null}
            {m.isi ? <Text className={`text-[13.5px] leading-5 ${me ? 'text-white' : 'text-neutral-900'}`}>{m.isi}</Text> : null}
          </>
        )}
        <View className="flex-row items-center justify-end gap-1 mt-0.5">
          {m.pinned ? <Pin size={10} color={me ? '#fff' : '#C2410C'} /> : null}
          {m.editedAt && !m.deleted ? (
            <Text className={`text-[9.5px] italic ${me ? 'text-white/75' : 'text-neutral-400'}`} numberOfLines={1} style={{ flexShrink: 1 }}>
              {t('chat.edited', { time: editedLabel(m.editedAt, lang) })} ·
            </Text>
          ) : null}
          <Text className={`text-[9.5px] ${me ? 'text-white/75' : 'text-neutral-400'}`}>{jam(m.createdAt, lang)}</Text>
          {me && !ruang ? <Text className={`text-[9.5px] ${me ? 'text-white/85' : ''}`}>{read ? '✓✓' : '✓'}</Text> : null}
        </View>
      </Pressable>
    </View>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 bg-black/40" onPress={onClose} />
      <View className="bg-card rounded-t-3xl px-4 pt-2.5 gap-2" style={{ paddingBottom: insets.bottom + 14 }}>
        <View className="w-10 h-1.5 rounded-full bg-neutral-300 self-center mb-1" />
        <Text className="text-[15px] font-extrabold text-neutral-900 mb-1">{title}</Text>
        {children}
      </View>
    </Modal>
  );
}

function SheetRow({ icon, title, sub, onPress, danger }: { icon: React.ReactNode; title: string; sub?: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} className="flex-row items-center gap-3 border border-neutral-200 rounded-2xl px-3 py-2.5">
      <View {...gx(`w-9 h-9 rounded-xl items-center justify-center ${danger ? 'bg-red-600' : 'bg-brand-500'}`)}>{icon}</View>
      <View className="flex-1 min-w-0">
        <Text className={`text-[13.5px] font-bold ${danger ? 'text-red-700' : 'text-neutral-900'}`}>{title}</Text>
        {sub ? <Text className="text-[11px] text-neutral-500 leading-4">{sub}</Text> : null}
      </View>
    </Pressable>
  );
}
