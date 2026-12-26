/**
 * Catatan Keuangan (2.5.2) — Profil → Catatan Keuangan.
 * Dompet Pribadi / Keluarga, ringkasan bulan, transaksi terakhir, undangan.
 * Data pribadi: tidak terlihat oleh gereja maupun orang lain.
 */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  ChartPie,
  ChevronLeft,
  ChevronRight,
  Plus,
  Settings2,
  ShieldCheck,
  User,
  Users,
  Wallet,
  PiggyBank,
  Repeat,
  Target,
} from 'lucide-react-native';

import { Button } from '@/components/ui/Button';
import { PullRefreshControl } from '@/components/ui/PullRefreshControl';
import { getAnggaran, getKeuSummary, listTransaksi, listTujuan, type KeuTx } from '@/api/keuangan';
import { ProgressBar, TxRow, dayLabel, fmtMoney, monthLabel, shiftYm, ymOfDate } from '@/components/keuangan/KeuBits';
import { GoalCard } from '@/components/keuangan/GoalCard';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { InviteCard, LAST_DOMPET_KEY } from '@/components/keuangan/InviteCard';
import { SkeletonCard, SkeletonGroup, SkeletonList, SkeletonRows } from '@/components/ui/Skeleton';
import { CountUpText } from '@/components/ui/CountUpText';

export default function KeuanganHome() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ dompet?: string }>();
  const [bulan, setBulan] = useState(ymOfDate(new Date()));
  const [dompetId, setDompetId] = useState<string | null>(params.dompet ?? null);

  const sum = useQuery({ queryKey: ['keu', 'summary', bulan], queryFn: () => getKeuSummary(bulan) });
  const dompet = sum.data?.dompet ?? [];

  // Pilih dompet terakhir dipakai (disimpan di HP ini), atau yang pertama.
  useEffect(() => {
    if (!sum.data) return;
    if (dompetId && dompet.some((d) => d.id === dompetId)) return;
    void AsyncStorage.getItem(LAST_DOMPET_KEY).then((last) => {
      const pick = dompet.find((d) => d.id === last) ?? dompet[0];
      setDompetId(pick?.id ?? null);
    });
  }, [sum.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (dompetId) void AsyncStorage.setItem(LAST_DOMPET_KEY, dompetId);
  }, [dompetId]);

  const cur = dompet.find((d) => d.id === dompetId) ?? null;
  const [y, m] = bulan.split('-').map(Number) as [number, number];
  const from = `${bulan}-01`;
  const to = `${bulan}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
  const tx = useQuery({
    queryKey: ['keu', 'tx', cur?.id, 'recent', bulan],
    queryFn: () => listTransaksi(cur!.id, { from, to }, 1, 15),
    enabled: !!cur,
  });

  const ang = useQuery({ queryKey: ['keu', 'anggaran', cur?.id, bulan], queryFn: () => getAnggaran(cur!.id, bulan), enabled: !!cur });
  const goals = useQuery({ queryKey: ['keu', 'tujuan', cur?.id], queryFn: () => listTujuan(cur!.id), enabled: !!cur });
  const angAlert = (ang.data?.items ?? []).filter((i) => i.status === 'HAMPIR' || i.status === 'LEWAT').slice(0, 3);
  const topGoals = (goals.data ?? []).filter((g) => !g.arsip).slice(0, 2);

  const groups = useMemo(() => {
    const g = new Map<string, KeuTx[]>();
    for (const x of tx.data?.data ?? []) g.set(x.tanggal, [...(g.get(x.tanggal) ?? []), x]);
    return [...g.entries()];
  }, [tx.data]);

  const refresh = () => Promise.all([sum.refetch(), tx.refetch(), ang.refetch(), goals.refetch()]);
  const firstTime = sum.data && dompet.length === 0 && sum.data.undangan.length === 0;

  return (
    <View className="flex-1 bg-neutral-50">
      <View {...gx('bg-brand-500')}>
        <SafeAreaView edges={['top']}>
          <View className="px-4 h-12 flex-row items-center gap-2">
            <Pressable onPress={() => goBack(router)} className="w-9 h-9 rounded-full bg-white/20 items-center justify-center">
              <ArrowLeft size={18} color="#fff" />
            </Pressable>
            <Text className="flex-1 text-center text-[15px] font-bold text-white" numberOfLines={1}>
              {t('keu.title')}
            </Text>
            {cur ? (
              <View className="flex-row gap-1.5">
                <Pressable
                  onPress={() => router.push(`/keuangan/laporan?dompet=${cur.id}` as never)}
                  className="w-9 h-9 rounded-full bg-white/20 items-center justify-center"
                  accessibilityLabel={t('keu.report')}
                >
                  <ChartPie size={17} color="#fff" />
                </Pressable>
                <Pressable
                  onPress={() => router.push(`/keuangan/dompet/${cur.id}` as never)}
                  className="w-9 h-9 rounded-full bg-white/20 items-center justify-center"
                  accessibilityLabel={t('keu.wallet_settings')}
                >
                  <Settings2 size={17} color="#fff" />
                </Pressable>
              </View>
            ) : (
              <View className="w-9" />
            )}
          </View>
          {firstTime ? (
            <View className="items-center px-6 pb-7 pt-2">
              <View className="w-16 h-16 rounded-[20px] bg-white/20 items-center justify-center">
                <Wallet size={30} color="#fff" />
              </View>
              <Text className="text-lg font-extrabold text-white mt-3 text-center">{t('keu.intro_title')}</Text>
              <Text className="text-xs text-white/85 mt-1 text-center leading-5">{t('keu.intro_body')}</Text>
            </View>
          ) : cur ? (
            <View className="px-4 pb-4">
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {dompet.map((d) => {
                  const on = d.id === cur.id;
                  const Icon = d.jenis === 'KELUARGA' ? Users : User;
                  return (
                    <Pressable
                      key={d.id}
                      onPress={() => setDompetId(d.id)}
                      className={`flex-row items-center gap-1.5 px-3 py-1.5 rounded-full ${on ? 'bg-white' : 'bg-white/20'}`}
                      style={{ maxWidth: 220 }}
                    >
                      <Icon size={13} color={on ? '#C2410C' : '#fff'} />
                      <Text className={`text-xs font-bold ${on ? 'text-brand-700' : 'text-white'}`} numberOfLines={1} style={{ flexShrink: 1 }}>
                        {d.nama}
                      </Text>
                      <Text className={`text-[10px] ${on ? 'text-brand-600' : 'text-white/85'}`}>{d.mataUang}</Text>
                    </Pressable>
                  );
                })}
                <Pressable onPress={() => router.push('/keuangan/dompet-baru' as never)} className="flex-row items-center gap-1 px-3 py-1.5 rounded-full bg-white/20">
                  <Plus size={13} color="#fff" />
                  <Text className="text-xs font-bold text-white">{t('keu.wallet')}</Text>
                </Pressable>
              </ScrollView>
              <View className="flex-row items-center justify-between mt-3">
                <Pressable onPress={() => setBulan(shiftYm(bulan, -1))} className="p-1" accessibilityLabel={t('keu.prev_month')}>
                  <ChevronLeft size={18} color="#fff" />
                </Pressable>
                <Text className="text-[13px] font-bold text-white">{monthLabel(bulan, i18n.language)}</Text>
                <Pressable onPress={() => setBulan(shiftYm(bulan, 1))} className="p-1" accessibilityLabel={t('keu.next_month')}>
                  <ChevronRight size={18} color="#fff" />
                </Pressable>
              </View>
              <Text className="text-[11px] text-white/85 mt-2">{t('keu.balance_month')}</Text>
              <CountUpText
                value={cur.selisih}
                format={(v) => fmtMoney(v, cur.mataUang, { sign: true })}
                className="text-[26px] font-extrabold text-white"
                numberOfLines={1}
                adjustsFontSizeToFit
              />
              <View className="flex-row gap-2 mt-2.5">
                <View className="flex-1 bg-white/20 rounded-xl px-2.5 py-2">
                  <View className="flex-row items-center gap-1">
                    <ArrowDownLeft size={12} color="#fff" />
                    <Text className="text-[10px] text-white/90">{t('keu.income')}</Text>
                  </View>
                  <CountUpText value={cur.masuk} format={(v) => fmtMoney(v, cur.mataUang)} className="text-[13px] font-extrabold text-white" numberOfLines={1} />
                </View>
                <View className="flex-1 bg-white/20 rounded-xl px-2.5 py-2">
                  <View className="flex-row items-center gap-1">
                    <ArrowUpRight size={12} color="#fff" />
                    <Text className="text-[10px] text-white/90">{t('keu.expense')}</Text>
                  </View>
                  <CountUpText value={cur.keluar} format={(v) => fmtMoney(v, cur.mataUang)} className="text-[13px] font-extrabold text-white" numberOfLines={1} />
                </View>
              </View>
              <View className="flex-row items-center gap-1.5 bg-white/15 rounded-full px-2.5 py-1 mt-2.5 self-start" style={{ maxWidth: '100%' }}>
                <ShieldCheck size={12} color="#fff" />
                <Text className="text-[10.5px] font-semibold text-white" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {t('keu.private_short')}
                </Text>
              </View>
            </View>
          ) : (
            <View className="h-6" />
          )}
        </SafeAreaView>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 96, gap: 12 }}
        refreshControl={<PullRefreshControl onRefresh={refresh} />}
      >
        {sum.isPending ? (
          <SkeletonGroup style={{ gap: 12, marginTop: 16 }}>
            <SkeletonCard height={150} radius={24} />
            <SkeletonRows count={4} gap={8} />
          </SkeletonGroup>
        ) : sum.isError ? (
          <Text className="text-sm text-red-600 text-center mt-6">{sum.error instanceof ApiError ? sum.error.message : t('error.generic')}</Text>
        ) : null}

        {(sum.data?.undangan ?? []).map((u) => (
          <InviteCard key={u.dompetId} u={u} onDone={(id) => setDompetId(id)} />
        ))}

        {firstTime ? (
          <>
            <View className="bg-card rounded-2xl border border-neutral-100 p-3.5 gap-3">
              <IntroRow icon={<ShieldCheck size={16} color="#fff" />} title={t('keu.intro_p1_title')} body={t('keu.intro_p1_body')} />
              <IntroRow icon={<User size={16} color="#fff" />} title={t('keu.intro_p2_title')} body={t('keu.intro_p2_body')} />
              <IntroRow icon={<ChartPie size={16} color="#fff" />} title={t('keu.intro_p3_title')} body={t('keu.intro_p3_body')} />
            </View>
            <Button label={t('keu.create_first')} onPress={() => router.push('/keuangan/dompet-baru' as never)} fullWidth size="lg" />
          </>
        ) : null}

        {cur ? (
          <View className="flex-row gap-2">
            {[
              { k: 'anggaran', icon: <Target size={17} color="#fff" />, label: t('keu.budget') },
              { k: 'tujuan', icon: <PiggyBank size={17} color="#fff" />, label: t('keu.goals') },
              { k: 'berulang', icon: <Repeat size={17} color="#fff" />, label: t('keu.recurring') },
            ].map((x) => (
              <Pressable
                key={x.k}
                onPress={() => router.push(`/keuangan/${x.k}?dompet=${cur.id}` as never)}
                className="flex-1 bg-card border border-neutral-100 rounded-2xl items-center py-2.5 gap-1.5"
              >
                <View {...gx('w-9 h-9 rounded-xl bg-brand-500 items-center justify-center')}>{x.icon}</View>
                <Text className="text-[11px] font-bold text-neutral-700 text-center px-1" numberOfLines={1}>
                  {x.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {cur && ang.data && ang.data.totalAnggaran > 0 ? (
          <Pressable onPress={() => router.push(`/keuangan/anggaran?dompet=${cur.id}` as never)} className="bg-card rounded-2xl border border-neutral-100 px-3 py-2.5">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-[13px] font-extrabold text-neutral-900" numberOfLines={1} style={{ flexShrink: 1 }}>
                {t('keu.budget_this_month')}
              </Text>
              <Text className="text-[11px] font-bold text-brand-700" style={{ flexShrink: 0 }}>
                {ang.data.persen ?? 0}%
              </Text>
            </View>
            <View className="mt-2">
              <ProgressBar persen={ang.data.persen ?? 0} />
            </View>
            <Text className="text-[11px] text-neutral-500 mt-1.5" numberOfLines={1}>
              {fmtMoney(ang.data.totalTerpakai, cur.mataUang)} / {fmtMoney(ang.data.totalAnggaran, cur.mataUang)}
            </Text>
            {angAlert.map((i) => (
              <View key={i.kategori.id} className="flex-row items-center gap-2 mt-1.5">
                <View className={`w-1.5 h-1.5 rounded-full ${i.status === 'LEWAT' ? 'bg-red-600' : 'bg-amber-500'}`} />
                <Text className="flex-1 text-[11px] text-neutral-700" numberOfLines={1}>
                  {i.kategori.nama}
                </Text>
                <Text className={`text-[11px] font-extrabold ${i.status === 'LEWAT' ? 'text-red-600' : 'text-amber-600'}`}>{i.persen}%</Text>
              </View>
            ))}
          </Pressable>
        ) : null}

        {cur && topGoals.length ? (
          <View className="gap-2">
            <View className="flex-row items-center justify-between px-1">
              <Text className="text-[13px] font-extrabold text-neutral-900">{t('keu.goals')}</Text>
              <Pressable onPress={() => router.push(`/keuangan/tujuan?dompet=${cur.id}` as never)}>
                <Text className="text-[11px] font-semibold text-brand-700">{t('keu.see_all')}</Text>
              </Pressable>
            </View>
            {topGoals.map((g) => (
              <GoalCard key={g.id} g={g} cur={cur.mataUang} onPress={() => router.push(`/keuangan/tujuan/${g.id}` as never)} />
            ))}
          </View>
        ) : null}

        {cur ? (
          <View className="bg-card rounded-2xl border border-neutral-100 px-3 py-2.5">
            <View className="flex-row items-center justify-between">
              <Text className="text-[13px] font-extrabold text-neutral-900">{t('keu.recent')}</Text>
              <Pressable onPress={() => router.push(`/keuangan/transaksi?dompet=${cur.id}` as never)}>
                <Text className="text-[11px] font-semibold text-brand-700">{t('keu.see_all')}</Text>
              </Pressable>
            </View>
            {tx.isPending ? (
              <SkeletonList variant="row" count={4} gap={8} />
            ) : groups.length === 0 ? (
              <Text className="text-xs text-neutral-500 text-center py-6">{t('keu.empty_month')}</Text>
            ) : (
              groups.map(([day, list]) => (
                <View key={day}>
                  <Text className="text-[10.5px] font-bold text-neutral-400 mt-2">{dayLabel(day, i18n.language)}</Text>
                  {list.map((x, i) => (
                    <TxRow
                      key={x.id}
                      tx={x}
                      cur={cur.mataUang}
                      first={i === 0}
                      showOleh={cur.jenis === 'KELUARGA'}
                      onPress={() => router.push(`/keuangan/catat?dompet=${cur.id}&tx=${x.id}` as never)}
                    />
                  ))}
                </View>
              ))
            )}
          </View>
        ) : null}
      </ScrollView>

      {cur ? (
        <Pressable
          onPress={() => router.push(`/keuangan/catat?dompet=${cur.id}` as never)}
          accessibilityLabel={t('keu.add_tx')}
          {...gx('bg-brand-500 absolute right-5 w-14 h-14 rounded-full items-center justify-center', { bottom: insets.bottom + 22, elevation: 6 })}
        >
          <Plus size={26} color="#fff" />
        </Pressable>
      ) : null}
    </View>
  );
}

function IntroRow({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <View className="flex-row gap-2.5">
      <View {...gx('w-8 h-8 rounded-[10px] bg-brand-500 items-center justify-center')}>{icon}</View>
      <View className="flex-1">
        <Text className="text-[13px] font-extrabold text-neutral-900">{title}</Text>
        <Text className="text-[11.5px] text-neutral-500 leading-4 mt-0.5">{body}</Text>
      </View>
    </View>
  );
}

