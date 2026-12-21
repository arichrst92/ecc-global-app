/**
 * Push / notifikasi masuk saat app terbuka → data terkait ditandai basi (2.5.2).
 * `invalidateQueries` hanya memuat ulang data layar yang sedang terbuka; sisanya diambil saat layarnya
 * dibuka. Kegagalan jaringan tidak dicoba ulang (markAutoRefresh → lib/autoRefresh.ts).
 */
import type { QueryClient } from '@tanstack/react-query';
import { markAutoRefresh } from '@/lib/autoRefresh';

/** Awalan jenis notifikasi → awalan queryKey yang terdampak. */
const MAP: [RegExp, string[][]][] = [
  [/^(IBADAH_|CKIDS_)/, [['my-reservasi'], ['ibadah']]],
  [/^EVENT_/, [['event'], ['event-tiket'], ['my-reservasi']]],
  [/^(MINISTRY_|GROUP_MEMBER_ADDED)/, [['ministry'], ['me']]],
  [/^HOMECELL_/, [['homecell']]],
  [/^GROUP_/, [['group']]],
  [/^PRAYER_/, [['prayer']]],
  [/^KONSELING_/, [['konseling']]],
  [/^KABAR_/, [['kabar']]],
  [/^KEUANGAN_/, [['keu']]],
  [/^FAMILY_/, [['family'], ['me']]],
  [/^(BRANCH_CHANGE_|SPIRITUAL_JOURNEY_)/, [['me']]],
  [/^TAMU_/, [['tamu']]],
  [/^FORM_/, [['event'], ['me']]],
  [/^(POINT_|GIFT_)/, [['ckids']]],
];

export function invalidateForNotif(qc: QueryClient, type: string | null | undefined): void {
  if (!type) return;
  const keys = MAP.filter(([re]) => re.test(type)).flatMap(([, k]) => k);
  if (!keys.length) return;
  markAutoRefresh();
  for (const queryKey of keys) void qc.invalidateQueries({ queryKey });
}
