import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ListChecks } from 'lucide-react-native';

import { JemaatSearchModal } from '@/components/scanner/JemaatSearchModal';
import { ScanResultModal, type ScanResultKind } from '@/components/scanner/ScanResultModal';
import { ScannerCamera } from '@/components/scanner/ScannerCamera';
import { ScanListModal, type ScanListTab, type ScanTamuFilter } from '@/components/scanner/ScanListModal';
import { ScannerInfoPanel } from '@/components/scanner/ScannerInfoPanel';
import { WalkInGuestModal } from '@/components/tamu/WalkInGuestModal';
import { useEventDetail } from '@/hooks/useEvents';
import { useCheckinEvent, useEventCheckinStats, useScannerEvents } from '@/hooks/useScanner';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';

export default function ScannerEventScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const eventsQuery = useScannerEvents();
  const eventMeta = eventsQuery.data?.find((e) => e.eventId === id);

  const checkinMutation = useCheckinEvent(id);
  const statsQuery = useEventCheckinStats(id);

  const [manualOpen, setManualOpen] = useState(false);
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [listTab, setListTab] = useState<ScanListTab>('petugas');
  const [listTamu, setListTamu] = useState<ScanTamuFilter>('all');
  const openList = (tab: ScanListTab, tamu: ScanTamuFilter = 'all') => {
    setListTab(tab);
    setListTamu(tamu);
    setListOpen(true);
  };
  // Info tipe bayar untuk form tamu walk-in.
  const eventDetail = useEventDetail(id);
  const [result, setResult] = useState<ScanResultKind | null>(null);
  const [pendingKode, setPendingKode] = useState<string | null>(null);

  function runCheckin(kode: string, force = false) {
    setPendingKode(kode);
    checkinMutation.mutate(
      { kode, force },
      {
        onSuccess: ({ data, meta }) => {
          setManualOpen(false);
          setResult({
            kind: 'success',
            namaLengkap: data.jemaat.namaLengkap,
            fotoUrl: data.jemaat.fotoUrl,
            alreadyCheckedIn: meta.alreadyCheckedIn,
            // Datang lewat 30 menit setelah mulai → dicatat sebagai walk-in.
            walkIn: meta.walkIn === true,
            tamu: data.tamu ?? null,
          });
          statsQuery.refetch();
        },
        onError: (err) => {
          setManualOpen(false);
          if (err instanceof ApiError) {
            if (err.code === 'NOT_FOUND') {
              setResult({ kind: 'not_found', kode });
            } else if (err.code === 'FORBIDDEN') {
              setResult({ kind: 'forbidden', message: err.message });
            } else if (err.code === 'CONFLICT') {
              setResult({ kind: 'conflict', message: err.message });
            } else {
              setResult({ kind: 'error', message: err.message });
            }
          } else {
            setResult({ kind: 'error', message: t('error.network') });
          }
        },
      },
    );
  }

  function dismissResult() {
    setResult(null);
    setPendingKode(null);
  }

  function handleForce() {
    if (!pendingKode) return;
    runCheckin(pendingKode, true);
  }

  const stats = statsQuery.data;
  const isPaused = result !== null || manualOpen || checkinMutation.isPending;

  return (
    <View className="flex-1 bg-black">
      <ScannerCamera
        paused={isPaused || walkInOpen || listOpen}
        onScan={(kode) => runCheckin(kode)}
        onManualInput={() => setManualOpen(true)}
        onWalkInGuest={eventDetail.data ? () => setWalkInOpen(true) : undefined}
      />
      {eventDetail.data ? (
        <WalkInGuestModal
          visible={walkInOpen}
          target={{
            kind: 'event',
            eventId: id,
            tipeBayar: eventDetail.data.tipeBayar,
            nominal: eventDetail.data.nominal as string | number | null | undefined,
          }}
          onClose={() => setWalkInOpen(false)}
          onDone={() => statsQuery.refetch()}
        />
      ) : null}

      <SafeAreaView edges={['top']} className="absolute top-0 left-0 right-0">
        <View className="px-4 py-2 flex-row items-center">
          <Pressable
            onPress={() => goBack(router)}
            className="w-10 h-10 rounded-full bg-black/40 items-center justify-center"
          >
            <ArrowLeft size={20} color="#fff" />
          </Pressable>
          <View className="flex-1 ml-2">
            <Text className="text-white font-bold text-sm" numberOfLines={1}>
              {eventMeta?.judul ?? t('scanner.title')}
            </Text>
            <Text className="text-white/70 text-[10px]" numberOfLines={1}>
              {eventMeta?.lokasi ?? ''}
            </Text>
          </View>
          {/* Jumlah hadir — ketuk untuk lihat daftar peserta yang sudah discan */}
          <Pressable
            onPress={() => openList('petugas')}
            accessibilityLabel={t('scanner.list_open')}
            className="bg-black/50 px-3 py-1.5 rounded-full flex-row items-center gap-1.5 active:opacity-70"
          >
            <View className="w-2 h-2 rounded-full bg-emerald-400" />
            {stats ? (
              <Text className="text-white text-xs font-bold">
                {stats.hadir}
                {stats.quotaPeserta ? `/${stats.quotaPeserta}` : `/${stats.total}`}
              </Text>
            ) : null}
            <ListChecks size={14} color="#fff" />
          </Pressable>
        </View>
        <ScannerInfoPanel
          info={stats?.event ? { ...stats.event, lokasi: null } : null}
          window={stats?.scanWindow}
          onOpenList={openList}
          counts={[
            {
              key: 'hadir',
              label: t('scanner.c_hadir'),
              value: stats?.belumHadir != null ? stats.hadir : undefined,
              tab: 'semua',
              tone: 'green',
            },
            {
              key: 'belum',
              label: t('scanner.c_belum'),
              value: stats?.belumHadir,
              tab: 'belum',
              tone: 'amber',
            },
            {
              key: 'walkin',
              label: t('scanner.c_walkin'),
              value: stats?.walkIn || undefined,
              tab: 'petugas',
              tone: 'violet',
            },
            {
              key: 'late',
              label: t('scanner.c_late'),
              value: stats?.late || undefined,
              tab: 'petugas',
              tone: 'amber',
            },
            {
              key: 'self',
              label: t('scanner.c_self'),
              value: stats?.self || undefined,
              tab: 'semua',
              tone: 'sky',
            },
            {
              key: 'me',
              label: t('scanner.c_me'),
              value: stats?.byMe != null ? stats.byMe : undefined,
              tab: 'petugas',
            },
            // Tamu hadir per kategori (server ≥ 2026-12) — ketuk → daftar tersaring.
            {
              key: 'visitor',
              label: t('scanner.c_visitor'),
              value: stats?.tamuHadir?.visitor || undefined,
              tab: 'semua',
              tone: 'sky',
              tamu: 'VISITOR',
            },
            {
              key: 'newcomer',
              label: t('scanner.c_newcomer'),
              value: stats?.tamuHadir?.newComer || undefined,
              tab: 'semua',
              tone: 'green',
              tamu: 'NEW_COMER',
            },
          ]}
        />
      </SafeAreaView>

      <ScanListModal
        visible={listOpen}
        onClose={() => setListOpen(false)}
        target={{ kind: 'event', eventId: id }}
        initialTab={listTab}
        initialTamu={listTamu}
      />

      <JemaatSearchModal
        purpose="checkin"
        visible={manualOpen}
        onClose={() => setManualOpen(false)}
        onSubmit={(kode) => runCheckin(kode)}
        loading={checkinMutation.isPending}
      />

      <ScanResultModal
        result={result}
        onDismiss={dismissResult}
        onForce={result?.kind === 'conflict' ? handleForce : undefined}
        onScanAgain={dismissResult}
        forceLoading={checkinMutation.isPending}
      />
    </View>
  );
}
