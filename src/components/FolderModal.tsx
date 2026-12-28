import React, { useMemo, useState } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { BLUEPRINT_LIMITS, DEFAULT_CATEGORY_NAMES, type FolderItem } from '../types/vault';

interface FolderModalProps {
  categories: string[];
  folders: FolderItem[];
  defaultDepartment?: string;
  defaultParentId?: string;
  editingFolder?: FolderItem | null;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    department: string;
    description: string;
    parentId: string;
  }) => Promise<void>;
}

function getFolderPathLabel(folder: FolderItem, folderMap: Map<string, FolderItem>): string {
  const parts: string[] = [folder.name];
  let cursor = folder.parentId;
  const visited = new Set<string>([folder.id]);
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const parent = folderMap.get(cursor);
    if (!parent) break;
    parts.unshift(parent.name);
    cursor = parent.parentId;
  }
  return parts.join(' / ');
}

function collectDescendantIds(rootId: string, folders: FolderItem[]): Set<string> {
  const result = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const f of folders) {
      if (f.parentId && result.has(f.parentId) && !result.has(f.id)) {
        result.add(f.id);
        added = true;
      }
    }
  }
  return result;
}

export const FolderModal: React.FC<FolderModalProps> = ({
  categories,
  folders,
  defaultDepartment,
  defaultParentId,
  editingFolder,
  onClose,
  onSubmit,
}) => {
  const categoryOptions = useMemo(() => {
    const base = categories.length > 0 ? [...categories] : [...DEFAULT_CATEGORY_NAMES];
    if (editingFolder?.department && !base.includes(editingFolder.department)) {
      base.unshift(editingFolder.department);
    }
    return base;
  }, [categories, editingFolder]);

  const folderMap = useMemo(() => {
    const map = new Map<string, FolderItem>();
    folders.forEach((f) => map.set(f.id, f));
    return map;
  }, [folders]);

  const disallowedParentIds = useMemo(() => {
    if (!editingFolder) return new Set<string>();
    return collectDescendantIds(editingFolder.id, folders);
  }, [editingFolder, folders]);

  const parentFolderOptions = useMemo(() => {
    return folders
      .filter((f) => !disallowedParentIds.has(f.id))
      .map((f) => ({
        id: f.id,
        label: getFolderPathLabel(f, folderMap),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id'));
  }, [folders, disallowedParentIds, folderMap]);

  const initialParentId = editingFolder
    ? editingFolder.parentId || ''
    : defaultParentId && folderMap.has(defaultParentId)
      ? defaultParentId
      : '';

  const parentMatch = initialParentId ? folderMap.get(initialParentId) : undefined;

  const validDefaultDept = editingFolder
    ? editingFolder.department
    : defaultDepartment && categoryOptions.includes(defaultDepartment)
      ? defaultDepartment
      : parentMatch && categoryOptions.includes(parentMatch.department)
        ? parentMatch.department
        : categoryOptions[0];

  const [name, setName] = useState(editingFolder?.name || '');
  const [department, setDepartment] = useState(validDefaultDept);
  const [parentId, setParentId] = useState(initialParentId);
  const [description, setDescription] = useState(editingFolder?.description || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modalTitle = editingFolder
    ? 'Edit Folder'
    : parentId
      ? 'Tambah Sub-Folder'
      : 'Buat Folder Baru';

  const handleParentChange = (nextParentId: string) => {
    setParentId(nextParentId);
    if (!editingFolder && nextParentId) {
      const nextParent = folderMap.get(nextParentId);
      if (nextParent && categoryOptions.includes(nextParent.department)) {
        setDepartment(nextParent.department);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (
      cleanName.length < BLUEPRINT_LIMITS.folderNameMin ||
      cleanName.length > BLUEPRINT_LIMITS.folderNameMax
    ) {
      setError(`Nama folder harus 1–${BLUEPRINT_LIMITS.folderNameMax} karakter.`);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        name: cleanName,
        department,
        description: description.trim().slice(0, BLUEPRINT_LIMITS.folderDescMax),
        parentId,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan folder.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="folder-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between gap-4">
          <h2 id="folder-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
            {modalTitle}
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
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nama {parentId ? 'Sub-Folder' : 'Folder'}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.folderNameMax}
              required
              placeholder={parentId ? 'Contoh: Tahun 2026 / Triwulan I' : 'Contoh: Arsip SPO Farmasi 2026'}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Folder Induk (Opsional untuk Sub-Folder)
            </label>
            <select
              value={parentId}
              onChange={(e) => handleParentChange(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">Tanpa Induk (Folder Utama)</option>
              {parentFolderOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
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

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Deskripsi (Opsional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.folderDescMax}
              rows={2}
              placeholder="Jenis dokumen yang disimpan di folder ini..."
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
              disabled={submitting}
              className="min-h-[44px] rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting
                ? 'Menyimpan...'
                : editingFolder
                  ? 'Simpan Perubahan'
                  : parentId
                    ? 'Buat Sub-Folder'
                    : 'Buat Folder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
