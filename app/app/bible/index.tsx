import { WorshipInviteBanner } from '@/components/worship/WorshipInviteBanner';
import { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  ChevronRight,
  Languages,
  NotebookPen,
  Share2,
  Sparkles,
 Flame } from 'lucide-react-native';

import { useBibleStore } from '@/stores/bible.store';
import { openShareCard } from '@/features/share/shareStore';
import { useQuery } from '@tanstack/react-query';
import { BIBLE365_KEY, getBible365 } from '@/api/bible365';
import { useAuthStore } from '@/stores/auth.store';
import {
  BIBLE_BOOK_BY_ID,
  NT_BOOKS,
  OT_BOOKS,
} from '@/data/bible-books';
import { getVerseOfDay } from '@/data/bible-verses-of-day';
import { BIBLE_VERSIONS, BIBLE_VERSION_BY_CODE, getVerse, preloadVersion } from '@/data/bible';
import { useBookNames } from '@/utils/bibleNames';
import type { BibleBook, Testament } from '@/types/bible';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

/**
 * Bible home — verse of day + continue reading + browse OT/NT + bookmarks.
 *
 * Bundle full content: BIMK (Indonesian) + KJV (English). Verse of day teks
 * fall back ke curated text di bible-verses-of-day.ts kalau bundled version
 * tidak punya ayat-nya.
 */
export default function BibleHomeScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const router = useRouter();
  const lastRead = useBibleStore((s) => s.lastRead);
  const bookmarks = useBibleStore((s) => s.bookmarks);
  const selectedVersionCode = useBibleStore((s) => s.selectedVersionCode);
  const setSelectedVersion = useBibleStore((s) => s.setSelectedVersion);
  const versionMeta = BIBLE_VERSION_BY_CODE.get(selectedVersionCode);
  const names = useBookNames();

  // Preload versi terpilih di background supaya UX tidak lag saat user tap
  // chapter pertama kali (versi JSON di-lazy-load — lihat src/data/bible/index.ts).
  useEffect(() => {
    preloadVersion(selectedVersionCode);
  }, [selectedVersionCode]);

  // Pakai teks dari bundled version kalau available; fall back ke curated text
  const verseOfDayBase = useMemo(() => getVerseOfDay(), []);
  const [verseOfDay, setVerseOfDay] = useState(verseOfDayBase);

  useEffect(() => {
    let cancelled = false;
    getVerse(
      selectedVersionCode,
      verseOfDayBase.bookId,
      verseOfDayBase.bab,
      verseOfDayBase.ayat,
    ).then((fromBundle) => {
      if (!cancelled) {
        setVerseOfDay({
          ...verseOfDayBase,
          teks: fromBundle?.teks ?? verseOfDayBase.teks,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedVersionCode, verseOfDayBase]);

  const [tab, setTab] = useState<Testament>('NT');
  const isGuest = useAuthStore((s) => s.isGuest);
  const b365Q = useQuery({ queryKey: BIBLE365_KEY, queryFn: getBible365, enabled: !isGuest, staleTime: 30_000 });
  const b365 = b365Q.data?.plan ?? null;

  function shareVerse() {
    const book = BIBLE_BOOK_BY_ID.get(verseOfDay.bookId);
    if (!book) return;
    const versionLabel = versionMeta?.shortName ?? selectedVersionCode;
    const reference = `${names.name(book)} ${verseOfDay.bab}:${verseOfDay.ayat} · ${versionLabel}`;
    openShareCard({
      kind: 'verse',
      label: t('sharecard.label_verse_of_day'),
      text: verseOfDay.teks,
      reference,
      caption: `"${verseOfDay.teks}"\n\n— ${names.name(book)} ${verseOfDay.bab}:${verseOfDay.ayat} (${versionLabel})\n\n${t('common.share_signature')}`,
    });
  }

  const lastReadBook = lastRead ? BIBLE_BOOK_BY_ID.get(lastRead.bookId) : null;

  return (
    <View className="flex-1 bg-neutral-50">
      <View {...gx('bg-brand-500 rounded-b-3xl')}>
        <SafeAreaView edges={['top']}>
          <View className="px-4 py-2 flex-row items-center">
            <Pressable
              onPress={() => goBack(router)}
              className="w-10 h-10 items-center justify-center"
            >
              <ArrowLeft size={20} color="#fff" />
            </Pressable>
            <View className="flex-1">
              <Text className="text-base font-bold text-white">{t('bible.title')}</Text>
              <Text className="text-xs text-white/80">{t('bible.subtitle')}</Text>
            </View>
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: insets.bottom + 32 }}
      >
        {/* Baca sambil mendengarkan ECC Worship */}
        <WorshipInviteBanner className="mb-4" />

        {/* Versi Alkitab — dipilih di sini (berlaku untuk semua bacaan) */}
        <View className="bg-card rounded-2xl p-3 border border-neutral-100 mb-4">
          <View className="flex-row items-center gap-2 mb-2 px-1">
            <View {...gx('w-6 h-6 rounded-lg bg-brand-500 items-center justify-center')}><Languages size={13} color="#FFFFFF" /></View>
            <Text className="text-xs font-bold text-neutral-500 uppercase tracking-wider">{t('bible.choose_version')}</Text>
          </View>
          <View className="flex-row gap-2">
            {BIBLE_VERSIONS.map((v) => {
              const active = v.code === selectedVersionCode;
              return (
                <Pressable
                  key={v.code}
                  onPress={() => setSelectedVersion(v.code)}
                  className={`flex-1 rounded-xl px-3 py-2.5 border ${active ? 'bg-brand-50 border-brand-400' : 'bg-card border-neutral-200'}`}
                >
                  <View className="flex-row items-center justify-between">
                    <Text className={`text-sm font-bold ${active ? 'text-brand-700' : 'text-neutral-800'}`}>{v.shortName}</Text>
                    {active ? <Check size={16} color="#EA580C" /> : null}
                  </View>
                  <Text className="text-[11px] text-neutral-500 mt-0.5" numberOfLines={1}>
                    {v.fullName}
                  </Text>
                  <Text className="text-[10px] text-neutral-400 mt-0.5">
                    {v.language === 'en' ? 'English' : 'Bahasa Indonesia'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Bible 365 — program baca 365 hari (login saja) */}
        {!isGuest ? (
          <Pressable
            onPress={() => router.push('/bible365' as never)}
            className="rounded-2xl p-4 mb-4 border border-brand-200 bg-brand-50"
          >
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <View {...gx('w-7 h-7 rounded-lg bg-brand-500 items-center justify-center')}><BookOpen size={14} color="#FFFFFF" /></View>
                <Text className="text-sm font-bold text-brand-700">Bible 365</Text>
              </View>
              {b365 ? (
                <Text className="text-xs font-semibold text-brand-700">
                  {t('b365.day_of', { day: b365.today })}
                </Text>
              ) : null}
            </View>
            {b365 ? (
              <>
                <View className="h-2 rounded-full bg-brand-100 mt-3 overflow-hidden">
                  <View {...gx('h-full rounded-full bg-brand-500', { width: `${Math.min(100, b365.percent)}%` })} />
                </View>
                <View className="flex-row justify-between mt-1.5">
                  <Text className="text-[11px] text-brand-800">{t('b365.percent', { p: b365.percent })}</Text>
                  <View className="flex-row items-center gap-1">
                    <Flame size={12} color={nc('#C2410C')} />
                    <Text className="text-[11px] text-brand-800">{t('b365.streak_n', { n: b365.streak })}</Text>
                  </View>
                </View>
                <View {...gx('mt-3 rounded-xl py-2 items-center bg-brand-500')}>
                  <Text className="text-sm font-bold text-white">{t('b365.read_today')}</Text>
                </View>
              </>
            ) : (
              <Text className="text-xs text-neutral-600 mt-2 leading-relaxed">{t('b365.card_cta')}</Text>
            )}
          </Pressable>
        ) : null}

        {/* Verse of day */}
        <View className="bg-card rounded-2xl p-5 border border-brand-100 mb-4">
          <View className="flex-row items-center gap-2 mb-3">
            <View {...gx('w-7 h-7 rounded-lg bg-brand-500 items-center justify-center')}><Sparkles size={14} color="#FFFFFF" /></View>
            <Text className="text-xs font-bold text-brand-700 uppercase tracking-wider">
              {t('bible.verse_of_day')}
            </Text>
          </View>
          <Text className="text-base text-neutral-800 leading-relaxed italic">
            "{verseOfDay.teks}"
          </Text>
          <View className="flex-row items-center justify-between mt-3 pt-3 border-t border-neutral-100">
            <Pressable
              onPress={() => {
                const book = BIBLE_BOOK_BY_ID.get(verseOfDay.bookId);
                if (book) router.push(`/bible/${book.id}/${verseOfDay.bab}`);
              }}
            >
              <Text className="text-sm font-bold text-brand-700">
                {(() => { const b = BIBLE_BOOK_BY_ID.get(verseOfDay.bookId); return b ? names.name(b) : ''; })()} {verseOfDay.bab}:
                {verseOfDay.ayat}
              </Text>
            </Pressable>
            <Pressable
              onPress={shareVerse}
              {...gx('w-9 h-9 rounded-full bg-brand-500 items-center justify-center')}
            >
              <Share2 size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        {/* Continue reading */}
        {lastRead && lastReadBook ? (
          <Pressable
            onPress={() => router.push(`/bible/${lastRead.bookId}/${lastRead.bab}`)}
            {...gx('bg-brand-500 rounded-2xl p-4 flex-row items-center gap-3 mb-4')}
          >
            <View className="w-12 h-12 rounded-xl bg-white/20 items-center justify-center">
              <BookOpen size={22} color="#fff" />
            </View>
            <View className="flex-1">
              <Text className="text-xs text-white/80">{t('bible.continue_reading')}</Text>
              <Text className="text-base font-bold text-white">
                {names.name(lastReadBook)} {lastRead.bab}
              </Text>
            </View>
            <ChevronRight size={20} color="#fff" />
          </Pressable>
        ) : null}

        {/* Catatan saya (khotbah, renungan, ayat) */}
        {!isGuest ? (
          <Pressable
            onPress={() => router.push('/catatan' as never)}
            className="bg-card rounded-2xl p-4 flex-row items-center gap-3 border border-neutral-100 mb-4"
          >
            <View {...gx('w-12 h-12 rounded-xl bg-emerald-500 items-center justify-center')}>
              <NotebookPen size={22} color="#FFFFFF" />
            </View>
            <View className="flex-1">
              <Text className="text-base font-bold text-neutral-900">{t('catatan.title')}</Text>
              <Text className="text-xs text-neutral-500 mt-0.5" numberOfLines={2}>
                {t('catatan.menu_sub')}
              </Text>
            </View>
            <ChevronRight size={16} color={nc('#A3A3A3')} />
          </Pressable>
        ) : null}

        {/* Bookmarks */}
        {bookmarks.length > 0 ? (
          <Pressable
            onPress={() => router.push('/bible/bookmarks')}
            className="bg-card rounded-2xl p-4 flex-row items-center gap-3 border border-neutral-100 mb-4"
          >
            <View {...gx('w-12 h-12 rounded-xl bg-amber-500 items-center justify-center')}>
              <Bookmark size={22} color="#FFFFFF" />
            </View>
            <View className="flex-1">
              <Text className="text-base font-bold text-neutral-900">
                {t('bible.bookmarks_title')}
              </Text>
              <Text className="text-xs text-neutral-500 mt-0.5">
                {bookmarks.length} {t('bible.bookmark').toLowerCase()}
              </Text>
            </View>
            <ChevronRight size={16} color={nc('#A3A3A3')} />
          </Pressable>
        ) : null}

        {/* OT/NT tabs */}
        <View className="flex-row bg-card rounded-2xl p-1 border border-neutral-100 mb-3">
          <Pressable
            onPress={() => setTab('OT')}
            {...gx(`flex-1 py-2.5 items-center rounded-xl ${
              tab === 'OT' ? 'bg-brand-500' : ''
            }`)}
          >
            <Text
              className={`text-sm font-bold ${
                tab === 'OT' ? 'text-white' : 'text-neutral-600'
              }`}
            >
              {names.tc('bible.browse_ot')} · {OT_BOOKS.length}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTab('NT')}
            {...gx(`flex-1 py-2.5 items-center rounded-xl ${
              tab === 'NT' ? 'bg-brand-500' : ''
            }`)}
          >
            <Text
              className={`text-sm font-bold ${
                tab === 'NT' ? 'text-white' : 'text-neutral-600'
              }`}
            >
              {names.tc('bible.browse_nt')} · {NT_BOOKS.length}
            </Text>
          </Pressable>
        </View>

        {/* Books list */}
        <View className="gap-1.5">
          {(tab === 'OT' ? OT_BOOKS : NT_BOOKS).map((book) => (
            <BookRow
              key={book.id}
              book={book}
              onPress={() => router.push(`/bible/${book.id}`)}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function BookRow({ book, onPress }: { book: BibleBook; onPress: () => void }) {
  const names = useBookNames();
  return (
    <Pressable
      onPress={onPress}
      className="bg-card rounded-xl px-4 py-3 flex-row items-center gap-3 border border-neutral-100"
    >
      <View {...gx('w-9 h-9 rounded-lg bg-brand-500 items-center justify-center')}>
        <Text className="text-[10px] font-bold text-white" numberOfLines={1}>{names.abbr(book)}</Text>
      </View>
      <View className="flex-1">
        <Text className="text-sm font-semibold text-neutral-900">{names.name(book)}</Text>
        <Text className="text-xs text-neutral-500 mt-0.5">
          {names.tc('bible.chapters_count', { count: book.totalBab })}
        </Text>
      </View>
      <ChevronRight size={14} color={nc('#A3A3A3')} />
    </Pressable>
  );
}
