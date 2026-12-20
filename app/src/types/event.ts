import type { TugasEntry } from '@/api/ministry';
// Event types per mobile-api-guide section 5 + 15

export type TipeBayar = 'GRATIS' | 'NOMINAL_TETAP' | 'NOMINAL_BEBAS';

export type ParticipationStatus =
  | 'DAFTAR'
  | 'MENUNGGU_VERIFIKASI'
  | 'BAYAR'
  | 'HADIR'
  | 'BATAL';

type SinodeRef = { id: string; nama: string };
type CabangRef = { id: string; nama: string; /** Zona waktu cabang (IANA). */ timezone?: string | null };

/** Item dari GET /admin/event (list, paginated) */
export type EventListItem = {
  /** Batas pendaftaran online (= event mulai). Server lama: absen. */
  registrationClosesAt?: string | null;
  id: string;
  judul: string;
  slug: string;
  ringkasan: string;
  heroImageUrl?: string | null;
  videoUrl?: string | null;
  tanggalMulai: string; // ISO datetime
  tanggalSelesai: string;
  /**
   * Jam mulai event format "HH:mm" (24-hour, jam dinding zona waktu cabang). Nullable untuk event
   * date-only (mis. festival 3 hari tanpa jam tertentu). Per BE patch
   * 2026-05-22a — separate dari tanggalMulai supaya timezone-safe.
   */
  jamMulai?: string | null;
  jamSelesai?: string | null;
  /** Lokasi event. Bisa empty string atau null (event online-only / draft
   *  belum di-set). Mobile harus handle defensive — render fallback label. */
  lokasi: string | null;
  tipeBayar: TipeBayar;
  nominal: string; // Decimal string untuk presisi
  quotaPeserta: number | null;
  butuhKehadiran: boolean;
  /** Peserta boleh self check-in dari aplikasi (15 menit sebelum mulai s.d. selesai). */
  allowSelfCheckin?: boolean;
  /** 2026-11: false = boleh langsung datang tanpa daftar (self check-in & scan usher). */
  wajibDaftar?: boolean;
  isPublished: boolean;
  publishedAt: string;
  sinode?: SinodeRef | null;
  cabang?: CabangRef | null;
  pesertaCount: number;
  /** Server ≥ 2026-11 (daftar event, app): status partisipasi saya — kartu Beranda. */
  myStatus?: { status: string; payment: 'LUNAS' | 'MENUNGGU' | 'BELUM_BAYAR' | null; total: number } | null;
  /** Server ≥ 2026-11-22: jumlah hadir & saat check-in dibuka (null = event tidak mencatat kehadiran).
   *  Sebelum checkinOpensAt kartu menulis "terdaftar", sesudahnya "hadir". */
  hadirCount?: number | null;
  checkinOpensAt?: string | null;
};

/** Detail dari GET /admin/event/:idOrSlug. Per BE patch 2026-05-21i:
 * `myParticipation` field included (null kalau user belum daftar). Source of
 * truth untuk participation status — local store dipakai untuk offline cache. */
export type EventDetail = EventListItem & {
  /** Event sukarela: periode memberi = selama event berlangsung (BE 2026-12). Server lama: absen. */
  givingOpensAt?: string | null;
  givingClosesAt?: string | null;
  deskripsi: string; // markdown
  /** Tim pelayanan event (BE 2026-12) — bentuk sama dengan petugas ibadah. */
  petugas?: {
    id: string;
    pelayananNama: string;
    pelayananIkon: string | null;
    pelayananWarna: string | null;
    role: string;
    jemaat: { id: string; namaLengkap: string; fotoUrl: string | null };
    /** 2.5.0 — bagian/tugas; hanya untuk petugas pelayanan itu & koordinatornya. */
    tugas?: TugasEntry[];
    isMe?: boolean;
  }[];
  qrisImageUrl?: string | null;
  bankNama?: string | null;
  bankNomor?: string | null;
  bankAtasNama?: string | null;
  tags?: string[];
  author?: { id: string; jemaat: { id: string; namaLengkap: string } };
  myParticipation?: EventParticipation | null;
  /** Per BE update 2026-08-31 — count participations di event yg jemaatId
   *  ada di family set requester (self + relasi + spouse-transitive). Exclude
   *  BATAL. Untuk unauthenticated → 0. Additive field, backward-compat safe. */
  familyParticipationsCount?: number;
  /** Syarat role event (kosong = terbuka untuk semua). BE 2026-10-13. */
  requirementLabels?: string[];
  /** true boleh daftar, false belum memenuhi syarat, null tidak diketahui. */
  myEligible?: boolean | null;
  /** "Anda belum diperbolehkan mengikuti event ini. Syaratnya Anda harus … terlebih dahulu." */
  eligibilityMessage?: string | null;
  /** Role yang otomatis diberikan ke peserta. */
  grantLabel?: string | null;
  /** Lampiran event (2.5.2, BE 2026-12): yang boleh dilihat viewer. Server lama: absen. */
  lampiran?: EventLampiran[];
  /** Jumlah lampiran khusus peserta yang disembunyikan (belum terdaftar). */
  lampiranTerkunci?: number;
  /** Jenis event (BE 2026-12): OFFLINE | ONLINE | HYBRID. Server lama: absen. */
  modeEvent?: 'OFFLINE' | 'ONLINE' | 'HYBRID';
  /** Acara online (2.5.2): null = event di lokasi / link belum diisi. */
  online?: EventOnline | null;
};

export type EventOnline = {
  mode: 'OFFLINE' | 'ONLINE' | 'HYBRID';
  /** OPEN = url terisi; lainnya url null. */
  status: 'OPEN' | 'NOT_YET' | 'ENDED' | 'NEED_CHECKIN' | 'LOCKED';
  url: string | null;
  info: string | null;
  visibilitas: 'SEMUA' | 'PESERTA';
  opensAt: string;
  closesAt: string;
  needCheckin: boolean;
  /** Belum terdaftar → daftar dulu (server 2026-12; lama: absen). */
  needRegister?: boolean;
  message: string;
};

export type EventLampiran = {
  id: string;
  nama: string;
  deskripsi: string | null;
  fileUrl: string;
  fileMime: string;
  fileName: string | null;
  fileSize: number | null;
  visibilitas: 'SEMUA' | 'PESERTA';
};

/** Participation/Peserta row.
 *
 * Per BE update 2026-08-31 family-multi:
 * - `cancelledAt` — soft-delete timestamp waktu status di-set BATAL
 * - `isSelf` — hanya ada di response `/peserta/mine-and-family`. True kalau
 *   participation ini milik user yang login sendiri (bukan family member).
 * - `relationLabel` — hanya ada di response `/peserta/mine-and-family`.
 *   Human-readable relation dari `TipeRelasiKeluarga.nama` (mis. "Diri sendiri",
 *   "Istri", "Anak Laki-Laki"). Untuk viaSpouse fallback ke "Keluarga".
 */
export type EventParticipation = {
  id: string;
  eventId: string;
  jemaatId: string;
  status: ParticipationStatus;
  nominalBayar: string;
  catatan?: string | null;
  buktiTransferUrl?: string | null;
  registeredAt: string;
  paidAt?: string | null;
  attendedAt?: string | null;
  cancelledAt?: string | null;
  jemaat?: { id: string; namaLengkap: string; fotoUrl?: string | null };
  isSelf?: boolean;
  relationLabel?: string;
  /** Event sukarela: donasi tambahan (berkali-kali dari web), non-batal. */
  donasiTambahan?: { count: number; total: number; totalConfirmed: number; pending: number };
  /** Semua pemberian non-batal (pembayaran pertama + donasi tambahan). */
  totalDiberikan?: number;
  /** Jumlah pemberian non-batal. */
  jumlahPemberian?: number;
  /** Riwayat pemberian (urut lama → baru). */
  riwayatPemberian?: {
    id: string;
    nominalBayar: string;
    status: 'DAFTAR' | 'MENUNGGU_VERIFIKASI' | 'BAYAR' | 'BATAL';
    tambahan: boolean;
    buktiTransferUrl: string | null;
    createdAt: string;
    paidAt: string | null;
  }[];
  /** Server ≥ 2026-11-22: boleh batal sendiri (belum hadir, belum bayar /
   *  menunggu verifikasi, event belum mulai). Absen = server lama. */
  canCancel?: boolean;
};

/** Response GET /admin/event/:idOrSlug/peserta/mine-and-family — per BE update
 *  2026-08-31 family-multi. Includes self + family (JemaatRelasi direct +
 *  spouse-transitive). Skip BATAL, sorted registeredAt DESC. */
export type MineAndFamilyParticipationsResponse = {
  participations: EventParticipation[];
};

/** Response dari POST /admin/event/:id/peserta/batch */
export type BatchRegisterResponse = {
  successful: EventParticipation[];
  failed: {
    jemaatId: string;
    error: { code: string; message: string };
  }[];
};

// EventDonation types REMOVED di v1.9.3. Donation flow full via web (Apple
// 3.2.2iv). Kalau perlu re-add, restore dari git history commit sebelum v1.9.3.
