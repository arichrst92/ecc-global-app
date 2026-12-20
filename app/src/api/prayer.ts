/** Doa (Prayer Request) & Resolusi Tahunan — /admin/me/prayer, /admin/me/resolusi */
import { api } from './client';

export const PRAYER_KATEGORI = [
  'HEALTH',
  'FAMILY',
  'WORK',
  'FINANCE',
  'STUDY',
  'RELATIONSHIP',
  'RESTORATION',
  'THANKSGIVING',
  'OTHER',
] as const;
export type PrayerKategori = (typeof PRAYER_KATEGORI)[number];
export const PRAYER_TARGET = ['DIRI_SENDIRI', 'KELUARGA', 'ORANG_LAIN'] as const;
export type PrayerTarget = (typeof PRAYER_TARGET)[number];
export type PrayerDisplayStatus = 'BARU' | 'DITUGASKAN' | 'SUDAH_DIDOAKAN' | 'TERJAWAB';

export type Prayer = {
  id: string;
  kategori: PrayerKategori;
  untuk: PrayerTarget;
  untukNama: string | null;
  untukJemaatId: string | null;
  isi: string;
  isAnonim: boolean;
  status: 'BARU' | 'DITUGASKAN' | 'SUDAH_DIDOAKAN';
  displayStatus: PrayerDisplayStatus;
  assignedAt: string | null;
  didoakanAt: string | null;
  catatanPetugas: string | null;
  terjawabAt: string | null;
  kesaksian: string | null;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  /** Voice note dari PENDOA untuk jemaat (server 2026-12) — URL putar bertanda tangan (±6 jam). */
  voiceNote?: PrayerVoiceNote | null;
  voiceNoteAt?: string | null;
};

export type PrayerVoiceNote = { url: string; mime: string; durasi: number | null };

export type AssignedPrayer = Prayer & {
  pengirim: { id: string; namaLengkap: string; fotoUrl: string | null } | null;
  cabang: { id: string; nama: string } | null;
  /** Nomor WhatsApp pengirim (digit, mis. 62812…) — null bila anonim / tanpa nomor. */
  waNumber?: string | null;
};

export type PrayerSummary = {
  isPetugas: boolean;
  assignedPending: number;
  aktif: number;
  terjawab: number;
  /** Tidak dipakai lagi (2026-12: voice note hanya dari pendoa) — server mengirim 0. */
  voiceMaxDetik?: number;
};

export type PrayerInput = {
  kategori: PrayerKategori;
  untuk: PrayerTarget;
  untukNama: string | null;
  untukJemaatId: string | null;
  isi: string;
  isAnonim: boolean;
};

export const listMyPrayers = (tab: 'aktif' | 'terjawab') => api.get<Prayer[]>(`/admin/me/prayer?tab=${tab}&vn=1`);
export const getPrayerSummary = () => api.get<PrayerSummary>('/admin/me/prayer/summary?vn=1');
export const getMyPrayer = (id: string) => api.get<Prayer>(`/admin/me/prayer/${id}?vn=1`);
export const createPrayer = (body: PrayerInput) => api.post<Prayer>('/admin/me/prayer?vn=1', body);
export const updatePrayer = (id: string, body: PrayerInput) => api.patch<Prayer>(`/admin/me/prayer/${id}?vn=1`, body);
export const deletePrayer = (id: string) => api.delete<unknown>(`/admin/me/prayer/${id}?vn=1`);
export const markPrayerAnswered = (id: string, answered: boolean, kesaksian?: string | null) =>
  api.post<Prayer>(`/admin/me/prayer/${id}/answered?vn=1`, { answered, kesaksian: kesaksian ?? null });

export const listAssignedPrayers = (tab: 'pending' | 'done') =>
  api.get<AssignedPrayer[]>(`/admin/me/prayer/assigned?tab=${tab}&vn=1`);
export const getAssignedPrayer = (id: string) => api.get<AssignedPrayer>(`/admin/me/prayer/assigned/${id}?vn=1`);
export const markPrayed = (id: string, catatan: string | null) =>
  api.post<AssignedPrayer>(`/admin/me/prayer/assigned/${id}/prayed?vn=1`, { catatan });

/**
 * Pendoa mengirim / mengganti voice note untuk jemaat (multipart, tanpa batas durasi).
 * Native: uri file rekaman; web: Blob (webm). `?vn=1` = app ini bisa memutar voice note.
 */
export function uploadPendoaVoice(id: string, file: { uri: string; name: string; type: string; blob?: Blob }) {
  const fd = new FormData();
  if (file.blob) fd.append('file', file.blob, file.name);
  else fd.append('file', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
  return api.upload<AssignedPrayer>(`/admin/me/prayer/assigned/${id}/voice?vn=1`, fd);
}
export const deletePendoaVoice = (id: string) => api.delete<AssignedPrayer>(`/admin/me/prayer/assigned/${id}/voice?vn=1`);

// ── Resolusi ────────────────────────────────────────────────
export const RESOLUSI_KATEGORI = [
  'SPIRITUAL',
  'FAMILY',
  'HEALTH',
  'CAREER',
  'FINANCE',
  'MINISTRY',
  'PERSONAL_GROWTH',
  'OTHER',
] as const;
export type ResolusiKategori = (typeof RESOLUSI_KATEGORI)[number];

export type Resolusi = {
  id: string;
  tahun: number;
  judul: string;
  catatan: string | null;
  kategori: ResolusiKategori;
  isDone: boolean;
  doneAt: string | null;
  urutan: number;
  /** Ayat yang ditautkan (server ≥ 2026-11). */
  ayatVersi?: string | null;
  ayatKitab?: number | null;
  ayatBab?: number | null;
  ayatMulai?: number | null;
  ayatSelesai?: number | null;
};

export type ResolusiAyatBody = { versi: string; kitab: number; bab: number; mulai: number; selesai?: number | null };

/** Kolom ayat resolusi → tautan ayat (null bila belum ditautkan). */
export function resolusiAyat(r: Resolusi): ResolusiAyatBody | null {
  return r.ayatVersi && r.ayatKitab && r.ayatBab && r.ayatMulai
    ? { versi: r.ayatVersi, kitab: r.ayatKitab, bab: r.ayatBab, mulai: r.ayatMulai, selesai: r.ayatSelesai ?? null }
    : null;
}
export type ResolusiYear = {
  tahun: number;
  years: { tahun: number; total: number }[];
  items: Resolusi[];
  progress: { done: number; total: number };
};

export const getResolusi = (tahun: number) => api.get<ResolusiYear>(`/admin/me/resolusi?tahun=${tahun}`);
export const createResolusi = (body: {
  tahun: number;
  judul: string;
  kategori: ResolusiKategori;
  catatan: string | null;
  isDone?: boolean;
  ayat?: ResolusiAyatBody | null;
}) => api.post<Resolusi>('/admin/me/resolusi', body);
export const updateResolusi = (
  id: string,
  body: Partial<{ judul: string; kategori: ResolusiKategori; catatan: string | null; isDone: boolean; ayat: ResolusiAyatBody | null }>,
) => api.patch<Resolusi>(`/admin/me/resolusi/${id}`, body);
export const deleteResolusi = (id: string) => api.delete<unknown>(`/admin/me/resolusi/${id}`);
export const reorderResolusi = (ids: string[]) => api.post<unknown>('/admin/me/resolusi/reorder', { ids });
