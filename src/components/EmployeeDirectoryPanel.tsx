import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Shield,
  UserCheck,
  UserX,
  Trash2,
  AlertCircle,
  Clock,
  Check,
  X,
  ListPlus,
  Search,
  Mail,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_CATEGORY_NAMES,
  type AccessRequestRecord,
  type AccessRequestStatus,
  type EmployeeRecord,
  type EmployeeRole,
} from '../types/vault';
import { BOOTSTRAP_ADMIN_EMAIL } from '../lib/firebase';
import { formatDateId } from '../lib/vaultApi';

interface EmployeeDirectoryPanelProps {
  categories: string[];
  employees: EmployeeRecord[];
  loading: boolean;
  accessRequests: AccessRequestRecord[];
  accessRequestsLoading: boolean;
  onAddEmployee: (payload: {
    email: string;
    fullName: string;
    department: string;
    role: EmployeeRole;
  }) => Promise<void>;
  onBulkAddEmployees: (
    entries: Array<{
      email: string;
      fullName: string;
      department: string;
      role: EmployeeRole;
    }>
  ) => Promise<number>;
  onToggleStatus: (emp: EmployeeRecord) => Promise<void>;
  onChangeRole: (emp: EmployeeRecord, nextRole: EmployeeRole) => Promise<void>;
  onDeleteEmployee: (emp: EmployeeRecord) => Promise<void>;
  onApproveRequest: (req: AccessRequestRecord, role: EmployeeRole) => Promise<void>;
  onRejectRequest: (req: AccessRequestRecord) => Promise<void>;
  onDeleteRequest: (req: AccessRequestRecord) => Promise<void>;
}

const EMAIL_REGEX = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;

function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] || 'Pegawai';
  const cleaned = local.replace(/[._+\-]+/g, ' ').trim();
  const formatted = cleaned
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  const finalName = formatted.length >= 2 ? formatted : `${local} Pegawai`;
  return finalName.slice(0, BLUEPRINT_LIMITS.fullNameMax);
}

export const EmployeeDirectoryPanel: React.FC<EmployeeDirectoryPanelProps> = ({
  categories,
  employees,
  loading,
  accessRequests,
  accessRequestsLoading,
  onAddEmployee,
  onBulkAddEmployees,
  onToggleStatus,
  onChangeRole,
  onDeleteEmployee,
  onApproveRequest,
  onRejectRequest,
  onDeleteRequest,
}) => {
  const categoryOptions = categories.length > 0 ? categories : [...DEFAULT_CATEGORY_NAMES];

  // Mode form: single vs bulk email list
  const [formMode, setFormMode] = useState<'single' | 'bulk'>('single');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<EmployeeRole>('staff');
  const [bulkText, setBulkText] = useState('');
  const [bulkRole, setBulkRole] = useState<EmployeeRole>('staff');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bulkFeedback, setBulkFeedback] = useState<string | null>(null);

  // Filters & row busy states
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reqBusyId, setReqBusyId] = useState<string | null>(null);
  const [reqStatusFilter, setReqStatusFilter] = useState<'pending' | 'ALL' | AccessRequestStatus>(
    'pending'
  );
  const [reqRoleChoice, setReqRoleChoice] = useState<Record<string, EmployeeRole>>({});
  const [empSearch, setEmpSearch] = useState('');
  const [empStatusFilter, setEmpStatusFilter] = useState<'ALL' | 'active' | 'suspended'>('ALL');

  const parsedBulkPreview = useMemo(() => {
    const lines = bulkText
      .split(/\r?\n|;/)
      .map((l) => l.trim())
      .filter(Boolean);

    const validMap = new Map<string, { email: string; fullName: string }>();
    const invalidLines: string[] = [];

    for (const line of lines) {
      // Support "email@gmail.com" OR "email@gmail.com, Nama Lengkap" OR multiple comma-separated emails
      const parts = line.split(',').map((p) => p.trim()).filter(Boolean);
      if (parts.length === 2 && EMAIL_REGEX.test(parts[0].toLowerCase()) && !EMAIL_REGEX.test(parts[1].toLowerCase())) {
        const cleanEmail = parts[0].toLowerCase();
        if (cleanEmail.length <= BLUEPRINT_LIMITS.emailMax) {
          const cleanName = parts[1].slice(0, BLUEPRINT_LIMITS.fullNameMax);
          validMap.set(cleanEmail, {
            email: cleanEmail,
            fullName:
              cleanName.length >= BLUEPRINT_LIMITS.fullNameMin
                ? cleanName
                : deriveNameFromEmail(cleanEmail),
          });
        } else {
          invalidLines.push(line);
        }
      } else {
        for (const token of parts) {
          const cleanEmail = token.toLowerCase();
          if (EMAIL_REGEX.test(cleanEmail) && cleanEmail.length <= BLUEPRINT_LIMITS.emailMax) {
            if (!validMap.has(cleanEmail)) {
              validMap.set(cleanEmail, {
                email: cleanEmail,
                fullName: deriveNameFromEmail(cleanEmail),
              });
            }
          } else {
            invalidLines.push(token);
          }
        }
      }
    }

    return {
      entries: Array.from(validMap.values()),
      invalidCount: invalidLines.length,
    };
  }, [bulkText]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();

    if (!EMAIL_REGEX.test(cleanEmail) || cleanEmail.length > BLUEPRINT_LIMITS.emailMax) {
      setError('Masukkan alamat email Google pegawai yang valid.');
      return;
    }
    if (
      cleanName.length < BLUEPRINT_LIMITS.fullNameMin ||
      cleanName.length > BLUEPRINT_LIMITS.fullNameMax
    ) {
      setError(
        `Nama lengkap harus ${BLUEPRINT_LIMITS.fullNameMin}–${BLUEPRINT_LIMITS.fullNameMax} karakter.`
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    setBulkFeedback(null);
    try {
      await onAddEmployee({
        email: cleanEmail,
        fullName: cleanName,
        department: categoryOptions[0] || 'Instalasi Farmasi',
        role,
      });
      setEmail('');
      setFullName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan pegawai.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedBulkPreview.entries.length === 0) {
      setError('Masukkan minimal 1 alamat email Google yang valid.');
      return;
    }
    if (parsedBulkPreview.invalidCount > 0) {
      setError(
        `Terdapat ${parsedBulkPreview.invalidCount} baris/email yang formatnya tidak valid. Periksa kembali daftar email.`
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    setBulkFeedback(null);
    try {
      const defaultDept = categoryOptions[0] || 'Instalasi Farmasi';
      const addedCount = await onBulkAddEmployees(
        parsedBulkPreview.entries.map((item) => ({
          email: item.email,
          fullName: item.fullName,
          department: defaultDept,
          role: bulkRole,
        }))
      );
      setBulkText('');
      setBulkFeedback(`${addedCount} email pegawai berhasil disimpan ke daftar akses.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan daftar email pegawai.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (emp: EmployeeRecord) => {
    setBusyId(emp.id);
    try {
      await onToggleStatus(emp);
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleSelect = async (emp: EmployeeRecord, nextRole: EmployeeRole) => {
    if (emp.role === nextRole) return;
    setBusyId(emp.id);
    try {
      await onChangeRole(emp, nextRole);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (emp: EmployeeRecord) => {
    setBusyId(emp.id);
    try {
      await onDeleteEmployee(emp);
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async (req: AccessRequestRecord) => {
    setReqBusyId(req.id);
    try {
      const chosenRole = reqRoleChoice[req.id] || 'staff';
      await onApproveRequest(req, chosenRole);
    } finally {
      setReqBusyId(null);
    }
  };

  const handleReject = async (req: AccessRequestRecord) => {
    setReqBusyId(req.id);
    try {
      await onRejectRequest(req);
    } finally {
      setReqBusyId(null);
    }
  };

  const handleRemoveRequest = async (req: AccessRequestRecord) => {
    setReqBusyId(req.id);
    try {
      await onDeleteRequest(req);
    } finally {
      setReqBusyId(null);
    }
  };

  const pendingCount = useMemo(
    () => accessRequests.filter((r) => r.status === 'pending').length,
    [accessRequests]
  );

  const filteredRequests = useMemo(() => {
    if (reqStatusFilter === 'ALL') return accessRequests;
    return accessRequests.filter((r) => r.status === reqStatusFilter);
  }, [accessRequests, reqStatusFilter]);

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return employees.filter((emp) => {
      if (empStatusFilter !== 'ALL' && emp.status !== empStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        emp.fullName.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q)
      );
    });
  }, [employees, empSearch, empStatusFilter]);

  return (
    <div className="space-y-6">
      {/* 1. DAFTAR EMAIL PEGAWAI YANG AKAN MASUK / MENDAFTAR */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Daftar Email Pegawai Yang Akan Masuk / Mendaftar
                </h2>
                {pendingCount > 0 && (
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    {pendingCount} menunggu
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Email Google pegawai yang mencoba masuk atau mengirim pendaftaran otomatis muncul di sini untuk disetujui Admin.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {(
              [
                { id: 'pending', label: `Menunggu (${pendingCount})` },
                { id: 'ALL', label: `Semua (${accessRequests.length})` },
                { id: 'approved', label: 'Disetujui' },
                { id: 'rejected', label: 'Ditolak' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReqStatusFilter(tab.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  reqStatusFilter === tab.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {accessRequestsLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {reqStatusFilter === 'pending'
              ? 'Belum ada antrean email pegawai baru yang mencoba masuk atau mendaftar.'
              : 'Tidak ada data pada filter status ini.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredRequests.map((req) => {
              const isBusy = reqBusyId === req.id;
              const selectedRole = reqRoleChoice[req.id] || 'staff';
              const statusLabel =
                req.status === 'approved'
                  ? 'Disetujui'
                  : req.status === 'rejected'
                    ? 'Ditolak'
                    : 'Menunggu Persetujuan';
              const statusClass =
                req.status === 'approved'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : req.status === 'rejected'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-amber-700 dark:text-amber-400';

              return (
                <div
                  key={req.id}
                  className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {req.fullName}
                      </span>
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold ${statusClass}`}>
                        <Clock className="w-3 h-3" />
                        {statusLabel}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono text-slate-800 dark:text-slate-200 font-medium">
                        {req.email}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Unit: {req.department}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateId(req.updatedAt)}</span>
                    </div>
                    {req.note && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Catatan: {req.note}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {req.status !== 'approved' && (
                      <>
                        <select
                          aria-label={`Pilih peran untuk ${req.email}`}
                          value={selectedRole}
                          disabled={isBusy}
                          onChange={(e) =>
                            setReqRoleChoice((prev) => ({
                              ...prev,
                              [req.id]: e.target.value as EmployeeRole,
                            }))
                          }
                          className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200"
                        >
                          <option value="staff">Sebagai Pegawai</option>
                          <option value="admin">Sebagai Admin</option>
                        </select>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApprove(req)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Setujui & Aktifkan</span>
                        </button>
                      </>
                    )}

                    {req.status === 'pending' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReject(req)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900 px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Tolak</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRemoveRequest(req)}
                      className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50 cursor-pointer"
                      aria-label={`Hapus permintaan ${req.email}`}
                      title="Hapus dari daftar antrean"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. BUAT DAFTAR EMAIL PEGAWAI (SATUAN ATAU MASSAL) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Tambah / Buat Daftar Email Pegawai
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Daftarkan satu atau banyak alamat email Google pegawai sekaligus agar mereka bisa langsung masuk tanpa menunggu persetujuan.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-slate-50 dark:bg-slate-950 shrink-0 self-start">
            <button
              type="button"
              onClick={() => {
                setFormMode('single');
                setError(null);
              }}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                formMode === 'single'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Tambah Satuan</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFormMode('bulk');
                setError(null);
              }}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                formMode === 'bulk'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ListPlus className="w-3.5 h-3.5" />
              <span>Daftar Banyak Email</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {bulkFeedback && (
          <div className="mt-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 text-sm text-emerald-700 dark:text-emerald-300 flex items-start gap-2.5">
            <Check className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{bulkFeedback}</span>
          </div>
        )}

        {formMode === 'single' ? (
          <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-3.5">
            <div className="md:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Email Google Pegawai
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pegawai.farmasi@gmail.com"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Lengkap
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Budi Santoso"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Peran
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as EmployeeRole)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="staff">Pegawai</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div className="md:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>{submitting ? 'Menambah...' : 'Daftarkan'}</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleBulkSubmit} className="mt-5 space-y-3.5">
            <div>
              <label
                htmlFor="bulk-emails-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Daftar Email Pegawai (satu per baris, opsional sertakan nama setelah koma)
              </label>
              <textarea
                id="bulk-emails-input"
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={`Contoh:\nani.apoteker@gmail.com, Ani Wijaya\nbudi.farmasi@gmail.com\nsiti.ttk@gmail.com, Siti Rahmawati`}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Terdeteksi{' '}
                  <strong className="text-slate-800 dark:text-slate-200 font-mono">
                    {parsedBulkPreview.entries.length}
                  </strong>{' '}
                  email valid
                  {parsedBulkPreview.invalidCount > 0 && (
                    <span className="text-red-600 dark:text-red-400 ml-2">
                      · {parsedBulkPreview.invalidCount} format tidak valid
                    </span>
                  )}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="w-full sm:w-48">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Peran Default
                </label>
                <select
                  value={bulkRole}
                  onChange={(e) => setBulkRole(e.target.value as EmployeeRole)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="staff">Pegawai</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={submitting || parsedBulkPreview.entries.length === 0}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ListPlus className="w-4 h-4 shrink-0" />
                <span>{submitting ? 'Menyimpan...' : 'Simpan Daftar Email'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 3. DAFTAR AKSES PEGAWAI TERDAFTAR */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Daftar Akses Pegawai Terdaftar
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {filteredEmployees.length} / {employees.length} akun
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                placeholder="Cari email / nama..."
                className="w-full sm:w-52 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <select
              aria-label="Filter status pegawai"
              value={empStatusFilter}
              onChange={(e) =>
                setEmpStatusFilter(e.target.value as 'ALL' | 'active' | 'suspended')
              }
              className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">Semua Status</option>
              <option value="active">Aktif</option>
              <option value="suspended">Dinonaktifkan</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {employees.length === 0
              ? 'Belum ada pegawai lain yang didaftarkan. Gunakan formulir di atas untuk memberi akses kepada pegawai.'
              : 'Tidak ada pegawai yang cocok dengan filter pencarian.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredEmployees.map((emp) => {
              const isBootstrap = emp.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
              const isBusy = busyId === emp.id;

              return (
                <div
                  key={emp.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {emp.fullName}
                      </p>
                      {emp.role === 'admin' && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
                          <Shield className="w-3.5 h-3.5" /> Admin
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono">{emp.email}</span>
                      <span aria-hidden="true">·</span>
                      <span>{emp.department}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          emp.status === 'active'
                            ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                            : 'text-red-600 dark:text-red-400 font-medium'
                        }
                      >
                        {emp.status === 'active' ? 'Aktif' : 'Dinonaktifkan'}
                      </span>
                    </div>
                  </div>

                  {!isBootstrap && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        aria-label={`Peran ${emp.fullName}`}
                        disabled={isBusy}
                        value={emp.role}
                        onChange={(e) =>
                          handleRoleSelect(emp, e.target.value as EmployeeRole)
                        }
                        className="min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50"
                      >
                        <option value="staff">Pegawai</option>
                        <option value="admin">Admin</option>
                      </select>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggle(emp)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        {emp.status === 'active' ? (
                          <>
                            <UserX className="w-3.5 h-3.5 text-amber-600" />
                            <span>Nonaktifkan</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Aktifkan</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(emp)}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 disabled:opacity-50 cursor-pointer"
                        aria-label={`Hapus ${emp.fullName}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
