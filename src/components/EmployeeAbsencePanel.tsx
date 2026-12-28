import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  CalendarX2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileSpreadsheet,
  FileText,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Table2,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  ABSENCE_REASONS,
  DEFAULT_MASTER_EMPLOYEE_NAMES,
  getDayNameId,
  getDefaultWorkScheduleForName,
  getMaternityLeaveForEmployeeDate,
  getMaternityLeavesForDate,
  isWeekendYmd,
  resolveWorkSchedule,
  type AbsenceReasonSlotValue,
  type EmployeeAbsenceReportItem,
  type EmployeeAbsenceSlotsPayload,
  type MasterEmployeeItem,
  type WorkScheduleType,
} from '../types/vault';
import {
  downloadEmployeeAbsenceExcelAll,
  downloadEmployeeAbsenceExcelSingle,
  downloadEmployeeAbsencePdfAll,
  downloadEmployeeAbsencePdfSingle,
  downloadEmployeeAbsenceRankingPdf,
  formatDateId,
} from '../lib/vaultApi';

interface EmployeeAbsencePanelProps {
  reports: EmployeeAbsenceReportItem[];
  isAdmin: boolean;
  employeeNames?: string[];
  masterEmployees?: MasterEmployeeItem[];
  onCreateReport: (
    payload: EmployeeAbsenceSlotsPayload & { allPresent?: boolean }
  ) => Promise<void>;
  onUpdateReport: (
    reportId: string,
    payload: EmployeeAbsenceSlotsPayload & { allPresent?: boolean }
  ) => Promise<void>;
  onDeleteReport: (report: EmployeeAbsenceReportItem) => Promise<void>;
  onCreateMasterEmployee?: (name: string, workSchedule?: WorkScheduleType) => Promise<void>;
  onUpdateMasterEmployeeSchedule?: (
    item: MasterEmployeeItem,
    nextSchedule: WorkScheduleType
  ) => Promise<void>;
  onDeleteMasterEmployee?: (item: MasterEmployeeItem) => Promise<void>;
  onSeedDefaultMasterEmployees?: () => Promise<void>;
}

interface SlotDraft {
  nama: string;
  alasan: AbsenceReasonSlotValue;
}

interface EmployeeRecapRow {
  no: number;
  name: string;
  isMaster: boolean;
  workSchedule: WorkScheduleType;
  hadirCount: number;
  liburCount: number;
  cutiMelahirkanCount: number;
  maternityRanges: string[];
  sakitCount: number;
  cutiCount: number;
  cutiAlasanPentingCount: number;
  tanpaKeteranganCount: number;
  totalAbsentCount: number;
  attendancePercent: number | null;
  details: Array<{ tanggal: string; alasan: AbsenceReasonSlotValue }>;
  dailyStatuses: Record<string, 'HADIR' | 'LIBUR' | AbsenceReasonSlotValue>;
}

interface AnnualMonthStats {
  monthIndex: number;
  ym: string;
  hadir: number;
  libur: number;
  cm: number;
  sakit: number;
  cuti: number;
  cap: number;
  tk: number;
  totalAbsent: number;
}

interface EmployeeAnnualRecapRow {
  no: number;
  name: string;
  isMaster: boolean;
  workSchedule: WorkScheduleType;
  months: AnnualMonthStats[];
  hadirCount: number;
  liburCount: number;
  cutiMelahirkanCount: number;
  maternityRanges: string[];
  sakitCount: number;
  cutiCount: number;
  cutiAlasanPentingCount: number;
  tanpaKeteranganCount: number;
  totalAbsentCount: number;
  attendancePercent: number | null;
  details: Array<{ tanggal: string; alasan: AbsenceReasonSlotValue }>;
}

type ViewTab = 'recap' | 'annual' | 'matrix' | 'ranking' | 'daily';
type RecapFilterMode = 'all' | 'absent' | 'perfect';
type AnnualCellMode = 'absent' | 'breakdown' | 'hadir';
type RankingLimitMode = 'top10' | 'all';

interface AbsenceRankingEntry {
  rank: number;
  name: string;
  count: number;
  totalAbsentCount: number;
  hadirCount: number;
  dates: string[];
}

const MONTH_SHORT_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const MONTH_FULL_LABELS = [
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

const EMPTY_SLOTS = (): SlotDraft[] =>
  Array.from({ length: 7 }, () => ({ nama: '', alasan: '' as AbsenceReasonSlotValue }));

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function currentYm(): string {
  return new Date().toISOString().slice(0, 7);
}

function currentYearStr(): string {
  return String(new Date().getFullYear());
}

function isYearPeriod(val: string): boolean {
  return /^YEAR:\d{4}$/.test(val.trim());
}

function formatDateLongId(ymd: string): string {
  if (!ymd) return '-';
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return ymd;
  try {
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(dt);
  } catch {
    return ymd;
  }
}

function formatMonthYearLabel(ym: string): string {
  if (!ym || ym === 'ALL') return 'Semua Bulan';
  if (isYearPeriod(ym)) return `Januari – Desember ${ym.slice(5)}`;
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split('-').map(Number);
  try {
    return new Intl.DateTimeFormat('id-ID', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(y, m - 1, 1));
  } catch {
    return ym;
  }
}

function reportToSlotArray(rep: EmployeeAbsenceSlotsPayload): SlotDraft[] {
  return [
    { nama: rep.pegawai1Nama || '', alasan: rep.pegawai1Alasan || '' },
    { nama: rep.pegawai2Nama || '', alasan: rep.pegawai2Alasan || '' },
    { nama: rep.pegawai3Nama || '', alasan: rep.pegawai3Alasan || '' },
    { nama: rep.pegawai4Nama || '', alasan: rep.pegawai4Alasan || '' },
    { nama: rep.pegawai5Nama || '', alasan: rep.pegawai5Alasan || '' },
    { nama: rep.pegawai6Nama || '', alasan: rep.pegawai6Alasan || '' },
    { nama: rep.pegawai7Nama || '', alasan: rep.pegawai7Alasan || '' },
  ];
}

function slotArrayToPayload(
  tanggal: string,
  slots: SlotDraft[]
): EmployeeAbsenceSlotsPayload {
  return {
    tanggal: tanggal.trim(),
    pegawai1Nama: (slots[0]?.nama || '').trim().slice(0, 100),
    pegawai1Alasan: slots[0]?.alasan || '',
    pegawai2Nama: (slots[1]?.nama || '').trim().slice(0, 100),
    pegawai2Alasan: slots[1]?.alasan || '',
    pegawai3Nama: (slots[2]?.nama || '').trim().slice(0, 100),
    pegawai3Alasan: slots[2]?.alasan || '',
    pegawai4Nama: (slots[3]?.nama || '').trim().slice(0, 100),
    pegawai4Alasan: slots[3]?.alasan || '',
    pegawai5Nama: (slots[4]?.nama || '').trim().slice(0, 100),
    pegawai5Alasan: slots[4]?.alasan || '',
    pegawai6Nama: (slots[5]?.nama || '').trim().slice(0, 100),
    pegawai6Alasan: slots[5]?.alasan || '',
    pegawai7Nama: (slots[6]?.nama || '').trim().slice(0, 100),
    pegawai7Alasan: slots[6]?.alasan || '',
  };
}

function validatePayload(
  tanggal: string,
  slots: SlotDraft[],
  allPresent: boolean
): string | null {
  if (!tanggal.trim()) {
    return '1. Tanggal wajib diisi.';
  }
  if (allPresent) {
    return null;
  }
  let filled = 0;
  for (let i = 0; i < 7; i += 1) {
    const nama = (slots[i]?.nama || '').trim();
    const alasan = slots[i]?.alasan || '';
    if (nama.length > 100) {
      return `2.${i + 1} Nama pegawai maksimal 100 karakter.`;
    }
    if (nama && !alasan) {
      return `2.${i + 1} Pilih alasan tidak hadir untuk "${nama}".`;
    }
    if (!nama && alasan) {
      return `2.${i + 1} Isi nama pegawai jika alasan sudah dipilih.`;
    }
    if (nama) filled += 1;
  }
  if (filled === 0) {
    return 'Minimal isi 1 nama pegawai yang tidak hadir (poin 2.1 – 2.7), atau centang opsi Semua Pegawai Hadir.';
  }
  return null;
}

function getReasonBadgeClass(alasan: AbsenceReasonSlotValue): string {
  switch (alasan) {
    case 'SAKIT':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70';
    case 'CUTI':
      return 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/70';
    case 'CUTI ALASAN PENTING':
      return 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800/70';
    case 'TANPA KETERANGAN':
      return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70';
    case 'CUTI MELAHIRKAN':
      return 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70';
    default:
      return 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function getMatrixCellPresentation(
  status: 'HADIR' | 'LIBUR' | AbsenceReasonSlotValue,
  isAdmin: boolean
): { short: string; label: string; cls: string } {
  switch (status) {
    case 'HADIR':
      return {
        short: 'H',
        label: 'Hadir',
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
      };
    case 'CUTI MELAHIRKAN':
      return {
        short: 'CM',
        label: 'Cuti Melahirkan (Dihitung Hadir)',
        cls: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70',
      };
    case 'SAKIT':
      return {
        short: 'S',
        label: 'Sakit',
        cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
      };
    case 'CUTI':
      return {
        short: 'C',
        label: 'Cuti',
        cls: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70',
      };
    case 'CUTI ALASAN PENTING':
      return {
        short: 'CAP',
        label: 'Cuti Alasan Penting',
        cls: 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/70',
      };
    case 'TANPA KETERANGAN':
      return {
        short: 'TK',
        label: 'Tanpa Keterangan',
        cls: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
      };
    case 'LIBUR':
      return isAdmin
        ? {
            short: 'L',
            label: 'Libur (Sabtu/Minggu)',
            cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
          }
        : {
            short: '–',
            label: '-',
            cls: 'border-transparent bg-transparent text-slate-300 dark:text-slate-600',
          };
    default:
      return {
        short: '–',
        label: '-',
        cls: 'border-transparent bg-transparent text-slate-400',
      };
  }
}

function formatShortColumnDate(ymd: string): { dayNum: string; monthShort: string; dayShort: string } {
  const parts = ymd.trim().split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n))) {
    return { dayNum: ymd, monthShort: '', dayShort: '' };
  }
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  return {
    dayNum: String(d).padStart(2, '0'),
    monthShort: monthNames[dt.getMonth()] || '',
    dayShort: dayNames[dt.getDay()] || '',
  };
}

interface EmployeeNameComboboxProps {
  id: string;
  value: string;
  options: string[];
  placeholder: string;
  onChange: (nextValue: string) => void;
  compact?: boolean;
}

const EmployeeNameCombobox: React.FC<EmployeeNameComboboxProps> = ({
  id,
  value,
  options,
  placeholder,
  onChange,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const filteredOptions = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return options;
    const prefixMatches: string[] = [];
    const substringMatches: string[] = [];
    for (const opt of options) {
      const lower = opt.toLowerCase();
      if (lower.startsWith(q)) {
        prefixMatches.push(opt);
      } else if (lower.includes(q)) {
        substringMatches.push(opt);
      }
    }
    return [...prefixMatches, ...substringMatches];
  }, [options, value]);

  useEffect(() => {
    setHighlightedIndex(filteredOptions.length > 0 ? 0 : -1);
  }, [value, filteredOptions.length]);

  useEffect(() => {
    if (!open || highlightedIndex < 0 || !listRef.current) return;
    const activeEl = listRef.current.children[highlightedIndex] as HTMLElement | undefined;
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex, open]);

  useEffect(() => {
    const handleOutside = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const selectOption = (opt: string) => {
    onChange(opt);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (filteredOptions.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredOptions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (filteredOptions.length > 0) {
        setHighlightedIndex((prev) =>
          prev <= 0 ? filteredOptions.length - 1 : prev - 1
        );
      }
    } else if (
      e.key === 'Enter' &&
      open &&
      highlightedIndex >= 0 &&
      filteredOptions[highlightedIndex]
    ) {
      e.preventDefault();
      selectOption(filteredOptions[highlightedIndex]);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={`${id}-listbox`}
          autoComplete="off"
          maxLength={100}
          value={value}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full ${
            compact ? 'min-h-[40px]' : 'min-h-[42px]'
          } rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-16 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600`}
        />
        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Hapus nama"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange('');
                setOpen(true);
              }}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Tampilkan daftar master pegawai"
            onMouseDown={(e) => {
              e.preventDefault();
              setOpen((prev) => !prev);
            }}
            className="p-1.5 rounded-md text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute left-0 right-0 mt-1 z-50 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
          <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>Master Data Pegawai</span>
            <span className="font-mono tabular-nums">
              {filteredOptions.length} / {options.length}
            </span>
          </div>

          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">
              Tidak ditemukan di master data. Nama yang diketik tetap bisa digunakan.
            </div>
          ) : (
            <ul
              ref={listRef}
              id={`${id}-listbox`}
              role="listbox"
              className="max-h-56 overflow-y-auto divide-y divide-slate-100/70 dark:divide-slate-800/70"
            >
              {filteredOptions.map((opt, index) => {
                const isHighlighted = index === highlightedIndex;
                const isSelected = value.trim().toLowerCase() === opt.toLowerCase();
                return (
                  <li
                    key={opt}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectOption(opt);
                    }}
                    className={`px-3 py-2 text-xs sm:text-sm cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                      isHighlighted
                        ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-800 dark:text-blue-200'
                        : 'text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

export const EmployeeAbsencePanel: React.FC<EmployeeAbsencePanelProps> = ({
  reports,
  isAdmin,
  employeeNames = [],
  masterEmployees = [],
  onCreateReport,
  onUpdateReport,
  onDeleteReport,
  onCreateMasterEmployee,
  onUpdateMasterEmployeeSchedule,
  onDeleteMasterEmployee,
  onSeedDefaultMasterEmployees,
}) => {
  // Create form state (Admin only)
  const [tanggal, setTanggal] = useState(todayYmd);
  const [allPresent, setAllPresent] = useState(false);
  const [slots, setSlots] = useState<SlotDraft[]>(EMPTY_SLOTS);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Master employee manager state (Admin only)
  const [showMasterDrawer, setShowMasterDrawer] = useState(false);
  const [masterSearch, setMasterSearch] = useState('');
  const [newMasterName, setNewMasterName] = useState('');
  const [newMasterSchedule, setNewMasterSchedule] = useState<WorkScheduleType>('ALL');
  const [masterBusy, setMasterBusy] = useState(false);
  const [updatingMasterId, setUpdatingMasterId] = useState<string | null>(null);
  const [deletingMasterId, setDeletingMasterId] = useState<string | null>(null);
  const [masterError, setMasterError] = useState<string | null>(null);

  // Period filter & view state
  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => `YEAR:${currentYearStr()}`
  );
  const [viewTab, setViewTab] = useState<ViewTab>('annual');
  const [recapFilterMode, setRecapFilterMode] = useState<RecapFilterMode>('all');
  const [annualCellMode, setAnnualCellMode] = useState<AnnualCellMode>('absent');
  const [rankingLimitMode, setRankingLimitMode] = useState<RankingLimitMode>('top10');
  const [expandedRankingKey, setExpandedRankingKey] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [exportingAll, setExportingAll] = useState(false);
  const [exportingSingleId, setExportingSingleId] = useState<string | null>(null);
  const [exportingPdfAll, setExportingPdfAll] = useState(false);
  const [exportingPdfSingleId, setExportingPdfSingleId] = useState<string | null>(null);
  const [exportingRankingPdf, setExportingRankingPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Edit modal state (Admin only)
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [editTanggal, setEditTanggal] = useState('');
  const [editAllPresent, setEditAllPresent] = useState(false);
  const [editSlots, setEditSlots] = useState<SlotDraft[]>(EMPTY_SLOTS);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Inline delete confirmation (Admin only)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Available months & years extracted from reports + current period
  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentYm()]);
    reports.forEach((r) => {
      const ym = (r.tanggal || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) set.add(ym);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [reports]);

  const availableYears = useMemo(() => {
    const set = new Set<string>([currentYearStr()]);
    reports.forEach((r) => {
      const y = (r.tanggal || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) set.add(y);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [reports]);

  const activeYear = useMemo(() => {
    if (isYearPeriod(selectedMonth)) return selectedMonth.slice(5);
    if (/^\d{4}-\d{2}$/.test(selectedMonth)) return selectedMonth.slice(0, 4);
    return availableYears[0] || currentYearStr();
  }, [selectedMonth, availableYears]);

  // Master employee canonical list (fallback to 56 PDF names if store is still empty)
  const canonicalMasterList = useMemo(() => {
    if (masterEmployees.length > 0) {
      return [...masterEmployees]
        .map((m) => ({
          ...m,
          workSchedule: resolveWorkSchedule(m.workSchedule, m.name),
        }))
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'id'));
    }
    return DEFAULT_MASTER_EMPLOYEE_NAMES.map((name, i) => ({
      id: `mst_default_${i + 1}`,
      name,
      order: i + 1,
      workSchedule: getDefaultWorkScheduleForName(name),
      createdByUid: 'system',
      createdAt: '',
      updatedAt: '',
    }));
  }, [masterEmployees]);

  // Autocomplete options preserving Master Data order first
  const autocompleteNames = useMemo(() => {
    const result: string[] = [];
    const seen = new Set<string>();
    const addUnique = (raw: string) => {
      const clean = raw.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      result.push(clean);
    };
    canonicalMasterList.forEach((m) => addUnique(m.name));
    employeeNames.forEach((n) => addUnique(n));
    return result;
  }, [canonicalMasterList, employeeNames]);

  const filteredMasterList = useMemo(() => {
    const sorted = [...masterEmployees].sort(
      (a, b) => a.order - b.order || a.name.localeCompare(b.name, 'id')
    );
    const q = masterSearch.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((item) => item.name.toLowerCase().includes(q));
  }, [masterEmployees, masterSearch]);

  // Reports filtered by selected period (month, full year, or all; sorted newest date first)
  const monthReports = useMemo(() => {
    const sorted = [...reports].sort(
      (a, b) =>
        b.tanggal.localeCompare(a.tanggal) ||
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    if (!selectedMonth || selectedMonth === 'ALL') return sorted;
    if (isYearPeriod(selectedMonth)) {
      const yearPrefix = `${selectedMonth.slice(5)}-`;
      return sorted.filter((rep) => (rep.tanggal || '').startsWith(yearPrefix));
    }
    return sorted.filter((rep) => (rep.tanggal || '').startsWith(selectedMonth));
  }, [reports, selectedMonth]);

  // Core Attendance Recapitulation per employee across recorded dates in selected period
  const periodRecap = useMemo(() => {
    const absentByDate = new Map<
      string,
      Map<string, { displayName: string; alasan: AbsenceReasonSlotValue }>
    >();

    for (const rep of monthReports) {
      const dt = (rep.tanggal || '').trim();
      if (!dt) continue;
      let dateMap = absentByDate.get(dt);
      if (!dateMap) {
        dateMap = new Map();
        absentByDate.set(dt, dateMap);
      }
      for (const slot of reportToSlotArray(rep)) {
        const cleanName = slot.nama.trim();
        if (!cleanName || !slot.alasan) continue;
        dateMap.set(cleanName.toLowerCase(), {
          displayName: cleanName,
          alasan: slot.alasan,
        });
      }
    }

    const recordedDates = Array.from(absentByDate.keys()).sort((a, b) => a.localeCompare(b));
    const recordedDaysCount = recordedDates.length;

    const roster: Array<{
      key: string;
      name: string;
      isMaster: boolean;
      workSchedule: WorkScheduleType;
    }> = [];
    const seenKeys = new Set<string>();
    for (const m of canonicalMasterList) {
      const clean = m.name.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      roster.push({
        key,
        name: clean,
        isMaster: true,
        workSchedule: resolveWorkSchedule(m.workSchedule, clean),
      });
    }
    for (const dateMap of absentByDate.values()) {
      for (const [key, entry] of dateMap.entries()) {
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        roster.push({
          key,
          name: entry.displayName,
          isMaster: false,
          workSchedule: getDefaultWorkScheduleForName(entry.displayName),
        });
      }
    }

    const rows: EmployeeRecapRow[] = roster.map((person, idx) => {
      let hadirCount = 0;
      let liburCount = 0;
      let cutiMelahirkanCount = 0;
      const maternityRangeSet = new Set<string>();
      let sakitCount = 0;
      let cutiCount = 0;
      let cutiAlasanPentingCount = 0;
      let tanpaKeteranganCount = 0;
      const details: Array<{ tanggal: string; alasan: AbsenceReasonSlotValue }> = [];
      const dailyStatuses: Record<string, 'HADIR' | 'LIBUR' | AbsenceReasonSlotValue> = {};

      for (const dt of recordedDates) {
        const absentEntry = absentByDate.get(dt)?.get(person.key);
        const matPeriod = getMaternityLeaveForEmployeeDate(person.name, dt);
        if (matPeriod) {
          maternityRangeSet.add(matPeriod.label);
        }

        if (absentEntry?.alasan === 'CUTI MELAHIRKAN' || (!absentEntry && matPeriod)) {
          if (person.workSchedule === 'MON_FRI' && isWeekendYmd(dt)) {
            liburCount += 1;
            dailyStatuses[dt] = 'LIBUR';
          } else {
            hadirCount += 1;
            cutiMelahirkanCount += 1;
            dailyStatuses[dt] = 'CUTI MELAHIRKAN';
          }
        } else if (absentEntry) {
          if (absentEntry.alasan === 'SAKIT') sakitCount += 1;
          else if (absentEntry.alasan === 'CUTI') cutiCount += 1;
          else if (absentEntry.alasan === 'CUTI ALASAN PENTING') cutiAlasanPentingCount += 1;
          else if (absentEntry.alasan === 'TANPA KETERANGAN') tanpaKeteranganCount += 1;
          details.push({ tanggal: dt, alasan: absentEntry.alasan });
          dailyStatuses[dt] = absentEntry.alasan;
        } else if (person.workSchedule === 'MON_FRI' && isWeekendYmd(dt)) {
          liburCount += 1;
          dailyStatuses[dt] = 'LIBUR';
        } else {
          hadirCount += 1;
          dailyStatuses[dt] = 'HADIR';
        }
      }

      const totalAbsentCount =
        sakitCount + cutiCount + cutiAlasanPentingCount + tanpaKeteranganCount;
      const applicableDays = hadirCount + totalAbsentCount;
      const attendancePercent =
        applicableDays > 0
          ? Math.round((hadirCount / applicableDays) * 1000) / 10
          : null;

      return {
        no: idx + 1,
        name: person.name,
        isMaster: person.isMaster,
        workSchedule: person.workSchedule,
        hadirCount,
        liburCount,
        cutiMelahirkanCount,
        maternityRanges: Array.from(maternityRangeSet),
        sakitCount,
        cutiCount,
        cutiAlasanPentingCount,
        tanpaKeteranganCount,
        totalAbsentCount,
        attendancePercent,
        details,
        dailyStatuses,
      };
    });

    const totals = rows.reduce(
      (acc, r) => ({
        hadir: acc.hadir + r.hadirCount,
        libur: acc.libur + r.liburCount,
        sakit: acc.sakit + r.sakitCount,
        cuti: acc.cuti + r.cutiCount,
        cap: acc.cap + r.cutiAlasanPentingCount,
        tk: acc.tk + r.tanpaKeteranganCount,
        absentEmployees: acc.absentEmployees + (r.totalAbsentCount > 0 ? 1 : 0),
        perfectEmployees: acc.perfectEmployees + (r.totalAbsentCount === 0 ? 1 : 0),
      }),
      { hadir: 0, libur: 0, sakit: 0, cuti: 0, cap: 0, tk: 0, absentEmployees: 0, perfectEmployees: 0 }
    );

    const monFriCount = canonicalMasterList.filter(
      (m) => resolveWorkSchedule(m.workSchedule, m.name) === 'MON_FRI'
    ).length;

    return {
      recordedDates,
      recordedDaysCount,
      masterCount: canonicalMasterList.length,
      monFriCount,
      rows,
      totals,
    };
  }, [monthReports, canonicalMasterList]);

  const filteredRecapRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodRecap.rows.filter((row) => {
      if (recapFilterMode === 'absent' && row.totalAbsentCount === 0) return false;
      if (recapFilterMode === 'perfect' && row.totalAbsentCount > 0) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        (row.cutiMelahirkanCount > 0 && 'cuti melahirkan'.includes(q)) ||
        row.details.some(
          (d) =>
            d.alasan.toLowerCase().includes(q) ||
            d.tanggal.toLowerCase().includes(q) ||
            formatDateLongId(d.tanggal).toLowerCase().includes(q)
        )
      );
    });
  }, [periodRecap.rows, recapFilterMode, searchQuery]);

  // Full-Year Recapitulation (Januari – Desember for activeYear)
  const annualRecap = useMemo(() => {
    const yearPrefix = `${activeYear}-`;
    const absentByDate = new Map<
      string,
      Map<string, { displayName: string; alasan: AbsenceReasonSlotValue }>
    >();

    for (const rep of reports) {
      const dt = (rep.tanggal || '').trim();
      if (!dt.startsWith(yearPrefix)) continue;
      let dateMap = absentByDate.get(dt);
      if (!dateMap) {
        dateMap = new Map();
        absentByDate.set(dt, dateMap);
      }
      for (const slot of reportToSlotArray(rep)) {
        const cleanName = slot.nama.trim();
        if (!cleanName || !slot.alasan) continue;
        dateMap.set(cleanName.toLowerCase(), {
          displayName: cleanName,
          alasan: slot.alasan,
        });
      }
    }

    const recordedDates = Array.from(absentByDate.keys()).sort((a, b) => a.localeCompare(b));
    const datesByMonth: string[][] = Array.from({ length: 12 }, () => []);
    for (const dt of recordedDates) {
      const mNum = Number(dt.slice(5, 7));
      if (Number.isInteger(mNum) && mNum >= 1 && mNum <= 12) {
        datesByMonth[mNum - 1].push(dt);
      }
    }
    const monthRecordedCounts = datesByMonth.map((arr) => arr.length);
    const recordedMonthsCount = monthRecordedCounts.filter((c) => c > 0).length;

    const roster: Array<{
      key: string;
      name: string;
      isMaster: boolean;
      workSchedule: WorkScheduleType;
    }> = [];
    const seenKeys = new Set<string>();
    for (const m of canonicalMasterList) {
      const clean = m.name.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      roster.push({
        key,
        name: clean,
        isMaster: true,
        workSchedule: resolveWorkSchedule(m.workSchedule, clean),
      });
    }
    for (const dateMap of absentByDate.values()) {
      for (const [key, entry] of dateMap.entries()) {
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        roster.push({
          key,
          name: entry.displayName,
          isMaster: false,
          workSchedule: getDefaultWorkScheduleForName(entry.displayName),
        });
      }
    }

    const rows: EmployeeAnnualRecapRow[] = roster.map((person, idx) => {
      let hadirCount = 0;
      let liburCount = 0;
      let cutiMelahirkanCount = 0;
      const maternityRangeSet = new Set<string>();
      let sakitCount = 0;
      let cutiCount = 0;
      let cutiAlasanPentingCount = 0;
      let tanpaKeteranganCount = 0;
      const details: Array<{ tanggal: string; alasan: AbsenceReasonSlotValue }> = [];

      const months: AnnualMonthStats[] = Array.from({ length: 12 }, (_, mIdx) => {
        const ym = `${activeYear}-${String(mIdx + 1).padStart(2, '0')}`;
        let mHadir = 0;
        let mLibur = 0;
        let mCm = 0;
        let mSakit = 0;
        let mCuti = 0;
        let mCap = 0;
        let mTk = 0;

        for (const dt of datesByMonth[mIdx]) {
          const absentEntry = absentByDate.get(dt)?.get(person.key);
          const matPeriod = getMaternityLeaveForEmployeeDate(person.name, dt);
          if (matPeriod) {
            maternityRangeSet.add(matPeriod.label);
          }

          if (absentEntry?.alasan === 'CUTI MELAHIRKAN' || (!absentEntry && matPeriod)) {
            if (person.workSchedule === 'MON_FRI' && isWeekendYmd(dt)) {
              mLibur += 1;
            } else {
              mHadir += 1;
              mCm += 1;
            }
          } else if (absentEntry) {
            if (absentEntry.alasan === 'SAKIT') mSakit += 1;
            else if (absentEntry.alasan === 'CUTI') mCuti += 1;
            else if (absentEntry.alasan === 'CUTI ALASAN PENTING') mCap += 1;
            else if (absentEntry.alasan === 'TANPA KETERANGAN') mTk += 1;
            details.push({ tanggal: dt, alasan: absentEntry.alasan });
          } else if (person.workSchedule === 'MON_FRI' && isWeekendYmd(dt)) {
            mLibur += 1;
          } else {
            mHadir += 1;
          }
        }

        hadirCount += mHadir;
        liburCount += mLibur;
        cutiMelahirkanCount += mCm;
        sakitCount += mSakit;
        cutiCount += mCuti;
        cutiAlasanPentingCount += mCap;
        tanpaKeteranganCount += mTk;

        return {
          monthIndex: mIdx,
          ym,
          hadir: mHadir,
          libur: mLibur,
          cm: mCm,
          sakit: mSakit,
          cuti: mCuti,
          cap: mCap,
          tk: mTk,
          totalAbsent: mSakit + mCuti + mCap + mTk,
        };
      });

      const totalAbsentCount =
        sakitCount + cutiCount + cutiAlasanPentingCount + tanpaKeteranganCount;
      const applicableDays = hadirCount + totalAbsentCount;
      const attendancePercent =
        applicableDays > 0
          ? Math.round((hadirCount / applicableDays) * 1000) / 10
          : null;

      return {
        no: idx + 1,
        name: person.name,
        isMaster: person.isMaster,
        workSchedule: person.workSchedule,
        months,
        hadirCount,
        liburCount,
        cutiMelahirkanCount,
        maternityRanges: Array.from(maternityRangeSet),
        sakitCount,
        cutiCount,
        cutiAlasanPentingCount,
        tanpaKeteranganCount,
        totalAbsentCount,
        attendancePercent,
        details,
      };
    });

    const totals = rows.reduce(
      (acc, r) => ({
        hadir: acc.hadir + r.hadirCount,
        libur: acc.libur + r.liburCount,
        sakit: acc.sakit + r.sakitCount,
        cuti: acc.cuti + r.cutiCount,
        cap: acc.cap + r.cutiAlasanPentingCount,
        tk: acc.tk + r.tanpaKeteranganCount,
        absentEmployees: acc.absentEmployees + (r.totalAbsentCount > 0 ? 1 : 0),
        perfectEmployees: acc.perfectEmployees + (r.totalAbsentCount === 0 ? 1 : 0),
      }),
      {
        hadir: 0,
        libur: 0,
        sakit: 0,
        cuti: 0,
        cap: 0,
        tk: 0,
        absentEmployees: 0,
        perfectEmployees: 0,
      }
    );

    return {
      year: activeYear,
      recordedDaysCount: recordedDates.length,
      recordedMonthsCount,
      monthRecordedCounts,
      rows,
      totals,
    };
  }, [reports, activeYear, canonicalMasterList]);

  const filteredAnnualRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return annualRecap.rows.filter((row) => {
      if (recapFilterMode === 'absent' && row.totalAbsentCount === 0) return false;
      if (recapFilterMode === 'perfect' && row.totalAbsentCount > 0) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        (row.cutiMelahirkanCount > 0 && 'cuti melahirkan'.includes(q)) ||
        row.details.some(
          (d) =>
            d.alasan.toLowerCase().includes(q) ||
            d.tanggal.toLowerCase().includes(q) ||
            formatDateLongId(d.tanggal).toLowerCase().includes(q)
        )
      );
    });
  }, [annualRecap.rows, recapFilterMode, searchQuery]);

  const filteredDailyReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return monthReports;
    return monthReports.filter((rep) => {
      const slotText = reportToSlotArray(rep)
        .map((s) => `${s.nama} ${s.alasan}`)
        .join(' ')
        .toLowerCase();
      const matText = getMaternityLeavesForDate(rep.tanggal)
        .map((p) => `${p.employeeName} cuti melahirkan`)
        .join(' ')
        .toLowerCase();
      return (
        rep.tanggal.toLowerCase().includes(q) ||
        formatDateLongId(rep.tanggal).toLowerCase().includes(q) ||
        rep.createdByName.toLowerCase().includes(q) ||
        slotText.includes(q) ||
        matText.includes(q)
      );
    });
  }, [monthReports, searchQuery]);

  const absenceRankings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const buildList = (
      reason: 'SAKIT' | 'CUTI' | 'CUTI ALASAN PENTING',
      getCount: (r: EmployeeRecapRow) => number
    ): AbsenceRankingEntry[] => {
      const filtered = periodRecap.rows
        .filter((r) => getCount(r) > 0 && (!q || r.name.toLowerCase().includes(q)))
        .sort(
          (a, b) =>
            getCount(b) - getCount(a) ||
            b.totalAbsentCount - a.totalAbsentCount ||
            a.name.localeCompare(b.name, 'id')
        );

      let prevCount = -1;
      let currentRank = 0;
      return filtered.map((row, idx) => {
        const cnt = getCount(row);
        if (cnt !== prevCount) {
          currentRank = idx + 1;
          prevCount = cnt;
        }
        return {
          rank: currentRank,
          name: row.name,
          count: cnt,
          totalAbsentCount: row.totalAbsentCount,
          hadirCount: row.hadirCount,
          dates: row.details
            .filter((d) => d.alasan === reason)
            .map((d) => d.tanggal)
            .sort((a, b) => a.localeCompare(b)),
        };
      });
    };

    return {
      sakitTop: buildList('SAKIT', (r) => r.sakitCount),
      cutiTop: buildList('CUTI', (r) => r.cutiCount),
      capTop: buildList('CUTI ALASAN PENTING', (r) => r.cutiAlasanPentingCount),
    };
  }, [periodRecap.rows, searchQuery]);

  const updateSlotField = (idx: number, field: 'nama' | 'alasan', value: string) => {
    setSlots((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (field === 'nama') {
          return {
            nama: value,
            alasan: value.trim() === '' ? ('' as AbsenceReasonSlotValue) : item.alasan,
          };
        }
        return { ...item, alasan: value as AbsenceReasonSlotValue };
      })
    );
  };

  const updateEditSlotField = (idx: number, field: 'nama' | 'alasan', value: string) => {
    setEditSlots((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (field === 'nama') {
          return {
            nama: value,
            alasan: value.trim() === '' ? ('' as AbsenceReasonSlotValue) : item.alasan,
          };
        }
        return { ...item, alasan: value as AbsenceReasonSlotValue };
      })
    );
  };

  const handleAddMasterName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !onCreateMasterEmployee) return;
    const clean = newMasterName.trim();
    if (clean.length < 2) {
      setMasterError('Nama pegawai minimal 2 karakter.');
      return;
    }
    setMasterError(null);
    setMasterBusy(true);
    try {
      await onCreateMasterEmployee(clean, newMasterSchedule);
      setNewMasterName('');
      setNewMasterSchedule('ALL');
    } catch (err) {
      setMasterError(
        err instanceof Error ? err.message : 'Gagal menambah nama ke master data.'
      );
    } finally {
      setMasterBusy(false);
    }
  };

  const handleToggleMasterSchedule = async (item: MasterEmployeeItem) => {
    if (!isAdmin || !onUpdateMasterEmployeeSchedule) return;
    const current = resolveWorkSchedule(item.workSchedule, item.name);
    const nextSchedule: WorkScheduleType = current === 'MON_FRI' ? 'ALL' : 'MON_FRI';
    setMasterError(null);
    setUpdatingMasterId(item.id);
    try {
      await onUpdateMasterEmployeeSchedule(item, nextSchedule);
    } catch (err) {
      setMasterError(
        err instanceof Error ? err.message : 'Gagal memperbarui jadwal kerja pegawai.'
      );
    } finally {
      setUpdatingMasterId(null);
    }
  };

  const handleDeleteMaster = async (item: MasterEmployeeItem) => {
    if (!isAdmin || !onDeleteMasterEmployee) return;
    setMasterError(null);
    setDeletingMasterId(item.id);
    try {
      await onDeleteMasterEmployee(item);
    } catch (err) {
      setMasterError(
        err instanceof Error ? err.message : 'Gagal menghapus nama dari master data.'
      );
    } finally {
      setDeletingMasterId(null);
    }
  };

  const handleRestoreDefaults = async () => {
    if (!isAdmin || !onSeedDefaultMasterEmployees) return;
    setMasterError(null);
    setMasterBusy(true);
    try {
      await onSeedDefaultMasterEmployees();
    } catch (err) {
      setMasterError(
        err instanceof Error ? err.message : 'Gagal memulihkan 56 data pegawai bawaan.'
      );
    } finally {
      setMasterBusy(false);
    }
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setFormError(null);
    const activeSlots = allPresent ? EMPTY_SLOTS() : slots;
    const validationErr = validatePayload(tanggal, activeSlots, allPresent);
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    setSubmitting(true);
    try {
      await onCreateReport({
        ...slotArrayToPayload(tanggal, activeSlots),
        allPresent,
      });
      setSlots(EMPTY_SLOTS);
      setAllPresent(false);
      // Auto-select the month of the newly saved entry unless user is viewing that year or ALL
      const entryYm = tanggal.trim().slice(0, 7);
      const entryYear = entryYm.slice(0, 4);
      if (
        /^\d{4}-\d{2}$/.test(entryYm) &&
        selectedMonth !== 'ALL' &&
        selectedMonth !== `YEAR:${entryYear}`
      ) {
        setSelectedMonth(entryYm);
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan data kehadiran pegawai.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (rep: EmployeeAbsenceReportItem) => {
    if (!isAdmin) return;
    const arr = reportToSlotArray(rep);
    const hasAnyAbsent = arr.some((s) => s.nama.trim() !== '');
    setEditingReportId(rep.id);
    setEditTanggal(rep.tanggal);
    setEditSlots(arr);
    setEditAllPresent(!hasAnyAbsent);
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !editingReportId) return;
    setEditError(null);
    const activeSlots = editAllPresent ? EMPTY_SLOTS() : editSlots;
    const validationErr = validatePayload(editTanggal, activeSlots, editAllPresent);
    if (validationErr) {
      setEditError(validationErr);
      return;
    }
    setSavingEdit(true);
    try {
      await onUpdateReport(editingReportId, {
        ...slotArrayToPayload(editTanggal, activeSlots),
        allPresent: editAllPresent,
      });
      setEditingReportId(null);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Gagal memperbarui data ketidakhadiran.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async (rep: EmployeeAbsenceReportItem) => {
    if (!isAdmin) return;
    setDeletingId(rep.id);
    try {
      await onDeleteReport(rep);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportAll = async () => {
    setExportError(null);
    setExportingAll(true);
    try {
      await downloadEmployeeAbsenceExcelAll(
        searchQuery,
        selectedMonth === 'ALL' ? '' : selectedMonth
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Gagal mengunduh file Excel.'
      );
    } finally {
      setExportingAll(false);
    }
  };

  const handleExportSingle = async (rep: EmployeeAbsenceReportItem) => {
    setExportError(null);
    setExportingSingleId(rep.id);
    try {
      await downloadEmployeeAbsenceExcelSingle(
        rep.id,
        `kehadiran-pegawai-${rep.tanggal || rep.id}.xlsx`
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Gagal mengunduh file Excel.'
      );
    } finally {
      setExportingSingleId(null);
    }
  };

  const handleExportPdfAll = async () => {
    setExportError(null);
    setExportingPdfAll(true);
    try {
      await downloadEmployeeAbsencePdfAll(
        searchQuery,
        selectedMonth === 'ALL' ? '' : selectedMonth
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Gagal mengunduh file PDF.'
      );
    } finally {
      setExportingPdfAll(false);
    }
  };

  const handleExportPdfSingle = async (rep: EmployeeAbsenceReportItem) => {
    setExportError(null);
    setExportingPdfSingleId(rep.id);
    try {
      await downloadEmployeeAbsencePdfSingle(
        rep.id,
        `kehadiran-pegawai-${rep.tanggal || rep.id}.pdf`
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Gagal mengunduh file PDF.'
      );
    } finally {
      setExportingPdfSingleId(null);
    }
  };

  const handleExportRankingPdf = async () => {
    setExportError(null);
    setExportingRankingPdf(true);
    try {
      await downloadEmployeeAbsenceRankingPdf({
        searchQuery,
        period: selectedMonth === 'ALL' ? '' : selectedMonth,
        limitMode: rankingLimitMode,
      });
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Gagal mengunduh PDF peringkat terbanyak.'
      );
    } finally {
      setExportingRankingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Period Selector & Monthly Excel Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Kehadiran &amp; Rekapitulasi Bulanan Pegawai
            </h2>
            {isAdmin && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                Berdasarkan <span className="font-semibold text-slate-700 dark:text-slate-200">{periodRecap.masterCount} pegawai Master Data</span> ({periodRecap.monFriCount} jadwal Senin–Jumat, Sabtu &amp; Minggu libur). Pegawai tidak absen pada hari kerja dihitung <span className="font-semibold text-emerald-700 dark:text-emerald-400">HADIR</span>.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSelectedMonth(`YEAR:${activeYear}`);
              setViewTab('annual');
            }}
            className={`min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              isYearPeriod(selectedMonth)
                ? 'bg-blue-700 border-blue-700 text-white'
                : 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800/70 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/50'
            }`}
          >
            <CalendarRange className="w-4 h-4 shrink-0" />
            <span>Rekap 1 Tahun (Jan–Des {activeYear})</span>
          </button>

          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-2.5 py-1.5">
            <CalendarDays className="w-4 h-4 text-slate-500 shrink-0" />
            <input
              type="month"
              aria-label="Pilih bulan rekapitulasi"
              value={/^\d{4}-\d{2}$/.test(selectedMonth) ? selectedMonth : ''}
              onChange={(e) => setSelectedMonth(e.target.value || `YEAR:${activeYear}`)}
              className="bg-transparent text-xs font-semibold text-slate-900 dark:text-white focus:outline-none min-h-[30px]"
            />
          </div>

          <select
            aria-label="Pilih periode tersedia"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <optgroup label="Rekap Satu Tahun (Januari – Desember)">
              {availableYears.map((yr) => (
                <option key={`YEAR:${yr}`} value={`YEAR:${yr}`}>
                  1 Tahun {yr} (Jan – Des)
                </option>
              ))}
              <option value="ALL">Semua Periode ({reports.length} entri)</option>
            </optgroup>
            {availableMonths.length > 0 && (
              <optgroup label="Rekap Per Bulan">
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatMonthYearLabel(ym)}
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          <button
            type="button"
            disabled={exportingPdfAll}
            onClick={handleExportPdfAll}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            <span>
              {exportingPdfAll
                ? 'Menyiapkan PDF...'
                : `Unduh PDF (${formatMonthYearLabel(selectedMonth)})`}
            </span>
          </button>

          {isAdmin && (
            <button
              type="button"
              disabled={exportingAll}
              onClick={handleExportAll}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>
                {exportingAll
                  ? 'Menyiapkan Excel...'
                  : `Unduh Excel (${formatMonthYearLabel(selectedMonth)})`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Strip for Selected Period */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Hari Terdata
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {periodRecap.recordedDaysCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/50 rounded-xl p-3.5">
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            Total Hadir (Orang-Hari)
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {periodRecap.totals.hadir}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Sakit</p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {periodRecap.totals.sakit}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Cuti</p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400">
            {periodRecap.totals.cuti}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Cuti Alasan Penting
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-violet-600 dark:text-violet-400">
            {periodRecap.totals.cap}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Tanpa Keterangan
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {periodRecap.totals.tk}
          </p>
        </div>
      </div>

      {/* Form Isian Pertanggal (Hanya Admin) */}
      {isAdmin ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-visible">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900 rounded-t-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                <CalendarX2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Form Input Kehadiran / Ketidakhadiran Pertanggal
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Diisi oleh Admin pertanggal. Pegawai Master Data yang tidak dicatat di poin 2.1–2.7 otomatis dianggap HADIR.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowMasterDrawer((prev) => !prev)}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  showMasterDrawer
                    ? 'bg-blue-700 border-blue-700 text-white'
                    : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>Master Data Pegawai ({autocompleteNames.length})</span>
              </button>

              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800/70 text-xs font-semibold text-blue-800 dark:text-blue-300">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Khusus Admin</span>
              </span>
            </div>
          </div>

          {/* Collapsible Master Data Pegawai Manager */}
          {showMasterDrawer && (
            <div className="p-6 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Master Data Nama Pegawai ({masterEmployees.length} tersimpan)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Menjadi daftar induk untuk perhitungan kehadiran bulanan dan pilihan otomatis saat mengisi poin 2.1 – 2.7.
                    </p>
                  </div>
                </div>

                {onSeedDefaultMasterEmployees && (
                  <button
                    type="button"
                    disabled={masterBusy}
                    onClick={handleRestoreDefaults}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Pulihkan 56 Data Bawaan PDF</span>
                  </button>
                )}
              </div>

              {masterError && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                  {masterError}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                {onCreateMasterEmployee && (
                  <form
                    onSubmit={handleAddMasterName}
                    className="lg:col-span-8 flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      type="text"
                      maxLength={100}
                      value={newMasterName}
                      onChange={(e) => setNewMasterName(e.target.value)}
                      placeholder="Tambah nama pegawai baru ke master data..."
                      className="flex-1 min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <select
                      aria-label="Hari kerja pegawai baru"
                      value={newMasterSchedule}
                      onChange={(e) => setNewMasterSchedule(e.target.value as WorkScheduleType)}
                      className="min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="ALL">Senin–Minggu</option>
                      <option value="MON_FRI">Senin–Jumat (Sab/Min Libur)</option>
                    </select>
                    <button
                      type="submit"
                      disabled={masterBusy || newMasterName.trim().length < 2}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tambah Nama</span>
                    </button>
                  </form>
                )}

                <div className="lg:col-span-4 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={masterSearch}
                    onChange={(e) => setMasterSearch(e.target.value)}
                    placeholder="Cari nama di master data..."
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                {filteredMasterList.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    {masterEmployees.length === 0
                      ? 'Daftar master data kosong. Klik "Pulihkan 56 Data Bawaan PDF" untuk mengisi otomatis.'
                      : 'Tidak ada nama pegawai yang cocok dengan pencarian.'}
                  </div>
                ) : (
                  filteredMasterList.map((item, idx) => {
                    const sched = resolveWorkSchedule(item.workSchedule, item.name);
                    const isMonFri = sched === 'MON_FRI';
                    const isUpdating = updatingMasterId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-7 text-right font-mono tabular-nums text-slate-400 shrink-0">
                            {item.order || idx + 1}.
                          </span>
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {item.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onUpdateMasterEmployeeSchedule ? (
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => handleToggleMasterSchedule(item)}
                              title="Klik untuk mengganti jadwal hari kerja (Senin–Jumat vs Senin–Minggu)"
                              className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                isMonFri
                                  ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/60'
                                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                              }`}
                            >
                              {isUpdating
                                ? 'Menyimpan...'
                                : isMonFri
                                ? 'Senin–Jumat (Sab/Min Libur)'
                                : 'Senin–Minggu'}
                            </button>
                          ) : (
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                isMonFri
                                  ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300'
                                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {isMonFri ? 'Senin–Jumat (Sab/Min Libur)' : 'Senin–Minggu'}
                            </span>
                          )}

                          {onDeleteMasterEmployee && (
                            <button
                              type="button"
                              disabled={deletingMasterId === item.id}
                              onClick={() => handleDeleteMaster(item)}
                              title={`Hapus ${item.name} dari master data`}
                              className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmitCreate} className="p-6 space-y-5">
            {formError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300"
              >
                {formError}
              </div>
            )}

            {/* 1. TANGGAL & STATUS NIHIL */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="w-full sm:max-w-xs">
                <label
                  htmlFor="absence-tanggal"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  1. Tanggal
                </label>
                <input
                  id="absence-tanggal"
                  type="date"
                  required
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <label className="inline-flex items-center gap-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allPresent}
                  onChange={(e) => {
                    setAllPresent(e.target.checked);
                    setFormError(null);
                  }}
                  className="w-4 h-4 rounded accent-emerald-700 cursor-pointer"
                />
                <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                  Semua Pegawai Hadir (Nihil tidak hadir di tanggal ini)
                </span>
              </label>
            </div>

            {allPresent ? (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 p-4 flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <p className="text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  Seluruh <span className="font-bold">{periodRecap.masterCount} pegawai</span> pada Master Data akan dicatat <span className="font-bold">HADIR PENUH</span> pada tanggal{' '}
                  <span className="font-bold">{formatDateLongId(tanggal)}</span>.
                </p>
              </div>
            ) : (
              /* 2. NAMA PEGAWAI YANG TIDAK HADIR (2.1 - 2.7) */
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                      2. Nama Pegawai Yang Tidak Hadir (Poin 2.1 – 2.7)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Pilih nama pegawai yang berhalangan hadir dari {autocompleteNames.length} Master Data Pegawai; pegawai lainnya otomatis terhitung hadir.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSlots(EMPTY_SLOTS);
                      setFormError(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Baris</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {slots.map((slot, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 p-3"
                    >
                      <div className="md:col-span-6">
                        <label
                          htmlFor={`absence-nama-${idx + 1}`}
                          className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1"
                        >
                          2.{idx + 1} Nama Pegawai
                        </label>
                        <EmployeeNameCombobox
                          id={`absence-nama-${idx + 1}`}
                          value={slot.nama}
                          options={autocompleteNames}
                          placeholder={`Ketik / pilih nama pegawai 2.${idx + 1}`}
                          onChange={(val) => updateSlotField(idx, 'nama', val)}
                        />
                      </div>

                      <div className="md:col-span-6">
                        <label
                          htmlFor={`absence-alasan-${idx + 1}`}
                          className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Alasan Tidak Hadir (2.{idx + 1})
                        </label>
                        <select
                          id={`absence-alasan-${idx + 1}`}
                          value={slot.alasan}
                          onChange={(e) => updateSlotField(idx, 'alasan', e.target.value)}
                          className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                        >
                          <option value="">-- Pilih Alasan --</option>
                          {ABSENCE_REASONS.map((reason) => (
                            <option key={reason} value={reason}>
                              {reason}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {allPresent
                  ? 'Semua pegawai akan tercatat hadir pada tanggal tersebut.'
                  : 'Isi pegawai yang tidak hadir saja; pegawai lain dianggap hadir.'}
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Check className="w-4 h-4" />
                <span>{submitting ? 'Menyimpan...' : 'Simpan Data Tanggal Ini'}</span>
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Mode Lihat Saja (Khusus Pengisian Admin)
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Pengisian dan pengeditan formulir kehadiran pertanggal hanya dapat dilakukan oleh
              Admin. Anda tetap dapat melihat rekapitulasi per nama, riwayat harian, dan mengunduh
              laporan PDF maupun Excel di bawah.
            </p>
          </div>
        </div>
      )}

      {/* Rekapitulasi Per Nama & Riwayat Harian Pertanggal */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewTab('annual')}
              className={`min-h-[40px] inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors cursor-pointer ${
                viewTab === 'annual'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              <CalendarRange className="w-4 h-4" />
              <span>Rekap 1 Tahun (Jan–Des {activeYear})</span>
            </button>

            <button
              type="button"
              onClick={() => setViewTab('recap')}
              className={`min-h-[40px] inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors cursor-pointer ${
                viewTab === 'recap'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Rekapitulasi Per Nama ({periodRecap.rows.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setViewTab('matrix')}
              className={`min-h-[40px] inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors cursor-pointer ${
                viewTab === 'matrix'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              <Table2 className="w-4 h-4" />
              <span>Tabel Kehadiran ({periodRecap.rows.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setViewTab('ranking')}
              className={`min-h-[40px] inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors cursor-pointer ${
                viewTab === 'ranking'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Peringkat Terbanyak</span>
            </button>

            <button
              type="button"
              onClick={() => setViewTab('daily')}
              className={`min-h-[40px] inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors cursor-pointer ${
                viewTab === 'daily'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              <CalendarDays className="w-4 h-4" />
              <span>Data Harian Pertanggal ({monthReports.length})</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {(viewTab === 'recap' || viewTab === 'annual' || viewTab === 'matrix') && (
              <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-slate-50 dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => setRecapFilterMode('all')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    recapFilterMode === 'all'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Semua ({viewTab === 'annual' ? annualRecap.rows.length : periodRecap.rows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRecapFilterMode('absent')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    recapFilterMode === 'absent'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Tidak Hadir (
                  {viewTab === 'annual'
                    ? annualRecap.totals.absentEmployees
                    : periodRecap.totals.absentEmployees}
                  )
                </button>
                <button
                  type="button"
                  onClick={() => setRecapFilterMode('perfect')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    recapFilterMode === 'perfect'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Hadir Penuh (
                  {viewTab === 'annual'
                    ? annualRecap.totals.perfectEmployees
                    : periodRecap.totals.perfectEmployees}
                  )
                </button>
              </div>
            )}

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  viewTab === 'recap' || viewTab === 'annual' || viewTab === 'matrix'
                    ? 'Cari nama pegawai...'
                    : 'Cari tanggal, nama, alasan...'
                }
                className="w-full sm:w-56 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>
        </div>

        {exportError && (
          <div className="mx-6 mt-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300">
            {exportError}
          </div>
        )}

        {/* TAB 0: REKAPITULASI SATU TAHUN (JANUARI - DESEMBER) */}
        {viewTab === 'annual' ? (
          <div>
            <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>
                Rekapan Satu Tahun:{' '}
                <strong className="text-slate-900 dark:text-white">
                  Januari – Desember {annualRecap.year}
                </strong>{' '}
                · Total Hari Terdata:{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {annualRecap.recordedDaysCount} hari
                </strong>{' '}
                ({annualRecap.recordedMonthsCount}/12 bulan terisi)
              </span>

              <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-white dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => setAnnualCellMode('absent')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    annualCellMode === 'absent'
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Total Absen
                </button>
                <button
                  type="button"
                  onClick={() => setAnnualCellMode('breakdown')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    annualCellMode === 'breakdown'
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Rincian S / C / CAP / TK
                </button>
                <button
                  type="button"
                  onClick={() => setAnnualCellMode('hadir')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    annualCellMode === 'hadir'
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Hari Hadir
                </button>
              </div>
            </div>

            {filteredAnnualRows.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Tidak ada pegawai yang cocok dengan filter
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Coba ubah filter status atau kata kunci pencarian nama pegawai.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden lg:block overflow-x-auto max-h-[680px]">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-20">
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950">
                        <th className="sticky left-0 z-30 bg-slate-50 dark:bg-slate-950 py-2.5 pl-4 pr-2 w-10 text-center border-r border-slate-200/70 dark:border-slate-800">
                          No
                        </th>
                        <th className="sticky left-10 z-30 bg-slate-50 dark:bg-slate-950 py-2.5 px-3 min-w-[215px] border-r border-slate-200 dark:border-slate-800 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                          Nama Pegawai (Master Data)
                        </th>
                        {MONTH_SHORT_LABELS.map((mLabel, mIdx) => {
                          const recCount = annualRecap.monthRecordedCounts[mIdx];
                          const ymVal = `${annualRecap.year}-${String(mIdx + 1).padStart(2, '0')}`;
                          return (
                            <th
                              key={ymVal}
                              title={`Klik untuk melihat rincian bulan ${MONTH_FULL_LABELS[mIdx]} ${annualRecap.year}`}
                              onClick={() => {
                                if (recCount > 0) {
                                  setSelectedMonth(ymVal);
                                  setViewTab('recap');
                                }
                              }}
                              className={`py-2 px-1.5 text-center min-w-[54px] border-r border-slate-100 dark:border-slate-800/80 ${
                                recCount > 0
                                  ? 'cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/30'
                                  : 'opacity-65'
                              }`}
                            >
                              <div className="font-bold text-slate-800 dark:text-slate-200 leading-tight">
                                {mLabel}
                              </div>
                              <div className="text-[10px] font-mono font-normal text-slate-400 leading-tight">
                                {recCount} hr
                              </div>
                            </th>
                          );
                        })}
                        <th className="py-2.5 px-2.5 text-center text-emerald-700 dark:text-emerald-400 border-l border-slate-200 dark:border-slate-800">
                          Hadir
                        </th>
                        <th className="py-2.5 px-2 text-center text-amber-700 dark:text-amber-400">
                          S
                        </th>
                        <th className="py-2.5 px-2 text-center text-sky-700 dark:text-sky-400">
                          C
                        </th>
                        <th className="py-2.5 px-2 text-center text-violet-700 dark:text-violet-400">
                          CAP
                        </th>
                        <th className="py-2.5 px-2 text-center text-rose-700 dark:text-rose-400">
                          TK
                        </th>
                        <th className="py-2.5 px-2.5 text-center text-slate-900 dark:text-white">
                          Total Absen
                        </th>
                        <th className="py-2.5 pl-2 pr-4 text-center">% Hadir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {filteredAnnualRows.map((row) => (
                        <tr
                          key={`annual-${row.no}-${row.name}`}
                          className={`group hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                            row.totalAbsentCount > 0
                              ? 'bg-amber-50/20 dark:bg-amber-950/10'
                              : row.workSchedule === 'MON_FRI'
                              ? 'bg-sky-50/20 dark:bg-sky-950/10'
                              : ''
                          }`}
                        >
                          <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/40 py-2.5 pl-4 pr-2 text-center font-mono tabular-nums text-slate-400 border-r border-slate-200/70 dark:border-slate-800">
                            {row.no}
                          </td>
                          <td className="sticky left-10 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/40 py-2.5 px-3 border-r border-slate-200 dark:border-slate-800 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                            <p className="font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                              {row.name}
                            </p>
                            {isAdmin && row.workSchedule === 'MON_FRI' && (
                              <span className="mt-0.5 inline-flex items-center px-1.5 py-0.5 rounded border border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/60 text-[9px] font-semibold text-sky-800 dark:text-sky-300">
                                Senin–Jumat
                              </span>
                            )}
                            {row.cutiMelahirkanCount > 0 && (
                              <span className="mt-0.5 inline-flex items-center px-1.5 py-0.5 rounded border border-teal-200 dark:border-teal-800/70 bg-teal-50 dark:bg-teal-950/60 text-[9px] font-semibold text-teal-800 dark:text-teal-300 whitespace-nowrap">
                                Cuti Melahirkan ({row.maternityRanges.join(', ')} · Dihitung Hadir)
                              </span>
                            )}
                          </td>
                          {row.months.map((m, mIdx) => {
                            const hasData = annualRecap.monthRecordedCounts[mIdx] > 0;
                            const cmNote =
                              m.cm > 0 ? `, Cuti Melahirkan ${m.cm} hr (Dihitung Hadir)` : '';
                            const tooltip = !hasData
                              ? `${row.name} · ${MONTH_FULL_LABELS[mIdx]} ${annualRecap.year}: Belum terdata`
                              : `${row.name} · ${MONTH_FULL_LABELS[mIdx]} ${annualRecap.year}: Hadir ${m.hadir}, Sakit ${m.sakit}, Cuti ${m.cuti}, CAP ${m.cap}, TK ${m.tk}${cmNote}`;

                            return (
                              <td
                                key={`${row.name}-${m.ym}`}
                                title={tooltip}
                                className="py-2 px-1 text-center border-r border-slate-100 dark:border-slate-800/70 font-mono tabular-nums"
                              >
                                {!hasData ? (
                                  <span className="text-[11px] text-slate-300 dark:text-slate-600">
                                    –
                                  </span>
                                ) : annualCellMode === 'hadir' ? (
                                  <span
                                    className={`inline-flex items-center justify-center gap-0.5 min-w-[26px] px-1 py-0.5 rounded text-[11px] font-semibold ${
                                      m.cm > 0
                                        ? 'border border-teal-200 dark:border-teal-800/70 bg-teal-50/90 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                                        : 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                    }`}
                                  >
                                    <span>{m.hadir}</span>
                                    {m.cm > 0 && (
                                      <span className="text-[8px] font-bold">CM</span>
                                    )}
                                  </span>
                                ) : annualCellMode === 'breakdown' ? (
                                  m.totalAbsent === 0 && m.cm === 0 ? (
                                    <span className="text-[11px] text-slate-300 dark:text-slate-600">
                                      0
                                    </span>
                                  ) : (
                                    <div className="flex flex-wrap items-center justify-center gap-0.5 text-[9px] font-bold leading-tight">
                                      {m.cm > 0 && (
                                        <span className="px-1 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800">
                                          CM:{m.cm}
                                        </span>
                                      )}
                                      {m.sakit > 0 && (
                                        <span className="px-1 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
                                          S:{m.sakit}
                                        </span>
                                      )}
                                      {m.cuti > 0 && (
                                        <span className="px-1 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800">
                                          C:{m.cuti}
                                        </span>
                                      )}
                                      {m.cap > 0 && (
                                        <span className="px-1 py-0.5 rounded bg-violet-50 text-violet-800 border border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800">
                                          CAP:{m.cap}
                                        </span>
                                      )}
                                      {m.tk > 0 && (
                                        <span className="px-1 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800">
                                          TK:{m.tk}
                                        </span>
                                      )}
                                    </div>
                                  )
                                ) : m.totalAbsent === 0 && m.cm > 0 ? (
                                  <span className="inline-flex items-center justify-center min-w-[28px] px-1.5 py-0.5 rounded border border-teal-200 dark:border-teal-800/70 bg-teal-50 dark:bg-teal-950/60 text-[10px] font-bold text-teal-800 dark:text-teal-300">
                                    CM
                                  </span>
                                ) : m.totalAbsent === 0 ? (
                                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                    0
                                  </span>
                                ) : (
                                  <div className="inline-flex items-center justify-center gap-0.5">
                                    <span
                                      className={`inline-flex items-center justify-center min-w-[24px] px-1.5 py-0.5 rounded border text-[11px] font-bold ${
                                        m.totalAbsent >= 5
                                          ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70'
                                          : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70'
                                      }`}
                                    >
                                      {m.totalAbsent}
                                    </span>
                                    {m.cm > 0 && (
                                      <span className="px-1 py-0.5 rounded border border-teal-200 dark:border-teal-800/70 bg-teal-50 dark:bg-teal-950/60 text-[9px] font-bold text-teal-800 dark:text-teal-300">
                                        CM
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                          <td className="py-2.5 px-2.5 text-center font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-300 border-l border-slate-200 dark:border-slate-800">
                            {row.hadirCount}
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                            {row.sakitCount}
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono font-semibold tabular-nums text-sky-700 dark:text-sky-400">
                            {row.cutiCount}
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono font-semibold tabular-nums text-violet-700 dark:text-violet-400">
                            {row.cutiAlasanPentingCount}
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                            {row.tanpaKeteranganCount}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                            {row.totalAbsentCount}
                          </td>
                          <td className="py-2.5 pl-2 pr-4 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {row.attendancePercent !== null ? `${row.attendancePercent}%` : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-bold text-slate-800 dark:text-slate-200">
                        <td
                          colSpan={2}
                          className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-950 py-2.5 px-4 border-r border-slate-200 dark:border-slate-800"
                        >
                          TOTAL ({filteredAnnualRows.length} PEGAWAI)
                        </td>
                        {MONTH_SHORT_LABELS.map((_, mIdx) => {
                          const hasData = annualRecap.monthRecordedCounts[mIdx] > 0;
                          const sumVal =
                            annualCellMode === 'hadir'
                              ? filteredAnnualRows.reduce((s, r) => s + r.months[mIdx].hadir, 0)
                              : filteredAnnualRows.reduce(
                                  (s, r) => s + r.months[mIdx].totalAbsent,
                                  0
                                );
                          return (
                            <td
                              key={`annual-foot-${mIdx}`}
                              className={`py-2 px-1 text-center font-mono tabular-nums border-r border-slate-200/70 dark:border-slate-800 ${
                                !hasData
                                  ? 'text-slate-300 dark:text-slate-600'
                                  : annualCellMode === 'hadir'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {hasData ? sumVal : '–'}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-emerald-700 dark:text-emerald-300 border-l border-slate-200 dark:border-slate-800">
                          {filteredAnnualRows.reduce((s, r) => s + r.hadirCount, 0)}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-amber-700 dark:text-amber-400">
                          {filteredAnnualRows.reduce((s, r) => s + r.sakitCount, 0)}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-sky-700 dark:text-sky-400">
                          {filteredAnnualRows.reduce((s, r) => s + r.cutiCount, 0)}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-violet-700 dark:text-violet-400">
                          {filteredAnnualRows.reduce((s, r) => s + r.cutiAlasanPentingCount, 0)}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-rose-700 dark:text-rose-400">
                          {filteredAnnualRows.reduce((s, r) => s + r.tanpaKeteranganCount, 0)}
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-900 dark:text-white">
                          {filteredAnnualRows.reduce((s, r) => s + r.totalAbsentCount, 0)}
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-center font-mono tabular-nums text-blue-700 dark:text-blue-400">
                          {(() => {
                            const hSum = filteredAnnualRows.reduce((s, r) => s + r.hadirCount, 0);
                            const aSum = filteredAnnualRows.reduce(
                              (s, r) => s + r.totalAbsentCount,
                              0
                            );
                            const denom = hSum + aSum;
                            return denom > 0 ? `${Math.round((hSum / denom) * 1000) / 10}%` : '-';
                          })()}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Mobile & Tablet Annual Recap Cards */}
                <div className="lg:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAnnualRows.map((row) => (
                    <div key={`annual-mob-${row.no}-${row.name}`} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            <span className="font-mono text-slate-400 mr-1.5">{row.no}.</span>
                            {row.name}
                          </p>
                          {row.cutiMelahirkanCount > 0 && (
                            <span className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded border border-teal-200 dark:border-teal-800/70 bg-teal-50 dark:bg-teal-950/60 text-[10px] font-semibold text-teal-800 dark:text-teal-300">
                              Cuti Melahirkan ({row.maternityRanges.join(', ')} · Dihitung Hadir)
                            </span>
                          )}
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                            Sakit {row.sakitCount} · Cuti {row.cutiCount} · CAP{' '}
                            {row.cutiAlasanPentingCount} · TK {row.tanpaKeteranganCount}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 text-[11px] font-bold font-mono text-emerald-700 dark:text-emerald-300">
                            {row.attendancePercent !== null ? `${row.attendancePercent}%` : '-'}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-bold font-mono text-slate-800 dark:text-slate-200">
                            Absen {row.totalAbsentCount}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 text-center text-[10px]">
                        {row.months.map((m, mIdx) => {
                          const hasData = annualRecap.monthRecordedCounts[mIdx] > 0;
                          return (
                            <div
                              key={`${row.name}-mob-${m.ym}`}
                              className={`rounded-lg border p-1.5 ${
                                !hasData
                                  ? 'border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 text-slate-400'
                                  : m.totalAbsent > 0
                                  ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                                  : m.cm > 0
                                  ? 'border-teal-200 dark:border-teal-800/70 bg-teal-50/80 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <p className="font-semibold">{MONTH_SHORT_LABELS[mIdx]}</p>
                              <p className="font-mono font-bold mt-0.5">
                                {!hasData
                                  ? '–'
                                  : annualCellMode === 'hadir'
                                  ? `${m.hadir}H${m.cm > 0 ? '·CM' : ''}`
                                  : m.cm > 0 && m.totalAbsent === 0
                                  ? 'CM'
                                  : m.cm > 0
                                  ? `${m.totalAbsent}+CM`
                                  : m.totalAbsent}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : /* TAB 1: REKAPITULASI PER NAMA */
        viewTab === 'recap' ? (
          <div>
            <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>
                Periode:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {formatMonthYearLabel(selectedMonth)}
                </strong>{' '}
                · Hari Terdata:{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {periodRecap.recordedDaysCount} hari
                </strong>
              </span>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                Otomatis: Hari kerja tanpa absen = HADIR · Jadwal Senin–Jumat libur Sabtu &amp; Minggu
              </span>
            </div>

            {filteredRecapRows.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Tidak ada pegawai yang cocok dengan filter
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Coba ubah filter status atau kata kunci pencarian nama pegawai.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/50">
                        <th className="py-3 pl-6 pr-2 w-12 text-center">No</th>
                        <th className="py-3 px-3 min-w-[230px]">Nama Pegawai</th>
                        <th className="py-3 px-2.5 text-center text-emerald-700 dark:text-emerald-400">
                          Hadir
                        </th>
                        <th className="py-3 px-2.5 text-center">Sakit</th>
                        <th className="py-3 px-2.5 text-center">Cuti</th>
                        <th className="py-3 px-2.5 text-center">Cuti Alasan Penting</th>
                        <th className="py-3 px-2.5 text-center">Tanpa Ket.</th>
                        <th className="py-3 px-2.5 text-center">Total Absen</th>
                        <th className="py-3 px-2.5 text-center">% Hadir</th>
                        <th className="py-3 pl-3 pr-6 min-w-[210px]">
                          Rincian Tanggal Tidak Hadir
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {filteredRecapRows.map((row) => (
                        <tr
                          key={`${row.no}-${row.name}`}
                          className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                            row.totalAbsentCount > 0
                              ? 'bg-amber-50/30 dark:bg-amber-950/10'
                              : row.workSchedule === 'MON_FRI'
                              ? 'bg-sky-50/25 dark:bg-sky-950/10'
                              : ''
                          }`}
                        >
                          <td className="py-3 pl-6 pr-2 text-center font-mono tabular-nums text-slate-400">
                            {row.no}
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {row.name}
                            </p>
                            {isAdmin && row.workSchedule === 'MON_FRI' && (
                              <span className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded border border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/60 text-[10px] font-semibold text-sky-800 dark:text-sky-300">
                                Senin–Jumat · Sab/Min Libur
                              </span>
                            )}
                            {row.cutiMelahirkanCount > 0 && (
                              <span className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded border border-teal-200 dark:border-teal-800/70 bg-teal-50 dark:bg-teal-950/60 text-[10px] font-semibold text-teal-800 dark:text-teal-300">
                                Cuti Melahirkan ({row.maternityRanges.join(', ')}) · Dihitung Hadir
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-2.5 text-center">
                            <span className="inline-flex items-center justify-center min-w-[34px] px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70 font-mono font-bold tabular-nums">
                              {row.hadirCount}
                            </span>
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums text-amber-700 dark:text-amber-400 font-semibold">
                            {row.sakitCount}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums text-sky-700 dark:text-sky-400 font-semibold">
                            {row.cutiCount}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums text-violet-700 dark:text-violet-400 font-semibold">
                            {row.cutiAlasanPentingCount}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums text-rose-700 dark:text-rose-400 font-semibold">
                            {row.tanpaKeteranganCount}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                            {row.totalAbsentCount}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {row.attendancePercent !== null ? `${row.attendancePercent}%` : '-'}
                          </td>
                          <td className="py-3 pl-3 pr-6">
                            {row.details.length > 0 || row.cutiMelahirkanCount > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {row.cutiMelahirkanCount > 0 && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70">
                                    Cuti Melahirkan ({row.maternityRanges.join(', ')}):{' '}
                                    {row.cutiMelahirkanCount} hari terdata (Dihitung Hadir)
                                  </span>
                                )}
                                {row.details.map((d, di) => (
                                  <span
                                    key={`${d.tanggal}-${di}`}
                                    className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold ${getReasonBadgeClass(
                                      d.alasan
                                    )}`}
                                  >
                                    {formatDateLongId(d.tanggal)}: {d.alasan}
                                  </span>
                                ))}
                              </div>
                            ) : periodRecap.recordedDaysCount > 0 ? (
                              row.hadirCount === 0 && row.liburCount > 0 ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                                  <span>Libur Akhir Pekan</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Hadir Penuh</span>
                                </span>
                              )
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Belum ada tanggal terdata
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Recap Cards */}
                <div className="lg:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRecapRows.map((row) => (
                    <div key={`${row.no}-${row.name}`} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            <span className="font-mono text-slate-400 mr-1.5">{row.no}.</span>
                            {row.name}
                          </p>
                          {isAdmin && row.workSchedule === 'MON_FRI' && (
                            <span className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded border border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/60 text-[10px] font-semibold text-sky-800 dark:text-sky-300">
                              Senin–Jumat · Sab/Min Libur
                            </span>
                          )}
                          {row.cutiMelahirkanCount > 0 && (
                            <span className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded border border-teal-200 dark:border-teal-800/70 bg-teal-50 dark:bg-teal-950/60 text-[10px] font-semibold text-teal-800 dark:text-teal-300">
                              Cuti Melahirkan ({row.maternityRanges.join(', ')}) · Dihitung Hadir
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {isAdmin && row.workSchedule === 'MON_FRI' && (
                            <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/70 text-[11px] font-bold font-mono text-sky-700 dark:text-sky-300">
                              Libur {row.liburCount}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 text-[11px] font-bold font-mono text-emerald-700 dark:text-emerald-300">
                            Hadir {row.hadirCount}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                        <div className="rounded-lg bg-amber-50/80 dark:bg-amber-950/30 p-1.5">
                          <p className="text-amber-700 dark:text-amber-400">Sakit</p>
                          <p className="font-mono font-bold text-amber-900 dark:text-amber-200">
                            {row.sakitCount}
                          </p>
                        </div>
                        <div className="rounded-lg bg-sky-50/80 dark:bg-sky-950/30 p-1.5">
                          <p className="text-sky-700 dark:text-sky-400">Cuti</p>
                          <p className="font-mono font-bold text-sky-900 dark:text-sky-200">
                            {row.cutiCount}
                          </p>
                        </div>
                        <div className="rounded-lg bg-violet-50/80 dark:bg-violet-950/30 p-1.5">
                          <p className="text-violet-700 dark:text-violet-400">CAP</p>
                          <p className="font-mono font-bold text-violet-900 dark:text-violet-200">
                            {row.cutiAlasanPentingCount}
                          </p>
                        </div>
                        <div className="rounded-lg bg-rose-50/80 dark:bg-rose-950/30 p-1.5">
                          <p className="text-rose-700 dark:text-rose-400">TK</p>
                          <p className="font-mono font-bold text-rose-900 dark:text-rose-200">
                            {row.tanpaKeteranganCount}
                          </p>
                        </div>
                      </div>

                      {(row.details.length > 0 || row.cutiMelahirkanCount > 0) && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {row.cutiMelahirkanCount > 0 && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70">
                              Cuti Melahirkan ({row.maternityRanges.join(', ')}):{' '}
                              {row.cutiMelahirkanCount} hr (Dihitung Hadir)
                            </span>
                          )}
                          {row.details.map((d, di) => (
                            <span
                              key={`${d.tanggal}-${di}`}
                              className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold ${getReasonBadgeClass(
                                d.alasan
                              )}`}
                            >
                              {formatDateLongId(d.tanggal)}: {d.alasan}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : viewTab === 'matrix' ? (
          /* TAB 2: TABEL MATRIKS KEHADIRAN (MASTER DATA x TANGGAL) */
          <div>
            <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>
                Tabel Kehadiran:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {filteredRecapRows.length} pegawai
                </strong>{' '}
                ×{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {periodRecap.recordedDaysCount} tanggal terdata
                </strong>{' '}
                ({formatMonthYearLabel(selectedMonth)})
              </span>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70 font-bold">
                  H
                </span>
                <span>Hadir</span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-teal-200 bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70 font-bold ml-1.5">
                  CM
                </span>
                <span>Cuti Melahirkan (Hadir)</span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70 font-bold ml-1.5">
                  S
                </span>
                <span>Sakit</span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-sky-200 bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70 font-bold ml-1.5">
                  C
                </span>
                <span>Cuti</span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-violet-200 bg-violet-50 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/70 font-bold ml-1.5">
                  CAP
                </span>
                <span>Cuti Alasan Penting</span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-rose-200 bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70 font-bold ml-1.5">
                  TK
                </span>
                <span>Tanpa Ket.</span>
                {isAdmin && (
                  <>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-200 bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 font-bold ml-1.5">
                      L
                    </span>
                    <span>Libur Sab/Min</span>
                  </>
                )}
              </div>
            </div>

            {filteredRecapRows.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Tidak ada pegawai yang cocok dengan filter
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Coba ubah filter status atau kata kunci pencarian nama pegawai.
                </p>
              </div>
            ) : periodRecap.recordedDates.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Belum ada data tanggal tercatat pada {formatMonthYearLabel(selectedMonth)}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Pilih bulan lain yang sudah memiliki input data ketidakhadiran untuk menampilkan matriks harian per nama pegawai.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[680px]">
                <table className="table-fixed w-max text-left border-collapse">
                  <colgroup>
                    <col className="w-11" />
                    <col className="w-[260px]" />
                    {periodRecap.recordedDates.map((dt) => (
                      <col key={`col-${dt}`} className="w-11" />
                    ))}
                    <col className="w-14" />
                    <col className="w-14" />
                    <col className="w-14" />
                  </colgroup>
                  <thead className="sticky top-0 z-20">
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950">
                      <th className="sticky left-0 z-30 bg-slate-50 dark:bg-slate-950 py-2 px-1 text-center border-r border-slate-200/70 dark:border-slate-800">
                        No
                      </th>
                      <th className="sticky left-11 z-30 bg-slate-50 dark:bg-slate-950 py-2 px-3 border-r border-slate-200 dark:border-slate-800 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                        Nama Pegawai (Master Data)
                      </th>
                      {periodRecap.recordedDates.map((dt) => {
                        const fmt = formatShortColumnDate(dt);
                        const weekend = isAdmin && isWeekendYmd(dt);
                        return (
                          <th
                            key={dt}
                            title={formatDateLongId(dt)}
                            className={`w-11 h-11 p-0 text-center border-r border-slate-100 dark:border-slate-800/80 ${
                              weekend ? 'bg-sky-50/70 dark:bg-sky-950/30 text-sky-800 dark:text-sky-300' : ''
                            }`}
                          >
                            <div className="w-11 h-11 flex flex-col items-center justify-center">
                              <div className="font-mono font-bold text-slate-800 dark:text-slate-200 leading-tight">
                                {fmt.dayNum}
                              </div>
                              <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400 leading-tight">
                                {fmt.dayShort}
                              </div>
                            </div>
                          </th>
                        );
                      })}
                      <th className="py-2 px-1 text-center text-emerald-700 dark:text-emerald-400 border-l border-slate-200 dark:border-slate-800">
                        Hadir
                      </th>
                      <th className="py-2 px-1 text-center text-rose-700 dark:text-rose-400">
                        Absen
                      </th>
                      <th className="py-2 px-1 text-center">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {filteredRecapRows.map((row) => (
                      <tr
                        key={`matrix-${row.no}-${row.name}`}
                        className="group hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/40 py-0 px-1 text-center font-mono tabular-nums text-slate-400 border-r border-slate-200/70 dark:border-slate-800">
                          {row.no}
                        </td>
                        <td className="sticky left-11 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/40 py-0 px-3 border-r border-slate-200 dark:border-slate-800 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)] truncate">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {row.name}
                          </span>
                        </td>
                        {periodRecap.recordedDates.map((dt) => {
                          const st = row.dailyStatuses[dt] || 'HADIR';
                          const cell = getMatrixCellPresentation(st, isAdmin);
                          return (
                            <td
                              key={`${row.name}-${dt}`}
                              title={`${row.name} · ${formatDateLongId(dt)}: ${cell.label}`}
                              className="w-11 h-11 p-0 text-center border-r border-slate-100 dark:border-slate-800/70"
                            >
                              <div className="w-11 h-11 flex items-center justify-center">
                                <span
                                  className={`w-8 h-8 inline-flex items-center justify-center rounded border text-[10px] font-mono font-bold ${cell.cls}`}
                                >
                                  {cell.short}
                                </span>
                              </div>
                            </td>
                          );
                        })}
                        <td className="py-0 px-1 text-center font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-300 border-l border-slate-200 dark:border-slate-800">
                          {row.hadirCount}
                        </td>
                        <td className="py-0 px-1 text-center font-mono font-bold tabular-nums text-rose-700 dark:text-rose-400">
                          {row.totalAbsentCount}
                        </td>
                        <td className="py-0 px-1 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {row.attendancePercent !== null ? `${row.attendancePercent}%` : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-bold text-slate-800 dark:text-slate-200">
                      <td
                        colSpan={2}
                        className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-950 py-2.5 px-3 border-r border-slate-200 dark:border-slate-800 truncate"
                      >
                        TOTAL HADIR / HARI ({filteredRecapRows.length} pegawai)
                      </td>
                      {periodRecap.recordedDates.map((dt) => {
                        const hadirOnDt = filteredRecapRows.filter(
                          (r) =>
                            r.dailyStatuses[dt] === 'HADIR' ||
                            r.dailyStatuses[dt] === 'CUTI MELAHIRKAN'
                        ).length;
                        return (
                          <td
                            key={`total-${dt}`}
                            className="w-11 h-10 p-0 text-center font-mono tabular-nums text-emerald-700 dark:text-emerald-400 border-r border-slate-200/70 dark:border-slate-800"
                          >
                            <div className="w-11 h-10 flex items-center justify-center">
                              {hadirOnDt}
                            </div>
                          </td>
                        );
                      })}
                      <td className="py-2 px-1 text-center font-mono tabular-nums text-emerald-700 dark:text-emerald-300 border-l border-slate-200 dark:border-slate-800">
                        {filteredRecapRows.reduce((s, r) => s + r.hadirCount, 0)}
                      </td>
                      <td className="py-2 px-1 text-center font-mono tabular-nums text-rose-700 dark:text-rose-400">
                        {filteredRecapRows.reduce((s, r) => s + r.totalAbsentCount, 0)}
                      </td>
                      <td className="py-2 px-1 text-center font-mono tabular-nums">
                        -
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        ) : viewTab === 'ranking' ? (
          /* TAB 3: PERINGKAT TERBANYAK SAKIT, CUTI, & CAP */
          <div>
            <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>
                Peringkat Terbanyak Periode:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {formatMonthYearLabel(selectedMonth)}
                </strong>{' '}
                · Dari{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {periodRecap.recordedDaysCount} hari terdata
                </strong>{' '}
                <span className="text-slate-400">(klik nama untuk melihat tanggal)</span>
              </span>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-white dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => setRankingLimitMode('top10')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      rankingLimitMode === 'top10'
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Top 10
                  </button>
                  <button
                    type="button"
                    onClick={() => setRankingLimitMode('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      rankingLimitMode === 'all'
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Tampilkan Semua
                  </button>
                </div>

                <button
                  type="button"
                  disabled={exportingRankingPdf}
                  onClick={handleExportRankingPdf}
                  className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-3 text-[11px] font-semibold text-white hover:bg-rose-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>
                    {exportingRankingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF Peringkat'}
                  </span>
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
              {(
                [
                  {
                    key: 'sakit',
                    title: 'Terbanyak Sakit',
                    subtitle: 'Akumulasi hari Sakit (S)',
                    entries: absenceRankings.sakitTop,
                    totalDays: periodRecap.totals.sakit,
                    headerCls:
                      'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70',
                    titleCls: 'text-amber-900 dark:text-amber-200',
                    countBadgeCls:
                      'bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-900/60 dark:text-amber-200 dark:border-amber-700',
                    barCls: 'text-amber-500 dark:text-amber-400',
                    topRingCls:
                      'border-amber-300/80 dark:border-amber-700/70 bg-amber-50/40 dark:bg-amber-950/20',
                    chipCls:
                      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
                    emptyText: 'Tidak ada pegawai dengan catatan Sakit pada periode ini.',
                  },
                  {
                    key: 'cuti',
                    title: 'Terbanyak Cuti',
                    subtitle: 'Cuti Tahunan / Cuti (Cuti Melahirkan tidak dihitung)',
                    entries: absenceRankings.cutiTop,
                    totalDays: periodRecap.totals.cuti,
                    headerCls:
                      'bg-sky-50/90 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/70',
                    titleCls: 'text-sky-900 dark:text-sky-200',
                    countBadgeCls:
                      'bg-sky-100 text-sky-900 border-sky-200 dark:bg-sky-900/60 dark:text-sky-200 dark:border-sky-700',
                    barCls: 'text-sky-500 dark:text-sky-400',
                    topRingCls:
                      'border-sky-300/80 dark:border-sky-700/70 bg-sky-50/40 dark:bg-sky-950/20',
                    chipCls:
                      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/70',
                    emptyText: 'Tidak ada pegawai dengan catatan Cuti pada periode ini.',
                  },
                  {
                    key: 'cap',
                    title: 'Terbanyak CAP',
                    subtitle: 'Cuti Alasan Penting (CAP)',
                    entries: absenceRankings.capTop,
                    totalDays: periodRecap.totals.cap,
                    headerCls:
                      'bg-violet-50/90 dark:bg-violet-950/40 border-violet-200 dark:border-violet-800/70',
                    titleCls: 'text-violet-900 dark:text-violet-200',
                    countBadgeCls:
                      'bg-violet-100 text-violet-900 border-violet-200 dark:bg-violet-900/60 dark:text-violet-200 dark:border-violet-700',
                    barCls: 'text-violet-500 dark:text-violet-400',
                    topRingCls:
                      'border-violet-300/80 dark:border-violet-700/70 bg-violet-50/40 dark:bg-violet-950/20',
                    chipCls:
                      'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800/70',
                    emptyText:
                      'Tidak ada pegawai dengan catatan Cuti Alasan Penting pada periode ini.',
                  },
                ] as const
              ).map((cat) => {
                const maxCount = cat.entries[0]?.count || 1;
                const visibleEntries =
                  rankingLimitMode === 'top10' ? cat.entries.slice(0, 10) : cat.entries;
                const topLeaders =
                  cat.entries.length > 0
                    ? cat.entries.filter((e) => e.count === cat.entries[0].count)
                    : [];

                return (
                  <section
                    key={cat.key}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
                  >
                    <div className={`px-4 py-3.5 border-b ${cat.headerCls}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className={`text-sm font-bold ${cat.titleCls}`}>{cat.title}</h3>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                            {cat.subtitle}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-lg border text-[11px] font-mono font-bold whitespace-nowrap ${cat.countBadgeCls}`}
                        >
                          {cat.entries.length} org · {cat.totalDays} hr
                        </span>
                      </div>

                      {topLeaders.length > 0 && (
                        <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
                          <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              Tertinggi (#1)
                            </p>
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {topLeaders.map((l) => l.name).join(', ')}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-xs font-mono font-bold shrink-0 ${cat.countBadgeCls}`}
                          >
                            {topLeaders[0].count} hari
                          </span>
                        </div>
                      )}
                    </div>

                    {visibleEntries.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        {cat.emptyText}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {visibleEntries.map((entry) => {
                          const rowKey = `${cat.key}:${entry.name}`;
                          const isExpanded = expandedRankingKey === rowKey;
                          const pctWidth = Math.max(
                            6,
                            Math.round((entry.count / maxCount) * 100)
                          );

                          return (
                            <div
                              key={rowKey}
                              className={`px-4 py-2.5 transition-colors ${
                                entry.rank === 1 ? cat.topRingCls : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedRankingKey((prev) =>
                                    prev === rowKey ? null : rowKey
                                  )
                                }
                                className="w-full text-left cursor-pointer"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`w-6 h-6 rounded-lg inline-flex items-center justify-center text-[11px] font-mono font-bold shrink-0 border ${
                                        entry.rank === 1
                                          ? cat.countBadgeCls
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                      }`}
                                    >
                                      #{entry.rank}
                                    </span>
                                    <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                      {entry.name}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span
                                      className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold ${cat.countBadgeCls}`}
                                    >
                                      {entry.count} hr
                                    </span>
                                    {isExpanded ? (
                                      <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                    )}
                                  </div>
                                </div>

                                <svg
                                  aria-hidden="true"
                                  viewBox="0 0 100 4"
                                  preserveAspectRatio="none"
                                  className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                                >
                                  <rect
                                    x="0"
                                    y="0"
                                    width={pctWidth}
                                    height="4"
                                    rx="2"
                                    className={`fill-current ${cat.barCls}`}
                                  />
                                </svg>
                              </button>

                              {isExpanded && (
                                <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
                                  <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                    Tanggal ({entry.dates.length} hari) · Total Absen:{' '}
                                    {entry.totalAbsentCount} hr · Hadir: {entry.hadirCount} hr
                                  </p>
                                  <div className="flex flex-wrap gap-1">
                                    {entry.dates.map((dt) => (
                                      <span
                                        key={`${rowKey}-${dt}`}
                                        className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold ${cat.chipCls}`}
                                      >
                                        {formatDateLongId(dt)}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {rankingLimitMode === 'top10' && cat.entries.length > 10 && (
                      <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 text-center">
                        <button
                          type="button"
                          onClick={() => setRankingLimitMode('all')}
                          className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Lihat seluruh {cat.entries.length} pegawai
                        </button>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        ) : /* TAB 4: DATA HARIAN PERTANGGAL */
        filteredDailyReports.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {monthReports.length === 0
                ? `Belum ada data kehadiran tercatat untuk ${formatMonthYearLabel(selectedMonth)}`
                : 'Tidak ada data yang cocok dengan pencarian'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {monthReports.length === 0
                ? isAdmin
                  ? 'Gunakan form di atas untuk mengisi kehadiran pertanggal, atau pilih Semua Bulan.'
                  : 'Admin belum menambahkan catatan kehadiran di bulan ini.'
                : 'Coba ubah kata kunci pencarian tanggal, nama pegawai, atau alasan.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/50">
                    <th className="py-3.5 pl-6 pr-3 w-40">1. Tanggal</th>
                    <th className="py-3.5 px-3 w-40">Status Kehadiran</th>
                    <th className="py-3.5 px-3">2. Pegawai Tidak Hadir (2.1 – 2.7)</th>
                    <th className="py-3.5 px-3 w-44">Diinput Oleh</th>
                    <th className="py-3.5 pl-3 pr-6 text-right w-48">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredDailyReports.map((rep) => {
                    const filledSlots = reportToSlotArray(rep)
                      .map((s, idx) => ({ ...s, code: `2.${idx + 1}` }))
                      .filter((s) => s.nama);
                    const actualAbsentSlots = filledSlots.filter(
                      (s) => s.alasan !== 'CUTI MELAHIRKAN'
                    );
                    const maternityLeavesToday = getMaternityLeavesForDate(rep.tanggal);
                    const slotNameKeys = new Set(
                      filledSlots.map((s) => s.nama.trim().toLowerCase())
                    );
                    const extraMaternityLeaves = maternityLeavesToday.filter(
                      (p) => !slotNameKeys.has(p.employeeName.trim().toLowerCase())
                    );
                    const weekend = isWeekendYmd(rep.tanggal);
                    const dayName = getDayNameId(rep.tanggal);
                    const scheduledMasters = canonicalMasterList.filter(
                      (m) => !(weekend && resolveWorkSchedule(m.workSchedule, m.name) === 'MON_FRI')
                    );
                    const scheduledKeySet = new Set(
                      scheduledMasters.map((m) => m.name.trim().toLowerCase())
                    );
                    const absentScheduledKeys = new Set(
                      actualAbsentSlots
                        .map((s) => s.nama.trim().toLowerCase())
                        .filter((k) => scheduledKeySet.has(k))
                    );
                    const hadirOnRow = Math.max(
                      0,
                      scheduledMasters.length - absentScheduledKeys.size
                    );
                    const liburOnRow = Math.max(
                      0,
                      canonicalMasterList.length - scheduledMasters.length
                    );
                    const isDeleting = confirmDeleteId === rep.id;

                    return (
                      <tr
                        key={rep.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top"
                      >
                        <td className="py-4 pl-6 pr-3">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {formatDateLongId(rep.tanggal)}
                          </p>
                          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                            {dayName ? `${dayName} · ${rep.tanggal}` : rep.tanggal}
                          </p>
                        </td>

                        <td className="py-4 px-3">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 text-xs font-bold font-mono text-emerald-700 dark:text-emerald-300">
                            Hadir {hadirOnRow}/{scheduledMasters.length}
                          </span>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            {actualAbsentSlots.length === 0
                              ? 'Nihil tidak hadir'
                              : `${actualAbsentSlots.length} tidak hadir`}
                            {maternityLeavesToday.length > 0
                              ? ` · ${maternityLeavesToday.length} Cuti Melahirkan (Hadir)`
                              : ''}
                            {liburOnRow > 0 ? ` · ${liburOnRow} libur Sab/Min` : ''}
                          </p>
                        </td>

                        <td className="py-4 px-3">
                          {filledSlots.length === 0 ? (
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Semua Pegawai Hadir (Nihil Tidak Hadir)</span>
                            </span>
                          ) : (
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-1.5">
                              {filledSlots.map((slot) => (
                                <div
                                  key={slot.code}
                                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                                >
                                  <span className="font-medium text-slate-900 dark:text-white truncate">
                                    <span className="font-mono text-slate-400 mr-1.5">
                                      {slot.code}
                                    </span>
                                    {slot.nama}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap shrink-0 ${getReasonBadgeClass(
                                      slot.alasan
                                    )}`}
                                  >
                                    {slot.alasan === 'CUTI MELAHIRKAN'
                                      ? 'CUTI MELAHIRKAN (Hadir)'
                                      : slot.alasan}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                          {extraMaternityLeaves.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {extraMaternityLeaves.map((p) => (
                                <span
                                  key={`mat-desk-${rep.id}-${p.employeeName}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 dark:border-teal-800/70 bg-teal-50/80 dark:bg-teal-950/40 px-2.5 py-1 text-[11px] font-semibold text-teal-800 dark:text-teal-300"
                                >
                                  <span>
                                    {p.employeeName} — Cuti Melahirkan ({p.label}) · Dihitung Hadir
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="py-4 px-3 text-xs">
                          <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {rep.createdByName}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                            {formatDateId(rep.updatedAt || rep.createdAt)}
                          </p>
                        </td>

                        <td className="py-4 pl-3 pr-6">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              disabled={exportingPdfSingleId === rep.id}
                              onClick={() => handleExportPdfSingle(rep)}
                              title="Unduh PDF baris ini"
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 disabled:opacity-50 cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>{exportingPdfSingleId === rep.id ? '...' : 'PDF'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={exportingSingleId === rep.id}
                              onClick={() => handleExportSingle(rep)}
                              title="Unduh Excel baris ini"
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50 cursor-pointer"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                              <span>Excel</span>
                            </button>

                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(rep)}
                                  title="Edit data ketidakhadiran"
                                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>

                                {isDeleting ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={deletingId === rep.id}
                                      onClick={() => handleConfirmDelete(rep)}
                                      className="min-h-[36px] px-2.5 rounded-lg bg-red-600 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                                    >
                                      {deletingId === rep.id ? '...' : 'Ya'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={deletingId === rep.id}
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="min-h-[36px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(rep.id)}
                                    aria-label="Hapus catatan"
                                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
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

            {/* Mobile & Tablet Cards */}
            <div className="lg:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredDailyReports.map((rep) => {
                const filledSlots = reportToSlotArray(rep)
                  .map((s, idx) => ({ ...s, code: `2.${idx + 1}` }))
                  .filter((s) => s.nama);
                const actualAbsentSlots = filledSlots.filter(
                  (s) => s.alasan !== 'CUTI MELAHIRKAN'
                );
                const maternityLeavesToday = getMaternityLeavesForDate(rep.tanggal);
                const slotNameKeys = new Set(
                  filledSlots.map((s) => s.nama.trim().toLowerCase())
                );
                const extraMaternityLeaves = maternityLeavesToday.filter(
                  (p) => !slotNameKeys.has(p.employeeName.trim().toLowerCase())
                );
                const weekend = isWeekendYmd(rep.tanggal);
                const dayName = getDayNameId(rep.tanggal);
                const scheduledMasters = canonicalMasterList.filter(
                  (m) => !(weekend && resolveWorkSchedule(m.workSchedule, m.name) === 'MON_FRI')
                );
                const scheduledKeySet = new Set(
                  scheduledMasters.map((m) => m.name.trim().toLowerCase())
                );
                const absentScheduledKeys = new Set(
                  actualAbsentSlots
                    .map((s) => s.nama.trim().toLowerCase())
                    .filter((k) => scheduledKeySet.has(k))
                );
                const hadirOnRow = Math.max(
                  0,
                  scheduledMasters.length - absentScheduledKeys.size
                );
                const liburOnRow = Math.max(
                  0,
                  canonicalMasterList.length - scheduledMasters.length
                );
                const isDeleting = confirmDeleteId === rep.id;

                return (
                  <div key={rep.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {dayName ? `${dayName}, ` : ''}
                          {formatDateLongId(rep.tanggal)}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          Hadir {hadirOnRow}/{scheduledMasters.length}
                          {maternityLeavesToday.length > 0
                            ? ` · ${maternityLeavesToday.length} CM (Hadir)`
                            : ''}
                          {liburOnRow > 0 ? ` · ${liburOnRow} libur Sab/Min` : ''} · Oleh{' '}
                          {rep.createdByName}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={exportingPdfSingleId === rep.id}
                          onClick={() => handleExportPdfSingle(rep)}
                          className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3 text-xs font-semibold text-rose-700 dark:text-rose-300 disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{exportingPdfSingleId === rep.id ? '...' : 'PDF'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={exportingSingleId === rep.id}
                          onClick={() => handleExportSingle(rep)}
                          className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Excel</span>
                        </button>
                      </div>
                    </div>

                    {filledSlots.length === 0 ? (
                      <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                        Semua Pegawai Hadir (Nihil Tidak Hadir)
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {filledSlots.map((slot) => (
                          <div
                            key={slot.code}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 px-3 py-2 text-xs"
                          >
                            <span className="font-medium text-slate-900 dark:text-white truncate">
                              <span className="font-mono text-slate-400 mr-1.5">{slot.code}</span>
                              {slot.nama}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 ${getReasonBadgeClass(
                                slot.alasan
                              )}`}
                            >
                              {slot.alasan === 'CUTI MELAHIRKAN'
                                ? 'CUTI MELAHIRKAN (Hadir)'
                                : slot.alasan}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {extraMaternityLeaves.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {extraMaternityLeaves.map((p) => (
                          <span
                            key={`mat-mob-${rep.id}-${p.employeeName}`}
                            className="inline-flex items-center px-2.5 py-1 rounded-lg border border-teal-200 dark:border-teal-800/70 bg-teal-50/80 dark:bg-teal-950/40 text-[11px] font-semibold text-teal-800 dark:text-teal-300"
                          >
                            {p.employeeName} — Cuti Melahirkan ({p.label}) · Dihitung Hadir
                          </span>
                        ))}
                      </div>
                    )}

                    {isAdmin && (
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(rep)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        {isDeleting ? (
                          <>
                            <button
                              type="button"
                              disabled={deletingId === rep.id}
                              onClick={() => handleConfirmDelete(rep)}
                              className="min-h-[38px] px-3 rounded-lg bg-red-600 text-xs font-semibold text-white cursor-pointer"
                            >
                              {deletingId === rep.id ? 'Menghapus...' : 'Ya, Hapus'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rep.id)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/60 px-3 text-xs font-semibold text-red-600 dark:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Modal Edit (Admin Only) */}
      {isAdmin && editingReportId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !savingEdit && setEditingReportId(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Edit Data Kehadiran Pegawai
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Perubahan hanya dapat dilakukan oleh Admin.
                </p>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingReportId(null)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup modal edit"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
              {editError && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300">
                  {editError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="w-full sm:max-w-xs">
                  <label
                    htmlFor="edit-absence-tanggal"
                    className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    1. Tanggal
                  </label>
                  <input
                    id="edit-absence-tanggal"
                    type="date"
                    required
                    value={editTanggal}
                    onChange={(e) => setEditTanggal(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <label className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editAllPresent}
                    onChange={(e) => {
                      setEditAllPresent(e.target.checked);
                      setEditError(null);
                    }}
                    className="w-4 h-4 rounded accent-emerald-700 cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                    Semua Pegawai Hadir (Nihil)
                  </span>
                </label>
              </div>

              {editAllPresent ? (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 p-4 text-xs text-emerald-900 dark:text-emerald-200">
                  Seluruh {periodRecap.masterCount} pegawai Master Data tercatat HADIR PENUH pada tanggal ini.
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                    2. Nama Pegawai Yang Tidak Hadir (2.1 – 2.7)
                  </p>
                  {editSlots.map((slot, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-2.5"
                    >
                      <div className="sm:col-span-6">
                        <label
                          htmlFor={`edit-absence-nama-${idx + 1}`}
                          className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                        >
                          2.{idx + 1} Nama Pegawai
                        </label>
                        <EmployeeNameCombobox
                          id={`edit-absence-nama-${idx + 1}`}
                          compact
                          value={slot.nama}
                          options={autocompleteNames}
                          placeholder={`Ketik / pilih nama pegawai 2.${idx + 1}`}
                          onChange={(val) => updateEditSlotField(idx, 'nama', val)}
                        />
                      </div>
                      <div className="sm:col-span-6">
                        <label
                          htmlFor={`edit-absence-alasan-${idx + 1}`}
                          className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                        >
                          Alasan Tidak Hadir (2.{idx + 1})
                        </label>
                        <select
                          id={`edit-absence-alasan-${idx + 1}`}
                          value={slot.alasan}
                          onChange={(e) => updateEditSlotField(idx, 'alasan', e.target.value)}
                          className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                        >
                          <option value="">-- Pilih Alasan --</option>
                          {ABSENCE_REASONS.map((reason) => (
                            <option key={reason} value={reason}>
                              {reason}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditingReportId(null)}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-5 rounded-xl bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
