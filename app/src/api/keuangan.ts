/**
 * Catatan Keuangan (2.5.2) — /admin/me/keuangan. Data pribadi: hanya anggota
 * dompet yang bisa membaca; tidak terlihat oleh gereja maupun orang lain.
 */
import { api } from './client';

export type JenisDompet = 'PRIBADI' | 'KELUARGA';
export type JenisTx = 'MASUK' | 'KELUAR';

export type DompetRingkas = {
  id: string;
  nama: string;
  jenis: JenisDompet;
  mataUang: string;
  isPembuat: boolean;
  anggotaAktif: number;
  masuk: number;
  keluar: number;
  selisih: number;
};
export type UndanganDompet = { dompetId: string; nama: string; mataUang: string; pengundang: string | null; createdAt: string };
export type KeuSummary = { bulan: string; dompet: DompetRingkas[]; undangan: UndanganDompet[] };

export type KeuKategori = {
  id: string;
  nama: string;
  jenis: JenisTx;
  ikon: string;
  bawaan: boolean;
  isHidden: boolean;
  urutan: number;
  dipakai: number;
  dibuatOleh: string | null;
};
export type DompetAnggota = {
  jemaatId: string;
  namaLengkap: string;
  fotoUrl: string | null;
  status: 'AKTIF' | 'UNDANGAN';
  isSaya: boolean;
  isPembuat: boolean;
  relasi: string | null;
};
export type DompetKandidat = {
  id: string;
  namaLengkap: string;
  fotoUrl: string | null;
  relasi: string;
  punyaAkun: boolean;
  status: 'UNDANGAN' | null;
};
export type DompetDetail = {
  id: string;
  nama: string;
  jenis: JenisDompet;
  mataUang: string;
  isPembuat: boolean;
  bisaHapus: boolean;
  bisaUbahMataUang: boolean;
  anggota: DompetAnggota[];
  kategori: KeuKategori[];
  kandidat: DompetKandidat[];
};

export type KeuTx = {
  id: string;
  jenis: JenisTx;
  nominal: number;
  tanggal: string; // YYYY-MM-DD
  catatan: string | null;
  kategori: { id: string; nama: string; ikon: string };
  dicatatOleh: { id: string; nama: string; isSaya: boolean } | null;
  createdAt: string;
};
export type TxFilter = {
  q?: string;
  jenis?: JenisTx;
  kategori?: string[];
  oleh?: string;
  from?: string;
  to?: string;
  min?: number;
  max?: number;
  sort?: 'TERBARU' | 'TERLAMA' | 'NOMINAL';
};
export type TxPage = {
  data: KeuTx[];
  meta: { total: number; page: number; limit: number; hasMore: boolean; ringkasan: { masuk: number; keluar: number; selisih: number } } | null;
};

export type KeuLaporan = {
  mataUang: string;
  periode: 'BULAN' | 'TAHUN';
  bulan: string | null;
  tahun: number | null;
  totalMasuk: number;
  totalKeluar: number;
  selisih: number;
  pengeluaranPerKategori: { kategoriId: string; nama: string; ikon: string; total: number; jumlah: number }[];
  pemasukanPerKategori: { kategoriId: string; nama: string; ikon: string; total: number; jumlah: number }[];
  tren: { bulan: string; masuk: number; keluar: number }[];
  banding: { kategoriId: string; nama: string; kini: number; lalu: number; selisih: number; persen: number | null }[];
};

const B = '/admin/me/keuangan';

export const getKeuSummary = (bulan?: string) => api.get<KeuSummary>(`${B}/summary${bulan ? `?bulan=${bulan}` : ''}`);
export const createDompet = (body: { nama: string; jenis: JenisDompet; mataUang: string }) =>
  api.post<{ id: string; nama: string; jenis: JenisDompet; mataUang: string }>(`${B}/dompet`, body);
export const getDompet = (id: string) => api.get<DompetDetail>(`${B}/dompet/${id}`);
export const updateDompet = (id: string, body: { nama?: string; mataUang?: string }) => api.patch<unknown>(`${B}/dompet/${id}`, body);
export const deleteDompet = (id: string) => api.delete<unknown>(`${B}/dompet/${id}`);
export const inviteToDompet = (id: string, jemaatId: string) => api.post<unknown>(`${B}/dompet/${id}/undang`, { jemaatId });
export const cancelInvite = (id: string, jemaatId: string) => api.delete<unknown>(`${B}/dompet/${id}/undang/${jemaatId}`);
export const leaveDompet = (id: string) => api.post<{ dompetDihapus: boolean }>(`${B}/dompet/${id}/keluar`);
export const acceptInvite = (dompetId: string) => api.post<unknown>(`${B}/undangan/${dompetId}/terima`);
export const rejectInvite = (dompetId: string) => api.post<unknown>(`${B}/undangan/${dompetId}/tolak`);

export const createKategori = (dompetId: string, body: { nama: string; jenis: JenisTx; ikon: string }) =>
  api.post<KeuKategori>(`${B}/dompet/${dompetId}/kategori`, body);
export const updateKategori = (id: string, body: { nama?: string; ikon?: string; isHidden?: boolean }) =>
  api.patch<KeuKategori>(`${B}/kategori/${id}`, body);
export const deleteKategori = (id: string) => api.delete<unknown>(`${B}/kategori/${id}`);

export function listTransaksi(dompetId: string, f: TxFilter, page = 1, limit = 30) {
  const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (f.q) qs.set('q', f.q);
  if (f.jenis) qs.set('jenis', f.jenis);
  if (f.kategori?.length) qs.set('kategori', f.kategori.join(','));
  if (f.oleh) qs.set('oleh', f.oleh);
  if (f.from) qs.set('from', f.from);
  if (f.to) qs.set('to', f.to);
  if (f.min != null) qs.set('min', String(f.min));
  if (f.max != null) qs.set('max', String(f.max));
  if (f.sort) qs.set('sort', f.sort);
  return api.get<TxPage>(`${B}/dompet/${dompetId}/transaksi?${qs.toString()}`, { withMeta: true }) as unknown as Promise<TxPage>;
}
export const createTransaksi = (dompetId: string, body: { kategoriId: string; nominal: number; tanggal: string; catatan: string | null }) =>
  api.post<KeuTx>(`${B}/dompet/${dompetId}/transaksi`, body);
export const getTransaksi = (id: string) => api.get<KeuTx>(`${B}/transaksi/${id}`);
export const updateTransaksi = (id: string, body: { kategoriId?: string; nominal?: number; tanggal?: string; catatan?: string | null }) =>
  api.patch<KeuTx>(`${B}/transaksi/${id}`, body);
export const deleteTransaksi = (id: string) => api.delete<unknown>(`${B}/transaksi/${id}`);

export function getLaporan(dompetId: string, p: { periode: 'BULAN' | 'TAHUN'; bulan?: string; tahun?: number; oleh?: string }) {
  const qs = new URLSearchParams({ periode: p.periode });
  if (p.bulan) qs.set('bulan', p.bulan);
  if (p.tahun) qs.set('tahun', String(p.tahun));
  if (p.oleh) qs.set('oleh', p.oleh);
  return api.get<KeuLaporan>(`${B}/dompet/${dompetId}/laporan?${qs.toString()}`);
}

/** Link PDF laporan (print view, berlaku 10 menit, hanya untuk anggota dompet). */
export const createLaporanPdfLink = (
  dompetId: string,
  body: { periode: 'BULAN' | 'TAHUN'; bulan?: string; tahun?: number; oleh?: string; lang: 'id' | 'en' },
) => api.post<{ url: string; expiresInSec: number }>(`${B}/dompet/${dompetId}/laporan/link`, body);
