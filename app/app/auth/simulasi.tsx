/**
 * /auth/simulasi?kode=… — penerima "Simulasi di Els App" dari Portal (2026-12, web).
 * Menukar kode sekali pakai (POST /auth/simulasi) dengan sesi hanya-lihat 30 menit
 * atas nama jemaat itu, lalu membuka Beranda. Lihat src/features/simulasi.
 */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MonitorSmartphone } from 'lucide-react-native';

import { api } from '@/api/client';
import { useAuthStore } from '@/stores/auth.store';
import type { AuthSuccessData } from '@/types/auth';
import { setSimInfo, type SimInfo } from '@/features/simulasi/simulasi';

export default function SimulasiScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ kode?: string }>();
  const login = useAuthStore((s) => s.login);
  const [error, setError] = useState<string | null>(null);
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const kode = typeof params.kode === 'string' ? params.kode : '';
    if (Platform.OS !== 'web') {
      setError('Simulasi hanya tersedia di Els App web.');
      return;
    }
    if (!kode) {
      setError('Tautan simulasi tidak lengkap. Buat lagi dari Portal.');
      return;
    }
    // Pengaman: sesi simulasi harus terpisah dari login Els App web pemilik browser
    // (skrip <head> mengganti localStorage tab ini dengan sessionStorage).
    if (window.localStorage !== window.sessionStorage) {
      setError('Browser ini tidak mendukung sesi simulasi terpisah. Coba Chrome / Edge versi terbaru, atau muat ulang Els App web lalu buat tautan baru.');
      return;
    }
    // Hapus kode dari alamat (riwayat browser).
    try {
      window.history.replaceState(null, '', '/auth/simulasi');
    } catch {
      // abaikan
    }
    (async () => {
      try {
        const d = await api.post<AuthSuccessData & { simulasi: SimInfo }>('/auth/simulasi', { kode }, { skipAuth: true });
        setSimInfo(d.simulasi);
        await login(d.accessToken, d.refreshToken, d.user);
        router.replace('/(tabs)');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Gagal memulai simulasi.');
      }
    })();
  }, [params.kode, login, router]);

  return (
    <View className="flex-1 items-center justify-center bg-white px-8">
      <MonitorSmartphone size={40} color="#0284C7" />
      <Text className="mt-3 text-base font-bold text-neutral-900">Simulasi di Els App</Text>
      {error ? (
        <Text className="mt-2 text-center text-sm text-red-600">{error}</Text>
      ) : (
        <>
          <ActivityIndicator className="mt-4" color="#0284C7" />
          <Text className="mt-2 text-center text-sm text-neutral-500">Menyiapkan tampilan jemaat…</Text>
        </>
      )}
    </View>
  );
}
