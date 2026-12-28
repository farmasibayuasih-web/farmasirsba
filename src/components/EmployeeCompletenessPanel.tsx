import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Download,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Link2,
  Link2Off,
  Search,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  resolveWorkSchedule,
  type FileItem,
  type FolderItem,
  type MasterEmployeeItem,
} from '../types/vault';
import { formatBytes, formatDateId } from '../lib/vaultApi';

interface EmployeeCompletenessPanelProps {
  folderId: string;
  folderName: string;
  masterEmployees: MasterEmployeeItem[];
  files: FileItem[];
  folders: FolderItem[];
  isAdmin: boolean;
  downloadingId: string | null;
  onSelectFile: (file: FileItem) => void;
  onDownloadFile: (file: FileItem) => void;
  onUploadForEmployee: (employee: MasterEmployeeItem) => void;
  onLinkFileToEmployee: (file: FileItem, masterEmployeeId: string) => Promise<void>;
}

interface MatchedEmployeeFile {
  file: FileItem;
  matchType: 'direct' | 'name';
}

const NOISE_WORDS = new Set([
  'spk',
  'rkk',
  'sip',
  'sipa',
  'str',
  'sk',
  'sertifikat',
  'ijazah',
  'berkas',
  'dokumen',
  'file',
  'scan',
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'docx',
  'doc',
  'xlsx',
  'xls',
  'copy',
  'salinan',
  'baru',
  'aktif',
  'revisi',
  'update',
  'lampiran',
  'surat',
  'keputusan',
  'kelengkapan',
  'pegawai',
  'apoteker',
  'asisten',
  'ttk',
  'farmasi',
  'rs',
  'rsud',
]);

function stripTitlesAndNoise(raw: string): string[] {
  const cleaned = raw
    .toLowerCase()
    .replace(/\.(pdf|docx?|xlsx?|csv|png|jpe?g|webp|gif|zip|rar|7z|txt)$/i, ' ')
    .replace(/\ba\.?\s*md\.?\s*farm\.?\b/gi, ' ')
    .replace(/\ba\.?\s*md\.?\b/gi, ' ')
    .replace(/\bs\.?\s*farm\.?\b/gi, ' ')
    .replace(/\ba\.?\s*farm\.?\b/gi, ' ')
    .replace(/\bs\.?\s*si\.?\b/gi, ' ')
    .replace(/\bm\.?\s*farm\.?\b/gi, ' ')
    .replace(/\bm\.?\s*klin\.?\b/gi, ' ')
    .replace(/\bs\.?\s*km\.?\b/gi, ' ')
    .replace(/\bapt\.?\b/gi, ' ')
    .replace(/\bfarm\.?\b/gi, ' ')
    .replace(/[.,\-_/():;[\]&]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];

  const tokens = cleaned
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !NOISE_WORDS.has(t) && !/^\d+$/.test(t));

  // Deduplicate identical tokens while preserving order
  const deduped: string[] = [];
  for (const tok of tokens) {
    if (!deduped.includes(tok)) {
      deduped.push(tok);
    }
  }
  return deduped;
}

function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[m][n];
}

function isStrongTokenMatch(a: string, b: string): boolean {
  if (a.length < 2 || b.length < 2) return false;
  if (a === b) return true;
  const minLen = Math.min(a.length, b.length);
  if (minLen < 5) return false;
  return damerauLevenshtein(a, b) <= 1;
}

function matchEmployeeNameToTokens(empTokens: string[], fileTokens: string[]): boolean {
  if (empTokens.length === 0 || fileTokens.length === 0) return false;

  if (empTokens.length === 1) {
    return empTokens[0].length >= 4 && fileTokens.includes(empTokens[0]);
  }

  const usedFileIdx = new Set<number>();
  let strongMatches = 0;
  let maxMatchedStrongLen = 0;
  let initialMatches = 0;

  // Pass 1: exact multi-char matches
  for (const et of empTokens) {
    if (et.length < 2) continue;
    const idx = fileTokens.findIndex((ft, i) => !usedFileIdx.has(i) && ft === et);
    if (idx !== -1) {
      usedFileIdx.add(idx);
      strongMatches += 1;
      if (et.length > maxMatchedStrongLen) maxMatchedStrongLen = et.length;
    }
  }

  // Pass 2: fuzzy multi-char matches (edit distance <= 1 for tokens len >= 5)
  for (const et of empTokens) {
    if (et.length < 2) continue;
    const alreadyExact = fileTokens.some((ft, i) => usedFileIdx.has(i) && ft === et);
    if (alreadyExact) continue;
    const idx = fileTokens.findIndex(
      (ft, i) => !usedFileIdx.has(i) && isStrongTokenMatch(et, ft)
    );
    if (idx !== -1) {
      usedFileIdx.add(idx);
      strongMatches += 1;
      const len = Math.min(et.length, fileTokens[idx].length);
      if (len > maxMatchedStrongLen) maxMatchedStrongLen = len;
    }
  }

  // Pass 3: single-letter initial matches
  for (const et of empTokens) {
    if (et.length === 1) {
      const idx = fileTokens.findIndex(
        (ft, i) => !usedFileIdx.has(i) && (ft === et || (ft.length >= 2 && ft[0] === et))
      );
      if (idx !== -1) {
        usedFileIdx.add(idx);
        initialMatches += 1;
      }
    } else if (et.length >= 2) {
      const alreadyMatched = fileTokens.some(
        (ft, i) => usedFileIdx.has(i) && isStrongTokenMatch(et, ft)
      );
      if (!alreadyMatched) {
        const idx = fileTokens.findIndex(
          (ft, i) => !usedFileIdx.has(i) && ft.length === 1 && et[0] === ft
        );
        if (idx !== -1) {
          usedFileIdx.add(idx);
          initialMatches += 1;
        }
      }
    }
  }

  const empMultiCount = empTokens.filter((t) => t.length >= 3).length;
  const fileMultiCount = fileTokens.filter((t) => t.length >= 3).length;

  if (strongMatches >= 2) {
    return true;
  }

  if (
    Math.min(empMultiCount, fileMultiCount) <= 1 &&
    strongMatches >= 1 &&
    maxMatchedStrongLen >= 5 &&
    initialMatches >= 1
  ) {
    return true;
  }

  return false;
}

function getFileIcon(mimeType: string, name: string) {
  const lower = `${mimeType} ${name}`.toLowerCase();
  if (lower.includes('image') || /\.(png|jpg|jpeg|webp|svg)$/.test(lower)) {
    return FileImage;
  }
  if (lower.includes('sheet') || lower.includes('excel') || /\.(xlsx|xls|csv)$/.test(lower)) {
    return FileSpreadsheet;
  }
  if (lower.includes('zip') || lower.includes('rar') || /\.(zip|rar|7z|tar)$/.test(lower)) {
    return FileArchive;
  }
  return FileText;
}

export const EmployeeCompletenessPanel: React.FC<EmployeeCompletenessPanelProps> = ({
  folderId,
  folderName,
  masterEmployees,
  files,
  folders,
  isAdmin,
  downloadingId,
  onSelectFile,
  onDownloadFile,
  onUploadForEmployee,
  onLinkFileToEmployee,
}) => {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'WITH_FILES' | 'WITHOUT_FILES'>('ALL');
  const [showLinkDrawer, setShowLinkDrawer] = useState(false);
  const [linkSearchQuery, setLinkSearchQuery] = useState('');
  const [linkingFileId, setLinkingFileId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedEmployeeId(null);
    setShowLinkDrawer(false);
    setLinkSearchQuery('');
  }, [folderId]);

  const folderMap = useMemo(() => {
    const map = new Map<string, FolderItem>();
    folders.forEach((f) => map.set(f.id, f));
    return map;
  }, [folders]);

  const getFolderPathLabel = (targetFolderId: string): string => {
    const parts: string[] = [];
    let cursor = targetFolderId;
    const visited = new Set<string>();
    while (cursor && !visited.has(cursor)) {
      visited.add(cursor);
      const item = folderMap.get(cursor);
      if (!item) break;
      parts.unshift(item.name);
      cursor = item.parentId || '';
    }
    return parts.length > 0 ? parts.join(' / ') : 'Umum';
  };

  const sortedMasterEmployees = useMemo(() => {
    return [...masterEmployees].sort((a, b) => {
      if ((a.order || 0) !== (b.order || 0)) {
        return (a.order || 0) - (b.order || 0);
      }
      return a.name.localeCompare(b.name, 'id');
    });
  }, [masterEmployees]);

  const employeeFilesMap = useMemo(() => {
    const map = new Map<string, MatchedEmployeeFile[]>();
    sortedMasterEmployees.forEach((emp) => map.set(emp.id, []));

    const empTokenEntries = sortedMasterEmployees.map((emp) => ({
      emp,
      tokens: stripTitlesAndNoise(emp.name),
    }));

    const fileTokenCache = new Map<string, string[]>();
    for (const file of files) {
      if (file.masterEmployeeId) {
        const list = map.get(file.masterEmployeeId);
        if (list) {
          list.push({ file, matchType: 'direct' });
        }
        continue;
      }

      const nameTokens = stripTitlesAndNoise(file.name);
      const origTokens = stripTitlesAndNoise(file.originalName);
      const combined = Array.from(new Set([...nameTokens, ...origTokens]));
      fileTokenCache.set(file.id, combined);

      for (const { emp, tokens } of empTokenEntries) {
        if (
          matchEmployeeNameToTokens(tokens, nameTokens) ||
          matchEmployeeNameToTokens(tokens, origTokens) ||
          matchEmployeeNameToTokens(tokens, combined)
        ) {
          map.get(emp.id)?.push({ file, matchType: 'name' });
        }
      }
    }

    // Sort files for each employee: direct links first, then newest updated
    map.forEach((list) => {
      list.sort((a, b) => {
        if (a.matchType !== b.matchType) {
          return a.matchType === 'direct' ? -1 : 1;
        }
        return b.file.createdAt.localeCompare(a.file.createdAt);
      });
    });

    return map;
  }, [sortedMasterEmployees, files]);

  const summaryStats = useMemo(() => {
    let withFiles = 0;
    let totalMatchedDocs = 0;
    sortedMasterEmployees.forEach((emp) => {
      const count = employeeFilesMap.get(emp.id)?.length || 0;
      if (count > 0) withFiles += 1;
      totalMatchedDocs += count;
    });
    return {
      totalEmployees: sortedMasterEmployees.length,
      withFiles,
      withoutFiles: Math.max(0, sortedMasterEmployees.length - withFiles),
      totalMatchedDocs,
    };
  }, [sortedMasterEmployees, employeeFilesMap]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedMasterEmployees.filter((emp) => {
      const count = employeeFilesMap.get(emp.id)?.length || 0;
      if (filterMode === 'WITH_FILES' && count === 0) return false;
      if (filterMode === 'WITHOUT_FILES' && count > 0) return false;
      if (!q) return true;
      return emp.name.toLowerCase().includes(q);
    });
  }, [sortedMasterEmployees, employeeFilesMap, searchQuery, filterMode]);

  const selectedEmployee = useMemo(
    () => sortedMasterEmployees.find((e) => e.id === selectedEmployeeId) || null,
    [sortedMasterEmployees, selectedEmployeeId]
  );

  const selectedEmployeeFiles = useMemo(() => {
    if (!selectedEmployee) return [];
    return employeeFilesMap.get(selectedEmployee.id) || [];
  }, [selectedEmployee, employeeFilesMap]);

  const linkableCandidateFiles = useMemo(() => {
    if (!selectedEmployee || !showLinkDrawer) return [];
    const existingIds = new Set(selectedEmployeeFiles.map((item) => item.file.id));
    const q = linkSearchQuery.trim().toLowerCase();
    return files
      .filter((f) => {
        if (existingIds.has(f.id)) return false;
        if (!q) return true;
        return (
          f.name.toLowerCase().includes(q) ||
          f.originalName.toLowerCase().includes(q) ||
          f.department.toLowerCase().includes(q) ||
          getFolderPathLabel(f.folderId).toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [selectedEmployee, showLinkDrawer, selectedEmployeeFiles, files, linkSearchQuery]);

  const handleToggleLink = async (file: FileItem, targetMasterEmployeeId: string) => {
    setLinkingFileId(file.id);
    try {
      await onLinkFileToEmployee(file, targetMasterEmployeeId);
    } finally {
      setLinkingFileId(null);
    }
  };

  if (selectedEmployee) {
    const schedule = resolveWorkSchedule(selectedEmployee.workSchedule, selectedEmployee.name);
    const directCount = selectedEmployeeFiles.filter((f) => f.matchType === 'direct').length;
    const autoCount = selectedEmployeeFiles.filter((f) => f.matchType === 'name').length;

    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedEmployeeId(null);
              setShowLinkDrawer(false);
              setLinkSearchQuery('');
            }}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer self-start"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Pegawai</span>
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowLinkDrawer((prev) => !prev)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Link2 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>{showLinkDrawer ? 'Tutup Panel Tautan' : 'Tautkan Berkas Arsip'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onUploadForEmployee(selectedEmployee)}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Unggah Berkas Pegawai</span>
            </button>
          </div>
        </div>

        {/* Employee Header */}
        <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                  Kelengkapan Berkas Pegawai
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white break-words">
                  {selectedEmployee.name}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Jadwal:{' '}
                    <strong className="text-slate-700 dark:text-slate-200">
                      {schedule === 'MON_FRI' ? 'Senin–Jumat' : 'Semua Hari'}
                    </strong>
                  </span>
                  <span className="font-mono tabular-nums">
                    {directCount} tertaut langsung · {autoCount} cocok nama arsip
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-left sm:text-right shrink-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Total Dokumen
              </p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {selectedEmployeeFiles.length}
              </p>
            </div>
          </div>
        </div>

        {/* Admin: Link existing archive file */}
        {isAdmin && showLinkDrawer && (
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-blue-50/40 dark:bg-blue-950/20 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                  Tautkan Berkas yang Sudah Ada ke {selectedEmployee.name}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pilih berkas arsip lain (misalnya SIP, SIPA, STR, SK, atau dokumen dengan nama berbeda) agar muncul di daftar pegawai ini.
                </p>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={linkSearchQuery}
                onChange={(e) => setLinkSearchQuery(e.target.value)}
                placeholder="Cari nama berkas, kategori, atau folder arsip..."
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-4 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {linkableCandidateFiles.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                Tidak ada berkas arsip lain yang cocok dengan pencarian Anda.
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                {linkableCandidateFiles.map((candidate) => (
                  <div
                    key={candidate.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {candidate.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {getFolderPathLabel(candidate.folderId)} · {candidate.department}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={linkingFileId === candidate.id}
                      onClick={() => handleToggleLink(candidate, selectedEmployee.id)}
                      className="min-h-[36px] shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>{linkingFileId === candidate.id ? 'Menautkan...' : 'Tautkan'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Employee File List */}
        {selectedEmployeeFiles.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 mx-auto">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Belum ada file untuk {selectedEmployee.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Gunakan tombol &ldquo;Unggah Berkas Pegawai&rdquo; untuk menambahkan berkas baru khusus pegawai ini, atau gunakan &ldquo;Tautkan Berkas Arsip&rdquo; bila berkas sudah ada di folder lain.
              </p>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {selectedEmployeeFiles.map(({ file, matchType }) => {
              const Icon = getFileIcon(file.mimeType, file.originalName);
              const isDownloading = downloadingId === file.id;
              const isUnlinking = linkingFileId === file.id;
              return (
                <div
                  key={file.id}
                  onClick={() => onSelectFile(file)}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-blue-700 dark:text-blue-400 shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white break-words">
                          {file.name}
                        </p>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                            matchType === 'direct'
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {matchType === 'direct' ? 'Tertaut Langsung' : 'Cocok Nama'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                        Folder: <span className="font-medium text-slate-700 dark:text-slate-300">{getFolderPathLabel(file.folderId)}</span> · {file.department}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {formatBytes(file.sizeBytes)} · Diunggah {formatDateId(file.createdAt)} · {file.downloadCount}× unduhan
                      </p>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-2 shrink-0 self-end sm:self-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isAdmin && matchType === 'direct' && (
                      <button
                        type="button"
                        disabled={isUnlinking}
                        onClick={() => handleToggleLink(file, '')}
                        title="Lepas tautan langsung dari pegawai ini"
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        <Link2Off className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">
                          {isUnlinking ? 'Melepas...' : 'Lepas Tautan'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={() => onDownloadFile(file)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isDownloading ? 'Mengunduh...' : 'Unduh'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/70 flex items-center justify-center text-blue-700 dark:text-blue-400 shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Direktori Master Data Pegawai — {folderName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Klik nama pegawai di bawah untuk menampilkan seluruh berkas milik pegawai tersebut (SPK RKK, SIP/SIPA, STR, maupun berkas yang diunggah langsung).
            </p>
          </div>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-slate-200 dark:border-slate-800 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50/60 dark:bg-slate-950/40">
        <div className="px-5 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Total Pegawai (Master Data)
          </p>
          <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {summaryStats.totalEmployees}
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Pegawai Memiliki Berkas
          </p>
          <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {summaryStats.withFiles}{' '}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              / {summaryStats.totalEmployees}
            </span>
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Total Berkas Terkait Pegawai
          </p>
          <p className="text-lg font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400">
            {summaryStats.totalMatchedDocs}
          </p>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama pegawai dari Master Data..."
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-4 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setFilterMode('ALL')}
            className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold cursor-pointer transition-colors ${
              filterMode === 'ALL'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            Semua ({summaryStats.totalEmployees})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('WITH_FILES')}
            className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold cursor-pointer transition-colors ${
              filterMode === 'WITH_FILES'
                ? 'bg-emerald-700 text-white'
                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            Ada Berkas ({summaryStats.withFiles})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('WITHOUT_FILES')}
            className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold cursor-pointer transition-colors ${
              filterMode === 'WITHOUT_FILES'
                ? 'bg-amber-600 text-white'
                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            Belum Ada ({summaryStats.withoutFiles})
          </button>
        </div>
      </div>

      {/* Clickable Employee Directory */}
      {filteredEmployees.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {sortedMasterEmployees.length === 0
            ? 'Master Data Pegawai masih kosong. Silakan tambahkan daftar nama pegawai di folder Kehadiran Pegawai.'
            : 'Tidak ada nama pegawai yang cocok dengan filter atau kata kunci Anda.'}
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {filteredEmployees.map((emp, idx) => {
            const matched = employeeFilesMap.get(emp.id) || [];
            const schedule = resolveWorkSchedule(emp.workSchedule, emp.name);
            return (
              <button
                key={emp.id}
                type="button"
                onClick={() => setSelectedEmployeeId(emp.id)}
                className="w-full text-left px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-blue-50/60 dark:hover:bg-blue-950/30 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-7 text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors truncate">
                      {emp.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {schedule === 'MON_FRI' ? 'Jadwal Senin–Jumat' : 'Jadwal Semua Hari'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-xs font-mono tabular-nums font-semibold px-2.5 py-1 rounded-lg ${
                      matched.length > 0
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {matched.length > 0 ? `${matched.length} berkas` : '0 berkas'}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
