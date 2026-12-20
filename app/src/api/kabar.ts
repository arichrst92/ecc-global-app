/**
 * Kabar Jemaat / Kabarkan ke gereja (2.5.2) — /admin/me/kabar.
 * Kabar sakit, duka, melahirkan → pastor zona, PIC zona, pemimpin & anggota
 * homecell (tanpa homecell → admin cabang). Data pribadi: tidak masuk laporan / Elsa.
 */
import { api } from './client';

const B = '/admin/me/kabar';

export type KabarJenis = 'SAKIT' | 'DUKA' | 'MELAHIRKAN' | 'LAINNYA';
export type KabarStatus = 'BARU' | 'DIDOAKAN' | 'DIKUNJUNGI' | 'DITUTUP';
export type KabarPeran = 'PELAPOR' | 'PASTOR' | 'PIC_ZONA' | 'PEMIMPIN' | 'DITERUSKAN' | 'ANGGOTA' | 'ADMIN';

export type KabarRingkas = {
  id: string;
  jenis: KabarJenis;
  jenisLabel: string;
  pelapor: string;
  untuk: { nama: string; relasi: string | null } | null;
  sejak: string;
  ringkasan: string;
  status: KabarStatus;
  jumlahDoa: number;
  createdAt: string;
};
export type KabarList = {
  milikSaya: KabarRingkas[];
  untukSaya: KabarRingkas[];
  homecell: (KabarRingkas & { sayaMendoakan: boolean })[];
};

export type KabarPenerimaRencana = {
  homecell: { id: string; nama: string } | null;
  zona: { id: string; nama: string } | null;
  cabang: string | null;
  pemimpin: { jemaatId: string; nama: string; fotoUrl: string | null; peran: string; peranLabel: string }[];
  jumlahAnggota: number;
  keAdmin: boolean;
};

export type KabarDetail = {
  id: string;
  jenis: KabarJenis;
  jenisLabel: string;
  sejak: string;
  keterangan: string;
  pelapor: { id: string; nama: string; fotoUrl: string | null } | null;
  untuk: { id: string; nama: string; relasi: string | null } | null;
  bersediaDikunjungi: boolean;
  lokasi: string | null;
  waNumber: string | null;
  infoHomecell: boolean;
  status: KabarStatus;
  homecell: { nama: string; zona: string } | null;
  cabang: string | null;
  tanpaHomecell: boolean;
  createdAt: string;
  ditutupAt: string | null;
  /** Tutup otomatis (server 2026-12): tanggal ditutup bila tanpa tindak lanjut / perpanjang. */
  autoTutupAt?: string | null;
  autoTutupHari?: number;
  ditutupOtomatis?: boolean;
  peranSaya: KabarPeran;
  penerima: { jemaatId: string; nama: string; peran: string; peranLabel: string; dibaca: boolean }[];
  anggotaDiberitahu: number;
  timeline: { id: string; jenis: 'DIDOAKAN' | 'DIKUNJUNGI' | 'CATATAN' | 'DITERUSKAN' | 'DITUTUP' | 'DIPERPANJANG'; isi: string | null; oleh: string | null; at: string }[];
  doa: { jumlah: number; saya: boolean; contoh: string[] };
  bisa: { tindak: boolean; tutup: boolean; doa: boolean; perpanjang?: boolean };
};

export type KabarBaru = {
  jenis: KabarJenis;
  untukJemaatId: string | null;
  sejak: string;
  keterangan: string;
  bersediaDikunjungi: boolean;
  lokasi: string | null;
  infoHomecell: boolean;
  setuju: true;
};

export const listKabar = () => api.get<KabarList>(B);
export const getKabarPenerima = (untuk: string | null) => api.get<KabarPenerimaRencana>(`${B}/penerima${untuk ? `?untuk=${untuk}` : ''}`);
export const createKabar = (body: KabarBaru) => api.post<{ id: string }>(B, body);
export const getKabar = (id: string) => api.get<KabarDetail>(`${B}/${id}`);
export const tindakKabar = (id: string, aksi: 'DIDOAKAN' | 'DIKUNJUNGI' | 'CATATAN', catatan: string | null) =>
  api.post<KabarDetail>(`${B}/${id}/tindak`, { aksi, catatan });
export const doaKabar = (id: string) => api.post<KabarDetail>(`${B}/${id}/doa`);
/** Perpanjang: hitungan tutup otomatis mulai lagi (pelapor / pendamping). */
export const perpanjangKabar = (id: string) => api.post<KabarDetail>(`${B}/${id}/perpanjang`);
export const tutupKabar = (id: string, catatan: string | null) => api.post<KabarDetail>(`${B}/${id}/tutup`, { catatan });
