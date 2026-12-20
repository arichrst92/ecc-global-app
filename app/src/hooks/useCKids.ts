/**
 * React Query hooks untuk CKids Tab.
 * Per BE notice ckids-mobile-tab 2026-08-01 + BE response 2026-08-03
 * (endpoint /admin/me/children-points + /admin/me/children-redeem-history live).
 */

import { useScreenInterval } from '@/hooks/useScreenInterval';
import { useAuthStore } from '@/stores/auth.store';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import {
  getMyChildrenPoints,
  listHadiah,
  getChildRedeemHistory,
  getChildPointHistory,
} from '@/api/ckids';
import { listFamily } from '@/api/family';
import { isCkidsAge } from '@/utils/ckidsAge';
import type { ChildGroupedBalance } from '@/types/ckids';
import type { FamilyRelation } from '@/types/family';

// Reuse family query key supaya invalidate dari useRegisterNewFamily /
// useLinkByKode juga reach useMyChildren cache (bukan cache terpisah).
const FAMILY_QUERY_KEY = ['family', 'list'] as const;

export const CKIDS_KEYS = {
  all: ['ckids'] as const,
  /** Alias ke FAMILY_QUERY_KEY — share cache dgn useMyFamily supaya
   *  invalidate dari mutation family (add/link/unlink) auto reach CKids
   *  tab. Fix M50: sebelumnya cache terpisah, add anak → CKids tetap kosong. */
  myChildren: (): readonly ['family', 'list'] => FAMILY_QUERY_KEY,
  childrenPoints: () => [...CKIDS_KEYS.all, 'children-points'] as const,
  hadiah: (cabangId?: string) => [...CKIDS_KEYS.all, 'hadiah', cabangId] as const,
  redeemHistory: (jemaatId: string) =>
    [...CKIDS_KEYS.all, 'redeem-history', jemaatId] as const,
};

/**
 * List anak dari family relations user (via existing /admin/me/family).
 *
 * Defensive filter — check EITHER:
 * - `role === 'CHILD'` (broad enum backward compat), ATAU
 * - `tipeRelasi.nama` include 'Anak' (post refactor 2026-08-02 granular:
 *   'Anak Laki-Laki', 'Anak Perempuan', 'Anak')
 *
 * Kalau BE inconsistent (mis. row lama role='CHILD' + row baru tipeRelasi
 * only), filter tetap catch keduanya.
 */
export function useMyChildren() {
  const isGuest = useAuthStore((st) => st.isGuest);
  const query = useQuery({
    queryKey: CKIDS_KEYS.myChildren(),
    queryFn: listFamily,
    staleTime: 5 * 60_000,
    enabled: !isGuest, // mode tamu tidak punya keluarga → jangan panggil API
  });

  const children = useMemo(
    () =>
      (query.data ?? []).filter((f: FamilyRelation) => {
        const tipeNama = f.tipeRelasi?.nama?.toLowerCase() ?? '';
        const isChild = f.role === 'CHILD' || tipeNama.includes('anak');
        // CKids hanya untuk anak 13 tahun ke bawah — anak dewasa tidak tampil.
        return isChild && isCkidsAge(f.jemaat);
      }),
    [query.data],
  );

  // Query dimatikan untuk tamu → isPending TanStack tetap true; anggap selesai & kosong.
  const isPending = isGuest ? false : query.isPending;
  return {
    ...query,
    isPending,
    children: isGuest ? [] : children,
    isEmpty: isGuest || (!query.isPending && children.length === 0),
  };
}

/**
 * Get point balances semua anak — dedicated endpoint live 2026-08-03.
 * BE cache-control 60s — mobile bisa cache selaras.
 */
/** Jenis notifikasi yang mengubah point / riwayat CKids → cache CKids dimuat ulang. */
export const CKIDS_NOTIF_TYPES = new Set(['POINT_EARNED', 'POINT_ADJUSTED', 'GIFT_REDEEMED', 'CKIDS_CHECKIN', 'CKIDS_PICKUP']);

export function useMyChildrenPoints() {
  // Tab CKids kini selalu tampil (juga untuk tamu) → jangan panggil API tanpa akun.
  const isGuest = useAuthStore((st) => st.isGuest);
  // Point bisa berubah dari HP lain (check-in petugas, tukar di stall) → selama layar CKids
  // dilihat dimuat ulang tiap 30 detik; selalu dimuat ulang saat layar dibuka.
  const interval = useScreenInterval(30_000);
  return useQuery({
    queryKey: CKIDS_KEYS.childrenPoints(),
    queryFn: getMyChildrenPoints,
    staleTime: 10_000,
    refetchOnMount: 'always',
    refetchInterval: interval,
    enabled: !isGuest,
  });
}

/**
 * Group balances by anak — supaya UI bisa tampil "Budi Junior: 150pts (Bandung) + 50pts (Jakarta)".
 * Compose dari raw children-points list.
 */
export function useMyChildrenGroupedBalances(): {
  isPending: boolean;
  isError: boolean;
  data: ChildGroupedBalance[];
} {
  const balancesQuery = useMyChildrenPoints();

  const grouped = useMemo<ChildGroupedBalance[]>(() => {
    const raw = balancesQuery.data ?? [];
    const map = new Map<string, ChildGroupedBalance>();
    for (const row of raw) {
      const existing = map.get(row.anak.id);
      if (existing) {
        existing.balances.push({
          cabang: row.cabang,
          balance: row.balance,
          lastUpdate: row.lastUpdate,
        });
        existing.totalBalance += row.balance;
      } else {
        map.set(row.anak.id, {
          anak: row.anak,
          balances: [
            {
              cabang: row.cabang,
              balance: row.balance,
              lastUpdate: row.lastUpdate,
            },
          ],
          totalBalance: row.balance,
        });
      }
    }
    return Array.from(map.values());
  }, [balancesQuery.data]);

  return {
    isPending: balancesQuery.isPending,
    isError: balancesQuery.isError,
    data: grouped,
  };
}

/**
 * Daftar anak (dari /admin/me/family) + saldo poin (opsional, dari
 * /admin/me/children-points). Dipakai layar QR C-Kids.
 *
 * Kenapa tidak cukup children-points saja: endpoint itu (a) skip anak yang
 * belum punya poin, dan (b) hanya cari relasi LANGSUNG requester → anak.
 * Akun pasangan yang melihat anak via relasi pasangan dapat `[]` → QR tidak
 * bisa tampil, padahal kode QR anak sudah ada di data keluarga.
 */
export function useMyChildrenWithBalances(): {
  isPending: boolean;
  data: ChildGroupedBalance[];
} {
  const { children, isPending } = useMyChildren();
  const balances = useMyChildrenGroupedBalances();

  const data = useMemo<ChildGroupedBalance[]>(
    () =>
      children.map((rel) => {
        const b = balances.data.find((x) => x.anak.id === rel.jemaat.id);
        return (
          b ?? {
            anak: {
              id: rel.jemaat.id,
              namaLengkap: rel.jemaat.namaLengkap,
              fotoUrl: rel.jemaat.fotoUrl,
              kode: rel.jemaat.kode,
            },
            balances: [],
            totalBalance: 0,
          }
        );
      }),
    [children, balances.data],
  );

  return { isPending: isPending || balances.isPending, data };
}

/** Katalog hadiah cabang tertentu. */
export function useHadiahKatalog(cabangId: string | undefined) {
  return useQuery({
    queryKey: CKIDS_KEYS.hadiah(cabangId),
    queryFn: () => listHadiah({ cabangId, isActive: true, limit: 50 }),
    enabled: !!cabangId,
    staleTime: 5 * 60_000,
  });
}

/**
 * History redeem per anak — dedicated parent-scoped endpoint live 2026-08-03.
 * BE guard verify jemaatId sebagai anak requester (via JemaatRelasi) → 403
 * kalau bukan.
 */
export function useChildRedeemHistory(jemaatId: string | undefined, limit = 50) {
  const historyInterval = useScreenInterval(30_000);
  return useQuery({
    queryKey: CKIDS_KEYS.redeemHistory(jemaatId ?? ''),
    refetchInterval: historyInterval,
    queryFn: () => getChildRedeemHistory(jemaatId!, limit),
    enabled: !!jemaatId,
    staleTime: 10_000,
  });
}

/** Riwayat point anak di cabang yang ditampilkan (2.5.2) — ikut dimuat ulang saat layar CKids dilihat. */
export function useChildPointHistory(jemaatId: string | undefined, cabangId: string | null | undefined, limit: number) {
  const interval = useScreenInterval(30_000);
  return useQuery({
    queryKey: [...CKIDS_KEYS.all, 'point-history', jemaatId ?? '', cabangId ?? '', limit] as const,
    queryFn: () => getChildPointHistory(jemaatId!, cabangId, limit),
    enabled: !!jemaatId,
    staleTime: 10_000,
    refetchInterval: interval,
    placeholderData: (prev) => prev,
  });
}
