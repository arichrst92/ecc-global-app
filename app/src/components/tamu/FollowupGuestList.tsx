/**
 * Tab "Untuk di-follow-up" (Tamu Saya, 2.5.1) — tamu yang ditugaskan tim ECC
 * (Portal → Tamu → Difollow-up oleh) kepada saya. Per kartu: kontak WhatsApp /
 * telepon, jejak undangan (diajak siapa ke ibadah / event / homecell mana),
 * kehadiran, status & catatan follow-up yang bisa saya perbarui.
 */
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Church, DoorOpen, Home, MessageCircle, NotebookPen, Pencil, Phone, Ticket, UserPlus, X } from 'lucide-react-native';

import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { TextInput } from '@/components/ui/ThemedTextInput';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { SheetNavSpacer } from '@/components/ui/SheetNavSpacer';
import { useToast } from '@/components/ui/Toast';
import { ElsEmptyIcon } from '@/components/ui/ElsEmptyIcon';
import { tamuKategoriLabel } from '@/components/tamu/TamuKategoriPicker';
import { updateFollowupTamu, type FollowupJejak, type FollowupTamu, type TamuStatus } from '@/api/tamu';
import { formatInstantDate } from '@/utils/time';
import { formatDateWithDay } from '@/utils/date';
import { formatPhoneDisplay } from '@/utils/phone';
import { nc } from '@/theme/ThemeRoot';

const STATUS_STYLE: Record<TamuStatus, { bg: string; fg: string }> = {
  DIUNDANG: { bg: 'bg-neutral-100', fg: 'text-neutral-700' },
  TERLIBAT: { bg: 'bg-sky-100', fg: 'text-sky-700' },
  FOLLOWUP: { bg: 'bg-amber-100', fg: 'text-amber-800' },
  TERDAFTAR: { bg: 'bg-emerald-100', fg: 'text-emerald-700' },
  TIDAK_TERGABUNG: { bg: 'bg-rose-100', fg: 'text-rose-700' },
};
const ORDER: TamuStatus[] = ['DIUNDANG', 'TERLIBAT', 'FOLLOWUP', 'TERDAFTAR', 'TIDAK_TERGABUNG'];

const waDigits = (hp: string) => hp.replace(/\D/g, '');

function JejakRow({ j, lang }: { j: FollowupJejak; lang: string }) {
  const { t } = useTranslation();
  const Icon = j.jenis === 'EVENT' ? Ticket : j.jenis === 'HOMECELL' ? Home : j.jenis === 'TAMU_SAYA' ? UserPlus : j.walkIn ? DoorOpen : Church;
  const tanggal =
    j.jenis === 'IBADAH' ? formatDateWithDay(j.tanggal.slice(0, 10), lang) : formatInstantDate(j.tanggal, lang);
  let text: string;
  if (j.jenis === 'TAMU_SAYA') text = t('guests.fu_jejak_tamu_saya', { name: j.oleh ?? '-' });
  else if (j.jenis === 'HOMECELL') text = j.oleh ? t('guests.fu_jejak_homecell', { name: j.oleh, place: j.nama ?? '-' }) : t('guests.fu_jejak_homecell_anon', { place: j.nama ?? '-' });
  else if (j.oleh) text = t('guests.fu_jejak_invited', { name: j.oleh, place: j.nama ?? '-' });
  else text = t(j.walkIn ? 'guests.fu_jejak_walkin' : 'guests.fu_jejak_self', { place: j.nama ?? '-' });
  return (
    <View className="flex-row gap-2 py-1">
      <Icon size={15} color={nc('#737373')} style={{ marginTop: 1 }} />
      <View className="flex-1 min-w-0">
        <Text className="text-xs text-neutral-800">{text}</Text>
        <Text className="text-[11px] text-neutral-500">
          {tanggal}
          {j.cabang ? ` · ${j.cabang}` : ''}
        </Text>
      </View>
    </View>
  );
}

function EditSheet({ guest, onClose }: { guest: FollowupTamu | null; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const [status, setStatus] = useState<TamuStatus | null>(null);
  const [catatan, setCatatan] = useState<string | null>(null);
  const curStatus = status ?? guest?.statusAsli ?? guest?.status ?? 'FOLLOWUP';
  const curCatatan = catatan ?? guest?.catatan ?? '';

  const close = () => {
    setStatus(null);
    setCatatan(null);
    onClose();
  };

  const mut = useMutation({
    mutationFn: () =>
      updateFollowupTamu(guest!.id, {
        ...(status && status !== (guest!.statusAsli ?? guest!.status) ? { status } : {}),
        ...(catatan !== null && catatan !== (guest!.catatan ?? '') ? { catatan: catatan.trim() || null } : {}),
      }),
    onSuccess: () => {
      showToast(t('guests.fu_saved'), 'success');
      void qc.invalidateQueries({ queryKey: ['tamu', 'followup'] });
      void qc.invalidateQueries({ queryKey: ['tamu', 'mine'] });
      close();
    },
    onError: (e) => showToast(e instanceof Error ? e.message : t('error.generic'), 'error'),
  });

  return (
    <Modal visible={!!guest} transparent animationType="slide" onRequestClose={close}>
      <KeyboardSafeView className="flex-1 bg-black/50 justify-end">
        <Pressable className="flex-1" onPress={close} />
        <View className="bg-card rounded-t-3xl p-5" style={{ maxHeight: '90%' }}>
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            <View className="flex-row items-center justify-between">
              <Text className="text-lg font-bold text-neutral-900 flex-1" numberOfLines={1}>
                {t('guests.fu_edit_title', { name: guest?.namaLengkap ?? '' })}
              </Text>
              <Pressable onPress={close} hitSlop={10}>
                <X size={18} color={nc('#737373')} />
              </Pressable>
            </View>
            <Text className="text-sm font-semibold text-neutral-800">{t('guests.fu_status')}</Text>
            <View className="gap-2">
              {ORDER.map((s) => {
                const on = curStatus === s;
                return (
                  <Pressable
                    key={s}
                    onPress={() => setStatus(s)}
                    className={`flex-row items-center gap-3 rounded-xl border px-3 py-2.5 ${on ? 'border-brand-500 bg-brand-50' : 'border-neutral-200'}`}
                  >
                    <View className={`w-4 h-4 rounded-full border-2 items-center justify-center ${on ? 'border-brand-500' : 'border-neutral-300'}`}>
                      {on ? <View className="w-2 h-2 rounded-full bg-brand-500" /> : null}
                    </View>
                    <View className={`px-2 py-0.5 rounded-full ${STATUS_STYLE[s].bg}`}>
                      <Text className={`text-[11px] font-bold ${STATUS_STYLE[s].fg}`}>{t(`guests.status_${s}`)}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <Text className="text-sm font-semibold text-neutral-800">{t('guests.fu_catatan')}</Text>
            <TextInput
              value={curCatatan}
              onChangeText={setCatatan}
              placeholder={t('guests.fu_catatan_ph')}
              placeholderTextColor={nc('#A3A3A3')}
              maxLength={2000}
              multiline
              className="bg-neutral-50 rounded-xl px-3 py-3 text-sm text-neutral-900 border border-neutral-200"
              style={{ minHeight: 88, textAlignVertical: 'top' }}
            />
            <Text className="text-[11px] text-neutral-500 leading-4">{t('guests.fu_catatan_hint')}</Text>
            <Button label={t('common.save')} loading={mut.isPending} onPress={() => mut.mutate()} />
          </ScrollView>
          <SheetNavSpacer />
        </View>
      </KeyboardSafeView>
    </Modal>
  );
}

export function FollowupGuestList({ rows, loading }: { rows: FollowupTamu[]; loading: boolean }) {
  const { t, i18n } = useTranslation();
  const showToast = useToast((s) => s.show);
  const [editing, setEditing] = useState<FollowupTamu | null>(null);
  // HP layar kecil (≤ 360dp): tombol Perbarui hanya ikon supaya "Chat WhatsApp" tidak terpotong.
  const compact = useWindowDimensions().width <= 360;

  const open = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      showToast(t('guests.fu_open_failed'), 'error');
    }
  };

  if (loading) {
    return (
      <View className="py-16 items-center">
        <ActivityIndicator color="#F97316" />
      </View>
    );
  }
  if (rows.length === 0) {
    return (
      <View className="py-16 items-center px-6">
        <ElsEmptyIcon size={64} className="mb-3" />
        <Text className="text-sm font-bold text-neutral-900 text-center mb-1">{t('guests.fu_empty_title')}</Text>
        <Text className="text-xs text-neutral-500 text-center">{t('guests.fu_empty_body')}</Text>
      </View>
    );
  }

  return (
    <>
      <Text className="text-xs text-neutral-500 mb-3 leading-5">{t('guests.fu_intro')}</Text>
      <View className="gap-2">
        {rows.map((g) => {
          const st = g.statusAsli ?? g.status;
          return (
            <View key={g.id} className="bg-card rounded-2xl border border-neutral-100 p-4">
              <View className="flex-row gap-3">
                <Avatar size={40} name={g.namaLengkap} />
                <View className="flex-1 min-w-0">
                  <Text className="text-sm font-bold text-neutral-900">{g.namaLengkap}</Text>
                  {g.noHp ? <Text className="text-xs text-neutral-600 mt-0.5">{formatPhoneDisplay(g.noHp)}</Text> : null}
                  <View className="flex-row flex-wrap gap-1.5 mt-2">
                    <View className={`px-2 py-0.5 rounded-full ${(STATUS_STYLE[st] ?? STATUS_STYLE.DIUNDANG).bg}`}>
                      <Text className={`text-[11px] font-bold ${(STATUS_STYLE[st] ?? STATUS_STYLE.DIUNDANG).fg}`}>{t(`guests.status_${st}`)}</Text>
                    </View>
                    {g.isTamu ? (
                      <View className="px-2 py-0.5 rounded-full bg-neutral-100">
                        <Text className="text-[11px] font-semibold text-neutral-600">{tamuKategoriLabel(t, g.tamuKategori)}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>

              {g.jejak.length > 0 ? (
                <View className="mt-3 rounded-xl bg-neutral-50 px-3 py-2">
                  <Text className="text-[11px] text-neutral-500 mb-0.5">{t('guests.fu_jejak_title')}</Text>
                  {g.jejak.map((j, i) => (
                    <JejakRow key={`${j.jenis}-${i}`} j={j} lang={i18n.language} />
                  ))}
                </View>
              ) : null}

              {g.catatan ? (
                <View className="mt-2 flex-row gap-2 rounded-xl border border-amber-100 bg-amber-50 px-3 py-2">
                  <NotebookPen size={14} color={nc('#B45309')} style={{ marginTop: 2 }} />
                  <Text className="flex-1 text-xs text-amber-900">{g.catatan}</Text>
                </View>
              ) : null}

              <View className="flex-row justify-between mt-2">
                <Text className="text-[11px] text-neutral-500">
                  {t('guests.fu_attended', { count: g.kehadiran, hc: g.kehadiranHomecell })}
                </Text>
                {g.followupSejak ? (
                  <Text className="text-[11px] text-neutral-500">
                    {t('guests.fu_assigned_on', { date: formatInstantDate(g.followupSejak, i18n.language) })}
                  </Text>
                ) : null}
              </View>

              <View className="flex-row gap-2 mt-3">
                {g.noHp ? (
                  <Pressable
                    onPress={() => open(`https://wa.me/${waDigits(g.noHp!)}`)}
                    className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl py-2.5"
                    style={{ backgroundColor: '#16A34A' }}
                    accessibilityLabel={t('guests.fu_wa')}
                  >
                    <MessageCircle size={16} color="#fff" />
                    <Text className="text-sm font-bold text-white flex-shrink" numberOfLines={1}>
                      {t('guests.fu_wa')}
                    </Text>
                  </Pressable>
                ) : (
                  <View className="flex-1 items-center justify-center rounded-xl bg-neutral-100 py-2.5">
                    <Text className="text-xs text-neutral-500">{t('guests.fu_no_phone')}</Text>
                  </View>
                )}
                {g.noHp ? (
                  <Pressable
                    onPress={() => open(`tel:${g.noHp}`)}
                    className="w-11 items-center justify-center rounded-xl border border-neutral-200"
                    accessibilityLabel={t('guests.fu_call')}
                  >
                    <Phone size={16} color={nc('#525252')} />
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => setEditing(g)}
                  className={`flex-row items-center justify-center gap-1.5 rounded-xl border border-neutral-200 ${compact ? 'w-11' : 'px-3'}`}
                  accessibilityLabel={t('guests.fu_update')}
                >
                  <Pencil size={14} color={nc('#525252')} />
                  {compact ? null : <Text className="text-xs font-semibold text-neutral-700">{t('guests.fu_update')}</Text>}
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
      <EditSheet guest={editing} onClose={() => setEditing(null)} />
    </>
  );
}
