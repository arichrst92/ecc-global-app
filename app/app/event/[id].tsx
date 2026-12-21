import { useNowTick } from '@/hooks/useNowTick';
import { FormCards } from '@/components/forms/FormCards';
import { QuotaBar } from '@/components/ui/QuotaBar';
import { eventCount } from '@/utils/eventCount';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Modal } from '@/components/ui/Modal';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { useScreenInterval } from '@/hooks/useScreenInterval';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ShieldAlert, AlertTriangle, ArrowLeft, ArrowRight, Calendar, Check, CheckCircle2, ChevronRight, Clock, FileText, HandHeart, MapPin, Receipt, Share2, Upload, User, UserCheck, Users, X } from 'lucide-react-native';

import { Button } from '@/components/ui/Button';
import { HeroImage } from '@/components/ui/HeroImage';
import { MinistryTeamCard, MyDutyCard } from '@/components/ministry/MinistryTeamCard';
import { KoordinatorCard } from '@/components/ministry/KoordinatorCard';
import { useToast } from '@/components/ui/Toast';
import { getEventSelfCheckin, postEventSelfCheckin, selfCancelParticipation } from '@/api/event';
import { SelfCheckinBar } from '@/components/checkin/SelfCheckinBar';
import { EventTicketCard } from '@/components/tiket/EventTicketCard';
import { listMyEventTickets } from '@/api/tiket';
import { useEventDetail, useMyEventParticipations } from '@/hooks/useEvents';
import { EventAttachments } from '@/components/event/EventAttachments';
import { EventOnlineCard } from '@/components/event/EventOnlineCard';
import { useEventFlowStore } from '@/stores/event-flow.store';
import { useNotificationsStore } from '@/stores/notifications.store';
import { useAuthStore } from '@/stores/auth.store';
import { ApiError } from '@/types/api';
import { formatDate, formatDateWithDay } from '@/utils/date';
import { eventPriceTone } from '@/utils/eventPrice';
import { AnnouncementMarkdown } from '@/components/announcement/AnnouncementMarkdown';
import { useVenueCity, useVenueTz } from '@/hooks/useVenueTz';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { DEFAULT_VENUE_TZ, localRangeIfDifferent, tzZoneLabel, ymdInTz, zoneTimeText } from '@/utils/time';
import { buildEventShareUrl } from '@/utils/share';
import { openEventPaymentWeb } from '@/utils/eventPaymentWeb';
import { env } from '@/config/env';
import type { EventParticipation } from '@/types/event';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';
import { ShareCardModal } from '@/features/share/ShareCardModal';
import { EventShareCard } from '@/features/share/cards';
import { SheetNavSpacer } from '@/components/ui/SheetNavSpacer';
import { HeroStatusBar, useHeroScroll } from '@/components/ui/HeroStatusBar';
import { DeadlineCountdown } from '@/components/ui/DeadlineCountdown';
import { serverNowMs } from '@/utils/serverClock';
import { useSwipeLocked } from '@/components/tiket/swipeLock';
import { Collapsible, DetailTabs, EmptyPane, ExpandRow, SectionHead, TicketCarousel, VideoTeaser } from '@/components/detail/DetailBits';
import { useFormCards } from '@/hooks/useForms';

export default function EventDetailScreen() {
  const hero = useHeroScroll();
  // Kunci scroll saat slider "Geser untuk check-in" digeser (Android).
  const swipeLocked = useSwipeLocked();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isGuest = useAuthStore((s) => s.isGuest);

  const query = useEventDetail(id);
  const event = query.data;
  // Acara online (2.5.2): link muncul setelah waktunya / self check-in (mis. geser di tiket) →
  // muat ulang saat layar kembali dilihat & tiap 30 dtk selama menunggu.
  const screenFocused = useIsFocused();
  const onlineWaiting = !!event?.online && (event.online.status === 'NOT_YET' || event.online.status === 'NEED_CHECKIN');
  const onlinePoll = useScreenInterval(onlineWaiting ? 30_000 : false);
  useEffect(() => {
    if (screenFocused && event?.online) void query.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenFocused]);
  useEffect(() => {
    if (!onlinePoll) return;
    const h = setInterval(() => void query.refetch(), onlinePoll);
    return () => clearInterval(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlinePoll]);
  // Jam event = jam dinding cabang event → tampil di zona waktu HP.
  const branchTz = useVenueTz(event?.cabang?.id);
  const branchCity = useVenueCity(event?.cabang?.id, event?.cabang?.nama);
  // Event semua cabang (tanpa cabang) → jam dihitung server dalam Waktu Jakarta;
  // dulu detail memakai zona cabang yang sedang dilihat (mis. "Waktu Bali") → beda dengan kartu & tiket.
  const isGlobalEvent = !!event && !event.cabang;
  const venueTz = isGlobalEvent ? DEFAULT_VENUE_TZ : branchTz;
  const venueCity = isGlobalEvent ? null : branchCity;
  // Event tanpa pencatatan kehadiran / sukarela → bukan "pertemuan" (tanpa "Sampai bertemu di acara").
  const noMeeting = !!event && (event.tipeBayar === 'NOMINAL_BEBAS' || event.butuhKehadiran === false);

  // Family multi-participation list per BE update 2026-08-31.
  // Include self + JemaatRelasi direct + spouse-transitive. Skip BATAL.
  // Untuk guest → hook gated → returns empty.
  const familyQuery = useMyEventParticipations(id);
  const familyParticipations: EventParticipation[] = familyQuery.data ?? [];
  // Tiket saya / keluarga / tamu di event ini (geser check-in per tiket).
  // Pendaftaran online tutup saat event mulai (server: REGISTRATION_CLOSED).
  const regClosed = !!event?.registrationClosesAt && serverNowMs() >= new Date(event.registrationClosesAt).getTime();
  // Event sukarela: memberi hanya selama event berlangsung (server 2026-12:
  // givingOpensAt = mulai, givingClosesAt = selesai). Server lama: field absen → perilaku lama.
  const givingNotOpen = !!event?.givingOpensAt && serverNowMs() < new Date(event.givingOpensAt).getTime();
  const givingClosed = !!event?.givingClosesAt && serverNowMs() >= new Date(event.givingClosesAt).getTime();
  const ticketsQuery = useQuery({
    queryKey: ['event-tiket', 'upcoming', id ?? null],
    queryFn: () => listMyEventTickets('upcoming', id),
    enabled: !!id && !isGuest,
    staleTime: 30_000,
  });
  const myTickets = ticketsQuery.data ?? [];

  // Cache react-query dipersist ke storage → tanpa ini, kembali dari halaman
  // pembayaran web (atau dari background) masih menampilkan data lama.
  const [refreshing, setRefreshing] = useState(false);
  const refreshAll = async () => {
    await Promise.all([query.refetch(), isGuest ? null : familyQuery.refetch(), isGuest ? null : ticketsQuery.refetch()]);
  };
  useRefetchOnFocus(() => void refreshAll(), !!event);

  // Event dihapus (404) → buang dari daftar event yang ter-cache.
  const notFound = query.error instanceof ApiError && query.error.code === 'NOT_FOUND';
  const qcForList = useQueryClient();
  useEffect(() => {
    if (!notFound) return;
    void qcForList.invalidateQueries({ queryKey: ['event', 'list'] });
    void qcForList.invalidateQueries({ queryKey: ['event', 'home-preview'] });
  }, [notFound, qcForList]);

  const [shareCaption, setShareCaption] = useState<string | null>(null);

  function handleShare() {
    if (!event) return;
    const lines: string[] = [event.judul];
    // Format tanggal human-readable (mis. "5 Sep 2026") — bukan ISO raw
    if (event.tanggalMulai) {
      const dateStr = formatDate(event.tanggalMulai, lang);
      const endStr =
        event.tanggalSelesai && event.tanggalSelesai !== event.tanggalMulai
          ? ` - ${formatDate(event.tanggalSelesai, lang)}`
          : '';
      // Include jam kalau ada — BE patch 2026-05-22a
      // Jam dikirim apa adanya + nama kota cabang (penerima bisa di zona lain).
      const jam = event.jamMulai && event.jamMulai !== '-'
        ? ` · ${zoneTimeText(event.jamMulai, event.jamSelesai, venueTz, lang, venueCity)}`
        : venueTz
          ? ` (${tzZoneLabel(venueTz, lang, venueCity)})`
        : '';
      lines.push(`📅 ${dateStr}${endStr}${jam}`);
    }
    if (event.lokasi && event.lokasi.trim() && event.lokasi.trim() !== '-') {
      lines.push(`📍 ${event.lokasi}`);
    }
    if (event.ringkasan) {
      lines.push('');
      lines.push(event.ringkasan);
    }
    // Universal Link — kalau recipient punya app installed → langsung buka
    // di app. Kalau tidak → open di browser (fallback).
    lines.push('');
    lines.push(buildEventShareUrl(event.id));
    lines.push('');
    lines.push(t('common.share_signature'));
    setShareCaption(lines.join('\n'));
  }

  const addParticipation = useEventFlowStore((s) => s.addParticipation);
  const removeParticipation = useEventFlowStore((s) => s.removeParticipation);
  const localParticipation = useEventFlowStore((s) =>
    event ? s.getParticipation(event.id) : null,
  );

  // Sync BE → local store. Per BE patch 2026-05-21i, event detail include
  // `myParticipation`. BE jadi source of truth — kalau local stale, fix it.
  useEffect(() => {
    if (!event) return;
    const beParticipation = event.myParticipation;
    if (beParticipation && beParticipation.status !== 'BATAL') {
      // BE punya data → update local kalau berbeda
      if (
        !localParticipation ||
        localParticipation.participationId !== beParticipation.id ||
        localParticipation.status !== beParticipation.status
      ) {
        addParticipation({
          participationId: beParticipation.id,
          eventId: event.id,
          status: beParticipation.status,
          registeredAt: new Date(beParticipation.registeredAt).getTime(),
        });
      }
    } else {
      // BE confirm belum daftar (null atau BATAL) → bersihkan local stale
      if (localParticipation) {
        removeParticipation(event.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event?.id, event?.myParticipation?.id, event?.myParticipation?.status]);

  // Untuk render, prefer BE participation. Fallback ke local (offline mode).
  // BATAL = sudah cancel → treat sebagai not-registered (user bisa re-register).
  // BE patch 21g support reactivate row BATAL ke DAFTAR saat user POST register lagi.
  // Catatan: kalau BE jawab BATAL, abaikan local cache juga (stale dari sebelum cancel).
  const beHasResponded = !!event;
  const beSaysBatal =
    !!event?.myParticipation && event.myParticipation.status === 'BATAL';
  const beActive =
    event?.myParticipation && event.myParticipation.status !== 'BATAL'
      ? event.myParticipation
      : null;
  const participation = beActive
    ? {
        participationId: beActive.id,
        eventId: event!.id,
        status: beActive.status,
        registeredAt: new Date(beActive.registeredAt).getTime(),
        jemaatId: beActive.jemaatId,
      }
    : // BE belum respon → trust local. BE bilang BATAL → ignore local stale.
      beHasResponded && beSaysBatal
      ? null
      : localParticipation;

  const showToast = useToast((s) => s.show);
  const addNotification = useNotificationsStore((s) => s.add);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedParticipation, setSelectedParticipation] =
    useState<EventParticipation | null>(null);
  const queryClient = useQueryClient();

  // Mutation cancel — per BE update 2026-08-31: pakai self-cancel per-id.
  // Support cancel participation self OR family (guard di BE side).
  const cancelMutation = useMutation({
    mutationFn: async (participationId: string) => {
      if (!event) throw new Error('Missing event');
      return selfCancelParticipation(event.id, participationId);
    },
    onSuccess: async (result) => {
      setCancelModalOpen(false);
      // Kalau yang di-cancel adalah participation user sendiri, clean local store
      const cancelledIsSelf = selectedParticipation?.isSelf ?? false;
      if (event && cancelledIsSelf) await removeParticipation(event.id);
      setSelectedParticipation(null);
      showToast(
        result.alreadyCancelled ? t('event.already_cancelled') : t('event.cancel_success'),
        'success',
      );
      if (event && !result.alreadyCancelled) {
        addNotification({
          category: 'event',
          title: t('notif.event_cancel_title'),
          body: t('notif.event_cancel_body', { judul: event.judul }),
          deepLink: `/event/${event.id}`,
        });
      }
      // Invalidate all event queries — detail + my-participation + mine-and-family
      await queryClient.invalidateQueries({ queryKey: ['event', 'detail'] });
      await queryClient.invalidateQueries({ queryKey: ['event', 'mine-and-family', id] });
    },
    onError: (err) => {
      setCancelModalOpen(false);
      if (err instanceof ApiError) {
        if (err.code === 'BAD_REQUEST') {
          showToast(t('event.cancel_blocked_hadir'), 'error');
        } else if (err.code === 'NOT_FOUND') {
          if (event && selectedParticipation?.isSelf) removeParticipation(event.id);
          showToast(t('event.cancel_not_registered'), 'info');
        } else if (err.code === 'FORBIDDEN') {
          showToast(t('event.cancel_not_family'), 'error');
        } else {
          showToast(err.message, 'error');
        }
      } else {
        showToast(t('error.network'), 'error');
      }
    },
  });

  const isFree = event?.tipeBayar === 'GRATIS';
  // Event tanpa wajib daftar (2026-11): keluarga yang belum terdaftar bisa self check-in.
  const walkInEvent =
    !!event &&
    !!event.butuhKehadiran &&
    event.wajibDaftar === false &&
    event.tipeBayar !== 'NOMINAL_TETAP' &&
    !(event.tipeBayar === 'NOMINAL_BEBAS' && Number(event.nominal || 0) > 0);
  const isFull = event?.quotaPeserta != null && event.pesertaCount >= event.quotaPeserta;
  // Sebelum check-in dibuka → terdaftar; sesudahnya → hadir (server baru).
  const nowCount = useNowTick(30_000);
  const shownCount = eventCount(event ?? { pesertaCount: 0 }, nowCount);
  // Per hybrid decision Opsi C (2026-08-31):
  // - NOMINAL_BEBAS (donasi sukarela) → redirect ke web (Apple 3.2.2iv,
  //   charitable donation must be external)
  // - NOMINAL_TETAP (fixed ticket price physical event) → in-app register +
  //   upload bukti + cancel (Apple 3.1.5b allows physical goods/services)
  // - GRATIS → in-app register (no payment involved)
  const isBebasOnly = event?.tipeBayar === 'NOMINAL_BEBAS';
  const priceLabel = (() => {
    if (!event) return '';
    if (event.tipeBayar === 'GRATIS') return t('event.free');
    // Sukarela: selalu "Nominal sukarela" — jumlah yang sudah diberikan
    // tampil di kartu peserta (Total diberikan), bukan sebagai biaya event.
    if (event.tipeBayar === 'NOMINAL_BEBAS') return t('event.free_amount');
    const num = Number(event.nominal);
    return `Rp ${num.toLocaleString('id-ID')}`;
  })();

  // Tab bawah — hanya yang berisi. Badge Formulir = peserta yang belum mengisi / perlu diperbaiki.
  const formCardsQ = useFormCards('EVENT', event?.id);
  const formCards = formCardsQ.data ?? [];
  const formTodo = formCards.reduce(
    (n, c) => n + (c.state === 'OPEN' ? c.subjects.filter((x) => !x.response || x.response.status === 'NEEDS_FIX').length : 0),
    0,
  );
  const hasDesc = !!event?.deskripsi && event.deskripsi.trim().length > 0;
  const hasVideo = !!event?.videoUrl && event.videoUrl.trim().length > 0;
  const hasTags = !!event?.tags && event.tags.length > 0;
  const teamCount = event?.petugas?.length ?? 0;
  const attFiles = event?.lampiran ?? [];
  const attLocked = event?.lampiranTerkunci ?? 0;
  // Tentang & Tim selalu tampil (kosong → keterangan); Formulir hanya bila ada.
  const tabs = [
    { key: 'about', label: t('detail.tab_about') },
    ...(attFiles.length || attLocked ? [{ key: 'files', label: t('detail.tab_files'), badge: attFiles.length || undefined }] : []),
    ...(formCards.length ? [{ key: 'forms', label: t('detail.tab_forms'), badge: formTodo || undefined }] : []),
    { key: 'team', label: t('detail.tab_team_short'), badge: teamCount || undefined },
  ];
  const [tab, setTab] = useState<string>('about');
  const activeTab = tabs.some((x) => x.key === tab) ? tab : (tabs[0]?.key ?? 'about');

  return (
    <View className="flex-1 bg-neutral-50">
      {event ? (
        <ShareCardModal
          visible={shareCaption != null}
          onClose={() => setShareCaption(null)}
          caption={shareCaption ?? ''}
          themes={event.heroImageUrl ? ['auto', 'orange'] : ['orange']}
          renderCard={(theme) => (
            <EventShareCard
              theme={theme}
              label={t('sharecard.label_event')}
              imageUrl={event.heroImageUrl}
              title={event.judul}
              date={event.tanggalMulai ? formatDate(event.tanggalMulai, lang) : ''}
              time={event.jamMulai && event.jamMulai !== '-' ? `${event.jamMulai}${event.jamSelesai ? `–${event.jamSelesai}` : ''}` : null}
              location={event.lokasi && event.lokasi.trim() !== '-' ? event.lokasi : null}
              cabang={event.cabang?.nama ?? null}
              cta={t('sharecard.cta_event')}
            />
          )}
        />
      ) : null}
      <ScrollView onScroll={hero.onScroll} scrollEventThrottle={16}
        className="flex-1"
        scrollEnabled={!swipeLocked}
        contentContainerStyle={{ paddingBottom: 32 }}
        stickyHeaderIndices={[]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                await refreshAll();
              } finally {
                setRefreshing(false);
              }
            }}
            tintColor="#F97316"
            colors={['#F97316']}
          />
        }
      >
        {/* Floating header */}
        <View className="absolute top-0 left-0 right-0 z-10" pointerEvents="box-none">
          <SafeAreaView edges={['top']}>
            <View className="px-4 py-2 flex-row items-center justify-between">
              <Pressable
                onPress={() => goBack(router)}
                className="w-10 h-10 rounded-full bg-black/40 items-center justify-center"
              >
                <ArrowLeft size={20} color="#fff" />
              </Pressable>
              <Pressable
                onPress={handleShare}
                className="w-10 h-10 rounded-full bg-black/40 items-center justify-center"
                accessibilityLabel={t('common.share')}
              >
                <Share2 size={18} color="#fff" />
              </Pressable>
            </View>
          </SafeAreaView>
        </View>

        {query.isPending ? (
          <View className="h-72 items-center justify-center">
            <ActivityIndicator color="#F97316" />
          </View>
        ) : query.error instanceof ApiError && query.error.code === 'NOT_FOUND' ? (
          // Event sudah dihapus/tidak dipublikasi — jangan tampilkan cache lama.
          <View className="items-center py-28 px-8">
            <Text className="text-base font-bold text-neutral-900 text-center">{t('event.not_found_title')}</Text>
            <Text className="text-sm text-neutral-500 text-center mt-1 mb-4">{t('event.not_found_body')}</Text>
            <Pressable onPress={() => goBack(router)} {...gx('px-4 py-2 bg-brand-500 rounded-lg')}>
              <Text className="text-white font-semibold text-sm">{t('common.back')}</Text>
            </Pressable>
          </View>
        ) : query.isError ? (
          <View className="items-center py-20 px-8">
            <Text className="text-sm text-red-600 text-center mb-3">{t('error.generic')}</Text>
            <Pressable onPress={() => query.refetch()} {...gx('px-4 py-2 bg-brand-500 rounded-lg')}>
              <Text className="text-white font-semibold text-sm">{t('common.retry')}</Text>
            </Pressable>
          </View>
        ) : event ? (
          <>
            {/* Hero block — pakai heroImageUrl kalau ada */}
            {/* Gambar utama mengikuti rasio asli (tidak terpotong) — sama dengan daftar & tiket. */}
            <HeroImage url={event.heroImageUrl} fallbackEmoji="🎉" emojiSize={96} fitToWidth />

            <View className="bg-neutral-50 -mt-5 rounded-t-3xl pt-4 pb-5">
              {/* Kartu ringkasan: harga, judul, tanggal, jam, lokasi, kuota */}
              <View className="mx-4 bg-card rounded-[20px] border border-neutral-100 p-4" style={{ shadowColor: '#9A3412', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 }}>
                <View className={`px-2.5 py-1 rounded-full self-start ${eventPriceTone(event.tipeBayar).soft} mb-2`}>
                  <Text className={`text-xs font-semibold ${eventPriceTone(event.tipeBayar).text}`}>{priceLabel}</Text>
                </View>
                <Text className="text-xl font-bold text-neutral-900 leading-tight">{event.judul}</Text>

                <View className="flex-row flex-wrap gap-2 mt-3">
                  {(() => {
                    // Format sama dengan tiket & daftar: "Jumat, 12 Des 2026 – Minggu, 14 Des 2026".
                    const s = ymdInTz(event.tanggalMulai, venueTz);
                    const e = ymdInTz(event.tanggalSelesai || event.tanggalMulai, venueTz);
                    const days = Math.round((Date.parse(`${e}T00:00:00Z`) - Date.parse(`${s}T00:00:00Z`)) / 86_400_000) + 1;
                    const range = formatTimeRange(event, venueTz, lang, venueCity);
                    const local =
                      event.jamMulai && event.jamMulai !== '-'
                        ? localRangeIfDifferent(ymdInTz(event.tanggalMulai, venueTz), event.jamMulai, event.jamSelesai, venueTz)
                        : null;
                    return (
                      <>
                        <Fact
                          wide={!range}
                          icon={<Calendar size={12} color={nc('#737373')} />}
                          label={t('detail.date')}
                          primary={`${formatDateWithDay(s, lang)}${e !== s ? ` – ${formatDateWithDay(e, lang)}` : ''}`}
                          secondary={days > 1 ? t('event.days_count', { count: days }) : null}
                        />
                        {/* Jam tidak diisi admin → kotak jam tidak ditampilkan. */}
                        {range ? (
                          <Fact
                            icon={<Clock size={12} color={nc('#737373')} />}
                            label={t('detail.time')}
                            primary={range}
                            secondary={local ? t('time.your_time', { time: local }) : null}
                          />
                        ) : null}
                      </>
                    );
                  })()}
                  {/* Lokasi tidak diisi admin → kotak lokasi tidak ditampilkan. */}
                  {event.lokasi && event.lokasi.trim().length > 0 && event.lokasi.trim() !== '-' ? (
                    <Fact wide icon={<MapPin size={12} color={nc('#737373')} />} label={t('ibadah.location')} primary={event.lokasi} />
                  ) : null}
                </View>

                {/* Event tanpa daftar (2026-11): boleh langsung datang & self check-in */}
                {walkInEvent ? (
                  <View className="flex-row items-center gap-2 mt-3 bg-emerald-50 rounded-xl px-3 py-2">
                    <UserCheck size={14} color="#047857" />
                    <Text className="flex-1 text-xs font-semibold text-emerald-800">
                      {event.allowSelfCheckin ? t('event.walkin_self') : t('event.walkin')}
                    </Text>
                  </View>
                ) : null}
                <View className="mt-3">
                  {event.quotaPeserta != null ? (
                    <QuotaBar
                      size="md"
                      icon={shownCount.attending ? <UserCheck size={14} color={nc('#737373')} /> : <Users size={14} color={nc('#737373')} />}
                      count={shownCount.count}
                      total={event.quotaPeserta}
                      attending={shownCount.attending}
                      label={t(shownCount.attending ? 'event.quota_attending' : 'event.quota_registered', { count: shownCount.count, quota: event.quotaPeserta })}
                      barClass={isFull ? 'bg-red-500' : 'bg-brand-500'}
                    />
                  ) : (
                    <View className="flex-row items-center gap-2">
                      <Users size={14} color={nc('#737373')} />
                      <Text className="text-xs font-semibold text-neutral-700">
                        {shownCount.attending
                          ? t('event.attending_count', { count: shownCount.count })
                          : t('event.participants_count', { count: shownCount.count })}
                      </Text>
                    </View>
                  )}
                </View>
              </View>

              {/* Syarat & Info pembayaran — baris buka-tutup. Syarat belum dipenuhi → terbuka otomatis. */}
              {(event.requirementLabels && event.requirementLabels.length > 0) ||
              (event.tipeBayar === 'NOMINAL_TETAP' && (event.bankNomor || event.qrisImageUrl)) ? (
                <View className="mx-4 mt-3 bg-card rounded-2xl border border-neutral-100 overflow-hidden">
                  {event.requirementLabels && event.requirementLabels.length > 0 ? (
                    <ExpandRow
                      first
                      key={`req-${event.myEligible === false}`}
                      defaultOpen={event.myEligible === false}
                      icon={<ShieldAlert size={16} color={event.myEligible === false ? nc('#B45309') : '#EA580C'} />}
                      title={t('event.requirements_title')}
                      badge={
                        event.myEligible === true ? (
                          <View className="flex-row items-center gap-1 bg-emerald-50 px-2 py-0.5 rounded-full">
                            <Check size={11} color="#047857" />
                            <Text className="text-[10px] font-bold text-emerald-700">{t('event.requirements_met')}</Text>
                          </View>
                        ) : event.myEligible === false ? (
                          <View className="bg-amber-100 px-2 py-0.5 rounded-full">
                            <Text className="text-[10px] font-bold text-amber-800">{t('event.requirements_not_met')}</Text>
                          </View>
                        ) : null
                      }
                    >
                      <View className="flex-row flex-wrap gap-1.5">
                        {event.requirementLabels.map((r) => (
                          <View key={r} className="bg-neutral-100 rounded-full px-2.5 py-1">
                            <Text className="text-xs text-neutral-700">{r}</Text>
                          </View>
                        ))}
                      </View>
                    </ExpandRow>
                  ) : null}
                  {event.tipeBayar === 'NOMINAL_TETAP' && (event.bankNomor || event.qrisImageUrl) ? (
                    <ExpandRow
                      first={!(event.requirementLabels && event.requirementLabels.length > 0)}
                      icon={<Receipt size={16} color="#EA580C" />}
                      title={t('event.payment_info_title')}
                      subtitle={[priceLabel, event.bankNama, event.qrisImageUrl ? 'QRIS' : null].filter(Boolean).join(' · ')}
                    >
                      {event.bankNama && event.bankNomor ? (
                        <View>
                          <Text className="text-xs text-neutral-500">
                            {event.bankNama}
                            {event.bankAtasNama ? ` · a.n. ${event.bankAtasNama}` : ''}
                          </Text>
                          <Text className="text-base font-bold text-neutral-900 tracking-wider" selectable>
                            {event.bankNomor}
                          </Text>
                        </View>
                      ) : null}
                      {event.qrisImageUrl ? (
                        <View className="flex-row items-center gap-3 mt-2">
                          <Image source={{ uri: `${env.apiBaseUrl}${event.qrisImageUrl}` }} style={{ width: 72, height: 72 }} resizeMode="contain" />
                          <Text className="flex-1 text-xs text-neutral-500">{t('event.payment_info_qris')}</Text>
                        </View>
                      ) : null}
                      <Text className="text-[11px] text-neutral-400 mt-2">{t('event.payment_info_hint')}</Text>
                    </ExpandRow>
                  ) : null}
                </View>
              ) : null}

              {/* Pendaftaran (saya + keluarga) — satu daftar ringkas; ketuk → popup rincian
                  yang sama (bukti, catatan, lanjut bayar, batalkan). Tidak untuk event GRATIS. */}
              {!isFree && (familyParticipations.length > 0 || participation) ? (
                <View className="mx-4 mt-4">
                  <SectionHead
                    title={familyParticipations.length > 1 ? t('event.family_registrations_title', { count: familyParticipations.length }) : t('detail.my_registration')}
                  />
                  <View className="bg-card rounded-2xl border border-neutral-100 overflow-hidden">
                    {familyParticipations.length > 0
                      ? familyParticipations.map((p, i) => (
                          <ParticipationStatusCard
                            key={p.id}
                            compact
                            first={i === 0}
                            participation={p}
                            isFree={isFree}
                            noMeeting={noMeeting}
                            voluntary={event.tipeBayar === 'NOMINAL_BEBAS'}
                            lang={lang}
                            onPress={() => {
                              setSelectedParticipation(p);
                              setDetailModalOpen(true);
                            }}
                          />
                        ))
                      : participation ? (
                          // Fallback: daftar keluarga belum siap (offline) tapi ada pendaftaran lokal.
                          <ParticipationStatusCard
                            compact
                            first
                            participation={{
                              id: participation.participationId,
                              eventId: event.id,
                              jemaatId: 'jemaatId' in participation ? (participation as { jemaatId: string }).jemaatId : '',
                              status: participation.status,
                              nominalBayar: event.myParticipation?.nominalBayar ? String(event.myParticipation.nominalBayar) : '0',
                              registeredAt: new Date(participation.registeredAt).toISOString(),
                              isSelf: true,
                              relationLabel: t('event.detail_self'),
                            }}
                            isFree={isFree}
                            noMeeting={noMeeting}
                            voluntary={event.tipeBayar === 'NOMINAL_BEBAS'}
                            lang={lang}
                            onPress={() => {
                              if (event.myParticipation) {
                                setSelectedParticipation({ ...event.myParticipation, isSelf: true, relationLabel: t('event.detail_self') });
                                setDetailModalOpen(true);
                              }
                            }}
                          />
                        ) : null}
                  </View>
                </View>
              ) : null}

              {/* Acara online / hybrid (2.5.2) — link muncul setelah waktunya & self check-in */}
              {event.online ? (
                <View className="mx-4 mt-3">
                  <EventOnlineCard online={event.online} guest={isGuest} />
                </View>
              ) : null}

              {/* Tugas saya — satu baris, ketuk → rincian (2.5.1) */}
              <View className="mx-4 mt-3">
                <MyDutyCard petugas={event.petugas} compact />
                {/* Koordinator pelayanan — atur petugas event ini (2.5.2) */}
                <KoordinatorCard target={{ kind: 'event', eventId: event.id }} className="mt-3" />
              </View>

              {/* Tiket Saya — digeser ke samping; ketuk → QR besar. Event tanpa pencatatan kehadiran → tanpa tiket. */}
              {myTickets.length > 0 && event.butuhKehadiran !== false ? (
                <View className="mt-4">
                  <TicketCarousel
                    title={t('tiket.my_tickets')}
                    items={myTickets}
                    keyOf={(tk) => tk.id}
                    padX={16}
                    render={(tk) => (
                      <EventTicketCard ticket={tk} compact onPress={() => router.push(`/tiket?kind=event&id=${tk.id}&eventId=${tk.event.id}` as never)} />
                    )}
                  />
                </View>
              ) : null}

              {/* Tab: Tentang (deskripsi, video teaser, tag) | Formulir | Tim */}
              {(
                <View className="mx-4 mt-4 gap-2.5">
                  <DetailTabs tabs={tabs} value={activeTab} onChange={setTab} />
                  {activeTab === 'about' && !hasDesc && !hasVideo && !hasTags ? <EmptyPane text={t('detail.no_desc_event')} /> : null}
                  {activeTab === 'about' && (hasDesc || hasVideo || hasTags) ? (
                    <View className="bg-card rounded-2xl p-4 border border-neutral-100 gap-3">
                      {/* Deskripsi ditulis dengan markdown di Portal → dirender (tebal, poin, tautan). */}
                      {hasDesc ? (
                        <Collapsible>
                          <AnnouncementMarkdown source={event.deskripsi!} compact />
                        </Collapsible>
                      ) : (
                        <Text className="text-sm text-neutral-500">{t('detail.no_desc_event')}</Text>
                      )}
                      {/* Video teaser — YouTube diputar di dalam app; link lain dibuka di luar. */}
                      {hasVideo ? <VideoTeaser url={event.videoUrl!.trim()} /> : null}
                      {event.tags && event.tags.length > 0 ? (
                        <View className="flex-row flex-wrap gap-2">
                          {event.tags.map((tag) => (
                            <View key={tag} className="px-2.5 py-1 bg-neutral-100 rounded-full">
                              <Text className="text-xs text-neutral-600">#{tag}</Text>
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                  {/* Lampiran event (2.5.2) */}
                  {activeTab === 'files' ? <EventAttachments files={attFiles} terkunci={attLocked} /> : null}
                  {/* Universal Form (2.5.1) — hanya untuk peserta terdaftar, per peserta */}
                  {activeTab === 'forms' ? <FormCards sourceType="EVENT" sourceId={event.id} /> : null}
                  {/* Tim pelayanan — ketuk nama → profil (sama seperti detail ibadah) */}
                  {activeTab === 'team' ? (
                    teamCount ? <MinistryTeamCard petugas={event.petugas} embedded /> : <EmptyPane text={t('detail.no_team')} />
                  ) : null}
                </View>
              )}

              {/* Donations history section — hidden di kedua platform untuk
                  konsistensi + hindari borderline Apple 3.2.2(iv) (tracking
                  in-app donation). Riwayat bisa dilihat di web page. */}
            </View>
          </>
        ) : null}
      </ScrollView>
      <HeroStatusBar scrolled={hero.scrolled} />

      {/* Sticky bottom CTA — conditional based on participation status.
          Hidden untuk guest mode — event read-only, hanya teaser video
          tetap interactive di scrollable content. */}
      {event && !isGuest ? (
        <View className="bg-card border-t border-neutral-100 px-5 py-3">
          <SafeAreaView edges={['bottom']}>
            {/* Self check-in (kalau event mengizinkan): countdown → tombol → popup */}
            {/* Sudah ada tiket → check-in lewat geser di tiket masing-masing. */}
            {/* Event tanpa daftar → tetap tampil walau sudah punya tiket (keluarga yang datang belakangan). */}
            {event.allowSelfCheckin && (myTickets.length === 0 || walkInEvent) ? (
              <SelfCheckinBar
                venueCity={venueCity}
                queryKey={['event', 'self-checkin', event.id]}
                fetcher={() => getEventSelfCheckin(event.id)}
                submit={(ids, coords) => postEventSelfCheckin(event.id, ids, coords)}
                question={t('event.self_checkin_question')}
                confirmLabel={t('event.self_checkin_yes')}
                subtitle={(d) =>
                  [
                    d.event.judul,
                    d.event.jamMulai ? zoneTimeText(d.event.jamMulai, d.event.jamSelesai, d.timezone, lang, venueCity) : null,
                    d.event.lokasi,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                }
                onCheckedIn={() => {
                  queryClient.invalidateQueries({ queryKey: ['event', 'detail'] });
                  queryClient.invalidateQueries({ queryKey: ['event', 'mine-and-family', id] });
                  // Tanpa daftar: tiket baru dibuat saat check-in → muat ulang Tiket Saya.
                  queryClient.invalidateQueries({ queryKey: ['event-tiket'] });
                }}
              />
            ) : null}
            {isBebasOnly ? (
              // NOMINAL_BEBAS (donasi sukarela) — redirect ke web
              // (Apple 3.2.2iv compliance untuk charitable donation).
              <View>
              {givingNotOpen ? (
                <Text className="text-xs text-neutral-600 mb-2 text-center">
                  {t('event.giving_opens_at', { time: formatDateTime(new Date(event.givingOpensAt!).getTime(), lang) })}
                </Text>
              ) : null}
              <View className="flex-row items-center gap-3">
                <View>
                  <Text className="text-xs text-neutral-500">
                    {t('event.fee_label')}
                  </Text>
                  <Text className="text-lg font-bold text-neutral-900">
                    {priceLabel}
                  </Text>
                </View>
                <View className="flex-1">
                  <Button
                    // Belum terdaftar & pendaftaran sudah tutup / kuota penuh → tombol mati
                    // (dulu tetap aktif lalu website yang menolak). Yang sudah terdaftar
                    // tetap bisa "Beri lagi".
                    label={
                      givingNotOpen
                        ? t('event.giving_not_open_btn')
                        : givingClosed
                          ? t('event.giving_closed_btn')
                          : familyParticipations.length > 0
                        ? t('event.give_again_cta')
                        : regClosed
                          ? t('event.registration_closed_btn')
                          : isFull
                            ? t('event.quota_full')
                            : t('event.open_web_cta')
                    }
                    disabled={givingNotOpen || givingClosed || (familyParticipations.length === 0 && (regClosed || isFull))}
                    onPress={async () => {
                      // Opsi A: daftar + upload bukti BEBAS di web dengan web
                      // action token (fallback read-only kalau token gagal).
                      // Setelah browser tertutup → refresh supaya pendaftaran
                      // dari web langsung muncul di tracker.
                      await openEventPaymentWeb(event.id);
                      await queryClient.invalidateQueries({ queryKey: ['event', 'detail'] });
                      await queryClient.invalidateQueries({
                        queryKey: ['event', 'mine-and-family', id],
                      });
                    }}
                    leftIcon={<HandHeart size={16} color="#fff" />}
                    fullWidth
                    size="lg"
                  />
                </View>
              </View>
              </View>
            ) : (
              // Bottom CTA hanya show register button (status confirmation
              // section dihapus — sudah tampil per-tracker di atas). Label
              // context-aware: "Daftarkan Peserta Lain" kalau ada tracker
              // aktif, atau "Daftar Sekarang" kalau kosong.
              <View>
              {event.myEligible === false && event.eligibilityMessage ? (
                // Belum memenuhi syarat role event. Tombol tetap aktif supaya
                // anggota keluarga yang memenuhi syarat masih bisa didaftarkan;
                // backend menolak per orang dengan pesan yang sama.
                <View className="flex-row items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl p-3 mb-3">
                  <ShieldAlert size={16} color={nc('#B45309')} />
                  <Text className="flex-1 text-xs text-amber-900 leading-5">{event.eligibilityMessage}</Text>
                </View>
              ) : null}
              <DeadlineCountdown closesAt={event.registrationClosesAt} kind="event" className="mb-3" />
              <View className="flex-row items-center gap-3">
                <View>
                  <Text className="text-xs text-neutral-500">{t('event.fee_label')}</Text>
                  <Text className="text-lg font-bold text-neutral-900">{priceLabel}</Text>
                </View>
                <View className="flex-1">
                  <Button
                    label={
                      regClosed
                        ? t('event.registration_closed_btn')
                        : isFull
                        ? t('event.quota_full')
                        : familyParticipations.length > 0 || participation
                          ? t('event.register_family_more')
                          : t('event.register_now')
                    }
                    onPress={() => router.push(`/event/${id}/register`)}
                    disabled={isFull || regClosed}
                    fullWidth
                    size="lg"
                    rightIcon={<ArrowRight size={16} color="#fff" />}
                  />
                </View>
              </View>
              </View>
            )}
          </SafeAreaView>
        </View>
      ) : null}

      {/* Participation detail modal — full info: nama, status, bukti, catatan.
          Zoom bukti transfer di-handle di dalam modal (absolute overlay,
          bukan nested Modal). Cancel → close modal → open confirmation modal. */}
      {event && selectedParticipation ? (
        <ParticipationDetailModal
          visible={detailModalOpen}
          onClose={() => {
            setDetailModalOpen(false);
            // Delay clear supaya modal close animation smooth
            setTimeout(() => setSelectedParticipation(null), 250);
          }}
          participation={selectedParticipation}
          isFree={isFree}
          lang={lang}
          onContinuePayment={() => {
            // Gap #1 fix (v1.8.1): kirim participationId supaya payment flow
            // support self + family (bukan hardcoded self).
            setDetailModalOpen(false);
            router.push(
              `/event/${id}/payment?participationId=${selectedParticipation.id}` as
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                any,
            );
          }}
          onCancel={() => {
            setDetailModalOpen(false);
            // Delay supaya modal detail close animasi selesai
            setTimeout(() => setCancelModalOpen(true), 250);
          }}
        />
      ) : null}

      {/* Cancel confirmation modal */}
      <Modal
        visible={cancelModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCancelModalOpen(false)}
      >
        <View className="flex-1 items-center justify-center px-6">
<Pressable onPress={() => setCancelModalOpen(false)} className="absolute inset-0 bg-black/50" />
          <View
            className="bg-card rounded-2xl p-5 w-full max-w-sm" style={{ maxHeight: '85%' }}>
            <ScrollView bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View className="w-12 h-12 rounded-xl bg-red-50 items-center justify-center mb-3 self-start">
              <AlertTriangle size={24} color="#DC2626" />
            </View>
            <Text className="text-lg font-bold text-neutral-900 mb-1">
              {t('event.cancel_confirm_title')}
            </Text>
            {selectedParticipation ? (
              <Text className="text-xs text-neutral-500 mb-2">
                {selectedParticipation.jemaat?.namaLengkap ?? ''}
                {selectedParticipation.relationLabel
                  ? ` (${selectedParticipation.relationLabel})`
                  : ''}
              </Text>
            ) : null}
            <Text className="text-sm text-neutral-500 mb-4 leading-relaxed">
              {t('event.cancel_confirm_msg')}
            </Text>
            <View className="flex-row gap-2">
              <View className="flex-1">
                <Button
                  label={t('common.cancel')}
                  variant="secondary"
                  onPress={() => setCancelModalOpen(false)}
                  fullWidth
                  disabled={cancelMutation.isPending}
                />
              </View>
              <View className="flex-1">
                <Button
                  label={t('event.confirm_cancel')}
                  variant="danger"
                  onPress={() => {
                    if (selectedParticipation) {
                      cancelMutation.mutate(selectedParticipation.id);
                    }
                  }}
                  fullWidth
                  loading={cancelMutation.isPending}
                />
              </View>
            </View>
                      </ScrollView>
</View>
        </View>
      </Modal>
    </View>
  );
}

function Fact({
  icon,
  label,
  primary,
  secondary,
  wide = false,
}: {
  icon: React.ReactNode;
  label: string;
  primary: string;
  secondary?: string | null;
  wide?: boolean;
}) {
  return (
    <View className="bg-neutral-50 rounded-xl px-2.5 py-2" style={{ flexBasis: wide ? '100%' : '47%', flexGrow: 1 }}>
      <View className="flex-row items-center gap-1">
        {icon}
        <Text className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wide">{label}</Text>
      </View>
      <Text className="text-[12.5px] font-bold text-neutral-900 mt-0.5 leading-[17px]">{primary}</Text>
      {secondary ? <Text className="text-[11px] text-neutral-500">{secondary}</Text> : null}
    </View>
  );
}

/**
 * Format event time range. Per BE patch 2026-05-22a — pakai dedicated fields
 * `jamMulai` / `jamSelesai` ("HH:mm", jam dinding zona waktu cabang) yang
 * dikonversi ke zona waktu HP jemaat.
 *
 * Priority:
 * 1. Kalau BE fill `jamMulai` → pakai itu (preferred — eksplisit + timezone safe)
 * 2. Fallback: extract dari `tanggalMulai` ISO (untuk event lama yang belum punya
 *    jam fields populated). Kalau jam = 00:00 → date-only event, return null.
 *
 * Contoh output: "09:00 - 12:00", "19:00", "21:00 - 23:00 (+1)", atau null.
 */
function formatTimeRange(
  event: {
    tanggalMulai: string;
    tanggalSelesai?: string | null;
    jamMulai?: string | null;
    jamSelesai?: string | null;
  },
  venueTz?: string | null,
  lang?: string,
  city?: string | null,
): string | null {
  // Server mengirim "-" untuk jam yang dikosongkan admin (khusus app).
  if (event.jamMulai === '-') return null;
  // Path 1: BE jam fields (preferred) — jam dinding cabang + label zona.
  if (event.jamMulai) {
    return zoneTimeText(event.jamMulai, event.jamSelesai, venueTz, lang, city);
  }

  // Path 2: legacy fallback — parse jam dari ISO
  const start = new Date(event.tanggalMulai);
  const end = event.tanggalSelesai ? new Date(event.tanggalSelesai) : start;
  const startH = start.getHours();
  const startM = start.getMinutes();
  const endH = end.getHours();
  const endM = end.getMinutes();
  if (startH === 0 && startM === 0 && endH === 0 && endM === 0) {
    return null;
  }

  function fmt(d: Date): string {
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  // Instant → jam di zona waktu HP.
  if (start.getTime() === end.getTime()) {
    return fmt(start);
  }
  return `${fmt(start)} - ${fmt(end)}`;
}

/* ==============================================================
 * PARTICIPATION STATUS CARD — prominent tracker di detail
 * ============================================================== */
function ParticipationStatusCard({
  participation,
  isFree,
  noMeeting = false,
  voluntary = false,
  lang: _lang,
  onPress,
  compact = false,
  first = false,
}: {
  participation: EventParticipation;
  isFree: boolean;
  /** Sukarela / tanpa pencatatan kehadiran → tanpa "Sampai bertemu di acara". */
  noMeeting?: boolean;
  voluntary?: boolean;
  lang: string;
  onPress?: () => void;
  /** Relayout 2.5.1: satu baris di dalam daftar pendaftaran. */
  compact?: boolean;
  first?: boolean;
}) {
  const doneBody = () =>
    noMeeting ? (voluntary ? t('event.thanks_giving') : t('event.registered_noted')) : t('event.see_you_at_event');
  const { t } = useTranslation();
  const status = participation.status;
  const registeredAt = new Date(participation.registeredAt).getTime();
  const donasi = participation.donasiTambahan;
  // Lebih dari satu pemberian → tampilkan total akumulasi.
  const hasDonasi = (participation.jumlahPemberian ?? 0) > 1 || (!!donasi && donasi.count > 0);
  // Event sukarela dengan donasi tambahan → tampilkan total yang diberikan.
  const nominalBayar = hasDonasi
    ? (participation.totalDiberikan ?? null)
    : participation.nominalBayar
      ? Number(participation.nominalBayar)
      : null;
  const namaPeserta = participation.jemaat?.namaLengkap;
  const relationLabel = participation.relationLabel;

  const cfg = (() => {
    if (status === 'HADIR')
      return {
        bg: 'bg-emerald-50',
        border: 'border-emerald-100',
        iconBg: 'bg-emerald-500',
        titleColor: 'text-emerald-900',
        bodyColor: 'text-emerald-700',
        icon: <CheckCircle2 size={20} color="#fff" />,
        title: t('event.status_hadir'),
        body: t('event.attended_thanks'),
      };
    if (status === 'BAYAR')
      return {
        bg: 'bg-emerald-50',
        border: 'border-emerald-100',
        iconBg: 'bg-emerald-500',
        titleColor: 'text-emerald-900',
        bodyColor: 'text-emerald-700',
        icon: <Check size={20} color="#fff" />,
        title: t('event.status_bayar'),
        body: doneBody(),
      };
    if (status === 'MENUNGGU_VERIFIKASI')
      return {
        bg: 'bg-amber-50',
        border: 'border-amber-100',
        iconBg: 'bg-amber-500',
        titleColor: 'text-amber-900',
        bodyColor: 'text-amber-700',
        icon: <Clock size={20} color="#fff" />,
        title: t('event.status_menunggu'),
        body: t('event.waiting_admin_verification'),
      };
    if (status === 'DAFTAR' && isFree)
      return {
        bg: 'bg-emerald-50',
        border: 'border-emerald-100',
        iconBg: 'bg-emerald-500',
        titleColor: 'text-emerald-900',
        bodyColor: 'text-emerald-700',
        icon: <Check size={20} color="#fff" />,
        title: t('event.already_registered'),
        body: doneBody(),
      };
    // DAFTAR + berbayar → belum bayar
    return {
      bg: 'bg-amber-50',
      border: 'border-amber-100',
      iconBg: 'bg-amber-500',
      titleColor: 'text-amber-900',
      bodyColor: 'text-amber-700',
      icon: <Upload size={20} color="#fff" />,
      title: t('event.status_daftar'),
      body: t('event.continue_payment_notice'),
    };
  })();

  const timeAgo = (() => {
    const diff = Date.now() - registeredAt;
    const m = Math.floor(diff / 60_000);
    if (m < 1) return t('notifications.now');
    if (m < 60) return t('notifications.minutes_ago', { count: m });
    const h = Math.floor(m / 60);
    if (h < 24) return t('notifications.hours_ago', { count: h });
    const d = Math.floor(h / 24);
    return t('notifications.days_ago', { count: d });
  })();

  if (compact) {
    // Satu baris: ikon status | nama + relasi, status · nominal | chevron.
    // Keterangan yang perlu tindakan (lanjut bayar / menunggu verifikasi) tetap tampil.
    const needsAction = status === 'MENUNGGU_VERIFIKASI' || (status === 'DAFTAR' && !isFree);
    return (
      <Pressable
        onPress={onPress}
        android_ripple={onPress ? { color: 'rgba(0,0,0,0.05)' } : undefined}
        className={`flex-row items-center gap-3 px-3.5 py-3 active:opacity-80 ${first ? '' : 'border-t border-neutral-100'}`}
        accessibilityRole="button"
      >
        <View {...gx(`w-8 h-8 rounded-[10px] ${cfg.iconBg} items-center justify-center`)}>{cfg.icon}</View>
        <View className="flex-1 min-w-0">
          <View className="flex-row items-center gap-1.5">
            <Text className="text-[13px] font-bold text-neutral-900 flex-shrink" numberOfLines={1}>
              {namaPeserta ?? t('event.detail_self')}
            </Text>
            {relationLabel ? <Text className="text-[11px] text-neutral-500">· {relationLabel}</Text> : null}
          </View>
          <Text className={`text-[11px] font-semibold ${cfg.bodyColor}`} numberOfLines={1}>
            {cfg.title}
            {nominalBayar && nominalBayar > 0 ? ` · Rp ${nominalBayar.toLocaleString('id-ID')}` : ''}
            {` · ${timeAgo}`}
          </Text>
          {needsAction ? (
            <Text className={`text-[11px] ${cfg.bodyColor} mt-0.5`} numberOfLines={2}>
              {cfg.body}
            </Text>
          ) : null}
          {hasDonasi ? (
            <Text className="text-[11px] text-neutral-500 mt-0.5" numberOfLines={1}>
              {t('event.donasi_count_info', { count: participation.jumlahPemberian ?? (donasi?.count ?? 0) + 1 })}
              {donasi && donasi.pending > 0 ? ` · ${t('event.donasi_tambahan_pending', { count: donasi.pending })}` : ''}
            </Text>
          ) : null}
        </View>
        {onPress ? <ChevronRight size={16} color={nc('#A3A3A3')} /> : null}
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      android_ripple={onPress ? { color: 'rgba(0,0,0,0.05)' } : undefined}
      className={`${cfg.bg} border ${cfg.border} rounded-2xl p-4 active:opacity-80`}
    >
      <View className="flex-row items-start gap-3">
        <View
          {...gx(`w-10 h-10 rounded-xl ${cfg.iconBg} items-center justify-center`)}
        >
          {cfg.icon}
        </View>
        <View className="flex-1 min-w-0">
          {/* Nama peserta + relation label (badge kecil) */}
          <View className="flex-row items-center justify-between">
            <View className="flex-1 min-w-0 flex-row items-center gap-2">
              <Text
                className={`text-base font-bold ${cfg.titleColor}`}
                numberOfLines={1}
              >
                {namaPeserta ?? t('event.detail_self')}
              </Text>
              {relationLabel ? (
                <View className="bg-white/60 px-1.5 py-0.5 rounded">
                  <Text className={`text-[10px] font-semibold ${cfg.bodyColor}`}>
                    {relationLabel}
                  </Text>
                </View>
              ) : null}
            </View>
            {onPress ? <ChevronRight size={16} color="#6B7280" /> : null}
          </View>

          {/* Status title + body */}
          <Text className={`text-sm font-semibold ${cfg.titleColor} mt-1`}>
            {cfg.title}
          </Text>
          <Text className={`text-xs ${cfg.bodyColor} mt-0.5 leading-relaxed`}>
            {cfg.body}
          </Text>

          {/* Meta row */}
          <View className="flex-row items-center gap-4 mt-2.5">
            <View>
              <Text className={`text-[10px] ${cfg.bodyColor} uppercase font-bold`}>
                {t('event.registered_since')}
              </Text>
              <Text className={`text-xs ${cfg.titleColor} font-semibold mt-0.5`}>
                {timeAgo}
              </Text>
            </View>
            {nominalBayar && nominalBayar > 0 ? (
              <View>
                <Text
                  className={`text-[10px] ${cfg.bodyColor} uppercase font-bold`}
                >
                  {hasDonasi ? t('event.total_given_label') : t('event.nominal_label')}
                </Text>
                <Text
                  className={`text-xs ${cfg.titleColor} font-semibold mt-0.5`}
                >
                  Rp {nominalBayar.toLocaleString('id-ID')}
                </Text>
              </View>
            ) : null}
          </View>

          {hasDonasi ? (
            <Text className={`text-[11px] ${cfg.bodyColor} mt-2`}>
              {t('event.donasi_count_info', { count: participation.jumlahPemberian ?? (donasi?.count ?? 0) + 1 })}
              {donasi && donasi.pending > 0 ? ` · ${t('event.donasi_tambahan_pending', { count: donasi.pending })}` : ''}
            </Text>
          ) : null}
          {onPress ? (
            <Text className={`text-[10px] ${cfg.bodyColor} mt-2 italic`}>
              {t('event.detail_tap_hint')}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/* ==============================================================
 * PARTICIPATION DETAIL MODAL — full info: nama peserta, status,
 * bukti transfer image (tap to zoom), catatan admin.
 * ============================================================== */
function ParticipationDetailModal({
  visible,
  onClose,
  participation,
  isFree,
  lang,
  onContinuePayment,
  onCancel,
}: {
  visible: boolean;
  onClose: () => void;
  participation: EventParticipation;
  isFree: boolean;
  lang: string;
  onContinuePayment?: () => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  // Local zoom state — pakai overlay absolute-positioned di DALAM modal ini,
  // BUKAN nested Modal. Nested Modal punya masalah stacking di iOS (zoom modal
  // render di bawah detail modal → tidak terlihat / tap tidak respon).
  const [zoomedUrl, setZoomedUrl] = useState<string | null>(null);

  const status = participation.status;
  const registeredAtMs = new Date(participation.registeredAt).getTime();
  const nominalNum = participation.nominalBayar
    ? Number(participation.nominalBayar)
    : 0;
  const namaPeserta = participation.jemaat?.namaLengkap ?? null;
  const relationLabel = participation.relationLabel ?? null;
  const catatan = participation.catatan ?? null;
  const buktiUrl = participation.buktiTransferUrl
    ? participation.buktiTransferUrl.startsWith('http')
      ? participation.buktiTransferUrl
      : `${env.apiBaseUrl}${participation.buktiTransferUrl}`
    : null;
  const paidAt = participation.paidAt ?? null;
  const attendedAt = participation.attendedAt ?? null;
  // Continue payment untuk any participation (self + family) yang berbayar
  // dan masih DAFTAR (belum upload bukti). Gap #1 fix v1.8.1: BE guard sudah
  // allow upload bukti untuk family. Payment.tsx accept ?participationId=.
  const showContinuePayment: boolean =
    !!onContinuePayment && status === 'DAFTAR' && !isFree;
  // Server baru mengirim canCancel (sudah bayar / menunggu verifikasi / event
  // sudah mulai → batal lewat admin). Server lama → aturan status saja.
  const showCancel: boolean =
    !!onCancel && status !== 'HADIR' && status !== 'BATAL' && participation.canCancel !== false;

  const statusCfg = (() => {
    if (status === 'HADIR')
      return { label: t('event.status_hadir'), bg: 'bg-emerald-100', text: 'text-emerald-700' };
    if (status === 'BAYAR')
      return { label: t('event.status_bayar'), bg: 'bg-emerald-100', text: 'text-emerald-700' };
    if (status === 'MENUNGGU_VERIFIKASI')
      return { label: t('event.status_menunggu'), bg: 'bg-amber-100', text: 'text-amber-700' };
    if (status === 'BATAL')
      return { label: t('event.status_batal'), bg: 'bg-neutral-200', text: 'text-neutral-600' };
    return {
      label: isFree ? t('event.already_registered') : t('event.status_daftar'),
      bg: 'bg-amber-100',
      text: 'text-amber-700',
    };
  })();

  const registeredLabel = formatDateTime(registeredAtMs, lang);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }}>
        {/* Tap backdrop di area atas untuk close */}
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        {/* Modal sheet — fixed height 85% supaya ScrollView bisa flex-1 */}
        <View
          className="bg-card rounded-t-3xl overflow-hidden"
          style={{ height: '85%' }}
        >
          {/* Zoom overlay — absolute inside SAME modal (bukan nested Modal).
              iOS bug workaround: nested Modal render di bawah parent → tap tidak
              responsive. Absolute overlay dalam parent selalu paling atas. */}
          {zoomedUrl ? (
            <Pressable
              onPress={() => setZoomedUrl(null)}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(0,0,0,0.95)',
                justifyContent: 'center',
                alignItems: 'center',
                zIndex: 100,
              }}
            >
              <Image
                source={{ uri: zoomedUrl }}
                style={{ width: '100%', height: '80%' }}
                resizeMode="contain"
              />
              <View
                style={{
                  position: 'absolute',
                  top: 20,
                  right: 20,
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: 'rgba(255,255,255,0.2)',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <X size={20} color="#fff" />
              </View>
              <Text className="text-[11px] text-white/70 mt-3 italic">
                {t('common.close') ?? 'Tap untuk tutup'}
              </Text>
            </Pressable>
          ) : null}

          {/* Handle bar */}
          <View className="items-center pt-3 pb-1">
            <View className="w-10 h-1 rounded-full bg-neutral-300" />
          </View>

          {/* Header */}
          <View className="px-5 pt-2 pb-3 flex-row items-center justify-between border-b border-neutral-100">
            <Text className="text-lg font-bold text-neutral-900">
              {t('event.detail_modal_title')}
            </Text>
            <Pressable
              onPress={onClose}
              className="w-9 h-9 rounded-full bg-neutral-100 items-center justify-center"
              accessibilityLabel={t('common.close') ?? 'Close'}
            >
              <X size={18} color={nc('#171717')} />
            </Pressable>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40 }}
          >
            {/* Status pill big */}
            <View className={`self-start px-3 py-1.5 rounded-full ${statusCfg.bg} mb-4`}>
              <Text className={`text-xs font-bold ${statusCfg.text}`}>
                {statusCfg.label}
              </Text>
            </View>

            {/* Nama peserta + relation label */}
            <DetailRow
              icon={<User size={18} color="#EA580C" />}
              label={t('event.detail_participant_label')}
              value={
                namaPeserta
                  ? relationLabel
                    ? `${namaPeserta} • ${relationLabel}`
                    : namaPeserta
                  : relationLabel ?? '—'
              }
            />

            {/* Waktu daftar */}
            <DetailRow
              icon={<Clock size={18} color="#EA580C" />}
              label={t('event.detail_registered_label')}
              value={registeredLabel}
            />

            {/* Waktu bayar */}
            {paidAt ? (
              <DetailRow
                icon={<CheckCircle2 size={18} color="#10B981" />}
                label={t('event.detail_paid_label')}
                value={formatDateTime(new Date(paidAt).getTime(), lang)}
              />
            ) : null}

            {/* Waktu hadir */}
            {attendedAt ? (
              <DetailRow
                icon={<Check size={18} color="#10B981" />}
                label={t('event.detail_attended_label')}
                value={formatDateTime(new Date(attendedAt).getTime(), lang)}
              />
            ) : null}

            {/* Nominal / total pemberian */}
            {!isFree && (participation.riwayatPemberian?.length ?? 0) > 1 ? (
              <DetailRow
                icon={<Receipt size={18} color="#EA580C" />}
                label={t('event.total_given_label')}
                value={`Rp ${(participation.totalDiberikan ?? nominalNum).toLocaleString('id-ID')}`}
              />
            ) : !isFree && nominalNum > 0 ? (
              <DetailRow
                icon={<Receipt size={18} color="#EA580C" />}
                label={t('event.detail_nominal_label')}
                value={`Rp ${nominalNum.toLocaleString('id-ID')}`}
              />
            ) : null}

            {/* Riwayat pemberian (event sukarela — bisa berkali-kali) */}
            {!isFree && (participation.riwayatPemberian?.length ?? 0) > 1 ? (
              <View className="mt-3">
                <Text className="text-sm font-bold text-neutral-900 mb-2">{t('event.riwayat_pemberian')}</Text>
                <View className="border border-neutral-100 rounded-xl overflow-hidden">
                  {participation.riwayatPemberian!.map((d, i) => {
                    const url = d.buktiTransferUrl
                      ? d.buktiTransferUrl.startsWith('http')
                        ? d.buktiTransferUrl
                        : `${env.apiBaseUrl}${d.buktiTransferUrl}`
                      : null;
                    const st =
                      d.status === 'BAYAR'
                        ? { cls: 'bg-emerald-100', txt: 'text-emerald-800', label: t('event.status_bayar') }
                        : d.status === 'BATAL'
                          ? { cls: 'bg-neutral-100', txt: 'text-neutral-500', label: t('event.donasi_batal') }
                          : d.status === 'MENUNGGU_VERIFIKASI'
                            ? { cls: 'bg-amber-100', txt: 'text-amber-800', label: t('event.status_menunggu') }
                            : { cls: 'bg-amber-100', txt: 'text-amber-800', label: t('event.status_daftar') };
                    return (
                      <Pressable
                        key={d.id}
                        disabled={!url}
                        onPress={() => url && setZoomedUrl(url)}
                        className={`flex-row items-center gap-3 px-3 py-2.5 ${i > 0 ? 'border-t border-neutral-100' : ''}`}
                      >
                        <View className="flex-1 min-w-0">
                          <Text className={`text-sm font-semibold ${d.status === 'BATAL' ? 'text-neutral-400 line-through' : 'text-neutral-900'}`}>
                            Rp {Number(d.nominalBayar).toLocaleString('id-ID')}
                          </Text>
                          <Text className="text-[11px] text-neutral-500">
                            {formatDateTime(new Date(d.createdAt).getTime(), lang)}
                            {url ? ` · ${t('event.lihat_bukti')}` : ''}
                          </Text>
                        </View>
                        <View className={`px-2 py-0.5 rounded-full ${st.cls}`}>
                          <Text className={`text-[10px] font-bold ${st.txt}`}>{st.label}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Bukti transfer — hanya untuk berbayar */}
            {!isFree ? (
              <View className="mt-4">
                <View className="flex-row items-center gap-2 mb-2">
                  <View className="w-9 h-9 rounded-xl bg-brand-50 items-center justify-center">
                    <FileText size={18} color="#EA580C" />
                  </View>
                  <Text className="text-sm font-bold text-neutral-900">
                    {t('event.detail_bukti_label')}
                  </Text>
                </View>
                {buktiUrl ? (
                  <>
                    <Pressable
                      onPress={() => setZoomedUrl(buktiUrl)}
                      className="rounded-xl overflow-hidden border border-neutral-200 active:opacity-80"
                    >
                      <Image
                        source={{ uri: buktiUrl }}
                        style={{ width: '100%', height: 220 }}
                        resizeMode="cover"
                      />
                    </Pressable>
                    <Text className="text-[11px] text-neutral-500 mt-1.5 italic text-center">
                      {t('event.detail_bukti_tap_view')}
                    </Text>
                  </>
                ) : (
                  <View className="bg-neutral-50 border border-neutral-100 rounded-xl px-3 py-4 items-center">
                    <Text className="text-xs text-neutral-500 italic">
                      {t('event.detail_bukti_empty')}
                    </Text>
                  </View>
                )}
              </View>
            ) : null}

            {/* Catatan */}
            <View className="mt-4">
              <View className="flex-row items-center gap-2 mb-2">
                <View className="w-9 h-9 rounded-xl bg-brand-50 items-center justify-center">
                  <FileText size={18} color="#EA580C" />
                </View>
                <Text className="text-sm font-bold text-neutral-900">
                  {t('event.detail_notes_label')}
                </Text>
              </View>
              <View
                className={`rounded-xl px-3 py-3 border ${
                  catatan
                    ? 'bg-amber-50 border-amber-100'
                    : 'bg-neutral-50 border-neutral-100'
                }`}
              >
                <Text
                  className={`text-sm ${catatan ? 'text-neutral-800' : 'text-neutral-500 italic'} leading-relaxed`}
                >
                  {catatan || t('event.detail_notes_empty')}
                </Text>
              </View>
            </View>

            {/* Actions — Continue Payment (untuk self DAFTAR berbayar) +
                Cancel per-tracker. Cancel hidden untuk HADIR/BATAL. */}
            {showContinuePayment || showCancel ? (
              <View className="mt-6 border-t border-neutral-100 pt-4 gap-2">
                {showContinuePayment ? (
                  <Pressable
                    onPress={onContinuePayment}
                    {...gx('bg-brand-500 rounded-xl py-3 items-center active:opacity-80 flex-row justify-center gap-2')}
                  >
                    <Upload size={16} color="#fff" />
                    <Text className="text-sm font-semibold text-white">
                      {t('event.continue_payment')}
                    </Text>
                  </Pressable>
                ) : null}
                {showCancel ? (
                  <Pressable
                    onPress={onCancel}
                    className="bg-red-50 border border-red-200 rounded-xl py-3 items-center active:opacity-80"
                  >
                    <Text className="text-sm font-semibold text-red-600">
                      {t('event.cancel_registration')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </ScrollView>
          <SheetNavSpacer />
        </View>
      </View>
    </Modal>
  );
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <View className="flex-row items-center gap-3 py-2">
      <View className="w-9 h-9 rounded-xl bg-brand-50 items-center justify-center">
        {icon}
      </View>
      <View className="flex-1 min-w-0">
        <Text className="text-[10px] text-neutral-500 uppercase font-bold">
          {label}
        </Text>
        <Text className="text-sm text-neutral-900 font-semibold mt-0.5">
          {value}
        </Text>
      </View>
    </View>
  );
}

/** Format epoch ms → "31 Aug 2026, 14:32" (id) or "Aug 31, 2026, 2:32 PM" (en) */
function formatDateTime(ms: number, lang: string): string {
  try {
    const d = new Date(ms);
    return d.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date(ms).toISOString();
  }
}
