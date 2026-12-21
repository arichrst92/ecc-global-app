/**
 * Voice note prayer request (2026-12): direkam PENDOA untuk jemaat yang meminta doa
 * (tanpa batas durasi), diputar jemaat & pendoa. Juga dipakai chat.
 * Memakai expo-audio (sudah dipakai ECC Worship — bukan modul native baru);
 * butuh izin mikrofon (app.json) → hanya di build baru.
 */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';
import { Mic, Pause, Play, RotateCcw, Square, Trash2 } from 'lucide-react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

import { appAlert } from '@/components/ui/AppDialog';
import { useWorshipPlayer } from '@/stores/worship-player.store';
import { nc } from '@/theme/ThemeRoot';
import { gx } from '@/theme/gradient';

/** Rekaman mono 32 kbps AAC (.m4a) — jelas untuk suara & kecil (±80 menit per 20 MB batas unggah). */
const VOICE_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 32000,
};

/** Mode audio sama dengan ECC Worship (lagu tetap bisa diputar di latar setelah ini). */
const PLAY_MODE = { playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix', allowsRecording: false } as const;
const REC_MODE = { ...PLAY_MODE, allowsRecording: true } as const;

export function fmtDur(sec: number | null | undefined): string {
  const s = Math.max(0, Math.round(sec ?? 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Hentikan ECC Worship yang sedang diputar supaya suara tidak bertumpuk / tidak ikut terekam. */
export function pauseWorship() {
  const w = useWorshipPlayer.getState();
  if (w.playing) w.toggle();
}

/**
 * Layar tetap menyala selama merekam. Android: layar terkunci → app ke latar → mikrofon dihentikan
 * sistem (rekaman tanpa batas durasi bisa terpotong diam-diam). expo-keep-awake sudah dipakai Worship.
 */
export function useKeepAwakeWhile(on: boolean, tag: string) {
  useEffect(() => {
    if (!on || Platform.OS === 'web') return;
    void activateKeepAwakeAsync(tag).catch(() => {});
    return () => {
      void Promise.resolve(deactivateKeepAwake(tag)).catch(() => {});
    };
  }, [on, tag]);
}

export type LocalVoice = { uri: string; durasi: number };

/** File siap unggah dari rekaman lokal (web: Blob webm). */
export async function voiceFileOf(v: LocalVoice): Promise<{ uri: string; name: string; type: string; blob?: Blob }> {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(v.uri)).blob();
    const type = blob.type || 'audio/webm';
    const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
    return { uri: v.uri, name: `voice.${ext}`, type, blob };
  }
  return { uri: v.uri, name: 'voice.m4a', type: 'audio/mp4' };
}

// ── Pemutar ───────────────────────────────────────────────
export function VoicePlayer({ uri, durasi, label, autoPlay }: { uri: string; durasi?: number | null; label?: string; autoPlay?: boolean }) {
  const { t } = useTranslation();
  const player = useAudioPlayer(uri);
  const st = useAudioPlayerStatus(player);
  const total = st.duration && st.duration > 0 ? st.duration : (durasi ?? 0);
  const pos = st.currentTime ?? 0;
  const pct = total > 0 ? Math.min(1, pos / total) : 0;
  const ended = st.didJustFinish || (total > 0 && pos >= total - 0.2 && !st.playing);

  const toggle = async () => {
    if (st.playing) {
      player.pause();
      return;
    }
    pauseWorship();
    await setAudioModeAsync(PLAY_MODE).catch(() => {});
    if (ended) await player.seekTo(0).catch(() => {});
    player.play();
  };
  // Chat: pemutar baru dipasang saat diketuk → langsung diputar.
  useEffect(() => {
    if (!autoPlay) return;
    pauseWorship();
    void setAudioModeAsync(PLAY_MODE)
      .catch(() => {})
      .then(() => player.play());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View className="flex-row items-center gap-3 bg-orange-50 border border-orange-100 rounded-2xl px-3 py-2.5">
      <Pressable
        onPress={toggle}
        accessibilityLabel={st.playing ? t('doa.voice_pause') : t('doa.voice_play')}
        {...gx('w-10 h-10 rounded-full bg-brand-500 items-center justify-center')}
      >
        {!st.isLoaded && st.playing ? (
          <ActivityIndicator color="#fff" size="small" />
        ) : st.playing ? (
          <Pause size={18} color="#fff" fill="#fff" />
        ) : (
          <Play size={18} color="#fff" fill="#fff" style={{ marginLeft: 2 }} />
        )}
      </Pressable>
      <View className="flex-1 gap-1">
        <Text className="text-xs font-semibold text-neutral-800">{label ?? t('doa.voice_label')}</Text>
        <View className="h-1.5 rounded-full bg-orange-100 overflow-hidden">
          <View className="h-1.5 bg-brand-500" style={{ width: `${pct * 100}%` }} />
        </View>
      </View>
      <Text className="text-xs text-neutral-600 tabular-nums">
        {st.playing || pos > 0 ? `${fmtDur(pos)} / ${fmtDur(total)}` : fmtDur(total)}
      </Text>
    </View>
  );
}

// ── Perekam (form) ─────────────────────────────────────────
export function VoiceRecorder({
  maxDetik,
  hint,
  local,
  existing,
  onLocal,
  onRemoveExisting,
  localLabel,
  existingLabel,
  busy,
}: {
  /** Label pemutar untuk rekaman yang belum terkirim / yang sudah tersimpan di server. */
  localLabel?: string;
  existingLabel?: string;
  /** Sedang mengunggah → tombol rekam ulang & hapus dinonaktifkan. */
  busy?: boolean;
  /** Batas durasi (detik). Kosong = tanpa batas (voice note pendoa). */
  maxDetik?: number;
  /** Keterangan di tombol rekam (tanpa batas durasi). */
  hint?: string;
  local: LocalVoice | null;
  /** Voice note yang sudah tersimpan di server (saat mengubah doa). */
  existing: { url: string; durasi: number | null } | null;
  onLocal: (v: LocalVoice | null) => void;
  onRemoveExisting: () => void;
}) {
  const { t } = useTranslation();
  const recorder = useAudioRecorder(VOICE_OPTIONS);
  const rs = useAudioRecorderState(recorder, 250);
  const [starting, setStarting] = useState(false);
  const stopping = useRef(false);
  const elapsed = Math.floor((rs.durationMillis ?? 0) / 1000);
  useKeepAwakeWhile(rs.isRecording, 'voice-note-rec');

  const stop = async () => {
    if (stopping.current) return;
    stopping.current = true;
    try {
      const dur = Math.max(1, Math.round((recorder.currentTime || rs.durationMillis / 1000) ?? 0));
      await recorder.stop();
      await setAudioModeAsync(PLAY_MODE).catch(() => {});
      if (recorder.uri) onLocal({ uri: recorder.uri, durasi: maxDetik ? Math.min(dur, maxDetik) : dur });
    } finally {
      stopping.current = false;
    }
  };

  // Berhenti otomatis di batas durasi.
  useEffect(() => {
    if (maxDetik && rs.isRecording && elapsed >= maxDetik) void stop();
  }, [rs.isRecording, elapsed, maxDetik]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keluar dari layar saat merekam → hentikan.
  useEffect(
    () => () => {
      try {
        if (recorder.isRecording) void recorder.stop();
      } catch {
        /* sudah dilepas */
      }
    },
    [recorder],
  );

  const start = async () => {
    setStarting(true);
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        appAlert(t('doa.voice_perm_title'), t('doa.voice_perm_body'));
        return;
      }
      pauseWorship();
      await setAudioModeAsync(REC_MODE);
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      appAlert(t('doa.voice_perm_title'), t('doa.voice_error'));
    } finally {
      setStarting(false);
    }
  };

  const maxLabel = maxDetik ? fmtDur(maxDetik) : null;

  if (rs.isRecording) {
    return (
      <View className="flex-row items-center gap-3 bg-red-50 border border-red-100 rounded-2xl px-3 py-2.5">
        <View className="w-2.5 h-2.5 rounded-full bg-red-500" />
        <Text className="flex-1 text-sm font-semibold text-red-700 tabular-nums">
          {t('doa.voice_recording')} {fmtDur(elapsed)}{maxLabel ? ` / ${maxLabel}` : ''}
        </Text>
        <Pressable onPress={stop} {...gx('flex-row items-center gap-1.5 bg-red-600 rounded-full px-3 py-2')}>
          <Square size={14} color="#fff" fill="#fff" />
          <Text className="text-xs font-semibold text-white">{t('doa.voice_stop')}</Text>
        </Pressable>
      </View>
    );
  }

  const shown = local ?? (existing ? { uri: existing.url, durasi: existing.durasi ?? 0 } : null);
  if (shown) {
    return (
      <View className="gap-2">
        <VoicePlayer key={shown.uri} uri={shown.uri} durasi={shown.durasi} label={local ? localLabel : existingLabel} />
        <View className="flex-row gap-2" style={busy ? { opacity: 0.5 } : undefined}>
          <Pressable
            onPress={start}
            disabled={starting || busy}
            className="flex-row items-center gap-1.5 rounded-full border border-neutral-200 bg-card px-3 py-2"
          >
            <RotateCcw size={14} color={nc('#404040')} />
            <Text className="text-xs font-medium text-neutral-700">{t('doa.voice_rerecord')}</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            onPress={() => (local ? onLocal(null) : onRemoveExisting())}
            className="flex-row items-center gap-1.5 rounded-full border border-red-100 bg-card px-3 py-2"
          >
            <Trash2 size={14} color="#DC2626" />
            <Text className="text-xs font-medium text-red-600">{t('doa.voice_remove')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <Pressable
      onPress={start}
      disabled={starting}
      className="flex-row items-center gap-3 bg-card border border-dashed border-neutral-300 rounded-2xl px-4 py-3"
    >
      <View {...gx('w-9 h-9 rounded-full bg-brand-500 items-center justify-center')}>
        {starting ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Mic size={18} color="#FFFFFF" />}
      </View>
      <View className="flex-1">
        <Text className="text-sm font-semibold text-neutral-800">{t('doa.voice_add')}</Text>
        <Text className="text-xs text-neutral-500">{maxLabel ? t('doa.voice_hint', { max: maxLabel }) : (hint ?? '')}</Text>
      </View>
    </Pressable>
  );
}
