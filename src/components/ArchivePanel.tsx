import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Calendar,
  ChevronRight,
  Download,
  Eye,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Tags,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ARCHIVE_ROOT_FOLDER_ID,
  BLUEPRINT_LIMITS,
  DEFAULT_CATEGORY_NAMES,
  type CategoryItem,
  type FileItem,
  type FolderItem,
} from '../types/vault';
import { formatBytes, formatDateId } from '../lib/vaultApi';

interface ArchivePanelProps {
  categories: CategoryItem[];
  folders: FolderItem[];
  files: FileItem[];
  isAdmin: boolean;
  downloadingId: string | null;
  onOpenUploadModal: (folderId?: string) => void;
  onOpenCategoryManager: () => void;
  onCreateCategory: (name: string) => Promise<void>;
  onCreateFolder: (payload: {
    name: string;
    department: string;
    description: string;
    parentId: string;
  }) => Promise<FolderItem | void>;
  onUpdateFolder: (
    folderId: string,
    payload: {
      name: string;
      department: string;
      description: string;
      parentId: string;
    }
  ) => Promise<FolderItem | void>;
  onDeleteFolder: (folder: FolderItem) => Promise<void>;
  onSelectFile: (file: FileItem) => void;
  onPreviewFile?: (file: FileItem) => void;
  onDownloadFile: (file: FileItem) => Promise<void>;
  onSyncSchedulesAndAttendance?: () => Promise<void>;
  syncingAutoArchives?: boolean;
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

function extractYearScore(name: string): number {
  const match = /\b(19\d{2}|20\d{2}|21\d{2})\b/.exec(name);
  return match ? Number(match[1]) : -1;
}

export const ArchivePanel: React.FC<ArchivePanelProps> = ({
  categories,
  folders,
  files,
  isAdmin,
  downloadingId,
  onOpenUploadModal,
  onOpenCategoryManager,
  onCreateCategory,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onSelectFile,
  onPreviewFile,
  onDownloadFile,
  onSyncSchedulesAndAttendance,
  syncingAutoArchives = false,
}) => {
  const [currentFolderId, setCurrentFolderId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Create / Edit Modal state
  const [modalMode, setModalMode] = useState<'year' | 'category' | 'subfolder' | 'edit' | null>(
    null
  );
  const [editingFolder, setEditingFolder] = useState<FolderItem | null>(null);
  const [formName, setFormName] = useState('');
  const [formDepartment, setFormDepartment] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [showInlineNewCategory, setShowInlineNewCategory] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Batch seed categories inside a year folder
  const [seedingCategories, setSeedingCategories] = useState(false);

  // Delete confirmation modal state
  const [deletingTarget, setDeletingTarget] = useState<FolderItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const categoryNames = useMemo(() => {
    return categories.length > 0
      ? categories.map((c) => c.name)
      : [...DEFAULT_CATEGORY_NAMES];
  }, [categories]);

  const folderMap = useMemo(() => {
    const map = new Map<string, FolderItem>();
    folders.forEach((f) => map.set(f.id, f));
    return map;
  }, [folders]);

  // Collect all folders belonging to the annual archive tree (excluding the hidden root container)
  const archiveTreeFolderIds = useMemo(() => {
    const ids = new Set<string>();
    const rootQueue: string[] = [];
    for (const f of folders) {
      if (f.parentId === ARCHIVE_ROOT_FOLDER_ID) {
        ids.add(f.id);
        rootQueue.push(f.id);
      }
    }
    let idx = 0;
    while (idx < rootQueue.length) {
      const parentId = rootQueue[idx++];
      for (const f of folders) {
        if (f.parentId === parentId && !ids.has(f.id)) {
          ids.add(f.id);
          rootQueue.push(f.id);
        }
      }
    }
    return ids;
  }, [folders]);

  const archiveFolders = useMemo(
    () => folders.filter((f) => archiveTreeFolderIds.has(f.id)),
    [folders, archiveTreeFolderIds]
  );

  const archiveFiles = useMemo(
    () => files.filter((f) => archiveTreeFolderIds.has(f.folderId)),
    [files, archiveTreeFolderIds]
  );

  // Direct children map for quick lookup
  const childrenByParent = useMemo(() => {
    const map = new Map<string, FolderItem[]>();
    for (const f of archiveFolders) {
      const list = map.get(f.parentId) || [];
      list.push(f);
      map.set(f.parentId, list);
    }
    return map;
  }, [archiveFolders]);

  // Direct files map
  const filesByFolder = useMemo(() => {
    const map = new Map<string, FileItem[]>();
    for (const f of archiveFiles) {
      const list = map.get(f.folderId) || [];
      list.push(f);
      map.set(f.folderId, list);
    }
    return map;
  }, [archiveFiles]);

  // Recursive stats per folder
  const folderStats = useMemo(() => {
    const stats = new Map<string, { directSubFolders: number; totalSubFolders: number; totalFiles: number }>();

    const compute = (folderId: string): { totalSubFolders: number; totalFiles: number } => {
      const existing = stats.get(folderId);
      if (existing) {
        return { totalSubFolders: existing.totalSubFolders, totalFiles: existing.totalFiles };
      }
      const directKids = childrenByParent.get(folderId) || [];
      const directFiles = (filesByFolder.get(folderId) || []).length;
      let subCount = directKids.length;
      let fileCount = directFiles;
      for (const kid of directKids) {
        const kidStats = compute(kid.id);
        subCount += kidStats.totalSubFolders;
        fileCount += kidStats.totalFiles;
      }
      stats.set(folderId, {
        directSubFolders: directKids.length,
        totalSubFolders: subCount,
        totalFiles: fileCount,
      });
      return { totalSubFolders: subCount, totalFiles: fileCount };
    };

    for (const f of archiveFolders) {
      compute(f.id);
    }
    return stats;
  }, [archiveFolders, childrenByParent, filesByFolder]);

  // Year folders (Level 0)
  const yearFolders = useMemo(() => {
    return (childrenByParent.get(ARCHIVE_ROOT_FOLDER_ID) || []).slice().sort((a, b) => {
      const ya = extractYearScore(a.name);
      const yb = extractYearScore(b.name);
      if (ya !== yb) return yb - ya;
      return b.name.localeCompare(a.name, 'id');
    });
  }, [childrenByParent]);

  const activeFolder = currentFolderId ? folderMap.get(currentFolderId) : undefined;

  const breadcrumbs = useMemo(() => {
    if (!currentFolderId) return [];
    const chain: FolderItem[] = [];
    let cursor = currentFolderId;
    const visited = new Set<string>();
    while (cursor && cursor !== ARCHIVE_ROOT_FOLDER_ID && !visited.has(cursor)) {
      visited.add(cursor);
      const item = folderMap.get(cursor);
      if (!item) break;
      chain.unshift(item);
      cursor = item.parentId || '';
    }
    return chain;
  }, [currentFolderId, folderMap]);

  const depth = breadcrumbs.length; // 0 = root (years), 1 = inside year (category folders), 2+ = inside category/sub-folder

  const getArchivePathLabel = (folderId: string): string => {
    const chain: string[] = [];
    let cursor = folderId;
    const visited = new Set<string>();
    while (cursor && cursor !== ARCHIVE_ROOT_FOLDER_ID && !visited.has(cursor)) {
      visited.add(cursor);
      const item = folderMap.get(cursor);
      if (!item) break;
      chain.unshift(item.name);
      cursor = item.parentId || '';
    }
    return chain.join(' / ');
  };

  // Direct sub-folders at the current level
  const currentChildFolders = useMemo(() => {
    if (!currentFolderId) return yearFolders;
    const q = searchQuery.trim().toLowerCase();
    const list = (childrenByParent.get(currentFolderId) || []).slice();
    list.sort((a, b) => a.name.localeCompare(b.name, 'id'));
    return list.filter((f) => {
      if (depth === 1 && categoryFilter !== 'ALL' && f.department !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.department.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q)
      );
    });
  }, [currentFolderId, yearFolders, childrenByParent, searchQuery, depth, categoryFilter]);

  // Direct files inside the current folder
  const currentDirectFiles = useMemo(() => {
    if (!currentFolderId) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = (filesByFolder.get(currentFolderId) || []).slice().sort((a, b) => {
      const ma = /(\d{4}-\d{2})/.exec(a.originalName || a.name)?.[1] || '';
      const mb = /(\d{4}-\d{2})/.exec(b.originalName || b.name)?.[1] || '';
      if (ma && mb && ma !== mb) return ma.localeCompare(mb);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    if (!q) return list;
    return list.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.originalName.toLowerCase().includes(q) ||
        f.department.toLowerCase().includes(q) ||
        f.uploadedByName.toLowerCase().includes(q)
    );
  }, [currentFolderId, filesByFolder, searchQuery]);

  // Global / Subtree search results when searchQuery is non-empty
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { folders: [] as FolderItem[], files: [] as FileItem[] };

    // Determine scope: entire archive if at root, or descendants of currentFolderId
    const scopedFolderIds = new Set<string>();
    if (!currentFolderId) {
      archiveTreeFolderIds.forEach((id) => scopedFolderIds.add(id));
    } else {
      const queue = [currentFolderId];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const kid of childrenByParent.get(cur) || []) {
          if (!scopedFolderIds.has(kid.id)) {
            scopedFolderIds.add(kid.id);
            queue.push(kid.id);
          }
        }
      }
    }

    const matchedFolders = archiveFolders
      .filter((f) => {
        if (!scopedFolderIds.has(f.id)) return false;
        // Skip direct children when inside a folder since they are already shown in the main grid
        if (currentFolderId && f.parentId === currentFolderId) return false;
        if (depth === 1 && categoryFilter !== 'ALL' && f.department !== categoryFilter) {
          return false;
        }
        return (
          f.name.toLowerCase().includes(q) ||
          f.department.toLowerCase().includes(q) ||
          f.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => getArchivePathLabel(a.id).localeCompare(getArchivePathLabel(b.id), 'id'));

    const fileScopeIds = new Set(scopedFolderIds);
    if (currentFolderId) fileScopeIds.delete(currentFolderId); // direct files shown separately

    const matchedFiles = archiveFiles.filter((f) => {
      if (!fileScopeIds.has(f.folderId)) return false;
      if (depth === 1 && categoryFilter !== 'ALL' && f.department !== categoryFilter) {
        return false;
      }
      return (
        f.name.toLowerCase().includes(q) ||
        f.originalName.toLowerCase().includes(q) ||
        f.department.toLowerCase().includes(q) ||
        f.uploadedByName.toLowerCase().includes(q)
      );
    });

    return { folders: matchedFolders, files: matchedFiles };
  }, [
    searchQuery,
    currentFolderId,
    archiveTreeFolderIds,
    childrenByParent,
    archiveFolders,
    archiveFiles,
    depth,
    categoryFilter,
  ]);

  // Totals for root KPI strip
  const totalCategoryFoldersCount = useMemo(() => {
    const yearIdSet = new Set(yearFolders.map((y) => y.id));
    return archiveFolders.filter((f) => yearIdSet.has(f.parentId)).length;
  }, [yearFolders, archiveFolders]);

  const navigateToFolder = (folderId: string) => {
    setCurrentFolderId(folderId);
    setSearchQuery('');
    setCategoryFilter('ALL');
  };

  const navigateUp = () => {
    if (!activeFolder || activeFolder.parentId === ARCHIVE_ROOT_FOLDER_ID || !activeFolder.parentId) {
      navigateToFolder('');
      return;
    }
    navigateToFolder(activeFolder.parentId);
  };

  const openAddYearModal = () => {
    const currentYear = new Date().getFullYear();
    const existingNames = new Set(yearFolders.map((y) => y.name.trim()));
    const suggestedYear = [currentYear, currentYear + 1, currentYear - 1, currentYear - 2].find(
      (yr) => !existingNames.has(String(yr))
    );
    setModalMode('year');
    setEditingFolder(null);
    setFormName(suggestedYear ? String(suggestedYear) : '');
    setFormDepartment(categoryNames[0] || 'LAPORAN');
    setFormDescription('');
    setShowInlineNewCategory(false);
    setCustomCategoryName('');
    setFormError(null);
  };

  const openAddCategoryFolderModal = () => {
    if (!currentFolderId) return;
    const existingLower = new Set(
      (childrenByParent.get(currentFolderId) || []).map((f) => f.name.trim().toLowerCase())
    );
    const firstUnusedCat =
      categoryNames.find((cat) => !existingLower.has(cat.toLowerCase())) || categoryNames[0] || 'LAPORAN';

    setModalMode('category');
    setEditingFolder(null);
    setFormDepartment(firstUnusedCat);
    setFormName(firstUnusedCat);
    setFormDescription('');
    setShowInlineNewCategory(false);
    setCustomCategoryName('');
    setFormError(null);
  };

  const openAddSubFolderModal = () => {
    if (!currentFolderId || !activeFolder) return;
    setModalMode('subfolder');
    setEditingFolder(null);
    setFormDepartment(
      categoryNames.includes(activeFolder.department) ? activeFolder.department : categoryNames[0] || 'LAPORAN'
    );
    setFormName('');
    setFormDescription('');
    setShowInlineNewCategory(false);
    setCustomCategoryName('');
    setFormError(null);
  };

  const openEditModal = (folder: FolderItem) => {
    setModalMode('edit');
    setEditingFolder(folder);
    setFormName(folder.name);
    setFormDepartment(folder.department || categoryNames[0] || 'LAPORAN');
    setFormDescription(folder.description || '');
    setShowInlineNewCategory(false);
    setCustomCategoryName('');
    setFormError(null);
  };

  const closeModal = () => {
    setModalMode(null);
    setEditingFolder(null);
    setFormError(null);
  };

  const handleCategoryDropdownChange = (nextCategory: string) => {
    const prevCategory = formDepartment;
    setFormDepartment(nextCategory);
    if (
      modalMode === 'category' &&
      (!formName.trim() || formName.trim().toLowerCase() === prevCategory.trim().toLowerCase())
    ) {
      setFormName(nextCategory);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    if (
      cleanName.length < BLUEPRINT_LIMITS.folderNameMin ||
      cleanName.length > BLUEPRINT_LIMITS.folderNameMax
    ) {
      setFormError(`Nama folder wajib diisi (1–${BLUEPRINT_LIMITS.folderNameMax} karakter).`);
      return;
    }

    const targetParentId =
      modalMode === 'edit' && editingFolder
        ? editingFolder.parentId
        : modalMode === 'year'
          ? ARCHIVE_ROOT_FOLDER_ID
          : currentFolderId;

    const siblings = childrenByParent.get(targetParentId) || [];
    const duplicate = siblings.some(
      (s) =>
        s.id !== editingFolder?.id &&
        s.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setFormError(
        modalMode === 'year'
          ? `Folder tahun "${cleanName}" sudah ada.`
          : `Folder "${cleanName}" sudah ada di dalam folder ini.`
      );
      return;
    }

    setFormSubmitting(true);
    setFormError(null);
    try {
      let resolvedCategory = formDepartment || categoryNames[0] || 'LAPORAN';

      if (showInlineNewCategory && isAdmin) {
        const cleanCat = customCategoryName.trim();
        if (
          cleanCat.length < BLUEPRINT_LIMITS.departmentMin ||
          cleanCat.length > BLUEPRINT_LIMITS.departmentMax
        ) {
          setFormError(
            `Nama kategori baru harus ${BLUEPRINT_LIMITS.departmentMin}–${BLUEPRINT_LIMITS.departmentMax} karakter.`
          );
          setFormSubmitting(false);
          return;
        }
        const alreadyCat = categoryNames.find(
          (c) => c.toLowerCase() === cleanCat.toLowerCase()
        );
        if (!alreadyCat) {
          await onCreateCategory(cleanCat);
          resolvedCategory = cleanCat;
        } else {
          resolvedCategory = alreadyCat;
        }
      }

      if (modalMode === 'edit' && editingFolder) {
        await onUpdateFolder(editingFolder.id, {
          name: cleanName,
          department: resolvedCategory,
          description: formDescription.trim().slice(0, BLUEPRINT_LIMITS.folderDescMax),
          parentId: editingFolder.parentId,
        });
      } else {
        await onCreateFolder({
          name: cleanName,
          department:
            modalMode === 'year'
              ? categoryNames[0] || 'LAPORAN'
              : resolvedCategory,
          description: formDescription.trim().slice(0, BLUEPRINT_LIMITS.folderDescMax),
          parentId: targetParentId,
        });
      }
      closeModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan folder arsip.');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleSeedAllCategoriesInYear = async () => {
    if (!currentFolderId || depth !== 1 || seedingCategories) return;
    const existingLower = new Set(
      (childrenByParent.get(currentFolderId) || []).map((f) => f.name.trim().toLowerCase())
    );
    const missingCategories = categoryNames.filter(
      (cat) => !existingLower.has(cat.trim().toLowerCase())
    );
    if (missingCategories.length === 0) return;

    setSeedingCategories(true);
    try {
      for (const cat of missingCategories) {
        await onCreateFolder({
          name: cat,
          department: cat,
          description: `Arsip kategori ${cat} tahun ${activeFolder?.name || ''}`.trim(),
          parentId: currentFolderId,
        });
      }
    } finally {
      setSeedingCategories(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeleteBusy(true);
    try {
      await onDeleteFolder(deletingTarget);
      if (currentFolderId === deletingTarget.id) {
        navigateUp();
      }
      setDeletingTarget(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  // Filtered year folders when at Root level
  const visibleYearFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return yearFolders;
    return yearFolders.filter(
      (y) =>
        y.name.toLowerCase().includes(q) ||
        y.description.toLowerCase().includes(q)
    );
  }, [yearFolders, searchQuery]);

  const missingCategoryCountInYear = useMemo(() => {
    if (depth !== 1 || !currentFolderId) return 0;
    const existingLower = new Set(
      (childrenByParent.get(currentFolderId) || []).map((f) => f.name.trim().toLowerCase())
    );
    return categoryNames.filter((cat) => !existingLower.has(cat.trim().toLowerCase())).length;
  }, [depth, currentFolderId, childrenByParent, categoryNames]);

  return (
    <div className="space-y-6">
      {/* Header & Summary Strip */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Archive className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                  {activeFolder
                    ? depth === 1
                      ? `Arsip Tahun ${activeFolder.name}`
                      : activeFolder.name
                    : 'Arsip Dokumen per Tahun'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {activeFolder
                    ? depth === 1
                      ? `Kelola folder per kategori di dalam tahun ${activeFolder.name}`
                      : `Kategori ${activeFolder.department} · Simpan & kelola berkas arsip di server lokal`
                    : 'Pilih folder tahun untuk melihat atau menambahkan folder per kategori'}
                </p>
              </div>
            </div>

            {/* Summary KPI Metadata */}
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400 font-medium">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <strong className="text-slate-900 dark:text-white font-semibold">
                  {yearFolders.length}
                </strong>{' '}
                folder tahun
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Layers className="w-3.5 h-3.5 text-slate-500" />
                <strong className="text-slate-900 dark:text-white font-semibold">
                  {totalCategoryFoldersCount}
                </strong>{' '}
                folder kategori
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <FileText className="w-3.5 h-3.5 text-slate-500" />
                <strong className="text-slate-900 dark:text-white font-semibold">
                  {archiveFiles.length}
                </strong>{' '}
                berkas tersimpan
              </span>
            </div>
          </div>

          {/* Primary Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!currentFolderId ? (
              <>
                <button
                  type="button"
                  onClick={openAddYearModal}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Folder Tahun</span>
                </button>
                {onSyncSchedulesAndAttendance && (
                  <button
                    type="button"
                    disabled={syncingAutoArchives}
                    onClick={onSyncSchedulesAndAttendance}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className={`w-4 h-4 ${syncingAutoArchives ? 'animate-spin' : ''}`} />
                    <span>{syncingAutoArchives ? 'Menyinkronkan...' : 'Perbarui Shift & Kehadiran'}</span>
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={onOpenCategoryManager}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Tags className="w-4 h-4" />
                    <span>Kelola Kategori</span>
                  </button>
                )}
              </>
            ) : depth === 1 ? (
              <>
                <button
                  type="button"
                  onClick={openAddCategoryFolderModal}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FolderPlus className="w-4 h-4" />
                  <span>Tambah Folder Kategori</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenUploadModal(currentFolderId)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  <span>Unggah Berkas</span>
                </button>
                {onSyncSchedulesAndAttendance && (
                  <button
                    type="button"
                    disabled={syncingAutoArchives}
                    onClick={onSyncSchedulesAndAttendance}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className={`w-4 h-4 ${syncingAutoArchives ? 'animate-spin' : ''}`} />
                    <span>{syncingAutoArchives ? 'Menyinkronkan...' : 'Perbarui Shift & Kehadiran'}</span>
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={onOpenCategoryManager}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Tags className="w-4 h-4" />
                    <span>Kategori</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenUploadModal(currentFolderId)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  <span>Unggah Berkas</span>
                </button>
                <button
                  type="button"
                  onClick={openAddSubFolderModal}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FolderPlus className="w-4 h-4" />
                  <span>Tambah Sub-Folder</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Breadcrumb Bar (when inside a Year or Category folder) */}
        {currentFolderId && (
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Navigasi folder arsip" className="flex flex-wrap items-center gap-1.5 text-sm">
              <button
                type="button"
                onClick={navigateUp}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 mr-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali</span>
              </button>

              <button
                type="button"
                onClick={() => navigateToFolder('')}
                className="px-2 py-1 rounded-md text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer"
              >
                Arsip Tahun
              </button>

              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={crumb.id}>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {isLast ? (
                      <span className="px-2 py-1 text-xs font-bold text-slate-900 dark:text-white">
                        {idx === 0 ? `Tahun ${crumb.name}` : crumb.name}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => navigateToFolder(crumb.id)}
                        className="px-2 py-1 rounded-md text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer"
                      >
                        {idx === 0 ? `Tahun ${crumb.name}` : crumb.name}
                      </button>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>

            {depth === 1 && missingCategoryCountInYear > 0 && (
              <button
                type="button"
                disabled={seedingCategories}
                onClick={handleSeedAllCategoriesInYear}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/40 px-3 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>
                  {seedingCategories
                    ? 'Membuat folder...'
                    : `Buat ${missingCategoryCountInYear} Kategori Standar`}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Search & Category Filter Row */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                !currentFolderId
                  ? 'Cari tahun, folder kategori, atau nama berkas arsip...'
                  : depth === 1
                    ? `Cari folder kategori atau berkas di tahun ${activeFolder?.name || ''}...`
                    : `Cari sub-folder atau berkas di ${activeFolder?.name || ''}...`
              }
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 pl-10 pr-9 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-900"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Hapus pencarian"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {depth === 1 && (childrenByParent.get(currentFolderId) || []).length > 0 && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter kategori"
              className="min-h-[44px] sm:w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="ALL">Semua Kategori ({(childrenByParent.get(currentFolderId) || []).length})</option>
              {categoryNames.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* LEVEL 0: YEAR FOLDERS GRID */}
      {!currentFolderId && (
        <section aria-label="Daftar Folder Tahun Arsip" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              Folder per Tahun
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {visibleYearFolders.length} tahun ditampilkan
            </span>
          </div>

          {visibleYearFolders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
              <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center mx-auto">
                <Calendar className="w-6 h-6" />
              </div>
              <h4 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                {searchQuery ? 'Folder tahun tidak ditemukan' : 'Belum ada folder tahun arsip'}
              </h4>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {searchQuery
                  ? `Tidak ada folder tahun yang cocok dengan "${searchQuery}".`
                  : 'Tambahkan folder tahun (misalnya 2026 atau 2025) untuk mulai mengelompokkan arsip per kategori.'}
              </p>
              {!searchQuery && (
                <button
                  type="button"
                  onClick={openAddYearModal}
                  className="mt-5 min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Folder Tahun</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleYearFolders.map((yearFolder) => {
                const st = folderStats.get(yearFolder.id) || {
                  directSubFolders: 0,
                  totalSubFolders: 0,
                  totalFiles: 0,
                };
                return (
                  <div
                    key={yearFolder.id}
                    onClick={() => navigateToFolder(yearFolder.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigateToFolder(yearFolder.id);
                      }
                    }}
                    className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-400 dark:hover:border-blue-600 transition-colors cursor-pointer flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:bg-blue-100 dark:group-hover:bg-blue-900/60 transition-colors">
                          <Folder className="w-6 h-6" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                            Arsip Tahun
                          </p>
                          <h4 className="text-xl font-bold text-slate-900 dark:text-white truncate tabular-nums">
                            {yearFolder.name}
                          </h4>
                        </div>
                      </div>

                      {isAdmin && (
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openEditModal(yearFolder)}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                            aria-label={`Edit folder tahun ${yearFolder.name}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTarget(yearFolder)}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
                            aria-label={`Hapus folder tahun ${yearFolder.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {yearFolder.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                        {yearFolder.description}
                      </p>
                    )}

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <span className="tabular-nums font-medium">
                        {st.directSubFolders} folder kategori · {st.totalFiles} berkas
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400">
                        Buka
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* LEVEL 1+: INSIDE A YEAR OR CATEGORY FOLDER */}
      {currentFolderId && activeFolder && (
        <section aria-label="Isi Folder Arsip" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {depth === 1 ? `Folder per Kategori (${activeFolder.name})` : 'Sub-Folder'}
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {currentChildFolders.length} folder
            </span>
          </div>

          {currentChildFolders.length === 0 ? (
            depth === 1 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 sm:p-10 text-center">
                <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center mx-auto">
                  <FolderPlus className="w-6 h-6" />
                </div>
                <h4 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                  {searchQuery || categoryFilter !== 'ALL'
                    ? 'Tidak ada folder kategori yang cocok'
                    : `Belum ada folder kategori di tahun ${activeFolder.name}`}
                </h4>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
                  {searchQuery || categoryFilter !== 'ALL'
                    ? 'Coba ubah kata kunci pencarian atau pilih "Semua Kategori".'
                    : `Tambahkan folder kategori (misalnya SPK RKK, SPO FARMASI, LAPORAN, MONEV) di dalam tahun ${activeFolder.name}.`}
                </p>
                {!searchQuery && categoryFilter === 'ALL' && (
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={openAddCategoryFolderModal}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <FolderPlus className="w-4 h-4" />
                      <span>Tambah Folder Kategori</span>
                    </button>
                    {missingCategoryCountInYear > 0 && (
                      <button
                        type="button"
                        disabled={seedingCategories}
                        onClick={handleSeedAllCategoriesInYear}
                        className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        <Layers className="w-4 h-4" />
                        <span>
                          {seedingCategories ? 'Membuat...' : 'Buat Semua Kategori Standar'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : null
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {currentChildFolders.map((subFolder) => {
                const st = folderStats.get(subFolder.id) || {
                  directSubFolders: 0,
                  totalSubFolders: 0,
                  totalFiles: 0,
                };
                return (
                  <div
                    key={subFolder.id}
                    onClick={() => navigateToFolder(subFolder.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigateToFolder(subFolder.id);
                      }
                    }}
                    className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-400 dark:hover:border-blue-600 transition-colors cursor-pointer flex flex-col justify-between gap-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:bg-blue-50 dark:group-hover:bg-blue-950/70 transition-colors">
                          <FolderOpen className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white break-words">
                            {subFolder.name}
                          </h4>
                          <p className="mt-0.5 text-xs font-medium text-blue-700 dark:text-blue-400 truncate">
                            {subFolder.department}
                          </p>
                        </div>
                      </div>

                      {isAdmin && (
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openEditModal(subFolder)}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                            aria-label={`Edit folder ${subFolder.name}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTarget(subFolder)}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
                            aria-label={`Hapus folder ${subFolder.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {subFolder.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                        {subFolder.description}
                      </p>
                    )}

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <span className="tabular-nums">
                        {st.directSubFolders > 0
                          ? `${st.directSubFolders} sub-folder · ${st.totalFiles} berkas`
                          : `${st.totalFiles} berkas`}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400">
                        Buka
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Direct Files Inside Current Folder */}
          <div className="pt-2 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Berkas di Folder Ini
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {currentDirectFiles.length} berkas
              </span>
            </div>

            {currentDirectFiles.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {searchQuery
                    ? `Tidak ada berkas langsung di folder "${activeFolder.name}" yang cocok dengan "${searchQuery}".`
                    : depth === 1
                      ? `Belum ada berkas langsung di root tahun ${activeFolder.name}. Pilih salah satu folder kategori di atas atau unggah berkas.`
                      : `Belum ada berkas di folder "${activeFolder.name}".`}
                </p>
                {!searchQuery && depth >= 2 && (
                  <button
                    type="button"
                    onClick={() => onOpenUploadModal(currentFolderId)}
                    className="mt-4 min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Unggah Berkas ke {activeFolder.name}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                {currentDirectFiles.map((file) => {
                  const Icon = getFileIcon(file.mimeType, file.name);
                  const isMissingOnDisk = file.fileAvailableOnDisk === false;
                  return (
                    <div
                      key={file.id}
                      className="p-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div
                        onClick={() => (onPreviewFile ? onPreviewFile(file) : onSelectFile(file))}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (onPreviewFile) {
                              onPreviewFile(file);
                            } else {
                              onSelectFile(file);
                            }
                          }
                        }}
                        className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {file.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                            <span className="truncate max-w-[220px]">{file.originalName}</span>
                            <span>·</span>
                            <span>{formatBytes(file.sizeBytes)}</span>
                            <span>·</span>
                            <span>{file.uploadedByName}</span>
                            <span>·</span>
                            <span>{formatDateId(file.createdAt)}</span>
                            {file.status === 'archived' && (
                              <>
                                <span>·</span>
                                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                  Diarsipkan
                                </span>
                              </>
                            )}
                            {isMissingOnDisk && (
                              <>
                                <span>·</span>
                                <span className="text-red-600 dark:text-red-400 font-semibold">
                                  File perlu diunggah ulang
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
                        {onPreviewFile && (
                          <button
                            type="button"
                            onClick={() => onPreviewFile(file)}
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-blue-200 dark:border-blue-800/80 bg-blue-50/70 dark:bg-blue-950/40 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectFile(file)}
                          className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          disabled={downloadingId === file.id}
                          onClick={() => onDownloadFile(file)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{downloadingId === file.id ? '...' : 'Unduh'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* SEARCH RESULTS ACROSS ARCHIVE SUBTREE */}
      {searchQuery.trim() !== '' && (
        <section aria-label="Hasil Pencarian Lanjutan" className="space-y-4">
          {searchResults.folders.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Folder Kategori / Sub-Folder yang Cocok ({searchResults.folders.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {searchResults.folders.map((fld) => {
                  const st = folderStats.get(fld.id);
                  return (
                    <button
                      key={fld.id}
                      type="button"
                      onClick={() => navigateToFolder(fld.id)}
                      className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-blue-400 dark:hover:border-blue-600 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <FolderOpen className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {fld.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {getArchivePathLabel(fld.id)} · {st?.totalFiles ?? 0} berkas
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {searchResults.files.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Berkas Arsip yang Cocok ({searchResults.files.length})
              </h3>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                {searchResults.files.map((file) => {
                  const Icon = getFileIcon(file.mimeType, file.name);
                  return (
                    <div
                      key={file.id}
                      className="p-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div
                        onClick={() => (onPreviewFile ? onPreviewFile(file) : onSelectFile(file))}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (onPreviewFile) {
                              onPreviewFile(file);
                            } else {
                              onSelectFile(file);
                            }
                          }
                        }}
                        className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {file.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                            {getArchivePathLabel(file.folderId)} · {file.department} ·{' '}
                            {formatBytes(file.sizeBytes)}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
                        {onPreviewFile && (
                          <button
                            type="button"
                            onClick={() => onPreviewFile(file)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-blue-200 dark:border-blue-800/80 bg-blue-50/70 dark:bg-blue-950/40 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectFile(file)}
                          className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          disabled={downloadingId === file.id}
                          onClick={() => onDownloadFile(file)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Unduh</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* CREATE / EDIT ARCHIVE FOLDER MODAL */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="archive-folder-modal-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />

            <div className="flex items-center justify-between gap-4">
              <h2
                id="archive-folder-modal-title"
                className="text-lg font-bold text-slate-900 dark:text-white"
              >
                {modalMode === 'year'
                  ? 'Tambah Folder Tahun'
                  : modalMode === 'category'
                    ? `Tambah Folder Kategori (${activeFolder?.name || ''})`
                    : modalMode === 'subfolder'
                      ? `Tambah Sub-Folder (${activeFolder?.name || ''})`
                      : 'Edit Folder Arsip'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="mt-5 space-y-4">
              {formError && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {(modalMode === 'category' ||
                modalMode === 'subfolder' ||
                (modalMode === 'edit' && editingFolder?.parentId !== ARCHIVE_ROOT_FOLDER_ID)) && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="archive-folder-category"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Kategori Dokumen
                    </label>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setShowInlineNewCategory((v) => !v)}
                        className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        {showInlineNewCategory ? 'Pilih dari daftar' : '+ Buat kategori baru'}
                      </button>
                    )}
                  </div>

                  {showInlineNewCategory && isAdmin ? (
                    <input
                      id="archive-folder-category"
                      type="text"
                      value={customCategoryName}
                      onChange={(e) => {
                        setCustomCategoryName(e.target.value);
                        if (modalMode === 'category') {
                          setFormName(e.target.value);
                        }
                      }}
                      maxLength={BLUEPRINT_LIMITS.departmentMax}
                      required
                      placeholder="Contoh: AKREDITASI FARMASI"
                      className="w-full min-h-[44px] rounded-xl border border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  ) : (
                    <select
                      id="archive-folder-category"
                      value={formDepartment}
                      onChange={(e) => handleCategoryDropdownChange(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {categoryNames.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="archive-folder-name"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {modalMode === 'year' ? 'Tahun Arsip' : 'Nama Folder'}
                </label>
                <input
                  id="archive-folder-name"
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.folderNameMax}
                  required
                  placeholder={
                    modalMode === 'year'
                      ? 'Contoh: 2026'
                      : modalMode === 'category'
                        ? 'Contoh: SPK RKK atau LAPORAN BULANAN'
                        : 'Contoh: Triwulan I'
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />

                {modalMode === 'year' && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[2024, 2025, 2026, 2027, 2028].map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => setFormName(String(yr))}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer tabular-nums ${
                          formName.trim() === String(yr)
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {yr}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="archive-folder-desc"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Keterangan (Opsional)
                </label>
                <textarea
                  id="archive-folder-desc"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.folderDescMax}
                  rows={2}
                  placeholder={
                    modalMode === 'year'
                      ? 'Contoh: Arsip dokumen instalasi farmasi tahun 2026'
                      : 'Keterangan singkat isi folder kategori ini...'
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={closeModal}
                  className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="min-h-[44px] rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {formSubmitting
                    ? 'Menyimpan...'
                    : modalMode === 'edit'
                      ? 'Simpan Perubahan'
                      : 'Simpan Folder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE FOLDER CONFIRMATION MODAL */}
      {deletingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-archive-folder-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <h2
              id="delete-archive-folder-title"
              className="text-lg font-bold text-slate-900 dark:text-white"
            >
              Hapus Folder "{deletingTarget.name}"?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {(folderStats.get(deletingTarget.id)?.totalSubFolders || 0) > 0 ||
              (folderStats.get(deletingTarget.id)?.totalFiles || 0) > 0
                ? 'Folder ini masih berisi sub-folder atau berkas. Hapus atau pindahkan seluruh isinya terlebih dahulu sebelum menghapus folder.'
                : 'Folder kosong ini akan dihapus permanen dari penyimpanan lokal server.'}
            </p>
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeletingTarget(null)}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={handleConfirmDelete}
                className="min-h-[44px] rounded-xl bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {deleteBusy ? 'Menghapus...' : 'Hapus Folder'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
