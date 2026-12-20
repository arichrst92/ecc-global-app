import { appAlert } from '@/components/ui/AppDialog';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { JemaatSearchModal } from '@/components/scanner/JemaatSearchModal';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Search, ArrowLeft, QrCode, RefreshCw } from 'lucide-react-native';

import { Button } from '@/components/ui/Button';
import { TipeRelasiPicker } from '@/components/family/TipeRelasiPicker';
import { useToast } from '@/components/ui/Toast';
import { useLinkByKode } from '@/hooks/useFamily';
import { useNotificationsStore } from '@/stores/notifications.store';
import { ApiError } from '@/types/api';
import type { TipeRelasi } from '@/types/tipeRelasi';
import { goBack } from '@/utils/nav';
import { nc } from '@/theme/ThemeRoot';
import { gx } from '@/theme/gradient';

export default function FamilyScanScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [scannedKode, setScannedKode] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [tipe, setTipe] = useState<TipeRelasi | null>(null);
  const showToast = useToast((s) => s.show);
  const linkMutation = useLinkByKode();

  function handleScan({ data }: { data: string }) {
    if (scannedKode) return; // already scanned
    // Normalize: BE expects 8 char alphanumeric uppercase
    const kode = data.trim().toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(kode)) {
      appAlert(t('family.scan_invalid_qr'));
      return;
    }
    setScannedKode(kode);
  }

  const addNotification = useNotificationsStore((s) => s.add);

  function handleSubmit() {
    if (!scannedKode || !tipe) return;
    linkMutation.mutate(
      { kode: scannedKode, tipeRelasiId: tipe.id },
      {
        onSuccess: (data) => {
          if (data.status === 'PENDING') {
            // 2.4.7 — menunggu persetujuan orangnya / walinya.
            showToast(data.message ?? t('family.request_sent'), 'success');
            router.replace('/family');
            return;
          }
          const name = data.target?.namaLengkap ?? '';
          showToast(t('family.link_success', { name }), 'success');
          addNotification({
            category: 'family',
            title: t('notif.family_link_title'),
            body: t('notif.family_link_body', { name }),
            deepLink: data.target?.id ? `/family/${data.target.id}` : '/family',
          });
          router.replace('/family');
        },
        onError: (err) => {
          if (err instanceof ApiError) {
            if (err.code === 'NOT_FOUND') {
              appAlert(t('family.kode_not_found'));
              setScannedKode(null);
            } else if (err.code === 'BAD_REQUEST') {
              appAlert(t('family.cant_link_self'));
              setScannedKode(null);
            } else if (err.code === 'CONFLICT') {
              appAlert(err.message || t('family.already_linked'));
              setScannedKode(null);
            } else {
              appAlert(err.message);
            }
          } else {
            appAlert(t('error.network'));
          }
        },
      },
    );
  }

  if (!permission) {
    return <View className="flex-1 bg-black" />;
  }

  if (!permission.granted) {
    return (
      <View className="flex-1 bg-neutral-50">
        <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
          <View className="px-4 py-2 flex-row items-center">
            <Pressable
              onPress={() => goBack(router)}
              className="w-10 h-10 items-center justify-center"
            >
              <ArrowLeft size={20} color={nc('#171717')} />
            </Pressable>
            <Text className="flex-1 text-base font-bold text-neutral-900">
              {t('family.scan_title')}
            </Text>
          </View>
        </SafeAreaView>
        <View className="flex-1 items-center justify-center px-8">
          <View {...gx('w-20 h-20 rounded-2xl bg-amber-500 items-center justify-center mb-4')}>
            <QrCode size={32} color="#FFFFFF" />
          </View>
          <Text className="text-lg font-bold text-neutral-900 text-center">
            {t('family.camera_permission_title')}
          </Text>
          <Text className="text-sm text-neutral-500 text-center mt-1 mb-4">
            {t('family.camera_permission_msg')}
          </Text>
          <Button
            label={t('family.allow_camera')}
            onPress={requestPermission}
            fullWidth={false}
            size="md"
          />
        </View>
      </View>
    );
  }

  // Permission granted — show camera or review screen
  if (scannedKode) {
    return (
      <View className="flex-1 bg-neutral-50">
        <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
          <View className="px-4 py-2 flex-row items-center">
            <Pressable
              onPress={() => goBack(router)}
              className="w-10 h-10 items-center justify-center"
            >
              <ArrowLeft size={20} color={nc('#171717')} />
            </Pressable>
            <Text className="flex-1 text-base font-bold text-neutral-900">
              {t('family.scan_review_title')}
            </Text>
          </View>
        </SafeAreaView>

        <View className="flex-1 px-5 pt-5">
          <View className="bg-card rounded-2xl p-4 border border-neutral-100 mb-4">
            <Text className="text-xs text-neutral-500 mb-1">{t('family.kode_label')}</Text>
            <Text className="text-2xl font-mono font-bold text-neutral-900 tracking-widest">
              {scannedKode}
            </Text>
          </View>

          <TipeRelasiPicker
            value={tipe}
            onChange={setTipe}
            disabled={linkMutation.isPending}
          />

          <Pressable
            onPress={() => setScannedKode(null)}
            className="mt-4 p-3 border border-neutral-200 rounded-xl flex-row items-center justify-center gap-2"
          >
            <RefreshCw size={14} color={nc('#525252')} />
            <Text className="text-sm font-medium text-neutral-700">
              {t('family.scan_again')}
            </Text>
          </Pressable>
        </View>

        <View className="bg-card border-t border-neutral-100 px-5 py-3">
          <SafeAreaView edges={['bottom']}>
            <Button
              label={t('family.link_member')}
              onPress={handleSubmit}
              loading={linkMutation.isPending}
              disabled={!tipe}
              fullWidth
              size="lg"
            />
          </SafeAreaView>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-black">
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={handleScan}
      />
      <SafeAreaView edges={['top']} className="absolute top-0 left-0 right-0">
        <View className="px-4 py-2 flex-row items-center">
          <Pressable
            onPress={() => goBack(router)}
            className="w-10 h-10 rounded-full bg-black/40 items-center justify-center"
          >
            <ArrowLeft size={20} color="#fff" />
          </Pressable>
          <Text className="flex-1 text-base font-bold text-white text-center mr-10">
            {t('family.scan_title')}
          </Text>
        </View>
      </SafeAreaView>

      {/* Frame overlay */}
      <View className="absolute inset-0 items-center justify-center" pointerEvents="none">
        <View
          className="border-2 border-white/70 rounded-2xl"
          style={{ width: 260, height: 260 }}
        />
        <Text className="text-white text-sm mt-4 px-8 text-center">
          {t('family.scan_hint')}
        </Text>
      </View>
      {/* Input manual: cari jemaat by kode / nama / no HP (kalau QR tidak terbaca) */}
      <View className="absolute bottom-10 left-0 right-0 items-center">
        <Pressable
          onPress={() => setSearchOpen(true)}
          {...gx('bg-brand-500 rounded-full px-5 py-3 flex-row items-center gap-2')}
        >
          <Search size={16} color="#FFFFFF" />
          <Text className="text-sm font-semibold text-white">{t('scanner.search_title')}</Text>
        </Pressable>
      </View>
      <JemaatSearchModal
        visible={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSubmit={(kode) => {
          setSearchOpen(false);
          handleScan({ data: kode });
        }}
      />
    </View>
  );
}
