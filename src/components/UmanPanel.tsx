import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  CalendarPlus,
  Check,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  Indent,
  Italic,
  List,
  ListOrdered,
  Outdent,
  Paperclip,
  PenLine,
  Plus,
  Printer,
  Redo2,
  Save,
  Search,
  Trash2,
  Underline,
  Undo2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  buildBlankUmanPackage,
  OFFICIAL_BAYU_ASIH_KOP_IMAGE,
  sanitizeNotulenBodyHtml,
  type MasterEmployeeItem,
  type NotulenLetterItem,
  type UmanAttendanceRow,
  type UmanPackageItem,
  type UmanPackagePayload,
} from '../types/vault';
import {
  deleteUmanMaterial,
  deleteUmanPhoto,
  deleteUmanUndanganFile,
  downloadUmanFile,
  downloadUmanPackagePdf,
  fetchUmanFileObjectUrl,
  formatBytes,
  parseUmanAttendanceFile,
  uploadUmanMaterial,
  uploadUmanPhotos,
  uploadUmanUndanganFile,
} from '../lib/vaultApi';

interface UmanPanelProps {
  packages: UmanPackageItem[];
  notulenLetters: NotulenLetterItem[];
  isAdmin: boolean;
  currentUserUid: string;
  masterEmployees: MasterEmployeeItem[];
  onCreatePackage: (payload: UmanPackagePayload) => Promise<UmanPackageItem>;
  onUpdatePackage: (
    packageId: string,
    payload: Partial<UmanPackagePayload>
  ) => Promise<UmanPackageItem>;
  onDeletePackage: (pkg: UmanPackageItem) => Promise<void>;
  onReplacePackageState: (pkg: UmanPackageItem) => void;
  onShowToast: (msg: string) => void;
}

type UmanSubTab = 'undangan' | 'attendance' | 'notulen' | 'photos' | 'materials' | 'preview';

function makeLocalId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function packageToEditableDraft(pkg: UmanPackageItem): UmanPackagePayload {
  return {
    id: pkg.id,
    title: pkg.title,
    meetingDate: pkg.meetingDate,
    status: pkg.status,
    linkedLetterId: pkg.linkedLetterId || '',
    includeUndanganInExport: pkg.includeUndanganInExport !== false,
    undangan: { ...pkg.undangan },
    undanganAttachmentFile: pkg.undanganAttachmentFile ? { ...pkg.undanganAttachmentFile } : null,
    includeAttendanceInExport: pkg.includeAttendanceInExport !== false,
    attendanceTitle: pkg.attendanceTitle,
    attendanceSubtitle: pkg.attendanceSubtitle,
    attendanceHariTanggal: pkg.attendanceHariTanggal,
    attendanceWaktu: pkg.attendanceWaktu,
    attendanceTempat: pkg.attendanceTempat,
    attendanceAcara: pkg.attendanceAcara,
    attendancePimpinan: pkg.attendancePimpinan,
    attendanceRows: (pkg.attendanceRows || []).map((r) => ({ ...r })),
    attendanceSignerLocationDate: pkg.attendanceSignerLocationDate,
    attendanceSignerRole: pkg.attendanceSignerRole,
    attendanceSignerName: pkg.attendanceSignerName,
    attendanceFooterNote: pkg.attendanceFooterNote,
    includeNotulenInExport: pkg.includeNotulenInExport !== false,
    notulenRapat: pkg.notulenRapat,
    notulenHariTanggal: pkg.notulenHariTanggal,
    notulenWaktuPanggilan: pkg.notulenWaktuPanggilan,
    notulenWaktuRapat: pkg.notulenWaktuRapat,
    notulenAcara: pkg.notulenAcara,
    notulenAnggota: [...(pkg.notulenAnggota || [])],
    notulenKegiatan: [...(pkg.notulenKegiatan || [])],
    notulenPembahasanHtml: sanitizeNotulenBodyHtml(pkg.notulenPembahasanHtml),
    notulenKeputusanHtml: sanitizeNotulenBodyHtml(pkg.notulenKeputusanHtml),
    notulenSignerRole: pkg.notulenSignerRole,
    notulenSignerName: pkg.notulenSignerName,
    notulenFooterNote: pkg.notulenFooterNote,
    includeDocumentationInExport: pkg.includeDocumentationInExport !== false,
    documentationHeading: pkg.documentationHeading,
    photos: (pkg.photos || []).map((p) => ({ ...p })),
    includeMaterialsInExport: pkg.includeMaterialsInExport !== false,
    materialsSummary: pkg.materialsSummary || '',
    materials: (pkg.materials || []).map((m) => ({ ...m })),
  };
}

function extractDetailFromHtml(html: string, label: string): string {
  if (!html) return '';
  const stripped = html
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/td>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ');
  const rx = new RegExp(`${label}\\s*[:\\-]\\s*([^\\n]+)`, 'i');
  const match = rx.exec(stripped);
  return match ? match[1].replace(/\s+/g, ' ').trim() : '';
}

interface SignaturePadModalProps {
  participantName: string;
  initialDataUrl?: string;
  onSave: (dataUrl: string) => void;
  onClose: () => void;
}

const SignaturePadModal: React.FC<SignaturePadModalProps> = ({
  participantName,
  initialDataUrl,
  onSave,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(Boolean(initialDataUrl));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (initialDataUrl && initialDataUrl.startsWith('data:image/')) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = initialDataUrl;
    }
  }, [initialDataUrl]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    drawingRef.current = true;
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleCommit = () => {
    if (!hasStroke) {
      onSave('');
      onClose();
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Create transparent background version so signature blends cleanly into table cells
    const offscreen = document.createElement('canvas');
    offscreen.width = canvas.width;
    offscreen.height = canvas.height;
    const octx = offscreen.getContext('2d');
    const sctx = canvas.getContext('2d');
    if (octx && sctx) {
      const imgData = sctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235) {
          data[i + 3] = 0;
        }
      }
      octx.putImageData(imgData, 0, 0);
      onSave(offscreen.toDataURL('image/png'));
    } else {
      onSave(canvas.toDataURL('image/png'));
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Tanda Tangan Peserta
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[300px]">
              {participantName || 'Peserta Rapat'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup tanda tangan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white overflow-hidden">
          <canvas
            ref={canvasRef}
            width={420}
            height={170}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-[170px] touch-none cursor-crosshair block bg-white"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleClear}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Bersihkan</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleCommit}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Simpan TTD</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const UmanPanel: React.FC<UmanPanelProps> = ({
  packages,
  notulenLetters,
  isAdmin,
  currentUserUid,
  masterEmployees,
  onCreatePackage,
  onUpdatePackage,
  onDeletePackage,
  onReplacePackageState,
  onShowToast,
}) => {
  const masterEmployeeNames = useMemo(
    () => masterEmployees.map((m) => m.name).filter(Boolean),
    [masterEmployees]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'draft' | 'final'>('ALL');
  const [activePackageId, setActivePackageId] = useState<string>('');
  const [draft, setDraft] = useState<UmanPackagePayload>(() =>
    buildBlankUmanPackage(masterEmployeeNames)
  );
  const [activeSubTab, setActiveSubTab] = useState<UmanSubTab>('undangan');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [uploadingMaterial, setUploadingMaterial] = useState(false);
  const [uploadingUndangan, setUploadingUndangan] = useState(false);
  const [uploadingAttendance, setUploadingAttendance] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [quickPickEmpId, setQuickPickEmpId] = useState('');
  const [newAnggotaInput, setNewAnggotaInput] = useState('');
  const [newKegiatanInput, setNewKegiatanInput] = useState('');

  // Materials Add Form
  const [matTitle, setMatTitle] = useState('');
  const [matUrl, setMatUrl] = useState('');
  const [matNotes, setMatNotes] = useState('');
  const [matFile, setMatFile] = useState<File | null>(null);
  const matFileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const undanganFileInputRef = useRef<HTMLInputElement>(null);
  const attendanceUploadInputRef = useRef<HTMLInputElement>(null);

  // Signature Modal
  const [signingRowId, setSigningRowId] = useState<string | null>(null);

  // Secure object-URL image cache for /api/vault/uman-files/:fileName
  const [fileObjectUrls, setFileObjectUrls] = useState<Record<string, string>>({});
  const objectUrlCacheRef = useRef<Record<string, string>>({});

  // Rich HTML Editor Refs for Notulen (Pembahasan & Keputusan)
  const pembahasanRef = useRef<HTMLDivElement>(null);
  const keputusanRef = useRef<HTMLDivElement>(null);
  const pembahasanHtmlRef = useRef<string>(draft.notulenPembahasanHtml);
  const keputusanHtmlRef = useRef<string>(draft.notulenKeputusanHtml);

  const filteredPackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return packages.filter((pkg) => {
      if (statusFilter !== 'ALL' && pkg.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = `${pkg.title} ${pkg.meetingDate} ${pkg.undangan?.nomor || ''} ${
        pkg.notulenAcara || ''
      } ${pkg.createdByName}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [packages, statusFilter, searchQuery]);

  const activeSavedPackage = useMemo(
    () => packages.find((p) => p.id === activePackageId) || null,
    [packages, activePackageId]
  );

  // Auto-select first saved package on mount
  useEffect(() => {
    if (!activePackageId && packages.length > 0 && !hasUnsavedChanges) {
      const first = packages[0];
      setActivePackageId(first.id);
      const next = packageToEditableDraft(first);
      setDraft(next);
      pembahasanHtmlRef.current = next.notulenPembahasanHtml;
      keputusanHtmlRef.current = next.notulenKeputusanHtml;
      if (pembahasanRef.current) pembahasanRef.current.innerHTML = next.notulenPembahasanHtml;
      if (keputusanRef.current) keputusanRef.current.innerHTML = next.notulenKeputusanHtml;
      setHasUnsavedChanges(false);
    }
  }, [packages, activePackageId, hasUnsavedChanges]);

  // Sync contentEditable DOM when switching to Notulen sub-tab or switching active package
  useEffect(() => {
    if (activeSubTab === 'notulen') {
      if (pembahasanRef.current && pembahasanRef.current.innerHTML !== pembahasanHtmlRef.current) {
        pembahasanRef.current.innerHTML = pembahasanHtmlRef.current;
      }
      if (keputusanRef.current && keputusanRef.current.innerHTML !== keputusanHtmlRef.current) {
        keputusanRef.current.innerHTML = keputusanHtmlRef.current;
      }
    }
  }, [activeSubTab, activePackageId]);

  // Load image blob URLs for authenticated UMAN images (photos, undangan image, material images)
  useEffect(() => {
    const needed = new Set<string>();
    (draft.photos || []).forEach((p) => {
      if (p.fileName) needed.add(p.fileName);
    });
    if (
      draft.undanganAttachmentFile?.fileName &&
      draft.undanganAttachmentFile.mimeType.startsWith('image/')
    ) {
      needed.add(draft.undanganAttachmentFile.fileName);
    }
    (draft.materials || []).forEach((m) => {
      if (m.fileName && m.mimeType.startsWith('image/')) {
        needed.add(m.fileName);
      }
    });

    let cancelled = false;
    needed.forEach((fileName) => {
      if (objectUrlCacheRef.current[fileName]) return;
      void fetchUmanFileObjectUrl(fileName)
        .then((url) => {
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          objectUrlCacheRef.current[fileName] = url;
          setFileObjectUrls((prev) => ({ ...prev, [fileName]: url }));
        })
        .catch(() => {
          // Silently handled by UI fallback
        });
    });

    return () => {
      cancelled = true;
    };
  }, [draft.photos, draft.undanganAttachmentFile, draft.materials]);

  // Revoke all cached object URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(objectUrlCacheRef.current).forEach((url) => URL.revokeObjectURL(url));
      objectUrlCacheRef.current = {};
    };
  }, []);

  const syncNotulenEditorsDom = useCallback((pembahasanHtml: string, keputusanHtml: string) => {
    const safePem = sanitizeNotulenBodyHtml(pembahasanHtml);
    const safeKep = sanitizeNotulenBodyHtml(keputusanHtml);
    pembahasanHtmlRef.current = safePem;
    keputusanHtmlRef.current = safeKep;
    if (pembahasanRef.current) pembahasanRef.current.innerHTML = safePem;
    if (keputusanRef.current) keputusanRef.current.innerHTML = safeKep;
  }, []);

  const buildSanitizedDraftPayload = useCallback((): UmanPackagePayload => {
    const currentPem = pembahasanRef.current
      ? sanitizeNotulenBodyHtml(pembahasanRef.current.innerHTML)
      : sanitizeNotulenBodyHtml(pembahasanHtmlRef.current || draft.notulenPembahasanHtml);
    const currentKep = keputusanRef.current
      ? sanitizeNotulenBodyHtml(keputusanRef.current.innerHTML)
      : sanitizeNotulenBodyHtml(keputusanHtmlRef.current || draft.notulenKeputusanHtml);
    return {
      ...draft,
      notulenPembahasanHtml: currentPem,
      notulenKeputusanHtml: currentKep,
    };
  }, [draft]);

  const ensurePersistedPackageId = useCallback(async (): Promise<string> => {
    if (activePackageId && activeSavedPackage) {
      return activePackageId;
    }
    const payload = buildSanitizedDraftPayload();
    const created = await onCreatePackage({
      ...payload,
      id: makeLocalId('uman'),
    });
    setActivePackageId(created.id);
    const nextDraft = packageToEditableDraft(created);
    setDraft(nextDraft);
    syncNotulenEditorsDom(nextDraft.notulenPembahasanHtml, nextDraft.notulenKeputusanHtml);
    setHasUnsavedChanges(false);
    return created.id;
  }, [activePackageId, activeSavedPackage, buildSanitizedDraftPayload, onCreatePackage, syncNotulenEditorsDom]);

  const handleSelectPackage = (pkg: UmanPackageItem) => {
    const next = packageToEditableDraft(pkg);
    setActivePackageId(pkg.id);
    setDraft(next);
    syncNotulenEditorsDom(next.notulenPembahasanHtml, next.notulenKeputusanHtml);
    setHasUnsavedChanges(false);
    setConfirmDeleteId(null);
  };

  const handleCreateNewBlank = () => {
    const blank = buildBlankUmanPackage(masterEmployeeNames);
    setActivePackageId('');
    setDraft(blank);
    syncNotulenEditorsDom(blank.notulenPembahasanHtml, blank.notulenKeputusanHtml);
    setHasUnsavedChanges(true);
    setActiveSubTab('undangan');
    onShowToast('Paket UMAN baru disiapkan. Isi bagian yang diperlukan lalu klik Simpan UMAN.');
  };

  const handleDuplicatePackage = (pkg: UmanPackageItem) => {
    const copy = packageToEditableDraft(pkg);
    copy.id = undefined;
    copy.title = `${pkg.title} (Salinan)`;
    copy.status = 'draft';
    copy.undanganAttachmentFile = null;
    copy.photos = [];
    copy.materials = [];
    setActivePackageId('');
    setDraft(copy);
    syncNotulenEditorsDom(copy.notulenPembahasanHtml, copy.notulenKeputusanHtml);
    setHasUnsavedChanges(true);
    onShowToast('Salinan teks UMAN dimuat sebagai draft baru (lampiran/foto perlu diunggah ulang).');
  };

  const updateDraft = (patch: Partial<UmanPackagePayload>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setHasUnsavedChanges(true);
  };

  const updateUndangan = (patch: Partial<UmanPackagePayload['undangan']>) => {
    setDraft((prev) => ({
      ...prev,
      undangan: { ...prev.undangan, ...patch },
    }));
    setHasUnsavedChanges(true);
  };

  const handleSavePackage = async () => {
    const payload = buildSanitizedDraftPayload();
    if (!payload.title.trim()) {
      onShowToast('Judul paket UMAN wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      let saved: UmanPackageItem;
      if (activePackageId && activeSavedPackage) {
        saved = await onUpdatePackage(activePackageId, payload);
      } else {
        saved = await onCreatePackage({ ...payload, id: makeLocalId('uman') });
        setActivePackageId(saved.id);
      }
      const next = packageToEditableDraft(saved);
      setDraft(next);
      syncNotulenEditorsDom(next.notulenPembahasanHtml, next.notulenKeputusanHtml);
      setHasUnsavedChanges(false);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal menyimpan dokumen UMAN.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirm = async (pkg: UmanPackageItem) => {
    setDeletingId(pkg.id);
    try {
      await onDeletePackage(pkg);
      setConfirmDeleteId(null);
      if (activePackageId === pkg.id) {
        setActivePackageId('');
        const blank = buildBlankUmanPackage(masterEmployeeNames);
        setDraft(blank);
        syncNotulenEditorsDom(blank.notulenPembahasanHtml, blank.notulenKeputusanHtml);
        setHasUnsavedChanges(false);
      }
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal menghapus dokumen UMAN.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleImportFromNotulenLetter = (letterId: string) => {
    if (!letterId) {
      updateDraft({ linkedLetterId: '' });
      return;
    }
    const letter = notulenLetters.find((l) => l.id === letterId);
    if (!letter) return;
    const extHari = extractDetailFromHtml(letter.bodyHtml, 'Hari');
    const extTanggal = extractDetailFromHtml(letter.bodyHtml, 'Tanggal');
    const extWaktu = extractDetailFromHtml(letter.bodyHtml, 'Waktu');
    const extAcara = extractDetailFromHtml(letter.bodyHtml, 'Acara') || letter.hal;
    const extTempat = extractDetailFromHtml(letter.bodyHtml, 'Tempat');

    updateDraft({
      linkedLetterId: letter.id,
      undangan: {
        ...draft.undangan,
        tempatTanggal: letter.tempatTanggal || draft.undangan.tempatTanggal,
        nomor: letter.nomor || draft.undangan.nomor,
        sifat: letter.sifat || draft.undangan.sifat,
        lampiran: letter.lampiran || draft.undangan.lampiran,
        hal: letter.hal || draft.undangan.hal,
        kepadaYth: letter.kepadaYth || draft.undangan.kepadaYth,
        kepadaDi: letter.kepadaDi || draft.undangan.kepadaDi,
        hari: extHari || draft.undangan.hari,
        tanggal: extTanggal || draft.undangan.tanggal,
        waktu: extWaktu || draft.undangan.waktu,
        acara: extAcara || draft.undangan.acara,
        tempat: extTempat || draft.undangan.tempat,
        closingText: letter.closingText || draft.undangan.closingText,
        signerTitle: letter.signerTitle || draft.undangan.signerTitle,
        signerName: letter.signerName || draft.undangan.signerName,
        signerNip: letter.signerNip || draft.undangan.signerNip,
        footerNote: letter.footerNote || draft.undangan.footerNote,
      },
    });
    onShowToast(`Data surat "${letter.hal}" diimpor ke bagian Undangan.`);
  };

  // Attendance Row Helpers
  const handleUpdateAttendanceRow = (rowId: string, patch: Partial<UmanAttendanceRow>) => {
    setDraft((prev) => ({
      ...prev,
      attendanceRows: prev.attendanceRows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
    }));
    setHasUnsavedChanges(true);
  };

  const handleAddAttendanceRow = (presetName?: string) => {
    const clean = (presetName || '').trim();
    const newRow: UmanAttendanceRow = {
      id: makeLocalId('att'),
      namaPeserta: clean,
      jabatan: 'Apoteker',
      unitDepo: 'Instalasi Farmasi',
      hadir: true,
      signatureDataUrl: '',
    };
    setDraft((prev) => ({
      ...prev,
      attendanceRows: [...prev.attendanceRows, newRow],
    }));
    setHasUnsavedChanges(true);
  };

  const handleRemoveAttendanceRow = (rowId: string) => {
    setDraft((prev) => ({
      ...prev,
      attendanceRows: prev.attendanceRows.filter((r) => r.id !== rowId),
    }));
    setHasUnsavedChanges(true);
  };

  const handleSyncParticipantsToNotulen = () => {
    const names = draft.attendanceRows
      .filter((r) => r.namaPeserta.trim())
      .map((r) => r.namaPeserta.trim());
    updateDraft({ notulenAnggota: names });
    onShowToast(`${names.length} nama peserta disalin ke Anggota Rapat Notulen.`);
  };

  const handleSyncUndanganAttendanceToNotulen = () => {
    const hariTanggalCombined = [draft.undangan.hari, draft.undangan.tanggal]
      .filter(Boolean)
      .join(', ');
    const names = draft.attendanceRows
      .filter((r) => r.namaPeserta.trim())
      .map((r) => r.namaPeserta.trim());
    updateDraft({
      notulenHariTanggal: hariTanggalCombined || draft.attendanceHariTanggal || draft.notulenHariTanggal,
      notulenAcara: draft.undangan.acara || draft.attendanceAcara || draft.notulenAcara,
      notulenAnggota: names.length > 0 ? names : draft.notulenAnggota,
      notulenSignerName: draft.attendancePimpinan || draft.notulenSignerName,
    });
    onShowToast('Hari/tanggal, acara, dan daftar peserta disinkronkan ke Notulen.');
  };

  const handleUploadAttendanceFile = async (file: File) => {
    setUploadingAttendance(true);
    try {
      const parsed = await parseUmanAttendanceFile(file);
      const convertedRows: UmanAttendanceRow[] = (parsed.attendanceRows || []).map((row, idx) => ({
        id: row.id || makeLocalId(`att_${idx + 1}`),
        namaPeserta: (row.namaPeserta || '').trim(),
        jabatan: (row.jabatan || '').trim(),
        unitDepo: (row.unitDepo || '').trim(),
        hadir: true,
        signatureDataUrl: '',
      }));
      setDraft((prev) => ({
        ...prev,
        attendanceTitle: parsed.attendanceTitle || prev.attendanceTitle,
        attendanceSubtitle: parsed.attendanceSubtitle || prev.attendanceSubtitle,
        attendanceHariTanggal: parsed.attendanceHariTanggal || prev.attendanceHariTanggal,
        attendanceWaktu: parsed.attendanceWaktu || prev.attendanceWaktu,
        attendanceTempat: parsed.attendanceTempat || prev.attendanceTempat,
        attendanceAcara: parsed.attendanceAcara || prev.attendanceAcara,
        attendancePimpinan: parsed.attendancePimpinan || prev.attendancePimpinan,
        attendanceSignerLocationDate:
          parsed.attendanceSignerLocationDate || prev.attendanceSignerLocationDate,
        attendanceSignerRole: parsed.attendanceSignerRole || prev.attendanceSignerRole,
        attendanceSignerName: parsed.attendanceSignerName || prev.attendanceSignerName,
        attendanceRows: convertedRows,
      }));
      setHasUnsavedChanges(true);
      onShowToast(
        `Daftar hadir berhasil dikonversi otomatis (${convertedRows.length} peserta).`
      );
    } catch (err) {
      onShowToast(
        err instanceof Error ? err.message : 'Gagal mengunggah dan mengonversi daftar hadir.'
      );
    } finally {
      setUploadingAttendance(false);
    }
  };

  // Rich Editor Command Helpers for Pembahasan & Keputusan
  const runRichCommand = (
    target: 'pembahasan' | 'keputusan',
    command: string,
    value?: string
  ) => {
    const el = target === 'pembahasan' ? pembahasanRef.current : keputusanRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, value);
    if (target === 'pembahasan') {
      pembahasanHtmlRef.current = el.innerHTML;
    } else {
      keputusanHtmlRef.current = el.innerHTML;
    }
    setHasUnsavedChanges(true);
  };

  const insertLetteredList = (target: 'pembahasan' | 'keputusan') => {
    const el = target === 'pembahasan' ? pembahasanRef.current : keputusanRef.current;
    if (!el) return;
    el.focus();
    document.execCommand('insertOrderedList', false);
    const sel = window.getSelection();
    if (sel && sel.anchorNode) {
      let node: Node | null = sel.anchorNode;
      while (node && node !== el) {
        if (node instanceof HTMLOListElement) {
          node.setAttribute('type', 'a');
          break;
        }
        node = node.parentNode;
      }
    }
    if (target === 'pembahasan') {
      pembahasanHtmlRef.current = el.innerHTML;
    } else {
      keputusanHtmlRef.current = el.innerHTML;
    }
    setHasUnsavedChanges(true);
  };

  // Undangan Attachment File Handlers
  const handleUploadUndanganAttachment = async (file: File) => {
    setUploadingUndangan(true);
    try {
      const pkgId = await ensurePersistedPackageId();
      const updated = await uploadUmanUndanganFile(pkgId, file);
      onReplacePackageState(updated);
      setDraft((prev) => ({
        ...prev,
        undanganAttachmentFile: updated.undanganAttachmentFile,
      }));
      onShowToast('File lampiran surat undangan berhasil diunggah.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal mengunggah file surat undangan.');
    } finally {
      setUploadingUndangan(false);
    }
  };

  const handleRemoveUndanganAttachment = async () => {
    if (!activePackageId) return;
    setUploadingUndangan(true);
    try {
      const updated = await deleteUmanUndanganFile(activePackageId);
      onReplacePackageState(updated);
      setDraft((prev) => ({ ...prev, undanganAttachmentFile: null }));
      onShowToast('Lampiran surat undangan dihapus.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal menghapus lampiran undangan.');
    } finally {
      setUploadingUndangan(false);
    }
  };

  // Documentation Photos Handlers
  const handleUploadPhotos = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setUploadingPhotos(true);
    try {
      const pkgId = await ensurePersistedPackageId();
      const updated = await uploadUmanPhotos(pkgId, files);
      onReplacePackageState(updated);
      setDraft((prev) => ({ ...prev, photos: updated.photos }));
      onShowToast(`${files.length} foto dokumentasi berhasil diunggah.`);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal mengunggah foto dokumentasi.');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    if (!activePackageId) return;
    try {
      const updated = await deleteUmanPhoto(activePackageId, photoId);
      onReplacePackageState(updated);
      setDraft((prev) => ({ ...prev, photos: updated.photos }));
      onShowToast('Foto dokumentasi dihapus.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal menghapus foto dokumentasi.');
    }
  };

  // Material Handlers
  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = matTitle.trim() || matFile?.name || '';
    if (!cleanTitle && !matFile && !matUrl.trim()) {
      onShowToast('Isi judul materi, unggah berkas, atau cantumkan tautan materi.');
      return;
    }
    setUploadingMaterial(true);
    try {
      const pkgId = await ensurePersistedPackageId();
      const updated = await uploadUmanMaterial(pkgId, {
        title: cleanTitle || 'Materi Rapat',
        file: matFile,
        externalUrl: matUrl.trim(),
        notes: matNotes.trim(),
      });
      onReplacePackageState(updated);
      setDraft((prev) => ({ ...prev, materials: updated.materials }));
      setMatTitle('');
      setMatUrl('');
      setMatNotes('');
      setMatFile(null);
      if (matFileInputRef.current) matFileInputRef.current.value = '';
      onShowToast('Materi rapat berhasil ditambahkan.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal menambahkan materi rapat.');
    } finally {
      setUploadingMaterial(false);
    }
  };

  const handleDeleteMaterial = async (materialId: string) => {
    if (!activePackageId) return;
    try {
      const updated = await deleteUmanMaterial(activePackageId, materialId);
      onReplacePackageState(updated);
      setDraft((prev) => ({ ...prev, materials: updated.materials }));
      onShowToast('Materi rapat dihapus.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal menghapus materi rapat.');
    }
  };

  const handleDownloadCombinedPdf = async () => {
    setDownloadingPdf(true);
    try {
      let targetId = activePackageId;
      const payload = buildSanitizedDraftPayload();
      if (!targetId || !activeSavedPackage) {
        const created = await onCreatePackage({ ...payload, id: makeLocalId('uman') });
        targetId = created.id;
        setActivePackageId(created.id);
        setHasUnsavedChanges(false);
      } else if (hasUnsavedChanges) {
        const updated = await onUpdatePackage(targetId, payload);
        onReplacePackageState(updated);
        setHasUnsavedChanges(false);
      }
      const slug = (payload.title || 'uman-rapat')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      await downloadUmanPackagePdf(targetId, slug || 'uman-rapat');
      onShowToast('PDF Gabungan UMAN berhasil diunduh.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal mengunduh PDF gabungan UMAN.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePrintCombined = () => {
    window.print();
  };

  const signingRow = useMemo(
    () => draft.attendanceRows.find((r) => r.id === signingRowId) || null,
    [draft.attendanceRows, signingRowId]
  );

  // Reusable Kop Banner JSX — Ukuran Baku 170mm x 39mm (642px x 147px, rasio 767:176)
  const renderKopBanner = () => (
    <div className="mb-4 select-none">
      <img
        src={OFFICIAL_BAYU_ASIH_KOP_IMAGE}
        alt="KOP Resmi RSUD Bayu Asih Kabupaten Purwakarta"
        width={642}
        height={147}
        style={{ width: '170mm', maxWidth: '100%', aspectRatio: '767 / 176', height: 'auto' }}
        className="notulen-kop-baku-img mx-auto block"
      />
    </div>
  );

  // Reusable Combined Preview / Print Markup (used in Preview tab AND print:block fallback)
  const renderCombinedPreviewSheets = () => {
    const pembahasanSafe = sanitizeNotulenBodyHtml(
      pembahasanHtmlRef.current || draft.notulenPembahasanHtml
    );
    const keputusanSafe = sanitizeNotulenBodyHtml(
      keputusanHtmlRef.current || draft.notulenKeputusanHtml
    );

    return (
      <div className="space-y-6 print:space-y-0">
        {/* 1. UNDANGAN */}
        {draft.includeUndanganInExport && (
          <div className="notulen-a4-page mx-auto w-full max-w-[794px] bg-white text-slate-900 border border-slate-300 shadow-sm px-6 sm:px-[76px] py-10 font-serif text-[12pt] leading-[1.48]">
            {renderKopBanner()}

            <div className="flex justify-end mb-5 text-[11.5pt]">
              <span>{draft.undangan.tempatTanggal}</span>
            </div>

            <div className="grid grid-cols-[95px_12px_1fr] gap-y-0.5 text-[11.5pt] mb-5">
              <span>Nomor</span>
              <span>:</span>
              <span>{draft.undangan.nomor}</span>
              <span>Sifat</span>
              <span>:</span>
              <span>{draft.undangan.sifat}</span>
              <span>Lampiran</span>
              <span>:</span>
              <span>{draft.undangan.lampiran}</span>
              <span>Hal</span>
              <span>:</span>
              <span className="whitespace-pre-line font-semibold">{draft.undangan.hal}</span>
            </div>

            <div className="mb-5 text-[11.5pt] leading-[1.45]">
              <p className="whitespace-pre-line">{draft.undangan.kepadaYth}</p>
              <p>di</p>
              <p className="pl-6">{draft.undangan.kepadaDi}</p>
            </div>

            <p className="indent-8 text-justify mb-4 text-[11.5pt] leading-[1.55]">
              {draft.undangan.openingText}
            </p>

            <div className="pl-8 grid grid-cols-[110px_14px_1fr] gap-y-1 text-[11.5pt] mb-4">
              <span>Hari</span>
              <span>:</span>
              <span>{draft.undangan.hari}</span>
              <span>Tanggal</span>
              <span>:</span>
              <span>{draft.undangan.tanggal}</span>
              <span>Waktu</span>
              <span>:</span>
              <span>{draft.undangan.waktu}</span>
              <span>Acara</span>
              <span>:</span>
              <span className="font-semibold">{draft.undangan.acara}</span>
              <span>Tempat</span>
              <span>:</span>
              <span>{draft.undangan.tempat}</span>
            </div>

            <div className="space-y-2 mb-7 text-[11.5pt] leading-[1.55]">
              {draft.undangan.closingText.split(/\r?\n/).map((line, i) => (
                <p key={i} className="indent-8 text-justify">
                  {line}
                </p>
              ))}
            </div>

            <div className="flex justify-end mb-8">
              <div className="w-[300px] text-[11.5pt]">
                <p className="whitespace-pre-line leading-snug mb-12">
                  {draft.undangan.signerTitle}
                </p>
                <p className="font-semibold underline underline-offset-4">
                  {draft.undangan.signerName}
                </p>
                {draft.undangan.signerNip && (
                  <p className="text-[10.5pt] text-slate-700 mt-0.5">{draft.undangan.signerNip}</p>
                )}
              </div>
            </div>

            {draft.undanganAttachmentFile && (
              <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[10pt] font-sans text-slate-700">
                Lampiran File Undangan: {draft.undanganAttachmentFile.originalName}
                {draft.undanganAttachmentFile.mimeType.startsWith('image/') &&
                  fileObjectUrls[draft.undanganAttachmentFile.fileName] && (
                    <img
                      src={fileObjectUrls[draft.undanganAttachmentFile.fileName]}
                      alt={draft.undanganAttachmentFile.originalName}
                      className="mt-2 max-h-[360px] w-auto object-contain border border-slate-200"
                    />
                  )}
              </div>
            )}

            <div className="pt-3 border-t border-slate-300 text-center text-[9.5pt] font-sans text-slate-600">
              {draft.undangan.footerNote}
            </div>
          </div>
        )}

        {/* 2. DAFTAR HADIR */}
        {draft.includeAttendanceInExport && (
          <div className="notulen-a4-page mx-auto w-full max-w-[794px] bg-white text-slate-900 border border-slate-300 shadow-sm px-6 sm:px-[76px] py-10 font-serif text-[11.5pt] leading-[1.45]">
            {renderKopBanner()}

            <div className="text-center mb-5">
              <h2 className="text-[13pt] font-bold underline underline-offset-4 tracking-wide uppercase">
                {draft.attendanceTitle || 'DAFTAR HADIR RAPAT'}
              </h2>
              {draft.attendanceSubtitle && (
                <p className="text-[9.5pt] font-sans text-slate-600 tracking-wider mt-1 uppercase">
                  {draft.attendanceSubtitle}
                </p>
              )}
            </div>

            <div className="grid grid-cols-[155px_12px_1fr] gap-y-1 text-[10.5pt] mb-5 font-sans">
              <span>Hari / Tanggal</span>
              <span>:</span>
              <span>{draft.attendanceHariTanggal}</span>
              <span>Waktu</span>
              <span>:</span>
              <span>{draft.attendanceWaktu}</span>
              <span>Tempat</span>
              <span>:</span>
              <span>{draft.attendanceTempat}</span>
              <span>Acara / Judul Rapat</span>
              <span>:</span>
              <span className="font-semibold">{draft.attendanceAcara}</span>
              <span>Pimpinan Rapat</span>
              <span>:</span>
              <span>{draft.attendancePimpinan}</span>
              <span>Jumlah Peserta</span>
              <span>:</span>
              <span className="tabular-nums">{draft.attendanceRows.length} peserta</span>
            </div>

            <table className="w-full border-collapse border border-slate-800 text-[10pt] font-sans mb-7">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-800 px-2 py-2.5 text-center w-10">NO</th>
                  <th className="border border-slate-800 px-2.5 py-2.5 text-left">NAMA PESERTA</th>
                  <th className="border border-slate-800 px-2.5 py-2.5 text-left w-24">JABATAN</th>
                  <th className="border border-slate-800 px-2.5 py-2.5 text-left w-28">UNIT / DEPO</th>
                  <th className="border border-slate-800 px-2.5 py-2.5 text-center w-44">TANDA TANGAN</th>
                </tr>
              </thead>
              <tbody>
                {draft.attendanceRows.map((row, idx) => (
                  <tr key={row.id}>
                    <td className="border border-slate-800 px-2 py-4 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-800 px-2.5 py-4 font-medium">
                      {row.namaPeserta}
                    </td>
                    <td className="border border-slate-800 px-2.5 py-4">{row.jabatan}</td>
                    <td className="border border-slate-800 px-2.5 py-4">{row.unitDepo}</td>
                    <td className="border border-slate-800 px-2 py-2 text-center h-[72px]">
                      {row.signatureDataUrl ? (
                        <img
                          src={row.signatureDataUrl}
                          alt={`TTD ${row.namaPeserta}`}
                          className="max-h-14 max-w-[155px] mx-auto object-contain"
                        />
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end mb-8">
              <div className="w-[270px] text-center text-[10.5pt] font-sans">
                <p>{draft.attendanceSignerLocationDate}</p>
                <p className="mb-14">{draft.attendanceSignerRole}</p>
                <p className="font-bold underline underline-offset-4">
                  {draft.attendanceSignerName}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-300 text-center text-[9.5pt] font-sans text-slate-600">
              {draft.attendanceFooterNote}
            </div>
          </div>
        )}

        {/* 3. NOTULEN */}
        {draft.includeNotulenInExport && (
          <div className="notulen-a4-page mx-auto w-full max-w-[794px] bg-white text-slate-900 border border-slate-300 shadow-sm px-6 sm:px-[76px] py-10 font-sans text-[10.5pt] leading-[1.45]">
            {renderKopBanner()}

            <div className="text-center mb-5">
              <h2 className="text-[13pt] font-bold underline underline-offset-4 tracking-wide uppercase">
                NOTULEN
              </h2>
            </div>

            <div className="space-y-1.5 mb-5">
              <div className="grid grid-cols-[145px_14px_1fr]">
                <span>Rapat</span>
                <span>:</span>
                <span>{draft.notulenRapat}</span>
              </div>
              <div className="grid grid-cols-[145px_14px_1fr]">
                <span>Hari, Tanggal</span>
                <span>:</span>
                <span>{draft.notulenHariTanggal}</span>
              </div>
              <div className="grid grid-cols-[145px_14px_1fr]">
                <span>Waktu Panggilan</span>
                <span>:</span>
                <span>{draft.notulenWaktuPanggilan}</span>
              </div>
              <div className="grid grid-cols-[145px_14px_1fr]">
                <span>Waktu Rapat</span>
                <span>:</span>
                <span>{draft.notulenWaktuRapat}</span>
              </div>
              <div className="grid grid-cols-[145px_14px_1fr]">
                <span>Acara</span>
                <span>:</span>
                <span className="font-semibold">{draft.notulenAcara}</span>
              </div>
              <div className="grid grid-cols-[145px_14px_1fr] items-start">
                <span>Anggota Rapat</span>
                <span>:</span>
                <ol className="list-decimal pl-5 space-y-0.5 tabular-nums">
                  {draft.notulenAnggota.map((name, i) => (
                    <li key={i}>{name}</li>
                  ))}
                </ol>
              </div>
              <div className="grid grid-cols-[145px_14px_1fr] items-start">
                <span>Kegiatan Rapat</span>
                <span>:</span>
                <ol className="list-decimal pl-5 space-y-0.5 tabular-nums">
                  {draft.notulenKegiatan.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="space-y-4 mb-8">
              <div className="grid grid-cols-[145px_14px_1fr] items-start">
                <span>1. Pembahasan</span>
                <span>:</span>
                <div
                  className="notulen-word-body max-w-none [&_p]:indent-0"
                  dangerouslySetInnerHTML={{ __html: pembahasanSafe }}
                />
              </div>
              <div className="grid grid-cols-[145px_14px_1fr] items-start">
                <span>2. Keputusan</span>
                <span>:</span>
                <div
                  className="notulen-word-body max-w-none [&_p]:indent-0"
                  dangerouslySetInnerHTML={{ __html: keputusanSafe }}
                />
              </div>
            </div>

            <div className="flex justify-end mb-8">
              <div className="w-[260px] text-center text-[10.5pt]">
                <p className="mb-14">{draft.notulenSignerRole}</p>
                <p className="font-bold underline underline-offset-4">
                  {draft.notulenSignerName}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-300 text-center text-[9.5pt] text-slate-600">
              {draft.notulenFooterNote}
            </div>
          </div>
        )}

        {/* 4. DOKUMENTASI */}
        {draft.includeDocumentationInExport && (
          <div className="notulen-a4-page mx-auto w-full max-w-[794px] bg-white text-slate-900 border border-slate-300 shadow-sm px-6 sm:px-[76px] py-10 font-sans">
            <h2 className="text-[12pt] font-bold mb-5 text-slate-900">
              {draft.documentationHeading || `Foto ${draft.title}`}
            </h2>

            {draft.photos.length === 0 ? (
              <p className="text-sm text-slate-500 py-10 text-center border border-dashed border-slate-300 rounded-lg">
                Belum ada foto dokumentasi yang diunggah.
              </p>
            ) : (
              <div className="space-y-6">
                {draft.photos.map((photo, i) => (
                  <figure key={photo.id} className="space-y-2">
                    <div className="border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center">
                      {fileObjectUrls[photo.fileName] ? (
                        <img
                          src={fileObjectUrls[photo.fileName]}
                          alt={photo.caption || photo.originalName || `Foto ${i + 1}`}
                          className="w-full max-h-[360px] object-contain"
                        />
                      ) : (
                        <div className="h-44 flex items-center justify-center text-xs text-slate-500">
                          Memuat foto...
                        </div>
                      )}
                    </div>
                    {photo.caption && (
                      <figcaption className="text-xs text-slate-700 text-center">
                        {photo.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 5. MATERI */}
        {draft.includeMaterialsInExport &&
          (Boolean(draft.materialsSummary.trim()) || draft.materials.length > 0) && (
            <div className="notulen-a4-page mx-auto w-full max-w-[794px] bg-white text-slate-900 border border-slate-300 shadow-sm px-6 sm:px-[76px] py-10 font-sans text-[10.5pt]">
              {renderKopBanner()}
              <h2 className="text-[13pt] font-bold underline underline-offset-4 text-center uppercase mb-5">
                MATERI &amp; BAHAN RAPAT
              </h2>

              {draft.materialsSummary.trim() && (
                <div className="mb-5">
                  <p className="font-semibold mb-1">Ringkasan Materi:</p>
                  <p className="whitespace-pre-line text-slate-800 leading-relaxed">
                    {draft.materialsSummary}
                  </p>
                </div>
              )}

              {draft.materials.length > 0 && (
                <div className="space-y-3">
                  <p className="font-semibold">Daftar Lampiran Materi ({draft.materials.length}):</p>
                  <ol className="list-decimal pl-5 space-y-2.5 tabular-nums">
                    {draft.materials.map((mat) => (
                      <li key={mat.id}>
                        <div className="font-semibold text-slate-900">{mat.title}</div>
                        {mat.originalName && (
                          <div className="text-xs text-slate-600">
                            Berkas: {mat.originalName} ({formatBytes(mat.sizeBytes)})
                            {mat.mimeType === 'application/pdf' &&
                              ' — Halaman PDF digabungkan otomatis saat Unduh PDF'}
                          </div>
                        )}
                        {mat.externalUrl && (
                          <div className="text-xs text-blue-700 underline break-all">
                            {mat.externalUrl}
                          </div>
                        )}
                        {mat.notes && <div className="text-xs text-slate-700 mt-0.5">{mat.notes}</div>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}
      </div>
    );
  };

  const subTabItems: Array<{ id: UmanSubTab; label: string; count?: number }> = [
    { id: 'undangan', label: '1. Undangan (U)' },
    { id: 'attendance', label: '2. Daftar Hadir (A)', count: draft.attendanceRows.length },
    { id: 'notulen', label: '3. Notulen (N)' },
    { id: 'photos', label: '4. Dokumentasi', count: draft.photos.length },
    { id: 'materials', label: '5. Materi', count: draft.materials.length },
    { id: 'preview', label: '6. Pratinjau Gabungan' },
  ];

  return (
    <div className="space-y-5">
      {/* Main 2-Pane UMAN Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT PANE: UMAN Package Archive List */}
        <aside className="xl:col-span-3 space-y-3 print:hidden">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  Paket UMAN Rapat
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {packages.length} dokumen tersimpan
                </p>
              </div>
              <button
                type="button"
                onClick={handleCreateNewBlank}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Buat UMAN</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari rapat, nomor surat..."
                className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950">
              {(['ALL', 'draft', 'final'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[34px] rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {st === 'ALL' ? 'Semua' : st === 'draft' ? 'Draft' : 'Final'}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
              {filteredPackages.length === 0 ? (
                <div className="text-center py-8 px-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Belum ada paket UMAN yang sesuai.
                  </p>
                </div>
              ) : (
                filteredPackages.map((pkg) => {
                  const isActive = pkg.id === activePackageId;
                  const canDelete =
                    isAdmin || pkg.createdByUid === currentUserUid || pkg.createdByUid === 'system';

                  return (
                    <div
                      key={pkg.id}
                      className={`rounded-xl border p-3 transition-colors ${
                        isActive
                          ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 dark:border-blue-500'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectPackage(pkg)}
                        className="w-full text-left cursor-pointer"
                      >
                        <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                          {pkg.title}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                          <span>{pkg.meetingDate || 'Tanpa tanggal'}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              pkg.status === 'final'
                                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                : 'font-semibold text-amber-700 dark:text-amber-400'
                            }
                          >
                            {pkg.status === 'final' ? 'Final' : 'Draft'}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {pkg.attendanceRows.length} Peserta · {pkg.photos.length} Foto ·{' '}
                          {pkg.materials.length} Materi
                        </div>
                      </button>

                      <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleDuplicatePackage(pkg)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Duplikat</span>
                        </button>

                        {canDelete &&
                          (confirmDeleteId === pkg.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingId === pkg.id}
                                onClick={() => handleDeleteConfirm(pkg)}
                                className="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                              >
                                {deletingId === pkg.id ? 'Menghapus...' : 'Ya, Hapus'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[11px] text-slate-500 hover:underline cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(pkg.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Hapus</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* RIGHT PANE: UMAN Composer & 5-Section Switcher */}
        <section className="xl:col-span-9 space-y-4 min-w-0">
          {/* Top Workspace Control Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 print:hidden">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 flex-1 min-w-0">
                <div className="sm:col-span-6">
                  <label
                    htmlFor="uman-package-title"
                    className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Judul Paket UMAN Rapat
                  </label>
                  <input
                    id="uman-package-title"
                    type="text"
                    value={draft.title}
                    onChange={(e) => updateDraft({ title: e.target.value })}
                    placeholder="Contoh: Rapat Program Kerja 2027"
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label
                    htmlFor="uman-meeting-date"
                    className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Tanggal Rapat
                  </label>
                  <input
                    id="uman-meeting-date"
                    type="text"
                    value={draft.meetingDate}
                    onChange={(e) => updateDraft({ meetingDate: e.target.value })}
                    placeholder="14 Desember 2026"
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="uman-status-select"
                    className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Status
                  </label>
                  <select
                    id="uman-status-select"
                    value={draft.status}
                    onChange={(e) =>
                      updateDraft({ status: e.target.value === 'final' ? 'final' : 'draft' })
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="draft">Draft</option>
                    <option value="final">Final</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 lg:self-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSavePackage}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Menyimpan...' : hasUnsavedChanges ? 'Simpan UMAN*' : 'Simpan UMAN'}</span>
                </button>

                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={handleDownloadCombinedPdf}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{downloadingPdf ? 'Menyusun PDF...' : 'Unduh PDF Gabungan'}</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintCombined}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak</span>
                </button>
              </div>
            </div>

            {/* 6 Sub-Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-slate-100 dark:border-slate-800">
              {subTabItems.map((tab) => {
                const active = activeSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveSubTab(tab.id)}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {typeof tab.count === 'number' && (
                      <span
                        className={`tabular-nums text-[11px] ${
                          active ? 'opacity-80' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        ({tab.count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ================================================================= */}
          {/* SUB-TAB 1: UNDANGAN                                               */}
          {/* ================================================================= */}
          {activeSubTab === 'undangan' && (
            <div className="space-y-4 print:hidden">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.includeUndanganInExport}
                    onChange={(e) => updateDraft({ includeUndanganInExport: e.target.checked })}
                    className="w-4 h-4 rounded accent-blue-700"
                  />
                  <span>Sertakan Surat Undangan di PDF Gabungan UMAN</span>
                </label>

                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    aria-label="Ambil dari surat di panel Notulen"
                    value={draft.linkedLetterId}
                    onChange={(e) => handleImportFromNotulenLetter(e.target.value)}
                    className="min-h-[38px] max-w-[260px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">Ambil dari Panel Notulen &amp; Surat...</option>
                    {notulenLetters.map((ltr) => (
                      <option key={ltr.id} value={ltr.id}>
                        {ltr.hal.replace(/\s+/g, ' ').slice(0, 48)} ({ltr.nomor})
                      </option>
                    ))}
                  </select>

                  <input
                    ref={undanganFileInputRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadUndanganAttachment(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingUndangan}
                    onClick={() => undanganFileInputRef.current?.click()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>
                      {uploadingUndangan
                        ? 'Mengunggah...'
                        : draft.undanganAttachmentFile
                          ? 'Ganti File Scan/PDF Undangan'
                          : 'Lampirkan Scan/PDF Undangan'}
                    </span>
                  </button>
                </div>
              </div>

              {draft.undanganAttachmentFile && (
                <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      Lampiran Undangan: {draft.undanganAttachmentFile.originalName}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                      {formatBytes(draft.undanganAttachmentFile.sizeBytes)}
                      {draft.undanganAttachmentFile.mimeType === 'application/pdf'
                        ? ' · Halaman PDF undangan ini akan ikut digabungkan ke PDF UMAN'
                        : ' · Gambar akan dilampirkan pada undangan'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadUmanFile(
                          draft.undanganAttachmentFile!.fileName,
                          draft.undanganAttachmentFile!.originalName
                        )
                      }
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveUndanganAttachment}
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-red-600 dark:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              )}

              {/* A4 Interactive Undangan Sheet */}
              <div className="mx-auto w-full max-w-[794px] bg-white text-slate-900 border border-slate-300 shadow-sm px-6 sm:px-[76px] py-10 font-serif text-[12pt] leading-[1.48] rounded-sm">
                {renderKopBanner()}

                <div className="flex justify-end mb-5">
                  <input
                    type="text"
                    value={draft.undangan.tempatTanggal}
                    onChange={(e) => updateUndangan({ tempatTanggal: e.target.value })}
                    className="w-64 text-right text-[11.5pt] border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                </div>

                <div className="grid grid-cols-[95px_12px_1fr] gap-y-1 text-[11.5pt] mb-5 items-center">
                  <span>Nomor</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.undangan.nomor}
                    onChange={(e) => updateUndangan({ nomor: e.target.value })}
                    className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                  <span>Sifat</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.undangan.sifat}
                    onChange={(e) => updateUndangan({ sifat: e.target.value })}
                    className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                  <span>Lampiran</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.undangan.lampiran}
                    onChange={(e) => updateUndangan({ lampiran: e.target.value })}
                    className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                  <span>Hal</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.undangan.hal}
                    onChange={(e) => updateUndangan({ hal: e.target.value })}
                    className="font-semibold border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                </div>

                <div className="mb-5 text-[11.5pt] space-y-1">
                  <textarea
                    rows={2}
                    value={draft.undangan.kepadaYth}
                    onChange={(e) => updateUndangan({ kepadaYth: e.target.value })}
                    className="w-full max-w-md border border-dashed border-slate-300 rounded px-2 py-1 focus:border-blue-600 focus:outline-none bg-transparent resize-y"
                  />
                  <div>di</div>
                  <input
                    type="text"
                    value={draft.undangan.kepadaDi}
                    onChange={(e) => updateUndangan({ kepadaDi: e.target.value })}
                    className="ml-6 w-56 border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                </div>

                <textarea
                  rows={2}
                  value={draft.undangan.openingText}
                  onChange={(e) => updateUndangan({ openingText: e.target.value })}
                  className="w-full border border-dashed border-slate-300 rounded px-2.5 py-1.5 text-[11.5pt] leading-[1.5] mb-4 focus:border-blue-600 focus:outline-none bg-transparent"
                />

                <div className="pl-4 sm:pl-8 grid grid-cols-[100px_14px_1fr] gap-y-1.5 text-[11.5pt] mb-4 items-center">
                  <span>Hari</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.undangan.hari}
                    onChange={(e) => updateUndangan({ hari: e.target.value })}
                    className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                  <span>Tanggal</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.undangan.tanggal}
                    onChange={(e) => updateUndangan({ tanggal: e.target.value })}
                    className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                  <span>Waktu</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.undangan.waktu}
                    onChange={(e) => updateUndangan({ waktu: e.target.value })}
                    className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                  <span>Acara</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.undangan.acara}
                    onChange={(e) => updateUndangan({ acara: e.target.value })}
                    className="font-semibold border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                  <span>Tempat</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.undangan.tempat}
                    onChange={(e) => updateUndangan({ tempat: e.target.value })}
                    className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                </div>

                <textarea
                  rows={4}
                  value={draft.undangan.closingText}
                  onChange={(e) => updateUndangan({ closingText: e.target.value })}
                  className="w-full border border-dashed border-slate-300 rounded px-2.5 py-1.5 text-[11.5pt] leading-[1.5] mb-7 focus:border-blue-600 focus:outline-none bg-transparent"
                />

                <div className="flex justify-end mb-8">
                  <div className="w-[310px] space-y-2 text-[11.5pt]">
                    <textarea
                      rows={2}
                      value={draft.undangan.signerTitle}
                      onChange={(e) => updateUndangan({ signerTitle: e.target.value })}
                      className="w-full border border-dashed border-slate-300 rounded px-2 py-1 focus:border-blue-600 focus:outline-none bg-transparent"
                    />
                    <div className="pt-8 space-y-1">
                      <input
                        type="text"
                        value={draft.undangan.signerName}
                        onChange={(e) => updateUndangan({ signerName: e.target.value })}
                        placeholder="Nama Pejabat"
                        className="w-full font-semibold underline underline-offset-4 border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                      />
                      <input
                        type="text"
                        value={draft.undangan.signerNip}
                        onChange={(e) => updateUndangan({ signerNip: e.target.value })}
                        placeholder="Pangkat / NIP"
                        className="w-full text-[10.5pt] text-slate-700 border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-300">
                  <input
                    type="text"
                    value={draft.undangan.footerNote}
                    onChange={(e) => updateUndangan({ footerNote: e.target.value })}
                    className="w-full text-center font-sans text-[9.5pt] text-slate-600 border-b border-dashed border-slate-200 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* SUB-TAB 2: DAFTAR HADIR                                           */}
          {/* ================================================================= */}
          {activeSubTab === 'attendance' && (
            <div className="space-y-4 print:hidden">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.includeAttendanceInExport}
                    onChange={(e) => updateDraft({ includeAttendanceInExport: e.target.checked })}
                    className="w-4 h-4 rounded accent-blue-700"
                  />
                  <span>Sertakan Daftar Hadir di PDF Gabungan UMAN</span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={attendanceUploadInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,.pdf,.jpg,.jpeg,.png,.webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        void handleUploadAttendanceFile(file);
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingAttendance}
                    onClick={() => attendanceUploadInputRef.current?.click()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    title="Unggah file daftar hadir (.xlsx, .csv, .pdf, atau foto scan) untuk dikonversi otomatis ke template"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingAttendance ? 'Mengonversi...' : 'Unggah Daftar Hadir'}
                    </span>
                  </button>

                  <select
                    aria-label="Tambah dari Master Pegawai Farmasi"
                    value={quickPickEmpId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setQuickPickEmpId('');
                      if (val) handleAddAttendanceRow(val);
                    }}
                    className="min-h-[38px] max-w-[210px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-100"
                  >
                    <option value="">+ Pilih Pegawai Farmasi...</option>
                    {masterEmployeeNames.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => handleAddAttendanceRow('')}
                    className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Baris</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSyncParticipantsToNotulen}
                    className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-3 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 cursor-pointer whitespace-nowrap"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Salin ke Notulen</span>
                  </button>
                </div>
              </div>

              {/* A4 Interactive Daftar Hadir Sheet */}
              <div className="mx-auto w-full max-w-[794px] bg-white text-slate-900 border border-slate-300 shadow-sm px-6 sm:px-[76px] py-10 font-serif rounded-sm">
                {renderKopBanner()}

                <div className="text-center mb-5 space-y-1">
                  <input
                    type="text"
                    value={draft.attendanceTitle}
                    onChange={(e) => updateDraft({ attendanceTitle: e.target.value })}
                    className="w-full text-center text-[13pt] font-bold underline underline-offset-4 uppercase border-b border-dashed border-slate-200 focus:border-blue-600 focus:outline-none bg-transparent"
                  />
                  <input
                    type="text"
                    value={draft.attendanceSubtitle}
                    onChange={(e) => updateDraft({ attendanceSubtitle: e.target.value })}
                    className="w-full text-center text-[9.5pt] font-sans text-slate-600 uppercase tracking-wider border-b border-dashed border-slate-200 focus:border-blue-600 focus:outline-none bg-transparent"
                  />
                </div>

                <div className="grid grid-cols-[155px_12px_1fr] gap-y-1.5 text-[10.5pt] mb-5 font-sans items-center">
                  <span>Hari / Tanggal</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.attendanceHariTanggal}
                    onChange={(e) => updateDraft({ attendanceHariTanggal: e.target.value })}
                    className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                  <span>Waktu</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.attendanceWaktu}
                    onChange={(e) => updateDraft({ attendanceWaktu: e.target.value })}
                    className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                  <span>Tempat</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.attendanceTempat}
                    onChange={(e) => updateDraft({ attendanceTempat: e.target.value })}
                    className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                  <span>Acara / Judul Rapat</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.attendanceAcara}
                    onChange={(e) => updateDraft({ attendanceAcara: e.target.value })}
                    className="font-semibold border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                  <span>Pimpinan Rapat</span>
                  <span>:</span>
                  <input
                    type="text"
                    value={draft.attendancePimpinan}
                    onChange={(e) => updateDraft({ attendancePimpinan: e.target.value })}
                    className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                  <span>Jumlah Peserta</span>
                  <span>:</span>
                  <span className="tabular-nums font-medium">
                    {draft.attendanceRows.length} peserta
                  </span>
                </div>

                <div className="overflow-x-auto mb-7">
                  <table className="w-full border-collapse border border-slate-800 text-[10pt] font-sans">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-800 px-2 py-2.5 text-center w-9">NO</th>
                        <th className="border border-slate-800 px-2 py-2.5 text-left">NAMA PESERTA</th>
                        <th className="border border-slate-800 px-2 py-2.5 text-left w-24">JABATAN</th>
                        <th className="border border-slate-800 px-2 py-2.5 text-left w-28">UNIT / DEPO</th>
                        <th className="border border-slate-800 px-2 py-2.5 text-center w-44">TANDA TANGAN</th>
                        <th className="border border-slate-800 px-1.5 py-2.5 text-center w-9"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {draft.attendanceRows.map((row, idx) => (
                        <tr key={row.id}>
                          <td className="border border-slate-800 px-2 py-4 text-center tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-800 px-1.5 py-3">
                            <input
                              type="text"
                              value={row.namaPeserta}
                              onChange={(e) =>
                                handleUpdateAttendanceRow(row.id, { namaPeserta: e.target.value })
                              }
                              placeholder="Nama lengkap & gelar"
                              className="w-full text-[10pt] bg-transparent focus:outline-none focus:bg-blue-50/40 px-1 py-1.5"
                            />
                          </td>
                          <td className="border border-slate-800 px-1.5 py-3">
                            <input
                              type="text"
                              value={row.jabatan}
                              onChange={(e) =>
                                handleUpdateAttendanceRow(row.id, { jabatan: e.target.value })
                              }
                              placeholder="Apoteker / TTK"
                              className="w-full text-[10pt] bg-transparent focus:outline-none focus:bg-blue-50/40 px-1 py-1.5"
                            />
                          </td>
                          <td className="border border-slate-800 px-1.5 py-3">
                            <input
                              type="text"
                              value={row.unitDepo}
                              onChange={(e) =>
                                handleUpdateAttendanceRow(row.id, { unitDepo: e.target.value })
                              }
                              placeholder="Instalasi Farmasi"
                              className="w-full text-[10pt] bg-transparent focus:outline-none focus:bg-blue-50/40 px-1 py-1.5"
                            />
                          </td>
                          <td className="border border-slate-800 px-2 py-2 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSigningRowId(row.id)}
                                className="w-full min-h-[58px] px-2.5 py-1.5 rounded border border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 inline-flex items-center justify-center gap-1.5 text-[10px] font-medium text-slate-600 cursor-pointer"
                                title="Gambar tanda tangan"
                              >
                                {row.signatureDataUrl ? (
                                  <img
                                    src={row.signatureDataUrl}
                                    alt={`TTD ${row.namaPeserta}`}
                                    className="max-h-12 max-w-[140px] object-contain"
                                  />
                                ) : (
                                  <>
                                    <PenLine className="w-3.5 h-3.5" />
                                    <span>Tanda Tangan</span>
                                  </>
                                )}
                              </button>
                              {row.signatureDataUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateAttendanceRow(row.id, { signatureDataUrl: '' })
                                  }
                                  className="text-slate-400 hover:text-red-600 p-0.5 cursor-pointer shrink-0"
                                  title="Hapus TTD"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="border border-slate-800 px-1 py-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveAttendanceRow(row.id)}
                              className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                              aria-label="Hapus peserta"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end mb-8">
                  <div className="w-[270px] text-center font-sans text-[10.5pt] space-y-1">
                    <input
                      type="text"
                      value={draft.attendanceSignerLocationDate}
                      onChange={(e) =>
                        updateDraft({ attendanceSignerLocationDate: e.target.value })
                      }
                      className="w-full text-center border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                    />
                    <input
                      type="text"
                      value={draft.attendanceSignerRole}
                      onChange={(e) => updateDraft({ attendanceSignerRole: e.target.value })}
                      className="w-full text-center border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                    />
                    <div className="pt-10">
                      <input
                        type="text"
                        value={draft.attendanceSignerName}
                        onChange={(e) => updateDraft({ attendanceSignerName: e.target.value })}
                        className="w-full text-center font-bold underline underline-offset-4 border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-300">
                  <input
                    type="text"
                    value={draft.attendanceFooterNote}
                    onChange={(e) => updateDraft({ attendanceFooterNote: e.target.value })}
                    className="w-full text-center font-sans text-[9.5pt] text-slate-600 border-b border-dashed border-slate-200 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* SUB-TAB 3: NOTULEN                                                */}
          {/* ================================================================= */}
          {activeSubTab === 'notulen' && (
            <div className="space-y-4 print:hidden">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.includeNotulenInExport}
                    onChange={(e) => updateDraft({ includeNotulenInExport: e.target.checked })}
                    className="w-4 h-4 rounded accent-blue-700"
                  />
                  <span>Sertakan Lembar Notulen di PDF Gabungan UMAN</span>
                </label>

                <button
                  type="button"
                  onClick={handleSyncUndanganAttendanceToNotulen}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-3 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 cursor-pointer whitespace-nowrap"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span>Sinkronkan dari Undangan &amp; Daftar Hadir</span>
                </button>
              </div>

              {/* A4 Interactive Notulen Sheet */}
              <div className="mx-auto w-full max-w-[794px] bg-white text-slate-900 border border-slate-300 shadow-sm px-6 sm:px-[76px] py-10 font-sans text-[10.5pt] leading-[1.45] rounded-sm">
                {renderKopBanner()}

                <h2 className="text-center text-[13pt] font-bold underline underline-offset-4 tracking-wide uppercase mb-5">
                  NOTULEN
                </h2>

                {/* Metadata Grid */}
                <div className="space-y-1.5 mb-5">
                  <div className="grid grid-cols-[140px_12px_1fr] items-center">
                    <span>Rapat</span>
                    <span>:</span>
                    <input
                      type="text"
                      value={draft.notulenRapat}
                      onChange={(e) => updateDraft({ notulenRapat: e.target.value })}
                      className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                    />
                  </div>
                  <div className="grid grid-cols-[140px_12px_1fr] items-center">
                    <span>Hari, Tanggal</span>
                    <span>:</span>
                    <input
                      type="text"
                      value={draft.notulenHariTanggal}
                      onChange={(e) => updateDraft({ notulenHariTanggal: e.target.value })}
                      className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                    />
                  </div>
                  <div className="grid grid-cols-[140px_12px_1fr] items-center">
                    <span>Waktu Panggilan</span>
                    <span>:</span>
                    <input
                      type="text"
                      value={draft.notulenWaktuPanggilan}
                      onChange={(e) => updateDraft({ notulenWaktuPanggilan: e.target.value })}
                      className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                    />
                  </div>
                  <div className="grid grid-cols-[140px_12px_1fr] items-center">
                    <span>Waktu Rapat</span>
                    <span>:</span>
                    <input
                      type="text"
                      value={draft.notulenWaktuRapat}
                      onChange={(e) => updateDraft({ notulenWaktuRapat: e.target.value })}
                      className="border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                    />
                  </div>
                  <div className="grid grid-cols-[140px_12px_1fr] items-center">
                    <span>Acara</span>
                    <span>:</span>
                    <input
                      type="text"
                      value={draft.notulenAcara}
                      onChange={(e) => updateDraft({ notulenAcara: e.target.value })}
                      className="font-semibold border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                    />
                  </div>
                </div>

                {/* Anggota Rapat */}
                <div className="grid grid-cols-[140px_12px_1fr] items-start mb-4">
                  <span className="pt-1">Anggota Rapat</span>
                  <span className="pt-1">:</span>
                  <div className="space-y-1">
                    {draft.notulenAnggota.map((name, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="w-5 text-right tabular-nums text-slate-600">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => {
                            const next = [...draft.notulenAnggota];
                            next[idx] = e.target.value;
                            updateDraft({ notulenAnggota: next });
                          }}
                          className="flex-1 border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft({
                              notulenAnggota: draft.notulenAnggota.filter((_, i) => i !== idx),
                            })
                          }
                          className="text-slate-400 hover:text-red-600 p-0.5 cursor-pointer"
                          aria-label="Hapus anggota"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="flex items-center gap-2 pl-7 pt-1">
                      <input
                        type="text"
                        value={newAnggotaInput}
                        onChange={(e) => setNewAnggotaInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newAnggotaInput.trim()) {
                            e.preventDefault();
                            updateDraft({
                              notulenAnggota: [...draft.notulenAnggota, newAnggotaInput.trim()],
                            });
                            setNewAnggotaInput('');
                          }
                        }}
                        placeholder="Tambah nama anggota rapat..."
                        className="flex-1 border border-slate-200 rounded px-2 py-1 text-xs focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newAnggotaInput.trim()) return;
                          updateDraft({
                            notulenAnggota: [...draft.notulenAnggota, newAnggotaInput.trim()],
                          });
                          setNewAnggotaInput('');
                        }}
                        className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        + Tambah
                      </button>
                    </div>
                  </div>
                </div>

                {/* Kegiatan Rapat */}
                <div className="grid grid-cols-[140px_12px_1fr] items-start mb-6">
                  <span className="pt-1">Kegiatan Rapat</span>
                  <span className="pt-1">:</span>
                  <div className="space-y-1">
                    {draft.notulenKegiatan.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="w-5 text-right tabular-nums text-slate-600">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={item}
                          onChange={(e) => {
                            const next = [...draft.notulenKegiatan];
                            next[idx] = e.target.value;
                            updateDraft({ notulenKegiatan: next });
                          }}
                          className="flex-1 border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft({
                              notulenKegiatan: draft.notulenKegiatan.filter((_, i) => i !== idx),
                            })
                          }
                          className="text-slate-400 hover:text-red-600 p-0.5 cursor-pointer"
                          aria-label="Hapus agenda"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="flex items-center gap-2 pl-7 pt-1">
                      <input
                        type="text"
                        value={newKegiatanInput}
                        onChange={(e) => setNewKegiatanInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newKegiatanInput.trim()) {
                            e.preventDefault();
                            updateDraft({
                              notulenKegiatan: [...draft.notulenKegiatan, newKegiatanInput.trim()],
                            });
                            setNewKegiatanInput('');
                          }
                        }}
                        placeholder="Tambah susunan kegiatan rapat..."
                        className="flex-1 border border-slate-200 rounded px-2 py-1 text-xs focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newKegiatanInput.trim()) return;
                          updateDraft({
                            notulenKegiatan: [...draft.notulenKegiatan, newKegiatanInput.trim()],
                          });
                          setNewKegiatanInput('');
                        }}
                        className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        + Tambah
                      </button>
                    </div>
                  </div>
                </div>

                {/* 1. Pembahasan Rich Editor */}
                <div className="mb-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="font-semibold text-slate-900">1. Pembahasan :</span>
                    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('pembahasan', 'undo')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Undo"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('pembahasan', 'redo')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Redo"
                      >
                        <Redo2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('pembahasan', 'bold')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Tebal"
                      >
                        <Bold className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('pembahasan', 'italic')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Miring"
                      >
                        <Italic className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('pembahasan', 'underline')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Garis bawah"
                      >
                        <Underline className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('pembahasan', 'insertOrderedList')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Daftar bernomor (1, 2, 3)"
                      >
                        <ListOrdered className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('pembahasan', 'insertUnorderedList')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Daftar poin (bullet)"
                      >
                        <List className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => insertLetteredList('pembahasan')}
                        className="px-2 py-1 rounded hover:bg-white text-[11px] font-bold text-slate-700 cursor-pointer"
                        title="Daftar huruf (a, b, c)"
                      >
                        a.b.c
                      </button>
                    </div>
                  </div>
                  <div
                    ref={pembahasanRef}
                    contentEditable
                    suppressContentEditableWarning
                    onInput={() => {
                      if (pembahasanRef.current) {
                        pembahasanHtmlRef.current = pembahasanRef.current.innerHTML;
                        setHasUnsavedChanges(true);
                      }
                    }}
                    onBlur={() => {
                      if (pembahasanRef.current) {
                        const safe = sanitizeNotulenBodyHtml(pembahasanRef.current.innerHTML);
                        pembahasanHtmlRef.current = safe;
                        setDraft((prev) => ({ ...prev, notulenPembahasanHtml: safe }));
                      }
                    }}
                    className="notulen-word-body [&_p]:indent-0 min-h-[100px] rounded-lg border border-slate-200 p-3 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {/* 2. Keputusan Rich Editor */}
                <div className="mb-8">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="font-semibold text-slate-900">2. Keputusan :</span>
                    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('keputusan', 'undo')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Undo"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('keputusan', 'redo')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Redo"
                      >
                        <Redo2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('keputusan', 'bold')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Tebal"
                      >
                        <Bold className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('keputusan', 'italic')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Miring"
                      >
                        <Italic className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('keputusan', 'underline')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Garis bawah"
                      >
                        <Underline className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('keputusan', 'insertOrderedList')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Daftar bernomor (1, 2, 3)"
                      >
                        <ListOrdered className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('keputusan', 'insertUnorderedList')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Daftar poin (bullet)"
                      >
                        <List className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => insertLetteredList('keputusan')}
                        className="px-2 py-1 rounded hover:bg-white text-[11px] font-bold text-slate-700 cursor-pointer"
                        title="Daftar huruf (a, b, c)"
                      >
                        a.b.c
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('keputusan', 'indent')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Tambah indentasi"
                      >
                        <Indent className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runRichCommand('keputusan', 'outdent')}
                        className="p-1.5 rounded hover:bg-white text-slate-700 cursor-pointer"
                        title="Kurangi indentasi"
                      >
                        <Outdent className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div
                    ref={keputusanRef}
                    contentEditable
                    suppressContentEditableWarning
                    onInput={() => {
                      if (keputusanRef.current) {
                        keputusanHtmlRef.current = keputusanRef.current.innerHTML;
                        setHasUnsavedChanges(true);
                      }
                    }}
                    onBlur={() => {
                      if (keputusanRef.current) {
                        const safe = sanitizeNotulenBodyHtml(keputusanRef.current.innerHTML);
                        keputusanHtmlRef.current = safe;
                        setDraft((prev) => ({ ...prev, notulenKeputusanHtml: safe }));
                      }
                    }}
                    className="notulen-word-body [&_p]:indent-0 min-h-[260px] rounded-lg border border-slate-200 p-3 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {/* Notulen Signer */}
                <div className="flex justify-end mb-8">
                  <div className="w-[260px] text-center space-y-2">
                    <input
                      type="text"
                      value={draft.notulenSignerRole}
                      onChange={(e) => updateDraft({ notulenSignerRole: e.target.value })}
                      className="w-full text-center border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                    />
                    <div className="pt-10">
                      <input
                        type="text"
                        value={draft.notulenSignerName}
                        onChange={(e) => updateDraft({ notulenSignerName: e.target.value })}
                        className="w-full text-center font-bold underline underline-offset-4 border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-300">
                  <input
                    type="text"
                    value={draft.notulenFooterNote}
                    onChange={(e) => updateDraft({ notulenFooterNote: e.target.value })}
                    className="w-full text-center text-[9.5pt] text-slate-600 border-b border-dashed border-slate-200 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* SUB-TAB 4: DOKUMENTASI FOTO                                       */}
          {/* ================================================================= */}
          {activeSubTab === 'photos' && (
            <div className="space-y-4 print:hidden">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.includeDocumentationInExport}
                    onChange={(e) =>
                      updateDraft({ includeDocumentationInExport: e.target.checked })
                    }
                    className="w-4 h-4 rounded accent-blue-700"
                  />
                  <span>Sertakan Foto Dokumentasi di PDF Gabungan UMAN</span>
                </label>

                <div>
                  <input
                    ref={photoInputRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadPhotos(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingPhotos}
                    onClick={() => photoInputRef.current?.click()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingPhotos ? 'Mengunggah Foto...' : 'Unggah Foto Rapat'}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div>
                  <label
                    htmlFor="uman-doc-heading"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Judul Halaman Dokumentasi
                  </label>
                  <input
                    id="uman-doc-heading"
                    type="text"
                    value={draft.documentationHeading}
                    onChange={(e) => updateDraft({ documentationHeading: e.target.value })}
                    placeholder="Foto Rapat Program Kerja 2027 Tanggal 14 Desember 2026"
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {draft.photos.length === 0 ? (
                  <div className="py-12 px-4 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-xl space-y-2">
                    <ImageIcon className="w-8 h-8 text-slate-400 mx-auto" />
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      Belum ada foto dokumentasi rapat
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Klik tombol Unggah Foto Rapat di kanan atas untuk menambahkan gambar JPG, PNG,
                      atau WEBP.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {draft.photos.map((photo, idx) => (
                      <div
                        key={photo.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950 flex flex-col"
                      >
                        <div className="aspect-video bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center overflow-hidden">
                          {fileObjectUrls[photo.fileName] ? (
                            <img
                              src={fileObjectUrls[photo.fileName]}
                              alt={photo.caption || photo.originalName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              Memuat foto...
                            </div>
                          )}
                        </div>
                        <div className="p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="truncate font-medium">
                              Foto {idx + 1} · {photo.originalName}
                            </span>
                            <span className="tabular-nums shrink-0">
                              {formatBytes(photo.sizeBytes)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={photo.caption}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateDraft({
                                  photos: draft.photos.map((p) =>
                                    p.id === photo.id ? { ...p, caption: val } : p
                                  ),
                                });
                              }}
                              placeholder="Keterangan foto (opsional)..."
                              className="flex-1 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                            <button
                              type="button"
                              onClick={() => handleDeletePhoto(photo.id)}
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                              aria-label="Hapus foto"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* SUB-TAB 5: MATERI RAPAT                                           */}
          {/* ================================================================= */}
          {activeSubTab === 'materials' && (
            <div className="space-y-4 print:hidden">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.includeMaterialsInExport}
                    onChange={(e) => updateDraft({ includeMaterialsInExport: e.target.checked })}
                    className="w-4 h-4 rounded accent-blue-700"
                  />
                  <span>Sertakan Materi &amp; Lampiran PDF di PDF Gabungan UMAN</span>
                </label>

                <span className="text-xs text-slate-500 dark:text-slate-400">
                  File PDF materi otomatis digabungkan menjadi satu berkas PDF saat diunduh.
                </span>
              </div>

              {/* Materials Summary + Upload Form */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
                  <div>
                    <label
                      htmlFor="uman-materials-summary"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                    >
                      Ringkasan / Catatan Materi Rapat
                    </label>
                    <textarea
                      id="uman-materials-summary"
                      rows={4}
                      value={draft.materialsSummary}
                      onChange={(e) => updateDraft({ materialsSummary: e.target.value })}
                      placeholder="Tuliskan ringkasan bahan paparan, pokok materi, atau referensi rapat..."
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <form
                    onSubmit={handleAddMaterial}
                    className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3"
                  >
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      Tambah Lampiran Materi Baru
                    </h3>

                    <div>
                      <label
                        htmlFor="uman-mat-title"
                        className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1"
                      >
                        Judul Materi
                      </label>
                      <input
                        id="uman-mat-title"
                        type="text"
                        value={matTitle}
                        onChange={(e) => setMatTitle(e.target.value)}
                        placeholder="Misal: Paparan Program Kerja 2027"
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="uman-mat-file"
                        className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1"
                      >
                        Unggah File (PDF, PPT/PPTX, DOC/DOCX, XLS/XLSX, Gambar)
                      </label>
                      <input
                        id="uman-mat-file"
                        ref={matFileInputRef}
                        type="file"
                        accept=".pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
                        onChange={(e) => setMatFile(e.target.files?.[0] || null)}
                        className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 dark:file:bg-slate-800 file:text-slate-700 dark:file:text-slate-200 hover:file:bg-slate-200"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="uman-mat-url"
                        className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1"
                      >
                        Tautan Materi (Opsional, HTTPS)
                      </label>
                      <input
                        id="uman-mat-url"
                        type="url"
                        value={matUrl}
                        onChange={(e) => setMatUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="uman-mat-notes"
                        className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1"
                      >
                        Keterangan Singkat (Opsional)
                      </label>
                      <input
                        id="uman-mat-notes"
                        type="text"
                        value={matNotes}
                        onChange={(e) => setMatNotes(e.target.value)}
                        placeholder="Catatan pemateri atau slide halaman..."
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={uploadingMaterial}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{uploadingMaterial ? 'Menyimpan Materi...' : 'Tambahkan Materi'}</span>
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Daftar Materi Rapat ({draft.materials.length})
                    </h3>
                  </div>

                  {draft.materials.length === 0 ? (
                    <div className="py-12 px-4 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-xl space-y-2">
                      <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Belum ada lampiran materi
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Unggah file presentasi, PDF bahan rapat, atau tambahkan tautan di panel
                        sebelah kiri.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {draft.materials.map((mat, idx) => (
                        <div
                          key={mat.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 bg-slate-50/70 dark:bg-slate-950"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-mono text-slate-500 tabular-nums">
                                  #{idx + 1}
                                </span>
                                <input
                                  type="text"
                                  value={mat.title}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateDraft({
                                      materials: draft.materials.map((m) =>
                                        m.id === mat.id ? { ...m, title: val } : m
                                      ),
                                    });
                                  }}
                                  className="flex-1 text-sm font-semibold text-slate-900 dark:text-white bg-transparent border-b border-transparent focus:border-blue-600 focus:outline-none"
                                />
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                {mat.originalName && (
                                  <>
                                    <span>{mat.originalName}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="tabular-nums">
                                      {formatBytes(mat.sizeBytes)}
                                    </span>
                                  </>
                                )}
                                {mat.mimeType === 'application/pdf' && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                                      <FileCheck2 className="w-3.5 h-3.5" />
                                      <span>Digabung ke PDF UMAN</span>
                                    </span>
                                  </>
                                )}
                              </div>

                              {mat.externalUrl && (
                                <div>
                                  <a
                                    href={mat.externalUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs text-blue-700 dark:text-blue-400 hover:underline break-all"
                                  >
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                    <span>{mat.externalUrl}</span>
                                  </a>
                                </div>
                              )}

                              {mat.notes && (
                                <p className="text-xs text-slate-600 dark:text-slate-300">
                                  {mat.notes}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {mat.fileName && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadUmanFile(mat.fileName, mat.originalName || mat.title)
                                  }
                                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Unduh</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteMaterial(mat.id)}
                                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 hover:bg-red-50 cursor-pointer"
                                aria-label="Hapus materi"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* SUB-TAB 6: PRATINJAU GABUNGAN & PRINT                             */}
          {/* ================================================================= */}
          <div className={activeSubTab === 'preview' ? 'block space-y-4' : 'hidden print:block'}>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Eye className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>
                  Pratinjau gabungan dokumen UMAN (Undangan · Daftar Hadir · Notulen · Dokumentasi
                  · Materi)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={handleDownloadCombinedPdf}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{downloadingPdf ? 'Menyusun PDF...' : 'Unduh PDF Gabungan'}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintCombined}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Sekarang</span>
                </button>
              </div>
            </div>

            {renderCombinedPreviewSheets()}
          </div>
        </section>
      </div>

      {/* Canvas Signature Pad Modal */}
      {signingRow && (
        <SignaturePadModal
          participantName={signingRow.namaPeserta}
          initialDataUrl={signingRow.signatureDataUrl}
          onSave={(dataUrl) => handleUpdateAttendanceRow(signingRow.id, { signatureDataUrl: dataUrl })}
          onClose={() => setSigningRowId(null)}
        />
      )}
    </div>
  );
};
