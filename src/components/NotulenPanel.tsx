import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  CalendarPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileDown,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderInput,
  FolderOutput,
  Italic,
  Link2,
  List,
  ListOrdered,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  Redo2,
  Save,
  Search,
  Send,
  Settings2,
  Trash2,
  Underline,
  Undo2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  buildNotulenStarterTemplates,
  DEFAULT_BAYU_ASIH_KOP,
  NOTULEN_CATEGORY_LABELS,
  OFFICIAL_BAYU_ASIH_KOP_IMAGE,
  OFFICIAL_KOP_BAKU_HEIGHT_MM,
  OFFICIAL_KOP_BAKU_HEIGHT_PX,
  OFFICIAL_KOP_BAKU_WIDTH_MM,
  OFFICIAL_KOP_BAKU_WIDTH_PX,
  sanitizeNotulenBodyHtml,
  type NotulenKopLogoVariant,
  type NotulenLetterCategory,
  type NotulenLetterItem,
  type NotulenLetterPayload,
  type NotulenParticipantRow,
  type NotulenScheduleRow,
  type SuratFolderType,
  type SuratRegisterItem,
  type SuratRegisterPayload,
} from '../types/vault';
import {
  downloadNotulenLetterPdf,
  downloadSuratAttachmentFile,
  downloadSuratRegisterExcel,
  downloadSuratRegisterPdf,
  fetchSuratAttachmentBlobUrl,
} from '../lib/vaultApi';
import { downloadNotulenLetterWord } from '../lib/notulenWordExport';

interface NotulenPanelProps {
  letters: NotulenLetterItem[];
  suratRegisters: SuratRegisterItem[];
  isAdmin: boolean;
  currentUserUid: string;
  masterEmployeeNames: string[];
  onCreateLetter: (payload: NotulenLetterPayload) => Promise<NotulenLetterItem>;
  onUpdateLetter: (
    letterId: string,
    payload: Partial<NotulenLetterPayload>
  ) => Promise<NotulenLetterItem>;
  onDeleteLetter: (letter: NotulenLetterItem) => Promise<void>;
  onCreateSuratRegister: (
    payload: SuratRegisterPayload & { file?: File | null }
  ) => Promise<SuratRegisterItem>;
  onUpdateSuratRegister: (
    entryId: string,
    payload: Partial<SuratRegisterPayload> & {
      file?: File | null;
      clearAttachment?: boolean;
    }
  ) => Promise<SuratRegisterItem>;
  onDeleteSuratRegister: (entry: SuratRegisterItem) => Promise<void>;
  onShowToast: (msg: string) => void;
}

function makeLocalId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function PurwakartaCrestSvg({ className = 'w-16 h-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-label="Lambang Kabupaten Purwakarta">
      <path
        d="M12 8 H52 L49 40 Q32 58 32 58 Q32 58 15 40 Z"
        fill="#14532D"
        stroke="#D97706"
        strokeWidth="3"
      />
      <rect x="18" y="18" width="28" height="9" fill="#DC2626" stroke="#FDE047" strokeWidth="1.2" />
      <rect x="29" y="30" width="6" height="18" fill="#FACC15" />
      <rect x="23" y="36" width="18" height="6" fill="#FACC15" />
    </svg>
  );
}

function letterToEditableDraft(letter: NotulenLetterItem): NotulenLetterPayload {
  return {
    id: letter.id,
    category: letter.category,
    status: letter.status,
    kop: { ...DEFAULT_BAYU_ASIH_KOP, ...letter.kop },
    tempatTanggal: letter.tempatTanggal,
    nomor: letter.nomor,
    sifat: letter.sifat,
    lampiran: letter.lampiran,
    hal: letter.hal,
    kepadaYth: letter.kepadaYth,
    kepadaDi: letter.kepadaDi,
    bodyHtml: sanitizeNotulenBodyHtml(letter.bodyHtml),
    closingText: letter.closingText,
    signerTitle: letter.signerTitle,
    signerName: letter.signerName,
    signerNip: letter.signerNip,
    tembusan: [...(letter.tembusan || [])],
    footerNote: letter.footerNote,
    fontSizePt: letter.fontSizePt === 11 ? 11 : 12,
    includeScheduleAttachment: Boolean(letter.includeScheduleAttachment),
    scheduleAttachmentTitle: letter.scheduleAttachmentTitle,
    scheduleAttachmentNote: letter.scheduleAttachmentNote,
    scheduleRows: (letter.scheduleRows || []).map((r) => ({ ...r })),
    includeParticipantsAttachment: Boolean(letter.includeParticipantsAttachment),
    participantsAttachmentTitle: letter.participantsAttachmentTitle,
    participantsGroupLabel: letter.participantsGroupLabel,
    participantsGroupDates: letter.participantsGroupDates,
    participantsGroupLink: letter.participantsGroupLink,
    participantsRows: (letter.participantsRows || []).map((r) => ({ ...r })),
  };
}

const ID_MONTHS_TO_NUM: Record<string, string> = {
  januari: '01',
  februari: '02',
  maret: '03',
  april: '04',
  mei: '05',
  juni: '06',
  juli: '07',
  agustus: '08',
  september: '09',
  oktober: '10',
  november: '11',
  desember: '12',
};

function parseTempatTanggalToIso(raw: string): string {
  const clean = (raw || '').toLowerCase();
  const match = clean.match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  if (match) {
    const day = match[1].padStart(2, '0');
    const mon = ID_MONTHS_TO_NUM[match[2]];
    const year = match[3];
    if (mon) return `${year}-${mon}-${day}`;
  }
  return new Date().toISOString().slice(0, 10);
}

function formatRegisterDateId(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const NotulenPanel: React.FC<NotulenPanelProps> = ({
  letters,
  suratRegisters,
  isAdmin,
  currentUserUid,
  masterEmployeeNames,
  onCreateLetter,
  onUpdateLetter,
  onDeleteLetter,
  onCreateSuratRegister,
  onUpdateSuratRegister,
  onDeleteSuratRegister,
  onShowToast,
}) => {
  const templates = useMemo(() => buildNotulenStarterTemplates(), []);

  type PanelMode = 'masuk' | 'keluar' | 'composer';
  const [panelMode, setPanelMode] = useState<PanelMode>('composer');

  // --- Folder Surat Masuk / Keluar states ---
  const [registerSearch, setRegisterSearch] = useState('');
  const [registerYearFilter, setRegisterYearFilter] = useState<string>('ALL');
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [editingRegister, setEditingRegister] = useState<SuratRegisterItem | null>(null);
  const [regFolderType, setRegFolderType] = useState<SuratFolderType>('masuk');
  const [regTanggalSurat, setRegTanggalSurat] = useState<string>(
    () => new Date().toISOString().slice(0, 10)
  );
  const [regNoSurat, setRegNoSurat] = useState('');
  const [regJudulSurat, setRegJudulSurat] = useState('');
  const [regLampiran, setRegLampiran] = useState('-');
  const [regKeterangan, setRegKeterangan] = useState('');
  const [regLinkedLetterId, setRegLinkedLetterId] = useState('');
  const [regFile, setRegFile] = useState<File | null>(null);
  const [regClearAttachment, setRegClearAttachment] = useState(false);
  const [savingRegister, setSavingRegister] = useState(false);
  const [exportingRegisterExcel, setExportingRegisterExcel] = useState(false);
  const [exportingRegisterPdf, setExportingRegisterPdf] = useState(false);
  const [confirmDeleteRegId, setConfirmDeleteRegId] = useState<string | null>(null);
  const [deletingRegId, setDeletingRegId] = useState<string | null>(null);
  const [loggingOutLetter, setLoggingOutLetter] = useState(false);
  const [previewAttachmentItem, setPreviewAttachmentItem] = useState<SuratRegisterItem | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // --- Penyusun Surat (MS Word) states ---
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | NotulenLetterCategory>('ALL');
  const [activeLetterId, setActiveLetterId] = useState<string>('');
  const [draft, setDraft] = useState<NotulenLetterPayload>(() => templates[0].build());
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [showKopEditor, setShowKopEditor] = useState(false);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('https://');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [newTembusanInput, setNewTembusanInput] = useState('');
  const [quickPickEmployee, setQuickPickEmployee] = useState('');

  const editorRef = useRef<HTMLDivElement>(null);
  const bodyHtmlRef = useRef<string>(draft.bodyHtml);

  const filteredLetters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return letters.filter((item) => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (!q) return true;
      const haystack = `${item.hal} ${item.nomor} ${item.kepadaYth} ${
        NOTULEN_CATEGORY_LABELS[item.category]
      } ${item.createdByName}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [letters, categoryFilter, searchQuery]);

  const activeSavedLetter = useMemo(
    () => letters.find((l) => l.id === activeLetterId) || null,
    [letters, activeLetterId]
  );

  const masukCount = useMemo(
    () => suratRegisters.filter((s) => s.folderType === 'masuk').length,
    [suratRegisters]
  );

  const keluarCount = useMemo(
    () => suratRegisters.filter((s) => s.folderType === 'keluar').length,
    [suratRegisters]
  );

  const availableRegisterYears = useMemo(() => {
    const years = new Set<string>();
    suratRegisters.forEach((s) => {
      const yr = (s.tanggalSurat || '').slice(0, 4);
      if (/^\d{4}$/.test(yr)) years.add(yr);
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [suratRegisters]);

  const filteredRegisters = useMemo(() => {
    if (panelMode === 'composer') return [];
    const q = registerSearch.trim().toLowerCase();
    return suratRegisters
      .filter((item) => {
        if (item.folderType !== panelMode) return false;
        if (registerYearFilter !== 'ALL' && !item.tanggalSurat.startsWith(registerYearFilter)) {
          return false;
        }
        if (!q) return true;
        const hay = `${item.tanggalSurat} ${item.noSurat} ${item.judulSurat} ${item.lampiran} ${item.keterangan}`.toLowerCase();
        return hay.includes(q);
      })
      .sort(
        (a, b) =>
          b.tanggalSurat.localeCompare(a.tanggalSurat) ||
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
  }, [suratRegisters, panelMode, registerYearFilter, registerSearch]);

  useEffect(() => {
    if (!previewAttachmentItem?.attachment?.fileName) {
      setPreviewBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }
    let cancelled = false;
    setLoadingPreview(true);
    fetchSuratAttachmentBlobUrl(previewAttachmentItem.attachment.fileName)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        setPreviewBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      })
      .catch((err) => {
        if (!cancelled) {
          onShowToast(err instanceof Error ? err.message : 'Gagal memuat pratinjau file.');
          setPreviewAttachmentItem(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [previewAttachmentItem, onShowToast]);

  // Auto-select first letter on initial load if none selected, or populate initial template HTML
  useEffect(() => {
    if (!activeLetterId && letters.length > 0 && !hasUnsavedChanges) {
      const first = letters[0];
      setActiveLetterId(first.id);
      const nextDraft = letterToEditableDraft(first);
      setDraft(nextDraft);
      bodyHtmlRef.current = nextDraft.bodyHtml;
      if (editorRef.current) {
        editorRef.current.innerHTML = nextDraft.bodyHtml;
      }
      setHasUnsavedChanges(false);
    } else if (editorRef.current && editorRef.current.innerHTML === '' && bodyHtmlRef.current) {
      editorRef.current.innerHTML = bodyHtmlRef.current;
    }
  }, [letters, activeLetterId, hasUnsavedChanges, panelMode]);

  const syncEditorDom = useCallback((html: string) => {
    const safe = sanitizeNotulenBodyHtml(html);
    bodyHtmlRef.current = safe;
    if (editorRef.current && editorRef.current.innerHTML !== safe) {
      editorRef.current.innerHTML = safe;
    }
  }, []);

  const handleSelectLetter = (item: NotulenLetterItem) => {
    const nextDraft = letterToEditableDraft(item);
    setActiveLetterId(item.id);
    setDraft(nextDraft);
    syncEditorDom(nextDraft.bodyHtml);
    setHasUnsavedChanges(false);
    setConfirmDeleteId(null);
  };

  const handleStartFromTemplate = (templateId: string) => {
    const tpl = templates.find((t) => t.id === templateId) || templates[0];
    const nextDraft = tpl.build();
    setActiveLetterId('');
    setDraft(nextDraft);
    syncEditorDom(nextDraft.bodyHtml);
    setHasUnsavedChanges(true);
    setShowTemplatePicker(false);
    onShowToast(`Template "${tpl.label}" dimuat. Klik Simpan Surat untuk menyimpan.`);
  };

  const updateDraftFields = (patch: Partial<NotulenLetterPayload>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setHasUnsavedChanges(true);
  };

  const handleBodyInput = () => {
    if (!editorRef.current) return;
    const raw = editorRef.current.innerHTML;
    bodyHtmlRef.current = raw;
    setHasUnsavedChanges(true);
  };

  const handleBodyBlur = () => {
    if (!editorRef.current) return;
    const sanitized = sanitizeNotulenBodyHtml(editorRef.current.innerHTML);
    bodyHtmlRef.current = sanitized;
    setDraft((prev) => ({ ...prev, bodyHtml: sanitized }));
  };

  const runWordCommand = (command: string, value?: string) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(command, false, value);
    bodyHtmlRef.current = editorRef.current.innerHTML;
    setHasUnsavedChanges(true);
  };

  const handleInsertLetteredList = () => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand('insertOrderedList', false);
    const sel = window.getSelection();
    if (sel && sel.anchorNode) {
      let node: Node | null = sel.anchorNode;
      while (node && node !== editorRef.current) {
        if (node instanceof HTMLOListElement) {
          node.setAttribute('type', 'a');
          break;
        }
        node = node.parentNode;
      }
    }
    bodyHtmlRef.current = editorRef.current.innerHTML;
    setHasUnsavedChanges(true);
  };

  const handleInsertMeetingBlock = () => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const year = new Date().getFullYear();
    const snippet = [
      '<table><tbody>',
      `<tr><td>Hari / Tanggal</td><td>:</td><td><b>Senin, ... ${year}</b></td></tr>`,
      '<tr><td>Waktu</td><td>:</td><td>09.00 WIB s.d. selesai</td></tr>',
      '<tr><td>Tempat</td><td>:</td><td>Ruang Rapat Instalasi Farmasi RSUD Bayu Asih</td></tr>',
      '<tr><td>Agenda</td><td>:</td><td>...</td></tr>',
      '</tbody></table><p><br /></p>',
    ].join('');
    document.execCommand('insertHTML', false, snippet);
    bodyHtmlRef.current = editorRef.current.innerHTML;
    setHasUnsavedChanges(true);
  };

  const handleConfirmInsertLink = () => {
    const raw = linkUrlInput.trim();
    if (!/^https?:\/\//i.test(raw)) {
      onShowToast('Tautan harus diawali http:// atau https://');
      return;
    }
    if (!editorRef.current) return;
    editorRef.current.focus();
    const safeHref = raw.replace(/["<>]/g, '');
    const selected = window.getSelection()?.toString().trim();
    const label = selected || safeHref;
    document.execCommand(
      'insertHTML',
      false,
      `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${label
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')}</a>`
    );
    bodyHtmlRef.current = editorRef.current.innerHTML;
    setHasUnsavedChanges(true);
    setShowLinkInput(false);
    setLinkUrlInput('https://');
  };

  const buildCleanedPayload = (): NotulenLetterPayload => {
    const latestHtml = editorRef.current ? editorRef.current.innerHTML : bodyHtmlRef.current;
    return {
      ...draft,
      bodyHtml: sanitizeNotulenBodyHtml(latestHtml),
    };
  };

  const handleSave = async (): Promise<NotulenLetterItem | null> => {
    setSaving(true);
    try {
      const payload = buildCleanedPayload();
      let saved: NotulenLetterItem;
      if (activeSavedLetter) {
        saved = await onUpdateLetter(activeSavedLetter.id, payload);
      } else {
        const { id: _unused, ...createPayload } = payload;
        saved = await onCreateLetter(createPayload);
        setActiveLetterId(saved.id);
      }
      const nextDraft = letterToEditableDraft(saved);
      setDraft(nextDraft);
      syncEditorDom(nextDraft.bodyHtml);
      setHasUnsavedChanges(false);
      return saved;
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal menyimpan surat.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateCurrent = async () => {
    setSaving(true);
    try {
      const payload = buildCleanedPayload();
      const { id: _unused, ...rest } = payload;
      const saved = await onCreateLetter({
        ...rest,
        status: 'draft',
        hal: `${payload.hal || 'Surat'} (Salinan)`,
      });
      setActiveLetterId(saved.id);
      const nextDraft = letterToEditableDraft(saved);
      setDraft(nextDraft);
      syncEditorDom(nextDraft.bodyHtml);
      setHasUnsavedChanges(false);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal menduplikasi surat.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = async () => {
    setDownloadingPdf(true);
    try {
      let targetId = activeSavedLetter?.id || '';
      if (!targetId || hasUnsavedChanges) {
        const saved = await handleSave();
        if (!saved) return;
        targetId = saved.id;
      }
      const slug =
        (draft.hal || draft.nomor || 'surat-bayu-asih')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 50) || 'surat-bayu-asih';
      await downloadNotulenLetterPdf(targetId, slug);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal mengunduh PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleExportWord = async () => {
    const cleaned = buildCleanedPayload();
    const previewRecord: NotulenLetterItem = {
      ...cleaned,
      id: activeSavedLetter?.id || 'draft_word',
      createdByUid: activeSavedLetter?.createdByUid || currentUserUid,
      createdByName: activeSavedLetter?.createdByName || 'Pegawai',
      createdAt: activeSavedLetter?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await downloadNotulenLetterWord(previewRecord);
    onShowToast('File Word (.doc) KOP RSUD Bayu Asih berhasil diunduh.');
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDelete = async (item: NotulenLetterItem) => {
    setDeletingId(item.id);
    try {
      await onDeleteLetter(item);
      if (activeLetterId === item.id) {
        const remaining = letters.filter((l) => l.id !== item.id);
        if (remaining.length > 0) {
          handleSelectLetter(remaining[0]);
        } else {
          const fresh = templates[0].build();
          setActiveLetterId('');
          setDraft(fresh);
          syncEditorDom(fresh.bodyHtml);
          setHasUnsavedChanges(false);
        }
      }
      setConfirmDeleteId(null);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal menghapus surat.');
    } finally {
      setDeletingId(null);
    }
  };

  // Schedule rows handlers (Lampiran I)
  const handleAddScheduleRow = () => {
    const nextRow: NotulenScheduleRow = {
      id: makeLocalId('nsch'),
      hariTanggal: '',
      waktu: '',
      kegiatan: '',
      pemateri: '',
      keterangan: '',
    };
    updateDraftFields({
      includeScheduleAttachment: true,
      scheduleRows: [...draft.scheduleRows, nextRow],
    });
  };

  const handleUpdateScheduleRow = (
    rowId: string,
    field: keyof Omit<NotulenScheduleRow, 'id'>,
    value: string
  ) => {
    updateDraftFields({
      scheduleRows: draft.scheduleRows.map((r) => (r.id === rowId ? { ...r, [field]: value } : r)),
    });
  };

  const handleRemoveScheduleRow = (rowId: string) => {
    updateDraftFields({
      scheduleRows: draft.scheduleRows.filter((r) => r.id !== rowId),
    });
  };

  // Participant rows handlers (Lampiran II)
  const handleAddParticipantRow = (prefillName = '') => {
    const nextRow: NotulenParticipantRow = {
      id: makeLocalId('nprt'),
      namaLengkap: prefillName,
      nip: '',
      unitKerja: 'RSUD BAYU ASIH — INSTALASI FARMASI',
    };
    updateDraftFields({
      includeParticipantsAttachment: true,
      participantsRows: [...draft.participantsRows, nextRow],
    });
  };

  const handleUpdateParticipantRow = (
    rowId: string,
    field: keyof Omit<NotulenParticipantRow, 'id'>,
    value: string
  ) => {
    updateDraftFields({
      participantsRows: draft.participantsRows.map((r) =>
        r.id === rowId ? { ...r, [field]: value } : r
      ),
    });
  };

  const handleRemoveParticipantRow = (rowId: string) => {
    updateDraftFields({
      participantsRows: draft.participantsRows.filter((r) => r.id !== rowId),
    });
  };

  // --- Folder Surat Masuk / Keluar Handlers ---
  const openCreateRegisterModal = (folderType: SuratFolderType) => {
    setEditingRegister(null);
    setRegFolderType(folderType);
    setRegTanggalSurat(new Date().toISOString().slice(0, 10));
    setRegNoSurat('');
    setRegJudulSurat('');
    setRegLampiran('-');
    setRegKeterangan('');
    setRegLinkedLetterId('');
    setRegFile(null);
    setRegClearAttachment(false);
    setShowRegisterModal(true);
  };

  const openEditRegisterModal = (item: SuratRegisterItem) => {
    setEditingRegister(item);
    setRegFolderType(item.folderType);
    setRegTanggalSurat(item.tanggalSurat || new Date().toISOString().slice(0, 10));
    setRegNoSurat(item.noSurat || '');
    setRegJudulSurat(item.judulSurat || '');
    setRegLampiran(item.lampiran || '-');
    setRegKeterangan(item.keterangan || '');
    setRegLinkedLetterId(item.linkedLetterId || '');
    setRegFile(null);
    setRegClearAttachment(false);
    setShowRegisterModal(true);
  };

  const handleSaveRegisterModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regJudulSurat.trim()) {
      onShowToast('Judul surat wajib diisi.');
      return;
    }
    setSavingRegister(true);
    try {
      const payload: SuratRegisterPayload = {
        folderType: regFolderType,
        tanggalSurat: regTanggalSurat,
        noSurat: regNoSurat.trim(),
        judulSurat: regJudulSurat.trim(),
        lampiran: regLampiran.trim() || '-',
        keterangan: regKeterangan.trim(),
        linkedLetterId: regLinkedLetterId.trim() || undefined,
      };
      if (editingRegister) {
        await onUpdateSuratRegister(editingRegister.id, {
          ...payload,
          file: regFile,
          clearAttachment: regClearAttachment,
        });
      } else {
        await onCreateSuratRegister({
          ...payload,
          file: regFile,
        });
      }
      setShowRegisterModal(false);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal menyimpan catatan surat.');
    } finally {
      setSavingRegister(false);
    }
  };

  const handleDeleteRegister = async (item: SuratRegisterItem) => {
    setDeletingRegId(item.id);
    try {
      await onDeleteSuratRegister(item);
      setConfirmDeleteRegId(null);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal menghapus catatan surat.');
    } finally {
      setDeletingRegId(null);
    }
  };

  const handleRecordCurrentLetterToKeluar = async () => {
    setLoggingOutLetter(true);
    try {
      let targetLetterId = activeSavedLetter?.id;
      if (!targetLetterId || hasUnsavedChanges) {
        const saved = await handleSave();
        if (!saved) return;
        targetLetterId = saved.id;
      }
      const cleanHal = draft.hal.replace(/\s+/g, ' ').trim();
      const tujuan = [draft.kepadaYth, draft.kepadaDi]
        .map((v) => v.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join(' — ');
      await onCreateSuratRegister({
        folderType: 'keluar',
        tanggalSurat: parseTempatTanggalToIso(draft.tempatTanggal),
        noSurat: draft.nomor.trim(),
        judulSurat: cleanHal || 'Surat Keluar Instalasi Farmasi',
        lampiran: draft.lampiran.trim() || '-',
        keterangan: tujuan ? `Tujuan: ${tujuan}` : 'Surat keluar Instalasi Farmasi RSUD Bayu Asih',
        linkedLetterId: targetLetterId,
      });
      setPanelMode('keluar');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal mencatat surat ke Folder Surat Keluar.');
    } finally {
      setLoggingOutLetter(false);
    }
  };

  const handleExportRegistersExcel = async () => {
    if (panelMode === 'composer') return;
    setExportingRegisterExcel(true);
    try {
      await downloadSuratRegisterExcel(panelMode, registerYearFilter);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal mengekspor Excel.');
    } finally {
      setExportingRegisterExcel(false);
    }
  };

  const handleExportRegistersPdf = async () => {
    if (panelMode === 'composer') return;
    setExportingRegisterPdf(true);
    try {
      await downloadSuratRegisterPdf(panelMode, registerYearFilter);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal mengekspor PDF.');
    } finally {
      setExportingRegisterPdf(false);
    }
  };

  const handleOpenLinkedLetter = (letterId: string) => {
    const found = letters.find((l) => l.id === letterId);
    if (!found) {
      onShowToast('Draf surat terkait tidak ditemukan di daftar surat.');
      return;
    }
    handleSelectLetter(found);
    setPanelMode('composer');
  };

  return (
    <div className="space-y-5">
      {/* Top Intro & Action Row (Hidden on Print) */}
      <div className="print:hidden flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Notulen &amp; Agenda Surat Dinas
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Kelola Folder Surat Masuk, Folder Surat Keluar, dan susun surat resmi ber-KOP Baku RSUD Bayu Asih ({OFFICIAL_KOP_BAKU_WIDTH_MM} × {OFFICIAL_KOP_BAKU_HEIGHT_MM} mm).
          </p>
        </div>

        {/* Folder & Composer Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-1 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setPanelMode('masuk')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              panelMode === 'masuk'
                ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FolderInput className="w-3.5 h-3.5" />
            <span>Folder Surat Masuk</span>
            <span className="font-mono text-[11px] opacity-80 tabular-nums">({masukCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setPanelMode('keluar')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              panelMode === 'keluar'
                ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FolderOutput className="w-3.5 h-3.5" />
            <span>Folder Surat Keluar</span>
            <span className="font-mono text-[11px] opacity-80 tabular-nums">({keluarCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setPanelMode('composer')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              panelMode === 'composer'
                ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Penyusun Surat (Word)</span>
            <span className="font-mono text-[11px] opacity-80 tabular-nums">({letters.length})</span>
          </button>
        </div>
      </div>

      {/* MODE 1 & 2: FOLDER SURAT MASUK & FOLDER SURAT KELUAR */}
      {panelMode !== 'composer' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={registerSearch}
                  onChange={(e) => setRegisterSearch(e.target.value)}
                  placeholder={`Cari nomor surat, judul, lampiran, keterangan ${
                    panelMode === 'masuk' ? 'surat masuk' : 'surat keluar'
                  }...`}
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <select
                aria-label="Filter tahun surat"
                value={registerYearFilter}
                onChange={(e) => setRegisterYearFilter(e.target.value)}
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                <option value="ALL">Semua Tahun</option>
                {availableRegisterYears.map((yr) => (
                  <option key={yr} value={yr}>
                    Tahun {yr}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportRegistersExcel}
                disabled={exportingRegisterExcel}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>{exportingRegisterExcel ? 'Memproses...' : 'Excel'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportRegistersPdf}
                disabled={exportingRegisterPdf}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileDown className="w-4 h-4 text-red-600" />
                <span>{exportingRegisterPdf ? 'Memproses...' : 'PDF (KOP Baku)'}</span>
              </button>

              <button
                type="button"
                onClick={() => openCreateRegisterModal(panelMode)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white px-4 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {panelMode === 'masuk' ? 'Tambah Surat Masuk' : 'Tambah Surat Keluar'}
                </span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/50">
              <div className="flex items-center gap-2">
                {panelMode === 'masuk' ? (
                  <FolderInput className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                ) : (
                  <FolderOutput className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                )}
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {panelMode === 'masuk'
                    ? 'Agenda Folder Surat Masuk'
                    : 'Agenda Folder Surat Keluar'}
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {filteredRegisters.length} surat tercatat
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-3 w-12 text-center">No</th>
                    <th className="py-3 px-3 w-32 whitespace-nowrap">Tanggal Surat</th>
                    <th className="py-3 px-3 w-48 whitespace-nowrap">No Surat</th>
                    <th className="py-3 px-3 min-w-[220px]">Judul Surat</th>
                    <th className="py-3 px-3 w-44">Lampiran</th>
                    <th className="py-3 px-3 min-w-[200px]">Keterangan</th>
                    <th className="py-3 px-3 w-32 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {filteredRegisters.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-12 px-4 text-center text-slate-500 dark:text-slate-400"
                      >
                        Belum ada catatan surat di{' '}
                        {panelMode === 'masuk' ? 'Folder Surat Masuk' : 'Folder Surat Keluar'}. Klik
                        tombol Tambah di kanan atas untuk mencatat surat baru.
                      </td>
                    </tr>
                  ) : (
                    filteredRegisters.map((item, idx) => {
                      const canModify =
                        isAdmin ||
                        item.createdByUid === currentUserUid ||
                        item.createdByUid === 'system';
                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 align-top"
                        >
                          <td className="py-3 px-3 text-center font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-700 dark:text-slate-200 whitespace-nowrap tabular-nums">
                            {formatRegisterDateId(item.tanggalSurat)}
                          </td>
                          <td className="py-3 px-3 font-mono font-medium text-slate-900 dark:text-white break-words">
                            {item.noSurat || '-'}
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-semibold text-slate-900 dark:text-white leading-snug">
                              {item.judulSurat}
                            </p>
                            {item.linkedLetterId && (
                              <button
                                type="button"
                                onClick={() => handleOpenLinkedLetter(item.linkedLetterId!)}
                                className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Buka Naskah di Penyusun Surat</span>
                              </button>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                            <p>{item.lampiran || '-'}</p>
                            {item.attachment && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setPreviewAttachmentItem(item)}
                                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 cursor-pointer"
                                  title={item.attachment.originalName}
                                >
                                  <Eye className="w-3 h-3" />
                                  <span className="max-w-[110px] truncate">
                                    {item.attachment.originalName}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadSuratAttachmentFile(
                                      item.attachment!.fileName,
                                      item.attachment!.originalName
                                    )
                                  }
                                  className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                                  aria-label="Unduh file lampiran"
                                  title="Unduh file lampiran"
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                            {item.keterangan || '-'}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            {confirmDeleteRegId === item.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={deletingRegId === item.id}
                                  onClick={() => handleDeleteRegister(item)}
                                  className="px-2 py-1 rounded-md bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  {deletingRegId === item.id ? '...' : 'Hapus'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteRegId(null)}
                                  className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditRegisterModal(item)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-slate-800 cursor-pointer"
                                  aria-label="Edit catatan surat"
                                  title="Edit"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {canModify && (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteRegId(item.id)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800 cursor-pointer"
                                    aria-label="Hapus catatan surat"
                                    title="Hapus"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: PENYUSUN SURAT (MS WORD STYLE) */}
      {panelMode === 'composer' && (
        <>
          <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Susun surat dinas, undangan rapat, pemanggilan peserta, dan notulen bergaya MS Word dengan KOP Baku RSUD Bayu Asih.
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRecordCurrentLetterToKeluar}
                disabled={loggingOutLetter || saving}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{loggingOutLetter ? 'Mencatat...' : 'Catat ke Surat Keluar'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowTemplatePicker((v) => !v)}
                className="min-h-[38px] inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white px-4 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Buat Surat / Template</span>
              </button>
              {activeSavedLetter && (
                <button
                  type="button"
                  onClick={handleDuplicateCurrent}
                  disabled={saving}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Duplikat</span>
                </button>
              )}
            </div>
          </div>

      {/* Template Picker Strip */}
      {showTemplatePicker && (
        <section className="print:hidden rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/30 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Pilih Template Surat RSUD Bayu Asih
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Mulai cepat dengan format surat resmi atau template surat pemanggilan lengkap dengan Lampiran Jadwal &amp; Daftar Peserta.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTemplatePicker(false)}
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Tutup pilihan template"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleStartFromTemplate(tpl.id)}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-blue-500 dark:hover:border-blue-500 transition-colors cursor-pointer flex flex-col justify-between gap-2"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                    {NOTULEN_CATEGORY_LABELS[tpl.category]}
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {tpl.label}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-3">
                    {tpl.description}
                  </p>
                </div>
                <span className="text-xs font-semibold text-blue-700 dark:text-blue-400 inline-flex items-center gap-1">
                  Gunakan Template →
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Main Split Workspace: Left Saved Letters List + Right MS Word Paper Editor */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: Daftar Surat Tersimpan (Hidden on Print) */}
        <aside className="print:hidden xl:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Surat Tersimpan
              </span>
              <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                {letters.length}
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari hal / nomor surat..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['ALL', 'Semua'],
                  ['undangan', 'Undangan'],
                  ['pemanggilan', 'Pemanggilan'],
                  ['notulen', 'Notulen'],
                  ['surat_umum', 'Umum'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCategoryFilter(key)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    categoryFilter === key
                      ? 'bg-slate-900 text-white dark:bg-blue-600'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {filteredLetters.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <FileText className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Belum ada surat yang cocok.
                </p>
              </div>
            ) : (
              filteredLetters.map((item) => {
                const isSelected = activeLetterId === item.id;
                const canDelete =
                  isAdmin || item.createdByUid === currentUserUid || item.createdByUid === 'system';
                return (
                  <div
                    key={item.id}
                    className={`p-3 transition-colors ${
                      isSelected
                        ? 'bg-blue-50/80 dark:bg-blue-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectLetter(item)}
                      className="w-full text-left cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-400">
                          {NOTULEN_CATEGORY_LABELS[item.category]}
                        </span>
                        <span
                          className={`text-[10px] font-semibold ${
                            item.status === 'final'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {item.status === 'final' ? 'Final' : 'Draft'}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                        {item.hal || 'Tanpa Perihal'}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate tabular-nums">
                        {item.nomor || 'Belum bernomor'}
                      </p>
                    </button>

                    <div className="mt-2 flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {new Date(item.updatedAt).toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                      {canDelete && (
                        <div>
                          {confirmDeleteId === item.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDelete(item)}
                                disabled={deletingId === item.id}
                                className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-semibold cursor-pointer"
                              >
                                {deletingId === item.id ? '...' : 'Hapus'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px] text-slate-500 cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                              aria-label="Hapus surat"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Workspace: MS Word Toolbar + A4 Paper Sheet(s) */}
        <div className="xl:col-span-9 space-y-4">
          {/* Sticky Simple MS Word Ribbon Toolbar (Hidden on Print) */}
          <div className="print:hidden sticky top-16 z-20 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3 space-y-2.5 shadow-xs">
            {/* Row 1: Save, Export, Category & KOP Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Kategori surat"
                  value={draft.category}
                  onChange={(e) =>
                    updateDraftFields({ category: e.target.value as NotulenLetterCategory })
                  }
                  className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                >
                  <option value="undangan">Undangan Rapat</option>
                  <option value="pemanggilan">Pemanggilan / Pemberitahuan</option>
                  <option value="notulen">Notulen Rapat</option>
                  <option value="surat_umum">Surat Dinas</option>
                </select>

                <select
                  aria-label="Status dokumen"
                  value={draft.status}
                  onChange={(e) =>
                    updateDraftFields({ status: e.target.value as 'draft' | 'final' })
                  }
                  className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                >
                  <option value="draft">Status: Draft</option>
                  <option value="final">Status: Final</option>
                </select>

                <button
                  type="button"
                  onClick={() => setShowKopEditor((v) => !v)}
                  className={`h-9 inline-flex items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                    showKopEditor
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>Sunting KOP</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-3.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  {saving ? (
                    <span>Menyimpan...</span>
                  ) : hasUnsavedChanges || !activeSavedLetter ? (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>Simpan Surat</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Tersimpan</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={downloadingPdf}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-700 hover:bg-slate-800 dark:hover:bg-blue-600 text-white px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>{downloadingPdf ? 'Memproses...' : 'PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportWord}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Word (.doc)</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrint}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak</span>
                </button>
              </div>
            </div>

            {/* Row 2: Simple MS Word Formatting Tools */}
            <div className="flex flex-wrap items-center gap-1 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runWordCommand('undo')}
                title="Undo"
                className="h-8 w-8 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runWordCommand('redo')}
                title="Redo"
                className="h-8 w-8 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>

              <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runWordCommand('bold')}
                title="Tebal (Bold)"
                className="h-8 w-8 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runWordCommand('italic')}
                title="Miring (Italic)"
                className="h-8 w-8 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runWordCommand('underline')}
                title="Garis Bawah (Underline)"
                className="h-8 w-8 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Underline className="w-3.5 h-3.5" />
              </button>

              <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runWordCommand('justifyLeft')}
                title="Rata Kiri"
                className="h-8 w-8 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runWordCommand('justifyCenter')}
                title="Rata Tengah"
                className="h-8 w-8 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runWordCommand('justifyRight')}
                title="Rata Kanan"
                className="h-8 w-8 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runWordCommand('justifyFull')}
                title="Rata Kiri-Kanan (Justify)"
                className="h-8 w-8 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <AlignJustify className="w-3.5 h-3.5" />
              </button>

              <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runWordCommand('insertUnorderedList')}
                title="Daftar Poin"
                className="h-8 w-8 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runWordCommand('insertOrderedList')}
                title="Daftar Bernomor (1, 2, 3)"
                className="h-8 w-8 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <ListOrdered className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleInsertLetteredList}
                title="Daftar Huruf (a, b, c)"
                className="h-8 px-2 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-serif font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                a.b.c
              </button>

              <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

              <select
                aria-label="Ukuran huruf isi surat"
                value={draft.fontSizePt}
                onChange={(e) =>
                  updateDraftFields({ fontSizePt: Number(e.target.value) === 11 ? 11 : 12 })
                }
                className="h-8 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs text-slate-700 dark:text-slate-200"
              >
                <option value={12}>12 pt</option>
                <option value={11}>11 pt</option>
              </select>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleInsertMeetingBlock}
                className="h-8 inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-blue-600" />
                <span>+ Blok Jadwal Rapat</span>
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowLinkInput((v) => !v)}
                className="h-8 inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 text-blue-600" />
                <span>+ Tautan</span>
              </button>

              <div className="ml-auto flex items-center gap-1.5">
                <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.includeScheduleAttachment}
                    onChange={(e) =>
                      updateDraftFields({ includeScheduleAttachment: e.target.checked })
                    }
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Lampiran Jadwal</span>
                </label>
                <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.includeParticipantsAttachment}
                    onChange={(e) =>
                      updateDraftFields({ includeParticipantsAttachment: e.target.checked })
                    }
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Lampiran Peserta</span>
                </label>
              </div>
            </div>

            {showLinkInput && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <input
                  type="url"
                  value={linkUrlInput}
                  onChange={(e) => setLinkUrlInput(e.target.value)}
                  placeholder="https://s.id/tautan-grup"
                  className="flex-1 min-w-[220px] h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleConfirmInsertLink}
                  className="h-8 px-3 rounded-lg bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Sisipkan Tautan
                </button>
                <button
                  type="button"
                  onClick={() => setShowLinkInput(false)}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            )}
          </div>

          {/* Inline KOP Editor Panel (Hidden on Print) */}
          {showKopEditor && (
            <section className="print:hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Pengaturan KOP Surat RSUD Bayu Asih
                </h2>
                <button
                  type="button"
                  onClick={() => updateDraftFields({ kop: { ...DEFAULT_BAYU_ASIH_KOP } })}
                  className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Reset KOP Standar Bayu Asih
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Format KOP Surat
                  </label>
                  <select
                    value={draft.kop.logoVariant}
                    onChange={(e) =>
                      updateDraftFields({
                        kop: { ...draft.kop, logoVariant: e.target.value as NotulenKopLogoVariant },
                      })
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="official_banner">KOP Resmi RSUD Bayu Asih (Gambar)</option>
                    <option value="purwakarta">KOP Teks + Lambang Purwakarta</option>
                    <option value="bayu_asih">KOP Teks + Logo Farmasi</option>
                    <option value="none">KOP Teks Tanpa Logo</option>
                  </select>
                </div>
                {draft.kop.logoVariant === 'official_banner' ? (
                  <div className="md:col-span-2 flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
                    KOP Surat resmi RSUD &ldquo;Bayu Asih&rdquo; terkunci pada ukuran Baku ({OFFICIAL_KOP_BAKU_WIDTH_MM} mm × {OFFICIAL_KOP_BAKU_HEIGHT_MM} mm / {OFFICIAL_KOP_BAKU_WIDTH_PX} × {OFFICIAL_KOP_BAKU_HEIGHT_PX} px) agar proporsi tidak berubah besar/kecil.
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Instansi Induk
                      </label>
                      <input
                        type="text"
                        value={draft.kop.instansiParent}
                        onChange={(e) =>
                          updateDraftFields({
                            kop: { ...draft.kop, instansiParent: e.target.value },
                          })
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Nama Rumah Sakit / Instansi
                      </label>
                      <input
                        type="text"
                        value={draft.kop.instansiName}
                        onChange={(e) =>
                          updateDraftFields({
                            kop: { ...draft.kop, instansiName: e.target.value },
                          })
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Sub Unit / Instalasi (Opsional)
                      </label>
                      <input
                        type="text"
                        value={draft.kop.unitName}
                        onChange={(e) =>
                          updateDraftFields({
                            kop: { ...draft.kop, unitName: e.target.value },
                          })
                        }
                        placeholder="Kosongkan untuk KOP RSUD umum"
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Alamat
                      </label>
                      <input
                        type="text"
                        value={draft.kop.address}
                        onChange={(e) =>
                          updateDraftFields({
                            kop: { ...draft.kop, address: e.target.value },
                          })
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Telepon &amp; Email
                      </label>
                      <input
                        type="text"
                        value={draft.kop.contactLine}
                        onChange={(e) =>
                          updateDraftFields({
                            kop: { ...draft.kop, contactLine: e.target.value },
                          })
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </>
                )}
              </div>
            </section>
          )}

          {/* PAGE 1: A4 PAPER CANVAS (MS WORD PRINT LAYOUT STYLE) */}
          <div className="notulen-print-area space-y-6">
            <article
              className="notulen-a4-page mx-auto w-full max-w-[794px] bg-white text-slate-950 border border-slate-300 dark:border-slate-700 shadow-sm px-6 sm:px-[76px] py-9 sm:py-11"
              style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
            >
              {/* KOP SURAT RSUD BAYU ASIH (UKURAN BAKU 170MM x 39MM) */}
              {draft.kop.logoVariant === 'official_banner' ? (
                <header className="mb-4 notulen-kop-baku-wrap">
                  <img
                    src={OFFICIAL_BAYU_ASIH_KOP_IMAGE}
                    alt="KOP Surat Pemerintah Kabupaten Purwakarta RSUD Bayu Asih"
                    width={OFFICIAL_KOP_BAKU_WIDTH_PX}
                    height={OFFICIAL_KOP_BAKU_HEIGHT_PX}
                    style={{
                      width: `${OFFICIAL_KOP_BAKU_WIDTH_MM}mm`,
                      maxWidth: '100%',
                      aspectRatio: '767 / 176',
                      height: 'auto',
                    }}
                    className="notulen-kop-baku-img mx-auto block select-none"
                  />
                </header>
              ) : (
                <header className="pb-2.5 border-b-[3px] border-slate-950 relative mb-5">
                  <div className="flex items-center gap-4">
                    {draft.kop.logoVariant !== 'none' && (
                      <div className="shrink-0 w-16 h-16 flex items-center justify-center">
                        {draft.kop.logoVariant === 'bayu_asih' ? (
                          <img
                            src="/assets/aistudio/Logo_Instalasi_Farmasi_Rumah_Sakit__1__444cc1d3.png"
                            alt="Logo RSUD Bayu Asih"
                            className="w-16 h-16 object-contain"
                          />
                        ) : (
                          <PurwakartaCrestSvg className="w-16 h-16" />
                        )}
                      </div>
                    )}
                    <div className="flex-1 text-center leading-tight">
                      {draft.kop.instansiParent.trim() && (
                        <p className="text-[13px] sm:text-[15px] font-bold tracking-wide uppercase">
                          {draft.kop.instansiParent}
                        </p>
                      )}
                      {draft.kop.instansiName.trim() && (
                        <p className="text-[15px] sm:text-[19px] font-bold tracking-tight uppercase">
                          {draft.kop.instansiName}
                        </p>
                      )}
                      {draft.kop.unitName.trim() && (
                        <p className="text-[12px] sm:text-[14px] font-bold uppercase tracking-wide">
                          {draft.kop.unitName}
                        </p>
                      )}
                      {draft.kop.address.trim() && (
                        <p className="text-[10.5px] sm:text-[11.5px] mt-0.5">{draft.kop.address}</p>
                      )}
                      {draft.kop.contactLine.trim() && (
                        <p className="text-[10.5px] sm:text-[11.5px]">{draft.kop.contactLine}</p>
                      )}
                      {draft.kop.websiteLine.trim() && (
                        <p className="text-[10.5px] sm:text-[11.5px]">{draft.kop.websiteLine}</p>
                      )}
                    </div>
                  </div>
                  <div className="absolute left-0 right-0 -bottom-[6px] h-[1px] bg-slate-950" />
                </header>
              )}

              {/* TANGGAL SURAT (RIGHT) */}
              <div className="flex justify-end mb-3">
                <input
                  type="text"
                  aria-label="Tempat dan tanggal surat"
                  value={draft.tempatTanggal}
                  onChange={(e) => updateDraftFields({ tempatTanggal: e.target.value })}
                  placeholder="Purwakarta, 19 November 2026"
                  className="text-right text-[14px] bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none px-1 py-0.5 min-w-[220px]"
                />
              </div>

              {/* BLOK KEPALA SURAT (NOMOR, SIFAT, LAMPIRAN, HAL) */}
              <div
                className={`space-y-0.5 mb-5 ${
                  draft.fontSizePt === 11 ? 'text-[13.5px]' : 'text-[14.5px]'
                }`}
              >
                <div className="grid grid-cols-[88px_14px_1fr] items-baseline">
                  <span>Nomor</span>
                  <span>:</span>
                  <input
                    type="text"
                    aria-label="Nomor surat"
                    value={draft.nomor}
                    onChange={(e) => updateDraftFields({ nomor: e.target.value })}
                    placeholder="800.2.1/..../Farmasi/2026"
                    className="w-full max-w-[380px] bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none px-1"
                  />
                </div>
                <div className="grid grid-cols-[88px_14px_1fr] items-baseline">
                  <span>Sifat</span>
                  <span>:</span>
                  <input
                    type="text"
                    aria-label="Sifat surat"
                    value={draft.sifat}
                    onChange={(e) => updateDraftFields({ sifat: e.target.value })}
                    placeholder="Segera / Penting / Biasa"
                    className="w-full max-w-[280px] bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none px-1"
                  />
                </div>
                <div className="grid grid-cols-[88px_14px_1fr] items-baseline">
                  <span>Lampiran</span>
                  <span>:</span>
                  <input
                    type="text"
                    aria-label="Lampiran surat"
                    value={draft.lampiran}
                    onChange={(e) => updateDraftFields({ lampiran: e.target.value })}
                    placeholder="Satu Berkas / -"
                    className="w-full max-w-[280px] bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none px-1"
                  />
                </div>
                <div className="grid grid-cols-[88px_14px_1fr] items-start">
                  <span>Hal</span>
                  <span>:</span>
                  <textarea
                    rows={Math.max(1, draft.hal.split('\n').length)}
                    aria-label="Perihal surat"
                    value={draft.hal}
                    onChange={(e) => updateDraftFields({ hal: e.target.value })}
                    placeholder="Undangan Rapat / Pemanggilan Peserta..."
                    className="w-full max-w-[440px] font-bold resize-none bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none px-1 leading-snug"
                  />
                </div>
              </div>

              {/* KEPADA YTH */}
              <div
                className={`mb-5 leading-snug ${
                  draft.fontSizePt === 11 ? 'text-[13.5px]' : 'text-[14.5px]'
                }`}
              >
                <textarea
                  rows={Math.max(1, draft.kepadaYth.split('\n').length)}
                  aria-label="Tujuan surat (Yth)"
                  value={draft.kepadaYth}
                  onChange={(e) => updateDraftFields({ kepadaYth: e.target.value })}
                  placeholder="Yth. Daftar Terlampir"
                  className="w-full max-w-[420px] resize-none bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none px-1"
                />
                <div className="px-1">di</div>
                <input
                  type="text"
                  aria-label="Kota tujuan"
                  value={draft.kepadaDi}
                  onChange={(e) => updateDraftFields({ kepadaDi: e.target.value })}
                  placeholder="Purwakarta"
                  className="w-full max-w-[260px] bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none px-1"
                />
              </div>

              {/* MS WORD RICH BODY EDITOR */}
              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                onInput={handleBodyInput}
                onBlur={handleBodyBlur}
                className={`notulen-word-body min-h-[210px] rounded px-1 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400/60 leading-relaxed ${
                  draft.fontSizePt === 11 ? 'text-[13.5px]' : 'text-[14.5px]'
                }`}
              />

              {/* PENUTUP */}
              <div className="mt-3 mb-6">
                <textarea
                  rows={2}
                  aria-label="Kalimat penutup"
                  value={draft.closingText}
                  onChange={(e) => updateDraftFields({ closingText: e.target.value })}
                  className={`w-full resize-none bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-500 focus:outline-none px-1 indent-6 leading-relaxed ${
                    draft.fontSizePt === 11 ? 'text-[13.5px]' : 'text-[14.5px]'
                  }`}
                />
              </div>

              {/* BLOK TANDA TANGAN (RIGHT) */}
              <div
                className={`grid grid-cols-12 mb-6 ${
                  draft.fontSizePt === 11 ? 'text-[13.5px]' : 'text-[14.5px]'
                }`}
              >
                <div className="col-span-5" />
                <div className="col-span-7 space-y-1">
                  <textarea
                    rows={Math.max(2, draft.signerTitle.split('\n').length)}
                    aria-label="Jabatan penandatangan"
                    value={draft.signerTitle}
                    onChange={(e) => updateDraftFields({ signerTitle: e.target.value })}
                    className="w-full resize-none bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none px-1 leading-snug"
                  />
                  <div className="h-14 flex items-end px-1">
                    <span className="print:hidden text-[11px] font-sans italic text-slate-400">
                      (Ruang tanda tangan / stempel)
                    </span>
                  </div>
                  <input
                    type="text"
                    aria-label="Nama penandatangan"
                    value={draft.signerName}
                    onChange={(e) => updateDraftFields({ signerName: e.target.value })}
                    className="w-full font-bold underline bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none px-1"
                  />
                  <input
                    type="text"
                    aria-label="NIP atau pangkat penandatangan"
                    value={draft.signerNip}
                    onChange={(e) => updateDraftFields({ signerNip: e.target.value })}
                    className="w-full text-[13px] bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none px-1"
                  />
                </div>
              </div>

              {/* TEMBUSAN (BOTTOM LEFT) */}
              <div className="text-[12.5px] space-y-1 mb-5">
                {(draft.tembusan.length > 0 || !activeSavedLetter) && (
                  <p className="font-normal">Tembusan:</p>
                )}
                {draft.tembusan.map((t, idx) => (
                  <div key={`${idx}_${t}`} className="flex items-center gap-2 pl-2 group">
                    <span className="tabular-nums">{idx + 1}.</span>
                    <input
                      type="text"
                      value={t}
                      onChange={(e) => {
                        const next = [...draft.tembusan];
                        next[idx] = e.target.value;
                        updateDraftFields({ tembusan: next });
                      }}
                      className="flex-1 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateDraftFields({
                          tembusan: draft.tembusan.filter((_, i) => i !== idx),
                        })
                      }
                      className="print:hidden opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Hapus tembusan"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <div className="print:hidden flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newTembusanInput}
                    onChange={(e) => setNewTembusanInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newTembusanInput.trim()) {
                        e.preventDefault();
                        updateDraftFields({
                          tembusan: [...draft.tembusan, newTembusanInput.trim()],
                        });
                        setNewTembusanInput('');
                      }
                    }}
                    placeholder="+ Tambah tembusan (contoh: Direktur RSUD Bayu Asih)"
                    className="flex-1 max-w-sm h-7 px-2 text-xs font-sans rounded border border-dashed border-slate-300 bg-slate-50 text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                  {newTembusanInput.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        updateDraftFields({
                          tembusan: [...draft.tembusan, newTembusanInput.trim()],
                        });
                        setNewTembusanInput('');
                      }}
                      className="h-7 px-2.5 rounded bg-slate-900 text-white text-[11px] font-sans font-semibold cursor-pointer"
                    >
                      Tambah
                    </button>
                  )}
                </div>
              </div>

              {/* FOOTER NOTE */}
              <footer className="pt-2 border-t border-slate-400">
                <input
                  type="text"
                  aria-label="Catatan kaki surat"
                  value={draft.footerNote}
                  onChange={(e) => updateDraftFields({ footerNote: e.target.value })}
                  placeholder="Catatan kaki halaman..."
                  className="w-full text-center text-[10.5px] italic text-slate-600 bg-transparent focus:outline-none"
                />
              </footer>
            </article>

            {/* PAGE 2 (OPSIONAL): LAMPIRAN I - TABEL JADWAL KEGIATAN */}
            {draft.includeScheduleAttachment && (
              <article
                className="notulen-a4-page mx-auto w-full max-w-[794px] bg-white text-slate-950 border border-slate-300 dark:border-slate-700 shadow-sm px-6 sm:px-[76px] py-9 sm:py-11"
                style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
              >
                <div className="text-[12.5px] space-y-0.5 mb-5">
                  <div className="grid grid-cols-[88px_12px_1fr]">
                    <span>Lampiran I</span>
                    <span>:</span>
                    <span>{draft.hal.replace(/\n+/g, ' ')}</span>
                  </div>
                  <div className="grid grid-cols-[88px_12px_1fr]">
                    <span>Nomor</span>
                    <span>:</span>
                    <span>{draft.nomor || '-'}</span>
                  </div>
                  <div className="grid grid-cols-[88px_12px_1fr]">
                    <span>Tanggal</span>
                    <span>:</span>
                    <span>{draft.tempatTanggal.replace(/^Purwakarta,\s*/i, '') || '-'}</span>
                  </div>
                </div>

                <textarea
                  rows={2}
                  aria-label="Judul lampiran jadwal"
                  value={draft.scheduleAttachmentTitle}
                  onChange={(e) => updateDraftFields({ scheduleAttachmentTitle: e.target.value })}
                  className="w-full text-center font-bold uppercase text-[14px] resize-none bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none mb-4"
                />

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-slate-800 text-[12px]">
                    <thead>
                      <tr className="bg-slate-200 text-slate-950 font-bold text-center">
                        <th className="border border-slate-800 px-2 py-2 w-10">No</th>
                        <th className="border border-slate-800 px-2 py-2 w-32">Hari / Tanggal</th>
                        <th className="border border-slate-800 px-2 py-2 w-28">Waktu</th>
                        <th className="border border-slate-800 px-2 py-2">Kegiatan / Materi</th>
                        <th className="border border-slate-800 px-2 py-2 w-32">Pemateri / PIC</th>
                        <th className="border border-slate-800 px-2 py-2 w-36">Keterangan</th>
                        <th className="print:hidden border border-slate-800 px-1.5 py-2 w-10" />
                      </tr>
                    </thead>
                    <tbody>
                      {draft.scheduleRows.map((row, idx) => (
                        <tr key={row.id}>
                          <td className="border border-slate-800 px-2 py-1.5 text-center tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-800 p-1">
                            <input
                              type="text"
                              value={row.hariTanggal}
                              onChange={(e) =>
                                handleUpdateScheduleRow(row.id, 'hariTanggal', e.target.value)
                              }
                              className="w-full bg-transparent px-1 py-0.5 focus:outline-none focus:bg-blue-50"
                            />
                          </td>
                          <td className="border border-slate-800 p-1">
                            <input
                              type="text"
                              value={row.waktu}
                              onChange={(e) =>
                                handleUpdateScheduleRow(row.id, 'waktu', e.target.value)
                              }
                              className="w-full text-center bg-transparent px-1 py-0.5 focus:outline-none focus:bg-blue-50"
                            />
                          </td>
                          <td className="border border-slate-800 p-1">
                            <input
                              type="text"
                              value={row.kegiatan}
                              onChange={(e) =>
                                handleUpdateScheduleRow(row.id, 'kegiatan', e.target.value)
                              }
                              className="w-full bg-transparent px-1 py-0.5 focus:outline-none focus:bg-blue-50"
                            />
                          </td>
                          <td className="border border-slate-800 p-1">
                            <input
                              type="text"
                              value={row.pemateri}
                              onChange={(e) =>
                                handleUpdateScheduleRow(row.id, 'pemateri', e.target.value)
                              }
                              className="w-full bg-transparent px-1 py-0.5 focus:outline-none focus:bg-blue-50"
                            />
                          </td>
                          <td className="border border-slate-800 p-1">
                            <input
                              type="text"
                              value={row.keterangan}
                              onChange={(e) =>
                                handleUpdateScheduleRow(row.id, 'keterangan', e.target.value)
                              }
                              className="w-full bg-transparent px-1 py-0.5 focus:outline-none focus:bg-blue-50"
                            />
                          </td>
                          <td className="print:hidden border border-slate-800 px-1 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveScheduleRow(row.id)}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                              aria-label="Hapus baris jadwal"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="print:hidden mt-2.5 flex justify-start">
                  <button
                    type="button"
                    onClick={handleAddScheduleRow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-sans font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Baris Jadwal</span>
                  </button>
                </div>

                <div className="mt-4 text-[12px]">
                  <p className="font-bold">Keterangan:</p>
                  <textarea
                    rows={2}
                    value={draft.scheduleAttachmentNote}
                    onChange={(e) => updateDraftFields({ scheduleAttachmentNote: e.target.value })}
                    placeholder="Tambahkan catatan pelaksanaan..."
                    className="w-full resize-none bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none mt-0.5"
                  />
                </div>
              </article>
            )}

            {/* PAGE 3 (OPSIONAL): LAMPIRAN II - DAFTAR PESERTA / UNDANGAN */}
            {draft.includeParticipantsAttachment && (
              <article
                className="notulen-a4-page mx-auto w-full max-w-[794px] bg-white text-slate-950 border border-slate-300 dark:border-slate-700 shadow-sm px-6 sm:px-[76px] py-9 sm:py-11"
                style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
              >
                <div className="text-[12.5px] space-y-0.5 mb-5">
                  <div className="grid grid-cols-[88px_12px_1fr]">
                    <span>{draft.includeScheduleAttachment ? 'Lampiran II' : 'Lampiran I'}</span>
                    <span>:</span>
                    <span>{draft.hal.replace(/\n+/g, ' ')}</span>
                  </div>
                  <div className="grid grid-cols-[88px_12px_1fr]">
                    <span>Nomor</span>
                    <span>:</span>
                    <span>{draft.nomor || '-'}</span>
                  </div>
                  <div className="grid grid-cols-[88px_12px_1fr]">
                    <span>Tanggal</span>
                    <span>:</span>
                    <span>{draft.tempatTanggal.replace(/^Purwakarta,\s*/i, '') || '-'}</span>
                  </div>
                </div>

                <textarea
                  rows={2}
                  aria-label="Judul lampiran daftar peserta"
                  value={draft.participantsAttachmentTitle}
                  onChange={(e) =>
                    updateDraftFields({ participantsAttachmentTitle: e.target.value })
                  }
                  className="w-full text-center font-bold uppercase text-[14px] resize-none bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none mb-3"
                />

                <div className="text-[12.5px] space-y-0.5 mb-3">
                  <input
                    type="text"
                    value={draft.participantsGroupLabel}
                    onChange={(e) => updateDraftFields({ participantsGroupLabel: e.target.value })}
                    placeholder="Kelompok / Kelas 1"
                    className="w-full font-bold bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={draft.participantsGroupDates}
                    onChange={(e) => updateDraftFields({ participantsGroupDates: e.target.value })}
                    placeholder="Tanggal Penyelenggaraan : ..."
                    className="w-full bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={draft.participantsGroupLink}
                    onChange={(e) => updateDraftFields({ participantsGroupLink: e.target.value })}
                    placeholder="Tautan / Link WA Grup (opsional)"
                    className="w-full text-blue-700 underline bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-slate-800 text-[12.5px]">
                    <thead>
                      <tr className="bg-slate-200 text-slate-950 font-bold text-center">
                        <th className="border border-slate-800 px-2 py-2 w-12">No</th>
                        <th className="border border-slate-800 px-2 py-2">Nama Lengkap</th>
                        <th className="border border-slate-800 px-2 py-2 w-44">NIP</th>
                        <th className="border border-slate-800 px-2 py-2 w-56">Unit Kerja</th>
                        <th className="print:hidden border border-slate-800 px-1.5 py-2 w-10" />
                      </tr>
                    </thead>
                    <tbody>
                      {draft.participantsRows.map((row, idx) => (
                        <tr key={row.id}>
                          <td className="border border-slate-800 px-2 py-1.5 text-center tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-800 p-1">
                            <input
                              type="text"
                              value={row.namaLengkap}
                              onChange={(e) =>
                                handleUpdateParticipantRow(row.id, 'namaLengkap', e.target.value)
                              }
                              className="w-full bg-transparent px-1 py-0.5 focus:outline-none focus:bg-blue-50"
                            />
                          </td>
                          <td className="border border-slate-800 p-1">
                            <input
                              type="text"
                              value={row.nip}
                              onChange={(e) =>
                                handleUpdateParticipantRow(row.id, 'nip', e.target.value)
                              }
                              className="w-full text-center font-mono text-[11.5px] bg-transparent px-1 py-0.5 focus:outline-none focus:bg-blue-50 tabular-nums"
                            />
                          </td>
                          <td className="border border-slate-800 p-1">
                            <input
                              type="text"
                              value={row.unitKerja}
                              onChange={(e) =>
                                handleUpdateParticipantRow(row.id, 'unitKerja', e.target.value)
                              }
                              className="w-full text-center bg-transparent px-1 py-0.5 focus:outline-none focus:bg-blue-50"
                            />
                          </td>
                          <td className="print:hidden border border-slate-800 px-1 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveParticipantRow(row.id)}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                              aria-label="Hapus baris peserta"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Quick Add Employee / Row Controls (Hidden on Print) */}
                <div className="print:hidden mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddParticipantRow('')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-sans font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Baris Kosong</span>
                  </button>

                  {masterEmployeeNames.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label="Pilih pegawai instalasi farmasi"
                        value={quickPickEmployee}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val) {
                            handleAddParticipantRow(val);
                            setQuickPickEmployee('');
                          }
                        }}
                        className="h-8 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-sans text-slate-800"
                      >
                        <option value="">+ Tambah dari Daftar Pegawai Farmasi...</option>
                        {masterEmployeeNames.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                      <Users className="w-4 h-4 text-slate-400" />
                    </div>
                  )}
                </div>
              </article>
            )}
          </div>
        </div>
      </div>
        </>
      )}

      {/* MODAL TAMBAH / EDIT SURAT MASUK & KELUAR */}
      {showRegisterModal && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingRegister
                  ? `Edit Surat ${regFolderType === 'masuk' ? 'Masuk' : 'Keluar'}`
                  : `Tambah ke Folder Surat ${regFolderType === 'masuk' ? 'Masuk' : 'Keluar'}`}
              </h3>
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRegisterModal} className="p-5 space-y-3.5 max-h-[82vh] overflow-y-auto">
              {!editingRegister && regFolderType === 'keluar' && letters.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Salin Cepat dari Naskah Penyusun Surat (Opsional)
                  </label>
                  <select
                    value={regLinkedLetterId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setRegLinkedLetterId(id);
                      const matched = letters.find((l) => l.id === id);
                      if (matched) {
                        setRegTanggalSurat(parseTempatTanggalToIso(matched.tempatTanggal));
                        setRegNoSurat(matched.nomor || '');
                        setRegJudulSurat(matched.hal.replace(/\s+/g, ' ').trim());
                        setRegLampiran(matched.lampiran || '-');
                        const tujuan = [matched.kepadaYth, matched.kepadaDi]
                          .map((v) => v.replace(/\s+/g, ' ').trim())
                          .filter(Boolean)
                          .join(' — ');
                        if (tujuan) setRegKeterangan(`Tujuan: ${tujuan}`);
                      }
                    }}
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">-- Pilih surat yang sudah disusun --</option>
                    {letters.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nomor ? `${l.nomor} — ` : ''}
                        {l.hal.replace(/\s+/g, ' ').slice(0, 60)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Folder Surat
                  </label>
                  <select
                    value={regFolderType}
                    onChange={(e) => setRegFolderType(e.target.value as SuratFolderType)}
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    <option value="masuk">Folder Surat Masuk</option>
                    <option value="keluar">Folder Surat Keluar</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Tanggal Surat <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={regTanggalSurat}
                    onChange={(e) => setRegTanggalSurat(e.target.value)}
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    No Surat
                  </label>
                  <input
                    type="text"
                    value={regNoSurat}
                    onChange={(e) => setRegNoSurat(e.target.value)}
                    placeholder="Contoh: KS.04/064/IFRS/2026"
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Lampiran
                  </label>
                  <input
                    type="text"
                    value={regLampiran}
                    onChange={(e) => setRegLampiran(e.target.value)}
                    placeholder="Satu Berkas / 2 Lembar / -"
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Judul Surat <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={regJudulSurat}
                  onChange={(e) => setRegJudulSurat(e.target.value)}
                  placeholder="Perihal atau judul surat..."
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Keterangan
                </label>
                <textarea
                  rows={2}
                  value={regKeterangan}
                  onChange={(e) => setRegKeterangan(e.target.value)}
                  placeholder="Asal pengirim / tujuan surat, disposisi, atau catatan tambahan..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Unggah Berkas Scan / File Surat (PDF, Gambar, Word, Excel — Opsional)
                </label>
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-3 bg-slate-50/70 dark:bg-slate-950 space-y-2">
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-100">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{regFile ? 'Ganti File Pilihan' : 'Pilih File Surat'}</span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setRegFile(f);
                        if (f) setRegClearAttachment(false);
                        e.target.value = '';
                      }}
                    />
                  </label>

                  {regFile && (
                    <div className="flex items-center justify-between gap-2 text-xs text-blue-700 dark:text-blue-400">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Paperclip className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{regFile.name}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setRegFile(null)}
                        className="text-red-600 hover:underline cursor-pointer shrink-0"
                      >
                        Batal
                      </button>
                    </div>
                  )}

                  {!regFile && editingRegister?.attachment && !regClearAttachment && (
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Paperclip className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          Tersimpan: {editingRegister.attachment.originalName}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setRegClearAttachment(true)}
                        className="text-red-600 hover:underline cursor-pointer shrink-0"
                      >
                        Hapus File
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingRegister}
                  className="h-10 px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingRegister ? 'Menyimpan...' : 'Simpan Catatan Surat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PREVIEW FILE LAMPIRAN SURAT */}
      {previewAttachmentItem?.attachment && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="w-full max-w-4xl h-[85vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {previewAttachmentItem.attachment.originalName}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {previewAttachmentItem.noSurat ? `${previewAttachmentItem.noSurat} — ` : ''}
                  {previewAttachmentItem.judulSurat}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    downloadSuratAttachmentFile(
                      previewAttachmentItem.attachment!.fileName,
                      previewAttachmentItem.attachment!.originalName
                    )
                  }
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white px-3 text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewAttachmentItem(null)}
                  className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Tutup preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-auto p-4">
              {loadingPreview || !previewBlobUrl ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Memuat pratinjau dokumen...
                </p>
              ) : previewAttachmentItem.attachment.mimeType === 'application/pdf' ? (
                <iframe
                  src={previewBlobUrl}
                  title={previewAttachmentItem.attachment.originalName}
                  className="w-full h-full rounded-lg bg-white"
                />
              ) : previewAttachmentItem.attachment.mimeType.startsWith('image/') ? (
                <img
                  src={previewBlobUrl}
                  alt={previewAttachmentItem.attachment.originalName}
                  className="max-w-full max-h-full object-contain rounded-lg shadow"
                />
              ) : (
                <div className="text-center space-y-3 p-6">
                  <FileText className="w-12 h-12 text-slate-400 mx-auto" />
                  <p className="text-sm text-slate-700 dark:text-slate-200">
                    Pratinjau langsung tidak tersedia untuk format file ini.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      downloadSuratAttachmentFile(
                        previewAttachmentItem.attachment!.fileName,
                        previewAttachmentItem.attachment!.originalName
                      )
                    }
                    className="h-10 inline-flex items-center gap-2 rounded-xl bg-blue-700 text-white px-4 text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Unduh File</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
