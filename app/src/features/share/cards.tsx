/**
 * Kartu share persegi (diekspor 1080×1080) — satu bingkai untuk semua titik
 * share: ikon Els App di kiri atas, isi di tengah, ajakan di kiri bawah,
 * "Powered by IDEA" kecil di kanan bawah.
 *
 * Semua ukuran ditulis untuk kartu 360pt lalu dikali `k` (= size/360), jadi
 * kartu bisa ditampilkan lebih kecil di layar sempit tanpa mengubah tata letak.
 * Warna SOLID (tanpa gradient native) supaya aman di semua platform.
 * 2.5.2: tema `auto` = latar warna dominan gambar hero; gambar mengikuti rasio
 * aslinya (lebar → di atas, portrait / persegi → di kiri), tidak dipotong.
 * Sudut kartu, gambar, dan label TEGAK (tidak rounded) — 2026-11.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Text, View } from 'react-native';
import { env } from '@/config/env';
import { api } from '@/api/client';
import Svg, { Circle } from 'react-native-svg';
import QRCode from 'react-native-qrcode-svg';
import { Calendar, Church, Clock, Flame, BookOpen, MapPin, Play, Ticket } from 'lucide-react-native';

/** `auto` (2.5.2) = latar mengikuti warna dominan gambar hero (dihitung server). */
export type ShareTheme = 'orange' | 'dark' | 'worship' | 'auto';

const APP_ICON = require('../../../assets/images/ecc-icon-ios.png');
const IDEA_LOGO = require('../../../assets/images/logo-idea.webp');

const BG: Record<ShareTheme, string> = { orange: '#EA580C', dark: '#1C1C1E', worship: '#3B1609', auto: '#EA580C' };

/** Ukuran kartu (pt) + jumlah gambar jarak-jauh yang masih dimuat. */
export const CardCtx = createContext<{ size: number; onImgStart: () => void; onImgEnd: () => void }>({
  size: 360,
  onImgStart: () => {},
  onImgEnd: () => {},
});
const useK = () => useContext(CardCtx).size / 360;

/**
 * URL gambar dari server sering relatif (`/uploads/...`) — tanpa alamat server
 * gambar gagal dimuat dan kartu share tampil tanpa gambar hero.
 */
function absoluteUrl(u: string): string {
  if (/^(https?:|data:|file:)/i.test(u)) return u;
  return `${env.apiBaseUrl}${u.startsWith('/') ? '' : '/'}${u}`;
}

/** Rasio (lebar/tinggi) gambar jarak-jauh; null selama belum diketahui / gagal. */
function useImageRatio(rawUri?: string | null): number | null {
  const [ratio, setRatio] = useState<number | null>(null);
  useEffect(() => {
    setRatio(null);
    if (!rawUri) return;
    let alive = true;
    Image.getSize(
      absoluteUrl(rawUri),
      (w, h) => alive && w > 0 && h > 0 && setRatio(w / h),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [rawUri]);
  return ratio;
}

type HeroColor = { color: string; color2: string };
const colorCache = new Map<string, HeroColor | null>();

/**
 * 2.5.2 — warna dominan gambar hero dari server (`/public/image-color`).
 * undefined = sedang dimuat (tombol share menunggu), null = tidak tersedia
 * (latar bawaan). Hanya diambil saat tema `auto` dipakai.
 */
function useHeroColor(rawUri: string | null | undefined, enabled: boolean): HeroColor | null | undefined {
  const ctx = useContext(CardCtx);
  const src = rawUri ? absoluteUrl(rawUri) : null;
  const [val, setVal] = useState<HeroColor | null | undefined>(() => (src && colorCache.has(src) ? colorCache.get(src) : undefined));
  useEffect(() => {
    if (!enabled || !src) return;
    if (colorCache.has(src)) {
      setVal(colorCache.get(src));
      return;
    }
    let alive = true;
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      ctx.onImgEnd();
    };
    ctx.onImgStart();
    setVal(undefined);
    const timer = setTimeout(end, 6000);
    api
      .get<HeroColor | null>(`/public/image-color?src=${encodeURIComponent(src)}`, { skipAuth: true })
      .then((r) => {
        const c = r && /^#[0-9A-F]{6}$/i.test(r.color) && /^#[0-9A-F]{6}$/i.test(r.color2) ? r : null;
        colorCache.set(src, c);
        if (alive) setVal(c);
      })
      .catch(() => alive && setVal(null))
      .finally(() => {
        clearTimeout(timer);
        end();
      });
    return () => {
      alive = false;
      clearTimeout(timer);
      end();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, enabled]);
  return enabled ? val : null;
}

/** Warna latar kartu: tema `auto` → warna gambar (cadangan oranye). */
function frameColors(theme: ShareTheme, hero: HeroColor | null | undefined): { bg: string; bg2?: string } {
  if (theme === 'auto') return hero ? { bg: hero.color, bg2: hero.color2 } : { bg: BG.orange };
  return { bg: BG[theme] };
}

/**
 * Gambar sesuai rasio aslinya (kotak = rasio gambar → utuh, tanpa potong &
 * tanpa pinggiran). Selama rasio belum diketahui: versi lama (latar buram).
 */
function HeroImage({ uri, ratio, width, height }: { uri: string; ratio: number | null; width: number; height: number }) {
  if (ratio == null) return <FitImage uri={uri} width={width} height={height} />;
  return <NetImageContain uri={uri} style={{ width, height }} />;
}

/**
 * Gambar UTUH di dalam kotak (tidak terpotong): gambar penuh (contain) di atas
 * latar versi buram dari gambar yang sama, jadi sisa ruang tidak tampak kosong.
 * Poster portrait / landscape / persegi semuanya tampil lengkap.
 */
function FitImage({ uri: rawUri, width, height }: { uri: string; width: number; height: number }) {
  const uri = absoluteUrl(rawUri);
  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.25)' }}>
      <Image source={{ uri }} style={{ position: 'absolute', width, height, opacity: 0.55 }} resizeMode="cover" blurRadius={18} />
      <NetImageContain uri={rawUri} style={{ width, height }} />
    </View>
  );
}

/** Gambar jarak-jauh (contain) — melapor ke modal supaya tombol share baru aktif setelah termuat. */
function NetImageContain({ uri: rawUri, style }: { uri: string; style: object }) {
  const uri = absoluteUrl(rawUri);
  const ctx = useContext(CardCtx);
  const done = useRef(false);
  useEffect(() => {
    done.current = false;
    ctx.onImgStart();
    const t = setTimeout(() => finish(), 8000);
    return () => {
      clearTimeout(t);
      finish();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uri]);
  function finish() {
    if (done.current) return;
    done.current = true;
    ctx.onImgEnd();
  }
  return <Image source={{ uri }} style={style} resizeMode="contain" onLoadEnd={finish} onError={finish} />;
}

/**
 * Ukuran kotak yang mengikuti rasio gambar di dalam batas maxW × maxH
 * (gambar tidak dipotong & kotak tidak menyisakan ruang kosong berlebih).
 */
function fitBox(ratio: number | null, maxW: number, maxH: number, fallbackRatio: number) {
  const r = ratio ?? fallbackRatio;
  let w = maxW;
  let h = w / r;
  if (h > maxH) {
    h = maxH;
    w = h * r;
  }
  return { width: Math.round(w), height: Math.round(h) };
}

function Frame({
  theme,
  label,
  cta,
  children,
  colors,
}: {
  theme: ShareTheme;
  label: string;
  cta?: string;
  children: ReactNode;
  /** Ganti warna latar (tema `auto`): bg utama + bg2 untuk lingkaran bawah. */
  colors?: { bg: string; bg2?: string };
}) {
  const k = useK();
  const size = 360 * k;
  return (
    <View style={{ width: size, height: size, backgroundColor: colors?.bg ?? BG[theme], overflow: 'hidden' }}>
      <View style={{ position: 'absolute', right: -90 * k, top: -110 * k, width: 260 * k, height: 260 * k, borderRadius: 130 * k, backgroundColor: 'rgba(255,255,255,0.07)' }} />
      {colors?.bg2 ? (
        <View style={{ position: 'absolute', left: -120 * k, bottom: -150 * k, width: 380 * k, height: 380 * k, borderRadius: 190 * k, backgroundColor: colors.bg2, opacity: 0.85 }} />
      ) : null}
      <View style={{ position: 'absolute', left: -70 * k, bottom: -90 * k, width: 200 * k, height: 200 * k, borderRadius: 100 * k, backgroundColor: 'rgba(0,0,0,0.10)' }} />
      <View style={{ position: 'absolute', left: 20 * k, top: 18 * k, flexDirection: 'row', alignItems: 'center' }}>
        <Image source={APP_ICON} style={{ width: 26 * k, height: 26 * k, borderRadius: 6 * k }} />
        <View style={{ marginLeft: 7 * k }}>
          <Text style={{ color: '#fff', fontSize: 11 * k, fontWeight: '700' }}>Els App</Text>
          <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 7.5 * k, fontWeight: '500' }}>{label}</Text>
        </View>
      </View>
      <View style={{ position: 'absolute', left: 20 * k, right: 20 * k, top: 56 * k, bottom: 40 * k }}>{children}</View>
      {cta ? (
        <Text style={{ position: 'absolute', left: 20 * k, bottom: 16 * k, color: 'rgba(255,255,255,0.9)', fontSize: 8 * k, fontWeight: '600' }}>
          {cta}
        </Text>
      ) : null}
      <View
        style={{
          position: 'absolute',
          right: 20 * k,
          bottom: 13 * k,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: 'rgba(255,255,255,0.92)',
          paddingHorizontal: 6 * k,
          height: 13 * k,
        }}
      >
        <Text style={{ color: '#737373', fontSize: 5 * k, marginRight: 3 * k }}>Powered by</Text>
        <Image source={IDEA_LOGO} style={{ width: 20 * k, height: (20 * 43) / 128 * k }} resizeMode="contain" />
      </View>
    </View>
  );
}

const Placeholder = ({ theme, style }: { theme: ShareTheme; style: object }) => (
  <View style={[style, { backgroundColor: theme === 'dark' ? '#2A2A2D' : 'rgba(255,255,255,0.18)' }]} />
);

// ------------------------------------------------------------------ ayat

export function VerseShareCard({ theme, text, reference, label, cta }: { theme: ShareTheme; text: string; reference: string; label: string; cta: string }) {
  const k = useK();
  const long = text.length > 160;
  return (
    <Frame theme={theme} label={label} cta={cta}>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Text style={{ color: 'rgba(255,255,255,0.25)', fontSize: 64 * k, fontWeight: '700', lineHeight: 64 * k, marginBottom: -18 * k }}>“</Text>
        <Text
          style={{ color: '#fff', fontSize: (long ? 14 : 18) * k, fontWeight: '700', lineHeight: (long ? 20 : 25) * k }}
          numberOfLines={long ? 10 : 7}
          adjustsFontSizeToFit
        >
          {text}
        </Text>
        <View style={{ width: 26 * k, height: 2 * k, borderRadius: 1, backgroundColor: '#FDBA74', marginTop: 12 * k }} />
        <Text style={{ color: '#fff', fontSize: 11 * k, fontWeight: '700', marginTop: 8 * k }}>{reference}</Text>
      </View>
    </Frame>
  );
}

// ------------------------------------------------------------------ doa terjawab

/** Kesaksian doa terjawab + ayat (isi permohonan doa TIDAK ikut dibagikan). */
export function AnsweredPrayerShareCard({
  theme,
  title,
  testimony,
  verse,
  reference,
  label,
  cta,
}: {
  theme: ShareTheme;
  title: string;
  testimony: string;
  verse: string | null;
  reference: string;
  label: string;
  cta: string;
}) {
  const k = useK();
  const longT = testimony.length > 140;
  return (
    <Frame theme={theme} label={label} cta={cta}>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Text style={{ color: '#FDBA74', fontSize: 10 * k, fontWeight: '800', letterSpacing: 1.5 * k }}>{title.toUpperCase()}</Text>
        <Text
          style={{ color: '#fff', fontSize: (longT ? 13 : 16) * k, fontWeight: '700', lineHeight: (longT ? 18 : 22) * k, marginTop: 6 * k }}
          numberOfLines={longT ? 7 : 5}
          adjustsFontSizeToFit
        >
          {testimony}
        </Text>
        <View style={{ width: 26 * k, height: 2 * k, borderRadius: 1, backgroundColor: '#FDBA74', marginTop: 12 * k, marginBottom: 10 * k }} />
        {verse ? (
          <Text style={{ color: 'rgba(255,255,255,0.92)', fontSize: 10.5 * k, fontStyle: 'italic', lineHeight: 15 * k }} numberOfLines={5}>
            “{verse}”
          </Text>
        ) : null}
        <Text style={{ color: '#fff', fontSize: 10 * k, fontWeight: '700', marginTop: 6 * k }}>{reference}</Text>
      </View>
    </Frame>
  );
}

// ------------------------------------------------------------------ renungan / berita

export function ArticleShareCard({
  theme,
  label,
  cta,
  imageUrl,
  badge,
  title,
  excerpt,
}: {
  theme: ShareTheme;
  label: string;
  cta: string;
  imageUrl?: string | null;
  badge?: string | null;
  title: string;
  excerpt?: string | null;
}) {
  const k = useK();
  const ratio = useImageRatio(imageUrl);
  const hero = useHeroColor(imageUrl, theme === 'auto');
  const colors = frameColors(theme, hero);
  const badgeEl = badge ? (
    <View style={{ alignSelf: 'flex-start', backgroundColor: '#fff', paddingHorizontal: 6 * k, paddingVertical: 2 * k }}>
      <Text style={{ color: colors.bg === BG.dark ? '#C2410C' : colors.bg, fontSize: 7 * k, fontWeight: '700' }}>{badge}</Text>
    </View>
  ) : null;

  if (!imageUrl) {
    return (
      <Frame theme={theme} label={label} cta={cta} colors={colors}>
        <Placeholder theme={theme} style={{ width: '100%', height: 128 * k }} />
        {badgeEl ? <View style={{ marginTop: 9 * k }}>{badgeEl}</View> : null}
        <Text style={{ color: '#fff', fontSize: 16 * k, fontWeight: '700', lineHeight: 20 * k, marginTop: 7 * k }} numberOfLines={3}>
          {title}
        </Text>
        {excerpt ? (
          <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 8.5 * k, lineHeight: 12 * k, marginTop: 5 * k }} numberOfLines={3}>
            {excerpt}
          </Text>
        ) : null}
      </Frame>
    );
  }

  // Lebar (≥ 1,15): gambar penuh di atas. Portrait / persegi: gambar di kiri, teks di kanan.
  const wide = (ratio ?? 16 / 9) >= 1.15;
  if (wide) {
    const box = fitBox(ratio, 320 * k, 140 * k, 16 / 9);
    return (
      <Frame theme={theme} label={label} cta={cta} colors={colors}>
        <HeroImage uri={imageUrl} ratio={ratio} width={box.width} height={box.height} />
        {badgeEl ? <View style={{ marginTop: 9 * k }}>{badgeEl}</View> : null}
        <Text style={{ color: '#fff', fontSize: 16 * k, fontWeight: '700', lineHeight: 20 * k, marginTop: 7 * k }} numberOfLines={2}>
          {title}
        </Text>
        {excerpt ? (
          <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 8.5 * k, lineHeight: 12 * k, marginTop: 5 * k }} numberOfLines={2}>
            {excerpt}
          </Text>
        ) : null}
      </Frame>
    );
  }
  const box = fitBox(ratio, 150 * k, 264 * k, 4 / 5);
  return (
    <Frame theme={theme} label={label} cta={cta} colors={colors}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
        <HeroImage uri={imageUrl} ratio={ratio} width={box.width} height={box.height} />
        <View style={{ flex: 1, marginLeft: 12 * k }}>
          {badgeEl}
          <Text style={{ color: '#fff', fontSize: 15 * k, fontWeight: '700', lineHeight: 19 * k, marginTop: badge ? 7 * k : 0 }} numberOfLines={5}>
            {title}
          </Text>
          {excerpt ? (
            <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 8.5 * k, lineHeight: 12 * k, marginTop: 6 * k }} numberOfLines={7}>
              {excerpt}
            </Text>
          ) : null}
        </View>
      </View>
    </Frame>
  );
}

// ------------------------------------------------------------------ event

export function EventShareCard({
  theme,
  label,
  imageUrl,
  title,
  date,
  time,
  location,
  cabang,
  cta,
}: {
  theme: ShareTheme;
  label: string;
  imageUrl?: string | null;
  title: string;
  date: string;
  time?: string | null;
  location?: string | null;
  cabang?: string | null;
  cta: string;
}) {
  const k = useK();
  const ratio = useImageRatio(imageUrl);
  const hero = useHeroColor(imageUrl, theme === 'auto');
  const colors = frameColors(theme, hero);
  const accent = colors.bg === BG.dark ? '#C2410C' : colors.bg;
  const rows = [
    [Calendar, date],
    [Clock, time],
    [MapPin, location],
    [Church, cabang],
  ].filter((r) => !!r[1]) as [typeof Calendar, string][];
  const ctaEl = (
    <View
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        paddingHorizontal: 12 * k,
        height: 26 * k,
        marginTop: 10 * k,
      }}
    >
      <Ticket size={11 * k} color={accent} />
      <Text style={{ color: accent, fontSize: 9 * k, fontWeight: '700', marginLeft: 5 * k }}>{cta}</Text>
    </View>
  );

  // Poster lebar → gambar penuh di atas, info ringkas 2 kolom di bawah.
  const wide = !!imageUrl && (ratio ?? 3 / 2) >= 1.15;
  if (wide && imageUrl) {
    const box = fitBox(ratio, 320 * k, 130 * k, 3 / 2);
    return (
      <Frame theme={theme} label={label} colors={colors}>
        <HeroImage uri={imageUrl} ratio={ratio} width={box.width} height={box.height} />
        <Text style={{ color: '#fff', fontSize: 16 * k, fontWeight: '700', lineHeight: 20 * k, marginTop: 10 * k }} numberOfLines={2}>
          {title}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 * k, rowGap: 4 * k }}>
          {rows.map(([Icon, txt], i) => (
            <View key={i} style={{ width: '50%', flexDirection: 'row', alignItems: 'center', paddingRight: 6 * k }}>
              <Icon size={9 * k} color="#fff" />
              <Text style={{ color: '#fff', fontSize: 7.5 * k, fontWeight: '600', marginLeft: 4 * k, flex: 1 }} numberOfLines={1}>
                {txt}
              </Text>
            </View>
          ))}
        </View>
        {ctaEl}
      </Frame>
    );
  }

  // Poster portrait / persegi (atau tanpa gambar) → gambar setinggi kartu di kiri.
  const box = fitBox(ratio, 150 * k, 264 * k, 4 / 5);
  return (
    <Frame theme={theme} label={label} colors={colors}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
        {imageUrl ? (
          <HeroImage uri={imageUrl} ratio={ratio} width={box.width} height={box.height} />
        ) : (
          <Placeholder theme={theme} style={{ width: 150 * k, height: 188 * k }} />
        )}
        <View style={{ flex: 1, marginLeft: 12 * k }}>
          <Text style={{ color: '#fff', fontSize: 15 * k, fontWeight: '700', lineHeight: 19 * k }} numberOfLines={4}>
            {title}
          </Text>
          <View style={{ marginTop: 8 * k, gap: 6 * k }}>
            {rows.map(([Icon, txt], i) => (
              <View key={i}>
                <Icon size={10 * k} color="#fff" />
                <Text style={{ color: '#fff', fontSize: 8 * k, fontWeight: '600', marginTop: 2 * k }} numberOfLines={2}>
                  {txt}
                </Text>
              </View>
            ))}
          </View>
          {ctaEl}
        </View>
      </View>
    </Frame>
  );
}

// ------------------------------------------------------------------ worship

export function SongShareCard({
  theme = 'worship',
  label,
  coverUrl,
  title,
  subtitle,
  tracks,
  cta,
}: {
  /** `worship` (cokelat) atau `auto` (warna cover). */
  theme?: ShareTheme;
  label: string;
  coverUrl?: string | null;
  title: string;
  subtitle: string;
  /** Album: daftar lagu (maks 4 tampil). Lagu: kosongkan. */
  tracks?: string[];
  cta: string;
}) {
  const k = useK();
  const ratio = useImageRatio(coverUrl);
  const hero = useHeroColor(coverUrl, theme === 'auto');
  const colors = theme === 'auto' ? (hero ? { bg: hero.color, bg2: hero.color2 } : { bg: BG.worship }) : { bg: BG[theme] };
  // Cover mengikuti rasio aslinya (biasanya persegi) di dalam 158 × 210.
  const box = fitBox(ratio, 158 * k, 210 * k, 1);
  const coverStyle = { width: 158 * k, height: 158 * k };
  return (
    <Frame theme={theme} label={label} cta={tracks ? cta : undefined} colors={colors}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
        {coverUrl ? <HeroImage uri={coverUrl} ratio={ratio} width={box.width} height={box.height} /> : <Placeholder theme="orange" style={coverStyle} />}
        <View style={{ flex: 1, marginLeft: 14 * k }}>
          <Text style={{ color: '#fff', fontSize: 16 * k, fontWeight: '700', lineHeight: 20 * k }} numberOfLines={3}>
            {title}
          </Text>
          <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 8.5 * k, marginTop: 4 * k }} numberOfLines={2}>
            {subtitle}
          </Text>
          {tracks ? (
            <View style={{ marginTop: 10 * k, gap: 4 * k }}>
              {tracks.slice(0, 4).map((tr, i) => (
                <Text key={i} style={{ color: '#fff', opacity: 0.95 - i * 0.18, fontSize: 8.5 * k, fontWeight: '500' }} numberOfLines={1}>
                  {i + 1}  {tr}
                </Text>
              ))}
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14 * k }}>
              <View style={{ width: 30 * k, height: 30 * k, borderRadius: 15 * k, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
                <Play size={13 * k} color={colors.bg} fill={colors.bg} />
              </View>
              <Text style={{ color: '#fff', fontSize: 8.5 * k, fontWeight: '600', marginLeft: 7 * k }}>{cta}</Text>
            </View>
          )}
        </View>
      </View>
    </Frame>
  );
}

// ------------------------------------------------------------------ bagikan app

export function AppShareCard({ url, caption, stores }: { url: string; caption: string; stores: string }) {
  const k = useK();
  const size = 360 * k;
  return (
    <View style={{ width: size, height: size, backgroundColor: BG.orange, overflow: 'hidden', alignItems: 'center' }}>
      <View style={{ position: 'absolute', right: -90 * k, top: -110 * k, width: 260 * k, height: 260 * k, borderRadius: 130 * k, backgroundColor: 'rgba(255,255,255,0.07)' }} />
      <Image source={APP_ICON} style={{ width: 72 * k, height: 72 * k, borderRadius: 17 * k, marginTop: 36 * k }} />
      <Text style={{ color: '#fff', fontSize: 26 * k, fontWeight: '700', marginTop: 8 * k }}>Els App</Text>
      <View style={{ backgroundColor: '#fff', padding: 9 * k, marginTop: 14 * k }}>
        <QRCode value={url} size={92 * k} backgroundColor="#FFFFFF" color="#171717" />
      </View>
      <Text style={{ color: '#fff', fontSize: 10 * k, fontWeight: '600', marginTop: 9 * k }}>{caption}</Text>
      <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 8 * k, marginTop: 2 * k }}>{stores}</Text>
      <View
        style={{
          position: 'absolute',
          right: 20 * k,
          bottom: 13 * k,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: 'rgba(255,255,255,0.92)',
          paddingHorizontal: 6 * k,
          height: 13 * k,
        }}
      >
        <Text style={{ color: '#737373', fontSize: 5 * k, marginRight: 3 * k }}>Powered by</Text>
        <Image source={IDEA_LOGO} style={{ width: 20 * k, height: (20 * 43) / 128 * k }} resizeMode="contain" />
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ bible 365

export function Bible365ShareCard({
  theme,
  percent,
  day,
  streak,
  chapters,
  name,
}: {
  theme: ShareTheme;
  percent: number;
  day: number;
  streak: number;
  chapters: number;
  name: string;
}) {
  const k = useK();
  const r = 56 * k;
  const sw = 12 * k;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, percent));
  return (
    <Frame theme={theme} label="Bible 365">
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: (r + sw) * 2, height: (r + sw) * 2, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={(r + sw) * 2} height={(r + sw) * 2} style={{ position: 'absolute' }}>
            <Circle cx={r + sw} cy={r + sw} r={r} stroke={theme === 'dark' ? '#3A3A3D' : '#FDBA74'} strokeWidth={sw} fill="none" />
            <Circle
              cx={r + sw}
              cy={r + sw}
              r={r}
              stroke={theme === 'dark' ? '#F97316' : '#FFFFFF'}
              strokeWidth={sw}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${(circ * pct) / 100} ${circ}`}
              transform={`rotate(-90 ${r + sw} ${r + sw})`}
            />
          </Svg>
          <Text style={{ color: '#fff', fontSize: 28 * k, fontWeight: '700' }}>{Math.round(pct)}%</Text>
        </View>
        <View style={{ flex: 1, marginLeft: 18 * k }}>
          <Text style={{ color: '#fff', fontSize: 24 * k, fontWeight: '700' }}>Hari {day}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 11 * k, fontWeight: '500' }}>dari 365</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 * k }}>
            <Flame size={11 * k} color="#fff" />
            <Text style={{ color: '#fff', fontSize: 9 * k, fontWeight: '600', marginLeft: 5 * k }}>{streak} hari beruntun</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 5 * k }}>
            <BookOpen size={11 * k} color="#fff" />
            <Text style={{ color: '#fff', fontSize: 9 * k, fontWeight: '600', marginLeft: 5 * k }}>{chapters} / 1.189 pasal</Text>
          </View>
          {name ? (
            <Text style={{ color: '#fff', fontSize: 9 * k, fontWeight: '700', marginTop: 12 * k }} numberOfLines={1}>
              {name}
            </Text>
          ) : null}
        </View>
      </View>
    </Frame>
  );
}

