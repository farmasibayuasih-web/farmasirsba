import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  ImageOff,
  ImagePlus,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { EmergencyTrolleyReportItem } from '../types/vault';
import {
  downloadEmergencyTrolleyExcelAll,
  downloadEmergencyTrolleyExcelSingle,
  fetchTrolleyImageBlobUrl,
  formatBytes,
  formatDateId,
  ImageFetchError,
} from '../lib/vaultApi';

interface EmergencyTrolleyPanelProps {
  folderId: string;
  folderName: string;
  reports: EmergencyTrolleyReportItem[];
  isAdmin: boolean;
  onCreateReport: (payload: {
    folderId: string;
    tanggal: string;
    namaApoteker: string;
    depoUnit: string;
    jumlahObat: number;
    keteranganObat: string;
    jumlahBmhp: number;
    keteranganBmhp: string;
    tanggalKadaluarsa: string;
    gambar1?: File | null;
    gambar2?: File | null;
    gambar3?: File | null;
  }) => Promise<void>;
  onUpdateReport: (
    reportId: string,
    payload: {
      tanggal: string;
      namaApoteker: string;
      depoUnit: string;
      jumlahObat: number;
      keteranganObat: string;
      jumlahBmhp: number;
      keteranganBmhp: string;
      tanggalKadaluarsa: string;
      gambar1File?: File | null;
      gambar2File?: File | null;
      gambar3File?: File | null;
      clearGambar1?: boolean;
      clearGambar2?: boolean;
      clearGambar3?: boolean;
    }
  ) => Promise<void>;
  onDeleteReport: (report: EmergencyTrolleyReportItem) => Promise<void>;
}

function formatDateInputId(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

interface TrolleyImageThumbProps {
  imageName: string;
  label: string;
  onOpenPreview: (blobUrl: string, label: string) => void;
  onShowMissingInfo?: (label: string, reason: string) => void;
}

const TrolleyImageThumb: React.FC<TrolleyImageThumbProps> = ({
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

    fetchTrolleyImageBlobUrl(imageName)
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

  if (!imageName) return null;

  if (errorKind === 'missing') {
    const reason =
      'File gambar ini diunggah pada sesi server sebelumnya atau dari lingkungan lain, sehingga berkas fisiknya tidak tersedia di penyimpanan server saat ini. Admin dapat klik Edit pada baris laporan untuk mengunggah ulang gambar.';
    return (
      <button
        type="button"
        onClick={() => onShowMissingInfo?.(label, reason)}
        title={`${label}: Berkas gambar tidak tersedia di penyimpanan server. Klik untuk detail.`}
        className="w-11 h-11 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 flex flex-col items-center justify-center text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors cursor-pointer shrink-0"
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
        className="w-11 h-11 rounded-lg border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 flex flex-col items-center justify-center text-red-600 dark:text-red-300 cursor-pointer shrink-0"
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
        className="w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex flex-col items-center justify-center text-slate-600 dark:text-slate-300 hover:text-blue-700 cursor-pointer shrink-0"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span className="text-[9px] font-medium leading-none mt-0.5">Ulangi</span>
      </button>
    );
  }

  if (!blobUrl) {
    return (
      <span className="w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 animate-pulse block" />
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpenPreview(blobUrl, label)}
      title={`Lihat ${label}`}
      className="w-11 h-11 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 hover:ring-2 hover:ring-blue-600 transition-all cursor-pointer shrink-0 bg-slate-100 dark:bg-slate-800"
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

interface ImageUploadCardProps {
  id: string;
  label: string;
  file: File | null;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onSelect: (file: File | null) => void;
}

const ImageUploadCard: React.FC<ImageUploadCardProps> = ({
  id,
  label,
  file,
  inputRef,
  onSelect,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/60 p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-[11px] font-bold tracking-wide text-slate-700 dark:text-slate-200"
        >
          {label}
        </label>
        {file && (
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              if (inputRef.current) inputRef.current.value = '';
            }}
            className="text-[11px] font-semibold text-red-600 hover:text-red-700 inline-flex items-center gap-0.5 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Hapus</span>
          </button>
        )}
      </div>

      {previewUrl && file ? (
        <div className="space-y-1.5">
          <div className="aspect-[4/3] w-full rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
            <img src={previewUrl} alt={label} className="w-full h-full object-cover" />
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
            {file.name}
          </p>
          <p className="text-[10px] font-mono tabular-nums text-slate-400">
            {formatBytes(file.size)}
          </p>
        </div>
      ) : (
        <label
          htmlFor={id}
          className="min-h-[92px] rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-400 bg-white dark:bg-slate-900 flex flex-col items-center justify-center gap-1.5 p-3 text-center cursor-pointer transition-colors"
        >
          <ImagePlus className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Pilih Gambar
          </span>
          <span className="text-[10px] text-slate-400">JPG / PNG / WEBP</span>
        </label>
      )}

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0] || null;
          onSelect(picked);
        }}
      />
    </div>
  );
};

export const EmergencyTrolleyPanel: React.FC<EmergencyTrolleyPanelProps> = ({
  folderId,
  folderName,
  reports,
  isAdmin,
  onCreateReport,
  onUpdateReport,
  onDeleteReport,
}) => {
  const [tanggal, setTanggal] = useState('');
  const [namaApoteker, setNamaApoteker] = useState('');
  const [depoUnit, setDepoUnit] = useState('');
  const [jumlahObat, setJumlahObat] = useState('');
  const [keteranganObat, setKeteranganObat] = useState('');
  const [jumlahBmhp, setJumlahBmhp] = useState('');
  const [keteranganBmhp, setKeteranganBmhp] = useState('');
  const [tanggalKadaluarsa, setTanggalKadaluarsa] = useState('');
  const [gambar1File, setGambar1File] = useState<File | null>(null);
  const [gambar2File, setGambar2File] = useState<File | null>(null);
  const [gambar3File, setGambar3File] = useState<File | null>(null);
  const gambar1Ref = useRef<HTMLInputElement | null>(null);
  const gambar2Ref = useRef<HTMLInputElement | null>(null);
  const gambar3Ref = useRef<HTMLInputElement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTanggal, setEditTanggal] = useState('');
  const [editNamaApoteker, setEditNamaApoteker] = useState('');
  const [editDepoUnit, setEditDepoUnit] = useState('');
  const [editJumlahObat, setEditJumlahObat] = useState('');
  const [editKeteranganObat, setEditKeteranganObat] = useState('');
  const [editJumlahBmhp, setEditJumlahBmhp] = useState('');
  const [editKeteranganBmhp, setEditKeteranganBmhp] = useState('');
  const [editTanggalKadaluarsa, setEditTanggalKadaluarsa] = useState('');
  const [editGambar1File, setEditGambar1File] = useState<File | null>(null);
  const [editGambar2File, setEditGambar2File] = useState<File | null>(null);
  const [editGambar3File, setEditGambar3File] = useState<File | null>(null);
  const [clearGambar1, setClearGambar1] = useState(false);
  const [clearGambar2, setClearGambar2] = useState(false);
  const [clearGambar3, setClearGambar3] = useState(false);
  const [rowBusy, setRowBusy] = useState(false);
  const [exportingAll, setExportingAll] = useState(false);
  const [exportingRowId, setExportingRowId] = useState<string | null>(null);

  const [lightboxImage, setLightboxImage] = useState<{ url: string; label: string } | null>(null);
  const [missingImageInfo, setMissingImageInfo] = useState<{
    label: string;
    reason: string;
  } | null>(null);

  const folderReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = reports.filter((r) => r.folderId === folderId);
    if (!q) return list;
    return list.filter(
      (r) =>
        r.namaApoteker.toLowerCase().includes(q) ||
        (r.depoUnit || '').toLowerCase().includes(q) ||
        r.tanggal.toLowerCase().includes(q) ||
        r.tanggalKadaluarsa.toLowerCase().includes(q) ||
        (r.keteranganObat || '').toLowerCase().includes(q) ||
        (r.keteranganBmhp || '').toLowerCase().includes(q) ||
        r.submittedByName.toLowerCase().includes(q)
    );
  }, [reports, folderId, searchQuery]);

  const resetForm = () => {
    setTanggal('');
    setNamaApoteker('');
    setDepoUnit('');
    setJumlahObat('');
    setKeteranganObat('');
    setJumlahBmhp('');
    setKeteranganBmhp('');
    setTanggalKadaluarsa('');
    setGambar1File(null);
    setGambar2File(null);
    setGambar3File(null);
    if (gambar1Ref.current) gambar1Ref.current.value = '';
    if (gambar2Ref.current) gambar2Ref.current.value = '';
    if (gambar3Ref.current) gambar3Ref.current.value = '';
    setFormError(null);
  };

  const handleSelectImage = (slot: 1 | 2 | 3, picked: File | null) => {
    if (picked) {
      if (!picked.type.startsWith('image/')) {
        setFormError(`Gambar ${slot} harus berupa berkas gambar (JPG, PNG, WEBP, dll).`);
        return;
      }
      if (picked.size > 15 * 1024 * 1024) {
        setFormError(`Ukuran Gambar ${slot} maksimal 15 MB.`);
        return;
      }
    }
    setFormError(null);
    if (slot === 1) setGambar1File(picked);
    if (slot === 2) setGambar2File(picked);
    if (slot === 3) setGambar3File(picked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNama = namaApoteker.trim();
    const parsedObat = Number(jumlahObat);
    const parsedBmhp = Number(jumlahBmhp);

    if (!tanggal) {
      setFormError('Pertanyaan 1 (TANGGAL) wajib diisi.');
      return;
    }
    if (cleanNama.length < 2) {
      setFormError('Pertanyaan 2 (NAMA APOTEKER) wajib diisi minimal 2 karakter.');
      return;
    }
    if (jumlahObat.trim() === '' || !Number.isInteger(parsedObat) || parsedObat < 0) {
      setFormError('Pertanyaan 3 (JUMLAH OBAT) wajib diisi angka bulat >= 0.');
      return;
    }
    if (jumlahBmhp.trim() === '' || !Number.isInteger(parsedBmhp) || parsedBmhp < 0) {
      setFormError('Pertanyaan 4 (JUMLAH BMHP) wajib diisi angka bulat >= 0.');
      return;
    }
    if (!tanggalKadaluarsa) {
      setFormError('Pertanyaan 5 (TANGGAL KADALUARSA) wajib diisi.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await onCreateReport({
        folderId,
        tanggal,
        namaApoteker: cleanNama,
        depoUnit: depoUnit.trim(),
        jumlahObat: parsedObat,
        keteranganObat: keteranganObat.trim(),
        jumlahBmhp: parsedBmhp,
        keteranganBmhp: keteranganBmhp.trim(),
        tanggalKadaluarsa,
        gambar1: gambar1File,
        gambar2: gambar2File,
        gambar3: gambar3File,
      });
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan jawaban form.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (item: EmergencyTrolleyReportItem) => {
    setEditingId(item.id);
    setEditTanggal(item.tanggal);
    setEditNamaApoteker(item.namaApoteker);
    setEditDepoUnit(item.depoUnit || '');
    setEditJumlahObat(String(item.jumlahObat));
    setEditKeteranganObat(item.keteranganObat || '');
    setEditJumlahBmhp(String(item.jumlahBmhp));
    setEditKeteranganBmhp(item.keteranganBmhp || '');
    setEditTanggalKadaluarsa(item.tanggalKadaluarsa);
    setEditGambar1File(null);
    setEditGambar2File(null);
    setEditGambar3File(null);
    setClearGambar1(false);
    setClearGambar2(false);
    setClearGambar3(false);
  };

  const handleSaveEdit = async (reportId: string) => {
    const cleanNama = editNamaApoteker.trim();
    const parsedObat = Number(editJumlahObat);
    const parsedBmhp = Number(editJumlahBmhp);
    if (
      !editTanggal ||
      cleanNama.length < 2 ||
      !Number.isInteger(parsedObat) ||
      parsedObat < 0 ||
      !Number.isInteger(parsedBmhp) ||
      parsedBmhp < 0 ||
      !editTanggalKadaluarsa
    ) {
      setFormError('Semua kolom edit wajib diisi dengan format yang benar.');
      return;
    }
    setRowBusy(true);
    setFormError(null);
    try {
      await onUpdateReport(reportId, {
        tanggal: editTanggal,
        namaApoteker: cleanNama,
        depoUnit: editDepoUnit.trim(),
        jumlahObat: parsedObat,
        keteranganObat: editKeteranganObat.trim(),
        jumlahBmhp: parsedBmhp,
        keteranganBmhp: editKeteranganBmhp.trim(),
        tanggalKadaluarsa: editTanggalKadaluarsa,
        gambar1File: editGambar1File,
        gambar2File: editGambar2File,
        gambar3File: editGambar3File,
        clearGambar1,
        clearGambar2,
        clearGambar3,
      });
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memperbarui data laporan.');
    } finally {
      setRowBusy(false);
    }
  };

  const handleExportExcelAll = async () => {
    if (folderReports.length === 0 || exportingAll) return;
    setExportingAll(true);
    setFormError(null);
    try {
      await downloadEmergencyTrolleyExcelAll(folderId, searchQuery);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengunduh file Excel.');
    } finally {
      setExportingAll(false);
    }
  };

  const handleExportExcelSingle = async (item: EmergencyTrolleyReportItem) => {
    if (exportingRowId) return;
    setExportingRowId(item.id);
    setFormError(null);
    try {
      await downloadEmergencyTrolleyExcelSingle(
        item.id,
        `laporan-troli-${item.tanggal || 'data'}.xlsx`
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengunduh file Excel laporan.');
    } finally {
      setExportingRowId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Form Isian User */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Form Isian {folderName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Silakan lengkapi seluruh pertanyaan di bawah ini lalu klik Simpan Jawaban.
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="trolley-tanggal"
                className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200 mb-1.5"
              >
                1. TANGGAL <span className="text-red-500">*</span>
              </label>
              <input
                id="trolley-tanggal"
                type="date"
                required
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="trolley-nama-apoteker"
                className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200 mb-1.5"
              >
                2. NAMA APOTEKER <span className="text-red-500">*</span>
              </label>
              <input
                id="trolley-nama-apoteker"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={namaApoteker}
                onChange={(e) => setNamaApoteker(e.target.value)}
                placeholder="Isi nama apoteker pemeriksa..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="mt-2.5">
                <label
                  htmlFor="trolley-depo-unit"
                  className="block text-[11px] font-semibold tracking-wide text-slate-600 dark:text-slate-300 mb-1"
                >
                  DEPO / UNIT
                </label>
                <input
                  id="trolley-depo-unit"
                  type="text"
                  maxLength={100}
                  value={depoUnit}
                  onChange={(e) => setDepoUnit(e.target.value)}
                  placeholder="Isi depo / unit (misal IGD, ICU, Rawat Inap)..."
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="trolley-jumlah-obat"
                className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200 mb-1.5"
              >
                3. JUMLAH OBAT <span className="text-red-500">*</span>
              </label>
              <input
                id="trolley-jumlah-obat"
                type="number"
                required
                min={0}
                step={1}
                value={jumlahObat}
                onChange={(e) => setJumlahObat(e.target.value)}
                placeholder="Masukkan jumlah obat..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="mt-2.5">
                <label
                  htmlFor="trolley-keterangan-obat"
                  className="block text-[11px] font-semibold tracking-wide text-slate-600 dark:text-slate-300 mb-1"
                >
                  Keterangan Obat
                </label>
                <textarea
                  id="trolley-keterangan-obat"
                  rows={2}
                  maxLength={300}
                  value={keteranganObat}
                  onChange={(e) => setKeteranganObat(e.target.value)}
                  placeholder="Isi keterangan jumlah obat (misal nama obat, satuan, kondisi)..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="trolley-jumlah-bmhp"
                className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200 mb-1.5"
              >
                4. JUMLAH BMHP <span className="text-red-500">*</span>
              </label>
              <input
                id="trolley-jumlah-bmhp"
                type="number"
                required
                min={0}
                step={1}
                value={jumlahBmhp}
                onChange={(e) => setJumlahBmhp(e.target.value)}
                placeholder="Masukkan jumlah BMHP..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="mt-2.5">
                <label
                  htmlFor="trolley-keterangan-bmhp"
                  className="block text-[11px] font-semibold tracking-wide text-slate-600 dark:text-slate-300 mb-1"
                >
                  Keterangan BMHP
                </label>
                <textarea
                  id="trolley-keterangan-bmhp"
                  rows={2}
                  maxLength={300}
                  value={keteranganBmhp}
                  onChange={(e) => setKeteranganBmhp(e.target.value)}
                  placeholder="Isi keterangan jumlah BMHP (misal jenis alat, satuan, kondisi)..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="trolley-tanggal-kadaluarsa"
                className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200 mb-1.5"
              >
                5. TANGGAL KADALUARSA <span className="text-red-500">*</span>
              </label>
              <input
                id="trolley-tanggal-kadaluarsa"
                type="date"
                required
                value={tanggalKadaluarsa}
                onChange={(e) => setTanggalKadaluarsa(e.target.value)}
                className="w-full md:max-w-sm min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="md:col-span-2">
              <p className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200 mb-2">
                6. GAMBAR DOKUMENTASI (3 KOLOM)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <ImageUploadCard
                  id="trolley-gambar-1"
                  label="Gambar 1"
                  file={gambar1File}
                  inputRef={gambar1Ref}
                  onSelect={(f) => handleSelectImage(1, f)}
                />
                <ImageUploadCard
                  id="trolley-gambar-2"
                  label="Gambar 2"
                  file={gambar2File}
                  inputRef={gambar2Ref}
                  onSelect={(f) => handleSelectImage(2, f)}
                />
                <ImageUploadCard
                  id="trolley-gambar-3"
                  label="Gambar 3"
                  file={gambar3File}
                  inputRef={gambar3Ref}
                  onSelect={(f) => handleSelectImage(3, f)}
                />
              </div>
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
              <span>{submitting ? 'Menyimpan...' : 'Simpan Jawaban'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Daftar Hasil Isian User */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Data Isian Laporan Troli Emergensi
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
                placeholder="Cari apoteker, depo/unit, atau tanggal..."
                className="min-h-[40px] w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 pl-8 pr-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {folderReports.length > 0 && (
              <button
                type="button"
                disabled={exportingAll}
                onClick={handleExportExcelAll}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 px-3.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{exportingAll ? 'Menyiapkan Excel...' : 'Unduh Excel (.xlsx)'}</span>
              </button>
            )}
          </div>
        </div>

        {folderReports.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada data laporan yang diisi. Silakan isi form di atas untuk mencatat laporan pertama.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 pl-6 pr-3">1. Tanggal</th>
                    <th className="py-3 px-3">2. Nama Apoteker</th>
                    <th className="py-3 px-3 text-right">3. Jumlah Obat</th>
                    <th className="py-3 px-3 text-right">4. Jumlah BMHP</th>
                    <th className="py-3 px-3">5. Tgl Kadaluarsa</th>
                    <th className="py-3 px-3">6. Gambar</th>
                    <th className="py-3 px-3">Diisi Oleh</th>
                    <th className="py-3 pl-3 pr-6 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {folderReports.map((item) => {
                    const isEditing = isAdmin && editingId === item.id;
                    const hasAnyImage = Boolean(item.gambar1 || item.gambar2 || item.gambar3);

                    if (isEditing) {
                      return (
                        <tr key={item.id} className="bg-blue-50/40 dark:bg-blue-950/20">
                          <td className="py-2.5 pl-6 pr-2 align-top">
                            <input
                              type="date"
                              value={editTanggal}
                              onChange={(e) => setEditTanggal(e.target.value)}
                              className="min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                            />
                          </td>
                          <td className="py-2.5 px-2 align-top">
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                value={editNamaApoteker}
                                onChange={(e) => setEditNamaApoteker(e.target.value)}
                                maxLength={100}
                                placeholder="Nama apoteker..."
                                className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                              />
                              <input
                                type="text"
                                value={editDepoUnit}
                                onChange={(e) => setEditDepoUnit(e.target.value)}
                                maxLength={100}
                                placeholder="Depo / Unit..."
                                className="w-full min-h-[32px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-[11px]"
                              />
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-right align-top">
                            <div className="space-y-1.5">
                              <input
                                type="number"
                                min={0}
                                step={1}
                                value={editJumlahObat}
                                onChange={(e) => setEditJumlahObat(e.target.value)}
                                className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-right font-mono"
                              />
                              <input
                                type="text"
                                maxLength={300}
                                value={editKeteranganObat}
                                onChange={(e) => setEditKeteranganObat(e.target.value)}
                                placeholder="Ket. obat..."
                                className="w-full min-h-[32px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-[11px]"
                              />
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-right align-top">
                            <div className="space-y-1.5">
                              <input
                                type="number"
                                min={0}
                                step={1}
                                value={editJumlahBmhp}
                                onChange={(e) => setEditJumlahBmhp(e.target.value)}
                                className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-right font-mono"
                              />
                              <input
                                type="text"
                                maxLength={300}
                                value={editKeteranganBmhp}
                                onChange={(e) => setEditKeteranganBmhp(e.target.value)}
                                placeholder="Ket. BMHP..."
                                className="w-full min-h-[32px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-[11px]"
                              />
                            </div>
                          </td>
                          <td className="py-2.5 px-2 align-top">
                            <input
                              type="date"
                              value={editTanggalKadaluarsa}
                              onChange={(e) => setEditTanggalKadaluarsa(e.target.value)}
                              className="min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                            />
                          </td>
                          <td className="py-2.5 px-2 align-top">
                            <div className="space-y-1.5 min-w-[140px]">
                              {[1, 2, 3].map((slot) => {
                                const existing =
                                  slot === 1
                                    ? item.gambar1
                                    : slot === 2
                                      ? item.gambar2
                                      : item.gambar3;
                                const isCleared =
                                  slot === 1
                                    ? clearGambar1
                                    : slot === 2
                                      ? clearGambar2
                                      : clearGambar3;
                                const newFile =
                                  slot === 1
                                    ? editGambar1File
                                    : slot === 2
                                      ? editGambar2File
                                      : editGambar3File;
                                return (
                                  <div key={slot} className="flex items-center gap-1 text-[11px]">
                                    <label className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-0.5 cursor-pointer truncate max-w-[115px]">
                                      <ImagePlus className="w-3 h-3 shrink-0" />
                                      <span className="truncate">
                                        {newFile
                                          ? newFile.name
                                          : existing && !isCleared
                                            ? `G${slot} ada`
                                            : `G${slot}`}
                                      </span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="sr-only"
                                        onChange={(e) => {
                                          const f = e.target.files?.[0] || null;
                                          if (slot === 1) {
                                            setEditGambar1File(f);
                                            if (f) setClearGambar1(false);
                                          } else if (slot === 2) {
                                            setEditGambar2File(f);
                                            if (f) setClearGambar2(false);
                                          } else {
                                            setEditGambar3File(f);
                                            if (f) setClearGambar3(false);
                                          }
                                        }}
                                      />
                                    </label>
                                    {(newFile || (existing && !isCleared)) && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (slot === 1) {
                                            setEditGambar1File(null);
                                            setClearGambar1(true);
                                          } else if (slot === 2) {
                                            setEditGambar2File(null);
                                            setClearGambar2(true);
                                          } else {
                                            setEditGambar3File(null);
                                            setClearGambar3(true);
                                          }
                                        }}
                                        className="text-red-600 hover:text-red-700 cursor-pointer"
                                        aria-label={`Hapus gambar ${slot}`}
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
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
                        <td className="py-3.5 pl-6 pr-3 font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap align-top">
                          {formatDateInputId(item.tanggal)}
                        </td>
                        <td className="py-3.5 px-3 align-top">
                          <span className="font-semibold text-slate-900 dark:text-white block">
                            {item.namaApoteker}
                          </span>
                          {item.depoUnit && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5 break-words">
                              Depo / Unit: {item.depoUnit}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right align-top">
                          <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200 block">
                            {item.jumlahObat}
                          </span>
                          {item.keteranganObat && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5 max-w-[180px] ml-auto break-words">
                              {item.keteranganObat}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right align-top">
                          <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200 block">
                            {item.jumlahBmhp}
                          </span>
                          {item.keteranganBmhp && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5 max-w-[180px] ml-auto break-words">
                              {item.keteranganBmhp}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap align-top">
                          {formatDateInputId(item.tanggalKadaluarsa)}
                        </td>
                        <td className="py-3.5 px-3 align-top">
                          {hasAnyImage ? (
                            <div className="flex items-center gap-1.5">
                              {item.gambar1 && (
                                <TrolleyImageThumb
                                  imageName={item.gambar1}
                                  label="Gambar 1"
                                  onOpenPreview={(url, label) => setLightboxImage({ url, label })}
                                  onShowMissingInfo={(label, reason) =>
                                    setMissingImageInfo({ label, reason })
                                  }
                                />
                              )}
                              {item.gambar2 && (
                                <TrolleyImageThumb
                                  imageName={item.gambar2}
                                  label="Gambar 2"
                                  onOpenPreview={(url, label) => setLightboxImage({ url, label })}
                                  onShowMissingInfo={(label, reason) =>
                                    setMissingImageInfo({ label, reason })
                                  }
                                />
                              )}
                              {item.gambar3 && (
                                <TrolleyImageThumb
                                  imageName={item.gambar3}
                                  label="Gambar 3"
                                  onOpenPreview={(url, label) => setLightboxImage({ url, label })}
                                  onShowMissingInfo={(label, reason) =>
                                    setMissingImageInfo({ label, reason })
                                  }
                                />
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 align-top">
                          <p className="text-xs text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
                            {item.submittedByName}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-400">
                            {formatDateId(item.createdAt)}
                          </p>
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right align-top">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={exportingRowId === item.id}
                              onClick={() => handleExportExcelSingle(item)}
                              title="Unduh Excel laporan ini"
                              aria-label="Unduh Excel laporan"
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 px-2.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                              <span>{exportingRowId === item.id ? '...' : 'Excel'}</span>
                            </button>
                            {isAdmin && (
                              <>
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
                              </>
                            )}
                          </div>
                        </td>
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
                const hasAnyImage = Boolean(item.gambar1 || item.gambar2 || item.gambar3);

                if (isEditingMobile) {
                  return (
                    <div key={item.id} className="p-4 space-y-3 bg-blue-50/40 dark:bg-blue-950/20">
                      <div className="grid grid-cols-1 gap-2.5">
                        <input
                          type="date"
                          value={editTanggal}
                          onChange={(e) => setEditTanggal(e.target.value)}
                          className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                        />
                        <input
                          type="text"
                          value={editNamaApoteker}
                          onChange={(e) => setEditNamaApoteker(e.target.value)}
                          maxLength={100}
                          placeholder="Nama apoteker..."
                          className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                        />
                        <input
                          type="text"
                          value={editDepoUnit}
                          onChange={(e) => setEditDepoUnit(e.target.value)}
                          maxLength={100}
                          placeholder="Depo / Unit..."
                          className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                        />
                        <div className="grid grid-cols-1 gap-2">
                          <div className="space-y-1.5">
                            <input
                              type="number"
                              min={0}
                              step={1}
                              value={editJumlahObat}
                              onChange={(e) => setEditJumlahObat(e.target.value)}
                              placeholder="Jumlah obat"
                              className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono"
                            />
                            <input
                              type="text"
                              maxLength={300}
                              value={editKeteranganObat}
                              onChange={(e) => setEditKeteranganObat(e.target.value)}
                              placeholder="Keterangan obat..."
                              className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <input
                              type="number"
                              min={0}
                              step={1}
                              value={editJumlahBmhp}
                              onChange={(e) => setEditJumlahBmhp(e.target.value)}
                              placeholder="Jumlah BMHP"
                              className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono"
                            />
                            <input
                              type="text"
                              maxLength={300}
                              value={editKeteranganBmhp}
                              onChange={(e) => setEditKeteranganBmhp(e.target.value)}
                              placeholder="Keterangan BMHP..."
                              className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                            />
                          </div>
                        </div>
                        <input
                          type="date"
                          value={editTanggalKadaluarsa}
                          onChange={(e) => setEditTanggalKadaluarsa(e.target.value)}
                          className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                        />
                        <div className="grid grid-cols-3 gap-2">
                          {[1, 2, 3].map((slot) => {
                            const existing =
                              slot === 1
                                ? item.gambar1
                                : slot === 2
                                  ? item.gambar2
                                  : item.gambar3;
                            const isCleared =
                              slot === 1
                                ? clearGambar1
                                : slot === 2
                                  ? clearGambar2
                                  : clearGambar3;
                            const newFile =
                              slot === 1
                                ? editGambar1File
                                : slot === 2
                                  ? editGambar2File
                                  : editGambar3File;
                            return (
                              <div key={slot} className="space-y-1">
                                <label className="min-h-[36px] flex items-center justify-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-[11px] cursor-pointer truncate">
                                  <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">
                                    {newFile
                                      ? newFile.name
                                      : existing && !isCleared
                                        ? `G${slot} ada`
                                        : `Gambar ${slot}`}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="sr-only"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0] || null;
                                      if (slot === 1) {
                                        setEditGambar1File(f);
                                        if (f) setClearGambar1(false);
                                      } else if (slot === 2) {
                                        setEditGambar2File(f);
                                        if (f) setClearGambar2(false);
                                      } else {
                                        setEditGambar3File(f);
                                        if (f) setClearGambar3(false);
                                      }
                                    }}
                                  />
                                </label>
                                {(newFile || (existing && !isCleared)) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (slot === 1) {
                                        setEditGambar1File(null);
                                        setClearGambar1(true);
                                      } else if (slot === 2) {
                                        setEditGambar2File(null);
                                        setClearGambar2(true);
                                      } else {
                                        setEditGambar3File(null);
                                        setClearGambar3(true);
                                      }
                                    }}
                                    className="text-[10px] text-red-600 font-semibold cursor-pointer"
                                  >
                                    Hapus G{slot}
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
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
                  <div key={item.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {item.namaApoteker}
                        </p>
                        {item.depoUnit && (
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            Depo / Unit: {item.depoUnit}
                          </p>
                        )}
                        <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          Tanggal: {formatDateInputId(item.tanggal)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={exportingRowId === item.id}
                          onClick={() => handleExportExcelSingle(item)}
                          className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 px-2.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                          aria-label="Unduh Excel laporan"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>{exportingRowId === item.id ? '...' : 'Excel'}</span>
                        </button>
                        {isAdmin && (
                          <>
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
                          </>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 dark:bg-slate-950 rounded-xl p-2.5">
                      <div>
                        <span className="text-slate-500 block">Obat</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white block">
                          {item.jumlahObat}
                        </span>
                        {item.keteranganObat && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5 break-words">
                            {item.keteranganObat}
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-slate-500 block">BMHP</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white block">
                          {item.jumlahBmhp}
                        </span>
                        {item.keteranganBmhp && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5 break-words">
                            {item.keteranganBmhp}
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-slate-500 block">Kadaluarsa</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">
                          {formatDateInputId(item.tanggalKadaluarsa)}
                        </span>
                      </div>
                    </div>
                    {hasAnyImage && (
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        {item.gambar1 ? (
                          <TrolleyImageThumb
                            imageName={item.gambar1}
                            label="Gambar 1"
                            onOpenPreview={(url, label) => setLightboxImage({ url, label })}
                            onShowMissingInfo={(label, reason) =>
                              setMissingImageInfo({ label, reason })
                            }
                          />
                        ) : (
                          <div />
                        )}
                        {item.gambar2 ? (
                          <TrolleyImageThumb
                            imageName={item.gambar2}
                            label="Gambar 2"
                            onOpenPreview={(url, label) => setLightboxImage({ url, label })}
                            onShowMissingInfo={(label, reason) =>
                              setMissingImageInfo({ label, reason })
                            }
                          />
                        ) : (
                          <div />
                        )}
                        {item.gambar3 ? (
                          <TrolleyImageThumb
                            imageName={item.gambar3}
                            label="Gambar 3"
                            onOpenPreview={(url, label) => setLightboxImage({ url, label })}
                            onShowMissingInfo={(label, reason) =>
                              setMissingImageInfo({ label, reason })
                            }
                          />
                        ) : (
                          <div />
                        )}
                      </div>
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
                  download={`${lightboxImage.label.toLowerCase().replace(/\s+/g, '-')}.jpg`}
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
