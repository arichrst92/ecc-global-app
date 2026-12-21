import { appAlert } from '@/components/ui/AppDialog';
import { appRule } from '@/config/appRules';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { Modal } from '@/components/ui/Modal';
import { TextInput } from '@/components/ui/ThemedTextInput';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChatButton, WhatsAppButton } from '@/features/chat/ChatBits';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowLeft, CalendarPlus, ChevronRight, Clock, MapPin, MessageCircle, Music, UserPlus, Users, Pencil, FileText, UserSearch, MoreHorizontal, ShieldCheck, Check, Smartphone } from 'lucide-react-native';
import { useWorshipSummary } from '@/hooks/useWorship';

import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useAuthStore } from '@/stores/auth.store';
import { HomecellBoardSection } from '@/components/group/GroupContent';
import { LastAttendanceText } from '@/components/homecell/LastAttendanceText';
import { useHomecellDetail, useRemoveHomecellMember } from '@/hooks/useHomecell';
import { useHomecellSchedules } from '@/hooks/useHomecellSchedules';
import { ApiError } from '@/types/api';
import type { HomecellMember } from '@/types/homecell';
import type { HomecellSchedule } from '@/types/homecellSchedule';
import { goBack } from '@/utils/nav';
import { parseLocalDate } from '@/utils/date';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';
import { homecellKategoriLabel, homecellUsiaLabel } from '@/utils/homecellSegmen';
import { ReportSheet } from '@/components/homecell/ReportSheet';
import { HomecellTamuSection } from '@/components/homecell/HomecellTamuSection';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listHomecellTamu } from '@/api/tamu';
import { setHomecellAsisten } from '@/api/homecell';
import { dateLocale, hariLabel } from '@/utils/hari';
import { ElsEmptyIcon } from '@/components/ui/ElsEmptyIcon';

export default function HomecellDetailScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const showToast = useToast((s) => s.show);
  const user = useAuthStore((s) => s.user);

  const detailQuery = useHomecellDetail(id);
  const removeMutation = useRemoveHomecellMember(id);
  const homecell = detailQuery.data;
  // Schedules — PIC only feature. Query enabled selalu, gated render via canRemove.
  // BE endpoint masih pending — query 404 → empty state graceful.
  const schedulesQuery = useHomecellSchedules(id);

  const [confirmRemove, setConfirmRemove] = useState<HomecellMember | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  // PIC privileges: tampil tombol Remove hanya kalau current user adalah PIC
  // homecell ini (atau PIC area parent). Backend tetap enforce, ini cuma UI guard.
  const isPicHomecell = !!user && homecell?.picJemaatId === user.jemaatId;
  const isPastorArea = !!user && !!homecell?.area.pastorIds?.includes(user.jemaatId);
  // Pastor zona punya hak yang sama dengan PIC zona di homecell ini.
  const isPicArea = (!!user && homecell?.area.picJemaatId === user.jemaatId) || isPastorArea;
  const canRemove = isPicHomecell || isPicArea;
  // Asisten (2.4.7): ditunjuk PIC — jadwal, absen, tamu, pengumuman, voting, lampiran.
  const isAsisten = !!user && !!homecell?.members.some((m) => (m.jemaat.id ?? m.jemaatId) === user.jemaatId && m.isActive && m.isAsisten);
  const canSchedule = canRemove || isAsisten;
  // Ajakan ECC Worship karaoke — hanya PIC homecell & asisten, dan bila ada lagu.
  const worshipQ = useWorshipSummary();
  const showWorshipTip = (isPicHomecell || isAsisten) && !!worshipQ.data?.hasSongs;
  // Admin = Role Access Homecell dari server (tanpa jalan pintas Fulltimer).
  const canTamu = isPicHomecell || isPicArea || !!homecell?.isHomecellAdmin || isAsisten;
  const qc = useQueryClient();
  const asistenMut = useMutation({
    mutationFn: (v: { jemaatId: string; isAsisten: boolean }) => setHomecellAsisten(id!, v.jemaatId, v.isAsisten),
    onSuccess: (_r, v) => {
      showToast(v.isAsisten ? t('hcj.asisten_set') : t('hcj.asisten_unset'), 'success');
      void detailQuery.refetch();
      void qc.invalidateQueries({ queryKey: ['homecell'] });
    },
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error'),
  });
  function memberMenu(m: HomecellMember) {
    const nama = m.jemaat.namaLengkap;
    appAlert(nama, undefined, [
      m.isAsisten
        ? { text: t('hcj.asisten_unset_btn'), onPress: () => asistenMut.mutate({ jemaatId: m.jemaat.id ?? m.jemaatId, isAsisten: false }) }
        : { text: t('hcj.asisten_set_btn'), onPress: () => asistenMut.mutate({ jemaatId: m.jemaat.id ?? m.jemaatId, isAsisten: true }) },
      { text: t('homecell.remove_member_btn'), style: 'destructive', onPress: () => setConfirmRemove(m) },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  }
  // Tab Anggota / Tamu — supaya halaman tidak memanjang.
  const [tab, setTab] = useState<'member' | 'tamu'>('member');
  const tamuQuery = useQuery({
    queryKey: ['homecell', 'tamu', homecell?.id ?? id],
    queryFn: () => listHomecellTamu(homecell?.id ?? id),
    enabled: !!homecell && canTamu,
  });

  // Alasan dikeluarkan (2.4.7): wajib pilih; "Alasan lain" wajib diketik.
  const ALASAN = ['salah_invite', 'tidak_aktif', 'pindah_homecell', 'pindah_kota', 'lain'] as const;
  const [alasanKey, setAlasanKey] = useState<(typeof ALASAN)[number] | null>(null);
  const [alasanLain, setAlasanLain] = useState('');
  const alasanText =
    alasanKey === 'lain' ? alasanLain.trim() : alasanKey ? t(`homecell.remove_reason_${alasanKey}`) : '';
  const alasanOk = !!alasanKey && (alasanKey !== 'lain' || alasanLain.trim().length >= 3);
  function closeRemove() {
    setConfirmRemove(null);
    setAlasanKey(null);
    setAlasanLain('');
  }

  function handleRemove() {
    if (!confirmRemove || !alasanOk) return;
    removeMutation.mutate({ jemaatId: confirmRemove.jemaatId, alasan: alasanText }, {
      onSuccess: ({ alreadyRemoved }) => {
        closeRemove();
        showToast(
          alreadyRemoved
            ? t('homecell.member_already_removed')
            : t('homecell.member_removed', { name: confirmRemove.jemaat.namaLengkap }),
          'success',
        );
      },
      onError: (err) => {
        closeRemove();
        const msg = err instanceof ApiError ? err.message : t('error.network');
        showToast(msg, 'error');
      },
    });
  }

  if (detailQuery.isPending) {
    return (
      <View className="flex-1 bg-neutral-50 items-center justify-center">
        <ActivityIndicator color="#F97316" />
      </View>
    );
  }

  if (detailQuery.isError || !homecell) {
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
          </View>
        </SafeAreaView>
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-sm text-neutral-500 text-center mb-3">
            {t('homecell.detail_not_found')}
          </Text>
          <Pressable
            onPress={() => detailQuery.refetch()}
            {...gx('px-4 py-2 bg-brand-500 rounded-lg')}
          >
            <Text className="text-white font-semibold text-sm">{t('common.retry')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // Sort members: aktif dulu, lalu by tanggal bergabung desc
  const activeMembers = homecell.members
    .filter((m) => m.isActive)
    .sort((a, b) => b.tanggalBergabung.localeCompare(a.tanggalBergabung));
  const inactiveMembers = homecell.members
    .filter((m) => !m.isActive)
    .sort((a, b) => b.tanggalBergabung.localeCompare(a.tanggalBergabung));

  // Ringkasan usia anggota aktif (yang tanggal lahirnya tersedia).
  const ages = activeMembers.map((m) => m.jemaat.usia).filter((u): u is number => u != null);
  const ageStats = ages.length
    ? {
        min: Math.min(...ages),
        max: Math.max(...ages),
        avg: Math.round(ages.reduce((a, b) => a + b, 0) / ages.length),
        n: ages.length,
      }
    : null;

  // PIC homecell — cari di list members yang jemaat.id match picJemaatId.
  // Kalau PIC bukan member homecell (rare case), pakai sebagai fallback id only.
  const picMember = homecell.picJemaatId
    ? homecell.members.find((m) => (m.jemaat.id ?? m.jemaatId) === homecell.picJemaatId)
    : null;

  return (
    <View className="flex-1 bg-neutral-50">
      <View {...gx('bg-brand-500 rounded-b-3xl')}>
        <SafeAreaView edges={['top']}>
          <View className="px-4 py-2 flex-row items-center">
            <Pressable
              onPress={() => goBack(router)}
              className="w-10 h-10 items-center justify-center"
            >
              <ArrowLeft size={20} color="#fff" />
            </Pressable>
            <Text className="flex-1 text-base font-bold text-white">
              {t('homecell.detail_title')}
            </Text>
          </View>
          <View className="px-5 pb-6 pt-2">
            <View className="bg-white/20 self-start px-2.5 py-1 rounded-full mb-2">
              <Text className="text-[10px] font-bold text-white tracking-wider">
                {isPicHomecell
                  ? t('homecell.pic_badge')
                  : isAsisten && !isPicArea
                    ? t('homecell.asisten_hc_badge')
                    : isPastorArea && homecell.area.picJemaatId !== user?.jemaatId
                    ? t('homecell.area_pastor_badge')
                    : t('homecell.area_pic_badge')}
              </Text>
            </View>
            <Text className="text-white text-2xl font-bold">{homecell.nama}</Text>
            <Text className="text-white/80 text-sm mt-1">
              {homecell.area.nama} · {homecell.area.cabang.nama}
            </Text>
            {/* Kategori + rentang usia — pemimpin homecell bisa mengubah */}
            <View className="flex-row items-center flex-wrap gap-1.5 mt-2">
              <View className="bg-white/20 px-2.5 py-1 rounded-full">
                <Text className="text-[11px] font-bold text-white">
                  {homecellKategoriLabel(homecell.kategori) ?? t('hcj.kategori_umum')}
                </Text>
              </View>
              <View className="bg-white/20 px-2.5 py-1 rounded-full">
                <Text className="text-[11px] font-bold text-white">
                  {homecellUsiaLabel(homecell.usiaMin, homecell.usiaMax) ?? t('hcj.usia_semua')}
                </Text>
              </View>
              {isPicHomecell || isPicArea || homecell?.isHomecellAdmin ? (
                <Pressable
                  onPress={() => setReportOpen(true)}
                  className="bg-white/20 border border-white/40 px-2.5 py-1 rounded-full flex-row items-center gap-1"
                >
                  <FileText size={11} color="#FFFFFF" />
                  <Text className="text-[11px] font-bold text-white">
                    {t('hcj.report_btn')}
                  </Text>
                </Pressable>
              ) : null}
              {isPicHomecell || isPicArea || homecell?.isHomecellAdmin ? (
                <Pressable
                  onPress={() => router.push(`/homecell/${homecell.id}/edit` as never)}
                  className="bg-white/20 border border-white/40 px-2.5 py-1 rounded-full flex-row items-center gap-1"
                >
                  <Pencil size={11} color="#FFFFFF" />
                  <Text className="text-[11px] font-bold text-white">
                    {t('hcj.segmen_edit')}
                  </Text>
                </Pressable>
              ) : null}
              {/* 2.4.6 — jemaat belum homecell di sekitar homecell ini */}
              {isPicHomecell || isPicArea || homecell?.isHomecellAdmin ? (
                <Pressable
                  onPress={() => router.push(`/homecell/${homecell.id}/potensial` as never)}
                  className="bg-white/20 border border-white/40 px-2.5 py-1 rounded-full flex-row items-center gap-1"
                >
                  <UserSearch size={11} color="#FFFFFF" />
                  <Text className="text-[11px] font-bold text-white">
                    {t('homecell.potensial_btn')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: insets.bottom + 32,
        }}
      >
        {/* 2.5.1 — lokasi bermasalah → tidak tampil di "Homecell terdekat" / peta. */}
        {homecell.lokasiIssue && (isPicHomecell || isAsisten || isPicArea || homecell.isHomecellAdmin) ? (
          <View className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 mb-4">
            <View className="flex-row gap-2.5">
              <AlertTriangle size={18} color="#B45309" style={{ marginTop: 1 }} />
              <View className="flex-1">
                <Text className="text-sm font-bold text-amber-900">{t('hcj.loc_issue_title')}</Text>
                <Text className="text-xs text-amber-900 mt-1 leading-5">
                  {t(`hcj.loc_issue_${homecell.lokasiIssue.code}`, { defaultValue: homecell.lokasiIssue.saran, km: homecell.lokasiIssue.jarakKm ?? '' })}
                </Text>
              </View>
            </View>
            {isPicHomecell || isPicArea || homecell.isHomecellAdmin ? (
              <Pressable
                onPress={() => router.push(`/homecell/${homecell.id}/edit` as never)}
                {...gx('mt-3 bg-amber-500 rounded-xl py-2.5 flex-row items-center justify-center gap-1.5')}
              >
                <MapPin size={14} color="#fff" />
                <Text className="text-white font-bold text-sm">{t('hcj.loc_issue_fix')}</Text>
              </Pressable>
            ) : (
              <Text className="text-[11px] text-amber-800 mt-2">{t('hcj.loc_issue_ask_pic')}</Text>
            )}
          </View>
        ) : null}
        {/* Stat + schedule */}
        <View className="bg-card rounded-2xl p-4 border border-neutral-100 mb-4">
          <View className="flex-row items-center gap-3 mb-3">
            <View {...gx('w-12 h-12 rounded-xl bg-brand-500 items-center justify-center')}>
              <Users size={22} color="#FFFFFF" />
            </View>
            <View className="flex-1">
              <Text className="text-2xl font-bold text-neutral-900">{activeMembers.length}</Text>
              <Text className="text-xs text-neutral-500">{t('homecell.members_count')}</Text>
              {activeMembers.some((m) => m.jemaat.pakaiApp === false) ? (
                <Text className="text-[11px] text-neutral-500 mt-0.5">
                  {t('hcj.no_app_count', { count: activeMembers.filter((m) => m.jemaat.pakaiApp === false).length })}
                </Text>
              ) : null}
            </View>
          </View>
          {ageStats ? (
            <Text className="text-xs text-neutral-600 mb-2">
              {t('hcj.member_age_summary', {
                min: ageStats.min,
                max: ageStats.max,
                avg: ageStats.avg,
                n: ageStats.n,
              })}
            </Text>
          ) : null}
          {homecell.hari ? (
            <View className="flex-row items-center gap-2 pt-3 border-t border-neutral-100">
              <View {...gx('w-6 h-6 rounded-md bg-brand-500 items-center justify-center')}>
                <Clock size={13} color="#FFFFFF" />
              </View>
              <Text className="text-sm text-neutral-700 flex-1">
                {hariLabel(homecell.hari)}
                {homecell.jam ? ` · ${homecell.jam}` : ''}
              </Text>
            </View>
          ) : null}
          {homecell.alamat ? (
            <View className="flex-row items-center gap-2 mt-1">
              <View {...gx('w-6 h-6 rounded-md bg-brand-500 items-center justify-center')}>
                <MapPin size={13} color="#FFFFFF" />
              </View>
              <Text className="text-sm text-neutral-700 flex-1" numberOfLines={2}>
                {homecell.alamat}
              </Text>
            </View>
          ) : null}
          {homecell.mapsUrl ? (
            <Pressable
              onPress={() => {
                const u = homecell.mapsUrl!.trim();
                const url = /^https?:\/\//i.test(u)
                  ? u
                  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(u)}`;
                Linking.openURL(url).catch(() => {});
              }}
              className="flex-row items-center gap-2 mt-1.5"
            >
              <View {...gx('w-6 h-6 rounded-md bg-blue-500 items-center justify-center')}>
                <MapPin size={13} color="#FFFFFF" />
              </View>
              <Text className="text-sm font-semibold text-blue-700">{t('hcj.open_maps')}</Text>
            </Pressable>
          ) : null}
          {homecell.deskripsi ? (
            <View className="pt-3 mt-3 border-t border-neutral-100">
              <Text className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider mb-1">
                {t('hcj.edit_deskripsi')}
              </Text>
              <Text className="text-sm text-neutral-700 leading-relaxed">{homecell.deskripsi}</Text>
            </View>
          ) : null}
        </View>

        {/* PIC profile card — tampil profil PIC homecell ini */}
        {picMember ? (
          <View className="mb-4">
            <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">
              {t('homecell.pic_section')}
            </Text>
            <Pressable
              onPress={() =>
                router.push(`/jemaat/${picMember.jemaat.id ?? picMember.jemaatId}` as never)
              }
              className="bg-card rounded-2xl p-4 border border-neutral-100 flex-row items-center gap-3"
            >
              <View className="relative">
                <Avatar
                  name={picMember.jemaat.namaLengkap}
                  fotoUrl={picMember.jemaat.fotoUrl ?? undefined}
                  size={48}
                />
                <View
                  {...gx(
                    'absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-brand-500 items-center justify-center border-2 border-white',
                  )}
                >
                  <Text className="text-[8px] font-bold text-white">PIC</Text>
                </View>
              </View>
              <View className="flex-1 min-w-0">
                <Text className="text-sm font-bold text-neutral-900" numberOfLines={1}>
                  {picMember.jemaat.namaLengkap}
                </Text>
                <Text className="text-xs text-neutral-500 mt-0.5">
                  {t('homecell.pic_role_label')}
                </Text>
              </View>
              {picMember.jemaat.noHp ? (
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    const num = picMember.jemaat.noHp!.replace(/^\+/, '');
                    Linking.openURL(`https://wa.me/${num}`).catch(() => {});
                  }}
                  {...gx('w-10 h-10 rounded-full bg-green-500 items-center justify-center')}
                  accessibilityLabel={t('homecell.member_whatsapp')}
                >
                  <MessageCircle size={16} color="#FFFFFF" />
                </Pressable>
              ) : null}
            </Pressable>
          </View>
        ) : null}

        {/* Add member action */}
        {canRemove ? (
          <Pressable
            onPress={() => router.push(`/homecell/${id}/add-member`)}
            {...gx('bg-brand-500 rounded-2xl p-4 flex-row items-center gap-3 mb-4')}
          >
            <View className="w-12 h-12 rounded-xl bg-white/20 items-center justify-center">
              <UserPlus size={22} color="#fff" />
            </View>
            <View className="flex-1">
              <Text className="font-bold text-white">{t('homecell.add_member_btn')}</Text>
              <Text className="text-xs text-white/80 mt-0.5">{t('homecell.add_member_sub')}</Text>
            </View>
          </Pressable>
        ) : null}

        {/* Jadwal Pertemuan — PIC & asisten. */}
        {canSchedule ? (
          <View className="mb-4">
            <View className="flex-row items-center justify-between mb-2">
              <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
                {t('homecell.schedules_section', {
                  count: schedulesQuery.data?.length ?? 0,
                })}
              </Text>
              <Pressable
                onPress={() => router.push(`/homecell/${id}/schedule/new`)}
                {...gx('flex-row items-center gap-1 px-3 py-1.5 rounded-full bg-brand-500')}
              >
                <CalendarPlus size={14} color="#FFFFFF" />
                <Text className="text-xs font-semibold text-white">
                  {t('homecell.schedules_create_btn')}
                </Text>
              </Pressable>
            </View>
            {schedulesQuery.data && schedulesQuery.data.length > 0 ? (
              <View className="bg-card rounded-2xl border border-neutral-100 overflow-hidden">
                {/* Table header */}
                <View className="flex-row items-center px-3 py-2 bg-neutral-50 border-b border-neutral-100">
                  <Text className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider flex-[35]">
                    Tanggal
                  </Text>
                  <Text className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider flex-[45]">
                    Lokasi
                  </Text>
                  <Text className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider flex-[20] text-right">
                    Hadir
                  </Text>
                </View>
                {/* Table rows */}
                {schedulesQuery.data.map((s) => (
                  <ScheduleTableRow
                    key={s.id}
                    schedule={s}
                    memberCount={activeMembers.length}
                    onPress={() => router.push(`/homecell/${id}/schedule/${s.id}`)}
                  />
                ))}
              </View>
            ) : (
              <View className="bg-card rounded-2xl p-5 border border-dashed border-neutral-300 items-center">
                <ElsEmptyIcon size={48} />
                <Text className="text-sm text-neutral-500 text-center mt-2">
                  {t('homecell.schedules_empty')}
                </Text>
              </View>
            )}
          </View>
        ) : null}

        {/* Tidak ada pemain musik → ECC Worship (karaoke) */}
        {showWorshipTip ? (
          <Pressable
            onPress={() => router.push('/worship' as never)}
            className="mb-4 flex-row items-center gap-3 rounded-2xl border border-violet-100 bg-violet-50 px-4 py-3 active:opacity-80"
          >
            <View {...gx('w-10 h-10 rounded-xl bg-violet-600 items-center justify-center')}>
              <Music size={18} color="#fff" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-violet-900">{t('hcj.worship_tip_title')}</Text>
              <Text className="text-xs text-violet-700 mt-0.5">{t('hcj.worship_tip_sub')}</Text>
            </View>
            <ChevronRight size={18} color="#6D28D9" />
          </Pressable>
        ) : null}

        {/* Pengumuman & voting homecell (PIC kelola) */}
        {canSchedule ? <HomecellBoardSection homecellId={id} canManage className="mb-4" /> : null}

        {/* Tab Anggota / Tamu (tamu: pemimpin / PIC area) */}
        {canTamu ? (
          <View className="flex-row bg-neutral-100 rounded-xl p-1 mb-3">
            {(
              [
                ['member', t('homecell.members_section', { count: activeMembers.length })],
                ['tamu', t('hcj.tamu_section', { count: tamuQuery.data?.length ?? 0 })],
              ] as const
            ).map(([k, label]) => {
              const on = tab === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => setTab(k)}
                  className={`flex-1 py-2 rounded-lg items-center ${on ? 'bg-card' : ''}`}
                  style={
                    on
                      ? {
                          shadowColor: '#000',
                          shadowOpacity: 0.06,
                          shadowRadius: 4,
                          shadowOffset: { width: 0, height: 1 },
                          elevation: 1,
                        }
                      : undefined
                  }
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                >
                  <Text
                    className={`text-xs font-bold ${on ? 'text-brand-600' : 'text-neutral-500'}`}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {tab === 'tamu' && canTamu ? (
          <HomecellTamuSection homecellId={homecell.id} inTab />
        ) : (
          <>
            {/* Active members */}
            {canTamu ? null : (
              <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">
                {t('homecell.members_section', { count: activeMembers.length })}
              </Text>
            )}
            {activeMembers.length > 0 ? <AttendanceSummary members={activeMembers} /> : null}
            {activeMembers.length === 0 ? (
              <View className="bg-card rounded-2xl p-6 border border-dashed border-neutral-300 items-center">
                <ElsEmptyIcon size={48} />
                <Text className="text-sm text-neutral-500 text-center mt-2">
                  {t('homecell.members_empty')}
                </Text>
              </View>
            ) : (
              <View className="gap-2">
                {activeMembers.map((m) => (
                  <MemberRow
                    key={m.id}
                    member={m}
                    canRemove={canRemove && (m.jemaat.id ?? m.jemaatId) !== homecell.picJemaatId}
                    usiaMin={homecell.usiaMin}
                    usiaMax={homecell.usiaMax}
                    onRemove={() => memberMenu(m)}
                    onPress={() => router.push(`/jemaat/${m.jemaat.id ?? m.jemaatId}` as never)}
                    homecellId={id}
                  />
                ))}
              </View>
            )}

            {/* Inactive members (collapsed) */}
            {inactiveMembers.length > 0 ? (
              <>
                <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider mt-6 mb-2">
                  {t('homecell.inactive_section', { count: inactiveMembers.length })}
                </Text>
                <View className="gap-2">
                  {inactiveMembers.map((m) => (
                    <MemberRow
                      key={m.id}
                      member={m}
                      canRemove={false}
                      onPress={() => router.push(`/jemaat/${m.jemaat.id ?? m.jemaatId}` as never)}
                    />
                  ))}
                </View>
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Konfirmasi keluarkan anggota + alasan (2.4.7) */}
      <Modal visible={!!confirmRemove} transparent animationType="fade" onRequestClose={closeRemove}>
        <KeyboardSafeView className="flex-1 bg-black/50 items-center justify-center px-6">
          <View className="bg-card rounded-2xl p-5 w-full max-w-sm" style={{ maxHeight: '85%' }}>
            <ScrollView bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View {...gx('w-12 h-12 rounded-xl bg-red-500 items-center justify-center mb-3 self-start')}>
              <AlertTriangle size={24} color="#FFFFFF" />
            </View>
            <Text className="text-lg font-bold text-neutral-900 mb-1">{t('homecell.remove_confirm_title')}</Text>
            <Text className="text-sm text-neutral-500 mb-3 leading-relaxed">
              {t('homecell.remove_confirm_msg', { name: confirmRemove?.jemaat.namaLengkap ?? '' })}
            </Text>
            <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">{t('homecell.remove_reason_label')}</Text>
            <View className="gap-1.5">
              {ALASAN.map((k) => {
                const on = alasanKey === k;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setAlasanKey(k)}
                    disabled={removeMutation.isPending}
                    className={`flex-row items-center gap-2.5 px-3 py-2.5 rounded-xl border ${on ? 'border-red-300 bg-red-50' : 'border-neutral-200'}`}
                  >
                    <View
                      className={`w-5 h-5 rounded-md items-center justify-center ${on ? 'bg-red-600' : 'border-2 border-neutral-300'}`}
                    >
                      {on ? <Check size={13} color="#fff" /> : null}
                    </View>
                    <Text className={`text-sm flex-1 ${on ? 'font-semibold text-neutral-900' : 'text-neutral-700'}`}>
                      {t(`homecell.remove_reason_${k}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {alasanKey === 'lain' ? (
              <TextInput
                value={alasanLain}
                onChangeText={setAlasanLain}
                placeholder={t('homecell.remove_reason_lain_ph')}
                placeholderTextColor={nc('#A3A3A3')}
                maxLength={300}
                multiline
                autoFocus
                textAlignVertical="top"
                className="mt-2 border border-neutral-300 rounded-xl px-3 py-2.5 text-sm text-neutral-900 min-h-[72px]"
              />
            ) : null}
            <View className="flex-row gap-2 mt-4">
              <View className="flex-1">
                <Button label={t('common.cancel')} variant="secondary" onPress={closeRemove} fullWidth disabled={removeMutation.isPending} />
              </View>
              <View className="flex-1">
                <Button
                  label={t('homecell.confirm_remove')}
                  variant="danger"
                  onPress={handleRemove}
                  loading={removeMutation.isPending}
                  disabled={!alasanOk || removeMutation.isPending}
                  fullWidth
                />
              </View>
            </View>
                      </ScrollView>
</View>
        </KeyboardSafeView>
      </Modal>
      <ReportSheet
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        kind="homecell"
        id={homecell.id}
        title={homecell.nama}
      />
    </View>
  );
}

function MemberRow({
  member,
  canRemove,
  onRemove,
  onPress,
  usiaMin,
  usiaMax,
  homecellId,
}: {
  member: HomecellMember;
  canRemove: boolean;
  onRemove?: () => void;
  onPress?: () => void;
  usiaMin?: number | null;
  usiaMax?: number | null;
  /** Chat (2.5.2): tombol Chat (ruang homecell + @nama) & WhatsApp. */
  homecellId?: string;
}) {
  const usia = member.jemaat.usia;
  // Tandai anggota di luar rentang usia homecell (info untuk pemimpin).
  const outOfRange =
    usia != null && ((usiaMin != null && usia < usiaMin) || (usiaMax != null && usia > usiaMax));
  const { t } = useTranslation();
  const isInactive = !member.isActive;

  function openWhatsApp() {
    if (!member.jemaat.noHp) return;
    // E.164 (+62...) → strip "+" untuk wa.me
    const num = member.jemaat.noHp.replace(/^\+/, '');
    const url = `https://wa.me/${num}`;
    Linking.openURL(url).catch(() => {});
  }

  return (
    <Pressable
      onPress={onPress}
      className={`bg-card rounded-2xl p-3 flex-row items-center gap-3 border border-neutral-100 ${
        isInactive ? 'opacity-60' : ''
      }`}
    >
      <Avatar
        name={member.jemaat.namaLengkap}
        fotoUrl={member.jemaat.fotoUrl ?? undefined}
        size={40}
      />
      <View className="flex-1 min-w-0">
        <Text
          className={`font-semibold text-neutral-900 ${isInactive ? 'line-through' : ''}`}
          numberOfLines={1}
        >
          {member.jemaat.namaLengkap}
        </Text>
        {member.isActive && member.jemaat.pakaiApp === false ? (
          <View className="self-start mt-0.5 bg-neutral-100 px-1.5 py-0.5 rounded flex-row items-center gap-0.5">
            <Smartphone size={9} color={nc('#525252')} />
            <Text className="text-[9px] font-bold text-neutral-600">{t('hcj.no_app_badge')}</Text>
          </View>
        ) : null}
        {member.isAsisten && member.isActive ? (
          <View className="self-start mt-0.5 bg-violet-50 px-1.5 py-0.5 rounded flex-row items-center gap-0.5">
            <ShieldCheck size={9} color="#6D28D9" />
            <Text className="text-[9px] font-bold text-violet-700">{t('hcj.asisten_badge')}</Text>
          </View>
        ) : null}
        {member.jemaat.usia != null ? (
          <Text
            className={`text-[11px] mt-0.5 font-semibold ${outOfRange ? 'text-amber-700' : 'text-neutral-500'}`}
          >
            {t('hcj.member_age', { n: member.jemaat.usia })}
            {outOfRange ? ` · ${t('hcj.member_age_out')}` : ''}
          </Text>
        ) : null}
        <LastAttendanceText date={member.lastAttendedAt} daysAgo={member.lastAttendedDaysAgo} />
        {homecellId && member.isActive ? (
          <View className="flex-row flex-wrap gap-1.5 mt-1.5">
            {member.jemaat.pakaiApp !== false ? (
              <ChatButton size="sm" jenis="HOMECELL" refId={homecellId} mention={{ id: member.jemaat.id ?? member.jemaatId, nama: member.jemaat.namaLengkap }} />
            ) : null}
            {member.jemaat.noHp ? <WhatsAppButton size="sm" noHp={member.jemaat.noHp} /> : null}
          </View>
        ) : null}
        {isInactive ? (
          <Text className="text-[10px] text-red-600 mt-0.5 font-semibold">
            {t('homecell.member_inactive')}
            {member.tanggalKeluar
              ? ` · ${parseLocalDate(member.tanggalKeluar).toLocaleDateString(dateLocale())}`
              : ''}
            {member.alasanKeluar ? ` · ${member.alasanKeluar}` : ''}
          </Text>
        ) : null}
      </View>
      {/* WhatsApp button — only kalau active + ada noHp (daftar anggota aktif memakai tombol Chat + WhatsApp di atas) */}
      {!homecellId && member.isActive && member.jemaat.noHp ? (
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            openWhatsApp();
          }}
          {...gx('w-9 h-9 rounded-full bg-green-500 items-center justify-center')}
          accessibilityLabel={t('homecell.member_whatsapp')}
        >
          <MessageCircle size={14} color="#FFFFFF" />
        </Pressable>
      ) : null}
      {canRemove && member.isActive ? (
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            onRemove?.();
          }}
          {...gx('w-9 h-9 rounded-full bg-neutral-500 items-center justify-center')}
          accessibilityLabel={t('hcj.member_menu')}
        >
          <MoreHorizontal size={16} color="#FFFFFF" />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

/**
 * Compact tabular row untuk schedule list di homecell detail.
 * Single-line layout: tanggal | lokasi | hadir count. Dense — supaya
 * banyak data tidak bikin scroll panjang. Tap untuk drill ke detail.
 *
 * Tanggal format short (mis. "Jum, 24 Mei") supaya muat single-line.
 */
function ScheduleTableRow({
  schedule,
  memberCount,
  onPress,
}: {
  schedule: HomecellSchedule;
  memberCount: number;
  onPress: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  // Short date format: "Jum, 24 Mei" / "Fri, 24 May"
  const d = parseLocalDate(schedule.tanggal);
  const dayShort = d.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
    weekday: 'short',
  });
  const dateShort = d.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
    day: 'numeric',
    month: 'short',
  });
  const dateLabel = `${dayShort}, ${dateShort}${schedule.jamMulai ? ` · ${schedule.jamMulai}` : ''}`;
  const ratioPct = memberCount > 0 ? Math.round((schedule.attendanceCount / memberCount) * 100) : 0;
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center px-3 py-2.5 border-b border-neutral-100 active:bg-neutral-50"
    >
      <Text className="text-xs font-semibold text-neutral-900 flex-[35]" numberOfLines={1}>
        {dateLabel}
      </Text>
      <Text className="text-xs text-neutral-600 flex-[45] pr-2" numberOfLines={1}>
        {schedule.lokasi}
      </Text>
      <View className="flex-[20] items-end">
        <Text
          className={`text-xs font-bold ${ratioPct >= 75 ? 'text-emerald-600' : ratioPct >= 40 ? 'text-amber-600' : 'text-neutral-500'}`}
        >
          {schedule.attendanceCount}/{memberCount}
        </Text>
        {schedule.tamuCount ? (
          <Text className="text-[10px] font-semibold text-teal-600">
            {t('hcj.tamu_count_short', { count: schedule.tamuCount })}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Ringkasan kehadiran terakhir anggota aktif: ≤7 hari, 8–30 hari, >30 hari, belum pernah. */
function AttendanceSummary({ members }: { members: HomecellMember[] }) {
  const { t } = useTranslation();
  let ok = 0;
  let warn = 0;
  let bad = 0;
  let never = 0;
  for (const m of members) {
    const d = m.lastAttendedDaysAgo;
    if (d == null) never++;
    else if (d <= appRule('homecellOkDays')) ok++;
    else if (d <= appRule('homecellWarnDays')) warn++;
    else bad++;
  }
  const chips = [
    { n: ok, label: t('hcj.sum_ok'), cls: 'bg-green-50 border-green-100', txt: 'text-green-700' },
    {
      n: warn,
      label: t('hcj.sum_warn'),
      cls: 'bg-amber-50 border-amber-100',
      txt: 'text-amber-700',
    },
    { n: bad, label: t('hcj.sum_bad'), cls: 'bg-red-50 border-red-100', txt: 'text-red-600' },
    {
      n: never,
      label: t('hcj.sum_never'),
      cls: 'bg-neutral-50 border-neutral-200',
      txt: 'text-neutral-500',
    },
  ];
  return (
    <View className="bg-card rounded-2xl p-3 border border-neutral-100 mb-3">
      <Text className="text-xs font-semibold text-neutral-700 mb-2">{t('hcj.sum_title')}</Text>
      <View className="flex-row gap-2">
        {chips.map((c) => (
          <View
            key={c.label}
            className={`flex-1 rounded-xl border px-2 py-2 items-center ${c.cls}`}
          >
            <Text className={`text-lg font-bold ${c.txt}`}>{c.n}</Text>
            <Text className={`text-[10px] text-center ${c.txt}`} numberOfLines={2}>
              {c.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
