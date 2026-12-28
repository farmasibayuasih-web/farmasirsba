import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileSpreadsheet,
  ImageOff,
  ImagePlus,
  Pencil,
  RotateCcw,
  Search,
  Thermometer,
  Trash2,
  X,
} from 'lucide-react';
import type { TemperatureMonitoringReportItem } from '../types/vault';
import {
  downloadTemperatureMonitoringExcel,
  fetchTemperatureImageBlobUrl,
  formatBytes,
  formatDateId,
  ImageFetchError,
} from '../lib/vaultApi';

const BULAN_OPTIONS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

function getCurrentMonthName(): string {
  const idx = new Date().getMonth();
  return BULAN_OPTIONS[idx] || 'Januari';
}

interface TemperatureMonitoringPanelProps {
  folderId: string;
  folderName: string;
  subFolderOptions?: string[];
  reports: TemperatureMonitoringReportItem[];
  isAdmin: boolean;
  onCreateReport: (payload: {
    folderId: string;
    namaUnitDepo: string;
    bulan: string;
    tahun: number;
    gambar?: File | null;
    keterangan: string;
  }) => Promise<void>;
  onUpdateReport: (
    reportId: string,
    payload: {
      namaUnitDepo: string;
      bulan: string;
      tahun: number;
      keterangan: string;
      gambarFile?: File | null;
      clearGambar?: boolean;
    }
  ) => Promise<void>;
  onDeleteReport: (report: TemperatureMonitoringReportItem) => Promise<void>;
}

interface TemperatureImageThumbProps {
  imageName: string;
  label: string;
  onOpenPreview: (blobUrl: string, label: string) => void;
  onShowMissingInfo?: (label: string, reason: string) => void;
}

const TemperatureImageThumb: React.FC<TemperatureImageThumbProps> = ({
  imageName,
  label,
  onOpenPreview,
  onShowMissingInfo,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<'none' | 'missing' | 'decode' | 'network'>('none');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!imageName) {
      setBlobUrl(null);
      setErrorKind('none');
      return;
    }
    let active = true;
    let createdUrl: string | null = null;
    setErrorKind('none');

    fetchTemperatureImageBlobUrl(imageName)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setBlobUrl(url);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ImageFetchError && err.status === 404) {
          setErrorKind('missing');
        } else {
          setErrorKind('network');
        }
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [imageName, retryCount]);

  if (!imageName) {
    return <span className="text-xs text-slate-400">-</span>;
  }

  if (errorKind === 'missing') {
    const reason =
      'File gambar ini diunggah pada sesi server sebelumnya atau dari lingkungan lain, sehingga berkas fisiknya tidak tersedia di penyimpanan server saat ini. Admin dapat klik Edit pada baris laporan untuk mengunggah ulang gambar.';
    return (
      <button
        type="button"
        onClick={() => onShowMissingInfo?.(label, reason)}
        title={`${label}: Berkas gambar tidak tersedia di penyimpanan server. Klik untuk detail.`}
        className="w-12 h-12 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 flex flex-col items-center justify-center text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors cursor-pointer shrink-0"
      >
        <ImageOff className="w-3.5 h-3.5" />
        <span className="text-[9px] font-semibold leading-none mt-0.5">Kosong</span>
      </button>
    );
  }

  if (errorKind === 'decode') {
    const reason =
      'Format gambar tidak dapat ditampilkan langsung oleh browser (misalnya format HEIC dari kamera iPhone). Silakan unggah ulang dalam format JPG, PNG, atau WEBP.';
    return (
      <button
        type="button"
        onClick={() => onShowMissingInfo?.(label, reason)}
        title={`${label}: Format gambar tidak didukung browser`}
        className="w-12 h-12 rounded-lg border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 flex flex-col items-center justify-center text-red-600 dark:text-red-300 cursor-pointer shrink-0"
      >
        <ImageOff className="w-3.5 h-3.5" />
        <span className="text-[9px] font-semibold leading-none mt-0.5">Format</span>
      </button>
    );
  }

  if (errorKind === 'network') {
    return (
      <button
        type="button"
        onClick={() => setRetryCount((c) => c + 1)}
        title={`${label} gagal dimuat. Klik untuk coba lagi.`}
        className="w-12 h-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex flex-col items-center justify-center text-slate-600 dark:text-slate-300 hover:text-blue-700 cursor-pointer shrink-0"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span className="text-[9px] font-medium leading-none mt-0.5">Ulangi</span>
      </button>
    );
  }

  if (!blobUrl) {
    return (
      <span className="w-12 h-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 animate-pulse block" />
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpenPreview(blobUrl, label)}
      title={`Lihat ${label}`}
      className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 hover:ring-2 hover:ring-blue-600 transition-all cursor-pointer shrink-0 bg-slate-100 dark:bg-slate-800"
    >
      <img
        src={blobUrl}
        alt={label}
        onError={() => setErrorKind('decode')}
        className="w-full h-full object-cover"
      />
    </button>
  );
};

export const TemperatureMonitoringPanel: React.FC<TemperatureMonitoringPanelProps> = ({
  folderId,
  folderName,
  subFolderOptions = [],
  reports,
  isAdmin,
  onCreateReport,
  onUpdateReport,
  onDeleteReport,
}) => {
  const currentYear = new Date().getFullYear();

  const [namaUnitDepo, setNamaUnitDepo] = useState(folderName);
  const [bulan, setBulan] = useState<string>(getCurrentMonthName);
  const [tahun, setTahun] = useState<string>(String(currentYear));
  const [gambarFile, setGambarFile] = useState<File | null>(null);
  const [keterangan, setKeterangan] = useState('');
  const gambarInputRef = useRef<HTMLInputElement | null>(null);
  const [gambarPreviewUrl, setGambarPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [exportingExcel, setExportingExcel] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNamaUnitDepo, setEditNamaUnitDepo] = useState('');
  const [editBulan, setEditBulan] = useState<string>('Januari');
  const [editTahun, setEditTahun] = useState<string>(String(currentYear));
  const [editKeterangan, setEditKeterangan] = useState('');
  const [editGambarFile, setEditGambarFile] = useState<File | null>(null);
  const [clearGambar, setClearGambar] = useState(false);
  const [rowBusy, setRowBusy] = useState(false);

  const [lightboxImage, setLightboxImage] = useState<{ url: string; label: string } | null>(null);
  const [missingImageInfo, setMissingImageInfo] = useState<{
    label: string;
    reason: string;
  } | null>(null);

  useEffect(() => {
    setNamaUnitDepo(folderName);
    setEditingId(null);
    setFormError(null);
  }, [folderId, folderName]);

  useEffect(() => {
    if (!gambarFile) {
      setGambarPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(gambarFile);
    setGambarPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [gambarFile]);

  const folderReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = reports.filter((r) => r.folderId === folderId);
    if (!q) return list;
    return list.filter(
      (r) =>
        r.namaUnitDepo.toLowerCase().includes(q) ||
        r.bulan.toLowerCase().includes(q) ||
        String(r.tahun).includes(q) ||
        (r.keterangan || '').toLowerCase().includes(q) ||
        r.submittedByName.toLowerCase().includes(q)
    );
  }, [reports, folderId, searchQuery]);

  const resetForm = () => {
    setNamaUnitDepo(folderName);
    setBulan(getCurrentMonthName());
    setTahun(String(new Date().getFullYear()));
    setGambarFile(null);
    setKeterangan('');
    if (gambarInputRef.current) gambarInputRef.current.value = '';
    setFormError(null);
  };

  const handleSelectImage = (picked: File | null) => {
    if (picked) {
      if (!picked.type.startsWith('image/')) {
        setFormError('File gambar harus berupa format gambar (JPG, PNG, WEBP, dll).');
        return;
      }
      if (picked.size > 15 * 1024 * 1024) {
        setFormError('Ukuran gambar maksimal 15 MB.');
        return;
      }
    }
    setFormError(null);
    setGambarFile(picked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUnit = namaUnitDepo.trim();
    const cleanBulan = bulan.trim();
    const parsedTahun = Number(tahun);

    if (cleanUnit.length < 2 || cleanUnit.length > 100) {
      setFormError('1. NAMA UNIT / DEPO FARMASI wajib diisi (2–100 karakter).');
      return;
    }
    if (!cleanBulan) {
      setFormError('2. BULAN wajib dipilih.');
      return;
    }
    if (!Number.isInteger(parsedTahun) || parsedTahun < 2000 || parsedTahun > 2100) {
      setFormError('3. TAHUN wajib diisi angka tahun yang valid (2000–2100).');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await onCreateReport({
        folderId,
        namaUnitDepo: cleanUnit,
        bulan: cleanBulan,
        tahun: parsedTahun,
        gambar: gambarFile,
        keterangan: keterangan.trim(),
      });
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan laporan monitoring suhu.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (item: TemperatureMonitoringReportItem) => {
    setEditingId(item.id);
    setEditNamaUnitDepo(item.namaUnitDepo);
    setEditBulan(item.bulan);
    setEditTahun(String(item.tahun));
    setEditKeterangan(item.keterangan || '');
    setEditGambarFile(null);
    setClearGambar(false);
    setFormError(null);
  };

  const handleSaveEdit = async (reportId: string) => {
    const cleanUnit = editNamaUnitDepo.trim();
    const cleanBulan = editBulan.trim();
    const parsedTahun = Number(editTahun);

    if (
      cleanUnit.length < 2 ||
      cleanUnit.length > 100 ||
      !cleanBulan ||
      !Number.isInteger(parsedTahun) ||
      parsedTahun < 2000 ||
      parsedTahun > 2100
    ) {
      setFormError('Semua kolom wajib diisi dengan format yang benar saat mengedit.');
      return;
    }

    setRowBusy(true);
    setFormError(null);
    try {
      await onUpdateReport(reportId, {
        namaUnitDepo: cleanUnit,
        bulan: cleanBulan,
        tahun: parsedTahun,
        keterangan: editKeterangan.trim(),
        gambarFile: editGambarFile,
        clearGambar,
      });
      setEditingId(null);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal memperbarui laporan monitoring suhu.'
      );
    } finally {
      setRowBusy(false);
    }
  };

  const handleExportExcel = async () => {
    if (folderReports.length === 0 || exportingExcel) return;
    setExportingExcel(true);
    setFormError(null);
    try {
      await downloadTemperatureMonitoringExcel(folderId, searchQuery);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengunduh file Excel.');
    } finally {
      setExportingExcel(false);
    }
  };

  const datalistId = `temp-unit-options-${folderId}`;

  return (
    <div className="space-y-6">
      {/* Form Isian Laporan Monitoring Suhu */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Thermometer className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Form Isian Laporan Monitoring Suhu — {folderName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Lengkapi data monitoring suhu ruangan/lemari pendingin lalu klik Simpan Laporan.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {formError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-1">
              <label
                htmlFor="temp-nama-unit-depo"
                className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200 mb-1.5"
              >
                1. NAMA UNIT / DEPO FARMASI <span className="text-red-500">*</span>
              </label>
              <input
                id="temp-nama-unit-depo"
                type="text"
                required
                minLength={2}
                maxLength={100}
                list={subFolderOptions.length > 0 ? datalistId : undefined}
                value={namaUnitDepo}
                onChange={(e) => setNamaUnitDepo(e.target.value)}
                placeholder="Isi nama unit / depo farmasi..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {subFolderOptions.length > 0 && (
                <datalist id={datalistId}>
                  {subFolderOptions.map((opt) => (
                    <option key={opt} value={opt} />
                  ))}
                </datalist>
              )}
            </div>

            <div>
              <label
                htmlFor="temp-bulan"
                className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200 mb-1.5"
              >
                2. BULAN <span className="text-red-500">*</span>
              </label>
              <select
                id="temp-bulan"
                required
                value={bulan}
                onChange={(e) => setBulan(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {BULAN_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="temp-tahun"
                className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200 mb-1.5"
              >
                3. TAHUN <span className="text-red-500">*</span>
              </label>
              <input
                id="temp-tahun"
                type="number"
                required
                min={2000}
                max={2100}
                step={1}
                value={tahun}
                onChange={(e) => setTahun(e.target.value)}
                placeholder="Contoh: 2026"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="md:col-span-1">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="temp-gambar"
                  className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200"
                >
                  4. GAMBAR
                </label>
                {gambarFile && (
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectImage(null);
                      if (gambarInputRef.current) gambarInputRef.current.value = '';
                    }}
                    className="text-[11px] font-semibold text-red-600 hover:text-red-700 inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>

              {gambarPreviewUrl && gambarFile ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2">
                  <div className="aspect-[16/10] w-full rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                    <img
                      src={gambarPreviewUrl}
                      alt="Pratinjau gambar monitoring suhu"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-600 dark:text-slate-300 truncate">
                      {gambarFile.name}
                    </span>
                    <span className="font-mono tabular-nums text-slate-400 shrink-0">
                      {formatBytes(gambarFile.size)}
                    </span>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor="temp-gambar"
                  className="min-h-[110px] rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-400 bg-slate-50/50 dark:bg-slate-950/50 flex flex-col items-center justify-center gap-1.5 p-4 text-center cursor-pointer transition-colors"
                >
                  <ImagePlus className="w-5 h-5 text-blue-700 dark:text-blue-400" />
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    Pilih Gambar Pencatatan Suhu
                  </span>
                  <span className="text-[10px] text-slate-400">
                    JPG / PNG / WEBP (Maks 15 MB)
                  </span>
                </label>
              )}

              <input
                ref={gambarInputRef}
                id="temp-gambar"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const picked = e.target.files?.[0] || null;
                  handleSelectImage(picked);
                }}
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="temp-keterangan"
                className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200 mb-1.5"
              >
                5. KETERANGAN
              </label>
              <textarea
                id="temp-keterangan"
                rows={4}
                maxLength={500}
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Isi keterangan monitoring suhu (misal rentang suhu min/maks, suhu ruangan/kulkas, kondisi alat pengukur, tindak lanjut bila ada penyimpangan)..."
                className="w-full min-h-[110px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
              />
              <p className="mt-1 text-[11px] text-slate-400 text-right font-mono tabular-nums">
                {keterangan.length}/500
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={resetForm}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Kosongkan</span>
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{submitting ? 'Menyimpan...' : 'Simpan Laporan'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Daftar Data Laporan Monitoring Suhu */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Data Laporan Monitoring Suhu — {folderName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {folderReports.length} catatan tersimpan
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari unit/depo, bulan, tahun..."
                className="min-h-[40px] w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 pl-8 pr-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {folderReports.length > 0 && (
              <button
                type="button"
                disabled={exportingExcel}
                onClick={handleExportExcel}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 px-3.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{exportingExcel ? 'Menyiapkan Excel...' : 'Unduh Excel (.xlsx)'}</span>
              </button>
            )}
          </div>
        </div>

        {folderReports.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada laporan monitoring suhu pada sub-folder ini. Silakan isi form di atas untuk mencatat laporan pertama.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 pl-6 pr-3">1. Nama Unit / Depo Farmasi</th>
                    <th className="py-3 px-3">2. Bulan</th>
                    <th className="py-3 px-3">3. Tahun</th>
                    <th className="py-3 px-3">4. Gambar</th>
                    <th className="py-3 px-3">5. Keterangan</th>
                    <th className="py-3 px-3">Diisi Oleh</th>
                    {isAdmin && <th className="py-3 pl-3 pr-6 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {folderReports.map((item) => {
                    const isEditing = isAdmin && editingId === item.id;

                    if (isEditing) {
                      return (
                        <tr key={item.id} className="bg-blue-50/40 dark:bg-blue-950/20">
                          <td className="py-2.5 pl-6 pr-2 align-top">
                            <input
                              type="text"
                              value={editNamaUnitDepo}
                              onChange={(e) => setEditNamaUnitDepo(e.target.value)}
                              maxLength={100}
                              className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                            />
                          </td>
                          <td className="py-2.5 px-2 align-top">
                            <select
                              value={editBulan}
                              onChange={(e) => setEditBulan(e.target.value)}
                              className="min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                            >
                              {BULAN_OPTIONS.map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-2 align-top">
                            <input
                              type="number"
                              min={2000}
                              max={2100}
                              step={1}
                              value={editTahun}
                              onChange={(e) => setEditTahun(e.target.value)}
                              className="w-24 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs font-mono"
                            />
                          </td>
                          <td className="py-2.5 px-2 align-top">
                            <div className="flex items-center gap-1.5 text-[11px]">
                              <label className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 cursor-pointer max-w-[130px] truncate">
                                <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">
                                  {editGambarFile
                                    ? editGambarFile.name
                                    : item.gambar && !clearGambar
                                      ? 'Ganti gambar'
                                      : 'Pilih gambar'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="sr-only"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0] || null;
                                    setEditGambarFile(f);
                                    if (f) setClearGambar(false);
                                  }}
                                />
                              </label>
                              {(editGambarFile || (item.gambar && !clearGambar)) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditGambarFile(null);
                                    setClearGambar(true);
                                  }}
                                  className="text-red-600 hover:text-red-700 cursor-pointer"
                                  aria-label="Hapus gambar"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 align-top">
                            <textarea
                              rows={2}
                              maxLength={500}
                              value={editKeterangan}
                              onChange={(e) => setEditKeterangan(e.target.value)}
                              className="w-full min-w-[180px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                            />
                          </td>
                          <td className="py-2.5 px-2 text-xs text-slate-500 align-top">
                            {item.submittedByName}
                          </td>
                          <td className="py-2.5 pl-2 pr-6 text-right align-top">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => handleSaveEdit(item.id)}
                                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                                aria-label="Simpan"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => setEditingId(null)}
                                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                aria-label="Batal"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-3.5 pl-6 pr-3 font-semibold text-slate-900 dark:text-white align-top">
                          {item.namaUnitDepo}
                        </td>
                        <td className="py-3.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap align-top">
                          {item.bulan}
                        </td>
                        <td className="py-3.5 px-3 font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap align-top">
                          {item.tahun}
                        </td>
                        <td className="py-3.5 px-3 align-top">
                          <TemperatureImageThumb
                            imageName={item.gambar}
                            label={`${item.namaUnitDepo} (${item.bulan} ${item.tahun})`}
                            onOpenPreview={(url, label) => setLightboxImage({ url, label })}
                            onShowMissingInfo={(label, reason) =>
                              setMissingImageInfo({ label, reason })
                            }
                          />
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300 max-w-xs break-words align-top">
                          {item.keterangan || '-'}
                        </td>
                        <td className="py-3.5 px-3 align-top">
                          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            {item.submittedByName}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-400">
                            {formatDateId(item.createdAt)}
                          </p>
                        </td>
                        {isAdmin && (
                          <td className="py-3.5 pl-3 pr-6 text-right align-top">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                                aria-label="Edit laporan"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteReport(item)}
                                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                aria-label="Hapus laporan"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {folderReports.map((item) => {
                const isEditingMobile = isAdmin && editingId === item.id;

                if (isEditingMobile) {
                  return (
                    <div key={item.id} className="p-4 space-y-3 bg-blue-50/40 dark:bg-blue-950/20">
                      <input
                        type="text"
                        value={editNamaUnitDepo}
                        onChange={(e) => setEditNamaUnitDepo(e.target.value)}
                        maxLength={100}
                        placeholder="Nama Unit / Depo Farmasi..."
                        className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={editBulan}
                          onChange={(e) => setEditBulan(e.target.value)}
                          className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                        >
                          {BULAN_OPTIONS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={2000}
                          max={2100}
                          step={1}
                          value={editTahun}
                          onChange={(e) => setEditTahun(e.target.value)}
                          className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="min-h-[38px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs cursor-pointer truncate">
                          <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {editGambarFile
                              ? editGambarFile.name
                              : item.gambar && !clearGambar
                                ? 'Ganti gambar'
                                : 'Pilih gambar'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const f = e.target.files?.[0] || null;
                              setEditGambarFile(f);
                              if (f) setClearGambar(false);
                            }}
                          />
                        </label>
                        {(editGambarFile || (item.gambar && !clearGambar)) && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditGambarFile(null);
                              setClearGambar(true);
                            }}
                            className="text-xs text-red-600 font-semibold px-2 cursor-pointer"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={3}
                        maxLength={500}
                        value={editKeterangan}
                        onChange={(e) => setEditKeterangan(e.target.value)}
                        placeholder="Keterangan..."
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => setEditingId(null)}
                          className="min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => handleSaveEdit(item.id)}
                          className="min-h-[40px] rounded-lg bg-blue-700 text-xs font-semibold text-white cursor-pointer"
                        >
                          Simpan
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={item.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {item.namaUnitDepo}
                        </p>
                        <p className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {item.bulan} {item.tahun}
                        </p>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                            aria-label="Edit laporan"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteReport(item)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            aria-label="Hapus laporan"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {item.gambar && (
                      <div>
                        <TemperatureImageThumb
                          imageName={item.gambar}
                          label={`${item.namaUnitDepo} (${item.bulan} ${item.tahun})`}
                          onOpenPreview={(url, label) => setLightboxImage({ url, label })}
                          onShowMissingInfo={(label, reason) =>
                            setMissingImageInfo({ label, reason })
                          }
                        />
                      </div>
                    )}

                    {item.keterangan && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 rounded-xl p-2.5 break-words">
                        {item.keterangan}
                      </p>
                    )}

                    <p className="text-[11px] text-slate-400">
                      Diisi oleh {item.submittedByName} · {formatDateId(item.createdAt)}
                    </p>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Modal Pratinjau Gambar */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="max-w-3xl w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {lightboxImage.label}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxImage.url}
                  download={`${lightboxImage.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Tutup pratinjau"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={lightboxImage.url}
                alt={lightboxImage.label}
                className="max-w-full max-h-[68vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Info Gambar Tidak Tersedia */}
      {missingImageInfo && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setMissingImageInfo(null)}
        >
          <div
            className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                <ImageOff className="w-5 h-5 shrink-0" />
                <h4 className="text-sm font-bold">{missingImageInfo.label} Tidak Tersedia</h4>
              </div>
              <button
                type="button"
                onClick={() => setMissingImageInfo(null)}
                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {missingImageInfo.reason}
            </p>
            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => setMissingImageInfo(null)}
                className="min-h-[38px] rounded-xl bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
