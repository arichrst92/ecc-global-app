/**
 * Komponen bersama Kabar Jemaat (2.5.2): ikon jenis, badge status, baris kabar,
 * kartu "Kabarkan ke gereja" di halaman Keluarga, kartu kabar di halaman Homecell.
 */
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Baby, BedDouble, Check, ChevronRight, Flower2, Hand, HeartPulse, MessageCircle, Send } from 'lucide-react-native';

import { doaKabar, listKabar, type KabarJenis, type KabarRingkas, type KabarStatus } from '@/api/kabar';
import { useAuthStore } from '@/stores/auth.store';
import { useToast } from '@/components/ui/Toast';
import { ApiError } from '@/types/api';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

export const KABAR_KEY = ['kabar'] as const;

const ICON: Record<KabarJenis, typeof BedDouble> = { SAKIT: BedDouble, DUKA: Flower2, MELAHIRKAN: Baby, LAINNYA: MessageCircle };

export function JenisTile({ jenis, size = 40 }: { jenis: KabarJenis; size?: number }) {
  const I = ICON[jenis] ?? MessageCircle;
  return (
    <View {...gx('rounded-xl bg-brand-500 items-center justify-center', { width: size, height: size })}>
      <I size={Math.round(size * 0.48)} color="#fff" />
    </View>
  );
}

const STATUS_CLS: Record<KabarStatus, { bg: string; fg: string }> = {
  BARU: { bg: 'bg-amber-50', fg: 'text-amber-700' },
  DIDOAKAN: { bg: 'bg-sky-50', fg: 'text-sky-700' },
  DIKUNJUNGI: { bg: 'bg-brand-50', fg: 'text-brand-700' },
  DITUTUP: { bg: 'bg-neutral-100', fg: 'text-neutral-500' },
};
export function StatusBadge({ status }: { status: KabarStatus }) {
  const { t } = useTranslation();
  const c = STATUS_CLS[status] ?? STATUS_CLS.BARU;
  return (
    <View className={`px-2 py-0.5 rounded-full ${c.bg}`} style={{ flexShrink: 0 }}>
      <Text className={`text-[10.5px] font-bold ${c.fg}`}>{t(`kabar.status_${status}`)}</Text>
    </View>
  );
}

export function fmtTgl(ymdOrIso: string, lang: string, withTime = false) {
  const d = ymdOrIso.length === 10 ? new Date(`${ymdOrIso}T00:00:00`) : new Date(ymdOrIso);
  return d.toLocaleString(lang.startsWith('en') ? 'en-GB' : 'id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

/** Judul kabar: "Sakit · Oma Theresia" (untuk orang lain) atau jenis saja. */
export function kabarJudul(k: { jenisLabel: string; untuk: { nama: string } | null }) {
  return k.untuk ? `${k.jenisLabel} · ${k.untuk.nama}` : k.jenisLabel;
}

export function KabarRow({ k, showPelapor = false }: { k: KabarRingkas; showPelapor?: boolean }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  return (
    <Pressable onPress={() => router.push(`/kabar/${k.id}` as never)} className="bg-card border border-neutral-100 rounded-2xl p-3 flex-row items-center gap-3 active:bg-neutral-50">
      <JenisTile jenis={k.jenis} size={38} />
      <View className="flex-1 min-w-0">
        <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
          {showPelapor ? k.pelapor : k.ringkasan || kabarJudul(k)}
        </Text>
        <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
          {showPelapor ? `${kabarJudul(k)} · ` : `${k.jenisLabel} · `}
          {fmtTgl(k.sejak, i18n.language)}
          {k.jumlahDoa ? ` · ${t('kabar.n_praying', { count: k.jumlahDoa })}` : ''}
        </Text>
      </View>
      <StatusBadge status={k.status} />
    </Pressable>
  );
}

/** Halaman Keluarga: ajakan "Kabarkan ke gereja" + kabar saya yang masih dibuka. */
export function FamilyKabarCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const isGuest = useAuthStore((s) => s.isGuest);
  const q = useQuery({ queryKey: [...KABAR_KEY, 'list'], queryFn: listKabar, enabled: !isGuest });
  if (isGuest) return null;
  const open = (q.data?.milikSaya ?? []).filter((k) => k.status !== 'DITUTUP');
  const tindak = (q.data?.untukSaya ?? []).filter((k) => k.status !== 'DITUTUP').length;
  return (
    <View className="mb-4 gap-2.5">
      <View className="bg-card border border-brand-200 rounded-[20px] p-3">
        <View className="flex-row items-center gap-2.5">
          <View {...gx('w-10 h-10 rounded-xl bg-brand-500 items-center justify-center')}>
            <HeartPulse size={19} color="#fff" />
          </View>
          <View className="flex-1">
            <Text className="text-[13px] font-extrabold text-neutral-900" numberOfLines={1}>
              {t('kabar.cta_title')}
            </Text>
            <Text className="text-[11px] text-neutral-500 leading-4" numberOfLines={2}>
              {t('kabar.cta_body')}
            </Text>
          </View>
        </View>
        <Pressable onPress={() => router.push('/kabar/baru' as never)} {...gx('mt-2.5 h-10 rounded-xl bg-brand-500 flex-row items-center justify-center gap-1.5')}>
          <Send size={15} color="#fff" />
          <Text className="text-xs font-extrabold text-white">{t('kabar.send_btn')}</Text>
        </Pressable>
      </View>
      {open.length || tindak ? (
        <View className="gap-2">
          <View className="flex-row items-center">
            <Text className="flex-1 text-xs font-bold text-neutral-500 uppercase tracking-wider">{t('kabar.mine')}</Text>
            <Pressable onPress={() => router.push('/kabar' as never)} hitSlop={8}>
              <Text className="text-xs font-bold text-brand-600">{t('kabar.see_all')}</Text>
            </Pressable>
          </View>
          {open.slice(0, 2).map((k) => (
            <KabarRow key={k.id} k={k} />
          ))}
          {tindak ? (
            <Pressable onPress={() => router.push('/kabar?tab=untuk' as never)} className="bg-amber-50 border border-amber-200 rounded-2xl px-3 py-2.5 flex-row items-center gap-2">
              <Text className="flex-1 text-xs font-semibold text-amber-900" numberOfLines={2}>
                {t('kabar.to_follow_banner', { count: tindak })}
              </Text>
              <ChevronRight size={16} color={nc('#B45309')} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Halaman Homecell: kabar keluarga homecell (anggota) — bisa "Saya mendoakan". */
export function HomecellKabarCard() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const isGuest = useAuthStore((s) => s.isGuest);
  const q = useQuery({ queryKey: [...KABAR_KEY, 'list'], queryFn: listKabar, enabled: !isGuest });
  const doa = useMutation({
    mutationFn: (id: string) => doaKabar(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: KABAR_KEY }),
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.generic'), 'error'),
  });
  const rows = q.data?.homecell ?? [];
  if (!rows.length) return null;
  return (
    <View className="mb-6">
      <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">{t('kabar.hc_section')}</Text>
      <View className="gap-2">
        {rows.map((k) => (
          <Pressable key={k.id} onPress={() => router.push(`/kabar/${k.id}` as never)} className="bg-card border border-brand-200 rounded-2xl p-3">
            <View className="flex-row items-center gap-3">
              <JenisTile jenis={k.jenis} size={36} />
              <View className="flex-1 min-w-0">
                <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                  {t('kabar.family_of', { name: k.pelapor })}
                </Text>
                <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                  {kabarJudul(k)} · {t('kabar.since', { date: fmtTgl(k.sejak, i18n.language) })}
                </Text>
              </View>
            </View>
            {k.ringkasan ? (
              <Text className="text-xs text-neutral-700 mt-2 leading-5" numberOfLines={3}>
                {k.ringkasan}
              </Text>
            ) : null}
            <View className="flex-row items-center gap-2 mt-2.5">
              <Text className="flex-1 text-[11px] text-neutral-500" numberOfLines={1}>
                {k.jumlahDoa ? t('kabar.n_praying', { count: k.jumlahDoa }) : t('kabar.be_first')}
              </Text>
              <Pressable
                onPress={() => doa.mutate(k.id)}
                disabled={doa.isPending}
                {...gx(
                  `h-9 px-3 rounded-xl flex-row items-center gap-1.5 ${k.sayaMendoakan ? 'bg-brand-50 border border-brand-200' : 'bg-brand-500'}`,
                  { flexShrink: 0 },
                )}
              >
                {k.sayaMendoakan ? <Check size={14} color={nc('#C2410C')} /> : <Hand size={14} color="#fff" />}
                <Text className={`text-xs font-extrabold ${k.sayaMendoakan ? 'text-brand-700' : 'text-white'}`}>
                  {k.sayaMendoakan ? t('kabar.prayed') : t('kabar.i_pray')}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
