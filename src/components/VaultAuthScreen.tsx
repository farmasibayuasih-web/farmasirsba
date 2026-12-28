import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  FolderLock,
  Smartphone,
  LogIn,
  AlertTriangle,
  LogOut,
  FileDown,
  Send,
  RefreshCw,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { BLUEPRINT_LIMITS, type AccessRequestRecord } from '../types/vault';

interface VaultAuthScreenProps {
  mode: 'signin' | 'denied';
  deniedEmail?: string | null;
  deniedDisplayName?: string | null;
  myAccessRequest?: AccessRequestRecord | null;
  checkingAccess?: boolean;
  authError?: string | null;
  isSigningIn: boolean;
  onSignIn: () => void;
  onSignOut?: () => void;
  onSubmitAccessRequest?: (payload: {
    fullName: string;
    department: string;
    note: string;
  }) => Promise<void>;
  onRecheckAccess?: () => Promise<void>;
}

const DEPARTMENT_SUGGESTIONS = [
  'Instalasi Farmasi',
  'Depo Rawat Jalan',
  'Depo Rawat Inap',
  'Depo IGD',
  'Gudang Farmasi',
  'SPK RKK',
  'SPO FARMASI',
];

export const VaultAuthScreen: React.FC<VaultAuthScreenProps> = ({
  mode,
  deniedEmail,
  deniedDisplayName,
  myAccessRequest,
  checkingAccess = false,
  authError,
  isSigningIn,
  onSignIn,
  onSignOut,
  onSubmitAccessRequest,
  onRecheckAccess,
}) => {
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Instalasi Farmasi');
  const [note, setNote] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestFeedback, setRequestFeedback] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  useEffect(() => {
    if (myAccessRequest) {
      setFullName(myAccessRequest.fullName);
      setDepartment(myAccessRequest.department || 'Instalasi Farmasi');
      setNote(myAccessRequest.note || '');
    } else if (deniedDisplayName || deniedEmail) {
      const fallback = (deniedDisplayName || deniedEmail?.split('@')[0] || 'Pegawai').trim();
      setFullName(fallback.length >= 2 ? fallback : `${fallback} Pegawai`);
      setDepartment('Instalasi Farmasi');
      setNote('');
    }
  }, [myAccessRequest, deniedDisplayName, deniedEmail]);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitAccessRequest) return;

    const cleanName = fullName.trim();
    const cleanDept = department.trim();
    const cleanNote = note.trim();

    if (
      cleanName.length < BLUEPRINT_LIMITS.fullNameMin ||
      cleanName.length > BLUEPRINT_LIMITS.fullNameMax
    ) {
      setRequestError(
        `Nama lengkap harus ${BLUEPRINT_LIMITS.fullNameMin}–${BLUEPRINT_LIMITS.fullNameMax} karakter.`
      );
      return;
    }
    if (
      cleanDept.length < BLUEPRINT_LIMITS.departmentMin ||
      cleanDept.length > BLUEPRINT_LIMITS.departmentMax
    ) {
      setRequestError(
        `Unit / bagian harus ${BLUEPRINT_LIMITS.departmentMin}–${BLUEPRINT_LIMITS.departmentMax} karakter.`
      );
      return;
    }

    setSubmittingRequest(true);
    setRequestError(null);
    setRequestFeedback(null);
    try {
      await onSubmitAccessRequest({
        fullName: cleanName,
        department: cleanDept,
        note: cleanNote.slice(0, BLUEPRINT_LIMITS.noteMax),
      });
      setRequestFeedback(
        'Data pendaftaran Anda tersimpan di daftar antrean Kelola Pegawai Admin.'
      );
    } catch (err) {
      setRequestError(
        err instanceof Error ? err.message : 'Gagal mengirim data pendaftaran.'
      );
    } finally {
      setSubmittingRequest(false);
    }
  };

  const requestStatus = myAccessRequest?.status || 'pending';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 font-display">
            ArsipPegawai
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 flex flex-col justify-between">
            {mode === 'signin' ? (
              <div>
                <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                  Portal Penyimpanan Internal
                </p>
                <h1
                  className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white"
                  style={{ textWrap: 'balance' }}
                >
                  Penyimpanan Dokumen Resmi Khusus Pegawai
                </h1>
                <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  Akses, kelola, dan unduh berkas kerja perusahaan secara terpusat. Hanya akun Google pegawai yang telah didaftarkan oleh administrator yang dapat membuka dan mengunduh dokumen.
                </p>

                {authError && (
                  <div className="mt-5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-700 dark:text-red-300 flex items-start gap-3">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}

                <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={isSigningIn}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>
                      {isSigningIn ? 'Memverifikasi Akun...' : 'Masuk / Daftar dengan Akun Google'}
                    </span>
                  </button>
                </div>

                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Jika email Google Anda belum terdaftar, percobaan masuk Anda akan otomatis masuk ke daftar antrean <strong className="text-slate-700 dark:text-slate-200">Kelola Pegawai</strong> agar Admin dapat menyetujui akses Anda.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                      requestStatus === 'rejected'
                        ? 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900 text-red-600 dark:text-red-400'
                        : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-900 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {requestStatus === 'rejected' ? (
                      <AlertTriangle className="w-5 h-5" />
                    ) : (
                      <Clock className="w-5 h-5" />
                    )}
                  </div>
                  <span
                    className={`text-xs font-semibold px-2.5 py-1 rounded-md border ${
                      requestStatus === 'rejected'
                        ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                        : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {requestStatus === 'rejected'
                      ? 'Permintaan Ditolak'
                      : 'Menunggu Persetujuan Admin'}
                  </span>
                </div>

                <h1
                  className="mt-4 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
                  style={{ textWrap: 'balance' }}
                >
                  {requestStatus === 'rejected'
                    ? 'Akses Akun Belum Disetujui'
                    : 'Pendaftaran Email Pegawai Tercatat'}
                </h1>

                <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Email Google{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {deniedEmail}
                  </span>{' '}
                  {requestStatus === 'rejected'
                    ? 'belum diizinkan atau dinonaktifkan oleh administrator.'
                    : 'telah dicatat pada daftar antrean email yang akan masuk di bagian Kelola Pegawai Admin.'}
                </p>

                {requestStatus !== 'rejected' && onSubmitAccessRequest && (
                  <form
                    onSubmit={handleRequestSubmit}
                    className="mt-5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3"
                  >
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Lengkapi Data Pegawai yang Akan Masuk / Daftar
                    </p>

                    {requestError && (
                      <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        <span>{requestError}</span>
                      </div>
                    )}

                    {requestFeedback && (
                      <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 p-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        <span>{requestFeedback}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="req-fullname"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          Nama Lengkap <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="req-fullname"
                          type="text"
                          required
                          maxLength={BLUEPRINT_LIMITS.fullNameMax}
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Nama lengkap Anda"
                          className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="req-department"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          Unit / Bagian <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="req-department"
                          type="text"
                          list="req-dept-options"
                          required
                          maxLength={BLUEPRINT_LIMITS.departmentMax}
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          placeholder="Mis. Depo Rawat Jalan"
                          className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                        <datalist id="req-dept-options">
                          {DEPARTMENT_SUGGESTIONS.map((d) => (
                            <option key={d} value={d} />
                          ))}
                        </datalist>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="req-note"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Keterangan / Jabatan (Opsional)
                      </label>
                      <input
                        id="req-note"
                        type="text"
                        maxLength={BLUEPRINT_LIMITS.noteMax}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Mis. Apoteker / TTK Shift Pagi"
                        className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        disabled={submittingRequest}
                        className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {submittingRequest
                            ? 'Menyimpan...'
                            : myAccessRequest
                              ? 'Perbarui Data Pendaftaran'
                              : 'Kirim Pendaftaran ke Admin'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                  {onRecheckAccess && (
                    <button
                      type="button"
                      disabled={checkingAccess}
                      onClick={() => {
                        void onRecheckAccess();
                      }}
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-4 py-2.5 text-sm font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${checkingAccess ? 'animate-spin' : ''}`}
                      />
                      <span>{checkingAccess ? 'Memeriksa...' : 'Periksa Status Masuk'}</span>
                    </button>
                  )}

                  {onSignOut && (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-white px-5 py-2.5 text-sm font-semibold text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Ganti Akun Google</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="mt-10 pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Verifikasi Akun Google</span>
              <span aria-hidden="true">·</span>
              <span>Izin Berbasis Direktori Pegawai</span>
              <span aria-hidden="true">·</span>
              <span>Jejak Audit Unduhan</span>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Keamanan dan Kemudahan Akses Mobile
              </h2>
              <div className="mt-5 space-y-5">
                <div className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-blue-700 dark:text-blue-400 shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Khusus Pegawai Aktif
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Setiap permintaan daftar berkas maupun pengunduhan diperiksa langsung terhadap status pegawai aktif.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-blue-700 dark:text-blue-400 shrink-0">
                    <FileDown className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Unduh Langsung di HP & Laptop
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Mendukung dokumen PDF, spreadsheet, presentasi, arsip ZIP, dan gambar kerja hingga 50 MB.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-blue-700 dark:text-blue-400 shrink-0">
                    <FolderLock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Folder Terstruktur per Kategori
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Dokumen tersusun rapi berdasarkan kategori sehingga pegawai menemukan berkas terbaru dalam hitungan detik.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-5 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <Smartphone className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>Dapat Diunduh ke Android & iPhone</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Pasang ke layar utama ponsel Anda melalui tombol <strong className="text-slate-700 dark:text-slate-200">Pasang Aplikasi / Unduh di HP</strong> di bagian atas.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
