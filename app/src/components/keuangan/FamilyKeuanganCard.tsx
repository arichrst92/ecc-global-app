/**
 * Akses cepat Catatan Keuangan Keluarga di halaman Keluarga (2.5.2).
 * Nominal tersembunyi bawaan (ketuk mata — pilihan diingat di HP ini).
 * Tanpa dompet keluarga → ajakan membuat; undangan masuk → Terima / Tolak.
 */
import { useEffect, useState } from 'react';
import { FlatList, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ChartPie, Eye, EyeOff, Plus, Wallet } from 'lucide-react-native';

import { getKeuSummary, type DompetRingkas } from '@/api/keuangan';
import { PrivacyNote, fmtMoney, monthLabel, ymOfDate } from '@/components/keuangan/KeuBits';
import { InviteCard, LAST_DOMPET_KEY } from '@/components/keuangan/InviteCard';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

const SHOW_KEY = 'keu:showAmount';

export function FamilyKeuanganCard() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const bulan = ymOfDate(new Date());
  const q = useQuery({ queryKey: ['keu', 'summary', bulan], queryFn: () => getKeuSummary(bulan) });
  const [show, setShow] = useState(false);
  useEffect(() => {
    void AsyncStorage.getItem(SHOW_KEY).then((v) => setShow(v === '1'));
  }, []);
  const toggle = () => {
    const n = !show;
    setShow(n);
    void AsyncStorage.setItem(SHOW_KEY, n ? '1' : '0');
  };
  if (!q.data) return null;
  const fam = q.data.dompet.filter((d) => d.jenis === 'KELUARGA');
  const cardW = width - 40; // padding halaman 20 + 20

  const open = async (path: string, id: string) => {
    await AsyncStorage.setItem(LAST_DOMPET_KEY, id);
    router.push(path as never);
  };

  return (
    <View className="mb-4 gap-2.5">
      <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider">{t('keu.quick_access')}</Text>
      {q.data.undangan.map((u) => (
        <InviteCard key={u.dompetId} u={u} />
      ))}
      {fam.length === 0 ? (
        <View className="bg-card border border-brand-200 rounded-[20px] p-3">
          <View className="flex-row items-center gap-2.5">
            <View {...gx('w-10 h-10 rounded-xl bg-brand-500 items-center justify-center')}>
              <Wallet size={19} color="#fff" />
            </View>
            <View className="flex-1">
              <Text className="text-[13px] font-extrabold text-neutral-900" numberOfLines={1}>
                {t('keu.family_wallet_title')}
              </Text>
              <Text className="text-[11px] text-neutral-500 leading-4" numberOfLines={2}>
                {t('keu.family_wallet_cta_body')}
              </Text>
            </View>
          </View>
          <Pressable onPress={() => router.push('/keuangan/dompet-baru?jenis=KELUARGA' as never)} {...gx('mt-2.5 h-10 rounded-xl bg-brand-500 flex-row items-center justify-center gap-1.5')}>
            <Plus size={15} color="#fff" />
            <Text className="text-xs font-extrabold text-white">{t('keu.create_family_wallet')}</Text>
          </Pressable>
          <PrivacyNote compact className="mt-2.5" />
        </View>
      ) : (
        <FlatList
          data={fam}
          horizontal
          snapToInterval={cardW + 8}
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          keyExtractor={(d) => d.id}
          ItemSeparatorComponent={() => <View style={{ width: 8 }} />}
          renderItem={({ item }) => (
            <Card d={item} width={cardW} show={show} onToggle={toggle} bulanLabel={monthLabel(bulan, i18n.language).split(' ')[0]!} onOpen={open} />
          )}
        />
      )}
    </View>
  );
}

function Card({
  d,
  width,
  show,
  onToggle,
  bulanLabel,
  onOpen,
}: {
  d: DompetRingkas;
  width: number;
  show: boolean;
  onToggle: () => void;
  bulanLabel: string;
  onOpen: (path: string, id: string) => void;
}) {
  const { t } = useTranslation();
  const hide = (s: string) => (show ? s : `${s.replace(/^[+−]/, '').split(' ')[0]} ••••••`);
  return (
    <Pressable onPress={() => onOpen(`/keuangan?dompet=${d.id}`, d.id)} style={{ width }} className="bg-card border border-brand-200 rounded-[20px] p-3">
      <View className="flex-row items-center gap-2.5">
        <View {...gx('w-10 h-10 rounded-xl bg-brand-500 items-center justify-center')}>
          <Wallet size={19} color="#fff" />
        </View>
        <View className="flex-1">
          <Text className="text-[13px] font-extrabold text-neutral-900" numberOfLines={1}>
            {t('keu.family_wallet_title')}
          </Text>
          <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
            {d.nama} · {d.mataUang} · {t('keu.n_members', { count: d.anggotaAktif })}
          </Text>
        </View>
        <Pressable onPress={onToggle} hitSlop={8} className="w-8 h-8 rounded-full bg-brand-50 items-center justify-center" accessibilityLabel={show ? t('keu.hide_amount') : t('keu.show_amount')}>
          {show ? <Eye size={15} color={nc('#C2410C')} /> : <EyeOff size={15} color={nc('#C2410C')} />}
        </Pressable>
      </View>
      <View className="flex-row gap-1.5 mt-2.5">
        {[
          { k: `${bulanLabel} · ${t('keu.in_short')}`, v: fmtMoney(d.masuk, d.mataUang), c: 'text-emerald-700' },
          { k: t('keu.out_short'), v: fmtMoney(d.keluar, d.mataUang), c: 'text-red-700' },
          { k: t('keu.balance'), v: fmtMoney(d.selisih, d.mataUang, { sign: true }), c: 'text-neutral-900' },
        ].map((x) => (
          <View key={x.k} className="flex-1 bg-neutral-50 rounded-xl px-2 py-1.5">
            <Text className="text-[9.5px] text-neutral-500" numberOfLines={1}>
              {x.k}
            </Text>
            <Text className={`text-[12px] font-extrabold ${show ? x.c : 'text-neutral-900'}`} numberOfLines={1} adjustsFontSizeToFit>
              {hide(x.v)}
            </Text>
          </View>
        ))}
      </View>
      <View className="flex-row gap-2 mt-2.5">
        <Pressable onPress={() => onOpen(`/keuangan/catat?dompet=${d.id}`, d.id)} {...gx('flex-1 h-10 rounded-xl bg-brand-500 flex-row items-center justify-center gap-1.5')}>
          <Plus size={15} color="#fff" />
          <Text className="text-xs font-extrabold text-white">{t('keu.record')}</Text>
        </Pressable>
        <Pressable onPress={() => onOpen(`/keuangan/laporan?dompet=${d.id}`, d.id)} className="flex-1 h-10 rounded-xl bg-brand-50 border border-brand-200 flex-row items-center justify-center gap-1.5">
          <ChartPie size={15} color={nc('#C2410C')} />
          <Text className="text-xs font-extrabold text-brand-700">{t('keu.report')}</Text>
        </Pressable>
      </View>
      <PrivacyNote compact className="mt-2.5" />
    </Pressable>
  );
}
