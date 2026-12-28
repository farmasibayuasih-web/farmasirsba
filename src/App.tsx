import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Archive,
  CalendarClock,
  CalendarX2,
  Check,
  ChevronRight,
  ClipboardList,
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
  LogOut,
  Moon,
  Pencil,
  ScrollText,
  Smartphone,
  Sun,
  Tags,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  googleProvider,
} from './lib/firebase';
import {
  cloneShiftScheduleMonth,
  createAtkRequestReport,
  createEmployeeAbsenceReport,
  createEmergencyTrolleyReport,
  createMasterAtkItem,
  createMasterEmployee,
  createNotulenLetter,
  createShiftScheduleRow,
  createStockOpnamePlan,
  createSuratRegister,
  createTemperatureMonitoringReport,
  createUmanPackage,
  createVaultCategory,
  createVaultFolder,
  deleteAtkRequestReport,
  deleteEmployeeAbsenceReport,
  deleteEmergencyTrolleyReport,
  deleteFolderFiles,
  deleteMasterAtkItem,
  deleteMasterEmployee,
  deleteNotulenLetter,
  deleteShiftScheduleRow,
  deleteStockOpnamePlan,
  deleteSuratRegister,
  deleteTemperatureMonitoringReport,
  deleteUmanPackage,
  deleteVaultCategory,
  deleteVaultFile,
  deleteVaultFolder,
  downloadVaultFile,
  fetchVaultEmployees,
  fetchVaultOverview,
  formatBytes,
  formatDateId,
  replaceVaultFile,
  seedDefaultMasterEmployees,
  seedDefaultStockOpnamePlan,
  seedNovember2026Shifts,
  submitMyVaultAccessRequest,
  syncArchiveSchedulesAndAttendance,
  updateAtkRequestReport,
  updateEmployeeAbsenceReport,
  updateEmergencyTrolleyReport,
  updateMasterAtkItem,
  updateMasterEmployee,
  updateNotulenLetter,
  updateShiftScheduleRow,
  updateStockOpnamePlan,
  updateSuratRegister,
  updateTemperatureMonitoringReport,
  updateUmanPackage,
  updateVaultCategory,
  updateVaultFile,
  updateVaultFolder,
  uploadVaultFile,
} from './lib/vaultApi';
import {
  ARCHIVE_ROOT_FOLDER_ID,
  DEFAULT_CATEGORY_NAMES,
  resolveWorkSchedule,
  type AccessRequestRecord,
  type ActiveEmployeeSession,
  type AtkRequestReportItem,
  type AtkRequestSlotsPayload,
  type AtkUnitSlotValue,
  type AuditLogAction,
  type CategoryItem,
  type EmergencyTrolleyReportItem,
  type EmployeeAbsenceReportItem,
  type EmployeeAbsenceSlotsPayload,
  type EmployeeRecord,
  type FileItem,
  type FolderItem,
  type MasterAtkItem,
  type MasterEmployeeItem,
  type NotulenLetterItem,
  type NotulenLetterPayload,
  type ShiftCodeCell,
  type ShiftScheduleItem,
  type StockOpnamePlanItem,
  type SuratRegisterItem,
  type SuratRegisterPayload,
  type TemperatureMonitoringReportItem,
  type UmanPackageItem,
  type UmanPackagePayload,
  type WorkScheduleType,
} from './types/vault';
import { VaultAuthScreen } from './components/VaultAuthScreen';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { UploadModal } from './components/UploadModal';
import { FolderModal } from './components/FolderModal';
import { CategoryManagerModal } from './components/CategoryManagerModal';
import { InstallAppSection } from './components/InstallAppSection';
import { EmergencyTrolleyPanel } from './components/EmergencyTrolleyPanel';
import { TemperatureMonitoringPanel } from './components/TemperatureMonitoringPanel';
import { EmployeeAbsencePanel } from './components/EmployeeAbsencePanel';
import { AtkRequestPanel } from './components/AtkRequestPanel';
import { EmployeeCompletenessPanel } from './components/EmployeeCompletenessPanel';
import { ShiftSchedulePanel } from './components/ShiftSchedulePanel';
import { StockOpnamePanel } from './components/StockOpnamePanel';
import { ArchivePanel } from './components/ArchivePanel';
import { FilePreviewModal } from './components/FilePreviewModal';
import { NotulenPanel } from './components/NotulenPanel';
import { UmanPanel } from './components/UmanPanel';

type ActiveTab =
  | 'archive'
  | 'shifts'
  | 'stockOpname'
  | 'notulen'
  | 'uman'
  | 'absence'
  | 'install';

function makeClientId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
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

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('arsippegawai_theme') === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('arsippegawai_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('arsippegawai_theme', 'light');
    }
  }, [darkMode]);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [employeeSession, setEmployeeSession] = useState<ActiveEmployeeSession | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('shifts');
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [emergencyTrolleyReports, setEmergencyTrolleyReports] = useState<
    EmergencyTrolleyReportItem[]
  >([]);
  const [temperatureMonitoringReports, setTemperatureMonitoringReports] = useState<
    TemperatureMonitoringReportItem[]
  >([]);
  const [employeeAbsenceReports, setEmployeeAbsenceReports] = useState<
    EmployeeAbsenceReportItem[]
  >([]);
  const [masterEmployees, setMasterEmployees] = useState<MasterEmployeeItem[]>([]);
  const [atkRequests, setAtkRequests] = useState<AtkRequestReportItem[]>([]);
  const [masterAtkItems, setMasterAtkItems] = useState<MasterAtkItem[]>([]);
  const [shiftSchedules, setShiftSchedules] = useState<ShiftScheduleItem[]>([]);
  const [stockOpnamePlans, setStockOpnamePlans] = useState<StockOpnamePlanItem[]>([]);
  const [notulenLetters, setNotulenLetters] = useState<NotulenLetterItem[]>([]);
  const [umanPackages, setUmanPackages] = useState<UmanPackageItem[]>([]);
  const [suratRegisters, setSuratRegisters] = useState<SuratRegisterItem[]>([]);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);

  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [myAccessRequest, setMyAccessRequest] = useState<AccessRequestRecord | null>(null);
  const [checkingAccess, setCheckingAccess] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState<string>('ALL');
  const [selectedFolderId, setSelectedFolderId] = useState<string>('ALL');
  const [currentFolderViewId, setCurrentFolderViewId] = useState<string>('');
  const [folderCategoryFilter, setFolderCategoryFilter] = useState<string>('ALL');
  const [folderSearchQuery, setFolderSearchQuery] = useState('');
  const [selectedFile, setSelectedFile] = useState<FileItem | null>(null);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadDefaultMasterEmployeeId, setUploadDefaultMasterEmployeeId] = useState<string>('');
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingFolder, setEditingFolder] = useState<FolderItem | null>(null);
  const [folderModalDefaultParentId, setFolderModalDefaultParentId] = useState<string>('');
  const [folderModalDefaultDept, setFolderModalDefaultDept] = useState<string>('');
  const [inlineEditCatId, setInlineEditCatId] = useState<string | null>(null);
  const [inlineEditCatName, setInlineEditCatName] = useState('');
  const [inlineCatBusy, setInlineCatBusy] = useState(false);
  const [isEditingFile, setIsEditingFile] = useState(false);
  const [editFileName, setEditFileName] = useState('');
  const [editFileDepartment, setEditFileDepartment] = useState('');
  const [editFileDescription, setEditFileDescription] = useState('');
  const [editFileMasterEmployeeId, setEditFileMasterEmployeeId] = useState('');
  const [savingFileEdit, setSavingFileEdit] = useState(false);
  const [replacingFileId, setReplacingFileId] = useState<string | null>(null);
  const [bulkRestoringSpk, setBulkRestoringSpk] = useState(false);
  const [confirmDeleteFolderFiles, setConfirmDeleteFolderFiles] = useState<string | null>(null);
  const [deletingFolderFiles, setDeletingFolderFiles] = useState(false);
  const [syncingAutoArchives, setSyncingAutoArchives] = useState(false);
  const replaceFileInputRef = useRef<HTMLInputElement>(null);
  const bulkSpkInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setConfirmDeleteFolderFiles(null);
  }, [currentFolderViewId]);

  useEffect(() => {
    setIsEditingFile(false);
    if (selectedFile) {
      setEditFileName(selectedFile.name);
      setEditFileDepartment(selectedFile.department);
      setEditFileDescription(selectedFile.description || '');
      setEditFileMasterEmployeeId(selectedFile.masterEmployeeId || '');
    }
  }, [selectedFile]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const loadVaultData = useCallback(async () => {
    setVaultLoading(true);
    setVaultError(null);
    try {
      const overview = await fetchVaultOverview();
      setCategories(overview.categories || []);
      setFolders(overview.folders);
      setFiles(overview.files);
      setEmergencyTrolleyReports(overview.emergencyTrolleyReports || []);
      setTemperatureMonitoringReports(overview.temperatureMonitoringReports || []);
      setEmployeeAbsenceReports(overview.employeeAbsenceReports || []);
      setMasterEmployees(overview.masterEmployees || []);
      setAtkRequests(overview.atkRequests || []);
      setMasterAtkItems(overview.masterAtkItems || []);
      setShiftSchedules(overview.shiftSchedules || []);
      setStockOpnamePlans(overview.stockOpnamePlans || []);
      setNotulenLetters(overview.notulenLetters || []);
      setUmanPackages(overview.umanPackages || []);
      setSuratRegisters(overview.suratRegisters || []);
      return overview;
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : 'Gagal memuat data penyimpanan.');
      return null;
    } finally {
      setVaultLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'archive' && firebaseUser && employeeSession) {
      void fetchVaultOverview()
        .then((overview) => {
          setFolders(overview.folders);
          setFiles(overview.files);
        })
        .catch(() => {});
    }
  }, [activeTab, firebaseUser, employeeSession]);

  const pushAuditLog = useCallback(
    async (_entry: {
      action: AuditLogAction;
      targetId: string;
      targetName: string;
      targetType:
        | 'file'
        | 'folder'
        | 'emergencyTrolley'
        | 'temperatureMonitoring'
        | 'atkRequest'
        | 'employeeAbsence'
        | 'shiftSchedule';
      folderId: string;
      folderName: string;
      detail?: string;
    }) => {
      // Tab Jejak Audit dinonaktifkan
    },
    []
  );


  // Verify user auth & employee status on auth change (pure local server index, zero Firestore login auto-sync)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setEmployeeSession(null);
        setAccessDenied(false);
        setCategories([]);
        setFolders([]);
        setFiles([]);
        setEmergencyTrolleyReports([]);
        setTemperatureMonitoringReports([]);
        setEmployeeAbsenceReports([]);
        setMasterEmployees([]);
        setAtkRequests([]);
        setMasterAtkItems([]);
        setShiftSchedules([]);
        setStockOpnamePlans([]);
        setNotulenLetters([]);
        setUmanPackages([]);
        setSuratRegisters([]);
        setEmployees([]);
        setMyAccessRequest(null);
        setAuthReady(true);
        return;
      }

      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/vault/me', {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.status === 403) {
          const deniedData = (await res.json().catch(() => ({}))) as {
            myAccessRequest?: AccessRequestRecord | null;
          };
          setEmployeeSession(null);
          setAccessDenied(true);
          setMyAccessRequest(deniedData.myAccessRequest || null);
          setAuthReady(true);
          return;
        }

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Gagal memverifikasi sesi pegawai.');
        }

        const data = (await res.json()) as {
          authorized: boolean;
          employee: ActiveEmployeeSession;
        };

        setEmployeeSession(data.employee);
        setAccessDenied(false);
        setMyAccessRequest(null);

        await loadVaultData();
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Gagal memverifikasi akun.');
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, [loadVaultData]);

  // Load employee directory & access requests purely from local server storage when bootstrapped admin is signed in
  const loadEmployeesAndRequests = useCallback(async () => {
    try {
      const data = await fetchVaultEmployees();
      setEmployees(data.employees);
    } catch (err) {
      console.warn('Gagal memuat daftar pegawai lokal:', err);
    }
  }, []);

  useEffect(() => {
    if (
      !authReady ||
      !firebaseUser ||
      !employeeSession ||
      employeeSession.email.toLowerCase() !== BOOTSTRAP_ADMIN_EMAIL
    ) {
      return;
    }

    loadEmployeesAndRequests();
  }, [authReady, firebaseUser, employeeSession, loadEmployeesAndRequests]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login dibatalkan.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Gagal masuk dengan Google. Pastikan pop-up diizinkan di browser Anda.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveTab('shifts');
    setSelectedFolderId('ALL');
    setCurrentFolderViewId('');
    setFolderCategoryFilter('ALL');
    setSelectedFile(null);
  };

  const openCreateFolderModal = (options?: { parentId?: string; department?: string }) => {
    setEditingFolder(null);
    setFolderModalDefaultParentId(options?.parentId ?? '');
    setFolderModalDefaultDept(options?.department ?? employeeSession?.department ?? '');
    setShowFolderModal(true);
  };

  const openEditFolderModal = (folder: FolderItem) => {
    setEditingFolder(folder);
    setFolderModalDefaultParentId(folder.parentId || '');
    setFolderModalDefaultDept(folder.department);
    setShowFolderModal(true);
  };

  // Category & Folder Actions
  const handleCreateCategory = async (name: string) => {
    if (!firebaseUser) return;
    const categoryId = makeClientId('cat');
    const created = await createVaultCategory({ id: categoryId, name });

    setCategories((prev) => [...prev, created]);
    showToast(`Kategori "${created.name}" berhasil ditambahkan.`);
  };

  const handleUpdateCategory = async (categoryId: string, name: string) => {
    const { category: updated, oldName } = await updateVaultCategory(categoryId, { name });

    setCategories((prev) => prev.map((c) => (c.id === categoryId ? updated : c)));
    if (oldName !== updated.name) {
      setFolders((prev) =>
        prev.map((f) => (f.department === oldName ? { ...f, department: updated.name } : f))
      );
      setFiles((prev) =>
        prev.map((f) => (f.department === oldName ? { ...f, department: updated.name } : f))
      );
      setSelectedDepartment((prev) => (prev === oldName ? updated.name : prev));
      setFolderCategoryFilter((prev) => (prev === oldName ? updated.name : prev));
      setSelectedFile((prev) =>
        prev && prev.department === oldName ? { ...prev, department: updated.name } : prev
      );
    }

    showToast(`Kategori diubah menjadi "${updated.name}".`);
  };

  const handleDeleteCategory = async (category: CategoryItem) => {
    await deleteVaultCategory(category.id);
    setCategories((prev) => prev.filter((c) => c.id !== category.id));
    if (selectedDepartment === category.name) {
      setSelectedDepartment('ALL');
    }
    if (folderCategoryFilter === category.name) {
      setFolderCategoryFilter('ALL');
    }
    showToast(`Kategori "${category.name}" dihapus.`);
  };

  const handleSaveInlineCategory = async (categoryId: string) => {
    const clean = inlineEditCatName.trim();
    if (clean.length < 2 || clean.length > 64) {
      showToast('Nama kategori harus 2–64 karakter.');
      return;
    }
    setInlineCatBusy(true);
    try {
      await handleUpdateCategory(categoryId, clean);
      setInlineEditCatId(null);
      setInlineEditCatName('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah kategori.');
    } finally {
      setInlineCatBusy(false);
    }
  };

  const handleSubmitFolder = async (payload: {
    name: string;
    department: string;
    description: string;
    parentId: string;
  }) => {
    if (!firebaseUser || !employeeSession) return;

    if (editingFolder) {
      const updated = await updateVaultFolder(editingFolder.id, payload);
      setFolders((prev) => prev.map((f) => (f.id === editingFolder.id ? updated : f)));

      const editedFolderLabel = updated.parentId
        ? `${getFolderPathLabel(updated.parentId)} / ${updated.name}`
        : updated.name;
      await pushAuditLog({
        action: 'update',
        targetId: updated.id,
        targetName: updated.name,
        targetType: 'folder',
        folderId: updated.id,
        folderName: editedFolderLabel,
        detail: 'Merubah detail / lokasi folder',
      });

      showToast(`Folder "${updated.name}" berhasil diperbarui.`);
      return;
    }

    const folderId = makeClientId('fld');
    const created = await createVaultFolder({
      id: folderId,
      name: payload.name,
      department: payload.department,
      description: payload.description,
      parentId: payload.parentId,
    });

    setFolders((prev) => [created, ...prev]);
    const createdFolderLabel = created.parentId
      ? `${getFolderPathLabel(created.parentId)} / ${created.name}`
      : created.name;
    await pushAuditLog({
      action: 'create',
      targetId: created.id,
      targetName: created.name,
      targetType: 'folder',
      folderId: created.id,
      folderName: createdFolderLabel,
      detail: created.parentId ? 'Menambahkan sub-folder baru' : 'Menambahkan folder baru',
    });
    showToast(
      created.parentId
        ? `Sub-folder "${created.name}" berhasil dibuat.`
        : `Folder "${created.name}" berhasil dibuat.`
    );
  };

  const handleCreateArchiveFolder = async (payload: {
    name: string;
    department: string;
    description: string;
    parentId: string;
  }): Promise<FolderItem | void> => {
    if (!firebaseUser || !employeeSession) return;
    const folderId = makeClientId('fld');
    const created = await createVaultFolder({
      id: folderId,
      name: payload.name,
      department: payload.department,
      description: payload.description,
      parentId: payload.parentId,
    });
    setFolders((prev) => [created, ...prev]);
    showToast(`Folder "${created.name}" berhasil dibuat.`);
    return created;
  };

  const handleUpdateArchiveFolder = async (
    folderId: string,
    payload: {
      name: string;
      department: string;
      description: string;
      parentId: string;
    }
  ): Promise<FolderItem | void> => {
    if (!firebaseUser || !employeeSession) return;
    const updated = await updateVaultFolder(folderId, payload);
    setFolders((prev) => prev.map((f) => (f.id === folderId ? updated : f)));
    showToast(`Folder "${updated.name}" berhasil diperbarui.`);
    return updated;
  };

  const handleSyncArchiveSchedulesAndAttendance = async () => {
    if (syncingAutoArchives) return;
    setSyncingAutoArchives(true);
    try {
      const res = await syncArchiveSchedulesAndAttendance();
      setFolders(res.folders);
      setFiles(res.files);
      showToast(
        `Arsip diperbarui: ${res.syncedShiftMonths.length} bulan jadwal shift & ${res.syncedAbsenceMonths.length} bulan kehadiran pegawai.`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menyinkronkan dokumen jadwal dan kehadiran.'
      );
    } finally {
      setSyncingAutoArchives(false);
    }
  };

  const handleDeleteFolder = async (folder: FolderItem) => {
    try {
      await deleteVaultFolder(folder.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus folder.');
      return;
    }
    setFolders((prev) => prev.filter((f) => f.id !== folder.id));
    if (selectedFolderId === folder.id) {
      setSelectedFolderId('ALL');
    }
    if (currentFolderViewId === folder.id) {
      setCurrentFolderViewId(folder.parentId || '');
    }
    showToast(`Folder "${folder.name}" dihapus.`);
  };

  const handleUploadFile = async (payload: {
    file: File;
    name: string;
    folderId: string;
    department: string;
    description: string;
    masterEmployeeId?: string;
  }) => {
    if (!firebaseUser || !employeeSession) return;
    const fileId = makeClientId('fil');

    const created = await uploadVaultFile({
      id: fileId,
      ...payload,
    });

    setFiles((prev) => [created, ...prev]);
    await pushAuditLog({
      action: 'create',
      targetId: created.id,
      targetName: created.name,
      targetType: 'file',
      folderId: created.folderId,
      folderName: getFolderPathLabel(created.folderId),
      detail: `Mengunggah berkas (${created.originalName})`,
    });
    showToast(`Berkas "${created.name}" berhasil diunggah.`);
  };

  const handleDownloadFile = async (file: FileItem) => {
    if (!firebaseUser || !employeeSession) return;
    setDownloadingId(file.id);
    try {
      await downloadVaultFile(file);

      // Update local state immediately
      setFiles((prev) =>
        prev.map((f) =>
          f.id === file.id ? { ...f, downloadCount: f.downloadCount + 1 } : f
        )
      );
      setSelectedFile((prev) =>
        prev && prev.id === file.id
          ? { ...prev, downloadCount: prev.downloadCount + 1 }
          : prev
      );
      await pushAuditLog({
        action: 'download',
        targetId: file.id,
        targetName: file.name,
        targetType: 'file',
        folderId: file.folderId,
        folderName: getFolderPathLabel(file.folderId),
        detail: `Mengunduh berkas (${file.originalName})`,
      });

      showToast(`Mengunduh "${file.originalName}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunduh berkas.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleToggleArchiveFile = async (file: FileItem) => {
    if (isSpkRkkFile(file) && file.status === 'active') {
      showToast('Berkas SPK RKK selalu aktif dan tidak boleh diarsipkan.');
      return;
    }
    const nextStatus = isSpkRkkFile(file)
      ? 'active'
      : file.status === 'active'
        ? 'archived'
        : 'active';
    const updated = await updateVaultFile(file.id, { status: nextStatus });
    setFiles((prev) => prev.map((f) => (f.id === file.id ? updated : f)));
    setSelectedFile((prev) => (prev && prev.id === file.id ? updated : prev));

    await pushAuditLog({
      action: 'update',
      targetId: updated.id,
      targetName: updated.name,
      targetType: 'file',
      folderId: updated.folderId,
      folderName: getFolderPathLabel(updated.folderId),
      detail: nextStatus === 'archived' ? 'Mengarsipkan berkas' : 'Mengaktifkan kembali berkas',
    });

    showToast(
      nextStatus === 'archived'
        ? `Berkas "${file.name}" diarsipkan.`
        : `Berkas "${file.name}" diaktifkan kembali.`
    );
  };

  const handleReplaceFile = async (targetFile: FileItem, uploadedFile: File) => {
    setReplacingFileId(targetFile.id);
    try {
      const updated = await replaceVaultFile(targetFile.id, uploadedFile);
      setFiles((prev) => prev.map((f) => (f.id === targetFile.id ? updated : f)));
      setSelectedFile((prev) => (prev && prev.id === targetFile.id ? updated : prev));

      await pushAuditLog({
        action: 'update',
        targetId: updated.id,
        targetName: updated.name,
        targetType: 'file',
        folderId: updated.folderId,
        folderName: getFolderPathLabel(updated.folderId),
        detail: `Mengunggah ulang / mengganti lampiran file (${updated.originalName})`,
      });
      showToast(`File "${updated.name}" berhasil diunggah ulang dan siap diunduh.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunggah ulang berkas.');
    } finally {
      setReplacingFileId(null);
    }
  };

  const handleBulkRestoreSpkFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const spkMissing = files.filter(
      (f) => isSpkRkkFile(f) && f.fileAvailableOnDisk === false
    );
    if (spkMissing.length === 0) {
      showToast('Seluruh file fisik SPK RKK sudah tersedia di server.');
      return;
    }

    const normalizeKey = (raw: string) =>
      raw
        .toLowerCase()
        .replace(/\.pdf$/i, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

    setBulkRestoringSpk(true);
    let matchedCount = 0;
    const usedTargetIds = new Set<string>();

    try {
      for (const localFile of Array.from(fileList)) {
        const localKey = normalizeKey(localFile.name);
        const match =
          spkMissing.find(
            (candidate) =>
              !usedTargetIds.has(candidate.id) &&
              (candidate.originalName.trim().toLowerCase() === localFile.name.trim().toLowerCase() ||
                candidate.name.trim().toLowerCase() === localFile.name.trim().toLowerCase())
          ) ||
          spkMissing.find(
            (candidate) =>
              !usedTargetIds.has(candidate.id) &&
              (normalizeKey(candidate.originalName) === localKey ||
                normalizeKey(candidate.name) === localKey)
          );

        if (!match) continue;
        usedTargetIds.add(match.id);
        const updated = await replaceVaultFile(match.id, localFile);
        setFiles((prev) => prev.map((f) => (f.id === match.id ? updated : f)));
        setSelectedFile((prev) => (prev && prev.id === match.id ? updated : prev));
        await pushAuditLog({
          action: 'update',
          targetId: updated.id,
          targetName: updated.name,
          targetType: 'file',
          folderId: updated.folderId,
          folderName: getFolderPathLabel(updated.folderId),
          detail: `Memulihkan lampiran PDF (${updated.originalName})`,
        });
        matchedCount += 1;
      }

      if (matchedCount > 0) {
        showToast(`${matchedCount} berkas PDF SPK RKK berhasil dipulihkan dan siap diunduh.`);
      } else {
        showToast('Tidak ada nama file PDF yang cocok dengan daftar berkas SPK RKK yang kosong.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memulihkan berkas SPK RKK.');
    } finally {
      setBulkRestoringSpk(false);
    }
  };

  const handleMoveFileFolder = async (file: FileItem, targetFolderId: string) => {
    if (!targetFolderId || targetFolderId === file.folderId) return;
    const targetFolder = folderMap.get(targetFolderId);
    const updated = await updateVaultFile(file.id, {
      folderId: targetFolderId,
      department: targetFolder?.department || file.department,
    });
    setFiles((prev) => prev.map((f) => (f.id === file.id ? updated : f)));
    setSelectedFile((prev) => (prev && prev.id === file.id ? updated : prev));

    const destLabel = getFolderPathLabel(targetFolderId);
    await pushAuditLog({
      action: 'update',
      targetId: updated.id,
      targetName: updated.name,
      targetType: 'file',
      folderId: targetFolderId,
      folderName: destLabel,
      detail: `Memindahkan berkas ke folder ${destLabel}`,
    });
    showToast(`Berkas dipindahkan ke "${destLabel}".`);
  };

  const handleLinkFileToEmployee = async (file: FileItem, targetMasterEmployeeId: string) => {
    if (!isAdmin) return;
    const cleanId = targetMasterEmployeeId.trim();
    const updated = await updateVaultFile(file.id, {
      masterEmployeeId: cleanId,
    });
    setFiles((prev) => prev.map((f) => (f.id === file.id ? updated : f)));
    setSelectedFile((prev) => (prev && prev.id === file.id ? updated : prev));

    const empName = cleanId
      ? masterEmployees.find((m) => m.id === cleanId)?.name || 'pegawai terpilih'
      : '';
    await pushAuditLog({
      action: 'update',
      targetId: updated.id,
      targetName: updated.name,
      targetType: 'file',
      folderId: updated.folderId,
      folderName: getFolderPathLabel(updated.folderId),
      detail: cleanId
        ? `Menautkan berkas ke pegawai (${empName})`
        : 'Melepas tautan pegawai pada berkas',
    });

    if (cleanId) {
      showToast(`Berkas "${file.name}" ditautkan ke ${empName}.`);
    } else {
      showToast(`Tautan pegawai pada berkas "${file.name}" dilepas.`);
    }
  };

  const handleSaveFileEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !isAdmin) return;
    const cleanName = editFileName.trim();
    if (!cleanName) {
      showToast('Nama berkas wajib diisi.');
      return;
    }
    setSavingFileEdit(true);
    try {
      const updated = await updateVaultFile(selectedFile.id, {
        name: cleanName,
        department: editFileDepartment || selectedFile.department,
        description: editFileDescription.trim(),
        masterEmployeeId: editFileMasterEmployeeId,
      });
      setFiles((prev) => prev.map((f) => (f.id === selectedFile.id ? updated : f)));
      setSelectedFile(updated);
      setIsEditingFile(false);

      await pushAuditLog({
        action: 'update',
        targetId: updated.id,
        targetName: updated.name,
        targetType: 'file',
        folderId: updated.folderId,
        folderName: getFolderPathLabel(updated.folderId),
        detail: 'Merubah detail / keterangan berkas',
      });
      showToast(`Berkas "${updated.name}" berhasil diperbarui.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui berkas.');
    } finally {
      setSavingFileEdit(false);
    }
  };

  const handleDeleteFile = async (file: FileItem) => {
    await deleteVaultFile(file.id);
    setFiles((prev) => prev.filter((f) => f.id !== file.id));
    if (selectedFile?.id === file.id) {
      setSelectedFile(null);
    }
    await pushAuditLog({
      action: 'delete',
      targetId: file.id,
      targetName: file.name,
      targetType: 'file',
      folderId: file.folderId,
      folderName: getFolderPathLabel(file.folderId),
      detail: 'Menghapus berkas permanen',
    });
    showToast(`Berkas "${file.name}" dihapus permanen.`);
  };

  const handleDeleteAllFolderFiles = async (folder: FolderItem) => {
    setDeletingFolderFiles(true);
    try {
      const res = await deleteFolderFiles(folder.id, true);
      const deletedSet = new Set(res.deletedIds);
      setFiles((prev) => prev.filter((f) => !deletedSet.has(f.id)));
      if (selectedFile && deletedSet.has(selectedFile.id)) {
        setSelectedFile(null);
      }
      setConfirmDeleteFolderFiles(null);
      if (res.deletedCount > 0) {
        await pushAuditLog({
          action: 'delete',
          targetId: folder.id,
          targetName: `${res.deletedCount} berkas pada ${folder.name}`,
          targetType: 'folder',
          folderId: folder.id,
          folderName: getFolderPathLabel(folder.id),
          detail: `Menghapus massal ${res.deletedCount} berkas di folder`,
        });
      }
      showToast(
        `${res.deletedCount} berkas di folder "${folder.name}" berhasil dihapus permanen.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus semua berkas folder.');
    } finally {
      setDeletingFolderFiles(false);
    }
  };

  const handleCreateTrolleyReport = async (payload: {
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
  }) => {
    if (!firebaseUser || !employeeSession) return;
    const reportId = makeClientId('trp');
    const created = await createEmergencyTrolleyReport({
      id: reportId,
      ...payload,
    });

    setEmergencyTrolleyReports((prev) => [created, ...prev]);
    await pushAuditLog({
      action: 'create',
      targetId: created.id,
      targetName: `Laporan Troli ${created.tanggal}${created.depoUnit ? ` (${created.depoUnit})` : ''} - ${created.namaApoteker}`,
      targetType: 'emergencyTrolley',
      folderId: created.folderId,
      folderName: getFolderPathLabel(created.folderId),
      detail: 'Menambahkan laporan troli emergensi',
    });
    showToast('Jawaban form Laporan Troli Emergensi berhasil disimpan.');
  };

  const handleUpdateTrolleyReport = async (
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
  ) => {
    const updated = await updateEmergencyTrolleyReport(reportId, payload);
    setEmergencyTrolleyReports((prev) =>
      prev.map((r) => (r.id === reportId ? updated : r))
    );
    await pushAuditLog({
      action: 'update',
      targetId: updated.id,
      targetName: `Laporan Troli ${updated.tanggal}${updated.depoUnit ? ` (${updated.depoUnit})` : ''} - ${updated.namaApoteker}`,
      targetType: 'emergencyTrolley',
      folderId: updated.folderId,
      folderName: getFolderPathLabel(updated.folderId),
      detail: 'Merubah data laporan troli emergensi',
    });
    showToast('Data laporan troli emergensi diperbarui.');
  };

  const handleDeleteTrolleyReport = async (report: EmergencyTrolleyReportItem) => {
    await deleteEmergencyTrolleyReport(report.id);
    setEmergencyTrolleyReports((prev) => prev.filter((r) => r.id !== report.id));
    await pushAuditLog({
      action: 'delete',
      targetId: report.id,
      targetName: `Laporan Troli ${report.tanggal}${report.depoUnit ? ` (${report.depoUnit})` : ''}`,
      targetType: 'emergencyTrolley',
      folderId: report.folderId,
      folderName: getFolderPathLabel(report.folderId),
      detail: 'Menghapus laporan troli emergensi',
    });
    showToast('Data laporan troli emergensi dihapus.');
  };

  const handleCreateTemperatureReport = async (payload: {
    folderId: string;
    namaUnitDepo: string;
    bulan: string;
    tahun: number;
    gambar?: File | null;
    keterangan: string;
  }) => {
    if (!firebaseUser || !employeeSession) return;
    const reportId = makeClientId('tmp');
    const created = await createTemperatureMonitoringReport({
      id: reportId,
      ...payload,
    });

    setTemperatureMonitoringReports((prev) => [created, ...prev]);
    await pushAuditLog({
      action: 'create',
      targetId: created.id,
      targetName: `Monitoring Suhu ${created.namaUnitDepo} (${created.bulan} ${created.tahun})`,
      targetType: 'temperatureMonitoring',
      folderId: created.folderId,
      folderName: getFolderPathLabel(created.folderId),
      detail: 'Menambahkan laporan monitoring suhu',
    });
    showToast('Laporan Monitoring Suhu berhasil disimpan.');
  };

  const handleUpdateTemperatureReport = async (
    reportId: string,
    payload: {
      namaUnitDepo: string;
      bulan: string;
      tahun: number;
      keterangan: string;
      gambarFile?: File | null;
      clearGambar?: boolean;
    }
  ) => {
    const updated = await updateTemperatureMonitoringReport(reportId, payload);
    setTemperatureMonitoringReports((prev) =>
      prev.map((r) => (r.id === reportId ? updated : r))
    );
    await pushAuditLog({
      action: 'update',
      targetId: updated.id,
      targetName: `Monitoring Suhu ${updated.namaUnitDepo} (${updated.bulan} ${updated.tahun})`,
      targetType: 'temperatureMonitoring',
      folderId: updated.folderId,
      folderName: getFolderPathLabel(updated.folderId),
      detail: 'Merubah data laporan monitoring suhu',
    });
    showToast('Data laporan monitoring suhu diperbarui.');
  };

  const handleDeleteTemperatureReport = async (report: TemperatureMonitoringReportItem) => {
    await deleteTemperatureMonitoringReport(report.id);
    setTemperatureMonitoringReports((prev) => prev.filter((r) => r.id !== report.id));
    await pushAuditLog({
      action: 'delete',
      targetId: report.id,
      targetName: `Monitoring Suhu ${report.namaUnitDepo} (${report.bulan} ${report.tahun})`,
      targetType: 'temperatureMonitoring',
      folderId: report.folderId,
      folderName: getFolderPathLabel(report.folderId),
      detail: 'Menghapus laporan monitoring suhu',
    });
    showToast('Data laporan monitoring suhu dihapus.');
  };

  const handleCreateAtkRequest = async (payload: AtkRequestSlotsPayload) => {
    if (!firebaseUser || !employeeSession) return;
    const reportId = makeClientId('atk');
    const { report: created, masterAtkItems: syncedMasterAtk } = await createAtkRequestReport({
      id: reportId,
      ...payload,
    });

    if (Array.isArray(syncedMasterAtk)) {
      setMasterAtkItems(syncedMasterAtk);
    }

    setAtkRequests((prev) => [created, ...prev]);
    await pushAuditLog({
      action: 'create',
      targetId: created.id,
      targetName: `Permintaan ATK ${created.depoUnit} (${created.tanggalPermintaan})`,
      targetType: 'atkRequest',
      folderId: created.folderId,
      folderName: getFolderPathLabel(created.folderId),
      detail: 'Menambahkan formulir permintaan barang / ATK',
    });
    showToast('Formulir permintaan barang berhasil disimpan dan stok diperbarui.');
  };

  const handleUpdateAtkRequest = async (
    reportId: string,
    payload: Omit<AtkRequestSlotsPayload, 'folderId'>
  ) => {
    const { report: updated, masterAtkItems: syncedMasterAtk } = await updateAtkRequestReport(
      reportId,
      payload
    );
    setAtkRequests((prev) => prev.map((r) => (r.id === reportId ? updated : r)));
    if (Array.isArray(syncedMasterAtk)) {
      setMasterAtkItems(syncedMasterAtk);
    }
    await pushAuditLog({
      action: 'update',
      targetId: updated.id,
      targetName: `Permintaan ATK ${updated.depoUnit} (${updated.tanggalPermintaan})`,
      targetType: 'atkRequest',
      folderId: updated.folderId,
      folderName: getFolderPathLabel(updated.folderId),
      detail: 'Merubah data permintaan barang / ATK',
    });
    showToast('Data permintaan barang diperbarui.');
  };

  const handleDeleteAtkRequest = async (report: AtkRequestReportItem) => {
    const { masterAtkItems: syncedMasterAtk } = await deleteAtkRequestReport(report.id);
    setAtkRequests((prev) => prev.filter((r) => r.id !== report.id));
    if (Array.isArray(syncedMasterAtk)) {
      setMasterAtkItems(syncedMasterAtk);
    }
    await pushAuditLog({
      action: 'delete',
      targetId: report.id,
      targetName: `Permintaan ATK ${report.depoUnit} (${report.tanggalPermintaan})`,
      targetType: 'atkRequest',
      folderId: report.folderId,
      folderName: getFolderPathLabel(report.folderId),
      detail: 'Menghapus data permintaan barang / ATK',
    });
    showToast('Data permintaan barang dihapus dan stok dikembalikan.');
  };

  const handleCreateMasterAtkItem = async (payload: {
    name: string;
    defaultUnit: AtkUnitSlotValue;
    note: string;
    stockQty: number;
  }) => {
    if (!firebaseUser || !employeeSession || employeeSession.role !== 'admin') {
      throw new Error('Hanya admin yang dapat menambahkan master data barang ATK.');
    }
    const masterAtkId = makeClientId('matk');
    const created = await createMasterAtkItem({ id: masterAtkId, ...payload });
    setMasterAtkItems((prev) =>
      [...prev, created].sort((a, b) => a.name.localeCompare(b.name, 'id'))
    );
    showToast(`"${created.name}" (stok ${created.stockQty}) ditambahkan ke master data barang ATK.`);
  };

  const handleUpdateMasterAtkItem = async (
    masterAtkId: string,
    payload: {
      name: string;
      defaultUnit: AtkUnitSlotValue;
      note: string;
      stockQty: number;
    }
  ) => {
    if (!employeeSession || employeeSession.role !== 'admin') {
      throw new Error('Hanya admin yang dapat mengubah master data barang ATK.');
    }
    const updated = await updateMasterAtkItem(masterAtkId, payload);
    setMasterAtkItems((prev) =>
      prev
        .map((m) => (m.id === masterAtkId ? updated : m))
        .sort((a, b) => a.name.localeCompare(b.name, 'id'))
    );
    showToast(`"${updated.name}" (stok ${updated.stockQty}) diperbarui di master data barang ATK.`);
  };

  const handleDeleteMasterAtkItem = async (item: MasterAtkItem) => {
    if (!employeeSession || employeeSession.role !== 'admin') {
      throw new Error('Hanya admin yang dapat menghapus master data barang ATK.');
    }
    await deleteMasterAtkItem(item.id);
    setMasterAtkItems((prev) => prev.filter((m) => m.id !== item.id));
    showToast(`"${item.name}" dihapus dari master data barang ATK.`);
  };

  const applySyncedShiftSchedules = async (syncedRows: ShiftScheduleItem[]) => {
    if (!syncedRows || syncedRows.length === 0) return;
    const syncedMap = new Map(syncedRows.map((row) => [row.id, row]));
    setShiftSchedules((prev) => prev.map((item) => syncedMap.get(item.id) || item));
  };

  const handleCreateAbsenceReport = async (
    payload: EmployeeAbsenceSlotsPayload & { allPresent?: boolean }
  ) => {
    if (!firebaseUser || !employeeSession) return;
    const reportId = makeClientId('abs');
    const { report: created, syncedShiftSchedules } = await createEmployeeAbsenceReport({
      id: reportId,
      ...payload,
    });

    setEmployeeAbsenceReports((prev) => [created, ...prev]);
    await applySyncedShiftSchedules(syncedShiftSchedules);

    const absenceFolderOnCreate = folders.find((f) =>
      f.name.trim().toLowerCase().includes('kehadiran')
    );
    await pushAuditLog({
      action: 'create',
      targetId: created.id,
      targetName: `Daftar Kehadiran Pegawai (${created.tanggal})`,
      targetType: 'employeeAbsence',
      folderId: absenceFolderOnCreate?.id || '',
      folderName: absenceFolderOnCreate
        ? getFolderPathLabel(absenceFolderOnCreate.id)
        : 'DAFTAR KEHADIRAN PEGAWAI',
      detail: 'Menambahkan catatan kehadiran pegawai',
    });
    showToast(
      syncedShiftSchedules.length > 0
        ? `Data kehadiran disimpan & ${syncedShiftSchedules.length} jadwal jaga shift disinkronkan.`
        : 'Data kehadiran pegawai berhasil disimpan.'
    );
  };

  const handleUpdateAbsenceReport = async (
    reportId: string,
    payload: EmployeeAbsenceSlotsPayload & { allPresent?: boolean }
  ) => {
    const { report: updated, syncedShiftSchedules } = await updateEmployeeAbsenceReport(
      reportId,
      payload
    );
    setEmployeeAbsenceReports((prev) =>
      prev.map((r) => (r.id === reportId ? updated : r))
    );
    await applySyncedShiftSchedules(syncedShiftSchedules);

    const absenceFolderOnUpdate = folders.find((f) =>
      f.name.trim().toLowerCase().includes('kehadiran')
    );
    await pushAuditLog({
      action: 'update',
      targetId: updated.id,
      targetName: `Daftar Kehadiran Pegawai (${updated.tanggal})`,
      targetType: 'employeeAbsence',
      folderId: absenceFolderOnUpdate?.id || '',
      folderName: absenceFolderOnUpdate
        ? getFolderPathLabel(absenceFolderOnUpdate.id)
        : 'DAFTAR KEHADIRAN PEGAWAI',
      detail: 'Merubah data ketidakhadiran pegawai',
    });
    showToast(
      syncedShiftSchedules.length > 0
        ? `Data ketidakhadiran diperbarui & ${syncedShiftSchedules.length} jadwal jaga shift disinkronkan.`
        : 'Data ketidakhadiran pegawai diperbarui.'
    );
  };

  const handleDeleteAbsenceReport = async (report: EmployeeAbsenceReportItem) => {
    const syncedShiftSchedules = await deleteEmployeeAbsenceReport(report.id);
    setEmployeeAbsenceReports((prev) => prev.filter((r) => r.id !== report.id));
    await applySyncedShiftSchedules(syncedShiftSchedules);

    const absenceFolderOnDelete = folders.find((f) =>
      f.name.trim().toLowerCase().includes('kehadiran')
    );
    await pushAuditLog({
      action: 'delete',
      targetId: report.id,
      targetName: `Daftar Kehadiran Pegawai (${report.tanggal})`,
      targetType: 'employeeAbsence',
      folderId: absenceFolderOnDelete?.id || '',
      folderName: absenceFolderOnDelete
        ? getFolderPathLabel(absenceFolderOnDelete.id)
        : 'DAFTAR KEHADIRAN PEGAWAI',
      detail: 'Menghapus data ketidakhadiran pegawai',
    });
    showToast('Data ketidakhadiran pegawai dihapus.');
  };

  const handleCreateMasterEmployee = async (
    name: string,
    workSchedule?: WorkScheduleType
  ) => {
    if (!firebaseUser || !employeeSession) return;
    const masterId = makeClientId('mst');
    const created = await createMasterEmployee({ id: masterId, name, workSchedule });
    const resolvedSchedule = resolveWorkSchedule(created.workSchedule, created.name);
    setMasterEmployees((prev) =>
      [...prev, { ...created, workSchedule: resolvedSchedule }].sort(
        (a, b) => a.order - b.order || a.name.localeCompare(b.name, 'id')
      )
    );
    showToast(`"${created.name}" ditambahkan ke master data pegawai.`);
  };

  const handleUpdateMasterEmployeeSchedule = async (
    item: MasterEmployeeItem,
    nextSchedule: WorkScheduleType
  ) => {
    const updated = await updateMasterEmployee(item.id, { workSchedule: nextSchedule });
    setMasterEmployees((prev) =>
      prev.map((m) => (m.id === item.id ? updated : m))
    );
    showToast(
      `Jadwal "${item.name}" diubah ke ${
        nextSchedule === 'MON_FRI' ? 'Senin–Jumat (Sabtu/Minggu libur)' : 'Senin–Minggu'
      }.`
    );
  };

  const handleDeleteMasterEmployee = async (item: MasterEmployeeItem) => {
    await deleteMasterEmployee(item.id);
    setMasterEmployees((prev) => prev.filter((m) => m.id !== item.id));
    showToast(`"${item.name}" dihapus dari master data pegawai.`);
  };

  const handleSeedDefaultMasterEmployees = async () => {
    const result = await seedDefaultMasterEmployees();
    setMasterEmployees(result.masterEmployees);
    if (result.addedCount > 0) {
      showToast(`${result.addedCount} nama pegawai bawaan berhasil dipulihkan ke master data.`);
    } else {
      showToast('Seluruh 56 data pegawai & jadwal kerja bawaan sudah mutakhir.');
    }
  };

  // Shift Schedule CRUD Handlers (disimpan murni di file lokal server)
  const handleCreateShiftRow = async (payload: {
    monthYm: string;
    depoUnit: string;
    employeeName: string;
    days: ShiftCodeCell[];
  }) => {
    if (!firebaseUser || !employeeSession) return;
    const scheduleId = makeClientId('shf');
    const created = await createShiftScheduleRow({
      id: scheduleId,
      ...payload,
    });
    setShiftSchedules((prev) => [...prev, created]);
    await pushAuditLog({
      action: 'create',
      targetId: created.id,
      targetName: `Jadwal Jaga ${created.employeeName} (${created.monthYm})`,
      targetType: 'shiftSchedule',
      folderId: '',
      folderName: `JADWAL JAGA SHIFT / ${created.depoUnit}`,
      detail: `Menambahkan jadwal jaga shift ${created.employeeName}`,
    });
    showToast(`"${created.employeeName}" ditambahkan ke jadwal ${created.depoUnit}.`);
  };

  const handleUpdateShiftRow = async (
    scheduleId: string,
    payload: Partial<Pick<ShiftScheduleItem, 'depoUnit' | 'employeeName' | 'days'>>
  ) => {
    const updated = await updateShiftScheduleRow(scheduleId, payload);
    setShiftSchedules((prev) =>
      prev.map((s) => (s.id === scheduleId ? updated : s))
    );
    await pushAuditLog({
      action: 'update',
      targetId: updated.id,
      targetName: `Jadwal Jaga ${updated.employeeName} (${updated.monthYm})`,
      targetType: 'shiftSchedule',
      folderId: '',
      folderName: `JADWAL JAGA SHIFT / ${updated.depoUnit}`,
      detail: `Merubah jadwal jaga shift ${updated.employeeName}`,
    });
    showToast(`Jadwal ${updated.employeeName} diperbarui.`);
  };

  const handleDeleteShiftRow = async (item: ShiftScheduleItem) => {
    await deleteShiftScheduleRow(item.id);
    setShiftSchedules((prev) => prev.filter((s) => s.id !== item.id));
    await pushAuditLog({
      action: 'delete',
      targetId: item.id,
      targetName: `Jadwal Jaga ${item.employeeName} (${item.monthYm})`,
      targetType: 'shiftSchedule',
      folderId: '',
      folderName: `JADWAL JAGA SHIFT / ${item.depoUnit}`,
      detail: `Menghapus baris jadwal jaga ${item.employeeName}`,
    });
    showToast(`Baris jadwal "${item.employeeName}" dihapus.`);
  };

  const handleCloneShiftMonth = async (sourceMonthYm: string, targetMonthYm: string) => {
    const createdRows = await cloneShiftScheduleMonth({ sourceMonthYm, targetMonthYm });
    setShiftSchedules((prev) => [...createdRows, ...prev]);
    await pushAuditLog({
      action: 'create',
      targetId: makeClientId('shfmonth'),
      targetName: `Jadwal Jaga Shift (${targetMonthYm})`,
      targetType: 'shiftSchedule',
      folderId: '',
      folderName: 'JADWAL JAGA SHIFT',
      detail: `Membuat jadwal bulan baru ${targetMonthYm} (${createdRows.length} pegawai)`,
    });
    showToast(`Jadwal jaga bulan ${targetMonthYm} berhasil dibuat (${createdRows.length} pegawai).`);
  };

  const handleSeedNovember2026Shifts = async () => {
    const res = await seedNovember2026Shifts(false);
    setShiftSchedules((prev) => {
      const otherMonths = prev.filter((s) => s.monthYm !== '2026-11');
      return [...otherMonths, ...res.shiftSchedules];
    });
    showToast(
      res.addedCount > 0
        ? `${res.addedCount} baris jadwal November 2026 berhasil dipulihkan.`
        : 'Seluruh 25 data jadwal November 2026 sudah lengkap.'
    );
  };

  const handleCreateStockOpnamePlan = async (payload: Parameters<typeof createStockOpnamePlan>[0]): Promise<StockOpnamePlanItem | null> => {
    const created = await createStockOpnamePlan(payload);
    setStockOpnamePlans((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
    showToast(`Periode Stock Opname "${created.periodLabel}" berhasil dibuat.`);
    return created;
  };

  const handleUpdateStockOpnamePlan = async (
    planId: string,
    payload: Parameters<typeof updateStockOpnamePlan>[1]
  ) => {
    const updated = await updateStockOpnamePlan(planId, payload);
    setStockOpnamePlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    showToast(`Data Stock Opname "${updated.periodLabel}" diperbarui.`);
  };

  const handleDeleteStockOpnamePlan = async (plan: StockOpnamePlanItem) => {
    await deleteStockOpnamePlan(plan.id);
    setStockOpnamePlans((prev) => prev.filter((p) => p.id !== plan.id));
    showToast(`Periode Stock Opname "${plan.periodLabel}" dihapus.`);
  };

  const handleSeedDefaultStockOpname = async (replace = false) => {
    const res = await seedDefaultStockOpnamePlan(replace);
    setStockOpnamePlans((prev) => {
      const filtered = prev.filter((p) => p.id !== res.stockOpnamePlan.id);
      return [res.stockOpnamePlan, ...filtered];
    });
    showToast(
      res.replaced
        ? 'Template Stock Opname MARET 2025 berhasil dimuat ulang.'
        : 'Template Stock Opname MARET 2025 tersedia.'
    );
  };

  const handleCreateNotulenLetter = async (payload: NotulenLetterPayload) => {
    const created = await createNotulenLetter(payload);
    setNotulenLetters((prev) => [created, ...prev.filter((l) => l.id !== created.id)]);
    showToast(`Surat "${created.hal || 'Tanpa Perihal'}" berhasil disimpan.`);
    return created;
  };

  const handleUpdateNotulenLetter = async (
    letterId: string,
    payload: Partial<NotulenLetterPayload>
  ) => {
    const updated = await updateNotulenLetter(letterId, payload);
    setNotulenLetters((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    showToast(`Perubahan surat "${updated.hal || 'Tanpa Perihal'}" tersimpan.`);
    return updated;
  };

  const handleDeleteNotulenLetter = async (letter: NotulenLetterItem) => {
    await deleteNotulenLetter(letter.id);
    setNotulenLetters((prev) => prev.filter((l) => l.id !== letter.id));
    showToast(`Surat "${letter.hal || 'Tanpa Perihal'}" dihapus.`);
  };

  const handleCreateSuratRegister = async (
    payload: SuratRegisterPayload & { file?: File | null }
  ) => {
    const created = await createSuratRegister(payload);
    setSuratRegisters((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
    showToast(
      `Surat ${created.folderType === 'masuk' ? 'Masuk' : 'Keluar'} "${created.judulSurat}" dicatat.`
    );
    return created;
  };

  const handleUpdateSuratRegister = async (
    entryId: string,
    payload: Partial<SuratRegisterPayload> & {
      file?: File | null;
      clearAttachment?: boolean;
    }
  ) => {
    const updated = await updateSuratRegister(entryId, payload);
    setSuratRegisters((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    showToast(`Data surat "${updated.judulSurat}" diperbarui.`);
    return updated;
  };

  const handleDeleteSuratRegister = async (entry: SuratRegisterItem) => {
    await deleteSuratRegister(entry.id);
    setSuratRegisters((prev) => prev.filter((s) => s.id !== entry.id));
    showToast(`Catatan surat "${entry.judulSurat}" dihapus.`);
  };

  const handleCreateUmanPackage = async (payload: UmanPackagePayload) => {
    const created = await createUmanPackage(payload);
    setUmanPackages((prev) => [created, ...prev.filter((u) => u.id !== created.id)]);
    showToast(`Paket UMAN "${created.title}" berhasil disimpan.`);
    return created;
  };

  const handleUpdateUmanPackage = async (
    packageId: string,
    payload: Partial<UmanPackagePayload>
  ) => {
    const updated = await updateUmanPackage(packageId, payload);
    setUmanPackages((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    showToast(`Perubahan UMAN "${updated.title}" tersimpan.`);
    return updated;
  };

  const handleDeleteUmanPackage = async (pkg: UmanPackageItem) => {
    await deleteUmanPackage(pkg.id);
    setUmanPackages((prev) => prev.filter((u) => u.id !== pkg.id));
    showToast(`Paket UMAN "${pkg.title}" dihapus.`);
  };

  const handleReplaceUmanPackageState = useCallback((pkg: UmanPackageItem) => {
    setUmanPackages((prev) => {
      const exists = prev.some((u) => u.id === pkg.id);
      return exists ? prev.map((u) => (u.id === pkg.id ? pkg : u)) : [pkg, ...prev];
    });
  }, []);

  const handleSubmitMyAccessRequest = async (payload: {
    fullName: string;
    department: string;
    note: string;
  }) => {
    if (!firebaseUser || !firebaseUser.email) return;
    const saved = await submitMyVaultAccessRequest(payload);
    setMyAccessRequest(saved);
  };

  const handleRecheckAccess = async () => {
    if (!firebaseUser) return;
    setCheckingAccess(true);
    try {
      const token = await firebaseUser.getIdToken(true);
      const res = await fetch('/api/vault/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          authorized: boolean;
          employee: ActiveEmployeeSession;
        };
        setEmployeeSession(data.employee);
        setAccessDenied(false);
        setMyAccessRequest(null);
        await loadVaultData();
        return;
      }

      const deniedData = (await res.json().catch(() => ({}))) as {
        myAccessRequest?: AccessRequestRecord | null;
      };
      if (deniedData.myAccessRequest) {
        setMyAccessRequest(deniedData.myAccessRequest);
        showToast(
          deniedData.myAccessRequest.status === 'rejected'
            ? 'Permintaan akses Anda ditolak oleh Admin.'
            : 'Masih menunggu persetujuan Admin.'
        );
      } else {
        showToast('Email Anda belum diaktifkan oleh Admin.');
      }
    } finally {
      setCheckingAccess(false);
    }
  };

  const categoryNames = useMemo(
    () =>
      categories.length > 0
        ? categories.map((c) => c.name)
        : [...DEFAULT_CATEGORY_NAMES],
    [categories]
  );

  const folderMap = useMemo(() => {
    const map = new Map<string, FolderItem>();
    folders.forEach((f) => map.set(f.id, f));
    return map;
  }, [folders]);

  const getFolderBreadcrumb = useCallback(
    (folderId: string): FolderItem[] => {
      const chain: FolderItem[] = [];
      let cursor = folderId;
      const visited = new Set<string>();
      while (cursor && !visited.has(cursor)) {
        visited.add(cursor);
        const item = folderMap.get(cursor);
        if (!item) break;
        chain.unshift(item);
        cursor = item.parentId || '';
      }
      return chain;
    },
    [folderMap]
  );

  const getFolderPathLabel = useCallback(
    (folderId: string): string => {
      const chain = getFolderBreadcrumb(folderId).filter(
        (f) => f.id !== ARCHIVE_ROOT_FOLDER_ID
      );
      return chain.length > 0 ? chain.map((f) => f.name).join(' / ') : 'Umum';
    },
    [getFolderBreadcrumb]
  );

  const isSpkRkkFile = useCallback(
    (file: Pick<FileItem, 'department' | 'folderId'>): boolean => {
      if ((file.department || '').trim().toUpperCase().includes('SPK')) {
        return true;
      }
      return getFolderBreadcrumb(file.folderId).some(
        (fld) =>
          fld.name.trim().toUpperCase().includes('SPK') ||
          fld.department.trim().toUpperCase().includes('SPK')
      );
    },
    [getFolderBreadcrumb]
  );

  const currentViewFolder = currentFolderViewId ? folderMap.get(currentFolderViewId) : undefined;
  const currentBreadcrumb = useMemo(
    () => (currentFolderViewId ? getFolderBreadcrumb(currentFolderViewId) : []),
    [currentFolderViewId, getFolderBreadcrumb]
  );

  const isTemperatureMonitoringSubFolder = useMemo(() => {
    if (!currentFolderViewId || !currentViewFolder) return false;
    return currentBreadcrumb.some(
      (b) =>
        b.id !== currentViewFolder.id &&
        b.name.trim().toLowerCase().includes('laporan monitoring suhu')
    );
  }, [currentFolderViewId, currentViewFolder, currentBreadcrumb]);

  const isAtkRequestFolder = useMemo(() => {
    if (!currentFolderViewId || !currentViewFolder) return false;
    return currentBreadcrumb.some((b) => b.name.trim().toLowerCase().includes('permintaan'));
  }, [currentFolderViewId, currentViewFolder, currentBreadcrumb]);

  const isKelengkapanPegawaiFolder = useMemo(() => {
    if (!currentFolderViewId || !currentViewFolder) return false;
    return currentBreadcrumb.some((b) =>
      b.name.trim().toLowerCase().includes('kelengkapan pegawai')
    );
  }, [currentFolderViewId, currentViewFolder, currentBreadcrumb]);

  const isSpkRkkFolderView = useMemo(() => {
    if (!currentFolderViewId || !currentViewFolder) return false;
    return (
      (currentViewFolder.department || '').trim().toUpperCase().includes('SPK') ||
      currentBreadcrumb.some((b) => b.name.trim().toUpperCase().includes('SPK'))
    );
  }, [currentFolderViewId, currentViewFolder, currentBreadcrumb]);

  const spkMissingDiskCount = useMemo(
    () =>
      files.filter((f) => isSpkRkkFile(f) && f.fileAvailableOnDisk === false).length,
    [files, isSpkRkkFile]
  );

  const atkRootFolder = useMemo(
    () => folders.find((f) => f.name.trim().toLowerCase().includes('permintaan')),
    [folders]
  );

  const temperatureSubFolderOptions = useMemo(() => {
    if (!isTemperatureMonitoringSubFolder || !currentViewFolder?.parentId) return [];
    return folders
      .filter((f) => f.parentId === currentViewFolder.parentId)
      .map((f) => f.name);
  }, [isTemperatureMonitoringSubFolder, currentViewFolder, folders]);

  const visibleSubFolders = useMemo(() => {
    const q = folderSearchQuery.trim().toLowerCase();
    return folders.filter((f) => {
      const parentMatch = (f.parentId || '') === currentFolderViewId;
      if (!parentMatch) return false;
      if (!currentFolderViewId && folderCategoryFilter !== 'ALL' && f.department !== folderCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.department.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q)
      );
    });
  }, [folders, currentFolderViewId, folderCategoryFilter, folderSearchQuery]);

  const currentFolderFiles = useMemo(() => {
    if (!currentFolderViewId) return [];
    return files.filter((f) => f.folderId === currentFolderViewId);
  }, [files, currentFolderViewId]);

  const currentFolderTreeFileCount = useMemo(() => {
    if (!currentFolderViewId) return 0;
    const treeIds = new Set<string>([currentFolderViewId]);
    let expanded = true;
    while (expanded) {
      expanded = false;
      for (const fld of folders) {
        if (fld.parentId && treeIds.has(fld.parentId) && !treeIds.has(fld.id)) {
          treeIds.add(fld.id);
          expanded = true;
        }
      }
    }
    return files.filter((f) => treeIds.has(f.folderId)).length;
  }, [currentFolderViewId, folders, files]);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return files.filter((file) => {
      if (selectedDepartment !== 'ALL' && file.department !== selectedDepartment) {
        return false;
      }
      if (selectedFolderId !== 'ALL' && file.folderId !== selectedFolderId) {
        return false;
      }
      if (!q) return true;
      return (
        file.name.toLowerCase().includes(q) ||
        file.originalName.toLowerCase().includes(q) ||
        file.department.toLowerCase().includes(q) ||
        file.uploadedByName.toLowerCase().includes(q)
      );
    });
  }, [files, searchQuery, selectedDepartment, selectedFolderId]);

  const totalStorageBytes = useMemo(
    () => files.reduce((acc, f) => acc + f.sizeBytes, 0),
    [files]
  );

  const totalDownloadsCount = useMemo(
    () => files.reduce((acc, f) => acc + f.downloadCount, 0),
    [files]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="text-center">
          <div className="w-10 h-10 rounded-xl border-2 border-blue-700 border-t-transparent animate-spin mx-auto" />
          <p className="mt-4 text-sm font-medium text-slate-600 dark:text-slate-400">
            Memverifikasi akses pegawai...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <>
        <VaultAuthScreen
          mode="signin"
          authError={authError}
          isSigningIn={isSigningIn}
          onSignIn={handleSignIn}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (accessDenied || !employeeSession) {
    return (
      <>
        <VaultAuthScreen
          mode="denied"
          deniedEmail={firebaseUser.email}
          deniedDisplayName={firebaseUser.displayName}
          myAccessRequest={myAccessRequest}
          checkingAccess={checkingAccess}
          isSigningIn={false}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onSubmitAccessRequest={handleSubmitMyAccessRequest}
          onRecheckAccess={handleRecheckAccess}
        />
        <OfflineIndicator />
        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-3 text-xs font-semibold shadow-lg">
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  const isAdmin = employeeSession.role === 'admin';

  const activeFolderObj =
    selectedFolderId !== 'ALL' ? folderMap.get(selectedFolderId) : undefined;

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
    badgeCount?: number;
  }> = [
    {
      id: 'archive',
      label: 'Arsip',
      icon: Archive,
      visible: true,
    },
    {
      id: 'shifts',
      label: 'Jadwal Jaga Shift',
      icon: CalendarClock,
      visible: true,
    },
    {
      id: 'stockOpname',
      label: 'Stock Opname',
      icon: ClipboardList,
      visible: true,
      badgeCount: stockOpnamePlans.length,
    },
    {
      id: 'notulen',
      label: 'Notulen & Surat',
      icon: ScrollText,
      visible: true,
      badgeCount: notulenLetters.length + suratRegisters.length,
    },
    {
      id: 'uman',
      label: 'UMAN Rapat',
      icon: Layers,
      visible: true,
      badgeCount: umanPackages.length,
    },
    {
      id: 'absence',
      label: 'Ketidakhadiran Pegawai',
      icon: CalendarX2,
      visible: true,
      badgeCount: employeeAbsenceReports.length,
    },
    { id: 'install', label: 'Aplikasi Mobile', icon: Smartphone, visible: true },
  ];

  const pageTitleMap: Record<ActiveTab, string> = {
    archive: 'Arsip Dokumen per Tahun',
    shifts: 'Jadwal Jaga Shift Instalasi Farmasi',
    stockOpname: 'Bagan & Rekap Stock Opname',
    notulen: 'Notulen & Surat Dinas KOP RSUD Bayu Asih',
    uman: 'UMAN Rapat (Undangan, Daftar Hadir, Notulen, Dokumentasi & Materi)',
    absence: 'Ketidakhadiran Pegawai',
    install: 'Pasang di Android & iPhone',
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <img
            src="/assets/aistudio/Logo_Instalasi_Farmasi_Rumah_Sakit__1__444cc1d3.png"
            alt="Logo Instalasi Farmasi RSUD Bayu Asih"
            className="w-10 h-10 rounded-full object-contain shrink-0 bg-white"
          />
          <span className="text-[10.5px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white font-display">
            INSTALASI FARMASI
            <br />
            RSUD BAYU ASIH
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Menu utama">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300 font-semibold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                    <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 shrink-0">
                      {item.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}

        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="px-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {employeeSession.fullName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {employeeSession.department} · {isAdmin ? 'Admin' : 'Pegawai'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (Compact 52px mobile, 64px desktop) */}
        <header className="app-topbar sticky top-0 z-30 h-14 lg:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 lg:gap-3 min-w-0">
            <img
              src="/assets/aistudio/Logo_Instalasi_Farmasi_Rumah_Sakit__1__444cc1d3.png"
              alt="Logo Instalasi Farmasi RSUD Bayu Asih"
              className="lg:hidden w-9 h-9 rounded-full object-contain shrink-0 bg-white"
            />
            <span className="lg:hidden flex flex-col leading-tight tracking-tight font-display">
              <span className="text-[9.5px] font-semibold text-slate-600 dark:text-slate-300">
                INSTALASI FARMASI
              </span>
              <span className="text-[9.5px] font-semibold text-slate-600 dark:text-slate-300">
                RSUD BAYU ASIH
              </span>
            </span>
            <span className="hidden lg:inline text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              Penyimpanan Internal
            </span>
            <span className="hidden lg:inline text-slate-300 dark:text-slate-700">/</span>
            <span className="hidden lg:inline text-sm font-semibold text-slate-900 dark:text-white truncate">
              {pageTitleMap[activeTab]}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton compact onOpenInstallTab={() => setActiveTab('install')} />

            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              className="min-h-[44px] min-w-[44px] lg:min-h-[40px] lg:min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 space-y-6">
          {/* Mobile Header Account Strip */}
          <div className="flex items-center justify-between gap-3 lg:hidden">
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-slate-900 dark:text-white truncate">
                {pageTitleMap[activeTab]}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {employeeSession.fullName} · {employeeSession.department}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                aria-label="Keluar akun"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {vaultError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-4">
              <span>{vaultError}</span>
              <button
                type="button"
                onClick={loadVaultData}
                className="min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 text-xs font-semibold cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          )}



          {/* TAB: JADWAL JAGA SHIFT */}
          {activeTab === 'shifts' && (
            <ShiftSchedulePanel
              schedules={shiftSchedules}
              absenceReports={employeeAbsenceReports}
              isAdmin={isAdmin}
              masterEmployeeNames={masterEmployees.map((m) => m.name)}
              onCreateRow={handleCreateShiftRow}
              onUpdateRow={handleUpdateShiftRow}
              onDeleteRow={handleDeleteShiftRow}
              onCloneMonth={handleCloneShiftMonth}
              onSeedNovember2026={handleSeedNovember2026Shifts}
            />
          )}

          {/* TAB: STOCK OPNAME */}
          {activeTab === 'stockOpname' && (
            <StockOpnamePanel
              plans={stockOpnamePlans}
              isAdmin={isAdmin}
              masterEmployeeNames={masterEmployees.map((m) => m.name)}
              onCreatePlan={handleCreateStockOpnamePlan}
              onUpdatePlan={handleUpdateStockOpnamePlan}
              onDeletePlan={handleDeleteStockOpnamePlan}
              onSeedDefaultPlan={handleSeedDefaultStockOpname}
            />
          )}

          {/* TAB: KETIDAKHADIRAN PEGAWAI (EDIT KHUSUS ADMIN) */}
          {activeTab === 'absence' && (
            <EmployeeAbsencePanel
              reports={employeeAbsenceReports}
              isAdmin={isAdmin}
              employeeNames={employees.map((e) => e.fullName)}
              masterEmployees={masterEmployees}
              onCreateReport={handleCreateAbsenceReport}
              onUpdateReport={handleUpdateAbsenceReport}
              onDeleteReport={handleDeleteAbsenceReport}
              onCreateMasterEmployee={handleCreateMasterEmployee}
              onUpdateMasterEmployeeSchedule={handleUpdateMasterEmployeeSchedule}
              onDeleteMasterEmployee={handleDeleteMasterEmployee}
              onSeedDefaultMasterEmployees={handleSeedDefaultMasterEmployees}
            />
          )}

          {/* TAB: NOTULEN & SURAT DINAS */}
          {activeTab === 'notulen' && (
            <NotulenPanel
              letters={notulenLetters}
              suratRegisters={suratRegisters}
              isAdmin={isAdmin}
              currentUserUid={employeeSession.uid}
              masterEmployeeNames={masterEmployees.map((m) => m.name)}
              onCreateLetter={handleCreateNotulenLetter}
              onUpdateLetter={handleUpdateNotulenLetter}
              onDeleteLetter={handleDeleteNotulenLetter}
              onCreateSuratRegister={handleCreateSuratRegister}
              onUpdateSuratRegister={handleUpdateSuratRegister}
              onDeleteSuratRegister={handleDeleteSuratRegister}
              onShowToast={showToast}
            />
          )}

          {/* TAB: UMAN RAPAT (GABUNGAN UNDANGAN, DAFTAR HADIR, NOTULEN, DOKUMENTASI, MATERI) */}
          {activeTab === 'uman' && (
            <UmanPanel
              packages={umanPackages}
              notulenLetters={notulenLetters}
              isAdmin={isAdmin}
              currentUserUid={employeeSession.uid}
              masterEmployees={masterEmployees}
              onCreatePackage={handleCreateUmanPackage}
              onUpdatePackage={handleUpdateUmanPackage}
              onDeletePackage={handleDeleteUmanPackage}
              onReplacePackageState={handleReplaceUmanPackageState}
              onShowToast={showToast}
            />
          )}

          {/* TAB: ARSIP PER TAHUN & KATEGORI */}
          {activeTab === 'archive' && (
            <ArchivePanel
              categories={categories}
              folders={folders}
              files={files}
              isAdmin={isAdmin}
              downloadingId={downloadingId}
              syncingAutoArchives={syncingAutoArchives}
              onOpenUploadModal={(folderId) => {
                setSelectedFolderId(folderId || 'ALL');
                setShowUploadModal(true);
              }}
              onOpenCategoryManager={() => setShowCategoryModal(true)}
              onCreateCategory={handleCreateCategory}
              onCreateFolder={handleCreateArchiveFolder}
              onUpdateFolder={handleUpdateArchiveFolder}
              onDeleteFolder={handleDeleteFolder}
              onSelectFile={(file) => setSelectedFile(file)}
              onPreviewFile={(file) => setPreviewFile(file)}
              onDownloadFile={handleDownloadFile}
              onSyncSchedulesAndAttendance={handleSyncArchiveSchedulesAndAttendance}
            />
          )}

          {/* TAB 5: APLIKASI MOBILE (PWA) */}
          {activeTab === 'install' && <InstallAppSection />}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (64px + safe area <= 15% cap) */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-7 h-16 items-center">
          <button
            type="button"
            onClick={() => setActiveTab('archive')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer px-0.5 ${
              activeTab === 'archive'
                ? 'text-blue-700 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Archive className="w-4 h-4" />
            <span className="text-[9.5px] font-medium">Arsip</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('shifts')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer px-0.5 ${
              activeTab === 'shifts'
                ? 'text-blue-700 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <CalendarClock className="w-4 h-4" />
            <span className="text-[9.5px] font-medium">Jadwal</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('stockOpname')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer px-0.5 ${
              activeTab === 'stockOpname'
                ? 'text-blue-700 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span className="text-[9.5px] font-medium">Opname</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('notulen')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer px-0.5 ${
              activeTab === 'notulen'
                ? 'text-blue-700 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <ScrollText className="w-4 h-4" />
            <span className="text-[9.5px] font-medium">Surat</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('uman')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer px-0.5 ${
              activeTab === 'uman'
                ? 'text-blue-700 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span className="text-[9.5px] font-medium">UMAN</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('absence')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer px-0.5 ${
              activeTab === 'absence'
                ? 'text-blue-700 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <CalendarX2 className="w-4 h-4" />
            <span className="text-[9.5px] font-medium">Absensi</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('install')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer px-0.5 ${
              activeTab === 'install'
                ? 'text-blue-700 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            <span className="text-[9.5px] font-medium">Apl</span>
          </button>
        </div>
      </nav>

      {/* Slide-Over File Detail Drawer */}
      {selectedFile && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedFile(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full p-6 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                    Detail Dokumen
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white break-words">
                    {selectedFile.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  aria-label="Tutup detail"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-6 space-y-4 border-t border-slate-100 dark:border-slate-800 pt-5 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400">Nama Berkas Asli</span>
                  <span className="font-mono text-xs text-slate-900 dark:text-white text-right break-all">
                    {selectedFile.originalName}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400">Folder</span>
                  <span className="font-medium text-slate-900 dark:text-white text-right">
                    {getFolderPathLabel(selectedFile.folderId)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400">Kategori</span>
                  <span className="font-medium text-slate-900 dark:text-white">
                    {selectedFile.department}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400">Ukuran</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatBytes(selectedFile.sizeBytes)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400">Diunggah Oleh</span>
                  <span className="text-slate-900 dark:text-white text-right">
                    {selectedFile.uploadedByName}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400">Waktu Unggah</span>
                  <span className="font-mono tabular-nums text-xs text-slate-900 dark:text-white">
                    {formatDateId(selectedFile.createdAt)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400">Total Diunduh</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                    {selectedFile.downloadCount} kali
                  </span>
                </div>
                {selectedFile.masterEmployeeId && (
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500 dark:text-slate-400">Pegawai Terkait</span>
                    <span className="text-slate-900 dark:text-white text-right font-medium">
                      {masterEmployees.find((m) => m.id === selectedFile.masterEmployeeId)?.name ||
                        selectedFile.masterEmployeeId}
                    </span>
                  </div>
                )}

                {selectedFile.description && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Catatan
                    </p>
                    <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {selectedFile.description}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <button
                type="button"
                onClick={() => setPreviewFile(selectedFile)}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-5 text-sm font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span>Preview Dokumen</span>
              </button>

              <button
                type="button"
                disabled={downloadingId === selectedFile.id}
                onClick={() => handleDownloadFile(selectedFile)}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>
                  {downloadingId === selectedFile.id ? 'Mengunduh...' : 'Unduh Dokumen'}
                </span>
              </button>

              {(selectedFile.fileAvailableOnDisk === false || isAdmin) && (
                <div>
                  <input
                    ref={replaceFileInputRef}
                    type="file"
                    accept={isSpkRkkFile(selectedFile) ? '.pdf,application/pdf' : undefined}
                    className="hidden"
                    onChange={(e) => {
                      const nextFile = e.target.files?.[0];
                      if (nextFile && selectedFile) {
                        handleReplaceFile(selectedFile, nextFile);
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={replacingFileId === selectedFile.id}
                    onClick={() => replaceFileInputRef.current?.click()}
                    className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors cursor-pointer ${
                      selectedFile.fileAvailableOnDisk === false
                        ? 'bg-amber-600 text-white hover:bg-amber-700'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {replacingFileId === selectedFile.id
                        ? 'Mengunggah Ulang...'
                        : selectedFile.fileAvailableOnDisk === false
                          ? 'Unggah Ulang File PDF ke Berkas Ini'
                          : 'Ganti File Fisik'}
                    </span>
                  </button>
                </div>
              )}

              {isAdmin ? (
                <div className="space-y-3">
                  {isEditingFile ? (
                    <form
                      onSubmit={handleSaveFileEdit}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-3 bg-slate-50/70 dark:bg-slate-950"
                    >
                      <div>
                        <label
                          htmlFor="edit-file-name-input"
                          className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Nama Berkas
                        </label>
                        <input
                          id="edit-file-name-input"
                          type="text"
                          value={editFileName}
                          onChange={(e) => setEditFileName(e.target.value)}
                          maxLength={140}
                          required
                          className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="edit-file-category-select"
                          className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Kategori
                        </label>
                        <select
                          id="edit-file-category-select"
                          value={editFileDepartment}
                          onChange={(e) => setEditFileDepartment(e.target.value)}
                          className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                        >
                          {categoryNames.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      {masterEmployees.length > 0 && (
                        <div>
                          <label
                            htmlFor="edit-file-employee-select"
                            className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                          >
                            Pegawai Terkait (Master Data — Opsional)
                          </label>
                          <select
                            id="edit-file-employee-select"
                            value={editFileMasterEmployeeId}
                            onChange={(e) => setEditFileMasterEmployeeId(e.target.value)}
                            className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                          >
                            <option value="">-- Tidak dikaitkan ke pegawai tertentu --</option>
                            {[...masterEmployees]
                              .sort((a, b) => (a.order || 0) - (b.order || 0))
                              .map((emp) => (
                                <option key={emp.id} value={emp.id}>
                                  {emp.name}
                                </option>
                              ))}
                          </select>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="edit-file-desc-input"
                          className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Catatan
                        </label>
                        <textarea
                          id="edit-file-desc-input"
                          rows={2}
                          value={editFileDescription}
                          onChange={(e) => setEditFileDescription(e.target.value)}
                          maxLength={300}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={savingFileEdit}
                          onClick={() => {
                            setIsEditingFile(false);
                            setEditFileName(selectedFile.name);
                            setEditFileDepartment(selectedFile.department);
                            setEditFileDescription(selectedFile.description || '');
                            setEditFileMasterEmployeeId(selectedFile.masterEmployeeId || '');
                          }}
                          className="min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          disabled={savingFileEdit || !editFileName.trim()}
                          className="min-h-[40px] rounded-lg bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                        >
                          {savingFileEdit ? 'Menyimpan...' : 'Simpan'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsEditingFile(true)}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                      <span>Edit Nama &amp; Detail Berkas</span>
                    </button>
                  )}

                  <div>
                    <label
                      htmlFor="move-file-folder-select"
                      className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                    >
                      Pindahkan ke Folder / Sub-Folder
                    </label>
                    <select
                      id="move-file-folder-select"
                      value={selectedFile.folderId}
                      onChange={(e) => handleMoveFileFolder(selectedFile, e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {folders
                        .filter((f) => f.id !== ARCHIVE_ROOT_FOLDER_ID)
                        .map((f) => ({ id: f.id, label: getFolderPathLabel(f.id) }))
                        .sort((a, b) => a.label.localeCompare(b.label, 'id'))
                        .map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                    </select>
                  </div>

                  {isSpkRkkFile(selectedFile) && selectedFile.status === 'active' ? (
                    <div className="space-y-2">
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 rounded-xl px-3 py-2 text-center font-medium">
                        Dokumen SPK RKK selalu aktif dan tidak dapat diarsipkan.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleDeleteFile(selectedFile)}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleToggleArchiveFile(selectedFile)}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Archive className="w-4 h-4" />
                        <span>
                          {selectedFile.status === 'active' ? 'Arsipkan' : 'Aktifkan'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteFile(selectedFile)}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-center text-slate-500 dark:text-slate-400 pt-1">
                  Hanya admin yang dapat mengedit atau menghapus berkas.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {showUploadModal && (
        <UploadModal
          categories={categoryNames}
          folders={folders.filter((f) => f.id !== ARCHIVE_ROOT_FOLDER_ID)}
          masterEmployees={masterEmployees}
          defaultFolderId={
            selectedFolderId !== 'ALL'
              ? selectedFolderId
              : folders.find((f) => f.id !== ARCHIVE_ROOT_FOLDER_ID)?.id
          }
          defaultDepartment={employeeSession.department}
          defaultMasterEmployeeId={uploadDefaultMasterEmployeeId}
          onClose={() => {
            setShowUploadModal(false);
            setUploadDefaultMasterEmployeeId('');
          }}
          onSubmit={handleUploadFile}
        />
      )}

      {showFolderModal && (
        <FolderModal
          categories={categoryNames}
          folders={folders}
          defaultDepartment={folderModalDefaultDept || employeeSession.department}
          defaultParentId={folderModalDefaultParentId}
          editingFolder={editingFolder}
          onClose={() => {
            setShowFolderModal(false);
            setEditingFolder(null);
            setFolderModalDefaultParentId('');
          }}
          onSubmit={handleSubmitFolder}
        />
      )}

      {showCategoryModal && (
        <CategoryManagerModal
          categories={categories}
          folders={folders}
          files={files}
          onClose={() => setShowCategoryModal(false)}
          onCreateCategory={handleCreateCategory}
          onUpdateCategory={handleUpdateCategory}
          onDeleteCategory={handleDeleteCategory}
          onCreateFolderForCategory={(catName) => {
            openCreateFolderModal({ parentId: currentFolderViewId, department: catName });
          }}
        />
      )}

      {previewFile && (
        <FilePreviewModal
          file={previewFile}
          folderLabel={getFolderPathLabel(previewFile.folderId)}
          downloading={downloadingId === previewFile.id}
          onClose={() => setPreviewFile(null)}
          onDownload={() => handleDownloadFile(previewFile)}
        />
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-3 text-sm font-medium shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
