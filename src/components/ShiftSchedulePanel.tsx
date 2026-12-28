import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  DEPO_SHIFT_UNITS,
  SHIFT_CODES,
  SHIFT_CODE_LABELS,
  doesEmployeeNameMatchShift,
  extractMonthAbsenceOverrides,
  formatMonthYmLabelId,
  getDaysInMonthYm,
  isCutiBersamaInMonthYm,
  isRedHolidayInMonthYm,
  isSundayInMonthYm,
  type EmployeeAbsenceReportItem,
  type ShiftAbsenceOverride,
  type ShiftCode,
  type ShiftCodeCell,
  type ShiftScheduleItem,
} from '../types/vault';
import { downloadShiftScheduleExcel } from '../lib/vaultApi';

interface ShiftSchedulePanelProps {
  schedules: ShiftScheduleItem[];
  absenceReports?: EmployeeAbsenceReportItem[];
  isAdmin: boolean;
  masterEmployeeNames: string[];
  onCreateRow: (payload: {
    monthYm: string;
    depoUnit: string;
    employeeName: string;
    days: ShiftCodeCell[];
  }) => Promise<void>;
  onUpdateRow: (
    scheduleId: string,
    payload: Partial<Pick<ShiftScheduleItem, 'depoUnit' | 'employeeName' | 'days'>>
  ) => Promise<void>;
  onDeleteRow: (item: ShiftScheduleItem) => Promise<void>;
  onCloneMonth: (sourceMonthYm: string, targetMonthYm: string) => Promise<void>;
  onSeedNovember2026: () => Promise<void>;
}

const SHIFT_CELL_STYLES: Record<ShiftCode, string> = {
  P: 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100',
  S: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200',
  M: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200',
  OF: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
  L: 'bg-red-600 text-white',
  C: 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200',
  SK: 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200',
  MID: 'bg-violet-100 dark:bg-violet-950/70 text-violet-800 dark:text-violet-200',
  CB: 'bg-lime-500 text-slate-950',
};

const SHIFT_BADGE_LEGEND: Array<{ code: ShiftCode; label: string; badgeClass: string }> = [
  { code: 'P', label: 'Pagi', badgeClass: 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border-slate-300 dark:border-slate-600' },
  { code: 'S', label: 'Siang', badgeClass: 'bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-800' },
  { code: 'M', label: 'Malam', badgeClass: 'bg-indigo-100 dark:bg-indigo-950 text-indigo-900 dark:text-indigo-200 border-indigo-300 dark:border-indigo-800' },
  { code: 'OF', label: 'Lepas', badgeClass: 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700' },
  { code: 'L', label: 'Libur', badgeClass: 'bg-red-600 text-white border-red-700' },
  { code: 'C', label: 'Cuti', badgeClass: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800' },
  { code: 'SK', label: 'Sakit', badgeClass: 'bg-rose-100 dark:bg-rose-950 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-800' },
  { code: 'MID', label: 'Middle', badgeClass: 'bg-violet-100 dark:bg-violet-950 text-violet-900 dark:text-violet-200 border-violet-300 dark:border-violet-800' },
  { code: 'CB', label: 'Cuti Bersama', badgeClass: 'bg-lime-500 text-slate-950 border-lime-600' },
];

export const ShiftSchedulePanel: React.FC<ShiftSchedulePanelProps> = ({
  schedules,
  absenceReports = [],
  isAdmin,
  masterEmployeeNames,
  onCreateRow,
  onUpdateRow,
  onDeleteRow,
  onCloneMonth,
  onSeedNovember2026,
}) => {
  const availableMonths = useMemo(() => {
    const set = new Set<string>(['2026-11', '2026-12', '2027-01']);
    schedules.forEach((s) => {
      if (/^\d{4}-\d{2}$/.test(s.monthYm)) {
        set.add(s.monthYm);
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [schedules]);

  const nowDate = useMemo(() => new Date(), []);
  const todayYm = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
  const todayDay = nowDate.getDate();

  const [selectedMonth, setSelectedMonth] = useState<string>('2027-01');
  const [selectedDay, setSelectedDay] = useState<number>(() =>
    todayYm === '2027-01' ? Math.min(Math.max(1, todayDay), 31) : 1
  );
  const [selectedDepo, setSelectedDepo] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Active cell editor modal/bar
  const [editingCell, setEditingCell] = useState<{
    row: ShiftScheduleItem;
    dayIndex: number;
  } | null>(null);
  const [savingCell, setSavingCell] = useState(false);

  // Add employee row form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newEmployeeName, setNewEmployeeName] = useState('');
  const [newDepoUnit, setNewDepoUnit] = useState<string>('Depo Farmasi IGD');
  const [newDefaultShift, setNewDefaultShift] = useState<ShiftCode>('P');
  const [creatingRow, setCreatingRow] = useState(false);

  // Edit row metadata (name / depo)
  const [editingRowMeta, setEditingRowMeta] = useState<ShiftScheduleItem | null>(null);
  const [editMetaName, setEditMetaName] = useState('');
  const [editMetaDepo, setEditMetaDepo] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);

  // Clone new month form
  const [showCloneForm, setShowCloneForm] = useState(false);
  const [cloneTargetMonth, setCloneTargetMonth] = useState('2027-02');
  const [cloningMonth, setCloningMonth] = useState(false);
  const [restoringSeed, setRestoringSeed] = useState(false);

  // Two-step delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const activeMonth = availableMonths.includes(selectedMonth)
    ? selectedMonth
    : availableMonths[0] || '2027-01';

  const daysInMonth = useMemo(() => getDaysInMonthYm(activeMonth), [activeMonth]);
  const dayNumbers = useMemo(
    () => Array.from({ length: daysInMonth }, (_, i) => i + 1),
    [daysInMonth]
  );
  const sundaySet = useMemo(() => {
    const s = new Set<number>();
    dayNumbers.forEach((d) => {
      if (isSundayInMonthYm(activeMonth, d)) s.add(d);
    });
    return s;
  }, [activeMonth, dayNumbers]);
  const redHolidaySet = useMemo(() => {
    const s = new Set<number>();
    dayNumbers.forEach((d) => {
      if (isRedHolidayInMonthYm(activeMonth, d)) s.add(d);
    });
    return s;
  }, [activeMonth, dayNumbers]);
  const cutiBersamaSet = useMemo(() => {
    const s = new Set<number>();
    dayNumbers.forEach((d) => {
      if (isCutiBersamaInMonthYm(activeMonth, d)) s.add(d);
    });
    return s;
  }, [activeMonth, dayNumbers]);

  const monthRows = useMemo(
    () =>
      schedules
        .filter((s) => s.monthYm === activeMonth)
        .sort((a, b) => a.order - b.order || a.employeeName.localeCompare(b.employeeName, 'id')),
    [schedules, activeMonth]
  );

  const depoOptions = useMemo(() => {
    const set = new Set<string>(DEPO_SHIFT_UNITS);
    monthRows.forEach((r) => {
      if (r.depoUnit.trim()) set.add(r.depoUnit.trim());
    });
    return Array.from(set);
  }, [monthRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthRows.filter((row) => {
      if (selectedDepo !== 'ALL' && row.depoUnit !== selectedDepo) return false;
      if (q && !row.employeeName.toLowerCase().includes(q) && !row.depoUnit.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [monthRows, selectedDepo, searchQuery]);

  const groupedByDepo = useMemo(() => {
    const groups: Array<{ depoUnit: string; rows: ShiftScheduleItem[] }> = [];
    const indexMap = new Map<string, number>();
    filteredRows.forEach((row) => {
      const existingIdx = indexMap.get(row.depoUnit);
      if (existingIdx === undefined) {
        indexMap.set(row.depoUnit, groups.length);
        groups.push({ depoUnit: row.depoUnit, rows: [row] });
      } else {
        groups[existingIdx].rows.push(row);
      }
    });
    return groups;
  }, [filteredRows]);

  const safeSelectedDay = Math.min(Math.max(1, selectedDay), daysInMonth);

  const formatSelectedFullDateId = useMemo(() => {
    const [yStr, mStr] = activeMonth.split('-');
    const year = Number(yStr);
    const month = Number(mStr);
    if (!Number.isInteger(year) || !Number.isInteger(month)) {
      return `Tanggal ${safeSelectedDay}`;
    }
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(year, month - 1, safeSelectedDay));
  }, [activeMonth, safeSelectedDay]);

  const getWeekdayNameId = (day: number): string => {
    const [yStr, mStr] = activeMonth.split('-');
    const year = Number(yStr);
    const month = Number(mStr);
    if (!Number.isInteger(year) || !Number.isInteger(month)) return '';
    return new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(
      new Date(year, month - 1, day)
    );
  };

  const monthAbsenceOverrides = useMemo(
    () => extractMonthAbsenceOverrides(absenceReports, activeMonth),
    [absenceReports, activeMonth]
  );

  // Build effective days per row synced with Ketidakhadiran Pegawai (CUTI / CUTI ALASAN PENTING -> C, SAKIT -> SK)
  const { effectiveDaysByRowId, absenceSyncByCellKey } = useMemo(() => {
    const daysMap = new Map<string, ShiftCodeCell[]>();
    const syncMap = new Map<string, ShiftAbsenceOverride>();

    monthRows.forEach((row) => {
      const days = [...row.days];
      while (days.length < daysInMonth) days.push('');

      for (const ov of monthAbsenceOverrides) {
        const dayIdx = ov.day1Based - 1;
        if (dayIdx < 0 || dayIdx >= daysInMonth) continue;
        if (!doesEmployeeNameMatchShift(ov.absenceName, row.employeeName)) continue;

        const currentCode = (days[dayIdx] || '').toUpperCase();
        // Preserve L (Libur / Sunday) so weekly rest days stay red L
        if (currentCode === 'L') continue;

        days[dayIdx] = ov.code;
        syncMap.set(`${row.id}:${dayIdx}`, ov);
      }

      daysMap.set(row.id, days.slice(0, daysInMonth));
    });

    return { effectiveDaysByRowId: daysMap, absenceSyncByCellKey: syncMap };
  }, [monthRows, monthAbsenceOverrides, daysInMonth]);

  // On-duty roster per Depo (Depo Farmasi IGD, Depo Farmasi Edelweiss, Depo Farmasi OK, + any custom depo)
  const onDutyPerDepo = useMemo(() => {
    const primaryDepos = [
      'Depo Farmasi IGD',
      'Depo Farmasi Edelweiss',
      'Depo Farmasi OK',
    ];
    const extraDepos = Array.from(
      new Set(
        monthRows
          .map((r) => r.depoUnit.trim())
          .filter((d) => d && !primaryDepos.includes(d))
      )
    );
    const orderedDepos = [...primaryDepos, ...extraDepos];
    const dayIdx = safeSelectedDay - 1;
    const activeShiftOrder: Array<'P' | 'MID' | 'S' | 'M'> = ['P', 'MID', 'S', 'M'];

    return orderedDepos.map((depoName) => {
      const depoRows = monthRows.filter((r) => r.depoUnit === depoName);
      const groups: Record<'P' | 'MID' | 'S' | 'M', ShiftScheduleItem[]> = {
        P: [],
        MID: [],
        S: [],
        M: [],
      };
      const offRows: Array<{
        row: ShiftScheduleItem;
        code: string;
        absenceAlasan?: string;
      }> = [];

      depoRows.forEach((row) => {
        const effDays = effectiveDaysByRowId.get(row.id) || row.days;
        const code = (effDays[dayIdx] || '').toUpperCase();
        const syncedOv = absenceSyncByCellKey.get(`${row.id}:${dayIdx}`);
        if (code === 'P' || code === 'MID' || code === 'S' || code === 'M') {
          groups[code].push(row);
        } else if (code) {
          offRows.push({
            row,
            code,
            absenceAlasan: syncedOv?.alasan,
          });
        } else {
          offRows.push({ row, code: '-' });
        }
      });

      const totalOnDuty =
        groups.P.length + groups.MID.length + groups.S.length + groups.M.length;

      return {
        depoName,
        totalEmployees: depoRows.length,
        totalOnDuty,
        activeGroups: activeShiftOrder
          .map((code) => ({ code, rows: groups[code] }))
          .filter((g) => g.rows.length > 0),
        offRows,
      };
    });
  }, [monthRows, safeSelectedDay, effectiveDaysByRowId, absenceSyncByCellKey]);

  // Daily active shift counters across currently visible rows
  const dailyStaffCounts = useMemo(() => {
    return dayNumbers.map((d) => {
      const idx = d - 1;
      let p = 0;
      let s = 0;
      let m = 0;
      let mid = 0;
      let offOrLeave = 0;
      filteredRows.forEach((row) => {
        const effDays = effectiveDaysByRowId.get(row.id) || row.days;
        const code = (effDays[idx] || '').toUpperCase();
        if (code === 'P') p += 1;
        else if (code === 'S') s += 1;
        else if (code === 'M') m += 1;
        else if (code === 'MID') mid += 1;
        else if (code === 'OF' || code === 'L' || code === 'C' || code === 'SK' || code === 'CB') {
          offOrLeave += 1;
        }
      });
      return { day: d, p, s, m, mid, offOrLeave };
    });
  }, [dayNumbers, filteredRows, effectiveDaysByRowId]);

  const handleSelectCellShift = async (code: ShiftCodeCell) => {
    if (!editingCell || !isAdmin) return;
    setSavingCell(true);
    setActionError(null);
    try {
      const nextDays = [...editingCell.row.days];
      while (nextDays.length < daysInMonth) nextDays.push('');
      nextDays[editingCell.dayIndex] = code;
      await onUpdateRow(editingCell.row.id, { days: nextDays.slice(0, daysInMonth) });
      setEditingCell(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memperbarui shift.');
    } finally {
      setSavingCell(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const cleanName = newEmployeeName.trim();
    const cleanDepo = newDepoUnit.trim();
    if (cleanName.length < 2) {
      setActionError('Nama pegawai minimal 2 karakter.');
      return;
    }
    if (cleanDepo.length < 2) {
      setActionError('Nama unit / depo wajib diisi.');
      return;
    }
    setCreatingRow(true);
    setActionError(null);
    try {
      const generatedDays: ShiftCodeCell[] = dayNumbers.map((d) =>
        sundaySet.has(d) ? 'L' : newDefaultShift
      );
      await onCreateRow({
        monthYm: activeMonth,
        depoUnit: cleanDepo,
        employeeName: cleanName,
        days: generatedDays,
      });
      setNewEmployeeName('');
      setShowAddForm(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menambah baris jadwal.');
    } finally {
      setCreatingRow(false);
    }
  };

  const handleSaveRowMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRowMeta || !isAdmin) return;
    const cleanName = editMetaName.trim();
    const cleanDepo = editMetaDepo.trim();
    if (cleanName.length < 2 || cleanDepo.length < 2) {
      setActionError('Nama pegawai dan Depo wajib diisi minimal 2 karakter.');
      return;
    }
    setSavingMeta(true);
    setActionError(null);
    try {
      await onUpdateRow(editingRowMeta.id, {
        employeeName: cleanName,
        depoUnit: cleanDepo,
      });
      setEditingRowMeta(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal mengubah data baris.');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleCloneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!/^\d{4}-\d{2}$/.test(cloneTargetMonth)) {
      setActionError('Pilih bulan tujuan yang valid.');
      return;
    }
    setCloningMonth(true);
    setActionError(null);
    try {
      await onCloneMonth(activeMonth, cloneTargetMonth);
      setSelectedMonth(cloneTargetMonth);
      setShowCloneForm(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal membuat jadwal bulan baru.');
    } finally {
      setCloningMonth(false);
    }
  };

  const handleExportExcel = async () => {
    setDownloadingExcel(true);
    setActionError(null);
    try {
      await downloadShiftScheduleExcel(activeMonth, selectedDepo);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal mengunduh Excel jadwal jaga.');
    } finally {
      setDownloadingExcel(false);
    }
  };

  const handleConfirmDelete = async (row: ShiftScheduleItem) => {
    setDeletingId(row.id);
    setActionError(null);
    try {
      await onDeleteRow(row);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menghapus baris jadwal.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleRestoreNov2026 = async () => {
    setRestoringSeed(true);
    setActionError(null);
    try {
      await onSeedNovember2026();
      setSelectedMonth('2026-11');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memulihkan jadwal November 2026.');
    } finally {
      setRestoringSeed(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Jadwal Jaga Shift — {formatMonthYmLabelId(activeMonth)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Jadwal dinas pegawai per Depo Farmasi ({monthRows.length} pegawai terdata).
                Tersinkron otomatis dengan Ketidakhadiran Pegawai (C = Cuti / Cuti Alasan Penting, SK = Sakit).{' '}
                {isAdmin
                  ? 'Klik sel tanggal manapun untuk mengubah shift pegawai.'
                  : 'Mode lihat jadwal aktif untuk seluruh pegawai.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={downloadingExcel || filteredRows.length === 0}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{downloadingExcel ? 'Menyiapkan...' : 'Unduh Excel'}</span>
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddForm((v) => !v);
                    setShowCloneForm(false);
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Pegawai</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowCloneForm((v) => !v);
                    setShowAddForm(false);
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <CopyPlus className="w-4 h-4" />
                  <span>Bulan Baru</span>
                </button>

                {activeMonth === '2026-11' && monthRows.length < 25 && (
                  <button
                    type="button"
                    onClick={handleRestoreNov2026}
                    disabled={restoringSeed}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-3 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{restoringSeed ? 'Memulihkan...' : 'Pulihkan Nov 2026'}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Periode Bulan
            </label>
            <select
              value={activeMonth}
              onChange={(e) => {
                const nextYm = e.target.value;
                setSelectedMonth(nextYm);
                const nextMaxDays = getDaysInMonthYm(nextYm);
                setSelectedDay(
                  nextYm === todayYm ? Math.min(Math.max(1, todayDay), nextMaxDays) : 1
                );
              }}
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthYmLabelId(ym)} ({ym})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Filter Depo / Unit
            </label>
            <select
              value={selectedDepo}
              onChange={(e) => setSelectedDepo(e.target.value)}
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">Semua Depo ({monthRows.length} pegawai)</option>
              {depoOptions.map((d) => {
                const cnt = monthRows.filter((r) => r.depoUnit === d).length;
                if (cnt === 0) return null;
                return (
                  <option key={d} value={d}>
                    {d} ({cnt})
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Cari Pegawai
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ketik nama pegawai..."
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Shift Legend Bar */}
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
            Keterangan Shift:
          </span>
          {SHIFT_BADGE_LEGEND.map((item) => (
            <div
              key={item.code}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 px-2 py-1 text-[11px]"
            >
              <span
                className={`inline-flex items-center justify-center min-w-[26px] px-1.5 py-0.5 rounded border font-mono font-bold text-[10px] ${item.badgeClass}`}
              >
                {item.code}
              </span>
              <span className="font-medium text-slate-700 dark:text-slate-200">
                = {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-red-500 hover:text-red-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Admin: Add Employee to Schedule Form */}
      {isAdmin && showAddForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Tambah Pegawai ke Jadwal {formatMonthYmLabelId(activeMonth)}
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Depo / Unit Farmasi
              </label>
              <input
                type="text"
                list="depo-unit-suggestions"
                value={newDepoUnit}
                onChange={(e) => setNewDepoUnit(e.target.value)}
                required
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
              />
              <datalist id="depo-unit-suggestions">
                {depoOptions.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Nama Pegawai
              </label>
              <input
                type="text"
                list="shift-master-employee-names"
                value={newEmployeeName}
                onChange={(e) => setNewEmployeeName(e.target.value)}
                placeholder="Nama lengkap + gelar..."
                required
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
              />
              <datalist id="shift-master-employee-names">
                {masterEmployeeNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Pola Awal (Hari Minggu otomatis L)
              </label>
              <select
                value={newDefaultShift}
                onChange={(e) => setNewDefaultShift(e.target.value as ShiftCode)}
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
              >
                {SHIFT_CODES.map((c) => (
                  <option key={c} value={c}>
                    {c} = {SHIFT_CODE_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={creatingRow}
              className="h-9 px-4 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              {creatingRow ? 'Menyimpan...' : 'Simpan Pegawai'}
            </button>
          </div>
        </form>
      )}

      {/* Admin: Clone Month Form */}
      {isAdmin && showCloneForm && (
        <form
          onSubmit={handleCloneSubmit}
          className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 flex flex-col sm:flex-row sm:items-end gap-3"
        >
          <div className="flex-1">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Buat Template Bulan Baru (Menyalin daftar pegawai & Depo dari{' '}
              {formatMonthYmLabelId(activeMonth)})
            </label>
            <input
              type="month"
              value={cloneTargetMonth}
              onChange={(e) => setCloneTargetMonth(e.target.value)}
              required
              className="w-full sm:w-56 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowCloneForm(false)}
              className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={cloningMonth}
              className="h-10 px-4 rounded-lg bg-indigo-700 text-white text-xs font-semibold hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
            >
              {cloningMonth ? 'Membuat...' : 'Buat Jadwal Bulan Baru'}
            </button>
          </div>
        </form>
      )}

      {/* Per-Date On-Duty Roster Across Depo Farmasi IGD, Edelweiss, and OK */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Petugas Bertugas Shift — {formatSelectedFullDateId}
                </h3>
                {activeMonth === todayYm && safeSelectedDay === todayDay && (
                  <span className="inline-flex items-center rounded-md bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                    Hari Ini
                  </span>
                )}
                {sundaySet.has(safeSelectedDay) ? (
                  <span className="inline-flex items-center rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                    Hari Minggu
                  </span>
                ) : redHolidaySet.has(safeSelectedDay) ? (
                  <span className="inline-flex items-center rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                    Hari Libur
                  </span>
                ) : cutiBersamaSet.has(safeSelectedDay) ? (
                  <span className="inline-flex items-center rounded-md bg-lime-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-950">
                    Cuti Bersama
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Daftar nama pegawai yang sedang dinas aktif (Pagi, Middle, Siang, Malam) per Depo.
                Pilih tanggal di samping atau klik angka tanggal pada tabel di bawah.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDay((d) => Math.max(1, d - 1))}
              disabled={safeSelectedDay <= 1}
              aria-label="Tanggal sebelumnya"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <select
              aria-label="Pilih tanggal tugas shift"
              value={safeSelectedDay}
              onChange={(e) => setSelectedDay(Number(e.target.value))}
              className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              {dayNumbers.map((d) => (
                <option key={d} value={d}>
                  Tgl {d} · {getWeekdayNameId(d)}
                  {activeMonth === todayYm && d === todayDay ? ' (Hari Ini)' : ''}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setSelectedDay((d) => Math.min(daysInMonth, d + 1))}
              disabled={safeSelectedDay >= daysInMonth}
              aria-label="Tanggal berikutnya"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {activeMonth === todayYm && safeSelectedDay !== todayDay && (
              <button
                type="button"
                onClick={() => setSelectedDay(Math.min(todayDay, daysInMonth))}
                className="h-9 px-3 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 cursor-pointer"
              >
                Hari Ini
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {onDutyPerDepo.map((depo) => (
            <div
              key={depo.depoName}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex flex-col overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {depo.depoName}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Total terdata: {depo.totalEmployees} pegawai
                  </p>
                </div>
                <span
                  className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums border ${
                    depo.totalOnDuty > 0
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {depo.totalOnDuty} Bertugas
                </span>
              </div>

              <div className="p-3.5 space-y-3 flex-1">
                {depo.totalEmployees === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
                    Belum ada pegawai terdaftar pada depo ini.
                  </p>
                ) : depo.activeGroups.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 p-3 text-center">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Tidak ada petugas dinas shift pada tanggal {safeSelectedDay}.
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Seluruh pegawai berstatus Libur / Lepas / Cuti / Sakit.
                    </p>
                  </div>
                ) : (
                  depo.activeGroups.map((grp) => {
                    const badgeStyle =
                      grp.code === 'P'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border-slate-300 dark:border-slate-600'
                        : grp.code === 'S'
                          ? 'bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-800'
                          : grp.code === 'M'
                            ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-900 dark:text-indigo-200 border-indigo-300 dark:border-indigo-800'
                            : 'bg-violet-100 dark:bg-violet-950 text-violet-900 dark:text-violet-200 border-violet-300 dark:border-violet-800';
                    return (
                      <div key={grp.code} className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="inline-flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center justify-center min-w-[28px] px-1.5 py-0.5 rounded border font-mono font-bold text-[10px] ${badgeStyle}`}
                            >
                              {grp.code}
                            </span>
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                              Shift {SHIFT_CODE_LABELS[grp.code]}
                            </span>
                          </div>
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {grp.rows.length} org
                          </span>
                        </div>

                        <ul className="space-y-1">
                          {grp.rows.map((empRow, idx) => (
                            <li key={empRow.id}>
                              {isAdmin ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingCell({
                                      row: empRow,
                                      dayIndex: safeSelectedDay - 1,
                                    })
                                  }
                                  title="Klik untuk ubah shift pegawai pada tanggal ini"
                                  className="w-full text-left flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100 hover:border-blue-400 dark:hover:border-blue-600 transition-colors cursor-pointer"
                                >
                                  <span className="truncate font-medium">
                                    {idx + 1}. {empRow.employeeName}
                                  </span>
                                  <span className="font-mono text-[10px] font-bold text-slate-400 shrink-0">
                                    {grp.code}
                                  </span>
                                </button>
                              ) : (
                                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100">
                                  <span className="truncate font-medium">
                                    {idx + 1}. {empRow.employeeName}
                                  </span>
                                  <span className="font-mono text-[10px] font-bold text-slate-400 shrink-0">
                                    {grp.code}
                                  </span>
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })
                )}
              </div>

              {depo.offRows.length > 0 && (
                <div className="px-3.5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Libur / Lepas / Cuti / Sakit ({depo.offRows.length}):{' '}
                  </span>
                  {depo.offRows
                    .map((item) =>
                      item.absenceAlasan
                        ? `${item.row.employeeName} (${item.code} — ${item.absenceAlasan})`
                        : `${item.row.employeeName} (${item.code})`
                    )
                    .join(', ')}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Shift Matrix Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {groupedByDepo.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Belum ada data jadwal jaga yang sesuai filter.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Coba ubah filter unit depo / pencarian nama atau pulihkan jadwal bawaan.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-fixed w-max border-collapse text-xs">
              <colgroup>
                <col className="w-10" />
                <col className="w-[260px]" />
                {dayNumbers.map((d) => (
                  <col key={`col-d-${d}`} className="w-9" />
                ))}
                {(['P', 'S', 'M', 'OF', 'L', 'C', 'SK', 'MID'] as const).map((code) => (
                  <col key={`col-sum-${code}`} className="w-9" />
                ))}
                {isAdmin && <col className="w-[76px]" />}
              </colgroup>
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                  <th
                    rowSpan={2}
                    className="sticky left-0 z-20 bg-slate-100 dark:bg-slate-800 border-r border-slate-300 dark:border-slate-700 px-2 py-2 text-center font-bold text-slate-800 dark:text-slate-100"
                  >
                    NO
                  </th>
                  <th
                    rowSpan={2}
                    className="sticky left-10 z-20 bg-slate-100 dark:bg-slate-800 border-r-2 border-slate-300 dark:border-slate-700 px-3 py-2 text-left font-bold text-slate-800 dark:text-slate-100"
                  >
                    NAMA PEGAWAI
                  </th>
                  <th
                    colSpan={daysInMonth}
                    className="border-r-2 border-slate-300 dark:border-slate-700 py-1.5 text-center font-bold tracking-wide text-slate-900 dark:text-white uppercase"
                  >
                    {formatMonthYmLabelId(activeMonth)}
                  </th>
                  <th
                    colSpan={8}
                    className="bg-blue-50 dark:bg-blue-950/50 py-1.5 text-center font-bold text-blue-900 dark:text-blue-200 border-r border-slate-300 dark:border-slate-700"
                  >
                    REKAP SHIFT
                  </th>
                  {isAdmin && (
                    <th
                      rowSpan={2}
                      className="px-2 py-2 text-center font-bold text-slate-700 dark:text-slate-200"
                    >
                      AKSI
                    </th>
                  )}
                </tr>
                <tr className="border-b-2 border-slate-300 dark:border-slate-700">
                  {dayNumbers.map((d) => {
                    const isRed = redHolidaySet.has(d);
                    const isCb = cutiBersamaSet.has(d);
                    const isSelectedCol = d === safeSelectedDay;
                    return (
                      <th
                        key={d}
                        onClick={() => setSelectedDay(d)}
                        title={
                          isRed
                            ? `Tanggal ${d} (Libur) — Klik untuk tampilkan petugas di atas`
                            : isCb
                              ? `Tanggal ${d} (Cuti Bersama) — Klik untuk tampilkan petugas di atas`
                              : `Tanggal ${d} — Klik untuk tampilkan petugas di atas`
                        }
                        className={`w-9 h-9 p-0 text-center font-mono font-bold border-r border-slate-200 dark:border-slate-700 cursor-pointer select-none transition-shadow ${
                          isRed
                            ? 'bg-red-600 text-white'
                            : isCb
                              ? 'bg-lime-500 text-slate-950'
                              : isSelectedCol
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-blue-100 dark:hover:bg-slate-700'
                        } ${isSelectedCol ? 'ring-2 ring-inset ring-amber-300 dark:ring-amber-400' : ''}`}
                      >
                        <div className="w-9 h-9 flex items-center justify-center">{d}</div>
                      </th>
                    );
                  })}
                  {(['P', 'S', 'M', 'OF', 'L', 'C', 'SK', 'MID'] as const).map((code) => (
                    <th
                      key={code}
                      title={SHIFT_CODE_LABELS[code]}
                      className="min-w-[32px] py-1.5 px-1 text-center font-mono font-bold text-[11px] bg-blue-50/70 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 border-r border-slate-200 dark:border-slate-700"
                    >
                      {code}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {groupedByDepo.map((group) => (
                  <React.Fragment key={group.depoUnit}>
                    {/* Depo Header Row */}
                    <tr className="bg-slate-200/80 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                      <td
                        colSpan={2}
                        className="sticky left-0 z-10 bg-slate-200/95 dark:bg-slate-800 px-3 py-1.5 font-bold text-slate-900 dark:text-white border-r-2 border-slate-300 dark:border-slate-700"
                      >
                        {group.depoUnit}{' '}
                        <span className="ml-1.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                          ({group.rows.length} pegawai)
                        </span>
                      </td>
                      <td colSpan={daysInMonth + 8 + (isAdmin ? 1 : 0)} />
                    </tr>

                    {group.rows.map((row, idx) => {
                      const effDays = effectiveDaysByRowId.get(row.id) || row.days;
                      const counts = { P: 0, S: 0, M: 0, OF: 0, L: 0, C: 0, SK: 0, MID: 0 };
                      dayNumbers.forEach((d) => {
                        const code = (effDays[d - 1] || '').toUpperCase();
                        if (code in counts) {
                          counts[code as keyof typeof counts] += 1;
                        }
                      });

                      return (
                        <tr
                          key={row.id}
                          className="border-b border-slate-200 dark:border-slate-800 hover:bg-blue-50/30 dark:hover:bg-slate-800/40"
                        >
                          <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-700 px-1 py-0 text-center font-mono text-slate-500 dark:text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="sticky left-10 z-10 bg-white dark:bg-slate-900 border-r-2 border-slate-300 dark:border-slate-700 px-3 py-0 font-medium text-slate-900 dark:text-white truncate">
                            {row.employeeName}
                          </td>

                          {dayNumbers.map((d) => {
                            const dayIdx = d - 1;
                            const code = (effDays[dayIdx] || '') as ShiftCodeCell;
                            const syncedOv = absenceSyncByCellKey.get(`${row.id}:${dayIdx}`);
                            const isRed = redHolidaySet.has(d);
                            const isCb = cutiBersamaSet.has(d);
                            const cellClass = isCb
                              ? 'bg-lime-500 text-slate-950'
                              : isRed && code !== 'C' && code !== 'SK' && code !== 'CB'
                                ? 'bg-red-600 text-white'
                                : code
                                  ? SHIFT_CELL_STYLES[code]
                                  : 'bg-white dark:bg-slate-900 text-slate-400';

                            const cellTooltip = syncedOv
                              ? `${row.employeeName} · Tgl ${d}: ${syncedOv.code} (${SHIFT_CODE_LABELS[syncedOv.code]}) — Disesuaikan otomatis dari Ketidakhadiran Pegawai: ${syncedOv.alasan}`
                              : `${row.employeeName} · Tgl ${d}: ${
                                  code ? `${code} (${SHIFT_CODE_LABELS[code]})` : 'Kosong'
                                }`;

                            return (
                              <td
                                key={d}
                                className={`relative w-9 h-9 border-r border-slate-200 dark:border-slate-800 p-0 text-center font-mono font-bold text-[11px] ${cellClass}`}
                              >
                                {isAdmin ? (
                                  <button
                                    type="button"
                                    onClick={() => setEditingCell({ row, dayIndex: dayIdx })}
                                    title={`${cellTooltip} — Klik untuk ubah`}
                                    className="w-9 h-9 flex items-center justify-center hover:ring-2 hover:ring-inset hover:ring-blue-500 cursor-pointer transition-shadow"
                                  >
                                    {code || '-'}
                                  </button>
                                ) : (
                                  <div
                                    title={cellTooltip}
                                    className="w-9 h-9 flex items-center justify-center"
                                  >
                                    {code || '-'}
                                  </div>
                                )}
                                {syncedOv && (
                                  <span
                                    aria-hidden="true"
                                    className={`pointer-events-none absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full ${
                                      syncedOv.code === 'SK' ? 'bg-rose-600' : 'bg-emerald-600'
                                    }`}
                                  />
                                )}
                              </td>
                            );
                          })}

                          <td className="border-r border-slate-200 dark:border-slate-800 px-1 text-center font-mono font-semibold text-slate-800 dark:text-slate-200 bg-slate-50/60 dark:bg-slate-800/30">
                            {counts.P}
                          </td>
                          <td className="border-r border-slate-200 dark:border-slate-800 px-1 text-center font-mono font-semibold text-amber-700 dark:text-amber-300 bg-slate-50/60 dark:bg-slate-800/30">
                            {counts.S}
                          </td>
                          <td className="border-r border-slate-200 dark:border-slate-800 px-1 text-center font-mono font-semibold text-indigo-700 dark:text-indigo-300 bg-slate-50/60 dark:bg-slate-800/30">
                            {counts.M}
                          </td>
                          <td className="border-r border-slate-200 dark:border-slate-800 px-1 text-center font-mono font-semibold text-slate-600 dark:text-slate-300 bg-slate-50/60 dark:bg-slate-800/30">
                            {counts.OF}
                          </td>
                          <td className="border-r border-slate-200 dark:border-slate-800 px-1 text-center font-mono font-semibold text-red-600 dark:text-red-400 bg-slate-50/60 dark:bg-slate-800/30">
                            {counts.L}
                          </td>
                          <td className="border-r border-slate-200 dark:border-slate-800 px-1 text-center font-mono font-semibold text-emerald-700 dark:text-emerald-300 bg-slate-50/60 dark:bg-slate-800/30">
                            {counts.C}
                          </td>
                          <td className="border-r border-slate-200 dark:border-slate-800 px-1 text-center font-mono font-semibold text-rose-700 dark:text-rose-300 bg-slate-50/60 dark:bg-slate-800/30">
                            {counts.SK}
                          </td>
                          <td className="border-r border-slate-200 dark:border-slate-800 px-1 text-center font-mono font-semibold text-violet-700 dark:text-violet-300 bg-slate-50/60 dark:bg-slate-800/30">
                            {counts.MID}
                          </td>

                          {isAdmin && (
                            <td className="px-1.5 py-1 text-center whitespace-nowrap">
                              {confirmDeleteId === row.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmDelete(row)}
                                    disabled={deletingId === row.id}
                                    className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold hover:bg-red-700 cursor-pointer"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-semibold cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingRowMeta(row);
                                      setEditMetaName(row.employeeName);
                                      setEditMetaDepo(row.depoUnit);
                                    }}
                                    title="Edit nama pegawai / unit depo"
                                    className="p-1.5 rounded text-slate-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(row.id)}
                                    title="Hapus baris jadwal"
                                    className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}

                {/* Daily Staffing Totals Summary Footer */}
                <tr className="bg-blue-50/70 dark:bg-blue-950/30 border-t-2 border-slate-300 dark:border-slate-700">
                  <td
                    colSpan={2}
                    className="sticky left-0 z-10 bg-blue-50 dark:bg-slate-800 border-r-2 border-slate-300 dark:border-slate-700 px-3 py-1.5 font-bold text-blue-900 dark:text-blue-200"
                  >
                    Rekap Harian Dinas (P / S / M / MID)
                  </td>
                  {dailyStaffCounts.map((dc) => (
                    <td
                      key={dc.day}
                      title={`Tgl ${dc.day}: Pagi=${dc.p}, Siang=${dc.s}, Malam=${dc.m}, Middle=${dc.mid}, Off/Libur/Cuti/Sakit=${dc.offOrLeave}`}
                      className="w-9 border-r border-slate-200 dark:border-slate-700 py-1 px-0 text-center font-mono text-[9.5px] leading-tight text-slate-700 dark:text-slate-200"
                    >
                      <div className="font-bold text-slate-900 dark:text-white">{dc.p}</div>
                      <div className="text-amber-700 dark:text-amber-300">{dc.s}</div>
                      <div className="text-indigo-700 dark:text-indigo-300">{dc.m}</div>
                      {dc.mid > 0 && (
                        <div className="text-violet-700 dark:text-violet-300">{dc.mid}</div>
                      )}
                    </td>
                  ))}
                  <td colSpan={8 + (isAdmin ? 1 : 0)} className="px-2 text-[10px] text-slate-500">
                    Baris: P / S / M / MID
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Quick Edit Shift Cell */}
      {editingCell && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          onClick={() => !savingCell && setEditingCell(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                  Ubah Shift — Tanggal {editingCell.dayIndex + 1}{' '}
                  {formatMonthYmLabelId(activeMonth)}
                </p>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {editingCell.row.employeeName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {editingCell.row.depoUnit}
                </p>
              </div>
              <button
                type="button"
                disabled={savingCell}
                onClick={() => setEditingCell(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {SHIFT_CODES.map((code) => {
                const effCode =
                  (effectiveDaysByRowId.get(editingCell.row.id) || editingCell.row.days)[
                    editingCell.dayIndex
                  ] || '';
                const isCurrent = effCode === code;
                return (
                  <button
                    key={code}
                    type="button"
                    disabled={savingCell}
                    onClick={() => handleSelectCellShift(code)}
                    className={`min-h-[44px] flex items-center justify-between px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                      isCurrent
                        ? 'border-blue-600 ring-2 ring-blue-500/30 bg-blue-50 dark:bg-blue-950/50'
                        : 'border-slate-200 dark:border-slate-700 hover:border-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                      {code}
                    </span>
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {SHIFT_CODE_LABELS[code]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={savingCell}
                onClick={() => handleSelectCellShift('')}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 cursor-pointer"
              >
                Kosongkan Sel (-)
              </button>
              <button
                type="button"
                disabled={savingCell}
                onClick={() => setEditingCell(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit Row Employee Name / Depo */}
      {editingRowMeta && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          onClick={() => !savingMeta && setEditingRowMeta(null)}
        >
          <form
            onSubmit={handleSaveRowMeta}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Edit Data Pegawai di Jadwal
              </h3>
              <button
                type="button"
                onClick={() => setEditingRowMeta(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Depo / Unit Farmasi
                </label>
                <input
                  type="text"
                  list="depo-unit-suggestions"
                  value={editMetaDepo}
                  onChange={(e) => setEditMetaDepo(e.target.value)}
                  required
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nama Pegawai
                </label>
                <input
                  type="text"
                  value={editMetaName}
                  onChange={(e) => setEditMetaName(e.target.value)}
                  required
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRowMeta(null)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingMeta}
                className="h-9 px-4 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {savingMeta ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
