/**
 * CKids Tab — parent view untuk anak point + katalog hadiah + history.
 *
 * Layout:
 * 1. Anak selector (kalau multi anak) — dropdown
 * 2. Point balance card besar (per cabang)
 * 3. Tombol "Tunjukkan QR ke Stall"
 * 4. Katalog grid hadiah cabang (3-kolom)
 * 5. History redeem list
 *
 * Redeem di mobile → TIDAK ada. Anak harus datang fisik ke stall di
 * subdomain ckids.eccchurch.global.
 *
 * Per BE notice ckids-mobile-tab 2026-08-01.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Modal } from '@/components/ui/Modal';
import { formatInstantDate } from '@/utils/time';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  Baby,
  Check,
  ChevronDown,
  Church,
  Gift,
  ArrowDownLeft,
  Coins,
  History,
  Info,
  QrCode,
  ShoppingBag,
  Stamp,
} from 'lucide-react-native';
import { AttendanceBook } from '@/components/ckids/AttendanceBook';

import { Avatar } from '@/components/ui/Avatar';
import { MemberQrCard } from '@/components/qr/MemberQrCard';
import { Button } from '@/components/ui/Button';
import {
  useHadiahKatalog,
  useMyChildren,
  CKIDS_KEYS,
  useMyChildrenGroupedBalances,
  useChildRedeemHistory,
  useChildPointHistory,
} from '@/hooks/useCKids';
import { useCKidsSelectionStore } from '@/stores/ckids-selection.store';
import type { ChildGroupedBalance, HadiahKatalog, HadiahRedeem } from '@/types/ckids';
import type { PointHistoryItem } from '@/api/ckids';
import { env } from '@/config/env';
import { ageInYears, ckidsMaxAge } from '@/utils/ckidsAge';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';
import { SheetNavSpacer } from '@/components/ui/SheetNavSpacer';
import { ElsEmptyIcon } from '@/components/ui/ElsEmptyIcon';
import { GuestTabPrompt } from '@/components/guest/GuestTabPrompt';
import { useAuthStore } from '@/stores/auth.store';
import { useViewingBranch } from '@/hooks/useViewingBranch';
import { SkeletonBlock, SkeletonCard, SkeletonGroup, SkeletonList } from '@/components/ui/Skeleton';
import { CountUpText } from '@/components/ui/CountUpText';

export default function CKidsTabScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const router = useRouter();

  const { children: myChildren, isPending: childrenPending, isEmpty } = useMyChildren();
  const isGuest = useAuthStore((st) => st.isGuest);
  /** "8 tahun" dari tanggal lahir; null kalau belum diisi. */
  const ageText = (tgl: string | null | undefined) => {
    const a = ageInYears(tgl);
    return a === null ? null : t('ckids.age_years', { count: a });
  };
  const balancesQuery = useMyChildrenGroupedBalances();

  const selectedAnakId = useCKidsSelectionStore((s) => s.selectedAnakId);
  const setSelectedAnakId = useCKidsSelectionStore((s) => s.setSelectedAnakId);
  const ensureDefault = useCKidsSelectionStore((s) => s.ensureDefault);
  const hydrate = useCKidsSelectionStore((s) => s.hydrate);
  const isHydrating = useCKidsSelectionStore((s) => s.isHydrating);

  const [selectorOpen, setSelectorOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [cabangPickerOpen, setCabangPickerOpen] = useState(false);
  const [selectedCabangId, setSelectedCabangId] = useState<string | null>(null);
  const [hadiahDetail, setHadiahDetail] = useState<HadiahKatalog | null>(null);
  /** Katalog & riwayat dalam tab — tidak perlu scroll panjang. */
  const [listTab, setListTab] = useState<'katalog' | 'point' | 'history' | 'hadir'>('katalog');
  const [pointLimit, setPointLimit] = useState(50);
  // Cabang aktif app (pemilih cabang di Beranda) → default cabang CKids.
  const { branch: activeBranch } = useViewingBranch();

  // Hydrate selection store on mount (parallel dgn other stores at app boot)
  useEffect(() => {
    hydrate();
  }, [hydrate]);

  // Merged list: semua anak dari family relations + balance data (kalau ada).
  // Fix M50: anak baru yg belum earn point tetap muncul di selector — BE
  // /me/children-points skip anak tanpa balance (design intent).
  const anakSelectorList = useMemo(() => {
    return myChildren.map((rel) => {
      const balance = balancesQuery.data.find((b) => b.anak.id === rel.jemaat.id);
      return {
        anak: {
          id: rel.jemaat.id,
          namaLengkap: rel.jemaat.namaLengkap,
          fotoUrl: rel.jemaat.fotoUrl,
          kode: rel.jemaat.kode,
          cabang: rel.jemaat.cabang,
          tanggalLahir: rel.jemaat.tanggalLahir ?? null,
        },
        balance: balance ?? null, // null = anak belum earn point
      };
    });
  }, [myChildren, balancesQuery.data]);

  // Auto-select first anak kalau belum ada selection + list ready
  useEffect(() => {
    if (!isHydrating && !selectedAnakId && anakSelectorList.length > 0) {
      ensureDefault(anakSelectorList[0].anak.id);
    }
  }, [isHydrating, selectedAnakId, anakSelectorList, ensureDefault]);

  const selectedEntry = useMemo(() => {
    if (anakSelectorList.length === 0) return null;
    if (!selectedAnakId) return anakSelectorList[0];
    return anakSelectorList.find((e) => e.anak.id === selectedAnakId) ?? anakSelectorList[0];
  }, [selectedAnakId, anakSelectorList]);

  const selected: ChildGroupedBalance | null = selectedEntry?.balance ?? null;

  // List cabang available untuk anak yg dipilih.
  // Includes: (1) cabang tempat anak punya balance + (2) cabang home anak
  // dari family relations (kalau berbeda dgn balance cabang).
  const availableCabangList = useMemo(() => {
    const list: { id: string; nama: string }[] = [];
    const seen = new Set<string>();
    if (selected) {
      for (const b of selected.balances) {
        if (!seen.has(b.cabang.id)) {
          list.push({ id: b.cabang.id, nama: b.cabang.nama });
          seen.add(b.cabang.id);
        }
      }
    }
    // Kalau cabang home anak belum masuk (mis. baru add anak, belum earn point)
    const homeCabang = selectedEntry?.anak.cabang;
    if (homeCabang && !seen.has(homeCabang.id)) {
      list.push({ id: homeCabang.id, nama: homeCabang.nama });
      seen.add(homeCabang.id);
    }
    // Cabang aktif app selalu bisa dipilih (paling depan).
    if (activeBranch && !seen.has(activeBranch.id)) {
      list.unshift({ id: activeBranch.id, nama: activeBranch.nama });
    }
    return list;
  }, [selected, selectedEntry, activeBranch]);

  // Cabang aktif app berganti → ikuti cabang aktif (lepas pilihan manual).
  useEffect(() => {
    setSelectedCabangId(null);
  }, [activeBranch?.id]);

  // Reset cabang selection saat anak berganti — auto-pick sesuai priority
  useEffect(() => {
    if (!selectedEntry) return;
    // Kalau selectedCabangId tidak valid untuk anak baru → reset
    if (selectedCabangId && !availableCabangList.find((c) => c.id === selectedCabangId)) {
      setSelectedCabangId(null);
    }
  }, [selectedEntry?.anak.id, availableCabangList, selectedCabangId, selectedEntry]);

  // Cabang yang ditampilkan: pilihan manual → cabang aktif app → cabang dgn
  // poin terbesar → cabang home anak. Poin & katalog mengikuti cabang ini.
  const cabangId =
    selectedCabangId ??
    activeBranch?.id ??
    (selected?.balances.length
      ? selected.balances.reduce((max, curr) => (curr.balance > max.balance ? curr : max), selected.balances[0]!).cabang.id
      : undefined) ??
    selectedEntry?.anak.cabang?.id;

  // Poin di cabang yang ditampilkan (null = belum punya poin di cabang ini).
  const primaryBalance = useMemo(
    () => (selected && cabangId ? (selected.balances.find((b) => b.cabang.id === cabangId) ?? null) : null),
    [selected, cabangId],
  );

  const activeCabangNama = useMemo(() => {
    if (!cabangId) return null;
    const found =
      availableCabangList.find((c) => c.id === cabangId) ??
      (selectedEntry?.anak.cabang?.id === cabangId
        ? selectedEntry.anak.cabang
        : null);
    return found?.nama ?? null;
  }, [cabangId, availableCabangList, selectedEntry]);
  const katalogQuery = useHadiahKatalog(cabangId);
  // Post BE response 2026-08-03: dedicated endpoint scope by JemaatRelasi
  // (cabangId tidak dipakai — BE filter by jemaatId + parent guard)
  const historyQuery = useChildRedeemHistory(selectedEntry?.anak.id, 50);
  // Riwayat point (2.5.2): kapan point didapat & ditukar, di cabang yang ditampilkan.
  const pointQuery = useChildPointHistory(selectedEntry?.anak.id, cabangId, pointLimit);
  // Riwayat di cabang yang ditampilkan (data lama tanpa cabang tetap tampil).
  const historyItems = (historyQuery.data ?? []).filter((r) => !r.cabang || !cabangId || r.cabang.id === cabangId);

  // Spinner hanya saat ditarik (refetch otomatis tidak menggeser konten).
  // Tarik untuk segarkan: saldo point ikut dimuat ulang (dulu hanya katalog & riwayat).
  const qc = useQueryClient();
  const { refreshing: isRefreshing, onRefresh: refresh } = usePullToRefresh(() =>
    Promise.all([qc.invalidateQueries({ queryKey: CKIDS_KEYS.childrenPoints() }), katalogQuery.refetch(), historyQuery.refetch(), pointQuery.refetch()]),
  );
  // Tab tetap ter-mount di belakang → saat tab CKids dibuka lagi, point & riwayat dimuat ulang.
  const focused = useIsFocused();
  useEffect(() => {
    if (focused) void qc.invalidateQueries({ queryKey: CKIDS_KEYS.all, refetchType: 'active' });
  }, [focused, qc]);

  // Mode tamu → ajakan daftar (CKids memakai data Keluarga di akun).
  if (isGuest) return <GuestTabPrompt title={t('ckids.guest_title')} body={t('ckids.guest_body')} />;

  // Tab CKids selalu tampil. Belum ada anak ≤ ckidsMaxAge() tahun (atau tanggal
  // lahirnya belum diisi) → jelaskan cara menambahkan anak di Keluarga.
  if (!childrenPending && isEmpty) {
    return (
      <SafeAreaView className="flex-1 bg-card" edges={['top']}>
        <View className="px-5 pt-3 pb-2.5 border-b border-neutral-100">
          <Text className="text-lg font-bold text-neutral-900">CKids</Text>
          <Text className="text-xs text-neutral-500">{t('ckids.tab_sub')}</Text>
        </View>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32, paddingVertical: 32 }}>
          <ElsEmptyIcon size={80} className="mb-4" />
          <Text className="text-lg font-bold text-neutral-900 text-center mb-2">{t('ckids.empty_title')}</Text>
          <Text className="text-sm text-neutral-500 text-center leading-5 mb-6">
            {t('ckids.empty_body', { max: ckidsMaxAge() })}
          </Text>
          <Button label={t('ckids.add_child_cta')} onPress={() => router.push('/family/add' as never)} />
          <Text className="text-xs text-neutral-400 text-center leading-4 mt-4">{t('ckids.empty_dob_hint')}</Text>
          <Pressable onPress={() => router.push('/family' as never)} hitSlop={8} className="mt-3">
            <Text className="text-xs font-semibold text-brand-600">{t('ckids.empty_open_family')}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (childrenPending || balancesQuery.isPending) {
    return (
      <SafeAreaView className="flex-1 bg-neutral-50" edges={['top']}>
        <SkeletonGroup style={{ paddingHorizontal: 16, paddingTop: 16, gap: 12 }}>
          <SkeletonBlock h={32} w="60%" r={10} />
          <SkeletonCard height={72} radius={22} />
          <SkeletonBlock h={38} r={14} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={{ width: '47%' }}>
                <SkeletonBlock h={150} r={14} />
              </View>
            ))}
          </View>
        </SkeletonGroup>
      </SafeAreaView>
    );
  }

  const kidAge = ckidsMaxAge() + 1;
  const pts = primaryBalance?.balance ?? 0;
  const multiChild = anakSelectorList.length > 1;

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2.5 flex-row items-center gap-2.5">
          <View {...gx('w-8 h-8 rounded-xl bg-brand-500 items-center justify-center')}>
            <Baby size={18} color="#FFFFFF" />
          </View>
          <Text className="text-base font-extrabold text-neutral-900 flex-1" numberOfLines={1}>
            {t('ckids.tab_title_age', { age: kidAge })}
          </Text>
        </View>
      </SafeAreaView>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor="#F97316" />
        }
      >
        {/* Kartu anak (compact): pilih anak · point · QR */}
        {selectedEntry ? (
          <View className="mx-4 mt-3">
            <View {...gx('rounded-[24px] bg-brand-500 overflow-hidden')}>
              {/* konfeti */}
              <View pointerEvents="none" style={{ position: 'absolute', left: '42%', top: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: '#FDE047' }} />
              <View pointerEvents="none" style={{ position: 'absolute', left: '58%', bottom: 10, width: 5, height: 5, borderRadius: 3, backgroundColor: '#F9A8D4' }} />
              <View pointerEvents="none" style={{ position: 'absolute', right: -24, top: -24, width: 90, height: 90, borderRadius: 45, backgroundColor: 'rgba(255,255,255,0.12)' }} />
              <View className="flex-row items-center px-3.5 py-3 gap-3">
                <Pressable
                  onPress={() => (multiChild ? setSelectorOpen(true) : undefined)}
                  disabled={!multiChild}
                  className="flex-1 flex-row items-center gap-2.5 min-w-0 active:opacity-80"
                  accessibilityLabel={t('ckids.selected_anak')}
                >
                  <View className="rounded-full bg-white p-0.5">
                    <Avatar size={42} name={selectedEntry.anak.namaLengkap} fotoUrl={selectedEntry.anak.fotoUrl} gradient />
                  </View>
                  <View className="flex-1 min-w-0">
                    <View className="flex-row items-center gap-1">
                      <Text className="text-[15px] font-extrabold text-white flex-shrink" numberOfLines={1}>
                        {selectedEntry.anak.namaLengkap}
                      </Text>
                      {multiChild ? <ChevronDown size={16} color="#FFFFFF" /> : null}
                    </View>
                    <Text className="text-[11px] text-white/85" numberOfLines={1}>
                      {[ageText(selectedEntry.anak.tanggalLahir), activeCabangNama ?? selectedEntry.anak.cabang?.nama].filter(Boolean).join(' · ') || '—'}
                    </Text>
                  </View>
                </Pressable>
                {/* Point */}
                <View className="items-center rounded-2xl bg-white px-2.5 py-1.5" style={{ transform: [{ rotate: '-3deg' }] }}>
                  <View className="flex-row items-center gap-1">
                    <Coins size={13} color="#EA580C" />
                    {/* Angka panjang (mis. 12.500) mengecil sendiri — tidak terpotong / mendorong nama */}
                    <CountUpText
                      value={pts}
                      format={(v) => Math.round(v).toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')}
                      className="text-lg font-extrabold"
                      style={{ lineHeight: 22, maxWidth: 64, color: '#EA580C' }}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.55}
                    />
                  </View>
                  <Text className="text-[9px] font-extrabold uppercase tracking-wider" style={{ color: '#C2410C' }}>{t('ckids.points_unit')}</Text>
                </View>
                {/* QR anak */}
                <Pressable
                  onPress={() => setQrOpen(true)}
                  accessibilityLabel={t('ckids.show_qr_cta')}
                  className="w-11 h-11 rounded-2xl bg-white/20 border border-white/40 items-center justify-center active:opacity-80"
                >
                  <QrCode size={22} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
            {/* Cabang lain (anak punya point di 2+ cabang) */}
            {availableCabangList.length > 1 && activeCabangNama ? (
              <Pressable
                onPress={() => setCabangPickerOpen(true)}
                className="self-start mt-2 flex-row items-center gap-1.5 rounded-full bg-card border border-neutral-200 px-3 py-1.5 active:opacity-80"
              >
                <Church size={13} color="#EA580C" />
                <Text className="text-xs font-bold text-neutral-700" numberOfLines={1}>
                  {activeCabangNama}
                </Text>
                <ChevronDown size={13} color={nc('#737373')} />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* Katalog hadiah / Riwayat tukar — tab supaya halaman tidak terlalu panjang */}
        <View className="mx-4 mt-3 flex-row bg-neutral-100 rounded-2xl p-1">
          {(
            [
              ['katalog', t('ckids.tab_katalog'), katalogQuery.data?.length ?? 0],
              ['point', t('ckids.tab_point'), 0],
              ['history', t('ckids.tab_redeem'), historyItems.length],
              ['hadir', t('ckids.tab_book'), 0],
            ] as const
          ).map(([k, label, n]) => (
            <Pressable
              key={k}
              onPress={() => setListTab(k)}
              className={`flex-1 flex-row items-center justify-center gap-1.5 py-2 rounded-lg ${listTab === k ? 'bg-card' : ''}`}
            >
              {k === 'katalog' ? (
                <ShoppingBag size={14} color={listTab === k ? '#F97316' : nc('#737373')} />
              ) : k === 'point' ? (
                <Coins size={14} color={listTab === k ? '#F97316' : nc('#737373')} />
              ) : k === 'hadir' ? (
                <Stamp size={14} color={listTab === k ? '#F97316' : nc('#737373')} />
              ) : (
                <History size={14} color={listTab === k ? '#F97316' : nc('#737373')} />
              )}
              <Text className={`text-xs font-bold ${listTab === k ? 'text-neutral-900' : 'text-neutral-500'}`} numberOfLines={1}>
                {label}
                {n ? ` (${n})` : ''}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Katalog hadiah — grid 2 kolom (foto, poin, judul). Deskripsi &
            stok hanya di detail modal saat item di-tap. */}
        {listTab === 'katalog' ? (
        <View className="bg-card mt-3 p-4">
          {/* Tukar hadiah hanya di stall */}
          <View className="mb-3 flex-row items-start gap-2 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2">
            <Info size={13} color={nc('#92400e')} style={{ marginTop: 1 }} />
            <Text className="text-[11px] text-amber-800 flex-1 leading-4">{t('ckids.stall_info')}</Text>
          </View>
          {katalogQuery.isPending && !!cabangId ? (
            <SkeletonGroup style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={{ width: '47%' }}>
                  <SkeletonBlock h={150} r={14} />
                </View>
              ))}
            </SkeletonGroup>
          ) : katalogQuery.isError ? (
            // Jangan tampil "katalog kosong" kalau sebenarnya gagal dimuat.
            <View className="items-center py-8">
              <Gift size={32} color="#FCA5A5" />
              <Text className="text-xs text-neutral-500 mt-2 text-center">{t('ckids.katalog_error')}</Text>
              <Pressable onPress={() => katalogQuery.refetch()} {...gx('mt-3 px-4 py-2 bg-brand-500 rounded-lg')}>
                <Text className="text-white font-semibold text-xs">{t('common.retry')}</Text>
              </Pressable>
            </View>
          ) : katalogQuery.data && katalogQuery.data.length > 0 ? (
            // Grid 2 kolom pakai baris biasa (bukan FlatList numColumns):
            // FlatList bersarang di ScrollView + numColumns tidak tampil di
            // sebagian HP Android.
            <View style={{ gap: 10 }}>
              {chunkPairs(katalogQuery.data).map((pair) => (
                <View key={pair[0]!.id} style={{ flexDirection: 'row', gap: 10 }}>
                  {pair.map((item) => (
                    <HadiahTile
                      key={item.id}
                      item={item}
                      currentBalance={primaryBalance?.balance ?? 0}
                      onPress={() => setHadiahDetail(item)}
                    />
                  ))}
                  {/* Baris ganjil → spacer supaya lebar kartu tetap setengah */}
                  {pair.length === 1 ? <View style={{ flex: 1 }} /> : null}
                </View>
              ))}
            </View>
          ) : (
            <View className="items-center py-8">
              <ElsEmptyIcon size={56} />
              <Text className="text-xs text-neutral-500 mt-2">
                {t('ckids.katalog_empty')}
              </Text>
            </View>
          )}
        </View>
        ) : null}

        {/* Riwayat point (2.5.2) */}
        {listTab === 'point' ? (
          <View className="bg-card mt-3 p-4">
            {pointQuery.isPending ? (
              <SkeletonList variant="row" count={4} gap={8} />
            ) : (pointQuery.data?.data.length ?? 0) > 0 ? (
              <View>
                {pointQuery.data!.data.map((p, i) => (
                  <PointRow key={p.id} item={p} lang={lang} first={i === 0} />
                ))}
                {pointQuery.data!.meta?.hasMore ? (
                  <Pressable onPress={() => setPointLimit((n) => n + 50)} className="mt-2 py-2.5 items-center rounded-xl border border-brand-200 bg-brand-50">
                    <Text className="text-xs font-bold text-brand-700">{t('ckids.point_more')}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View className="items-center py-8">
                <ElsEmptyIcon size={56} />
                <Text className="text-xs text-neutral-500 mt-2 text-center">{t('ckids.point_empty')}</Text>
              </View>
            )}
          </View>
        ) : null}

        {/* Buku Hadir CKids (2.5.2): cap per pertemuan */}
        {listTab === 'hadir' && selectedEntry ? (
          <View className="bg-card mt-3 p-4">
            <AttendanceBook
              anakId={selectedEntry.anak.id}
              nama={selectedEntry.anak.namaLengkap}
              fotoUrl={selectedEntry.anak.fotoUrl}
              usia={ageText(selectedEntry.anak.tanggalLahir)}
            />
          </View>
        ) : null}

        {/* History redeem */}
        {listTab === 'history' ? (
        <View className="bg-card mt-3 p-4">
          {historyQuery.isPending ? (
            <ActivityIndicator color="#F97316" style={{ marginVertical: 16 }} />
          ) : historyItems.length > 0 ? (
            <View className="gap-2">
              {historyItems.map((r) => (
                <RedeemRow key={r.id} item={r} lang={lang} />
              ))}
            </View>
          ) : (
            <View className="items-center py-8">
              <ElsEmptyIcon size={56} />
              <Text className="text-xs text-neutral-500 mt-2 text-center">{t('ckids.history_empty')}</Text>
            </View>
          )}
        </View>
        ) : null}
      </ScrollView>

      {/* Anak selector modal */}
      <Modal
        visible={selectorOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectorOpen(false)}
      >
        <View className="flex-1 justify-end">
<Pressable onPress={() => setSelectorOpen(false)} className="absolute inset-0 bg-black/60" />
          <View className="bg-card rounded-t-3xl p-5" style={{ maxHeight: '90%' }}>
            <ScrollView bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View className="items-center mb-3">
              <View className="w-10 h-1 bg-neutral-300 rounded-full" />
            </View>
            <Text className="text-base font-bold text-neutral-900 mb-4">
              {t('ckids.select_anak_title')}
            </Text>
            <View className="gap-2">
              {anakSelectorList.map((entry) => {
                const total = entry.balance?.totalBalance ?? 0;
                const branchCount = entry.balance?.balances.length ?? 0;
                return (
                  <Pressable
                    key={entry.anak.id}
                    onPress={() => {
                      setSelectedAnakId(entry.anak.id);
                      setSelectorOpen(false);
                    }}
                    className={`flex-row items-center gap-3 p-3 rounded-xl border ${
                      entry.anak.id === selectedAnakId
                        ? 'bg-brand-50 border-brand-300'
                        : 'bg-card border-neutral-200'
                    }`}
                  >
                    <Avatar size={40} name={entry.anak.namaLengkap} fotoUrl={entry.anak.fotoUrl} />
                    <View className="flex-1">
                      <Text className="text-sm font-bold text-neutral-900">
                        {entry.anak.namaLengkap}
                      </Text>
                      <Text className="text-xs text-neutral-500">
                        {ageText(entry.anak.tanggalLahir) ? `${ageText(entry.anak.tanggalLahir)} · ` : ''}
                        {total} {t('ckids.points_unit')}
                        {branchCount > 0
                          ? ` · ${branchCount} ${
                              branchCount === 1
                                ? t('ckids.branch_singular')
                                : t('ckids.branch_plural')
                            }`
                          : ` · ${t('ckids.balance_empty_short')}`}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            </ScrollView>
            <SheetNavSpacer />
          </View>
        </View>
      </Modal>

      {/* Cabang picker modal — pilih cabang aktif untuk balance + katalog view */}
      <Modal
        visible={cabangPickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCabangPickerOpen(false)}
      >
        <View className="flex-1 justify-end">
<Pressable onPress={() => setCabangPickerOpen(false)} className="absolute inset-0 bg-black/60" />
          <View className="bg-card rounded-t-3xl p-5" style={{ maxHeight: '90%' }}>
            <ScrollView bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View className="items-center mb-3">
              <View className="w-10 h-1 bg-neutral-300 rounded-full" />
            </View>
            <Text className="text-base font-bold text-neutral-900 mb-1">
              {t('ckids.cabang_picker_title')}
            </Text>
            <Text className="text-xs text-neutral-500 mb-4">
              {t('ckids.cabang_picker_sub')}
            </Text>
            <View className="gap-2">
              {availableCabangList.map((c) => {
                const isSelected = cabangId === c.id;
                const balance =
                  selected?.balances.find((b) => b.cabang.id === c.id)?.balance ?? 0;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => {
                      setSelectedCabangId(c.id);
                      setCabangPickerOpen(false);
                    }}
                    className={`flex-row items-center gap-3 p-3 rounded-xl border ${
                      isSelected
                        ? 'bg-brand-50 border-brand-300'
                        : 'bg-card border-neutral-200'
                    }`}
                  >
                    <View className={`w-9 h-9 rounded-lg items-center justify-center ${isSelected ? 'bg-brand-100' : 'bg-neutral-100'}`}>
                      <Church size={18} color={isSelected ? '#EA580C' : nc('#737373')} />
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-bold text-neutral-900">
                        {c.nama}
                      </Text>
                      <Text className="text-xs text-neutral-500">
                        {balance} {t('ckids.points_unit')}
                      </Text>
                    </View>
                    {isSelected ? (
                      <View {...gx('w-6 h-6 rounded-full bg-brand-500 items-center justify-center')}>
                        <Check size={14} color="#fff" strokeWidth={3} />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
            </ScrollView>
            <SheetNavSpacer />
          </View>
        </View>
      </Modal>

      {/* Hadiah detail modal — tap katalog item → info lengkap */}
      {/* QR anak (ditunjukkan ke petugas CKids stall) */}
      <Modal visible={qrOpen} transparent animationType="fade" onRequestClose={() => setQrOpen(false)}>
        <View className="flex-1 items-center justify-center px-6">
          <Pressable onPress={() => setQrOpen(false)} className="absolute inset-0 bg-black/60" />
          {selectedEntry ? (
            <View {...gx('w-full rounded-[28px] bg-brand-500 px-5 pt-5 pb-4')} style={{ maxWidth: 360 }}>
              <MemberQrCard
                namaLengkap={selectedEntry.anak.namaLengkap}
                fotoUrl={selectedEntry.anak.fotoUrl}
                kode={selectedEntry.anak.kode}
                subtitle={`${pts} ${t('ckids.points_unit')}${activeCabangNama ? ` · ${activeCabangNama}` : ''}`}
              />
              <Text className="text-white/85 text-xs text-center mt-3 leading-4">{t('ckids.qr_instruction_body')}</Text>
              <Pressable onPress={() => setQrOpen(false)} className="mt-4 self-center rounded-full bg-white px-6 py-2.5 active:opacity-80">
                <Text className="text-sm font-extrabold" style={{ color: '#C2410C' }}>{t('common.close')}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>

      <HadiahDetailModal
        item={hadiahDetail}
        currentBalance={primaryBalance?.balance ?? 0}
        onClose={() => setHadiahDetail(null)}
      />
    </View>
  );
}

/** [a,b,c,d,e] → [[a,b],[c,d],[e]] */
function chunkPairs<T>(arr: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += 2) out.push(arr.slice(i, i + 2));
  return out;
}

/* ==============================================================
 * HADIAH TILE — kartu grid 2 kolom: foto, poin, judul. Tap → detail.
 * ============================================================== */
function HadiahTile({
  item,
  currentBalance,
  onPress,
}: {
  item: HadiahKatalog;
  currentBalance: number;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const inStock = item.stock > 0;
  const canAfford = currentBalance >= item.pointCost;
  // Kartu seragam untuk semua hadiah; pembeda hanya badge di pojok foto (2.5.2).
  const badge = !inStock
    ? { text: t('ckids.badge_out'), cls: 'bg-neutral-700', fg: 'text-white' }
    : canAfford
      ? { text: t('ckids.badge_enough'), cls: 'bg-emerald-600', fg: 'text-white' }
      : { text: t('ckids.badge_short', { count: item.pointCost - currentBalance }), cls: 'bg-amber-500', fg: 'text-white' };

  return (
    <Pressable onPress={onPress} style={{ flex: 1 }} className="bg-card rounded-xl overflow-hidden border border-neutral-200 active:opacity-80">
      <View style={{ width: '100%', aspectRatio: 1 }} className="bg-neutral-100 items-center justify-center">
        {item.fotoUrl ? (
          <Image
            source={{
              uri: item.fotoUrl.startsWith('http')
                ? item.fotoUrl
                : `${env.apiBaseUrl}${item.fotoUrl}`,
            }}
            style={{ width: '100%', height: '100%' }}
            resizeMode="cover"
          />
        ) : (
          <Gift size={32} color={nc('#A3A3A3')} />
        )}
        <View
          className={`absolute top-2 left-2 px-2 py-0.5 rounded-full ${badge.cls}`}
          style={{ maxWidth: '88%', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 }}
        >
          <Text className={`text-[10.5px] leading-4 font-bold ${badge.fg}`} numberOfLines={1}>
            {badge.text}
          </Text>
        </View>
      </View>
      <View className="px-2.5 py-2">
        <View className="flex-row items-baseline gap-1">
          <Text className="text-base font-bold text-brand-600">{item.pointCost}</Text>
          <Text className="text-[11px] text-neutral-500">{t('ckids.points_unit')}</Text>
        </View>
        {/* Judul selalu setinggi 2 baris → semua kartu sama tinggi */}
        <Text className="text-xs font-semibold text-neutral-900 mt-0.5 leading-4" numberOfLines={2} style={{ minHeight: 32 }}>
          {item.nama}
        </Text>
      </View>
    </Pressable>
  );
}

/* ==============================================================
 * HADIAH DETAIL MODAL — tap katalog row → full info popup.
 * ============================================================== */
function HadiahDetailModal({
  item,
  currentBalance,
  onClose,
}: {
  item: HadiahKatalog | null;
  currentBalance: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // Foto dibatasi tingginya supaya di layar lebar (HP fold dibuka, tablet) foto
  // persegi tidak memenuhi seluruh lembar.
  const { width: winW, height: winH } = useWindowDimensions();
  const fotoH = Math.min(winW - 40, winH * 0.38, 320);
  if (!item) return null;
  const canAfford = currentBalance >= item.pointCost;
  const inStock = item.stock > 0;
  const shortage = item.pointCost - currentBalance;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
<Pressable onPress={onClose} className="absolute inset-0 bg-black/60" />
        <View
          className="bg-card rounded-t-3xl"
          style={{ maxHeight: '85%' }}
        >
          <View className="items-center pt-3 pb-2">
            <View className="w-10 h-1 bg-neutral-300 rounded-full" />
          </View>

          <ScrollView className="px-5" contentContainerStyle={{ paddingBottom: 24 }} style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false}>
            {/* Foto besar */}
            <View className="rounded-2xl bg-neutral-100 items-center justify-center overflow-hidden mb-4" style={{ width: '100%', height: fotoH }}>
              {item.fotoUrl ? (
                <Image
                  source={{
                    uri: item.fotoUrl.startsWith('http')
                      ? item.fotoUrl
                      : `${env.apiBaseUrl}${item.fotoUrl}`,
                  }}
                  className="w-full h-full"
                  resizeMode="cover"
                />
              ) : (
                <Gift size={64} color={nc('#D4D4D4')} />
              )}
            </View>

            <Text className="text-xl font-bold text-neutral-900">{item.nama}</Text>
            <Text className="text-xs text-neutral-500 mt-1">
              {item.cabang.nama}
            </Text>

            {/* Point + stock badges */}
            <View className="flex-row items-center gap-2 mt-4">
              <View {...gx('bg-brand-500 rounded-2xl px-4 py-3 flex-1')}>
                <Text className="text-xs text-white/85 uppercase font-bold">
                  {t('ckids.detail_cost_label')}
                </Text>
                <View className="flex-row items-baseline gap-1 mt-1">
                  <Text className="text-2xl font-extrabold text-white" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                    {item.pointCost.toLocaleString('id-ID')}
                  </Text>
                  <Text className="text-sm text-white/85">{t('ckids.points_unit')}</Text>
                </View>
              </View>
              <View
                {...gx(`rounded-2xl px-4 py-3 flex-1 ${!inStock ? 'bg-red-500' : item.stock < 5 ? 'bg-amber-500' : 'bg-emerald-500'}`)}
              >
                <Text className="text-xs uppercase font-bold text-white/85">{t('ckids.detail_stock_label')}</Text>
                <Text className="text-2xl font-extrabold mt-1 text-white" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                  {item.stock.toLocaleString('id-ID')}
                </Text>
              </View>
            </View>

            {/* Deskripsi */}
            {item.deskripsi ? (
              <View className="mt-5">
                <Text className="text-xs font-bold text-neutral-500 uppercase mb-2">
                  {t('ckids.detail_description')}
                </Text>
                <Text className="text-sm text-neutral-700 leading-relaxed">
                  {item.deskripsi}
                </Text>
              </View>
            ) : null}

            {/* Status badge — bisa afford atau tidak */}
            <View {...gx(`mt-5 p-3 rounded-2xl ${canAfford && inStock ? 'bg-emerald-500' : !inStock ? 'bg-neutral-500' : 'bg-amber-500'}`)}>
              <Text className="text-sm font-bold text-white">
                {!inStock
                  ? t('ckids.detail_status_out_of_stock')
                  : canAfford
                  ? t('ckids.detail_status_can_afford')
                  : t('ckids.detail_status_short', { shortage })}
              </Text>
            </View>

            {/* Redeem info — di stall only */}
            <View className="mt-4 p-3 bg-amber-50 border border-amber-100 rounded-xl flex-row gap-2">
              <Info size={14} color={nc('#92400e')} style={{ marginTop: 1 }} />
              <Text className="text-xs text-amber-800 flex-1 leading-relaxed">
                {t('ckids.detail_redeem_stall')}
              </Text>
            </View>

            <Pressable
              onPress={onClose}
              {...gx('mt-5 mb-2 py-3 rounded-2xl bg-brand-500 items-center')}
            >
              <Text className="text-sm font-bold text-white">
                {t('common.close')}
              </Text>
            </Pressable>
          </ScrollView>
          <SheetNavSpacer />
        </View>
      </View>
    </Modal>
  );
}

/* ==============================================================
 * REDEEM ROW
 * ============================================================== */
function RedeemRow({ item, lang }: { item: HadiahRedeem; lang: string }) {
  return (
    <View className="flex-row items-center gap-3 py-2 border-b border-neutral-100">
      <View className="w-10 h-10 rounded-lg bg-neutral-100 items-center justify-center overflow-hidden">
        {item.hadiahFotoUrl ? (
          <Image
            source={{
              uri: item.hadiahFotoUrl.startsWith('http')
                ? item.hadiahFotoUrl
                : `${env.apiBaseUrl}${item.hadiahFotoUrl}`,
            }}
            className="w-full h-full"
            resizeMode="cover"
          />
        ) : (
          <Gift size={16} color={nc('#A3A3A3')} />
        )}
      </View>
      <View className="flex-1 min-w-0">
        <Text className="text-sm font-semibold text-neutral-900" numberOfLines={1}>
          {item.hadiahNama}
        </Text>
        <Text className="text-xs text-neutral-500">
          {formatInstantDate(item.processedAt, lang)}
          {item.processedBy ? ` · ${item.processedBy.namaLengkap}` : ''}
        </Text>
      </View>
      <Text className="text-sm font-bold text-red-600">-{item.pointDeducted}</Text>
    </View>
  );
}

/** Satu baris riwayat point: masuk (hijau) / keluar (oranye), keterangan, waktu, saldo sesudahnya. */
function PointRow({ item, lang, first }: { item: PointHistoryItem; lang: string; first: boolean }) {
  const { t } = useTranslation();
  const masuk = item.amount >= 0;
  const when = new Date(item.createdAt).toLocaleString(lang.startsWith('en') ? 'en-GB' : 'id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <View className={`flex-row items-start gap-3 py-2.5 ${first ? '' : 'border-t border-neutral-100'}`}>
      <View {...gx(`w-9 h-9 rounded-xl items-center justify-center ${masuk ? 'bg-emerald-500' : 'bg-brand-500'}`, { flexShrink: 0 })}>
        {masuk ? <ArrowDownLeft size={17} color="#fff" /> : <Gift size={16} color="#fff" />}
      </View>
      <View className="flex-1 min-w-0">
        <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
          {t(`ckids.point_src_${item.sumber}`, { defaultValue: item.judul })}
        </Text>
        {item.keterangan ? (
          <Text className="text-[11px] text-neutral-600 leading-4" numberOfLines={2}>
            {item.keterangan}
          </Text>
        ) : null}
        <Text className="text-[10.5px] text-neutral-400 mt-0.5" numberOfLines={1}>
          {when} · {item.cabang.nama}
        </Text>
      </View>
      <View className="items-end" style={{ flexShrink: 0 }}>
        <Text className={`text-[14px] font-extrabold ${masuk ? 'text-emerald-700' : 'text-red-600'}`}>
          {masuk ? '+' : '−'}
          {Math.abs(item.amount)}
        </Text>
        <Text className="text-[10.5px] text-neutral-500">{t('ckids.point_saldo', { n: item.saldo })}</Text>
      </View>
    </View>
  );
}
