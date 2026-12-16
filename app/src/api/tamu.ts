/**
 * Tamu — teman non-anggota (tanpa akun) yang saya ajak, plus walk-in petugas.
 * Lihat docs/be-update-2026-10-14-tamu.md.
 */
import { api } from './client';

/** TIDAK_TERGABUNG (2026-12): server mengirimnya di `statusAsli`; `status` tetap salah satu dari 4 status lama (app lama). */
export type TamuStatus = 'DIUNDANG' | 'TERLIBAT' | 'FOLLOWUP' | 'TERDAFTAR' | 'TIDAK_TERGABUNG';

export type Tamu = {
  id: string;
  namaLengkap: string;
  noHp: string | null;
  kode: string | null;
  isReturning?: boolean;
  /** BE 2026-10-17 — dari GET /admin/me/tamu. */
  isTamu?: boolean;
  addedAt?: string;
  status?: TamuStatus;
  /** Status sebenarnya (termasuk TIDAK_TERGABUNG). Server lama: tidak ada → pakai `status`. */
  statusAsli?: TamuStatus;
  statusLabel?: string;
  kehadiran?: number;
  terakhirHadir?: string | null;
  /** Ibadah / event terakhir yang dihadiri. */
  terakhirAcara?: { jenis: 'IBADAH' | 'EVENT'; id: string; nama: string; tanggal: string } | null;
  /** Kehadiran di pertemuan homecell — terpisah dari ibadah/event. */
  kehadiranHomecell?: number;
  terakhirHomecell?: { id: string; nama: string; tanggal: string } | null;
  /** Petugas ECC yang mem-follow-up tamu ini (diatur admin). */
  followupBy?: { id: string; namaLengkap: string } | null;
  followupSejak?: string | null;
  /** 2.4.5 — VISITOR | NEW_COMER | null (belum ditentukan). */
  tamuKategori?: string | null;
};

/** Kategori yang dikirim saat menambah tamu (BELUM = belum ditentukan). */
export type TamuKategoriInput = 'BELUM' | 'NEW_COMER' | 'VISITOR';

export const listMyTamu = () => api.get<Tamu[]>('/admin/me/tamu');
export const addMyTamu = (body: { nama: string; noHp: string; kategori?: TamuKategoriInput }) => api.post<Tamu>('/admin/me/tamu', body);
export const removeMyTamu = (id: string) => api.delete<{ id: string }>(`/admin/me/tamu/${id}`);

export type WalkInBayar = 'TUNAI' | 'TRANSFER' | 'QRIS' | 'GRATIS';
export type WalkInResult = {
  jemaat: { id: string; namaLengkap: string };
  isMember: boolean;
  isReturningGuest?: boolean;
};

/** Petugas event — catat tamu walk-in langsung HADIR. */
export const walkInGuestEvent = (
  eventId: string,
  body: { nama: string; noHp: string; kategori?: TamuKategoriInput; pembayaran?: WalkInBayar; nominal?: number; force?: boolean },
) => api.post<WalkInResult>(`/admin/event/${eventId}/walk-in-guest`, body);

/** Petugas ibadah — catat tamu walk-in langsung hadir (bukan ibadah anak). */
export const walkInGuestIbadah = (body: { ibadahId: string; tanggalIbadah: string; nama: string; noHp: string; kategori?: TamuKategoriInput }) =>
  api.post<WalkInResult>('/admin/reservasi/walk-in-guest', body);

/** Tamu homecell (pemimpin / PIC area) — /admin/me/homecell/:id/tamu */
export type HomecellTamu = Tamu & {
  catatan: string | null;
  addedBy: { id: string; namaLengkap: string } | null;
};
export const listHomecellTamu = (homecellId: string) => api.get<HomecellTamu[]>(`/admin/me/homecell/${homecellId}/tamu`);
export const addHomecellTamu = (homecellId: string, body: { nama: string; noHp: string; catatan?: string; kategori?: TamuKategoriInput }) =>
  api.post<Tamu>(`/admin/me/homecell/${homecellId}/tamu`, body);
export const removeHomecellTamu = (homecellId: string, tamuId: string) =>
  api.delete<{ id: string }>(`/admin/me/homecell/${homecellId}/tamu/${tamuId}`);

/* ── Follow-up tamu (2.5.1) — tamu yang ditugaskan tim ECC kepada saya ── */

export type FollowupJejak = {
  jenis: 'IBADAH' | 'EVENT' | 'HOMECELL' | 'TAMU_SAYA';
  nama: string | null;
  tanggal: string;
  /** Yang mengajak / mencatat; null = datang sendiri / tidak diketahui. */
  oleh: string | null;
  walkIn: boolean;
  cabang: string | null;
};

export type FollowupTamu = {
  id: string;
  namaLengkap: string;
  noHp: string | null;
  kode: string | null;
  isTamu: boolean;
  cabang: { id: string; nama: string } | null;
  tamuKategori: string | null;
  status: TamuStatus;
  statusAsli?: TamuStatus;
  statusLabel: string;
  catatan: string | null;
  followupSejak: string | null;
  kehadiran: number;
  kehadiranHomecell: number;
  terakhirHadir: string | null;
  terakhirAcara: { jenis: 'IBADAH' | 'EVENT'; id: string; nama: string; tanggal: string } | null;
  jejak: FollowupJejak[];
};

export const listFollowupTamu = () => api.get<FollowupTamu[]>('/admin/me/tamu/followup');
export const updateFollowupTamu = (id: string, body: { status?: TamuStatus; catatan?: string | null }) =>
  api.patch<{ id: string; tamuStatus: string | null; catatan: string | null }>(`/admin/me/tamu/followup/${id}`, body);
