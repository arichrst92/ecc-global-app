/**
 * Kartu "Anda koordinator" (2.5.2) di detail ibadah / event — untuk anggota
 * dengan otoritas pelayanan di cabang itu. Hanya pelayanan yang sudah
 * ditugaskan admin di ibadah / event tsb; ibadah hari ini & mendatang, event
 * sebelum selesai (server mengirim daftar kosong selain itu → kartu tidak tampil).
 * "Atur" membuka lembar yang sama dengan Pelayanan → Jadwal.
 */
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Users } from 'lucide-react-native';

import { appAlert } from '@/components/ui/AppDialog';
import { MinistryIcon } from '@/components/ministry/MinistryIcon';
import { JadwalEditSheet, type JadwalEditing } from '@/components/ministry/JadwalEditSheet';
import { getKoordinatorSlots, getMinistryJadwal, type KoordinatorItem, type MinistryJadwal } from '@/api/ministry';
import { ApiError } from '@/types/api';
import { formatDateWithDay } from '@/utils/date';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

type Target = { kind: 'ibadah'; ibadahId: string; tanggal?: string | null } | { kind: 'event'; eventId: string };

export function KoordinatorCard({ target, className = '' }: { target: Target; className?: string }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const keyId = target.kind === 'ibadah' ? `${target.ibadahId}:${target.tanggal ?? ''}` : target.eventId;
  const q = useQuery({
    queryKey: ['ministry', 'koordinator', target.kind, keyId],
    queryFn: () =>
      getKoordinatorSlots(
        target.kind === 'ibadah' ? { ibadahId: target.ibadahId, tanggal: target.tanggal } : { eventId: target.eventId },
      ),
    retry: false,
    staleTime: 30_000,
  });
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [open, setOpen] = useState<{ ministryId: string; data: MinistryJadwal; editing: JadwalEditing } | null>(null);

  const d = q.data;
  if (!d || !d.items.length) return null;

  const atur = async (it: KoordinatorItem) => {
    setLoadingId(it.pelayanan.id);
    try {
      const data = await getMinistryJadwal(
        it.pelayanan.id,
        d.cabangId,
        target.kind === 'ibadah' ? { tanggal: d.tanggal } : { eventId: target.eventId },
      );
      let editing: JadwalEditing | null = null;
      if (target.kind === 'ibadah') {
        const slot = data.ibadah.find((x) => x.ibadahId === target.ibadahId && x.tanggal === d.tanggal);
        if (slot) editing = { kind: 'ibadah', item: slot };
      } else {
        const ev = data.events.find((x) => x.eventId === target.eventId);
        if (ev) editing = { kind: 'event', item: ev };
      }
      if (!editing) appAlert(t('koor.not_found'));
      else setOpen({ ministryId: it.pelayanan.id, data, editing });
    } catch (e) {
      appAlert(e instanceof ApiError ? e.message : t('error.network'));
    } finally {
      setLoadingId(null);
    }
  };

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['ministry', 'koordinator'] });
    void qc.invalidateQueries({ queryKey: target.kind === 'ibadah' ? ['ibadah', 'detail'] : ['event', 'detail'] });
  };

  return (
    <View className={`bg-brand-50 border border-brand-200 rounded-2xl p-3 ${className}`}>
      <View className="flex-row items-center gap-2">
        <View {...gx('w-[26px] h-[26px] rounded-[9px] bg-brand-500 items-center justify-center')}>
          <Users size={14} color="#fff" />
        </View>
        <Text className="flex-1 text-[13px] font-extrabold text-brand-800" numberOfLines={1}>
          {t('koor.title')}
        </Text>
        <Text className="text-[11px] font-semibold text-brand-700" numberOfLines={1} style={{ flexShrink: 1, maxWidth: '55%' }}>
          {target.kind === 'ibadah' && d.tanggal ? formatDateWithDay(d.tanggal, i18n.language) : t('koor.subtitle')}
        </Text>
      </View>
      <View className="gap-2 mt-2">
        {d.items.map((it) => {
          const kosong = it.jumlah === 0;
          const busy = loadingId === it.pelayanan.id;
          return (
            <View key={it.pelayanan.id} className="flex-row items-center gap-2.5 bg-card rounded-xl px-2.5 py-2">
              <MinistryIcon ikon={it.pelayanan.ikon} warna={it.pelayanan.warna} size={32} solid />
              <View className="flex-1 min-w-0">
                <Text className="text-[13px] font-extrabold text-neutral-900" numberOfLines={1}>
                  {it.pelayanan.nama}
                </Text>
                <Text className={`text-[11px] ${kosong ? 'text-red-600 font-bold' : 'text-neutral-500'}`} numberOfLines={1}>
                  {kosong ? t('ministry.jadwal_belum_ada') : `${t('ministry.jadwal_n_petugas', { count: it.jumlah })} · ${it.nama.join(', ')}`}
                </Text>
              </View>
              <Pressable
                onPress={() => void atur(it)}
                disabled={!!loadingId}
                accessibilityRole="button"
                accessibilityLabel={`${t('koor.atur')} ${it.pelayanan.nama}`}
                {...gx(`flex-row items-center gap-1 h-8 px-3 rounded-full ${kosong ? 'bg-brand-500' : 'bg-card border border-brand-200'}`)}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={kosong ? '#fff' : '#C2410C'} />
                ) : kosong ? (
                  <Plus size={13} color="#fff" />
                ) : (
                  <Pencil size={13} color={nc('#C2410C')} />
                )}
                <Text className={`text-xs font-extrabold ${kosong ? 'text-white' : 'text-brand-700'}`}>{t('koor.atur')}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      {open ? (
        <JadwalEditSheet
          ministryId={open.ministryId}
          data={open.data}
          editing={open.editing}
          onClose={() => setOpen(null)}
          onSaved={refresh}
        />
      ) : null}
    </View>
  );
}
