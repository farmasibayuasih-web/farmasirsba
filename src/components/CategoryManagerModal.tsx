import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, FolderPlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { BLUEPRINT_LIMITS, type CategoryItem, type FileItem, type FolderItem } from '../types/vault';

interface CategoryManagerModalProps {
  categories: CategoryItem[];
  folders: FolderItem[];
  files: FileItem[];
  onClose: () => void;
  onCreateCategory: (name: string) => Promise<void>;
  onUpdateCategory: (categoryId: string, name: string) => Promise<void>;
  onDeleteCategory: (category: CategoryItem) => Promise<void>;
  onCreateFolderForCategory?: (categoryName: string) => void;
}

export const CategoryManagerModal: React.FC<CategoryManagerModalProps> = ({
  categories,
  folders,
  files,
  onClose,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
  onCreateFolderForCategory,
}) => {
  const [newName, setNewName] = useState('');
  const [filterQuery, setFilterQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredCategories = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, filterQuery]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (
      clean.length < BLUEPRINT_LIMITS.departmentMin ||
      clean.length > BLUEPRINT_LIMITS.departmentMax
    ) {
      setError(
        `Nama kategori harus ${BLUEPRINT_LIMITS.departmentMin}–${BLUEPRINT_LIMITS.departmentMax} karakter.`
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onCreateCategory(clean);
      setNewName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan kategori.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (categoryId: string) => {
    const clean = editingName.trim();
    if (
      clean.length < BLUEPRINT_LIMITS.departmentMin ||
      clean.length > BLUEPRINT_LIMITS.departmentMax
    ) {
      setError(
        `Nama kategori harus ${BLUEPRINT_LIMITS.departmentMin}–${BLUEPRINT_LIMITS.departmentMax} karakter.`
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onUpdateCategory(categoryId, clean);
      setEditingId(null);
      setEditingName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah kategori.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (category: CategoryItem) => {
    setBusy(true);
    setError(null);
    try {
      await onDeleteCategory(category);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus kategori.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-manager-title"
    >
      <div className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl max-h-[90vh] flex flex-col">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden shrink-0" />

        <div className="flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2
              id="category-manager-title"
              className="text-lg font-bold text-slate-900 dark:text-white"
            >
              Kelola Daftar Kategori
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Ubah nama, tambah kategori baru, atau buat folder di tiap kategori.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5 shrink-0">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleAdd} className="mt-4 flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={BLUEPRINT_LIMITS.departmentMax}
            placeholder="Tambah nama kategori baru..."
            className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            disabled={busy || !newName.trim()}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah</span>
          </button>
        </form>

        <div className="mt-3 relative shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter daftar kategori..."
            className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 pl-10 pr-3.5 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="mt-3 flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
          {filteredCategories.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Tidak ada kategori yang cocok dengan pencarian.
            </div>
          ) : (
            filteredCategories.map((cat) => {
            const folderCount = folders.filter((f) => f.department === cat.name).length;
            const fileCount = files.filter((f) => f.department === cat.name).length;
            const isEditing = editingId === cat.id;
            const canDelete =
              folderCount === 0 && fileCount === 0 && categories.length > 1;

            return (
              <div
                key={cat.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white dark:bg-slate-900"
              >
                {isEditing ? (
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      type="text"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      maxLength={BLUEPRINT_LIMITS.departmentMax}
                      autoFocus
                      className="flex-1 min-h-[44px] rounded-xl border border-blue-500 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveEdit(cat.id);
                        } else if (e.key === 'Escape') {
                          setEditingId(null);
                          setEditingName('');
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSaveEdit(cat.id)}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                      aria-label="Simpan kategori"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEditingId(null);
                        setEditingName('');
                      }}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label="Batal ubah"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {cat.name}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {folderCount} folder · {fileCount} berkas
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {onCreateFolderForCategory && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onCreateFolderForCategory(cat.name);
                          }}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                          title={`Buat folder di ${cat.name}`}
                        >
                          <FolderPlus className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                          <span>Folder</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setEditingId(cat.id);
                          setEditingName(cat.name);
                          setError(null);
                        }}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        aria-label={`Ubah kategori ${cat.name}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy || !canDelete}
                        onClick={() => handleDelete(cat)}
                        title={
                          canDelete
                            ? `Hapus kategori ${cat.name}`
                            : 'Kategori yang masih dipakai folder/berkas tidak dapat dihapus'
                        }
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        aria-label={`Hapus kategori ${cat.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
          )}
        </div>
      </div>
    </div>
  );
};
