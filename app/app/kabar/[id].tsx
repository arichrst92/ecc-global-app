/**
 * Detail kabar (2.5.2), menyesuaikan peran:
 * - PELAPOR: status, linimasa tindak lanjut, jumlah yang mendoakan, tutup kabar.
 * - Pemimpin (pastor zona / PIC zona / pemimpin homecell / diteruskan admin):
 *   tandai sudah didoakan / dikunjungi + catatan untuk keluarga, WhatsApp pelapor, tutup.
 * - ANGGOTA homecell: keterangan + "Saya mendoakan" (tanpa lokasi / linimasa / nomor).
 */
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, Hand, Home, Lock, MapPin, MessageCircle } from 'lucide-react-native';

import { TextInput } from '@/components/ui/ThemedTextInput';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { useToast } from '@/components/ui/Toast';
import { appAlert } from '@/components/ui/AppDialog';
import { JenisTile, KABAR_KEY, StatusBadge, fmtTgl } from '@/components/kabar/KabarBits';
import { doaKabar, getKabar, tindakKabar, tutupKabar, type KabarDetail } from '@/api/kabar';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

const LEADER = new Set(['PASTOR', 'PIC_ZONA', 'PEMIMPIN', 'DITERUSKAN']);

export default function KabarDetailScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: [...KABAR_KEY, 'detail', id], queryFn: () => getKabar(String(id)), enabled: !!id });
  const [catatan, setCatatan] = useState('');

  const onDone = (d: KabarDetail, msg?: string) => {
    qc.setQueryData([...KABAR_KEY, 'detail', id], d);
    qc.invalidateQueries({ queryKey: [...KABAR_KEY, 'list'] });
    setCatatan('');
    if (msg) showToast(msg, 'success');
  };
  const onErr = (e: unknown) => showToast(e instanceof ApiError ? e.message : t('error.generic'), 'error');
  const tindak = useMutation({
    mutationFn: (aksi: 'DIDOAKAN' | 'DIKUNJUNGI' | 'CATATAN') => tindakKabar(String(id), aksi, catatan.trim() || null),
    onSuccess: (d) => onDone(d, t('kabar.followup_saved')),
    onError: onErr,
  });
  const doa = useMutation({ mutationFn: () => doaKabar(String(id)), onSuccess: (d) => onDone(d), onError: onErr });
  const tutup = useMutation({ mutationFn: () => tutupKabar(String(id), catatan.trim() || null), onSuccess: (d) => onDone(d, t('kabar.closed_toast')), onError: onErr });

  const askTutup = () =>
    appAlert(t('kabar.close_title'), t('kabar.close_body'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('kabar.close_btn'), onPress: () => tutup.mutate() },
    ]);

  const d = q.data;
  const leader = !!d && LEADER.has(d.peranSaya);
  const isPelapor = d?.peranSaya === 'PELAPOR';
  const busy = tindak.isPending || tutup.isPending;

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2 flex-row items-center gap-2">
          <Pressable onPress={() => goBack(router)} className="w-10 h-10 items-center justify-center">
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          <View className="flex-1 min-w-0">
            <Text className="text-base font-bold text-neutral-900" numberOfLines={1}>
              {isPelapor ? t('kabar.mine') : leader ? t('kabar.title_leader') : t('kabar.hc_section')}
            </Text>
            {d && !isPelapor ? (
              <Text className="text-xs text-neutral-500" numberOfLines={1}>
                {d.homecell ? `${d.homecell.nama} · ${d.homecell.zona}` : d.cabang ?? ''}
              </Text>
            ) : null}
          </View>
        </View>
      </SafeAreaView>
      {q.isPending ? (
        <View className="items-center py-16">
          <ActivityIndicator color="#F97316" />
        </View>
      ) : !d ? (
        <View className="items-center py-16 px-8">
          <Text className="text-sm text-neutral-600 text-center">{q.error instanceof ApiError ? q.error.message : t('error.generic')}</Text>
        </View>
      ) : (
        <KeyboardSafeView className="flex-1">
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, gap: 12 }} keyboardShouldPersistTaps="handled">
            {/* Kepala: siapa & jenis */}
            <View className="bg-card rounded-[20px] border border-brand-200 p-3.5">
              {!isPelapor && d.pelapor ? (
                <View className="flex-row items-center gap-3 mb-3">
                  <Avatar name={d.pelapor.nama} fotoUrl={d.pelapor.fotoUrl} size={40} />
                  <View className="flex-1 min-w-0">
                    <Text className="text-sm font-bold text-neutral-900" numberOfLines={2}>
                      {leader ? d.pelapor.nama : t('kabar.family_of', { name: d.pelapor.nama })}
                    </Text>
                    {d.untuk ? (
                      <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                        {t('kabar.for_name', { name: d.untuk.nama })}
                        {d.untuk.relasi ? ` (${d.untuk.relasi})` : ''}
                      </Text>
                    ) : null}
                  </View>
                  <StatusBadge status={d.status} />
                </View>
              ) : null}
              <View className="flex-row items-center gap-2.5">
                <JenisTile jenis={d.jenis} size={36} />
                <View className="flex-1 min-w-0">
                  <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                    {isPelapor && d.untuk ? `${d.jenisLabel} · ${d.untuk.nama}` : d.jenisLabel}
                  </Text>
                  <Text className="text-[11px] text-neutral-500">{t('kabar.since', { date: fmtTgl(d.sejak, i18n.language) })}</Text>
                </View>
                {isPelapor ? <StatusBadge status={d.status} /> : null}
              </View>
              <Text className="text-sm text-neutral-800 leading-5 mt-3">{d.keterangan}</Text>
              {d.bersediaDikunjungi && d.lokasi ? (
                <View className="flex-row items-start gap-1.5 mt-2.5">
                  <MapPin size={14} color="#EA580C" />
                  <Text className="flex-1 text-xs text-neutral-700">{t('kabar.visit_ok', { lokasi: d.lokasi })}</Text>
                </View>
              ) : null}
            </View>

            {/* Doa */}
            <View className="bg-card rounded-2xl border border-neutral-100 p-3 flex-row items-center gap-3">
              <View className="flex-1 min-w-0">
                <Text className="text-[13px] font-bold text-neutral-900">{d.doa.jumlah ? t('kabar.n_praying', { count: d.doa.jumlah }) : t('kabar.be_first')}</Text>
                {d.doa.contoh.length ? (
                  <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                    {d.doa.contoh.filter(Boolean).join(', ')}
                  </Text>
                ) : null}
              </View>
              {d.bisa.doa ? (
                <Pressable
                  onPress={() => doa.mutate()}
                  disabled={doa.isPending}
                  {...gx(`h-9 px-3 rounded-xl flex-row items-center gap-1.5 ${d.doa.saya ? 'bg-brand-50 border border-brand-200' : 'bg-brand-500'}`, { flexShrink: 0 })}
                >
                  {d.doa.saya ? <Check size={14} color="#C2410C" /> : <Hand size={14} color="#fff" />}
                  <Text className={`text-xs font-extrabold ${d.doa.saya ? 'text-brand-700' : 'text-white'}`}>{d.doa.saya ? t('kabar.prayed') : t('kabar.i_pray')}</Text>
                </Pressable>
              ) : null}
            </View>

            {/* Pemimpin: tindak lanjut */}
            {leader && d.bisa.tindak ? (
              <View className="bg-card rounded-2xl border border-neutral-100 p-3 gap-2.5">
                <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider">{t('kabar.followup')}</Text>
                <View className="flex-row gap-2">
                  <Pressable disabled={busy} onPress={() => tindak.mutate('DIDOAKAN')} className="flex-1 h-11 rounded-xl bg-brand-50 border border-brand-200 flex-row items-center justify-center gap-1.5">
                    <Hand size={15} color="#C2410C" />
                    <Text className="text-xs font-extrabold text-brand-700" numberOfLines={1}>
                      {t('kabar.mark_prayed')}
                    </Text>
                  </Pressable>
                  <Pressable disabled={busy} onPress={() => tindak.mutate('DIKUNJUNGI')} {...gx('flex-1 h-11 rounded-xl bg-brand-500 flex-row items-center justify-center gap-1.5')}>
                    <Home size={15} color="#fff" />
                    <Text className="text-xs font-extrabold text-white" numberOfLines={1}>
                      {t('kabar.mark_visited')}
                    </Text>
                  </Pressable>
                </View>
                <TextInput
                  value={catatan}
                  onChangeText={setCatatan}
                  multiline
                  maxLength={1000}
                  placeholder={t('kabar.note_ph')}
                  placeholderTextColor={nc('#A3A3A3')}
                  className="bg-neutral-50 rounded-xl px-3 py-2.5 text-sm text-neutral-900 border border-neutral-200"
                  style={{ minHeight: 70, textAlignVertical: 'top' }}
                />
                {catatan.trim() ? <Button label={t('kabar.send_note')} variant="secondary" loading={tindak.isPending} onPress={() => tindak.mutate('CATATAN')} fullWidth /> : null}
                {d.waNumber && d.pelapor ? (
                  <Pressable onPress={() => Linking.openURL(`https://wa.me/${d.waNumber}`).catch(() => {})} {...gx('h-11 rounded-xl bg-emerald-600 flex-row items-center justify-center gap-1.5')}>
                    <MessageCircle size={15} color="#fff" />
                    <Text className="text-xs font-extrabold text-white" numberOfLines={1}>
                      {t('kabar.wa', { name: d.pelapor.nama.split(' ')[0] })}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {/* Linimasa (pelapor & pemimpin) */}
            {isPelapor || leader ? (
              <View className="bg-card rounded-2xl border border-neutral-100 p-3">
                <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">{t('kabar.timeline')}</Text>
                <TimelineItem title={t('kabar.tl_sent')} sub={`${fmtTgl(d.createdAt, i18n.language, true)} · ${t('kabar.tl_sent_to', { n: d.penerima.length, m: d.anggotaDiberitahu })}`} />
                {d.timeline.map((x) => (
                  <TimelineItem key={x.id} title={`${t(`kabar.tl_${x.jenis}`)}${x.oleh ? ` · ${x.oleh}` : ''}`} sub={fmtTgl(x.at, i18n.language, true)} note={x.isi} />
                ))}
                {leader && d.penerima.length ? (
                  <Text className="text-[11px] text-neutral-500 mt-1" numberOfLines={3}>
                    {t('kabar.other_recipients')}: {d.penerima.map((p) => p.nama.split(' ').slice(0, 2).join(' ')).join(' · ')}
                    {d.anggotaDiberitahu ? ` · ${t('kabar.members_n', { count: d.anggotaDiberitahu })}` : ''}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {/* Tutup */}
            {d.bisa.tutup ? (
              <View className="gap-1.5">
                {isPelapor ? <Text className="text-[11px] text-neutral-500 text-center">{t('kabar.close_hint')}</Text> : null}
                <Button label={t('kabar.close_btn')} variant="secondary" loading={tutup.isPending} disabled={busy} onPress={askTutup} fullWidth />
              </View>
            ) : null}

            <View className="flex-row items-start gap-2 px-1">
              <Lock size={13} color={nc('#737373')} />
              <Text className="flex-1 text-[11px] text-neutral-500 leading-4">{t('kabar.privacy_note')}</Text>
            </View>
          </ScrollView>
        </KeyboardSafeView>
      )}
    </View>
  );
}

function TimelineItem({ title, sub, note }: { title: string; sub: string; note?: string | null }) {
  return (
    <View className="flex-row gap-2.5 pb-3">
      <View className="items-center pt-1">
        <View {...gx('w-2.5 h-2.5 rounded-full bg-brand-500')} />
        <View className="w-px flex-1 bg-neutral-200 mt-1" />
      </View>
      <View className="flex-1 min-w-0">
        <Text className="text-[13px] font-semibold text-neutral-900" numberOfLines={2}>
          {title}
        </Text>
        <Text className="text-[11px] text-neutral-500">{sub}</Text>
        {note ? <Text className="text-xs text-neutral-700 mt-1 bg-neutral-50 rounded-lg px-2.5 py-1.5 leading-5">{note}</Text> : null}
      </View>
    </View>
  );
}
