/** Catatan Keuangan — pengaturan dompet: nama, anggota & undangan, kategori, keluar / hapus. */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronRight, LogOut, PiggyBank, Repeat, Tags, Target, Trash2 } from 'lucide-react-native';

import { TextInput } from '@/components/ui/ThemedTextInput';
import { Avatar } from '@/components/ui/Avatar';
import { appAlert } from '@/components/ui/AppDialog';
import { useToast } from '@/components/ui/Toast';
import { cancelInvite, deleteDompet, getDompet, inviteToDompet, leaveDompet, updateDompet } from '@/api/keuangan';
import { KeuHeader, PrivacyNote } from '@/components/keuangan/KeuBits';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

export default function DompetSettings() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['keu', 'dompet', id], queryFn: () => getDompet(id), enabled: !!id });
  const d = q.data;
  const [nama, setNama] = useState('');
  useEffect(() => {
    if (d) setNama(d.nama);
  }, [d?.nama]); // eslint-disable-line react-hooks/exhaustive-deps

  const onErr = (e: unknown) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error');
  const refresh = () => void qc.invalidateQueries({ queryKey: ['keu'] });
  const rename = useMutation({ mutationFn: () => updateDompet(id, { nama: nama.trim() }), onSuccess: () => { refresh(); showToast(t('keu.saved'), 'success'); }, onError: onErr });
  const invite = useMutation({ mutationFn: (jid: string) => inviteToDompet(id, jid), onSuccess: () => { refresh(); showToast(t('keu.invite_sent'), 'success'); }, onError: onErr });
  const uninvite = useMutation({ mutationFn: (jid: string) => cancelInvite(id, jid), onSuccess: refresh, onError: onErr });
  const leave = useMutation({
    mutationFn: () => leaveDompet(id),
    onSuccess: () => {
      refresh();
      router.replace('/keuangan' as never);
    },
    onError: onErr,
  });
  const del = useMutation({
    mutationFn: () => deleteDompet(id),
    onSuccess: () => {
      refresh();
      showToast(t('keu.wallet_deleted'), 'success');
      router.replace('/keuangan' as never);
    },
    onError: onErr,
  });

  if (!d) {
    return (
      <View className="flex-1 bg-neutral-50">
        <KeuHeader title={t('keu.wallet_settings')} onBack={() => goBack(router)} />
        {q.isError ? (
          <Text className="text-sm text-red-600 text-center mt-10 px-6">{q.error instanceof ApiError ? q.error.message : t('error.generic')}</Text>
        ) : (
          <ActivityIndicator color="#F97316" style={{ marginTop: 40 }} />
        )}
      </View>
    );
  }
  const aktif = d.anggota.filter((a) => a.status === 'AKTIF');
  const menunggu = d.anggota.filter((a) => a.status === 'UNDANGAN');

  return (
    <View className="flex-1 bg-neutral-50">
      <KeuHeader title={d.nama} sub={`${d.jenis === 'KELUARGA' ? t('keu.family') : t('keu.personal')} · ${d.mataUang}`} onBack={() => goBack(router)} />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 28, gap: 12 }} keyboardShouldPersistTaps="handled">
        <View className="bg-card border border-neutral-100 rounded-2xl p-3">
          <Text className="text-xs font-extrabold text-neutral-600 mb-1.5">{t('keu.wallet_name')}</Text>
          <View className="flex-row items-center gap-2">
            <TextInput value={nama} onChangeText={setNama} maxLength={60} className="flex-1 bg-neutral-50 border border-neutral-200 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-neutral-900" />
            <Pressable
              onPress={() => rename.mutate()}
              disabled={nama.trim().length < 2 || nama.trim() === d.nama || rename.isPending}
              {...gx(`h-10 px-3.5 rounded-xl items-center justify-center ${nama.trim().length < 2 || nama.trim() === d.nama ? 'bg-neutral-200' : 'bg-brand-500'}`)}
            >
              <Text className={`text-xs font-bold ${nama.trim().length < 2 || nama.trim() === d.nama ? 'text-neutral-500' : 'text-white'}`}>{t('keu.save')}</Text>
            </Pressable>
          </View>
          <Text className="text-[11px] text-neutral-500 mt-1.5">
            {t('keu.currency')}: {d.mataUang}
            {d.bisaUbahMataUang ? '' : ` · ${t('keu.currency_locked')}`}
          </Text>
        </View>

        {[
          { k: 'anggaran', icon: <Target size={17} color="#fff" />, title: t('keu.budget'), sub: t('keu.budget_sub') },
          { k: 'tujuan', icon: <PiggyBank size={17} color="#fff" />, title: t('keu.goals'), sub: t('keu.goals_sub') },
          { k: 'berulang', icon: <Repeat size={17} color="#fff" />, title: t('keu.recurring'), sub: t('keu.recurring_sub') },
        ].map((x) => (
          <Pressable key={x.k} onPress={() => router.push(`/keuangan/${x.k}?dompet=${d.id}` as never)} className="flex-row items-center gap-3 bg-card border border-neutral-100 rounded-2xl p-3">
            <View {...gx('w-9 h-9 rounded-xl bg-brand-500 items-center justify-center')}>{x.icon}</View>
            <View className="flex-1">
              <Text className="text-[13px] font-bold text-neutral-900">{x.title}</Text>
              <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                {x.sub}
              </Text>
            </View>
            <ChevronRight size={16} color={nc('#A3A3A3')} />
          </Pressable>
        ))}

        <Pressable onPress={() => router.push(`/keuangan/kategori?dompet=${d.id}` as never)} className="flex-row items-center gap-3 bg-card border border-neutral-100 rounded-2xl p-3">
          <View {...gx('w-9 h-9 rounded-xl bg-brand-500 items-center justify-center')}>
            <Tags size={17} color="#fff" />
          </View>
          <View className="flex-1">
            <Text className="text-[13px] font-bold text-neutral-900">{t('keu.categories')}</Text>
            <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
              {t('keu.categories_sub', { count: d.kategori.filter((k) => !k.isHidden).length })}
            </Text>
          </View>
          <ChevronRight size={16} color={nc('#A3A3A3')} />
        </Pressable>

        {d.jenis === 'KELUARGA' ? (
          <>
            <View className="bg-card border border-neutral-100 rounded-2xl px-3 py-2">
              <Text className="text-[13px] font-extrabold text-neutral-900 mb-1">{t('keu.members', { count: aktif.length })}</Text>
              {aktif.map((a, i) => (
                <View key={a.jemaatId} className={`flex-row items-center gap-2.5 py-2 ${i ? 'border-t border-neutral-100' : ''}`}>
                  <Avatar name={a.namaLengkap} fotoUrl={a.fotoUrl} size={34} />
                  <View className="flex-1">
                    <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                      {a.namaLengkap}
                      {a.isSaya ? ` (${t('keu.you')})` : ''}
                    </Text>
                    <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                      {[a.relasi, a.isPembuat ? t('keu.creator') : null].filter(Boolean).join(' · ') || t('keu.member')}
                    </Text>
                  </View>
                  <Badge text={t('keu.member')} tone="ok" />
                </View>
              ))}
              {menunggu.map((a) => (
                <View key={a.jemaatId} className="flex-row items-center gap-2.5 py-2 border-t border-neutral-100">
                  <Avatar name={a.namaLengkap} fotoUrl={a.fotoUrl} size={34} />
                  <View className="flex-1">
                    <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                      {a.namaLengkap}
                    </Text>
                    <Pressable onPress={() => uninvite.mutate(a.jemaatId)}>
                      <Text className="text-[11px] font-semibold text-red-600">{t('keu.cancel_invite')}</Text>
                    </Pressable>
                  </View>
                  <Badge text={t('keu.waiting')} tone="wait" />
                </View>
              ))}
            </View>

            <View className="bg-card border border-neutral-100 rounded-2xl px-3 py-2">
              <Text className="text-[13px] font-extrabold text-neutral-900 mb-1">{t('keu.invite_from_family')}</Text>
              {d.kandidat.filter((k) => k.status !== 'UNDANGAN').length === 0 ? (
                <Text className="text-xs text-neutral-500 py-2">{t('keu.no_candidates')}</Text>
              ) : (
                d.kandidat
                  .filter((k) => k.status !== 'UNDANGAN')
                  .map((k, i) => (
                    <View key={k.id} className={`flex-row items-center gap-2.5 py-2 ${i ? 'border-t border-neutral-100' : ''}`} style={k.punyaAkun ? undefined : { opacity: 0.55 }}>
                      <Avatar name={k.namaLengkap} fotoUrl={k.fotoUrl} size={34} />
                      <View className="flex-1">
                        <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                          {k.namaLengkap}
                        </Text>
                        <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                          {[k.relasi, k.punyaAkun ? null : t('keu.no_account')].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      {k.punyaAkun ? (
                        <Pressable onPress={() => invite.mutate(k.id)} disabled={invite.isPending} {...gx('px-3 py-1.5 rounded-full bg-brand-500')}>
                          <Text className="text-[11px] font-extrabold text-white">{t('keu.invite')}</Text>
                        </Pressable>
                      ) : (
                        <Badge text={t('keu.cannot')} tone="off" />
                      )}
                    </View>
                  ))
              )}
              <Text className="text-[10.5px] text-neutral-500 leading-4 mt-1 mb-1">{t('keu.invite_hint')}</Text>
            </View>
          </>
        ) : null}

        <PrivacyNote />

        {d.jenis === 'KELUARGA' && !d.isPembuat ? (
          <Pressable
            onPress={() =>
              appAlert(t('keu.leave_title'), t('keu.leave_body'), [
                { text: t('common.cancel'), style: 'cancel' },
                { text: t('keu.leave'), style: 'destructive', onPress: () => leave.mutate() },
              ])
            }
            className="flex-row items-center justify-center gap-2 h-12 rounded-2xl bg-card border border-red-200"
          >
            <LogOut size={16} color="#DC2626" />
            <Text className="text-[13px] font-bold text-red-600">{t('keu.leave')}</Text>
          </Pressable>
        ) : null}
        {d.bisaHapus ? (
          <Pressable
            onPress={() =>
              appAlert(t('keu.delete_wallet_title'), t('keu.delete_wallet_body', { name: d.nama }), [
                { text: t('common.cancel'), style: 'cancel' },
                { text: t('keu.delete'), style: 'destructive', onPress: () => del.mutate() },
              ])
            }
            className="flex-row items-center justify-center gap-2 h-12 rounded-2xl bg-card border border-red-200"
          >
            <Trash2 size={16} color="#DC2626" />
            <Text className="text-[13px] font-bold text-red-600">{t('keu.delete_wallet')}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Badge({ text, tone }: { text: string; tone: 'ok' | 'wait' | 'off' }) {
  const cls = tone === 'ok' ? 'bg-brand-50 border border-brand-200' : tone === 'wait' ? 'bg-neutral-100' : 'bg-neutral-100';
  const tc = tone === 'ok' ? 'text-brand-700' : tone === 'wait' ? 'text-neutral-600' : 'text-neutral-400';
  return (
    <View className={`px-2 py-0.5 rounded-full ${cls}`} style={{ flexShrink: 0 }}>
      <Text className={`text-[10px] font-extrabold ${tc}`}>{text}</Text>
    </View>
  );
}
