/**
 * Catatan Keuangan (2.5.2) — komponen & util bersama.
 * Persona: ikon putih di kotak gradasi oranye; teks panjang selalu dipotong
 * (numberOfLines) dan nominal tidak pernah menyusut.
 */
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { Modal } from '@/components/ui/Modal';
import { TextInput } from '@/components/ui/ThemedTextInput';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  Baby,
  BookOpen,
  Briefcase,
  Car,
  Church,
  Coffee,
  CreditCard,
  Ellipsis,
  Film,
  Fuel,
  Gift,
  GraduationCap,
  HandHeart,
  HeartPulse,
  House,
  PawPrint,
  PiggyBank,
  Plane,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Tag,
  Users,
  Utensils,
  Wifi,
  Wrench,
  type LucideIcon,
} from 'lucide-react-native';

import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';
import type { KeuTx } from '@/api/keuangan';

// ------------------------------------------------------------------ ikon kategori

export const KEU_ICONS: Record<string, LucideIcon> = {
  utensils: Utensils,
  car: Car,
  home: House,
  book: BookOpen,
  'heart-pulse': HeartPulse,
  'hand-heart': HandHeart,
  'credit-card': CreditCard,
  'shopping-bag': ShoppingBag,
  film: Film,
  briefcase: Briefcase,
  store: Store,
  sparkles: Sparkles,
  gift: Gift,
  more: Ellipsis,
  users: Users,
  plane: Plane,
  phone: Smartphone,
  shirt: Shirt,
  baby: Baby,
  paw: PawPrint,
  coffee: Coffee,
  fuel: Fuel,
  wifi: Wifi,
  'piggy-bank': PiggyBank,
  tag: Tag,
  wrench: Wrench,
  graduation: GraduationCap,
  church: Church,
};
export const KEU_ICON_KEYS = Object.keys(KEU_ICONS);

export function KategoriIcon({ ikon, size = 36, radius = 12 }: { ikon: string; size?: number; radius?: number }) {
  const Icon = KEU_ICONS[ikon] ?? Ellipsis;
  return (
    <View {...gx('bg-brand-500 items-center justify-center', { width: size, height: size, borderRadius: radius })}>
      <Icon size={Math.round(size * 0.47)} color="#fff" />
    </View>
  );
}

// ------------------------------------------------------------------ uang

/** Mata uang tanpa desimal dalam pemakaian sehari-hari. */
const NO_DECIMAL = new Set(['IDR', 'JPY', 'KRW', 'VND', 'CLP', 'ISK', 'HUF', 'TWD']);
export const decimalsOf = (cur: string) => (NO_DECIMAL.has(cur) ? 0 : 2);

const SYMBOL: Record<string, string> = { IDR: 'Rp', USD: 'US$', SGD: 'S$', AUD: 'A$', EUR: '€', GBP: '£', JPY: '¥', MYR: 'RM', HKD: 'HK$', CNY: 'CN¥', KRW: '₩', NZD: 'NZ$', CAD: 'C$', TWD: 'NT$', THB: '฿', PHP: '₱' };
export const symbolOf = (cur: string) => SYMBOL[cur] ?? cur;

function group(intPart: string) {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Rp 1.250.000 / S$ 1.250,50 — format Indonesia (titik ribuan, koma desimal). */
export function fmtMoney(n: number, cur: string, opts: { sign?: boolean } = {}) {
  const d = decimalsOf(cur);
  const abs = Math.abs(n);
  const fixed = abs.toFixed(d);
  const [i, f] = fixed.split('.');
  const body = `${symbolOf(cur)} ${group(i!)}${f && Number(f) !== 0 ? `,${f}` : ''}`;
  if (opts.sign) return `${n < 0 ? '−' : n > 0 ? '+' : ''}${body}`;
  return n < 0 ? `−${body}` : body;
}

/** Ringkas untuk grafik: 14,15 jt / 450 rb (IDR) atau 14.2K (lainnya). */
export function fmtCompact(n: number, cur: string) {
  const abs = Math.abs(n);
  const s = n < 0 ? '−' : '';
  if (cur === 'IDR') {
    if (abs >= 1e12) return `${s}${(abs / 1e12).toFixed(2).replace('.', ',')} T`;
    if (abs >= 1e9) return `${s}${(abs / 1e9).toFixed(2).replace('.', ',')} M`;
    if (abs >= 1e6) return `${s}${(abs / 1e6).toFixed(2).replace('.', ',')} jt`;
    if (abs >= 1e3) return `${s}${Math.round(abs / 1e3)} rb`;
    return `${s}${Math.round(abs)}`;
  }
  if (abs >= 1e6) return `${s}${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${s}${(abs / 1e3).toFixed(1)}K`;
  return `${s}${abs.toFixed(0)}`;
}

/** Teks input "1.250.000,5" → 1250000.5 (null bila kosong / tidak valid). */
export function parseAmount(s: string): number | null {
  const clean = s.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '');
  if (!clean) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

/** Format ulang saat mengetik: ribuan bertitik, maksimal `dec` angka desimal. */
export function formatAmountInput(raw: string, dec: number) {
  const s = raw.replace(/[^\d,]/g, '');
  const [i, ...rest] = s.split(',');
  const intPart = (i ?? '').replace(/^0+(?=\d)/, '');
  const grouped = group(intPart);
  if (!dec || !rest.length) return grouped;
  return `${grouped || '0'},${rest.join('').slice(0, dec)}`;
}

// ------------------------------------------------------------------ tanggal

const pad = (n: number) => String(n).padStart(2, '0');
export const ymdOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const ymOfDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export function shiftYm(ym: string, n: number) {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const d = new Date(y, m - 1 + n, 1);
  return ymOfDate(d);
}
export function monthLabel(ym: string, lang: string, short = false) {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return new Date(y, m - 1, 1).toLocaleDateString(lang === 'en' ? 'en-GB' : 'id-ID', short ? { month: 'short' } : { month: 'long', year: 'numeric' });
}
export function dayLabel(ymd: string, lang: string) {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString(lang === 'en' ? 'en-GB' : 'id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

// ------------------------------------------------------------------ privasi

export function PrivacyNote({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  const { t } = useTranslation();
  if (compact) {
    return (
      <View className={`flex-row items-center gap-1.5 ${className}`}>
        <ShieldCheck size={13} color={nc('#C2410C')} />
        <Text className="flex-1 text-[11px] font-semibold text-brand-800" numberOfLines={1}>
          {t('keu.private_short')}
        </Text>
      </View>
    );
  }
  return (
    <View className={`flex-row gap-2.5 items-start bg-brand-50 border border-brand-200 rounded-2xl px-3 py-2.5 ${className}`}>
      <View {...gx('w-8 h-8 rounded-[10px] bg-brand-500 items-center justify-center')}>
        <ShieldCheck size={16} color="#fff" />
      </View>
      <View className="flex-1">
        <Text className="text-xs font-bold text-brand-800">{t('keu.private_title')}</Text>
        <Text className="text-[11px] text-brand-800 leading-4 mt-0.5">{t('keu.private_body')}</Text>
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ grafik

export const CHART_COLORS = ['#C2410C', '#EA580C', '#F97316', '#FB923C', '#FDBA74', '#FED7AA'];

/** Donat sederhana (react-native-svg). `parts` sudah berurutan; nilai > 0. */
export function Donut({ parts, size = 120, stroke = 20, center }: { parts: { value: number; color: string }[]; size?: number; stroke?: number; center?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  let offset = 0;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#F5F5F5" strokeWidth={stroke} fill="none" />
        {parts.map((p, i) => {
          const len = (p.value / total) * c;
          const el = (
            <Circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={p.color}
              strokeWidth={stroke}
              fill="none"
              strokeDasharray={`${len} ${c - len}`}
              strokeDashoffset={-offset}
              rotation={-90}
              origin={`${size / 2}, ${size / 2}`}
            />
          );
          offset += len;
          return el;
        })}
      </Svg>
      {center ? <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>{center}</View> : null}
    </View>
  );
}

/** Batang berpasangan masuk / keluar per bulan. */
export function PairBars({ data, height = 84, lang }: { data: { bulan: string; masuk: number; keluar: number }[]; height?: number; lang: string }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.masuk, d.keluar]));
  return (
    <View className="flex-row items-end gap-1.5 mt-2" style={{ height: height + 16 }}>
      {data.map((d) => (
        <View key={d.bulan} className="flex-1 items-center">
          <View className="flex-row items-end gap-0.5" style={{ height }}>
            <View style={{ width: 8, height: Math.max(2, (d.masuk / max) * height), backgroundColor: '#FDBA74', borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
            <View style={{ width: 8, height: Math.max(2, (d.keluar / max) * height), backgroundColor: '#C2410C', borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
          </View>
          <Text className="text-[9px] text-neutral-500 mt-1" numberOfLines={1}>
            {monthLabel(d.bulan, lang, true)}
          </Text>
        </View>
      ))}
    </View>
  );
}

// ------------------------------------------------------------------ mata uang

export const CURRENCIES: { code: string; id: string; en: string }[] = [
  { code: 'IDR', id: 'Rupiah Indonesia', en: 'Indonesian Rupiah' },
  { code: 'SGD', id: 'Dolar Singapura', en: 'Singapore Dollar' },
  { code: 'USD', id: 'Dolar Amerika Serikat', en: 'US Dollar' },
  { code: 'AUD', id: 'Dolar Australia', en: 'Australian Dollar' },
  { code: 'MYR', id: 'Ringgit Malaysia', en: 'Malaysian Ringgit' },
  { code: 'EUR', id: 'Euro', en: 'Euro' },
  { code: 'GBP', id: 'Pound Sterling', en: 'British Pound' },
  { code: 'JPY', id: 'Yen Jepang', en: 'Japanese Yen' },
  { code: 'HKD', id: 'Dolar Hong Kong', en: 'Hong Kong Dollar' },
  { code: 'CNY', id: 'Yuan Tiongkok', en: 'Chinese Yuan' },
  { code: 'KRW', id: 'Won Korea', en: 'South Korean Won' },
  { code: 'TWD', id: 'Dolar Taiwan', en: 'Taiwan Dollar' },
  { code: 'NZD', id: 'Dolar Selandia Baru', en: 'New Zealand Dollar' },
  { code: 'CAD', id: 'Dolar Kanada', en: 'Canadian Dollar' },
  { code: 'CHF', id: 'Franc Swiss', en: 'Swiss Franc' },
  { code: 'THB', id: 'Baht Thailand', en: 'Thai Baht' },
  { code: 'PHP', id: 'Peso Filipina', en: 'Philippine Peso' },
  { code: 'VND', id: 'Dong Vietnam', en: 'Vietnamese Dong' },
  { code: 'INR', id: 'Rupee India', en: 'Indian Rupee' },
  { code: 'AED', id: 'Dirham Uni Emirat Arab', en: 'UAE Dirham' },
  { code: 'SAR', id: 'Riyal Arab Saudi', en: 'Saudi Riyal' },
  { code: 'BND', id: 'Dolar Brunei', en: 'Brunei Dollar' },
];

// ------------------------------------------------------------------ tab & header

/** Tab gaya persona: pilihan aktif berlatar gradasi oranye. */
export function KeuTabs<T extends string>({
  value,
  options,
  onChange,
  className = '',
}: {
  value: T;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <View className={`flex-row gap-1 bg-card border border-neutral-200 rounded-2xl p-1 ${className}`}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            {...gx(`flex-1 flex-row items-center justify-center gap-1.5 py-2 rounded-xl ${on ? 'bg-brand-500' : ''}`)}
          >
            {o.icon}
            <Text className={`text-xs font-bold ${on ? 'text-white' : 'text-neutral-500'}`} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Header putih layar Catatan Keuangan (judul + sub satu baris). */
export function KeuHeader({ title, sub, onBack, right }: { title: string; sub?: string | null; onBack: () => void; right?: React.ReactNode }) {
  return (
    <SafeAreaView edges={['top']} className="bg-card border-b border-neutral-100">
      <View className="px-4 py-2 flex-row items-center gap-1">
        <Pressable onPress={onBack} className="w-10 h-10 items-center justify-center" accessibilityRole="button">
          <ArrowLeft size={20} color={nc('#171717')} />
        </Pressable>
        <View className="flex-1">
          <Text className="text-base font-bold text-neutral-900" numberOfLines={1}>
            {title}
          </Text>
          {sub ? (
            <Text className="text-xs text-neutral-500" numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
    </SafeAreaView>
  );
}

/** Baris transaksi: kategori & catatan dipotong satu baris; nominal tetap utuh. */
export function TxRow({ tx, cur, onPress, showOleh, first }: { tx: KeuTx; cur: string; onPress?: () => void; showOleh?: boolean; first?: boolean }) {
  const sub = [tx.otomatis ? '↻' : null, tx.tujuan ? `◎ ${tx.tujuan.nama}` : null, tx.catatan, showOleh && tx.dicatatOleh ? tx.dicatatOleh.nama.split(' ')[0] : null].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={onPress} className={`flex-row items-center gap-2.5 py-2.5 ${first ? '' : 'border-t border-neutral-100'}`}>
      <KategoriIcon ikon={tx.kategori.ikon} size={34} radius={11} />
      <View className="flex-1">
        <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
          {tx.kategori.nama}
        </Text>
        {sub ? (
          <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      <Text className={`text-[13px] font-extrabold ${tx.jenis === 'MASUK' ? 'text-emerald-700' : 'text-red-700'}`} numberOfLines={1} style={{ flexShrink: 0 }}>
        {fmtMoney(tx.jenis === 'MASUK' ? tx.nominal : -tx.nominal, cur, { sign: true })}
      </Text>
    </Pressable>
  );
}

// ------------------------------------------------------------------ lembar bawah & progres

/** Lembar bawah (bottom sheet) sederhana. */
export function KeuSheet({ visible = true, title, onClose, children }: { visible?: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  // Modal transparan tidak ikut mengecil saat keyboard muncul (Android edge-to-edge & iOS)
  // → ruang bawah = tinggi keyboard supaya nominal & tombol Simpan tidak tertutup.
  const kbH = useKeyboardHeight();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 bg-black/40" onPress={onClose} />
      <View className="bg-card rounded-t-3xl px-4 pt-2.5" style={{ maxHeight: '90%', paddingBottom: (kbH > 0 ? kbH : insets.bottom) + 14 }}>
        <View className="w-10 h-1.5 rounded-full bg-neutral-300 self-center mb-2" />
        <Text className="text-[15px] font-extrabold text-neutral-900 mb-3" numberOfLines={1}>
          {title}
        </Text>
        <View style={{ flexShrink: 1 }}>{children}</View>
      </View>
    </Modal>
  );
}

/** Bar progres: oranye (aman), kuning (≥80%), merah (≥100%). */
export function ProgressBar({ persen, tone, height = 8 }: { persen: number; tone?: 'brand' | 'warn' | 'over' | 'ok'; height?: number }) {
  const t = tone ?? (persen >= 100 ? 'over' : persen >= 80 ? 'warn' : 'brand');
  const color = t === 'over' ? '#DC2626' : t === 'warn' ? '#F59E0B' : t === 'ok' ? '#059669' : '#F97316';
  return (
    <View className="bg-neutral-100 rounded-full overflow-hidden" style={{ height }}>
      <View style={{ width: `${Math.max(2, Math.min(100, persen))}%`, height, backgroundColor: color, borderRadius: height }} />
    </View>
  );
}

/** Input nominal (format ribuan saat mengetik). */
export function AmountField({ value, onChange, cur, autoFocus, placeholder }: { value: string; onChange: (v: string) => void; cur: string; autoFocus?: boolean; placeholder?: string }) {
  const dec = decimalsOf(cur);
  return (
    <View className="flex-row items-center bg-neutral-50 border border-neutral-200 rounded-2xl px-3">
      <Text className="text-base font-extrabold text-neutral-400 mr-1.5">{symbolOf(cur)}</Text>
      <TextInput
        value={value}
        onChangeText={(v) => onChange(formatAmountInput(v, dec))}
        keyboardType={dec ? 'decimal-pad' : 'number-pad'}
        placeholder={placeholder ?? '0'}
        placeholderTextColor={nc('#D4D4D4')}
        autoFocus={autoFocus}
        maxLength={22}
        className="flex-1 font-extrabold text-neutral-900"
        // Tinggi tetap tanpa lineHeight kelas teks: di iPhone kolom bisa memotong angka.
        style={{ fontSize: 18, height: 50, paddingVertical: 0, paddingTop: 0, paddingBottom: 0, textAlignVertical: 'center', includeFontPadding: false }}
      />
    </View>
  );
}
