/**
 * Kotak pengingat "cek folder Spam" — dipakai di semua layar yang mengirim
 * sesuatu ke email (OTP email, magic link, verifikasi email, klaim data lama).
 *
 * 2.5.2: dengan `email`, selama ±3 menit menanyakan server (`GET /auth/email-delivery`)
 * apakah email itu ditolak penyedia email (mis. kotak masuk penuh, alamat tidak ada).
 * Bila ya, kotak berubah merah berisi alasan dalam bahasa sehari-hari — jemaat tidak
 * menunggu email yang tidak akan datang. `nonce` dinaikkan saat kirim ulang.
 */
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MailWarning, MailX } from 'lucide-react-native';
import { api } from '@/api/client';

const POLL_MS = 6_000;
const WATCH_MS = 3 * 60_000;

type Status = { state: 'unknown' | 'ok' | 'problem'; kind?: string; message?: string };

export function SpamHint({ className = '', email, nonce = 0 }: { className?: string; email?: string; nonce?: number }) {
  const { t } = useTranslation();
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    setProblem(null);
    const target = email?.trim().toLowerCase();
    if (!target || !target.includes('@')) return;
    let stop = false;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = async () => {
      if (stop) return;
      try {
        const s = await api.get<Status>(`/auth/email-delivery?email=${encodeURIComponent(target)}`, {
          skipAuth: true,
          suppressErrorReport: true,
        });
        if (stop) return;
        if (s?.state === 'problem' && s.message) {
          setProblem(s.message);
          return;
        }
        // Server lama (≤ 2.5.1) / fitur mati → `unknown` terus; berhenti diam-diam.
        if (s?.state === 'unknown' && Date.now() - started > 30_000) return;
      } catch {
        // Endpoint belum ada / jaringan putus → abaikan, tetap pengingat biasa.
      }
      if (!stop && Date.now() - started < WATCH_MS) timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, 4_000);
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }, [email, nonce]);

  if (problem) {
    return (
      <View className={`flex-row gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 ${className}`}>
        <MailX size={18} color="#B91C1C" style={{ marginTop: 1 }} />
        <View className="flex-1">
          <Text className="text-sm font-semibold text-red-800 mb-0.5">{t('auth.email_undelivered_title')}</Text>
          <Text className="text-sm leading-5 text-red-800">{problem}</Text>
        </View>
      </View>
    );
  }
  return (
    <View className={`flex-row gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 ${className}`}>
      <MailWarning size={18} color="#B45309" style={{ marginTop: 1 }} />
      <Text className="flex-1 text-sm leading-5 text-amber-900">{t('auth.spam_hint')}</Text>
    </View>
  );
}
