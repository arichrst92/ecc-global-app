/**
 * Kabarkan ke gereja (2.5.2) — 2 langkah:
 *  1. jenis, untuk siapa (saya / anggota keluarga), sejak, keterangan, bersedia dikunjungi + lokasi
 *  2. pratinjau penerima (pastor zona, PIC zona, pemimpin homecell, anggota homecell — bisa dimatikan;
 *     tanpa homecell → admin cabang), persetujuan, kirim.
 */
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, CalendarDays, Check, Lock, MapPin, Users } from 'lucide-react-native';

import { TextInput } from '@/components/ui/ThemedTextInput';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { useToast } from '@/components/ui/Toast';
import { DatePickerModal } from '@/components/ui/DatePickerModal';
import { PillOption } from '@/components/doa/DoaBits';
import { JenisTile, KABAR_KEY, fmtTgl } from '@/components/kabar/KabarBits';
import { ymdOf } from '@/components/keuangan/KeuBits';
import { createKabar, getKabarPenerima, type KabarJenis } from '@/api/kabar';
import { useMyFamily } from '@/hooks/useFamily';
import { useAuthStore } from '@/stores/auth.store';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

const JENIS: KabarJenis[] = ['SAKIT', 'DUKA', 'MELAHIRKAN', 'LAINNYA'];

export default function KabarBaruScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const user = useAuthStore((s) => s.user);
  const fam = useMyFamily();

  const [step, setStep] = useState<1 | 2>(1);
  const [jenis, setJenis] = useState<KabarJenis | null>(null);
  const [untuk, setUntuk] = useState<string | null>(null); // null = saya
  const [sejak, setSejak] = useState(ymdOf(new Date()));
  const [dateOpen, setDateOpen] = useState(false);
  const [ket, setKet] = useState('');
  const [kunjung, setKunjung] = useState(false);
  const [lokasi, setLokasi] = useState('');
  const [infoHc, setInfoHc] = useState(true);
  const [setuju, setSetuju] = useState(false);

  const members = useMemo(
    () => (fam.data ?? []).filter((r) => r.jemaat.id !== user?.id).map((r) => ({ id: r.jemaat.id, nama: r.jemaat.namaLengkap, relasi: r.tipeRelasi?.nama ?? null })),
    [fam.data, user?.id],
  );
  const firstName = (n: string) => n.split(' ')[0] ?? n;

  // Android: tombol kembali di langkah 2 → langkah 1 (isian tidak hilang).
  useEffect(() => {
    if (step !== 2) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep(1);
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const plan = useQuery({ queryKey: [...KABAR_KEY, 'penerima', untuk], queryFn: () => getKabarPenerima(untuk), enabled: step === 2 });

  const mut = useMutation({
    mutationFn: () =>
      createKabar({
        jenis: jenis!,
        untukJemaatId: untuk,
        sejak,
        keterangan: ket.trim(),
        bersediaDikunjungi: kunjung,
        lokasi: kunjung ? lokasi.trim() || null : null,
        infoHomecell: infoHc,
        setuju: true,
      }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: KABAR_KEY });
      showToast(t('kabar.sent'), 'success');
      router.replace(`/kabar/${r.id}` as never);
    },
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.generic'), 'error'),
  });

  const valid1 = !!jenis && ket.trim().length >= 5;
  const p = plan.data;

  return (
    <View className="flex-1 bg-neutral-50">
      <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
        <View className="px-4 py-2 flex-row items-center gap-2">
          <Pressable onPress={() => (step === 2 ? setStep(1) : goBack(router))} className="w-10 h-10 items-center justify-center">
            <ArrowLeft size={20} color={nc('#171717')} />
          </Pressable>
          <View className="flex-1">
            <Text className="text-base font-bold text-neutral-900">{t('kabar.cta_title')}</Text>
            <Text className="text-xs text-neutral-500">{t('kabar.step_of', { n: step })}</Text>
          </View>
        </View>
      </SafeAreaView>
      <KeyboardSafeView className="flex-1">
        {step === 1 ? (
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, gap: 12 }} keyboardShouldPersistTaps="handled">
            <Text className="text-sm font-semibold text-neutral-800">{t('kabar.jenis_label')}</Text>
            <View className="flex-row flex-wrap gap-2">
              {JENIS.map((j) => {
                const on = jenis === j;
                return (
                  <Pressable
                    key={j}
                    onPress={() => setJenis(j)}
                    className={`rounded-2xl p-3 flex-row items-center gap-2.5 border ${on ? 'bg-brand-50 border-brand-400' : 'bg-card border-neutral-200'}`}
                    style={{ width: '48.5%' }}
                  >
                    <JenisTile jenis={j} size={34} />
                    <Text className={`flex-1 text-[13px] font-bold ${on ? 'text-brand-700' : 'text-neutral-800'}`} numberOfLines={2}>
                      {t(`kabar.jenis_${j}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text className="text-sm font-semibold text-neutral-800 mt-1">{t('kabar.untuk_label')}</Text>
            <View className="flex-row flex-wrap gap-2">
              <PillOption label={t('kabar.untuk_me')} on={untuk === null} onPress={() => setUntuk(null)} />
              {members.map((m) => (
                <PillOption key={m.id} label={m.relasi ? `${firstName(m.nama)} · ${m.relasi}` : firstName(m.nama)} on={untuk === m.id} onPress={() => setUntuk(m.id)} />
              ))}
              {fam.isPending ? <ActivityIndicator color="#F97316" /> : null}
            </View>

            <Text className="text-sm font-semibold text-neutral-800 mt-1">{t('kabar.sejak_label')}</Text>
            <Pressable onPress={() => setDateOpen(true)} className="bg-card rounded-xl px-4 h-12 border border-neutral-200 flex-row items-center gap-2">
              <CalendarDays size={16} color="#EA580C" />
              <Text className="flex-1 text-sm text-neutral-900">{fmtTgl(sejak, i18n.language)}</Text>
            </Pressable>

            <Text className="text-sm font-semibold text-neutral-800 mt-1">{t('kabar.ket_label')}</Text>
            <TextInput
              value={ket}
              onChangeText={setKet}
              multiline
              maxLength={1000}
              placeholder={t('kabar.ket_ph')}
              placeholderTextColor={nc('#A3A3A3')}
              className="bg-card rounded-2xl px-4 py-3 text-sm text-neutral-900 border border-neutral-200"
              style={{ minHeight: 110, textAlignVertical: 'top' }}
            />

            <View className="bg-card rounded-2xl border border-neutral-200 p-3 gap-2">
              <View className="flex-row items-center gap-3">
                <MapPin size={18} color="#EA580C" />
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-neutral-900">{t('kabar.kunjung_label')}</Text>
                  <Text className="text-[11px] text-neutral-500">{t('kabar.kunjung_hint')}</Text>
                </View>
                <Switch value={kunjung} onValueChange={setKunjung} trackColor={{ true: '#F97316', false: nc('#D4D4D4') }} thumbColor="#fff" />
              </View>
              {kunjung ? (
                <TextInput
                  value={lokasi}
                  onChangeText={setLokasi}
                  maxLength={300}
                  placeholder={t('kabar.lokasi_ph')}
                  placeholderTextColor={nc('#A3A3A3')}
                  className="bg-neutral-50 rounded-xl px-3 py-2.5 text-sm text-neutral-900 border border-neutral-200"
                />
              ) : null}
            </View>

            {!valid1 ? <Text className="text-xs text-neutral-500 text-center">{t('kabar.min_hint')}</Text> : null}
            <Button label={t('kabar.next')} disabled={!valid1} onPress={() => setStep(2)} fullWidth size="lg" />
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, gap: 12 }}>
            <Text className="text-sm font-semibold text-neutral-800">{t('kabar.sent_to')}</Text>
            {plan.isPending ? (
              <ActivityIndicator color="#F97316" />
            ) : !p ? (
              <Text className="text-sm text-red-600">{t('error.generic')}</Text>
            ) : p.keAdmin ? (
              <>
                <View className="bg-card rounded-2xl border border-neutral-200 p-3 flex-row items-center gap-3">
                  <View {...gx('w-10 h-10 rounded-xl bg-brand-500 items-center justify-center')}>
                    <Users size={18} color="#fff" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-bold text-neutral-900" numberOfLines={1}>
                      {t('kabar.admin_of', { cabang: p.cabang ?? 'ECC' })}
                    </Text>
                    <Text className="text-[11px] text-neutral-500 leading-4">{t('kabar.no_hc_note')}</Text>
                  </View>
                </View>
                <Pressable onPress={() => router.push('/homecell' as never)} className="bg-brand-50 border border-brand-200 rounded-2xl p-3">
                  <Text className="text-[13px] font-bold text-brand-700">{t('kabar.find_hc_title')}</Text>
                  <Text className="text-[11px] text-brand-700/80 mt-0.5">{t('kabar.find_hc_body')}</Text>
                </Pressable>
              </>
            ) : (
              <>
                <View className="bg-card rounded-2xl border border-neutral-200 divide-y divide-neutral-100">
                  {p.pemimpin.map((x) => (
                    <View key={x.jemaatId} className="flex-row items-center gap-3 px-3 py-2.5">
                      <Avatar name={x.nama} fotoUrl={x.fotoUrl} size={34} />
                      <View className="flex-1 min-w-0">
                        <Text className="text-sm font-semibold text-neutral-900" numberOfLines={1}>
                          {x.nama}
                        </Text>
                        <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                          {x.peranLabel} · {x.peran === 'PEMIMPIN' ? p.homecell?.nama : p.zona?.nama}
                        </Text>
                      </View>
                    </View>
                  ))}
                  {p.pemimpin.length === 0 ? <Text className="px-3 py-2.5 text-xs text-neutral-500">{t('kabar.no_leader')}</Text> : null}
                </View>
                {p.jumlahAnggota > 0 ? (
                  <View className="bg-card rounded-2xl border border-neutral-200 p-3 flex-row items-center gap-3">
                    <Users size={18} color="#EA580C" />
                    <View className="flex-1">
                      <Text className="text-sm font-semibold text-neutral-900">{t('kabar.members_n', { count: p.jumlahAnggota })}</Text>
                      <Text className="text-[11px] text-neutral-500 leading-4">{t('kabar.members_hint')}</Text>
                    </View>
                    <Switch value={infoHc} onValueChange={setInfoHc} trackColor={{ true: '#F97316', false: nc('#D4D4D4') }} thumbColor="#fff" />
                  </View>
                ) : null}
              </>
            )}

            <Pressable onPress={() => setSetuju((v) => !v)} className="flex-row items-start gap-2.5 mt-1">
              <View className={`w-5 h-5 rounded-md border items-center justify-center mt-0.5 ${setuju ? 'bg-brand-500 border-brand-500' : 'bg-card border-neutral-300'}`}>
                {setuju ? <Check size={14} color="#fff" /> : null}
              </View>
              <Text className="flex-1 text-[13px] text-neutral-800 leading-5">{p?.keAdmin ? t('kabar.consent_admin') : t('kabar.consent')}</Text>
            </Pressable>

            <View className="bg-neutral-100 rounded-2xl p-3 flex-row items-start gap-2">
              <Lock size={14} color={nc('#525252')} />
              <View className="flex-1">
                <Text className="text-xs font-bold text-neutral-800">{t('kabar.privacy_title')}</Text>
                <Text className="text-[11px] text-neutral-600 leading-4">{t('kabar.privacy_note')}</Text>
              </View>
            </View>

            <Button label={t('kabar.send_btn')} disabled={!setuju || !p} loading={mut.isPending} onPress={() => mut.mutate()} fullWidth size="lg" />
          </ScrollView>
        )}
      </KeyboardSafeView>
      {dateOpen ? (
        <DatePickerModal
          value={new Date(`${sejak}T00:00:00`)}
          minimumDate={new Date(Date.now() - 365 * 86_400_000)}
          maximumDate={new Date()}
          onChange={(d) => {
            setSejak(ymdOf(d));
            setDateOpen(false);
          }}
          onClose={() => setDateOpen(false)}
        />
      ) : null}
    </View>
  );
}
