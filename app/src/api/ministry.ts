/**
 * Ministry API — per BE patch 2026-05-22a (list + detail) + Phase 2
 * `backend-request-ministry-endpoints.md` item 4 RESOLVED 2026-08-03
 * (POST /admin/ministry/:id/join simple direct-join, skip approval flow).
 *
 * Pelayanan di BE schema = "Ministry" di mobile naming.
 */

import { api } from './client';
import { ApiError } from '@/types/api';
import type {
  MinistryListItem,
  MinistryDetail,
  MinistryJoinRequest,
} from '@/types/ministry';
import type {
  MinistrySchedule,
  MyEventDuty,
  MyMinistryAssignment,
} from '@/types/ministrySchedule';

/**
 * GET /admin/ministry — list semua ministry (pelayanan) yang aktif.
 * BE wraps response in `{ success, data }`; api client already unwraps,
 * sehingga return type langsung array.
 */
/** cabangId = cabang aktif di app → hanya ministry yang ada anggotanya di cabang itu. */
export function listMinistries(cabangId?: string | null) {
  return api.get<MinistryListItem[]>(
    cabangId ? `/admin/ministry?cabangId=${encodeURIComponent(cabangId)}` : '/admin/ministry',
  );
}

/**
 * GET /admin/ministry/:id — detail ministry + member list.
 * `myMembership` populated kalau current user adalah member.
 */
export function getMinistryDetail(id: string) {
  return api.get<MinistryDetail>(`/admin/ministry/${id}`);
}

/**
 * POST /admin/ministry/:id/join — direct join (status ACTIVE).
 * Per BE response 2026-08-03: skip approval flow, langsung ACTIVE.
 * - `roleId` optional — kalau kosong, BE pilih role level terendah (biasanya "Anggota")
 * - `motivasi` optional catatan untuk leader (in-app notif otomatis ke leader)
 *
 * Error responses:
 * - 400 kalau ministry.isActive=false ("Ministry ini tidak buka untuk join")
 * - 409 kalau user sudah member aktif (ALREADY_MEMBER)
 */
export type JoinMinistryPayload = {
  roleId?: string;
  motivasi?: string;
};

export type JoinMinistryResult = {
  membershipId: string;
  /** ACTIVE = direct join (BE lama). PENDING = menunggu approval leader
   *  (docs/backend-request-ministry-join-approval.md). */
  status: 'ACTIVE' | 'PENDING';
  ministry: { id: string; nama: string };
  posisi: string;
};

export function joinMinistry(id: string, payload: JoinMinistryPayload = {}) {
  return api.post<JoinMinistryResult>(
    `/admin/ministry/${id}/join`,
    payload,
  );
}

/**
 * GET /admin/ministry/:id/join-requests — request PENDING (leader only).
 * Graceful 404 → [] selama BE belum deploy (section leader tidak tampil).
 */
export async function listJoinRequests(id: string): Promise<MinistryJoinRequest[]> {
  try {
    return await api.get<MinistryJoinRequest[]>(
      `/admin/ministry/${id}/join-requests`,
      { suppressErrorReport: true },
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return [];
    throw err;
  }
}

/** POST .../join-requests/:reqId/approve — leader tentukan peran (wajib). */
export function approveJoinRequest(id: string, requestId: string, roleId: string) {
  return api.post<unknown>(
    `/admin/ministry/${id}/join-requests/${requestId}/approve`,
    { roleId },
  );
}

/** POST .../join-requests/:reqId/reject — alasan opsional. */
export function rejectJoinRequest(id: string, requestId: string, reason?: string) {
  return api.post<unknown>(
    `/admin/ministry/${id}/join-requests/${requestId}/reject`,
    reason ? { reason } : {},
  );
}

/** DELETE /admin/ministry/:id/join-request — pemohon batalkan request PENDING. */
export function cancelMyJoinRequest(id: string) {
  return api.delete<unknown>(`/admin/ministry/${id}/join-request`);
}

/**
 * GET /admin/ministry/:id/schedule?from&to — jadwal pelayanan/roster.
 * Per `docs/backend-request-ministry-schedule-roster.md` (2026-09-02).
 *
 * BE endpoint BELUM di-deploy saat fungsi ini ditulis. **Graceful 404
 * fallback**: kalau BE balas 404 (endpoint belum exist / route not found),
 * return `[]` alih-alih throw — supaya UI bisa silently hide section
 * sampai BE ready. Error lain (401/403/5xx) tetap di-throw supaya caller
 * (react-query) bisa handle normally.
 */
export async function getMinistrySchedule(
  id: string,
  from: string,
  to: string,
): Promise<MinistrySchedule[]> {
  try {
    const result = await api.get<{ schedules: MinistrySchedule[] }>(
      `/admin/ministry/${id}/schedule?from=${from}&to=${to}`,
    );
    return result.schedules;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return [];
    throw err;
  }
}

/**
 * GET /admin/me/ministry-schedule?from&to — jadwal pelayanan cross-ministry
 * untuk current user. Sama seperti `getMinistrySchedule`, graceful 404
 * fallback ke `[]` selama BE endpoint belum live.
 */
export async function getMyMinistrySchedule(
  from: string,
  to: string,
): Promise<MyMinistryAssignment[]> {
  try {
    const result = await api.get<{ assignments: MyMinistryAssignment[] }>(
      `/admin/me/ministry-schedule?from=${from}&to=${to}`,
    );
    return result.assignments;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return [];
    throw err;
  }
}

/**
 * Jadwal pelayanan lengkap saya: roster ibadah (`assignments`) + petugas
 * event (`events`) dalam rentang tanggal. Untuk layar "Jadwal Pelayanan Saya".
 */
export async function getMyServiceSchedule(
  from: string,
  to: string,
): Promise<{ assignments: MyMinistryAssignment[]; events: MyEventDuty[] }> {
  const r = await api.get<{ assignments: MyMinistryAssignment[]; events?: MyEventDuty[] }>(
    `/admin/me/ministry-schedule?from=${from}&to=${to}`,
  );
  return { assignments: r.assignments ?? [], events: r.events ?? [] };
}

// ------------------------------------------------------------------ Atur jadwal (2.4.6)

export type JadwalPerson = { id: string; namaLengkap: string; fotoUrl: string | null };
export type JadwalRole = { id: string; nama: string; level: number };
/** 2.5.0 — bagian/tugas petugas (snapshot nama dari server). */
export type TugasEntry = { kategoriId: string; kategori: string; ikon: string | null; tugasId: string | null; tugas: string | null };
export type TugasPilihan = { kategoriId: string; tugasId: string | null };
export type TugasKategori = { id: string; nama: string; ikon: string | null; tugas: { id: string; nama: string }[] };
/** canScanAttendance: akses scan check-in (absensi) di ibadah / event ini (BE 2026-12). */
export type JadwalPetugas = {
  id: string;
  jemaat: JadwalPerson;
  role: JadwalRole;
  canScanAttendance?: boolean;
  /** 2.5.0 — server lama tidak mengirim. */
  tugas?: TugasEntry[];
};
export type JadwalIbadah = {
  key: string;
  ibadahId: string;
  nama: string;
  jamMulai: string;
  jamSelesai: string;
  tanggal: string; // YYYY-MM-DD
  /** TANGGAL = susunan khusus tanggal ini; DEFAULT = ikut susunan tiap minggu. */
  source: 'TANGGAL' | 'DEFAULT';
  petugas: JadwalPetugas[];
  defaultPetugas: JadwalPetugas[];
};
export type JadwalEvent = {
  eventId: string;
  judul: string;
  tanggalMulai: string;
  tanggalSelesai: string | null;
  jamMulai: string | null;
  petugas: JadwalPetugas[];
};
export type MinistryJadwal = {
  pelayanan: {
    id: string;
    nama: string;
    ikon?: string | null;
    warna?: string | null;
    roles: JadwalRole[];
    /** 2.5.0 — pilihan Kategori → Tugas (kosong/tidak ada = fitur belum dipakai). */
    tugasKategori?: TugasKategori[];
  };
  cabang: { id: string; nama: string }[];
  cabangId: string | null;
  ibadah: JadwalIbadah[];
  events: JadwalEvent[];
  members: { jemaat: JadwalPerson & { cabang: { id: string; nama: string } }; role: JadwalRole }[];
};
export type PetugasInput = {
  jemaatId: string;
  pelayananRoleId: string;
  canScanAttendance?: boolean;
  /** 2.5.0 — tidak dikirim = pertahankan; [] = kosongkan. */
  tugas?: TugasPilihan[];
};

/** "Sound › Mixer, Multimedia" */
export const tugasText = (list?: TugasEntry[] | null) =>
  (list ?? []).map((t) => (t.tugas ? `${t.kategori} › ${t.tugas}` : t.kategori)).join(', ');

/** GET /admin/ministry/:id/jadwal — hanya pemegang otoritas (per cabang). */
export function getMinistryJadwal(
  id: string,
  cabangId?: string | null,
  /** 2.5.2 — dibuka dari detail ibadah / event: pastikan pertemuan / event itu ikut termuat. */
  focus?: { tanggal?: string | null; eventId?: string | null },
) {
  const qs = new URLSearchParams();
  if (cabangId) qs.set('cabangId', cabangId);
  if (focus?.tanggal) qs.set('tanggal', focus.tanggal);
  if (focus?.eventId) qs.set('eventId', focus.eventId);
  const s = qs.toString();
  return api.get<MinistryJadwal>(`/admin/ministry/${id}/jadwal${s ? `?${s}` : ''}`);
}

/** 2.5.2 — kartu "Anda koordinator" di detail ibadah / event. */
export type KoordinatorItem = {
  pelayanan: { id: string; nama: string; ikon: string | null; warna: string | null };
  jumlah: number;
  nama: string[];
};
export type KoordinatorSlots = { cabangId: string | null; tanggal: string | null; items: KoordinatorItem[] };

export function getKoordinatorSlots(target: { ibadahId: string; tanggal?: string | null } | { eventId: string }) {
  const qs = new URLSearchParams();
  if ('ibadahId' in target) {
    qs.set('ibadahId', target.ibadahId);
    if (target.tanggal) qs.set('tanggal', target.tanggal.slice(0, 10));
  } else qs.set('eventId', target.eventId);
  return api.get<KoordinatorSlots>(`/admin/ministry/koordinator?${qs.toString()}`);
}

/** PUT jadwal ibadah: scope TANGGAL (tanggal ini saja), DEFAULT (tiap jadwal), RESET (kembali ke default). */
export function saveIbadahJadwal(
  id: string,
  ibadahId: string,
  body: { tanggal: string; scope: 'TANGGAL' | 'DEFAULT' | 'RESET'; petugas: PetugasInput[] },
) {
  return api.put<{ ok: true }>(`/admin/ministry/${id}/jadwal/ibadah/${ibadahId}`, body);
}

/** PUT jadwal event (ganti seluruh petugas pelayanan ini di event tsb). */
export function saveEventJadwal(id: string, eventId: string, petugas: PetugasInput[]) {
  return api.put<{ ok: true }>(`/admin/ministry/${id}/jadwal/event/${eventId}`, { petugas });
}

// ------------------------------------------------------------------ Pendaftaran (2.4.6)

export type PendaftaranCabang = {
  cabangId: string;
  cabangNama: string;
  status: 'MENERIMA' | 'BUKA' | 'TUTUP';
  catatan: string | null;
  tutupOtomatis: string | null;
};

/** GET /admin/ministry/:id/pendaftaran — cabang otoritas saya. */
export function getMinistryPendaftaran(id: string) {
  return api.get<PendaftaranCabang[]>(`/admin/ministry/${id}/pendaftaran`);
}

/** PUT /admin/ministry/:id/pendaftaran/:cabangId */
export function saveMinistryPendaftaran(
  id: string,
  cabangId: string,
  body: { isOpen: boolean; catatan?: string | null; tutupOtomatis?: string | null },
) {
  return api.put<{ ok: true }>(`/admin/ministry/${id}/pendaftaran/${cabangId}`, body);
}
