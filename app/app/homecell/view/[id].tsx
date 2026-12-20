/**
 * Detail homecell read-only.
 * - Calon anggota: info + "Minta bergabung" (pesan opsional) / batalkan.
 * - Anggota: info + jadwal berikutnya + daftar anggota + chat pemimpin.
 * - Pemimpin: + atur lokasi Google Maps (untuk "Cari homecell terdekat").
 */
import { appAlert } from '@/components/ui/AppDialog';
import { cloneElement, isValidElement, useState, useRef } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Modal } from '@/components/ui/Modal';
import { TextInput } from '@/components/ui/ThemedTextInput';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChatButton } from '@/features/chat/ChatBits';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, CalendarDays, CheckCircle2, Clock, Hourglass, Info, MapPin, Navigation, Phone, ExternalLink, Settings2, Users, ShieldCheck } from 'lucide-react-native';

import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { jadwalLabel , SegmenBadges } from '@/components/homecell/HomecellListCard';
import { MaterialList } from '@/components/homecell/ScheduleMaterials';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { HomecellBoardSection } from '@/components/group/GroupContent';
import { LastAttendanceText } from '@/components/homecell/LastAttendanceText';
import {
  useCancelJoinHomecell,
  useHomecellMateri,
  useHomecellPublic,
  useRequestJoinHomecell,
  useSetHomecellLokasi,
} from '@/hooks/useHomecell';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { nc } from '@/theme/ThemeRoot';
import { jamRange } from '@/utils/jamRange';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { gx } from '@/theme/gradient';

export default function HomecellViewScreen() {
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  // 2.5.1 — `for`/`forName`: dibuka dari "Carikan homecell untuk {anggota keluarga}";
  // status & permintaan bergabung berlaku untuk anggota keluarga itu.
  const { id, for: forParam, forName: forNameParam, browse: browseParam } = useLocalSearchParams<{ id: string; for?: string; forName?: string; browse?: string }>();
  // 2.5.1 — dibuka dari "Lihat homecell di ECC" (sudah tergabung di homecell lain): hanya melihat.
  const browseOnly = browseParam === '1';
  const forId = typeof forParam === 'string' && forParam ? forParam : null;
  const forName = forId && typeof forNameParam === 'string' ? forNameParam : null;
  const showToast = useToast((s) => s.show);

  const q = useHomecellPublic(id, forId);
  const hc = q.data;
  const materiQ = useHomecellMateri(id, !forId && (hc?.myStatus === 'MEMBER' || hc?.myStatus === 'LEADER'));
  const joinMut = useRequestJoinHomecell();
  const cancelMut = useCancelJoinHomecell();
  const lokasiMut = useSetHomecellLokasi();
  const [pesan, setPesan] = useState('');
  const [lokasiOpen, setLokasiOpen] = useState(false);
  const [lokasiInput, setLokasiInput] = useState('');
  // Modal lokasi naik di atas keyboard (Android edge-to-edge tidak mengecilkan jendela).
  const kbH = useKeyboardHeight();
  const scrollRef = useRef<ScrollView>(null);
  const joinCardY = useRef(0);

  const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : t('error.generic'));
  const fmtDate = (d: string) =>
    new Date(d.slice(0, 10) + 'T00:00:00').toLocaleDateString(i18n.language === 'en' ? 'en-US' : 'id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });

  function openMaps() {
    if (!hc) return;
    // Utamakan link Google Maps asli (titik tempat), koordinat hanya cadangan.
    const link = hc.mapsUrl?.trim();
    const url =
      link && /^https?:\/\//i.test(link)
        ? link
        : hc.latitude != null && hc.longitude != null
          ? `https://www.google.com/maps/search/?api=1&query=${hc.latitude},${hc.longitude}`
          : link
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(link)}`
            : null;
    if (url) Linking.openURL(url).catch(() => {});
  }

  function chatLeader() {
    const no = hc?.picJemaat?.noHp?.replace(/\D/g, '');
    if (no) Linking.openURL(`https://wa.me/${no}`).catch(() => {});
  }

  function join() {
    if (!hc) return;
    appAlert(
      t('hcj.join_btn'),
      forName ? t('hcj.join_confirm_for', { name: hc.nama, person: forName }) : t('hcj.join_confirm', { name: hc.nama }),
      [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('hcj.join_btn'),
        onPress: () =>
          joinMut.mutate(
            { homecellId: hc.id, pesan: pesan.trim() || undefined, forJemaatId: forId },
            {
              onSuccess: () => {
                setPesan('');
                showToast(forName ? t('family_tabs.join_sent_for', { name: forName }) : t('hcj.join_sent'), 'success');
              },
              onError: (e) => showToast(errMsg(e), 'error'),
            },
          ),
      },
    ]);
  }

  function cancel() {
    if (!hc) return;
    appAlert(
      t('hcj.cancel_request'),
      forName
        ? t('family_tabs.cancel_confirm_for', { name: forName, homecell: hc.nama })
        : t('hcj.cancel_confirm', { name: hc.nama }),
      [
      { text: t('common.back'), style: 'cancel' },
      {
        text: t('hcj.cancel_request'),
        style: 'destructive',
        onPress: () =>
          cancelMut.mutate({ homecellId: hc.id, forJemaatId: forId }, {
            onSuccess: () => showToast(t('hcj.cancelled'), 'success'),
            onError: (e) => showToast(errMsg(e), 'error'),
          }),
      },
    ]);
  }

  function saveLokasi(value: string | null) {
    if (!hc) return;
    lokasiMut.mutate(
      { homecellId: hc.id, mapsUrl: value },
      {
        onSuccess: () => {
          setLokasiOpen(false);
          showToast(value ? t('hcj.location_saved') : t('hcj.location_removed'), 'success');
        },
        onError: (e) => showToast(errMsg(e), 'error'),
      },
    );
  }

  const jadwal = hc ? jadwalLabel(hc) : null;
  const hasMap = !!hc && (hc.hasLocation || !!hc.mapsUrl);

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2 flex-row items-center">
          <Pressable onPress={() => goBack(router)} className="w-10 h-10 items-center justify-center">
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          <Text className="flex-1 text-base font-bold text-neutral-900" numberOfLines={1}>
            {hc?.nama ?? t('hcj.title')}
          </Text>
        </View>
      </SafeAreaView>

      {q.isPending ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#F97316" />
        </View>
      ) : !hc ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-sm text-neutral-500 text-center">{t('homecell.detail_not_found')}</Text>
        </View>
      ) : (
        <KeyboardSafeView className="flex-1">
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, gap: 16 }}
        >
          {/* Info utama */}
          <View className="bg-card rounded-2xl p-5 border border-neutral-100">
            <Text className="text-xl font-bold text-neutral-900">{hc.nama}</Text>
            <LastAttendanceText variant="homecell" date={hc.lastMeetingAt} daysAgo={hc.lastMeetingDaysAgo} />
            <Text className="text-xs text-neutral-500 mt-0.5">
              {hc.area.nama} · {hc.area.cabang.nama}
            </Text>
            <SegmenBadges kategori={hc.kategori} usiaMin={hc.usiaMin} usiaMax={hc.usiaMax} />
            {hc.deskripsi ? <Text className="text-sm text-neutral-700 mt-3">{hc.deskripsi}</Text> : null}

            <View className="mt-4 gap-2.5">
              {jadwal ? (
                <InfoRow icon={<Clock size={15} color={nc('#737373')} />} label={t('hcj.schedule_label')} value={jadwal} />
              ) : null}
              {hc.alamat ? (
                <InfoRow icon={<MapPin size={15} color={nc('#737373')} />} label={t('hcj.address_label')} value={hc.alamat} />
              ) : null}
              <InfoRow
                icon={<Users size={15} color={nc('#737373')} />}
                label={t('homecell.members_count')}
                value={t('hcj.members', { count: hc.memberCount })}
              />
            </View>

            {hasMap ? (
              <Pressable
                onPress={openMaps}
                {...gx('mt-4 flex-row items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-500')}
              >
                <Navigation size={15} color="#FFFFFF" />
                <Text className="text-sm font-semibold text-white">{t('hcj.open_maps')}</Text>
              </Pressable>
            ) : null}
          </View>

          {/* Pemimpin */}
          {hc.picJemaat ? (
            <View className="bg-card rounded-2xl p-4 border border-neutral-100 flex-row items-center gap-3">
              <Avatar name={hc.picJemaat.namaLengkap} fotoUrl={hc.picJemaat.fotoUrl} size={44} />
              <View className="flex-1 min-w-0">
                <Text className="text-xs text-neutral-500">{t('homecell.pic_role_label')}</Text>
                <Text className="text-sm font-bold text-neutral-900" numberOfLines={1}>
                  {hc.picJemaat.namaLengkap}
                </Text>
              </View>
              {hc.picJemaat.noHp && hc.myStatus === 'MEMBER' ? (
                <Pressable
                  onPress={chatLeader}
                  className="flex-row items-center gap-1 px-3 h-8 rounded-full bg-card border-[1.5px] border-green-700"
                  accessibilityLabel="WhatsApp"
                >
                  <Phone size={13} color="#15803D" />
                  <Text className="text-[11.5px] font-extrabold text-green-700">WhatsApp</Text>
                  <ExternalLink size={11} color="#15803D" />
                </Pressable>
              ) : !forName && !hc.myStatus?.match(/MEMBER|LEADER/) ? (
                // Chat (2.5.2): tanya PIC sebelum bergabung tanpa nomor HP PIC terlihat.
                <ChatButton size="sm" jenis="TANYA_PIC" refId={hc.id} label={t('chat.ask_pic')} />
              ) : null}
            </View>
          ) : null}
          {!forName && (hc.myStatus === 'MEMBER' || hc.myStatus === 'LEADER') ? <ChatButton jenis="HOMECELL" refId={hc.id} label={t('chat.open_room')} /> : null}

          {/* Status / aksi */}
          {forName && (hc.myStatus === 'MEMBER' || hc.myStatus === 'LEADER') ? (
            // Dicarikan untuk anggota keluarga yang ternyata sudah tergabung.
            <StatusNote
              icon={<CheckCircle2 size={18} color="#059669" />}
              tone="emerald"
              text={t('family_tabs.member_for', { name: forName })}
            />
          ) : forName && hc.myStatus === 'PENDING' ? (
            <View className="gap-2">
              <StatusNote
                icon={<Hourglass size={18} color={nc('#B45309')} />}
                tone="amber"
                text={t('family_tabs.waiting_for', { name: forName })}
              />
              <Button label={t('hcj.cancel_request')} variant="danger" loading={cancelMut.isPending} onPress={cancel} />
            </View>
          ) : hc.myStatus === 'MEMBER' && hc.isAsisten ? (
            // Asisten (2.4.7): buka halaman kelola terbatas (jadwal, absen, tamu, konten).
            <View className="bg-card rounded-2xl p-4 border border-neutral-100 gap-3">
              <StatusNote icon={<ShieldCheck size={18} color="#6D28D9" />} tone="brand" text={t('hcj.you_are_asisten')} />
              <Button label={t('hcj.manage')} variant="ghost" onPress={() => router.push(`/homecell/${hc.id}`)} />
            </View>
          ) : hc.myStatus === 'MEMBER' ? (
            <StatusNote icon={<CheckCircle2 size={18} color="#059669" />} tone="emerald" text={t('hcj.you_are_member')} />
          ) : hc.myStatus === 'LEADER' ? (
            <View className="bg-card rounded-2xl p-4 border border-neutral-100 gap-3">
              <StatusNote icon={<CheckCircle2 size={18} color="#EA580C" />} tone="brand" text={t('hcj.you_are_leader')} />
              <Text className="text-xs text-neutral-500">
                {hc.hasLocation ? t('hcj.location_set') : t('hcj.location_not_set')}
              </Text>
              <Button
                label={t('hcj.set_location')}
                variant="secondary"
                leftIcon={<Settings2 size={16} color="#EA580C" />}
                onPress={() => {
                  setLokasiInput(hc.mapsUrl ?? '');
                  setLokasiOpen(true);
                }}
              />
              <Button label={t('hcj.manage')} variant="ghost" onPress={() => router.push(`/homecell/${hc.id}`)} />
            </View>
          ) : browseOnly && !forName && hc.myStatus !== 'PENDING' ? (
            // Sudah tergabung di homecell lain — hanya melihat (bergabung ke homecell kedua ditolak server).
            <StatusNote icon={<Info size={18} color={nc('#525252')} />} tone="neutral" text={t('hcj.explore_view_note')} />
          ) : hc.myStatus === 'PENDING' ? (
            <View className="gap-2">
              <StatusNote icon={<Hourglass size={18} color={nc('#B45309')} />} tone="amber" text={t('hcj.waiting')} />
              <Button label={t('hcj.cancel_request')} variant="danger" loading={cancelMut.isPending} onPress={cancel} />
            </View>
          ) : (
            <View
              className="bg-card rounded-2xl p-4 border border-neutral-100 gap-3"
              onLayout={(e) => {
                joinCardY.current = e.nativeEvent.layout.y;
              }}
            >
              {forName ? (
                <Text className="text-xs font-semibold text-brand-600">{t('family_tabs.joining_for', { name: forName })}</Text>
              ) : null}
              <Text className="text-sm font-semibold text-neutral-800">{t('hcj.join_message_label')}</Text>
              <TextInput
                value={pesan}
                onChangeText={setPesan}
                // Keyboard muncul → gulir supaya kolom pesan & tombol Minta bergabung terlihat.
                onFocus={() => setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, joinCardY.current - 12), animated: true }), 300)}
                placeholder={t('hcj.join_message_placeholder')}
                placeholderTextColor={nc('#A3A3A3')}
                multiline
                maxLength={500}
                className="bg-neutral-50 rounded-xl px-3 py-3 text-sm text-neutral-900 border border-neutral-200"
                style={{ minHeight: 70, textAlignVertical: 'top' }}
              />
              <Button label={t('hcj.join_btn')} loading={joinMut.isPending} onPress={join} />
            </View>
          )}

          {/* Pertemuan berikutnya */}
          <View className="bg-card rounded-2xl p-4 border border-neutral-100">
            <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-3">
              {t('hcj.upcoming_section')}
            </Text>
            {hc.upcomingSchedules.length === 0 ? (
              <Text className="text-sm text-neutral-500">{t('hcj.upcoming_empty')}</Text>
            ) : (
              <View className="gap-3">
                {hc.upcomingSchedules.map((s) => (
                  <View key={s.id} className="flex-row gap-3">
                    <View {...gx('w-8 h-8 rounded-lg bg-brand-500 items-center justify-center')}>
                      <CalendarDays size={15} color="#FFFFFF" />
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-semibold text-neutral-900">
                        {fmtDate(s.tanggal)}
                        {s.jamMulai ? ` · ${jamRange(s.jamMulai, s.jamSelesai)}` : ''}
                      </Text>
                      <Text className="text-xs text-neutral-500 mt-0.5">{s.lokasi}</Text>
                      {s.catatan ? <Text className="text-xs text-neutral-500 mt-0.5">{s.catatan}</Text> : null}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Materi pertemuan (anggota / pemimpin) */}
          {hc.myStatus === 'MEMBER' || hc.myStatus === 'LEADER' ? (
            <View className="bg-card rounded-2xl p-4 border border-neutral-100">
              <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-3">
                {t('hcj.materi_section')}
              </Text>
              {materiQ.isPending ? (
                <ActivityIndicator color="#F97316" />
              ) : (materiQ.data?.upcoming.length ?? 0) + (materiQ.data?.past.length ?? 0) === 0 ? (
                <Text className="text-sm text-neutral-500">{t('hcj.materi_none_all')}</Text>
              ) : (
                <View className="gap-4">
                  {[...(materiQ.data?.upcoming ?? []), ...(materiQ.data?.past ?? [])].map((sc) => (
                    <View key={sc.id}>
                      <Text className="text-xs font-semibold text-neutral-700 mb-2">
                        {fmtDate(sc.tanggal)}
                        {sc.jamMulai ? ` · ${jamRange(sc.jamMulai, sc.jamSelesai)}` : ''} · {sc.lokasi}
                      </Text>
                      <MaterialList files={sc.files} />
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null}

          {/* Pengumuman & voting homecell (anggota / pemimpin) */}
          {hc.myStatus === 'MEMBER' || hc.myStatus === 'LEADER' ? (
            <HomecellBoardSection
              homecellId={hc.id}
              canManage={hc.myStatus === 'LEADER' || !!hc.isAsisten}
              className=""
            />
          ) : null}

          {/* Anggota (hanya untuk anggota / pemimpin) */}
          {hc.members.length > 0 ? (
            <View className="bg-card rounded-2xl p-4 border border-neutral-100">
              <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-3">
                {t('hcj.members_section', { count: hc.members.length })}
              </Text>
              <View className="gap-2.5">
                {hc.members.map((m) => (
                  <View key={m.id} className="flex-row items-center gap-3">
                    <Avatar name={m.namaLengkap} fotoUrl={m.fotoUrl} size={32} />
                    <View className="flex-1 min-w-0">
                      <Text className="text-sm text-neutral-800" numberOfLines={1}>
                        {m.namaLengkap}
                      </Text>
                      <LastAttendanceText date={m.lastAttendedAt} daysAgo={m.lastAttendedDaysAgo} />
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </ScrollView>
        </KeyboardSafeView>
      )}

      {/* Modal atur lokasi (pemimpin) */}
      <Modal visible={lokasiOpen} transparent animationType="fade" onRequestClose={() => setLokasiOpen(false)}>
        <View className="flex-1 bg-black/40 items-center justify-center px-6" style={{ paddingBottom: kbH }}>
          <View className="bg-card rounded-2xl p-5 w-full" style={{ maxWidth: 420 }}>
            <Text className="text-base font-bold text-neutral-900">{t('hcj.location_title')}</Text>
            <Text className="text-xs text-neutral-500 mt-1 mb-3">{t('hcj.location_help')}</Text>
            <TextInput
              value={lokasiInput}
              onChangeText={setLokasiInput}
              placeholder={t('hcj.location_placeholder')}
              placeholderTextColor={nc('#A3A3A3')}
              keyboardType="url"
              autoCapitalize="none"
              autoCorrect={false}
              className="bg-neutral-50 rounded-xl px-3 py-3 text-sm text-neutral-900 border border-neutral-200"
            />
            <View className="gap-2 mt-4">
              <Button
                label={t('common.save')}
                loading={lokasiMut.isPending}
                disabled={!lokasiInput.trim()}
                onPress={() => saveLokasi(lokasiInput.trim())}
              />
              {hc?.hasLocation ? (
                <Button label={t('hcj.location_remove')} variant="ghost" onPress={() => saveLokasi(null)} />
              ) : null}
              <Button label={t('common.cancel')} variant="secondary" onPress={() => setLokasiOpen(false)} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function whiteIcon(icon: React.ReactNode) {
  return isValidElement(icon) ? cloneElement(icon as React.ReactElement<{ color?: string }>, { color: '#FFFFFF' }) : icon;
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <View className="flex-row gap-3">
      {/* 2.5.2: ikon di kotak gradien oranye, ikon putih */}
      <View {...gx('w-8 h-8 rounded-lg bg-brand-500 items-center justify-center')}>{whiteIcon(icon)}</View>
      <View className="flex-1">
        <Text className="text-[11px] text-neutral-500">{label}</Text>
        <Text className="text-sm text-neutral-800">{value}</Text>
      </View>
    </View>
  );
}

function StatusNote({
  icon,
  text,
  tone,
}: {
  icon: React.ReactNode;
  text: string;
  tone: 'emerald' | 'amber' | 'brand' | 'neutral';
}) {
  const bg = { emerald: 'bg-emerald-50', amber: 'bg-amber-50', brand: 'bg-brand-50', neutral: 'bg-neutral-100' }[tone];
  const solid = { emerald: 'bg-emerald-500', amber: 'bg-amber-500', brand: 'bg-brand-500', neutral: 'bg-neutral-500' }[tone];
  const fg = { emerald: 'text-emerald-800', amber: 'text-amber-900', brand: 'text-brand-800', neutral: 'text-neutral-700' }[tone];
  return (
    <View className={`rounded-2xl p-4 flex-row items-center gap-3 ${bg}`}>
      <View {...gx(`w-9 h-9 rounded-xl ${solid} items-center justify-center`)}>{whiteIcon(icon)}</View>
      <Text className={`flex-1 text-sm font-semibold ${fg}`}>{text}</Text>
    </View>
  );
}
