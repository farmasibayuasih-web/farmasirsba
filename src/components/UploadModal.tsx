import React, { useMemo, useRef, useState } from 'react';
import { Upload, X, FileText, AlertCircle } from 'lucide-react';
import {
  ARCHIVE_ROOT_FOLDER_ID,
  BLUEPRINT_LIMITS,
  DEFAULT_CATEGORY_NAMES,
  type FolderItem,
  type MasterEmployeeItem,
} from '../types/vault';
import { formatBytes } from '../lib/vaultApi';

interface UploadModalProps {
  categories: string[];
  folders: FolderItem[];
  masterEmployees?: MasterEmployeeItem[];
  defaultFolderId?: string;
  defaultDepartment?: string;
  defaultMasterEmployeeId?: string;
  onClose: () => void;
  onSubmit: (payload: {
    file: File;
    name: string;
    folderId: string;
    department: string;
    description: string;
    masterEmployeeId?: string;
  }) => Promise<void>;
}

function getFolderPathLabel(folder: FolderItem, folderMap: Map<string, FolderItem>): string {
  const parts: string[] = [folder.name];
  let cursor = folder.parentId;
  const visited = new Set<string>([folder.id]);
  while (cursor && cursor !== ARCHIVE_ROOT_FOLDER_ID && !visited.has(cursor)) {
    visited.add(cursor);
    const parent = folderMap.get(cursor);
    if (!parent) break;
    parts.unshift(parent.name);
    cursor = parent.parentId;
  }
  return parts.join(' / ');
}

export const UploadModal: React.FC<UploadModalProps> = ({
  categories,
  folders,
  masterEmployees = [],
  defaultFolderId,
  defaultDepartment,
  defaultMasterEmployeeId,
  onClose,
  onSubmit,
}) => {
  const categoryOptions = useMemo(
    () => (categories.length > 0 ? categories : [...DEFAULT_CATEGORY_NAMES]),
    [categories]
  );

  const folderMap = useMemo(() => {
    const map = new Map<string, FolderItem>();
    folders.forEach((f) => map.set(f.id, f));
    return map;
  }, [folders]);

  const sortedFolderOptions = useMemo(() => {
    return folders
      .map((f) => ({
        folder: f,
        label: getFolderPathLabel(f, folderMap),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id'));
  }, [folders, folderMap]);

  const initialFolderId = defaultFolderId || sortedFolderOptions[0]?.folder.id || '';
  const initialFolder = folderMap.get(initialFolderId);

  const validDefaultDept =
    initialFolder && categoryOptions.includes(initialFolder.department)
      ? initialFolder.department
      : defaultDepartment && categoryOptions.includes(defaultDepartment)
        ? defaultDepartment
        : categoryOptions[0];

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [folderId, setFolderId] = useState(initialFolderId);
  const [department, setDepartment] = useState(validDefaultDept);
  const [masterEmployeeId, setMasterEmployeeId] = useState(defaultMasterEmployeeId || '');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sortedMasterEmployees = useMemo(() => {
    return [...masterEmployees].sort((a, b) => {
      if ((a.order || 0) !== (b.order || 0)) {
        return (a.order || 0) - (b.order || 0);
      }
      return a.name.localeCompare(b.name, 'id');
    });
  }, [masterEmployees]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > BLUEPRINT_LIMITS.maxBytes) {
      setError('Ukuran berkas melebihi batas maksimal 50 MB.');
      return;
    }
    setError(null);
    setSelectedFile(file);
    if (!name.trim()) {
      setName(file.name.slice(0, BLUEPRINT_LIMITS.fileNameMax));
    }
  };

  const handleFolderSelect = (nextId: string) => {
    setFolderId(nextId);
    const match = folders.find((f) => f.id === nextId);
    if (match && categoryOptions.includes(match.department)) {
      setDepartment(match.department);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Pilih berkas dari perangkat Anda terlebih dahulu.');
      return;
    }
    if (!folderId) {
      setError('Buat atau pilih folder tujuan terlebih dahulu.');
      return;
    }
    const cleanName = name.trim();
    if (
      cleanName.length < BLUEPRINT_LIMITS.fileNameMin ||
      cleanName.length > BLUEPRINT_LIMITS.fileNameMax
    ) {
      setError(`Nama dokumen harus 1–${BLUEPRINT_LIMITS.fileNameMax} karakter.`);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        file: selectedFile,
        name: cleanName,
        folderId,
        department,
        description: description.trim().slice(0, BLUEPRINT_LIMITS.fileDescMax),
        ...(masterEmployeeId ? { masterEmployeeId } : {}),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah berkas.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between gap-4">
          <h2 id="upload-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
            Unggah Berkas Baru
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-600 dark:hover:border-blue-500 bg-slate-50 dark:bg-slate-950/50 p-6 text-center transition-colors cursor-pointer"
            >
              {selectedFile ? (
                <div className="flex items-center justify-center gap-3 text-left">
                  <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950 flex items-center justify-center text-blue-700 dark:text-blue-400 shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                      {formatBytes(selectedFile.size)} · Ketuk untuk ganti berkas
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950 flex items-center justify-center text-blue-700 dark:text-blue-400">
                    <Upload className="w-5 h-5" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                    Pilih berkas dari HP atau komputer
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    PDF, DOCX, XLSX, PNG, ZIP, dan lainnya (maks. 50 MB)
                  </p>
                </div>
              )}
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nama Dokumen
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.fileNameMax}
              required
              placeholder="Contoh: SPO Pelayanan Resep Farmasi"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Folder / Sub-Folder Tujuan
              </label>
              <select
                value={folderId}
                onChange={(e) => handleFolderSelect(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {sortedFolderOptions.length === 0 && <option value="">Belum ada folder</option>}
                {sortedFolderOptions.map(({ folder, label }) => (
                  <option key={folder.id} value={folder.id}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Kategori
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {categoryOptions.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {sortedMasterEmployees.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Pegawai Terkait (Master Data — Opsional)
              </label>
              <select
                value={masterEmployeeId}
                onChange={(e) => setMasterEmployeeId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">-- Tidak dikaitkan ke pegawai tertentu --</option>
                {sortedMasterEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Catatan Singkat (Opsional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.fileDescMax}
              rows={2}
              placeholder="Keterangan singkat isi dokumen untuk pegawai lain..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedFile || !folderId}
              className="min-h-[44px] rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting ? 'Mengunggah...' : 'Simpan & Unggah'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
