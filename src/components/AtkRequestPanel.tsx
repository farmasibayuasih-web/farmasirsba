import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  ClipboardList,
  Database,
  Download,
  FileSpreadsheet,
  PackagePlus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  ATK_UNIT_OPTIONS,
  DEPO_UNIT_FARMASI_OPTIONS,
  type AtkRequestReportItem,
  type AtkRequestSlotsPayload,
  type AtkUnitSlotValue,
  type MasterAtkItem,
} from '../types/vault';
import {
  downloadAtkRequestExcelSingle,
  downloadAtkRequestsExcelAll,
  formatDateId,
} from '../lib/vaultApi';

interface AtkSlotDraft {
  nama: string;
  jumlah: string;
  satuan: AtkUnitSlotValue;
}

function makeEmptySlotDrafts(): AtkSlotDraft[] {
  return Array.from({ length: 9 }, () => ({
    nama: '',
    jumlah: '',
    satuan: '',
  }));
}

function getTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateIdShort(ymd: string): string {
  const parts = ymd.trim().split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n))) return ymd || '-';
  const [y, m, d] = parts;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(y, m - 1, d));
  } catch {
    return ymd;
  }
}

function formatMonthLabel(ym: string): string {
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

function extractSlotRows(item: AtkRequestReportItem): Array<{
  index: number;
  code: string;
  nama: string;
  jumlah: number;
  satuan: AtkUnitSlotValue;
}> {
  return [
    { index: 1, code: '3.1', nama: item.item1Nama || '', jumlah: item.item1Jumlah || 0, satuan: item.item1Satuan || '' },
    { index: 2, code: '3.2', nama: item.item2Nama || '', jumlah: item.item2Jumlah || 0, satuan: item.item2Satuan || '' },
    { index: 3, code: '3.3', nama: item.item3Nama || '', jumlah: item.item3Jumlah || 0, satuan: item.item3Satuan || '' },
    { index: 4, code: '3.4', nama: item.item4Nama || '', jumlah: item.item4Jumlah || 0, satuan: item.item4Satuan || '' },
    { index: 5, code: '3.5', nama: item.item5Nama || '', jumlah: item.item5Jumlah || 0, satuan: item.item5Satuan || '' },
    { index: 6, code: '3.6', nama: item.item6Nama || '', jumlah: item.item6Jumlah || 0, satuan: item.item6Satuan || '' },
    { index: 7, code: '3.7', nama: item.item7Nama || '', jumlah: item.item7Jumlah || 0, satuan: item.item7Satuan || '' },
    { index: 8, code: '3.8', nama: item.item8Nama || '', jumlah: item.item8Jumlah || 0, satuan: item.item8Satuan || '' },
    { index: 9, code: '3.9', nama: item.item9Nama || '', jumlah: item.item9Jumlah || 0, satuan: item.item9Satuan || '' },
  ];
}

function draftsToSlotPayload(
  drafts: AtkSlotDraft[]
):
  | { ok: true; data: Omit<AtkRequestSlotsPayload, 'folderId' | 'tanggalPermintaan' | 'depoUnit' | 'keterangan'> }
  | { ok: false; error: string } {
  const validUnits = new Set<string>(ATK_UNIT_OPTIONS);
  let filledCount = 0;

  const cleanNama: string[] = [];
  const cleanJumlah: number[] = [];
  const cleanSatuan: AtkUnitSlotValue[] = [];

  for (let i = 0; i < 9; i += 1) {
    const numLabel = `3.${i + 1}`;
    const slot = drafts[i] || { nama: '', jumlah: '', satuan: '' };
    const nama = slot.nama.trim();
    const rawJumlah = slot.jumlah.trim();
    const satuan = slot.satuan;

    if (nama.length > 120) {
      return { ok: false, error: `${numLabel} Nama Barang maksimal 120 karakter.` };
    }

    const anyFilled = Boolean(nama) || Boolean(rawJumlah) || Boolean(satuan);
    if (anyFilled) {
      if (!nama) {
        return { ok: false, error: `${numLabel} Nama Barang wajib diisi.` };
      }
      const parsedJumlah = Number(rawJumlah);
      if (!rawJumlah || !Number.isInteger(parsedJumlah) || parsedJumlah < 1 || parsedJumlah > 1000000) {
        return {
          ok: false,
          error: `${numLabel} Jumlah Permintaan untuk "${nama}" harus bilangan bulat minimal 1.`,
        };
      }
      if (!satuan || !validUnits.has(satuan)) {
        return {
          ok: false,
          error: `${numLabel} Satuan Barang (PAK, PCS, ROLL, atau RIM) wajib dipilih untuk "${nama}".`,
        };
      }
      filledCount += 1;
      cleanNama.push(nama);
      cleanJumlah.push(parsedJumlah);
      cleanSatuan.push(satuan);
    } else {
      cleanNama.push('');
      cleanJumlah.push(0);
      cleanSatuan.push('');
    }
  }

  if (filledCount === 0) {
    return {
      ok: false,
      error: 'Minimal isi 1 baris barang permintaan (3.1 – 3.9) lengkap dengan jumlah dan satuan.',
    };
  }

  return {
    ok: true,
    data: {
      item1Nama: cleanNama[0],
      item1Jumlah: cleanJumlah[0],
      item1Satuan: cleanSatuan[0],
      item2Nama: cleanNama[1],
      item2Jumlah: cleanJumlah[1],
      item2Satuan: cleanSatuan[1],
      item3Nama: cleanNama[2],
      item3Jumlah: cleanJumlah[2],
      item3Satuan: cleanSatuan[2],
      item4Nama: cleanNama[3],
      item4Jumlah: cleanJumlah[3],
      item4Satuan: cleanSatuan[3],
      item5Nama: cleanNama[4],
      item5Jumlah: cleanJumlah[4],
      item5Satuan: cleanSatuan[4],
      item6Nama: cleanNama[5],
      item6Jumlah: cleanJumlah[5],
      item6Satuan: cleanSatuan[5],
      item7Nama: cleanNama[6],
      item7Jumlah: cleanJumlah[6],
      item7Satuan: cleanSatuan[6],
      item8Nama: cleanNama[7],
      item8Jumlah: cleanJumlah[7],
      item8Satuan: cleanSatuan[7],
      item9Nama: cleanNama[8],
      item9Jumlah: cleanJumlah[8],
      item9Satuan: cleanSatuan[8],
    },
  };
}

interface SlotStockInfo {
  masterItem: MasterAtkItem;
  available: number;
  totalRequested: number;
  exceeded: boolean;
  outOfStock: boolean;
}

interface ExceededStockItem {
  name: string;
  requested: number;
  available: number;
  unit: string;
}

function normalizeAtkItemKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function evaluateAtkSlotStockWarnings(
  drafts: AtkSlotDraft[],
  masterAtkItems: MasterAtkItem[],
  baselineReport?: AtkRequestReportItem
): {
  bySlotIndex: Map<number, SlotStockInfo>;
  exceededItems: ExceededStockItem[];
} {
  const masterMap = new Map<string, MasterAtkItem>();
  for (const m of masterAtkItems) {
    const key = normalizeAtkItemKey(m.name);
    if (key && !masterMap.has(key)) {
      masterMap.set(key, m);
    }
  }

  const baselineMap = new Map<string, number>();
  if (baselineReport) {
    for (const row of extractSlotRows(baselineReport)) {
      const key = normalizeAtkItemKey(row.nama);
      if (!key || row.jumlah <= 0) continue;
      baselineMap.set(key, (baselineMap.get(key) || 0) + row.jumlah);
    }
  }

  const requestedTotals = new Map<string, number>();
  for (const slot of drafts) {
    const key = normalizeAtkItemKey(slot.nama);
    const qty = Number(slot.jumlah.trim());
    if (!key || !Number.isInteger(qty) || qty <= 0) continue;
    requestedTotals.set(key, (requestedTotals.get(key) || 0) + qty);
  }

  const bySlotIndex = new Map<number, SlotStockInfo>();
  const exceededMap = new Map<string, ExceededStockItem>();

  drafts.forEach((slot, idx) => {
    const key = normalizeAtkItemKey(slot.nama);
    if (!key) return;
    const masterItem = masterMap.get(key);
    if (!masterItem) return;

    const baseStock =
      typeof masterItem.stockQty === 'number' && Number.isInteger(masterItem.stockQty)
        ? masterItem.stockQty
        : 0;
    const available = baseStock + (baselineMap.get(key) || 0);
    const totalRequested = requestedTotals.get(key) || 0;
    const exceeded = totalRequested > 0 && totalRequested > available;
    const outOfStock = available <= 0;

    bySlotIndex.set(idx, {
      masterItem,
      available,
      totalRequested,
      exceeded,
      outOfStock,
    });

    if (exceeded && !exceededMap.has(key)) {
      exceededMap.set(key, {
        name: masterItem.name,
        requested: totalRequested,
        available,
        unit: masterItem.defaultUnit || slot.satuan || '',
      });
    }
  });

  return {
    bySlotIndex,
    exceededItems: Array.from(exceededMap.values()),
  };
}

interface AtkComboboxOption {
  name: string;
  defaultUnit: AtkUnitSlotValue;
  note: string;
  stockQty?: number;
  isMaster: boolean;
  masterItem?: MasterAtkItem;
}

interface AtkItemComboboxProps {
  id: string;
  value: string;
  placeholder: string;
  masterItems: MasterAtkItem[];
  historicalNames: string[];
  compact?: boolean;
  isAdmin?: boolean;
  onChange: (nextName: string) => void;
  onSelectMasterItem: (item: MasterAtkItem) => void;
}

const AtkItemCombobox: React.FC<AtkItemComboboxProps> = ({
  id,
  value,
  placeholder,
  masterItems,
  historicalNames,
  compact = false,
  isAdmin = false,
  onChange,
  onSelectMasterItem,
}) => {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const allOptions = useMemo<AtkComboboxOption[]>(() => {
    const seen = new Set<string>();
    const list: AtkComboboxOption[] = [];
    const sortedMasters = [...masterItems].sort((a, b) =>
      a.name.localeCompare(b.name, 'id')
    );
    for (const m of sortedMasters) {
      const clean = m.name.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        name: clean,
        defaultUnit: m.defaultUnit || '',
        note: m.note || '',
        stockQty:
          typeof m.stockQty === 'number' && Number.isInteger(m.stockQty) ? m.stockQty : 0,
        isMaster: true,
        masterItem: m,
      });
    }
    for (const hist of historicalNames) {
      const clean = hist.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        name: clean,
        defaultUnit: '',
        note: '',
        isMaster: false,
      });
    }
    return list;
  }, [masterItems, historicalNames]);

  const filteredOptions = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return allOptions;
    const prefixMatches: AtkComboboxOption[] = [];
    const substringMatches: AtkComboboxOption[] = [];
    for (const opt of allOptions) {
      const lowerName = opt.name.toLowerCase();
      const lowerNote = opt.note.toLowerCase();
      if (lowerName.startsWith(q)) {
        prefixMatches.push(opt);
      } else if (lowerName.includes(q) || lowerNote.includes(q)) {
        substringMatches.push(opt);
      }
    }
    return [...prefixMatches, ...substringMatches];
  }, [allOptions, value]);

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

  const selectOption = (opt: AtkComboboxOption) => {
    if (opt.masterItem) {
      onSelectMasterItem(opt.masterItem);
    } else {
      onChange(opt.name);
    }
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
          maxLength={120}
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
            compact ? 'min-h-[38px] rounded-lg text-xs' : 'min-h-[40px] rounded-xl text-sm'
          } border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3 pr-14 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600`}
        />
        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Hapus nama barang"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange('');
                setOpen(true);
              }}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Tampilkan master data barang ATK"
            onMouseDown={(e) => {
              e.preventDefault();
              setOpen((prev) => !prev);
            }}
            className="p-1 rounded-md text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
            <span>Master Data Barang ATK</span>
            <span className="font-mono tabular-nums">
              {filteredOptions.length} / {allOptions.length}
            </span>
          </div>

          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">
              {allOptions.length === 0
                ? isAdmin
                  ? 'Master data barang masih kosong. Anda dapat mengetik langsung atau menambah barang di Master Data Barang ATK di atas.'
                  : 'Master data barang masih kosong. Anda dapat mengetik nama barang secara langsung.'
                : 'Tidak cocok di master data. Nama barang yang diketik tetap dapat digunakan.'}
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
                const isSelected = value.trim().toLowerCase() === opt.name.toLowerCase();
                return (
                  <li
                    key={`${opt.isMaster ? 'm' : 'h'}-${opt.name.toLowerCase()}`}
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
                    <div className="min-w-0">
                      <p className="truncate font-medium">{opt.name}</p>
                      {opt.note && (
                        <p className="truncate text-[11px] text-slate-400 dark:text-slate-500">
                          {opt.note}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {opt.isMaster && typeof opt.stockQty === 'number' && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                            opt.stockQty <= 0
                              ? 'bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
                              : 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          Stok: {opt.stockQty}
                        </span>
                      )}
                      {opt.defaultUnit ? (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
                          {opt.defaultUnit}
                        </span>
                      ) : !opt.isMaster ? (
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                          Riwayat
                        </span>
                      ) : null}
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                      )}
                    </div>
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

interface AtkRequestPanelProps {
  folderId: string;
  folderName: string;
  reports: AtkRequestReportItem[];
  masterAtkItems: MasterAtkItem[];
  isAdmin: boolean;
  onCreateReport: (payload: AtkRequestSlotsPayload) => Promise<void>;
  onUpdateReport: (
    reportId: string,
    payload: Omit<AtkRequestSlotsPayload, 'folderId'>
  ) => Promise<void>;
  onDeleteReport: (report: AtkRequestReportItem) => Promise<void>;
  onCreateMasterAtkItem: (payload: {
    name: string;
    defaultUnit: AtkUnitSlotValue;
    note: string;
    stockQty: number;
  }) => Promise<void>;
  onUpdateMasterAtkItem: (
    masterAtkId: string,
    payload: {
      name: string;
      defaultUnit: AtkUnitSlotValue;
      note: string;
      stockQty: number;
    }
  ) => Promise<void>;
  onDeleteMasterAtkItem: (item: MasterAtkItem) => Promise<void>;
}

export const AtkRequestPanel: React.FC<AtkRequestPanelProps> = ({
  folderId,
  folderName,
  reports,
  masterAtkItems,
  isAdmin,
  onCreateReport,
  onUpdateReport,
  onDeleteReport,
  onCreateMasterAtkItem,
  onUpdateMasterAtkItem,
  onDeleteMasterAtkItem,
}) => {
  const [tanggalPermintaan, setTanggalPermintaan] = useState<string>(getTodayYmd);
  const [depoUnit, setDepoUnit] = useState<string>('');
  const [slots, setSlots] = useState<AtkSlotDraft[]>(makeEmptySlotDrafts);
  const [keterangan, setKeterangan] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [slotNotice, setSlotNotice] = useState<string | null>(null);

  const [showMasterPanel, setShowMasterPanel] = useState<boolean>(
    () => masterAtkItems.length === 0
  );
  const [masterSearch, setMasterSearch] = useState<string>('');
  const [newMasterName, setNewMasterName] = useState<string>('');
  const [newMasterStockQty, setNewMasterStockQty] = useState<string>('');
  const [newMasterUnit, setNewMasterUnit] = useState<AtkUnitSlotValue>('');
  const [newMasterNote, setNewMasterNote] = useState<string>('');
  const [masterBusy, setMasterBusy] = useState<boolean>(false);
  const [masterError, setMasterError] = useState<string | null>(null);
  const [editingMasterId, setEditingMasterId] = useState<string | null>(null);
  const [editMasterName, setEditMasterName] = useState<string>('');
  const [editMasterStockQty, setEditMasterStockQty] = useState<string>('0');
  const [editMasterUnit, setEditMasterUnit] = useState<AtkUnitSlotValue>('');
  const [editMasterNote, setEditMasterNote] = useState<string>('');
  const [savingMasterId, setSavingMasterId] = useState<string | null>(null);
  const [confirmDeleteMasterId, setConfirmDeleteMasterId] = useState<string | null>(null);
  const [deletingMasterId, setDeletingMasterId] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [exportingAll, setExportingAll] = useState(false);
  const [exportingSingleId, setExportingSingleId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const [editingReport, setEditingReport] = useState<AtkRequestReportItem | null>(null);
  const [editTanggal, setEditTanggal] = useState<string>('');
  const [editDepoUnit, setEditDepoUnit] = useState<string>('');
  const [editSlots, setEditSlots] = useState<AtkSlotDraft[]>(makeEmptySlotDrafts);
  const [editKeterangan, setEditKeterangan] = useState<string>('');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    setEditingReport(null);
    setConfirmDeleteId(null);
    setFormError(null);
    setListError(null);
    setSlotNotice(null);
    setMasterError(null);
    setEditingMasterId(null);
    setConfirmDeleteMasterId(null);
  }, [folderId]);

  const folderReports = useMemo(() => {
    return reports
      .filter((r) => r.folderId === folderId)
      .sort((a, b) => {
        const byDate = (b.tanggalPermintaan || '').localeCompare(a.tanggalPermintaan || '');
        if (byDate !== 0) return byDate;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [reports, folderId]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const r of folderReports) {
      const ym = (r.tanggalPermintaan || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) {
        set.add(ym);
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [folderReports]);

  const depoSuggestions = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of DEPO_UNIT_FARMASI_OPTIONS) {
      map.set(opt.toLowerCase(), opt);
    }
    for (const r of reports) {
      const clean = (r.depoUnit || '').trim();
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), clean);
      }
    }
    return Array.from(map.values());
  }, [reports]);

  const itemNameSuggestions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of reports) {
      for (const s of extractSlotRows(r)) {
        const clean = s.nama.trim();
        if (clean && !map.has(clean.toLowerCase())) {
          map.set(clean.toLowerCase(), clean);
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'id'));
  }, [reports]);

  const sortedMasterAtkItems = useMemo(() => {
    return [...masterAtkItems].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [masterAtkItems]);

  const requestedQtyByItemKey = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of reports) {
      for (const s of extractSlotRows(r)) {
        const key = normalizeAtkItemKey(s.nama);
        if (key && s.jumlah > 0) {
          map.set(key, (map.get(key) || 0) + s.jumlah);
        }
      }
    }
    return map;
  }, [reports]);

  const filteredMasterAtkItems = useMemo(() => {
    const q = masterSearch.trim().toLowerCase();
    if (!q) return sortedMasterAtkItems;
    return sortedMasterAtkItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.defaultUnit || '').toLowerCase().includes(q) ||
        (item.note || '').toLowerCase().includes(q)
    );
  }, [sortedMasterAtkItems, masterSearch]);

  const mainStockEvaluation = useMemo(
    () => evaluateAtkSlotStockWarnings(slots, masterAtkItems),
    [slots, masterAtkItems]
  );

  const editStockEvaluation = useMemo(
    () => evaluateAtkSlotStockWarnings(editSlots, masterAtkItems, editingReport || undefined),
    [editSlots, masterAtkItems, editingReport]
  );

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return folderReports.filter((r) => {
      if (selectedMonth !== 'ALL' && !(r.tanggalPermintaan || '').startsWith(selectedMonth)) {
        return false;
      }
      if (!q) return true;
      const slotMatch = extractSlotRows(r).some(
        (s) =>
          s.nama.toLowerCase().includes(q) ||
          s.satuan.toLowerCase().includes(q) ||
          (s.jumlah > 0 && String(s.jumlah).includes(q))
      );
      return (
        r.tanggalPermintaan.toLowerCase().includes(q) ||
        r.depoUnit.toLowerCase().includes(q) ||
        (r.keterangan || '').toLowerCase().includes(q) ||
        r.submittedByName.toLowerCase().includes(q) ||
        slotMatch
      );
    });
  }, [folderReports, selectedMonth, searchQuery]);

  const updateSlot = (idx: number, patch: Partial<AtkSlotDraft>) => {
    setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const handleSelectMasterForSlot = (idx: number, masterItem: MasterAtkItem) => {
    setSlots((prev) =>
      prev.map((s, i) => {
        if (i !== idx) return s;
        return {
          ...s,
          nama: masterItem.name,
          satuan: masterItem.defaultUnit ? masterItem.defaultUnit : s.satuan,
        };
      })
    );
  };

  const clearSlot = (idx: number) => {
    setSlots((prev) => prev.map((s, i) => (i === idx ? { nama: '', jumlah: '', satuan: '' } : s)));
  };

  const updateEditSlot = (idx: number, patch: Partial<AtkSlotDraft>) => {
    setEditSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const handleSelectMasterForEditSlot = (idx: number, masterItem: MasterAtkItem) => {
    setEditSlots((prev) =>
      prev.map((s, i) => {
        if (i !== idx) return s;
        return {
          ...s,
          nama: masterItem.name,
          satuan: masterItem.defaultUnit ? masterItem.defaultUnit : s.satuan,
        };
      })
    );
  };

  const clearEditSlot = (idx: number) => {
    setEditSlots((prev) =>
      prev.map((s, i) => (i === idx ? { nama: '', jumlah: '', satuan: '' } : s))
    );
  };

  const handleQuickPickMasterItem = (item: MasterAtkItem) => {
    setMasterError(null);
    setSlotNotice(null);
    const emptyIdx = slots.findIndex(
      (s) => !s.nama.trim() && !s.jumlah.trim() && !s.satuan
    );
    if (emptyIdx === -1) {
      setMasterError(
        'Semua baris 3.1 – 3.9 sudah terisi. Bersihkan salah satu baris sebelum menambahkan barang baru.'
      );
      return;
    }
    setSlots((prev) =>
      prev.map((s, i) =>
        i === emptyIdx
          ? {
              nama: item.name,
              jumlah: s.jumlah,
              satuan: item.defaultUnit || s.satuan,
            }
          : s
      )
    );
    setSlotNotice(`"${item.name}" dimasukkan ke baris 3.${emptyIdx + 1}.`);
  };

  const handleAddMasterAtk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const cleanName = newMasterName.trim();
    const cleanNote = newMasterNote.trim();
    const rawStock = newMasterStockQty.trim();
    const parsedStock = rawStock === '' ? NaN : Number(rawStock);
    if (!cleanName || cleanName.length > 120) {
      setMasterError('Nama barang wajib diisi (1–120 karakter).');
      return;
    }
    if (!Number.isInteger(parsedStock) || parsedStock < 0 || parsedStock > 1000000) {
      setMasterError('Jumlah masuk / stok barang wajib diisi (bilangan bulat 0–1.000.000).');
      return;
    }
    if (cleanNote.length > 120) {
      setMasterError('Catatan barang masuk maksimal 120 karakter.');
      return;
    }
    setMasterBusy(true);
    setMasterError(null);
    try {
      await onCreateMasterAtkItem({
        name: cleanName,
        defaultUnit: newMasterUnit,
        note: cleanNote,
        stockQty: parsedStock,
      });
      setNewMasterName('');
      setNewMasterStockQty('');
      setNewMasterUnit('');
      setNewMasterNote('');
    } catch (err) {
      setMasterError(
        err instanceof Error ? err.message : 'Gagal menambahkan barang ke master data ATK.'
      );
    } finally {
      setMasterBusy(false);
    }
  };

  const startEditMasterAtk = (item: MasterAtkItem) => {
    if (!isAdmin) return;
    setEditingMasterId(item.id);
    setEditMasterName(item.name);
    setEditMasterStockQty(
      String(typeof item.stockQty === 'number' && Number.isInteger(item.stockQty) ? item.stockQty : 0)
    );
    setEditMasterUnit(item.defaultUnit || '');
    setEditMasterNote(item.note || '');
    setConfirmDeleteMasterId(null);
    setMasterError(null);
  };

  const handleSaveMasterAtkEdit = async (itemId: string) => {
    if (!isAdmin) return;
    const cleanName = editMasterName.trim();
    const cleanNote = editMasterNote.trim();
    const rawStock = editMasterStockQty.trim();
    const parsedStock = rawStock === '' ? NaN : Number(rawStock);
    if (!cleanName || cleanName.length > 120) {
      setMasterError('Nama barang wajib diisi (1–120 karakter).');
      return;
    }
    if (!Number.isInteger(parsedStock) || parsedStock < 0 || parsedStock > 1000000) {
      setMasterError('Jumlah stok barang harus bilangan bulat 0–1.000.000.');
      return;
    }
    if (cleanNote.length > 120) {
      setMasterError('Catatan barang masuk maksimal 120 karakter.');
      return;
    }
    setSavingMasterId(itemId);
    setMasterError(null);
    try {
      await onUpdateMasterAtkItem(itemId, {
        name: cleanName,
        defaultUnit: editMasterUnit,
        note: cleanNote,
        stockQty: parsedStock,
      });
      setEditingMasterId(null);
    } catch (err) {
      setMasterError(
        err instanceof Error ? err.message : 'Gagal memperbarui barang master data ATK.'
      );
    } finally {
      setSavingMasterId(null);
    }
  };

  const handleConfirmDeleteMasterAtk = async (item: MasterAtkItem) => {
    if (!isAdmin) return;
    setDeletingMasterId(item.id);
    setMasterError(null);
    try {
      await onDeleteMasterAtkItem(item);
      setConfirmDeleteMasterId(null);
    } catch (err) {
      setMasterError(
        err instanceof Error ? err.message : 'Gagal menghapus barang dari master data ATK.'
      );
    } finally {
      setDeletingMasterId(null);
    }
  };

  const resetForm = () => {
    setTanggalPermintaan(getTodayYmd());
    setDepoUnit('');
    setSlots(makeEmptySlotDrafts());
    setKeterangan('');
    setFormError(null);
    setSlotNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDate = tanggalPermintaan.trim();
    const cleanDepo = depoUnit.trim();
    const cleanNote = keterangan.trim();

    if (cleanDate.length < 4 || cleanDate.length > 20) {
      setFormError('1. Tanggal Permintaan wajib diisi.');
      return;
    }
    if (cleanDepo.length < 2 || cleanDepo.length > 100) {
      setFormError('2. Depo / Unit Farmasi wajib diisi (2–100 karakter).');
      return;
    }
    if (cleanNote.length > 500) {
      setFormError('4. Keterangan maksimal 500 karakter.');
      return;
    }

    const parsedSlots = draftsToSlotPayload(slots);
    if (!parsedSlots.ok) {
      setFormError(parsedSlots.error);
      return;
    }

    if (mainStockEvaluation.exceededItems.length > 0) {
      const details = mainStockEvaluation.exceededItems
        .map(
          (item) =>
            `"${item.name}" (diminta ${item.requested}${item.unit ? ' ' + item.unit : ''}, stok tersedia ${item.available}${item.unit ? ' ' + item.unit : ''})`
        )
        .join('; ');
      setFormError(
        `Peringatan: Barang yang diminta melebihi stok di Master Data ATK — ${details}.`
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await onCreateReport({
        folderId,
        tanggalPermintaan: cleanDate,
        depoUnit: cleanDepo,
        ...parsedSlots.data,
        keterangan: cleanNote,
      });
      resetForm();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan formulir permintaan barang.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (item: AtkRequestReportItem) => {
    setEditingReport(item);
    setEditTanggal(item.tanggalPermintaan || getTodayYmd());
    setEditDepoUnit(item.depoUnit || '');
    setEditSlots(
      extractSlotRows(item).map((s) => ({
        nama: s.nama,
        jumlah: s.jumlah > 0 ? String(s.jumlah) : '',
        satuan: s.satuan,
      }))
    );
    setEditKeterangan(item.keterangan || '');
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReport) return;

    const cleanDate = editTanggal.trim();
    const cleanDepo = editDepoUnit.trim();
    const cleanNote = editKeterangan.trim();

    if (cleanDate.length < 4 || cleanDate.length > 20) {
      setEditError('1. Tanggal Permintaan wajib diisi.');
      return;
    }
    if (cleanDepo.length < 2 || cleanDepo.length > 100) {
      setEditError('2. Depo / Unit Farmasi wajib diisi (2–100 karakter).');
      return;
    }
    if (cleanNote.length > 500) {
      setEditError('4. Keterangan maksimal 500 karakter.');
      return;
    }

    const parsedSlots = draftsToSlotPayload(editSlots);
    if (!parsedSlots.ok) {
      setEditError(parsedSlots.error);
      return;
    }

    if (editStockEvaluation.exceededItems.length > 0) {
      const details = editStockEvaluation.exceededItems
        .map(
          (item) =>
            `"${item.name}" (diminta ${item.requested}${item.unit ? ' ' + item.unit : ''}, stok tersedia ${item.available}${item.unit ? ' ' + item.unit : ''})`
        )
        .join('; ');
      setEditError(
        `Peringatan: Perubahan permintaan melebihi stok di Master Data ATK — ${details}.`
      );
      return;
    }

    setEditBusy(true);
    setEditError(null);
    try {
      await onUpdateReport(editingReport.id, {
        tanggalPermintaan: cleanDate,
        depoUnit: cleanDepo,
        ...parsedSlots.data,
        keterangan: cleanNote,
      });
      setEditingReport(null);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Gagal memperbarui formulir permintaan barang.'
      );
    } finally {
      setEditBusy(false);
    }
  };

  const handleConfirmDelete = async (item: AtkRequestReportItem) => {
    setDeletingId(item.id);
    setListError(null);
    try {
      await onDeleteReport(item);
      setConfirmDeleteId(null);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : 'Gagal menghapus data permintaan barang.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportAll = async () => {
    if (filteredReports.length === 0 || exportingAll) return;
    setExportingAll(true);
    setListError(null);
    try {
      await downloadAtkRequestsExcelAll(
        folderId,
        searchQuery,
        selectedMonth === 'ALL' ? '' : selectedMonth
      );
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Gagal mengunduh Excel.');
    } finally {
      setExportingAll(false);
    }
  };

  const handleExportSingle = async (item: AtkRequestReportItem) => {
    if (exportingSingleId) return;
    setExportingSingleId(item.id);
    setListError(null);
    try {
      const safeUnit = item.depoUnit
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 28);
      await downloadAtkRequestExcelSingle(
        item.id,
        `permintaan-barang-${safeUnit || 'unit'}-${item.tanggalPermintaan}.xlsx`
      );
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Gagal mengunduh Excel.');
    } finally {
      setExportingSingleId(null);
    }
  };

  const depoListId = `atk-depo-list-${folderId}`;
  const filledDraftCount = slots.filter(
    (s) => s.nama.trim() || s.jumlah.trim() || s.satuan
  ).length;

  return (
    <div className="space-y-6">
      <datalist id={depoListId}>
        {depoSuggestions.map((opt) => (
          <option key={opt} value={opt} />
        ))}
      </datalist>

      {/* MASTER DATA BARANG PERMINTAAN ATK (KHUSUS ADMIN) */}
      {isAdmin && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <PackagePlus className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Master Data Barang Permintaan ATK
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {masterAtkItems.length} barang
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800/70 text-[11px] font-semibold text-blue-800 dark:text-blue-300">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Khusus Admin</span>
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Catat barang ATK masuk beserta jumlah stok. Stok otomatis berkurang saat ada Permintaan ATK.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowMasterPanel((prev) => !prev)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{showMasterPanel ? 'Sembunyikan Master Data' : 'Kelola Master Data'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${showMasterPanel ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {showMasterPanel && (
          <div className="p-6 space-y-5">
            {masterError && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{masterError}</span>
              </div>
            )}

            {/* Form Tambah Barang Masuk */}
            <form
              onSubmit={handleAddMasterAtk}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3"
            >
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Tambah Barang Masuk ke Master Data ATK
              </p>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                <div className="md:col-span-4">
                  <label
                    htmlFor="new-master-atk-name"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Nama Barang <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="new-master-atk-name"
                    type="text"
                    required
                    maxLength={120}
                    value={newMasterName}
                    onChange={(e) => setNewMasterName(e.target.value)}
                    placeholder="Contoh: Kertas HVS A4 70gr..."
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="md:col-span-2">
                  <label
                    htmlFor="new-master-atk-stock"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Jumlah Masuk <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="new-master-atk-stock"
                    type="number"
                    required
                    min={0}
                    max={1000000}
                    step={1}
                    value={newMasterStockQty}
                    onChange={(e) => setNewMasterStockQty(e.target.value)}
                    placeholder="Stok masuk"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="md:col-span-2">
                  <label
                    htmlFor="new-master-atk-unit"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Satuan Default
                  </label>
                  <select
                    id="new-master-atk-unit"
                    value={newMasterUnit}
                    onChange={(e) => setNewMasterUnit(e.target.value as AtkUnitSlotValue)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">Fleksibel</option>
                    {ATK_UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label
                    htmlFor="new-master-atk-note"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Catatan Barang Masuk
                  </label>
                  <input
                    id="new-master-atk-note"
                    type="text"
                    maxLength={120}
                    value={newMasterNote}
                    onChange={(e) => setNewMasterNote(e.target.value)}
                    placeholder="Opsional (rak / ket.)"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="md:col-span-2">
                  <button
                    type="submit"
                    disabled={masterBusy}
                    className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-3 text-xs font-semibold text-white cursor-pointer transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{masterBusy ? 'Menyimpan...' : 'Tambah'}</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Daftar Master Data Barang ATK */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Daftar Barang Tersedia ({filteredMasterAtkItems.length})
                </p>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={masterSearch}
                    onChange={(e) => setMasterSearch(e.target.value)}
                    placeholder="Cari barang di master data..."
                    className="min-h-[38px] w-full sm:w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 pl-8 pr-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {filteredMasterAtkItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {masterAtkItems.length === 0
                    ? 'Belum ada barang di Master Data ATK. Tambahkan barang masuk menggunakan form di atas.'
                    : 'Tidak ada barang di master data yang cocok dengan pencarian.'}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                  {filteredMasterAtkItems.map((item, idx) => {
                    const isEditing = editingMasterId === item.id;
                    const isConfirmDelete = confirmDeleteMasterId === item.id;
                    const isSaving = savingMasterId === item.id;
                    const isDeleting = deletingMasterId === item.id;
                    const itemStock =
                      typeof item.stockQty === 'number' && Number.isInteger(item.stockQty)
                        ? item.stockQty
                        : 0;

                    if (isEditing) {
                      return (
                        <div
                          key={item.id}
                          className="p-3 bg-blue-50/40 dark:bg-blue-950/20 grid grid-cols-1 md:grid-cols-12 gap-2 items-center"
                        >
                          <div className="md:col-span-4">
                            <input
                              type="text"
                              maxLength={120}
                              value={editMasterName}
                              onChange={(e) => setEditMasterName(e.target.value)}
                              placeholder="Nama barang..."
                              className="w-full min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <input
                              type="number"
                              min={0}
                              max={1000000}
                              step={1}
                              aria-label="Jumlah stok barang"
                              value={editMasterStockQty}
                              onChange={(e) => setEditMasterStockQty(e.target.value)}
                              placeholder="Stok"
                              className="w-full min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-mono tabular-nums"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <select
                              value={editMasterUnit}
                              onChange={(e) =>
                                setEditMasterUnit(e.target.value as AtkUnitSlotValue)
                              }
                              className="w-full min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                            >
                              <option value="">Fleksibel</option>
                              {ATK_UNIT_OPTIONS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="md:col-span-2">
                            <input
                              type="text"
                              maxLength={120}
                              value={editMasterNote}
                              onChange={(e) => setEditMasterNote(e.target.value)}
                              placeholder="Catatan..."
                              className="w-full min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                            />
                          </div>
                          <div className="md:col-span-2 flex items-center justify-end gap-1">
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => handleSaveMasterAtkEdit(item.id)}
                              className="min-h-[34px] rounded-lg bg-blue-700 hover:bg-blue-800 px-2.5 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              {isSaving ? 'Simpan...' : 'Simpan'}
                            </button>
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => setEditingMasterId(null)}
                              className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      );
                    }

                    const totalRequestedForItem =
                      requestedQtyByItemKey.get(normalizeAtkItemKey(item.name)) || 0;

                    return (
                      <div
                        key={item.id}
                        className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <div className="min-w-0 flex items-start gap-2.5">
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums mt-0.5 w-5 shrink-0">
                            {idx + 1}.
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white break-words">
                                {item.name}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                                  itemStock <= 0
                                    ? 'bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
                                    : 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {itemStock <= 0
                                  ? `Stok Habis (0${item.defaultUnit ? ' ' + item.defaultUnit : ''})`
                                  : `Stok: ${itemStock}${item.defaultUnit ? ' ' + item.defaultUnit : ''}`}
                              </span>
                              {totalRequestedForItem > 0 && (
                                <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 text-[10px] font-mono font-bold text-blue-700 dark:text-blue-300">
                                  Diminta: {totalRequestedForItem}
                                  {item.defaultUnit ? ` ${item.defaultUnit}` : ''}
                                </span>
                              )}
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
                                {item.defaultUnit || 'Fleksibel'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.note ? `${item.note} · ` : ''}
                              Oleh {item.createdByName || 'Pegawai'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-1 shrink-0">
                          {isConfirmDelete ? (
                            <>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => handleConfirmDeleteMasterAtk(item)}
                                className="min-h-[32px] rounded-lg bg-red-600 hover:bg-red-700 px-2.5 text-[11px] font-semibold text-white cursor-pointer"
                              >
                                {isDeleting ? 'Hapus...' : 'Ya, Hapus'}
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteMasterId(null)}
                                className="min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                              >
                                Batal
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleQuickPickMasterItem(item)}
                                title={`Masukkan ${item.name} ke formulir permintaan`}
                                className="min-h-[32px] inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-2.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Pilih</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditMasterAtk(item)}
                                title={`Edit ${item.name}`}
                                aria-label={`Edit ${item.name}`}
                                className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteMasterId(item.id);
                                  setEditingMasterId(null);
                                }}
                                title={`Hapus ${item.name} dari master data`}
                                aria-label={`Hapus ${item.name}`}
                                className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
        </div>
      )}

      {/* FORM ISIAN PERMINTAAN BARANG */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-visible">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Form Isian Permintaan Barang — {folderName}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Isi tanggal permintaan, depo/unit farmasi, daftar barang (3.1 – 3.9), dan keterangan.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowMasterPanel((prev) => !prev)}
                className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer inline-flex items-center gap-1"
              >
                <PackagePlus className="w-3.5 h-3.5" />
                <span>Master Barang ({masterAtkItems.length})</span>
              </button>
            )}
            <span className="text-xs font-mono tabular-nums px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {filledDraftCount}/9 baris terisi
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {formError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {slotNotice && (
            <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/40 px-3.5 py-2.5 text-xs text-blue-800 dark:text-blue-200 flex items-center justify-between gap-2">
              <span>{slotNotice}</span>
              <button
                type="button"
                onClick={() => setSlotNotice(null)}
                className="text-blue-600 dark:text-blue-300 hover:text-blue-800 cursor-pointer"
                aria-label="Tutup notifikasi"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 1. TANGGAL PERMINTAAN & 2. DEPO / UNIT FARMASI */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="atk-tanggal"
                className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200 mb-1.5"
              >
                1. TANGGAL PERMINTAAN <span className="text-red-500">*</span>
              </label>
              <input
                id="atk-tanggal"
                type="date"
                required
                value={tanggalPermintaan}
                onChange={(e) => setTanggalPermintaan(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="atk-depo-unit"
                className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200 mb-1.5"
              >
                2. DEPO / UNIT FARMASI <span className="text-red-500">*</span>
              </label>
              <input
                id="atk-depo-unit"
                type="text"
                required
                minLength={2}
                maxLength={100}
                list={depoListId}
                value={depoUnit}
                onChange={(e) => setDepoUnit(e.target.value)}
                placeholder="Pilih atau ketik Depo / Unit Farmasi..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* 3. PERMINTAAN (3.1 - 3.9) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200">
                3. PERMINTAAN <span className="text-red-500">*</span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Minimal isi 1 baris barang (3.1 – 3.9). Pilihan satuan: PAK, PCS, ROLL, RIM.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-visible">
              {/* Header Bar Desktop */}
              <div className="hidden md:grid md:grid-cols-12 gap-3 px-4 py-2.5 bg-slate-50 dark:bg-slate-950 rounded-t-xl text-[11px] font-bold tracking-wide text-slate-500 dark:text-slate-400">
                <div className="col-span-1">No</div>
                <div className="col-span-6">Nama Barang (Master Data ATK)</div>
                <div className="col-span-2">Jumlah Permintaan</div>
                <div className="col-span-2">Satuan Barang</div>
                <div className="col-span-1 text-right">Hapus</div>
              </div>

              {slots.map((slot, idx) => {
                const code = `3.${idx + 1}`;
                const hasValue = Boolean(slot.nama || slot.jumlah || slot.satuan);
                const slotStock = mainStockEvaluation.bySlotIndex.get(idx);
                const isExceeded = Boolean(slotStock?.exceeded);
                return (
                  <div
                    key={code}
                    className={`p-3 md:px-4 md:py-2.5 ${
                      isExceeded
                        ? 'bg-red-50/70 dark:bg-red-950/25'
                        : hasValue
                        ? 'bg-blue-50/30 dark:bg-blue-950/10'
                        : ''
                    } ${idx === slots.length - 1 ? 'rounded-b-xl' : ''}`}
                  >
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 md:items-center">
                      <div className="md:col-span-1 flex items-center justify-between">
                        <span className="inline-flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-1 text-xs font-bold font-mono text-slate-700 dark:text-slate-200">
                          {code}
                        </span>
                        {hasValue && (
                          <button
                            type="button"
                            onClick={() => clearSlot(idx)}
                            className="md:hidden text-xs font-semibold text-slate-400 hover:text-red-600 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Bersihkan</span>
                          </button>
                        )}
                      </div>

                      <div className="md:col-span-6">
                        <label htmlFor={`atk-item-nama-${idx}`} className="sr-only">
                          {code} Nama Barang
                        </label>
                        <AtkItemCombobox
                          id={`atk-item-nama-${idx}`}
                          value={slot.nama}
                          placeholder={`${code} Pilih atau ketik Nama Barang...`}
                          masterItems={masterAtkItems}
                          historicalNames={itemNameSuggestions}
                          isAdmin={isAdmin}
                          onChange={(nextName) => updateSlot(idx, { nama: nextName })}
                          onSelectMasterItem={(masterItem) =>
                            handleSelectMasterForSlot(idx, masterItem)
                          }
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2 md:contents">
                        <div className="md:col-span-2">
                          <label htmlFor={`atk-item-jumlah-${idx}`} className="sr-only">
                            {code} Jumlah Permintaan
                          </label>
                          <input
                            id={`atk-item-jumlah-${idx}`}
                            type="number"
                            min={1}
                            max={1000000}
                            step={1}
                            value={slot.jumlah}
                            onChange={(e) => updateSlot(idx, { jumlah: e.target.value })}
                            placeholder="Jumlah"
                            className={`w-full min-h-[40px] rounded-xl border bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 ${
                              isExceeded
                                ? 'border-red-500 dark:border-red-500 text-red-700 dark:text-red-300 focus:ring-red-600'
                                : 'border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-blue-600'
                            }`}
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label htmlFor={`atk-item-satuan-${idx}`} className="sr-only">
                            {code} Satuan Barang
                          </label>
                          <select
                            id={`atk-item-satuan-${idx}`}
                            value={slot.satuan}
                            onChange={(e) =>
                              updateSlot(idx, { satuan: e.target.value as AtkUnitSlotValue })
                            }
                            className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                          >
                            <option value="">Satuan...</option>
                            {ATK_UNIT_OPTIONS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="hidden md:flex md:col-span-1 justify-end">
                        {hasValue ? (
                          <button
                            type="button"
                            onClick={() => clearSlot(idx)}
                            title={`Bersihkan baris ${code}`}
                            aria-label={`Bersihkan baris ${code}`}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        ) : (
                          <span className="text-xs text-slate-300 dark:text-slate-700">—</span>
                        )}
                      </div>
                    </div>

                    {slotStock && (
                      <div className="mt-1.5 md:pl-[calc(8.333333%+0.625rem)]">
                        {slotStock.exceeded ? (
                          <p className="text-xs font-semibold text-red-600 dark:text-red-400 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Peringatan: Permintaan &quot;{slotStock.masterItem.name}&quot; melebihi stok master data (diminta {slotStock.totalRequested}
                              {slotStock.masterItem.defaultUnit ? ` ${slotStock.masterItem.defaultUnit}` : ''}, stok tersedia {slotStock.available}
                              {slotStock.masterItem.defaultUnit ? ` ${slotStock.masterItem.defaultUnit}` : ''}).
                            </span>
                          </p>
                        ) : slotStock.outOfStock ? (
                          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Stok master data saat ini habis (0). Pengajuan tidak dapat melebihi stok tersedia.
                            </span>
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Stok master data tersedia:{' '}
                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                              {slotStock.available}
                              {slotStock.masterItem.defaultUnit ? ` ${slotStock.masterItem.defaultUnit}` : ''}
                            </span>
                            {slotStock.totalRequested > 0 && (
                              <>
                                {' '}
                                · Sisa setelah permintaan:{' '}
                                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                                  {slotStock.available - slotStock.totalRequested}
                                </span>
                              </>
                            )}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. KETERANGAN */}
          <div>
            <label
              htmlFor="atk-keterangan"
              className="block text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200 mb-1.5"
            >
              4. KETERANGAN
            </label>
            <textarea
              id="atk-keterangan"
              rows={3}
              maxLength={500}
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Isi keterangan tambahan bila diperlukan (misal prioritas, keperluan, pemohon)..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
            />
            <p className="mt-1 text-[11px] text-slate-400 text-right font-mono tabular-nums">
              {keterangan.length}/500
            </p>
          </div>

          {mainStockEvaluation.exceededItems.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 p-3.5 text-xs text-red-800 dark:text-red-200 space-y-1"
            >
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                <span>Peringatan: Jumlah Permintaan Melebihi Stok Master Data ATK</span>
              </div>
              <ul className="list-disc pl-6 space-y-0.5">
                {mainStockEvaluation.exceededItems.map((ex) => (
                  <li key={ex.name}>
                    <span className="font-semibold">{ex.name}</span>: diminta{' '}
                    <span className="font-mono font-bold">{ex.requested}</span>
                    {ex.unit ? ` ${ex.unit}` : ''}, stok tersedia{' '}
                    <span className="font-mono font-bold">{ex.available}</span>
                    {ex.unit ? ` ${ex.unit}` : ''}.
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center justify-end gap-2.5">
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
              disabled={submitting || mainStockEvaluation.exceededItems.length > 0}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{submitting ? 'Menyimpan...' : 'Simpan Permintaan'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* DAFTAR & REKAP PERMINTAAN BARANG */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Daftar Permintaan Barang — {folderName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Menampilkan {filteredReports.length} dari {folderReports.length} permintaan tersimpan
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              aria-label="Filter bulan permintaan"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="ALL">Semua Bulan ({folderReports.length})</option>
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthLabel(ym)}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari depo/unit, nama barang..."
                className="min-h-[40px] w-56 sm:w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 pl-8 pr-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {filteredReports.length > 0 && (
              <button
                type="button"
                disabled={exportingAll}
                onClick={handleExportAll}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 px-3.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{exportingAll ? 'Menyiapkan Excel...' : 'Unduh Excel (.xlsx)'}</span>
              </button>
            )}
          </div>
        </div>

        {listError && (
          <div className="mx-6 mt-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{listError}</span>
          </div>
        )}

        {filteredReports.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {folderReports.length === 0
              ? 'Belum ada data permintaan barang pada folder ini. Isi formulir di atas untuk mencatat permintaan pertama.'
              : 'Tidak ada data permintaan yang cocok dengan filter bulan/pencarian.'}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 pl-6 pr-3 whitespace-nowrap">1. Tanggal</th>
                    <th className="py-3 px-3">2. Depo / Unit Farmasi</th>
                    <th className="py-3 px-3">3. Permintaan Barang (3.1 – 3.9)</th>
                    <th className="py-3 px-3">4. Keterangan</th>
                    <th className="py-3 px-3">Pemohon</th>
                    <th className="py-3 pl-3 pr-6 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredReports.map((item) => {
                    const activeItems = extractSlotRows(item).filter((s) => Boolean(s.nama));
                    const isConfirmingDelete = isAdmin && confirmDeleteId === item.id;
                    const isBusyDelete = deletingId === item.id;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-3.5 pl-6 pr-3 font-mono tabular-nums text-xs text-slate-800 dark:text-slate-200 whitespace-nowrap align-top">
                          {formatDateIdShort(item.tanggalPermintaan)}
                        </td>
                        <td className="py-3.5 px-3 font-semibold text-slate-900 dark:text-white align-top">
                          {item.depoUnit}
                        </td>
                        <td className="py-3.5 px-3 align-top">
                          <ul className="space-y-1">
                            {activeItems.map((row) => (
                              <li
                                key={row.code}
                                className="text-xs text-slate-700 dark:text-slate-200 flex items-baseline gap-2"
                              >
                                <span className="font-mono font-bold text-blue-700 dark:text-blue-400 shrink-0">
                                  {row.code}
                                </span>
                                <span className="font-medium break-words">{row.nama}</span>
                                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                                  — {row.jumlah} {row.satuan}
                                </span>
                              </li>
                            ))}
                          </ul>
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
                        <td className="py-3.5 pl-3 pr-6 text-right align-top">
                          {isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusyDelete}
                                onClick={() => handleConfirmDelete(item)}
                                className="min-h-[34px] rounded-lg bg-red-600 px-2.5 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                              >
                                {isBusyDelete ? 'Hapus...' : 'Ya, Hapus'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusyDelete}
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={exportingSingleId === item.id}
                                onClick={() => handleExportSingle(item)}
                                title="Unduh form permintaan (.xlsx)"
                                aria-label={`Unduh Excel permintaan ${item.depoUnit}`}
                                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Excel</span>
                              </button>
                              {isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(item)}
                                    title="Edit permintaan"
                                    aria-label="Edit permintaan"
                                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(item.id)}
                                    title="Hapus permintaan"
                                    aria-label="Hapus permintaan"
                                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredReports.map((item) => {
                const activeItems = extractSlotRows(item).filter((s) => Boolean(s.nama));
                const isConfirmingDelete = isAdmin && confirmDeleteId === item.id;
                const isBusyDelete = deletingId === item.id;

                return (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatDateIdShort(item.tanggalPermintaan)}
                        </p>
                        <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {item.depoUnit}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={exportingSingleId === item.id}
                          onClick={() => handleExportSingle(item)}
                          className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Excel</span>
                        </button>
                        {isAdmin && !isConfirmingDelete && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              aria-label="Edit permintaan"
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label="Hapus permintaan"
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5">
                      {activeItems.map((row) => (
                        <div
                          key={row.code}
                          className="text-xs flex items-baseline justify-between gap-2"
                        >
                          <span className="text-slate-800 dark:text-slate-200 break-words">
                            <span className="font-mono font-bold text-blue-700 dark:text-blue-400 mr-1.5">
                              {row.code}
                            </span>
                            {row.nama}
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                            {row.jumlah} {row.satuan}
                          </span>
                        </div>
                      ))}
                    </div>

                    {item.keterangan && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
                        Ket: {item.keterangan}
                      </p>
                    )}

                    {isConfirmingDelete && (
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isBusyDelete}
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={isBusyDelete}
                          onClick={() => handleConfirmDelete(item)}
                          className="min-h-[36px] rounded-lg bg-red-600 px-3 text-xs font-semibold text-white cursor-pointer"
                        >
                          {isBusyDelete ? 'Menghapus...' : 'Ya, Hapus'}
                        </button>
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

      {/* MODAL EDIT PERMINTAAN BARANG (KHUSUS ADMIN) */}
      {isAdmin && editingReport && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !editBusy && setEditingReport(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Edit Permintaan Barang
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {editingReport.depoUnit} · {formatDateIdShort(editingReport.tanggalPermintaan)}
                </p>
              </div>
              <button
                type="button"
                disabled={editBusy}
                onClick={() => setEditingReport(null)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Tutup modal edit"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4 overflow-y-auto">
              {editError && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="edit-atk-tanggal"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    1. TANGGAL PERMINTAAN <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="edit-atk-tanggal"
                    type="date"
                    required
                    value={editTanggal}
                    onChange={(e) => setEditTanggal(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-atk-depo"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    2. DEPO / UNIT FARMASI <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="edit-atk-depo"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    list={depoListId}
                    value={editDepoUnit}
                    onChange={(e) => setEditDepoUnit(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  3. PERMINTAAN (3.1 – 3.9)
                </p>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {editSlots.map((slot, idx) => {
                    const code = `3.${idx + 1}`;
                    const hasValue = Boolean(slot.nama || slot.jumlah || slot.satuan);
                    const slotStock = editStockEvaluation.bySlotIndex.get(idx);
                    const isExceeded = Boolean(slotStock?.exceeded);
                    return (
                      <div
                        key={code}
                        className={`p-2.5 ${isExceeded ? 'bg-red-50/70 dark:bg-red-950/25' : ''}`}
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <div className="sm:col-span-1 flex items-center justify-between">
                            <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
                              {code}
                            </span>
                            {hasValue && (
                              <button
                                type="button"
                                onClick={() => clearEditSlot(idx)}
                                className="sm:hidden text-xs text-red-600 cursor-pointer"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                          <div className="sm:col-span-6">
                            <AtkItemCombobox
                              id={`edit-atk-item-nama-${idx}`}
                              compact
                              value={slot.nama}
                              placeholder={`${code} Pilih atau ketik Nama Barang...`}
                              masterItems={masterAtkItems}
                              historicalNames={itemNameSuggestions}
                              isAdmin={isAdmin}
                              onChange={(nextName) => updateEditSlot(idx, { nama: nextName })}
                              onSelectMasterItem={(masterItem) =>
                                handleSelectMasterForEditSlot(idx, masterItem)
                              }
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <input
                              type="number"
                              min={1}
                              max={1000000}
                              step={1}
                              value={slot.jumlah}
                              onChange={(e) => updateEditSlot(idx, { jumlah: e.target.value })}
                              placeholder="Jumlah"
                              className={`w-full min-h-[38px] rounded-lg border bg-white dark:bg-slate-950 px-2.5 text-xs font-mono ${
                                isExceeded
                                  ? 'border-red-500 text-red-700 dark:text-red-300'
                                  : 'border-slate-200 dark:border-slate-700'
                              }`}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <select
                              value={slot.satuan}
                              onChange={(e) =>
                                updateEditSlot(idx, { satuan: e.target.value as AtkUnitSlotValue })
                              }
                              className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                            >
                              <option value="">Satuan...</option>
                              {ATK_UNIT_OPTIONS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="hidden sm:flex sm:col-span-1 justify-end">
                            {hasValue && (
                              <button
                                type="button"
                                onClick={() => clearEditSlot(idx)}
                                className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                                aria-label={`Bersihkan ${code}`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {slotStock && (
                          <div className="mt-1 sm:pl-[calc(8.333333%+0.5rem)]">
                            {slotStock.exceeded ? (
                              <p className="text-[11px] font-semibold text-red-600 dark:text-red-400 flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                <span>
                                  Melebihi stok (diminta {slotStock.totalRequested}, tersedia {slotStock.available}
                                  {slotStock.masterItem.defaultUnit ? ` ${slotStock.masterItem.defaultUnit}` : ''})
                                </span>
                              </p>
                            ) : (
                              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                Stok tersedia (termasuk alokasi laporan ini):{' '}
                                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                  {slotStock.available}
                                  {slotStock.masterItem.defaultUnit ? ` ${slotStock.masterItem.defaultUnit}` : ''}
                                </span>
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-atk-keterangan"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                >
                  4. KETERANGAN
                </label>
                <textarea
                  id="edit-atk-keterangan"
                  rows={2}
                  maxLength={500}
                  value={editKeterangan}
                  onChange={(e) => setEditKeterangan(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>

              {editStockEvaluation.exceededItems.length > 0 && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 p-3 text-xs text-red-800 dark:text-red-200 space-y-1"
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                    <span>Peringatan: Perubahan Melebihi Stok Master Data ATK</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {editStockEvaluation.exceededItems.map((ex) => (
                      <li key={ex.name}>
                        <span className="font-semibold">{ex.name}</span>: diminta{' '}
                        <span className="font-mono font-bold">{ex.requested}</span>
                        {ex.unit ? ` ${ex.unit}` : ''}, stok tersedia{' '}
                        <span className="font-mono font-bold">{ex.available}</span>
                        {ex.unit ? ` ${ex.unit}` : ''}.
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={editBusy}
                  onClick={() => setEditingReport(null)}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editBusy || editStockEvaluation.exceededItems.length > 0}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{editBusy ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
