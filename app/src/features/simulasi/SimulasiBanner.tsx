/**
 * Banner tetap "Mode simulasi" (Els App web) + layar "Simulasi selesai".
 * Tidak bisa ditutup; tombol Keluar mengakhiri sesi & menutup tab.
 */
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Eye, LogOut } from 'lucide-react-native';

import { api } from '@/api/client';
import { useAuthStore } from '@/stores/auth.store';
import { clearSimulasi, getSimInfo, isSimulasi } from './simulasi';

const sisa = (iso: string) => Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 60_000));

export function SimulasiBanner() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const logout = useAuthStore((s) => s.logout);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);
  if (!isSimulasi()) return null;
  const info = getSimInfo();
  const ended = !info || !info.namaLengkap || !isAuthenticated || sisa(info.expiresAt) <= 0;

  if (ended) {
    return (
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999 }} className="items-center justify-center bg-white px-8">
        <Eye size={36} color="#0284C7" />
        <Text className="mt-3 text-base font-bold text-neutral-900">Simulasi selesai</Text>
        <Text className="mt-1 text-center text-sm text-neutral-500">Sesi simulasi sudah berakhir. Tutup tab ini, atau mulai lagi dari Portal.</Text>
      </View>
    );
  }

  const keluar = async () => {
    try {
      // Server mencatat "simulasi selesai" di Audit Log (tidak memengaruhi sesi jemaat).
      await api.post('/auth/logout', {}).catch(() => {});
      await logout();
    } finally {
      clearSimulasi();
      try {
        window.close();
      } catch {
        // abaikan
      }
    }
  };

  return (
    <View className="flex-row items-center gap-2 bg-sky-700 px-3 py-1.5">
      <Eye size={14} color="#fff" />
      <Text className="flex-1 text-[12px] text-white" numberOfLines={1}>
        <Text className="font-bold">Mode simulasi · hanya lihat</Text> — sebagai {info.namaLengkap} · oleh {info.oleh} · sisa {sisa(info.expiresAt)} menit
      </Text>
      <Pressable onPress={keluar} className="flex-row items-center gap-1 rounded-full bg-white/20 px-2.5 py-1">
        <LogOut size={12} color="#fff" />
        <Text className="text-[11px] font-semibold text-white">Keluar</Text>
      </Pressable>
    </View>
  );
}
