import { auth } from './firebase';
import type {
  AccessRequestRecord,
  AtkRequestReportItem,
  AtkRequestSlotsPayload,
  CategoryItem,
  DownloadLogItem,
  EmergencyTrolleyReportItem,
  EmployeeAbsenceReportItem,
  EmployeeAbsenceSlotsPayload,
  EmployeeRecord,
  EmployeeRole,
  EmployeeStatus,
  FileItem,
  FolderItem,
  MasterAtkItem,
  MasterEmployeeItem,
  NotulenLetterItem,
  NotulenLetterPayload,
  ShiftCodeCell,
  ShiftScheduleItem,
  StockOpnameColorConfig,
  StockOpnamePlanItem,
  StockOpnameQuarter,
  StockOpnameTemplateKey,
  StockOpnameUnit,
  SuratFolderType,
  SuratRegisterItem,
  SuratRegisterPayload,
  TemperatureMonitoringReportItem,
  UmanPackageItem,
  UmanPackagePayload,
} from '../types/vault';

async function getAuthHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sesi tidak ditemukan. Silakan masuk kembali.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchVaultOverview(): Promise<{
  categories: CategoryItem[];
  folders: FolderItem[];
  files: FileItem[];
  recentDownloads: DownloadLogItem[];
  emergencyTrolleyReports: EmergencyTrolleyReportItem[];
  temperatureMonitoringReports: TemperatureMonitoringReportItem[];
  employeeAbsenceReports: EmployeeAbsenceReportItem[];
  masterEmployees: MasterEmployeeItem[];
  atkRequests: AtkRequestReportItem[];
  masterAtkItems: MasterAtkItem[];
  shiftSchedules: ShiftScheduleItem[];
  stockOpnamePlans?: StockOpnamePlanItem[];
  notulenLetters?: NotulenLetterItem[];
  umanPackages?: UmanPackageItem[];
  suratRegisters?: SuratRegisterItem[];
  deletedFileIds?: string[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/overview', { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal memuat daftar dokumen.');
  }
  return res.json();
}

export async function fetchAuditLogs(): Promise<DownloadLogItem[]> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/audit-logs', { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal memuat jejak audit.');
  }
  const data = (await res.json()) as { logs?: DownloadLogItem[] };
  return Array.isArray(data.logs) ? data.logs : [];
}

export async function syncRestoreVault(payload: {
  categories?: Array<Partial<CategoryItem>>;
  folders?: Array<Partial<FolderItem>>;
  files?: Array<Partial<FileItem>>;
  emergencyTrolleyReports?: Array<Partial<EmergencyTrolleyReportItem>>;
  temperatureMonitoringReports?: Array<Partial<TemperatureMonitoringReportItem>>;
  employeeAbsenceReports?: Array<Partial<EmployeeAbsenceReportItem>>;
  masterEmployees?: Array<Partial<MasterEmployeeItem>>;
  atkRequests?: Array<Partial<AtkRequestReportItem>>;
  masterAtkItems?: Array<Partial<MasterAtkItem>>;
  shiftSchedules?: Array<Partial<ShiftScheduleItem>>;
  recoverOrphans?: boolean;
}): Promise<{
  restoredCategories: number;
  restoredFolders: number;
  restoredFiles: number;
  restoredReports: number;
  restoredTemperatureReports: number;
  restoredAbsenceReports: number;
  restoredMasterEmployees: number;
  restoredAtkRequests: number;
  restoredMasterAtkItems: number;
  restoredShiftSchedules: number;
  categories: CategoryItem[];
  folders: FolderItem[];
  files: FileItem[];
  emergencyTrolleyReports: EmergencyTrolleyReportItem[];
  temperatureMonitoringReports: TemperatureMonitoringReportItem[];
  employeeAbsenceReports: EmployeeAbsenceReportItem[];
  masterEmployees: MasterEmployeeItem[];
  atkRequests: AtkRequestReportItem[];
  masterAtkItems: MasterAtkItem[];
  shiftSchedules: ShiftScheduleItem[];
  stockOpnamePlans?: StockOpnamePlanItem[];
  notulenLetters?: NotulenLetterItem[];
  umanPackages?: UmanPackageItem[];
  deletedFileIds?: string[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/sync-restore', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memulihkan daftar berkas.');
  }
  return data;
}

export async function createEmergencyTrolleyReport(payload: {
  id: string;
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
}): Promise<EmergencyTrolleyReportItem> {
  const headers = await getAuthHeader();
  const form = new FormData();
  form.append('id', payload.id);
  form.append('folderId', payload.folderId);
  form.append('tanggal', payload.tanggal);
  form.append('namaApoteker', payload.namaApoteker);
  form.append('depoUnit', payload.depoUnit);
  form.append('jumlahObat', String(payload.jumlahObat));
  form.append('keteranganObat', payload.keteranganObat);
  form.append('jumlahBmhp', String(payload.jumlahBmhp));
  form.append('keteranganBmhp', payload.keteranganBmhp);
  form.append('tanggalKadaluarsa', payload.tanggalKadaluarsa);
  if (payload.gambar1) form.append('gambar1', payload.gambar1);
  if (payload.gambar2) form.append('gambar2', payload.gambar2);
  if (payload.gambar3) form.append('gambar3', payload.gambar3);

  const res = await fetch('/api/vault/emergency-trolley', {
    method: 'POST',
    headers,
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menyimpan laporan troli emergensi.');
  }
  return data.report;
}

export async function updateEmergencyTrolleyReport(
  reportId: string,
  payload: Partial<
    Pick<
      EmergencyTrolleyReportItem,
      | 'tanggal'
      | 'namaApoteker'
      | 'depoUnit'
      | 'jumlahObat'
      | 'keteranganObat'
      | 'jumlahBmhp'
      | 'keteranganBmhp'
      | 'tanggalKadaluarsa'
    >
  > & {
    gambar1File?: File | null;
    gambar2File?: File | null;
    gambar3File?: File | null;
    clearGambar1?: boolean;
    clearGambar2?: boolean;
    clearGambar3?: boolean;
  }
): Promise<EmergencyTrolleyReportItem> {
  const headers = await getAuthHeader();
  const form = new FormData();
  if (payload.tanggal !== undefined) form.append('tanggal', payload.tanggal);
  if (payload.namaApoteker !== undefined) form.append('namaApoteker', payload.namaApoteker);
  if (payload.depoUnit !== undefined) form.append('depoUnit', payload.depoUnit);
  if (payload.jumlahObat !== undefined) form.append('jumlahObat', String(payload.jumlahObat));
  if (payload.keteranganObat !== undefined) form.append('keteranganObat', payload.keteranganObat);
  if (payload.jumlahBmhp !== undefined) form.append('jumlahBmhp', String(payload.jumlahBmhp));
  if (payload.keteranganBmhp !== undefined) form.append('keteranganBmhp', payload.keteranganBmhp);
  if (payload.tanggalKadaluarsa !== undefined) {
    form.append('tanggalKadaluarsa', payload.tanggalKadaluarsa);
  }
  if (payload.clearGambar1) form.append('clearGambar1', 'true');
  if (payload.clearGambar2) form.append('clearGambar2', 'true');
  if (payload.clearGambar3) form.append('clearGambar3', 'true');
  if (payload.gambar1File) form.append('gambar1', payload.gambar1File);
  if (payload.gambar2File) form.append('gambar2', payload.gambar2File);
  if (payload.gambar3File) form.append('gambar3', payload.gambar3File);

  const res = await fetch(`/api/vault/emergency-trolley/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    headers,
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui laporan troli emergensi.');
  }
  return data.report;
}

export class ImageFetchError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function fetchTrolleyImageBlobUrl(imageName: string): Promise<string> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/emergency-trolley/images/${encodeURIComponent(imageName)}`, {
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new ImageFetchError(err.error || 'Gagal memuat gambar laporan.', res.status);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

function triggerBlobDownload(blob: Blob, fallbackName: string, contentDisposition?: string | null) {
  let fileName = fallbackName;
  if (contentDisposition) {
    const match = /filename="?([^";\n]+)"?/i.exec(contentDisposition);
    if (match?.[1]) fileName = match[1];
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function downloadEmergencyTrolleyExcelAll(
  folderId: string,
  searchQuery?: string
): Promise<void> {
  const headers = await getAuthHeader();
  const params = new URLSearchParams({ folderId });
  if (searchQuery?.trim()) {
    params.set('q', searchQuery.trim());
  }
  const res = await fetch(`/api/vault/emergency-trolley/export/excel?${params.toString()}`, {
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh Excel laporan.');
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    `laporan-troli-emergensi-${new Date().toISOString().slice(0, 10)}.xlsx`,
    res.headers.get('Content-Disposition')
  );
}

export async function downloadEmergencyTrolleyExcelSingle(
  reportId: string,
  fallbackName = 'laporan-troli-emergensi.xlsx'
): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/emergency-trolley/${encodeURIComponent(reportId)}/export/excel`,
    { headers }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh file Excel laporan.');
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, fallbackName, res.headers.get('Content-Disposition'));
}

export async function deleteEmergencyTrolleyReport(reportId: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/emergency-trolley/${encodeURIComponent(reportId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus laporan troli emergensi.');
  }
}

export async function createTemperatureMonitoringReport(payload: {
  id: string;
  folderId: string;
  namaUnitDepo: string;
  bulan: string;
  tahun: number;
  gambar?: File | null;
  keterangan: string;
}): Promise<TemperatureMonitoringReportItem> {
  const headers = await getAuthHeader();
  const form = new FormData();
  form.append('id', payload.id);
  form.append('folderId', payload.folderId);
  form.append('namaUnitDepo', payload.namaUnitDepo);
  form.append('bulan', payload.bulan);
  form.append('tahun', String(payload.tahun));
  form.append('keterangan', payload.keterangan);
  if (payload.gambar) form.append('gambar', payload.gambar);

  const res = await fetch('/api/vault/temperature-monitoring', {
    method: 'POST',
    headers,
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menyimpan laporan monitoring suhu.');
  }
  return data.report;
}

export async function updateTemperatureMonitoringReport(
  reportId: string,
  payload: Partial<
    Pick<
      TemperatureMonitoringReportItem,
      'namaUnitDepo' | 'bulan' | 'tahun' | 'keterangan'
    >
  > & {
    gambarFile?: File | null;
    clearGambar?: boolean;
  }
): Promise<TemperatureMonitoringReportItem> {
  const headers = await getAuthHeader();
  const form = new FormData();
  if (payload.namaUnitDepo !== undefined) form.append('namaUnitDepo', payload.namaUnitDepo);
  if (payload.bulan !== undefined) form.append('bulan', payload.bulan);
  if (payload.tahun !== undefined) form.append('tahun', String(payload.tahun));
  if (payload.keterangan !== undefined) form.append('keterangan', payload.keterangan);
  if (payload.clearGambar) form.append('clearGambar', 'true');
  if (payload.gambarFile) form.append('gambar', payload.gambarFile);

  const res = await fetch(
    `/api/vault/temperature-monitoring/${encodeURIComponent(reportId)}`,
    {
      method: 'PATCH',
      headers,
      body: form,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui laporan monitoring suhu.');
  }
  return data.report;
}

export async function fetchTemperatureImageBlobUrl(imageName: string): Promise<string> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/temperature-monitoring/images/${encodeURIComponent(imageName)}`,
    { headers }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new ImageFetchError(err.error || 'Gagal memuat gambar laporan suhu.', res.status);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function downloadTemperatureMonitoringExcel(
  folderId: string,
  searchQuery?: string
): Promise<void> {
  const headers = await getAuthHeader();
  const params = new URLSearchParams({ folderId });
  if (searchQuery?.trim()) {
    params.set('q', searchQuery.trim());
  }
  const res = await fetch(
    `/api/vault/temperature-monitoring/export/excel?${params.toString()}`,
    { headers }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh Excel laporan monitoring suhu.');
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    `laporan-monitoring-suhu-${new Date().toISOString().slice(0, 10)}.xlsx`,
    res.headers.get('Content-Disposition')
  );
}

export async function deleteTemperatureMonitoringReport(reportId: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/temperature-monitoring/${encodeURIComponent(reportId)}`,
    {
      method: 'DELETE',
      headers,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus laporan monitoring suhu.');
  }
}

export async function createEmployeeAbsenceReport(
  payload: EmployeeAbsenceSlotsPayload & { id: string; allPresent?: boolean }
): Promise<{
  report: EmployeeAbsenceReportItem;
  syncedShiftSchedules: ShiftScheduleItem[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/employee-absence', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menyimpan form ketidakhadiran pegawai.');
  }
  return {
    report: data.report as EmployeeAbsenceReportItem,
    syncedShiftSchedules: Array.isArray(data.syncedShiftSchedules)
      ? (data.syncedShiftSchedules as ShiftScheduleItem[])
      : [],
  };
}

export async function updateEmployeeAbsenceReport(
  reportId: string,
  payload: EmployeeAbsenceSlotsPayload & { allPresent?: boolean }
): Promise<{
  report: EmployeeAbsenceReportItem;
  syncedShiftSchedules: ShiftScheduleItem[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/employee-absence/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui data ketidakhadiran pegawai.');
  }
  return {
    report: data.report as EmployeeAbsenceReportItem,
    syncedShiftSchedules: Array.isArray(data.syncedShiftSchedules)
      ? (data.syncedShiftSchedules as ShiftScheduleItem[])
      : [],
  };
}

export async function deleteEmployeeAbsenceReport(
  reportId: string
): Promise<ShiftScheduleItem[]> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/employee-absence/${encodeURIComponent(reportId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus data ketidakhadiran pegawai.');
  }
  return Array.isArray(data.syncedShiftSchedules)
    ? (data.syncedShiftSchedules as ShiftScheduleItem[])
    : [];
}

export async function downloadEmployeeAbsenceExcelAll(
  searchQuery?: string,
  period?: string
): Promise<void> {
  const headers = await getAuthHeader();
  const params = new URLSearchParams();
  const trimmedPeriod = period?.trim() || '';
  const yearMatch = /^(?:YEAR:)?(\d{4})$/.exec(trimmedPeriod);
  if (/^\d{4}-\d{2}$/.test(trimmedPeriod)) {
    params.set('month', trimmedPeriod);
  } else if (yearMatch) {
    params.set('year', yearMatch[1]);
  }
  if (searchQuery?.trim()) {
    params.set('q', searchQuery.trim());
  }
  const qs = params.toString();
  const res = await fetch(
    `/api/vault/employee-absence/export/excel${qs ? `?${qs}` : ''}`,
    { headers }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh Excel rekapitulasi kehadiran pegawai.');
  }
  const blob = await res.blob();
  const fallbackName = /^\d{4}-\d{2}$/.test(trimmedPeriod)
    ? `rekap-kehadiran-pegawai-${trimmedPeriod}.xlsx`
    : yearMatch
    ? `rekap-kehadiran-pegawai-tahunan-${yearMatch[1]}-jan-des.xlsx`
    : `rekap-kehadiran-pegawai-${new Date().toISOString().slice(0, 10)}.xlsx`;
  triggerBlobDownload(
    blob,
    fallbackName,
    res.headers.get('Content-Disposition')
  );
}

export async function downloadEmployeeAbsenceExcelSingle(
  reportId: string,
  fallbackName = 'ketidakhadiran-pegawai.xlsx'
): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/employee-absence/${encodeURIComponent(reportId)}/export/excel`,
    { headers }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh file Excel ketidakhadiran pegawai.');
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, fallbackName, res.headers.get('Content-Disposition'));
}

export async function downloadEmployeeAbsencePdfAll(
  searchQuery?: string,
  period?: string
): Promise<void> {
  const headers = await getAuthHeader();
  const params = new URLSearchParams();
  const trimmedPeriod = period?.trim() || '';
  const yearMatch = /^(?:YEAR:)?(\d{4})$/.exec(trimmedPeriod);
  if (/^\d{4}-\d{2}$/.test(trimmedPeriod)) {
    params.set('month', trimmedPeriod);
  } else if (yearMatch) {
    params.set('year', yearMatch[1]);
  }
  if (searchQuery?.trim()) {
    params.set('q', searchQuery.trim());
  }
  const qs = params.toString();
  const res = await fetch(
    `/api/vault/employee-absence/export/pdf${qs ? `?${qs}` : ''}`,
    { headers }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh PDF rekapitulasi kehadiran pegawai.');
  }
  const blob = await res.blob();
  const fallbackName = /^\d{4}-\d{2}$/.test(trimmedPeriod)
    ? `rekap-kehadiran-pegawai-${trimmedPeriod}.pdf`
    : yearMatch
    ? `rekap-kehadiran-pegawai-tahunan-${yearMatch[1]}-jan-des.pdf`
    : `rekap-kehadiran-pegawai-${new Date().toISOString().slice(0, 10)}.pdf`;
  triggerBlobDownload(
    blob,
    fallbackName,
    res.headers.get('Content-Disposition')
  );
}

export async function downloadEmployeeAbsencePdfSingle(
  reportId: string,
  fallbackName = 'kehadiran-pegawai.pdf'
): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/employee-absence/${encodeURIComponent(reportId)}/export/pdf`,
    { headers }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh file PDF ketidakhadiran pegawai.');
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, fallbackName, res.headers.get('Content-Disposition'));
}

export async function downloadEmployeeAbsenceRankingPdf(options?: {
  searchQuery?: string;
  period?: string;
  limitMode?: 'top10' | 'all';
}): Promise<void> {
  const headers = await getAuthHeader();
  const params = new URLSearchParams();
  const trimmedPeriod = options?.period?.trim() || '';
  const yearMatch = /^(?:YEAR:)?(\d{4})$/.exec(trimmedPeriod);
  if (/^\d{4}-\d{2}$/.test(trimmedPeriod)) {
    params.set('month', trimmedPeriod);
  } else if (yearMatch) {
    params.set('year', yearMatch[1]);
  }
  if (options?.searchQuery?.trim()) {
    params.set('q', options.searchQuery.trim());
  }
  if (options?.limitMode === 'all' || options?.limitMode === 'top10') {
    params.set('limit', options.limitMode);
  }
  const qs = params.toString();
  const res = await fetch(
    `/api/vault/employee-absence/ranking/export/pdf${qs ? `?${qs}` : ''}`,
    { headers }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh PDF peringkat terbanyak.');
  }
  const blob = await res.blob();
  const fallbackName = /^\d{4}-\d{2}$/.test(trimmedPeriod)
    ? `peringkat-terbanyak-sakit-cuti-cap-${trimmedPeriod}.pdf`
    : yearMatch
    ? `peringkat-terbanyak-sakit-cuti-cap-${yearMatch[1]}.pdf`
    : `peringkat-terbanyak-sakit-cuti-cap-${new Date().toISOString().slice(0, 10)}.pdf`;
  triggerBlobDownload(
    blob,
    fallbackName,
    res.headers.get('Content-Disposition')
  );
}

export async function createMasterEmployee(payload: {
  id: string;
  name: string;
  workSchedule?: 'ALL' | 'MON_FRI';
}): Promise<MasterEmployeeItem> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/master-employees', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menambahkan nama pegawai ke master data.');
  }
  return data.masterEmployee;
}

export async function updateMasterEmployee(
  masterId: string,
  payload: { workSchedule: 'ALL' | 'MON_FRI' }
): Promise<MasterEmployeeItem> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/master-employees/${encodeURIComponent(masterId)}`, {
    method: 'PATCH',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui jadwal kerja pegawai.');
  }
  return data.masterEmployee;
}

export async function deleteMasterEmployee(masterId: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/master-employees/${encodeURIComponent(masterId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus nama pegawai dari master data.');
  }
}

export async function seedDefaultMasterEmployees(): Promise<{
  addedCount: number;
  masterEmployees: MasterEmployeeItem[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/master-employees/seed-defaults', {
    method: 'POST',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memulihkan master data pegawai.');
  }
  return data;
}

export async function createVaultCategory(payload: {
  id: string;
  name: string;
}): Promise<CategoryItem> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/categories', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menambahkan kategori.');
  }
  return data.category;
}

export async function updateVaultCategory(
  categoryId: string,
  payload: { name: string }
): Promise<{ category: CategoryItem; oldName: string }> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/categories/${encodeURIComponent(categoryId)}`, {
    method: 'PATCH',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mengubah kategori.');
  }
  return data;
}

export async function deleteVaultCategory(categoryId: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/categories/${encodeURIComponent(categoryId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus kategori.');
  }
}

export async function createVaultFolder(payload: {
  id: string;
  name: string;
  department: string;
  description: string;
  parentId?: string;
}): Promise<FolderItem> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/folders', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal membuat folder.');
  }
  return data.folder;
}

export async function updateVaultFolder(
  folderId: string,
  payload: Partial<Pick<FolderItem, 'name' | 'department' | 'description' | 'parentId'>>
): Promise<FolderItem> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/folders/${encodeURIComponent(folderId)}`, {
    method: 'PATCH',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui folder.');
  }
  return data.folder;
}

export async function deleteVaultFolder(folderId: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/folders/${encodeURIComponent(folderId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus folder.');
  }
}

export async function uploadVaultFile(payload: {
  id: string;
  file: File;
  name: string;
  folderId: string;
  department: string;
  description: string;
  masterEmployeeId?: string;
}): Promise<FileItem> {
  const headers = await getAuthHeader();
  const form = new FormData();
  form.append('id', payload.id);
  form.append('name', payload.name);
  form.append('folderId', payload.folderId);
  form.append('department', payload.department);
  form.append('description', payload.description);
  if (payload.masterEmployeeId && payload.masterEmployeeId.trim()) {
    form.append('masterEmployeeId', payload.masterEmployeeId.trim());
  }
  form.append('file', payload.file);

  const res = await fetch('/api/vault/files/upload', {
    method: 'POST',
    headers,
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mengunggah berkas.');
  }
  return data.file;
}

export async function updateVaultFile(
  fileId: string,
  payload: Partial<
    Pick<
      FileItem,
      'name' | 'folderId' | 'department' | 'description' | 'status' | 'masterEmployeeId'
    >
  >
): Promise<FileItem> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/files/${encodeURIComponent(fileId)}`, {
    method: 'PATCH',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui berkas.');
  }
  return data.file;
}

export async function replaceVaultFile(fileId: string, file: File): Promise<FileItem> {
  const headers = await getAuthHeader();
  const form = new FormData();
  form.append('file', file);

  const res = await fetch(`/api/vault/files/${encodeURIComponent(fileId)}/replace`, {
    method: 'POST',
    headers,
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mengunggah ulang berkas fisik.');
  }
  return data.file;
}

export async function deleteVaultFile(fileId: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus berkas.');
  }
}

export async function deleteFolderFiles(
  folderId: string,
  includeSubfolders = true
): Promise<{
  deletedCount: number;
  deletedIds: string[];
  deletedFileIds: string[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/folders/${encodeURIComponent(folderId)}/files?includeSubfolders=${includeSubfolders ? 'true' : 'false'}`,
    {
      method: 'DELETE',
      headers,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus semua berkas di folder ini.');
  }
  return data;
}

export async function ackDeletedFiles(fileIds: string[]): Promise<{
  deletedFileIds: string[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/ack-deleted-files', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fileIds }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menyinkronkan penghapusan berkas.');
  }
  return data;
}

export async function downloadVaultFile(file: FileItem): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/files/${encodeURIComponent(file.id)}/download`, {
    headers,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Gagal mengunduh berkas.');
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.originalName || file.name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function createAtkRequestReport(
  payload: AtkRequestSlotsPayload & { id: string }
): Promise<{ report: AtkRequestReportItem; masterAtkItems?: MasterAtkItem[] }> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/atk-requests', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menyimpan formulir permintaan barang.');
  }
  return { report: data.report, masterAtkItems: data.masterAtkItems };
}

export async function updateAtkRequestReport(
  reportId: string,
  payload: Omit<AtkRequestSlotsPayload, 'folderId'>
): Promise<{ report: AtkRequestReportItem; masterAtkItems?: MasterAtkItem[] }> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/atk-requests/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui formulir permintaan barang.');
  }
  return { report: data.report, masterAtkItems: data.masterAtkItems };
}

export async function deleteAtkRequestReport(
  reportId: string
): Promise<{ masterAtkItems?: MasterAtkItem[] }> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/atk-requests/${encodeURIComponent(reportId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus data permintaan barang.');
  }
  return { masterAtkItems: data.masterAtkItems };
}

export async function downloadAtkRequestsExcelAll(
  folderId: string,
  searchQuery?: string,
  monthYm?: string
): Promise<void> {
  const headers = await getAuthHeader();
  const params = new URLSearchParams();
  if (folderId) params.set('folderId', folderId);
  if (monthYm && /^\d{4}-\d{2}$/.test(monthYm.trim())) {
    params.set('month', monthYm.trim());
  }
  if (searchQuery?.trim()) {
    params.set('q', searchQuery.trim());
  }
  const res = await fetch(`/api/vault/atk-requests/export/excel?${params.toString()}`, {
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh Excel permintaan barang.');
  }
  const blob = await res.blob();
  const fallbackName =
    monthYm && /^\d{4}-\d{2}$/.test(monthYm.trim())
      ? `permintaan-atk-${monthYm.trim()}.xlsx`
      : `permintaan-atk-${new Date().toISOString().slice(0, 10)}.xlsx`;
  triggerBlobDownload(blob, fallbackName, res.headers.get('Content-Disposition'));
}

export async function downloadAtkRequestExcelSingle(
  reportId: string,
  fallbackName = 'permintaan-barang.xlsx'
): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/atk-requests/${encodeURIComponent(reportId)}/export/excel`,
    { headers }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh Excel permintaan barang.');
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, fallbackName, res.headers.get('Content-Disposition'));
}

export async function createMasterAtkItem(payload: {
  id: string;
  name: string;
  defaultUnit?: '' | 'PAK' | 'PCS' | 'ROLL' | 'RIM';
  note?: string;
  stockQty?: number;
}): Promise<MasterAtkItem> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/master-atk-items', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menambahkan barang ke master data ATK.');
  }
  return data.masterAtkItem;
}

export async function updateMasterAtkItem(
  masterAtkId: string,
  payload: {
    name: string;
    defaultUnit?: '' | 'PAK' | 'PCS' | 'ROLL' | 'RIM';
    note?: string;
    stockQty?: number;
  }
): Promise<MasterAtkItem> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/master-atk-items/${encodeURIComponent(masterAtkId)}`, {
    method: 'PATCH',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui barang master data ATK.');
  }
  return data.masterAtkItem;
}

export async function deleteMasterAtkItem(masterAtkId: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/master-atk-items/${encodeURIComponent(masterAtkId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus barang dari master data ATK.');
  }
}

export async function createShiftScheduleRow(payload: {
  id: string;
  monthYm: string;
  depoUnit: string;
  employeeName: string;
  order?: number;
  days: ShiftCodeCell[];
}): Promise<ShiftScheduleItem> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/shift-schedules', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menambahkan pegawai ke jadwal jaga shift.');
  }
  return data.shiftSchedule;
}

export async function updateShiftScheduleRow(
  scheduleId: string,
  payload: Partial<Pick<ShiftScheduleItem, 'depoUnit' | 'employeeName' | 'order' | 'days'>>
): Promise<ShiftScheduleItem> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/shift-schedules/${encodeURIComponent(scheduleId)}`, {
    method: 'PATCH',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui jadwal jaga shift.');
  }
  return data.shiftSchedule;
}

export async function deleteShiftScheduleRow(scheduleId: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/shift-schedules/${encodeURIComponent(scheduleId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus baris jadwal jaga shift.');
  }
}

export async function cloneShiftScheduleMonth(payload: {
  sourceMonthYm: string;
  targetMonthYm: string;
}): Promise<ShiftScheduleItem[]> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/shift-schedules/clone-month', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal membuat jadwal jaga bulan baru.');
  }
  return Array.isArray(data.shiftSchedules) ? data.shiftSchedules : [];
}

export async function seedNovember2026Shifts(
  replace = false
): Promise<{ addedCount: number; shiftSchedules: ShiftScheduleItem[] }> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/shift-schedules/seed-november-2026', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ replace }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memulihkan jadwal jaga November 2026.');
  }
  return {
    addedCount: Number(data.addedCount || 0),
    shiftSchedules: Array.isArray(data.shiftSchedules) ? data.shiftSchedules : [],
  };
}

export async function downloadShiftScheduleExcel(
  monthYm: string,
  depoUnit?: string
): Promise<void> {
  const headers = await getAuthHeader();
  const params = new URLSearchParams({ month: monthYm });
  if (depoUnit && depoUnit !== 'ALL') {
    params.set('depo', depoUnit);
  }
  const res = await fetch(`/api/vault/shift-schedules/export/excel?${params.toString()}`, {
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh Excel jadwal jaga shift.');
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    `jadwal-jaga-shift-${monthYm}.xlsx`,
    res.headers.get('Content-Disposition')
  );
}

export async function createStockOpnamePlan(payload: {
  id?: string;
  title?: string;
  periodLabel: string;
  quarter?: StockOpnameQuarter;
  year?: number;
  templateId?: StockOpnameTemplateKey;
  colorConfig?: StockOpnameColorConfig;
  footerLabel?: string;
  headRoleLabel?: string;
  headName?: string;
  sourcePlanId?: string;
  units?: StockOpnameUnit[];
  notesTitle?: string;
  notes?: string[];
  notesColumnIndex?: 1 | 2 | 3 | 4 | 5;
  headPos?: StockOpnamePlanItem['headPos'];
  notesPos?: StockOpnamePlanItem['notesPos'];
}): Promise<StockOpnamePlanItem> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/stock-opname', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal membuat susunan Stock Opname baru.');
  }
  return data.stockOpnamePlan;
}

export async function updateStockOpnamePlan(
  planId: string,
  payload: Partial<
    Pick<
      StockOpnamePlanItem,
      | 'title'
      | 'periodLabel'
      | 'quarter'
      | 'year'
      | 'templateId'
      | 'colorConfig'
      | 'footerLabel'
      | 'headRoleLabel'
      | 'headName'
      | 'units'
      | 'notesTitle'
      | 'notes'
      | 'notesColumnIndex'
    >
  > & {
    headPos?: StockOpnamePlanItem['headPos'] | null;
    notesPos?: StockOpnamePlanItem['notesPos'] | null;
  }
): Promise<StockOpnamePlanItem> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/stock-opname/${encodeURIComponent(planId)}`, {
    method: 'PATCH',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui data Stock Opname.');
  }
  return data.stockOpnamePlan;
}

export async function deleteStockOpnamePlan(planId: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/stock-opname/${encodeURIComponent(planId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus periode Stock Opname.');
  }
}

export async function seedDefaultStockOpnamePlan(
  replace = false
): Promise<{ stockOpnamePlan: StockOpnamePlanItem; replaced: boolean }> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/stock-opname/seed-default', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ replace }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memulihkan template Stock Opname Maret 2025.');
  }
  return {
    stockOpnamePlan: data.stockOpnamePlan,
    replaced: Boolean(data.replaced),
  };
}

export async function downloadStockOpnamePdf(
  planId: string,
  fallbackSlug = 'periode'
): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/stock-opname/${encodeURIComponent(planId)}/export/pdf`, {
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh PDF Stock Opname.');
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    `stock-opname-${fallbackSlug}.pdf`,
    res.headers.get('Content-Disposition')
  );
}

export async function downloadStockOpnameExcel(
  planId: string,
  fallbackSlug = 'periode'
): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/stock-opname/${encodeURIComponent(planId)}/export/excel`, {
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh Excel Stock Opname.');
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    `stock-opname-${fallbackSlug}.xlsx`,
    res.headers.get('Content-Disposition')
  );
}

export async function downloadStockOpnameQuarterlyExcel(
  quarter: StockOpnameQuarter | 'ALL',
  year?: number | 'ALL'
): Promise<void> {
  const headers = await getAuthHeader();
  const qs = new URLSearchParams();
  qs.set('quarter', quarter);
  if (year && year !== 'ALL') {
    qs.set('year', String(year));
  }
  const res = await fetch(`/api/vault/stock-opname/quarterly/export/excel?${qs.toString()}`, {
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh Excel Rekap Triwulan Stock Opname.');
  }
  const blob = await res.blob();
  const suffix = `${quarter.toLowerCase()}${year && year !== 'ALL' ? `-${year}` : ''}`;
  triggerBlobDownload(
    blob,
    `rekap-stock-opname-${suffix}.xlsx`,
    res.headers.get('Content-Disposition')
  );
}

export async function createNotulenLetter(
  payload: NotulenLetterPayload
): Promise<NotulenLetterItem> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/notulen-letters', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menyimpan surat baru.');
  }
  return data.notulenLetter;
}

export async function updateNotulenLetter(
  letterId: string,
  payload: Partial<NotulenLetterPayload>
): Promise<NotulenLetterItem> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/notulen-letters/${encodeURIComponent(letterId)}`, {
    method: 'PATCH',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui surat.');
  }
  return data.notulenLetter;
}

export async function deleteNotulenLetter(letterId: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/notulen-letters/${encodeURIComponent(letterId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus surat.');
  }
}

export async function downloadNotulenLetterPdf(
  letterId: string,
  fallbackSlug = 'surat-notulen'
): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/notulen-letters/${encodeURIComponent(letterId)}/export/pdf`,
    { headers }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh PDF surat.');
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    `${fallbackSlug}.pdf`,
    res.headers.get('Content-Disposition')
  );
}

export async function createSuratRegister(
  payload: SuratRegisterPayload & { file?: File | null }
): Promise<SuratRegisterItem> {
  const headers = await getAuthHeader();
  let res: Response;
  if (payload.file) {
    const form = new FormData();
    form.append('file', payload.file);
    form.append('folderType', payload.folderType);
    form.append('tanggalSurat', payload.tanggalSurat);
    form.append('noSurat', payload.noSurat);
    form.append('judulSurat', payload.judulSurat);
    form.append('lampiran', payload.lampiran);
    form.append('keterangan', payload.keterangan);
    if (payload.linkedLetterId) form.append('linkedLetterId', payload.linkedLetterId);
    res = await fetch('/api/vault/surat-registers', {
      method: 'POST',
      headers,
      body: form,
    });
  } else {
    const { file: _ignored, ...jsonPayload } = payload;
    res = await fetch('/api/vault/surat-registers', {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(jsonPayload),
    });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menyimpan catatan surat.');
  }
  return data.suratRegister;
}

export async function updateSuratRegister(
  entryId: string,
  payload: Partial<SuratRegisterPayload> & {
    file?: File | null;
    clearAttachment?: boolean;
  }
): Promise<SuratRegisterItem> {
  const headers = await getAuthHeader();
  let res: Response;
  if (payload.file) {
    const form = new FormData();
    form.append('file', payload.file);
    if (payload.folderType !== undefined) form.append('folderType', payload.folderType);
    if (payload.tanggalSurat !== undefined) form.append('tanggalSurat', payload.tanggalSurat);
    if (payload.noSurat !== undefined) form.append('noSurat', payload.noSurat);
    if (payload.judulSurat !== undefined) form.append('judulSurat', payload.judulSurat);
    if (payload.lampiran !== undefined) form.append('lampiran', payload.lampiran);
    if (payload.keterangan !== undefined) form.append('keterangan', payload.keterangan);
    if (payload.linkedLetterId !== undefined) form.append('linkedLetterId', payload.linkedLetterId);
    res = await fetch(`/api/vault/surat-registers/${encodeURIComponent(entryId)}`, {
      method: 'PATCH',
      headers,
      body: form,
    });
  } else {
    const { file: _ignored, ...jsonPayload } = payload;
    res = await fetch(`/api/vault/surat-registers/${encodeURIComponent(entryId)}`, {
      method: 'PATCH',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(jsonPayload),
    });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui catatan surat.');
  }
  return data.suratRegister;
}

export async function deleteSuratRegister(entryId: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/surat-registers/${encodeURIComponent(entryId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus catatan surat.');
  }
}

export async function fetchSuratAttachmentBlobUrl(fileName: string): Promise<string> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/surat-files/${encodeURIComponent(fileName)}`, {
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal memuat lampiran surat.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function downloadSuratAttachmentFile(
  fileName: string,
  fallbackName?: string
): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/surat-files/${encodeURIComponent(fileName)}?download=1`,
    { headers }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh lampiran surat.');
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    fallbackName || fileName,
    res.headers.get('Content-Disposition')
  );
}

export async function downloadSuratRegisterExcel(
  folderType: SuratFolderType,
  year = 'ALL'
): Promise<void> {
  const headers = await getAuthHeader();
  const qs = new URLSearchParams({ folderType });
  if (year && year !== 'ALL') qs.set('year', year);
  const res = await fetch(`/api/vault/surat-registers/export/excel?${qs.toString()}`, {
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh Excel folder surat.');
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    `folder-surat-${folderType}${year && year !== 'ALL' ? `-${year}` : ''}.xlsx`,
    res.headers.get('Content-Disposition')
  );
}

export async function downloadSuratRegisterPdf(
  folderType: SuratFolderType,
  year = 'ALL'
): Promise<void> {
  const headers = await getAuthHeader();
  const qs = new URLSearchParams({ folderType });
  if (year && year !== 'ALL') qs.set('year', year);
  const res = await fetch(`/api/vault/surat-registers/export/pdf?${qs.toString()}`, {
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh PDF folder surat.');
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    `folder-surat-${folderType}${year && year !== 'ALL' ? `-${year}` : ''}.pdf`,
    res.headers.get('Content-Disposition')
  );
}

export async function createUmanPackage(
  payload: UmanPackagePayload
): Promise<UmanPackageItem> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/uman-packages', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal membuat paket UMAN.');
  }
  return data.umanPackage;
}

export async function updateUmanPackage(
  packageId: string,
  payload: Partial<UmanPackagePayload>
): Promise<UmanPackageItem> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/uman-packages/${encodeURIComponent(packageId)}`, {
    method: 'PATCH',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui paket UMAN.');
  }
  return data.umanPackage;
}

export async function deleteUmanPackage(packageId: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/uman-packages/${encodeURIComponent(packageId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus paket UMAN.');
  }
}

export async function uploadUmanPhotos(
  packageId: string,
  files: File[],
  captions: string[] = []
): Promise<UmanPackageItem> {
  const headers = await getAuthHeader();
  const form = new FormData();
  files.forEach((f) => form.append('photos', f));
  if (captions.length > 0) {
    form.append('captions', JSON.stringify(captions));
  }
  const res = await fetch(
    `/api/vault/uman-packages/${encodeURIComponent(packageId)}/photos`,
    {
      method: 'POST',
      headers,
      body: form,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mengunggah foto dokumentasi.');
  }
  return data.umanPackage;
}

export async function deleteUmanPhoto(
  packageId: string,
  photoId: string
): Promise<UmanPackageItem> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/uman-packages/${encodeURIComponent(packageId)}/photos/${encodeURIComponent(photoId)}`,
    {
      method: 'DELETE',
      headers,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus foto dokumentasi.');
  }
  return data.umanPackage;
}

export async function uploadUmanMaterial(
  packageId: string,
  payload: {
    file?: File | null;
    title: string;
    externalUrl?: string;
    notes?: string;
  }
): Promise<UmanPackageItem> {
  const headers = await getAuthHeader();
  let res: Response;
  if (payload.file) {
    const form = new FormData();
    form.append('file', payload.file);
    form.append('title', payload.title);
    if (payload.externalUrl) form.append('externalUrl', payload.externalUrl);
    if (payload.notes) form.append('notes', payload.notes);
    res = await fetch(
      `/api/vault/uman-packages/${encodeURIComponent(packageId)}/materials`,
      {
        method: 'POST',
        headers,
        body: form,
      }
    );
  } else {
    res = await fetch(
      `/api/vault/uman-packages/${encodeURIComponent(packageId)}/materials`,
      {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: payload.title,
          externalUrl: payload.externalUrl || '',
          notes: payload.notes || '',
        }),
      }
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menambahkan materi rapat.');
  }
  return data.umanPackage;
}

export async function deleteUmanMaterial(
  packageId: string,
  materialId: string
): Promise<UmanPackageItem> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/uman-packages/${encodeURIComponent(packageId)}/materials/${encodeURIComponent(materialId)}`,
    {
      method: 'DELETE',
      headers,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus materi rapat.');
  }
  return data.umanPackage;
}

export async function uploadUmanUndanganFile(
  packageId: string,
  file: File
): Promise<UmanPackageItem> {
  const headers = await getAuthHeader();
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(
    `/api/vault/uman-packages/${encodeURIComponent(packageId)}/undangan-file`,
    {
      method: 'POST',
      headers,
      body: form,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mengunggah file surat undangan.');
  }
  return data.umanPackage;
}

export async function deleteUmanUndanganFile(packageId: string): Promise<UmanPackageItem> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/uman-packages/${encodeURIComponent(packageId)}/undangan-file`,
    {
      method: 'DELETE',
      headers,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus file surat undangan.');
  }
  return data.umanPackage;
}

export async function fetchUmanFileObjectUrl(fileName: string): Promise<string> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/uman-files/${encodeURIComponent(fileName)}`, { headers });
  if (!res.ok) {
    throw new Error('Gagal memuat berkas UMAN.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function downloadUmanFile(
  fileName: string,
  downloadName: string
): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/uman-files/${encodeURIComponent(fileName)}?download=1`, {
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh berkas UMAN.');
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, downloadName || fileName, res.headers.get('Content-Disposition'));
}

export async function parseUmanAttendanceFile(file: File): Promise<{
  attendanceTitle?: string;
  attendanceSubtitle?: string;
  attendanceHariTanggal?: string;
  attendanceWaktu?: string;
  attendanceTempat?: string;
  attendanceAcara?: string;
  attendancePimpinan?: string;
  attendanceSignerLocationDate?: string;
  attendanceSignerRole?: string;
  attendanceSignerName?: string;
  attendanceRows: UmanPackageItem['attendanceRows'];
}> {
  const headers = await getAuthHeader();
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/vault/uman-packages/parse-attendance', {
    method: 'POST',
    headers,
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mengunggah dan mengonversi daftar hadir.');
  }
  return data.parsed;
}

export async function downloadUmanPackagePdf(
  packageId: string,
  fallbackSlug = 'uman-rapat'
): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/uman-packages/${encodeURIComponent(packageId)}/export/pdf`,
    { headers }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengunduh PDF gabungan UMAN.');
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    `UMAN_${fallbackSlug}.pdf`,
    res.headers.get('Content-Disposition')
  );
}

export async function fetchVaultEmployees(): Promise<{
  employees: EmployeeRecord[];
  accessRequests: AccessRequestRecord[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/employees', { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memuat daftar pegawai dan antrean akses.');
  }
  return {
    employees: Array.isArray(data.employees) ? data.employees : [],
    accessRequests: Array.isArray(data.accessRequests) ? data.accessRequests : [],
  };
}

export async function upsertVaultEmployee(payload: {
  email: string;
  fullName: string;
  department: string;
  role: EmployeeRole;
}): Promise<{
  employee: EmployeeRecord;
  employees: EmployeeRecord[];
  accessRequests: AccessRequestRecord[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/employees', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menyimpan data pegawai.');
  }
  return data;
}

export async function bulkUpsertVaultEmployees(
  entries: Array<{
    email: string;
    fullName: string;
    department: string;
    role: EmployeeRole;
  }>
): Promise<{
  count: number;
  employees: EmployeeRecord[];
  accessRequests: AccessRequestRecord[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/employees/bulk', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ entries }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menambahkan email pegawai secara massal.');
  }
  return data;
}

export async function updateVaultEmployee(
  employeeId: string,
  payload: { status?: EmployeeStatus; role?: EmployeeRole }
): Promise<{
  employee: EmployeeRecord;
  employees: EmployeeRecord[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/employees/${encodeURIComponent(employeeId)}`, {
    method: 'PATCH',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memperbarui akses pegawai.');
  }
  return data;
}

export async function deleteVaultEmployee(employeeId: string): Promise<EmployeeRecord[]> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/employees/${encodeURIComponent(employeeId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus pegawai.');
  }
  return Array.isArray(data.employees) ? data.employees : [];
}

export async function submitMyVaultAccessRequest(payload: {
  fullName: string;
  department: string;
  note: string;
}): Promise<AccessRequestRecord> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/access-requests/mine', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menyimpan permintaan akses.');
  }
  return data.accessRequest as AccessRequestRecord;
}

export async function approveVaultAccessRequest(
  requestId: string,
  role: EmployeeRole
): Promise<{
  accessRequest: AccessRequestRecord;
  employee: EmployeeRecord;
  employees: EmployeeRecord[];
  accessRequests: AccessRequestRecord[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/access-requests/${encodeURIComponent(requestId)}/approve`,
    {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ role }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menyetujui permintaan akses.');
  }
  return data;
}

export async function rejectVaultAccessRequest(requestId: string): Promise<{
  accessRequest: AccessRequestRecord;
  accessRequests: AccessRequestRecord[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/access-requests/${encodeURIComponent(requestId)}/reject`,
    {
      method: 'POST',
      headers,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menolak permintaan akses.');
  }
  return data;
}

export async function deleteVaultAccessRequest(
  requestId: string
): Promise<AccessRequestRecord[]> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/vault/access-requests/${encodeURIComponent(requestId)}`,
    {
      method: 'DELETE',
      headers,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus antrean permintaan akses.');
  }
  return Array.isArray(data.accessRequests) ? data.accessRequests : [];
}

export async function syncArchiveSchedulesAndAttendance(): Promise<{
  folders: FolderItem[];
  files: FileItem[];
  syncedShiftMonths: string[];
  syncedAbsenceMonths: string[];
}> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/vault/archives/sync-schedules-attendance', {
    method: 'POST',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menyinkronkan arsip jadwal & kehadiran.');
  }
  return data;
}

export interface PreviewCellData {
  colIndex: number;
  value: string;
  colSpan?: number;
  rowSpan?: number;
  bg?: string;
  fg?: string;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
}

export interface PreviewSheetData {
  name: string;
  totalRows: number;
  totalCols: number;
  colWidths?: number[];
  rows: Array<{
    rowIndex: number;
    cells: PreviewCellData[];
  }>;
}

export type FilePreviewResponse =
  | {
      kind: 'excel';
      fileId: string;
      fileName: string;
      originalName: string;
      mimeType: string;
      sheets: PreviewSheetData[];
    }
  | {
      kind: 'pdf' | 'image' | 'unsupported';
      fileId: string;
      fileName: string;
      originalName: string;
      mimeType: string;
    }
  | {
      kind: 'text';
      fileId: string;
      fileName: string;
      originalName: string;
      mimeType: string;
      content: string;
    };

export async function fetchVaultFilePreview(fileId: string): Promise<FilePreviewResponse> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/files/${encodeURIComponent(fileId)}/preview`, {
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memuat pratinjau dokumen.');
  }
  return data as FilePreviewResponse;
}

export async function fetchVaultFilePreviewBlobUrl(fileId: string): Promise<string> {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/vault/files/${encodeURIComponent(fileId)}/preview-raw`, {
    headers,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Gagal memuat file pratinjau.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const value = bytes / Math.pow(k, i);
  return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${sizes[i]}`;
}

export function formatDateId(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
