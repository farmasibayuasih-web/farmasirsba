export type EmployeeRole = 'admin' | 'staff';
export type EmployeeStatus = 'active' | 'suspended';
export type AccessRequestStatus = 'pending' | 'approved' | 'rejected';

export interface EmployeeRecord {
  id: string;
  email: string;
  fullName: string;
  department: string;
  role: EmployeeRole;
  status: EmployeeStatus;
  addedByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface AccessRequestRecord {
  id: string;
  email: string;
  fullName: string;
  department: string;
  note: string;
  requesterUid: string;
  status: AccessRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveEmployeeSession {
  uid: string;
  email: string;
  fullName: string;
  department: string;
  role: EmployeeRole;
  status: EmployeeStatus;
}

export interface CategoryItem {
  id: string;
  name: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface FolderItem {
  id: string;
  name: string;
  department: string;
  description: string;
  parentId: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface FileItem {
  id: string;
  name: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  folderId: string;
  department: string;
  description: string;
  masterEmployeeId?: string;
  storageName: string;
  uploadedByUid: string;
  uploadedByName: string;
  uploadedByEmail: string;
  downloadCount: number;
  status: 'active' | 'archived';
  fileAvailableOnDisk?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AuditLogAction = 'create' | 'download' | 'update' | 'delete';

export interface DownloadLogItem {
  id: string;
  action?: AuditLogAction;
  fileId: string;
  fileName: string;
  folderId?: string;
  folderName?: string;
  detail?: string;
  userId: string;
  userName: string;
  userEmail: string;
  department: string;
  downloadedAt: string;
}

export interface EmergencyTrolleyReportItem {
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
  gambar1: string;
  gambar2: string;
  gambar3: string;
  submittedByUid: string;
  submittedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface TemperatureMonitoringReportItem {
  id: string;
  folderId: string;
  namaUnitDepo: string;
  bulan: string;
  tahun: number;
  gambar: string;
  keterangan: string;
  submittedByUid: string;
  submittedByName: string;
  createdAt: string;
  updatedAt: string;
}

export const ABSENCE_REASONS = [
  'SAKIT',
  'CUTI',
  'CUTI ALASAN PENTING',
  'TANPA KETERANGAN',
  'CUTI MELAHIRKAN',
] as const;

export type AbsenceReasonValue = (typeof ABSENCE_REASONS)[number];
export type AbsenceReasonSlotValue = '' | AbsenceReasonValue;

export interface MaternityLeavePeriod {
  employeeName: string;
  startDate: string;
  endDate: string;
  label: string;
}

export const MATERNITY_LEAVE_PERIODS: readonly MaternityLeavePeriod[] = [
  {
    employeeName: 'Kin Kin Kinasih, A.Md.Farm',
    startDate: '2026-03-25',
    endDate: '2026-06-22',
    label: '25 Mar – 22 Jun 2026',
  },
  {
    employeeName: 'Ratnawati, A.Md. Farm.',
    startDate: '2026-05-04',
    endDate: '2026-08-04',
    label: '04 Mei – 04 Agu 2026',
  },
  {
    employeeName: 'Milla Lestariani Ridwan, S. Farm',
    startDate: '2026-06-29',
    endDate: '2026-09-29',
    label: '29 Jun – 29 Sep 2026',
  },
  {
    employeeName: 'Sekar Ayu Kusuma Wardani, Apt',
    startDate: '2026-10-21',
    endDate: '2027-01-22',
    label: '21 Okt 2026 – 22 Jan 2027',
  },
] as const;

export function getMaternityLeaveForEmployeeDate(
  employeeName: string,
  ymd: string
): MaternityLeavePeriod | null {
  const key = employeeName.trim().toLowerCase();
  const dt = ymd.trim().slice(0, 10);
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(dt)) return null;
  for (const period of MATERNITY_LEAVE_PERIODS) {
    if (
      period.employeeName.trim().toLowerCase() === key &&
      dt >= period.startDate &&
      dt <= period.endDate
    ) {
      return period;
    }
  }
  return null;
}

export function getMaternityLeavePeriodsForEmployee(
  employeeName: string
): MaternityLeavePeriod[] {
  const key = employeeName.trim().toLowerCase();
  if (!key) return [];
  return MATERNITY_LEAVE_PERIODS.filter(
    (p) => p.employeeName.trim().toLowerCase() === key
  );
}

export function getMaternityLeavesForDate(ymd: string): MaternityLeavePeriod[] {
  const dt = ymd.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dt)) return [];
  return MATERNITY_LEAVE_PERIODS.filter(
    (p) => dt >= p.startDate && dt <= p.endDate
  );
}

export interface EmployeeAbsenceReportItem {
  id: string;
  tanggal: string;
  pegawai1Nama: string;
  pegawai1Alasan: AbsenceReasonSlotValue;
  pegawai2Nama: string;
  pegawai2Alasan: AbsenceReasonSlotValue;
  pegawai3Nama: string;
  pegawai3Alasan: AbsenceReasonSlotValue;
  pegawai4Nama: string;
  pegawai4Alasan: AbsenceReasonSlotValue;
  pegawai5Nama: string;
  pegawai5Alasan: AbsenceReasonSlotValue;
  pegawai6Nama: string;
  pegawai6Alasan: AbsenceReasonSlotValue;
  pegawai7Nama: string;
  pegawai7Alasan: AbsenceReasonSlotValue;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type EmployeeAbsenceSlotsPayload = Pick<
  EmployeeAbsenceReportItem,
  | 'tanggal'
  | 'pegawai1Nama'
  | 'pegawai1Alasan'
  | 'pegawai2Nama'
  | 'pegawai2Alasan'
  | 'pegawai3Nama'
  | 'pegawai3Alasan'
  | 'pegawai4Nama'
  | 'pegawai4Alasan'
  | 'pegawai5Nama'
  | 'pegawai5Alasan'
  | 'pegawai6Nama'
  | 'pegawai6Alasan'
  | 'pegawai7Nama'
  | 'pegawai7Alasan'
>;

export type WorkScheduleType = 'ALL' | 'MON_FRI';

export const ATK_UNIT_OPTIONS = ['PAK', 'PCS', 'ROLL', 'RIM'] as const;
export type AtkUnitValue = (typeof ATK_UNIT_OPTIONS)[number];
export type AtkUnitSlotValue = '' | AtkUnitValue;

export const DEPO_UNIT_FARMASI_OPTIONS = [
  'DEPO FARMASI IRK',
  'DEPO FARMASI RAWAT JALAN',
  'DEPO FARMASI DAHLIA',
  'DEPO FARMASI EDELLWEIS',
  'DEPO FARMASI IGD',
  'DEPO FARMASI OK',
  'GUDANG FARMASI',
  'RUANG ASEPTIK DISPENSING',
  'INSTALASI FARMASI',
] as const;

export interface AtkRequestReportItem {
  id: string;
  folderId: string;
  tanggalPermintaan: string;
  depoUnit: string;
  item1Nama: string;
  item1Jumlah: number;
  item1Satuan: AtkUnitSlotValue;
  item2Nama: string;
  item2Jumlah: number;
  item2Satuan: AtkUnitSlotValue;
  item3Nama: string;
  item3Jumlah: number;
  item3Satuan: AtkUnitSlotValue;
  item4Nama: string;
  item4Jumlah: number;
  item4Satuan: AtkUnitSlotValue;
  item5Nama: string;
  item5Jumlah: number;
  item5Satuan: AtkUnitSlotValue;
  item6Nama: string;
  item6Jumlah: number;
  item6Satuan: AtkUnitSlotValue;
  item7Nama: string;
  item7Jumlah: number;
  item7Satuan: AtkUnitSlotValue;
  item8Nama: string;
  item8Jumlah: number;
  item8Satuan: AtkUnitSlotValue;
  item9Nama: string;
  item9Jumlah: number;
  item9Satuan: AtkUnitSlotValue;
  keterangan: string;
  submittedByUid: string;
  submittedByName: string;
  createdAt: string;
  updatedAt: string;
}

export type AtkRequestSlotsPayload = Pick<
  AtkRequestReportItem,
  | 'folderId'
  | 'tanggalPermintaan'
  | 'depoUnit'
  | 'item1Nama'
  | 'item1Jumlah'
  | 'item1Satuan'
  | 'item2Nama'
  | 'item2Jumlah'
  | 'item2Satuan'
  | 'item3Nama'
  | 'item3Jumlah'
  | 'item3Satuan'
  | 'item4Nama'
  | 'item4Jumlah'
  | 'item4Satuan'
  | 'item5Nama'
  | 'item5Jumlah'
  | 'item5Satuan'
  | 'item6Nama'
  | 'item6Jumlah'
  | 'item6Satuan'
  | 'item7Nama'
  | 'item7Jumlah'
  | 'item7Satuan'
  | 'item8Nama'
  | 'item8Jumlah'
  | 'item8Satuan'
  | 'item9Nama'
  | 'item9Jumlah'
  | 'item9Satuan'
  | 'keterangan'
>;

export interface MasterAtkItem {
  id: string;
  name: string;
  defaultUnit: AtkUnitSlotValue;
  note: string;
  stockQty: number;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface MasterEmployeeItem {
  id: string;
  name: string;
  order: number;
  workSchedule?: WorkScheduleType;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export const MON_FRI_MASTER_EMPLOYEE_NAMES = [
  'Gina Dwi Lukasa., S.Farm., Apt.',
  'Dera Ariani., S.Farm., Apt.',
  'Ria Yusriani Mardja., S.Si., Apt.',
  'M. Iqbal Noor Moedzhieono A.Md.Farm',
  'Mutiara Nurul Ilmi',
  'Eka Hizir Maoladdan',
  'Bayu Purwanto',
] as const;

const MON_FRI_KEY_SET = new Set(
  MON_FRI_MASTER_EMPLOYEE_NAMES.map((name) => name.trim().toLowerCase())
);

export function getDefaultWorkScheduleForName(name: string): WorkScheduleType {
  return MON_FRI_KEY_SET.has(name.trim().toLowerCase()) ? 'MON_FRI' : 'ALL';
}

export function resolveWorkSchedule(
  rawSchedule: unknown,
  name: string
): WorkScheduleType {
  if (rawSchedule === 'MON_FRI' || rawSchedule === 'ALL') {
    return rawSchedule;
  }
  return getDefaultWorkScheduleForName(name);
}

export function isWeekendYmd(ymd: string): boolean {
  const parts = ymd.trim().split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n))) return false;
  const [y, m, d] = parts;
  const dow = new Date(y, m - 1, d).getDay();
  return dow === 0 || dow === 6;
}

export function getDayNameId(ymd: string): string {
  const parts = ymd.trim().split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n))) return '';
  const [y, m, d] = parts;
  const names = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  return names[new Date(y, m - 1, d).getDay()] || '';
}

export const DEFAULT_MASTER_EMPLOYEE_NAMES = [
  'Gina Dwi Lukasa., S.Farm., Apt.',
  'Dera Ariani., S.Farm., Apt.',
  'Ria Yusriani Mardja., S.Si., Apt.',
  'Ati Maryati, S.Farm., Apt',
  'Reyhan Giyanabil, S.Farm., Apt',
  'Wulan Puspitasari, S.Farm., Apt',
  'Rani Hendiyani S.Farm., Apt',
  'Erni Agustini S.Farm., Apt',
  'Dian Permana Putra., S.Si., Apt.',
  'Riki Hamdan W, S.Farm., Apt.',
  'Sekar Ayu Kusuma Wardani, Apt',
  'Sintia Firdannisa S., S.Farm., Apt',
  'Riva Tiara Sabrina, S.Farm., Apt',
  'Lingga Ardhana R., S.Farm., Apt',
  'Yolanda V. K, S.Farm., Apt',
  'Ely Novialutfi. S.Farm., Apt',
  'Sri Lisnawati Agustina S.Farm., Apt',
  'apt. Zahra Rachmawati, S.Farm',
  'apt. Rifky Eka Putra, S.Farm',
  'apt. Noris Arya Saputra, S.Farm',
  'apt. Randi Gilang R., S.Farm',
  'apt. Ade Apriliyani., S.Farm',
  'apt. Felia Rizka Sudrajat., S.Farm',
  'apt. Rifa Sopiatul Huda., S.Farm',
  'Cica Syahida Yuliasari., A.Md. Farm',
  'Asri Rahayu Sumirat., A.Md. Farm',
  'R. Satrio Nurdianto., A.Md. Farm.',
  'Ika Rahmawati., A.Md. Farm.',
  'Ela Nurlaela., A.Md. Farm.',
  'Fikri Ramdhani A.Md., Farm',
  'Yeni Erviani., A.Md. Farm.',
  'Nurlita Ekawati Putri',
  'Ferry Permana. A.Md., Farm',
  'Epi Siti Aisyah, A.Md.Farm',
  'Eko Teguh Santoso., A.Md. Farm.',
  'Ratnawati, A.Md. Farm.',
  'M. Alif Aziz, A.Md.Farm',
  'Ahmad Khusaeri, A.Md.Farm',
  'Egi Pratiska Jayadinata, A.Md.Farm',
  'Muhamad Pajrin G, A.Md.Farm',
  'Nuryanah A.Md.Farm',
  'Ina Indiati, A.Md.Farm',
  'Kin Kin Kinasih, A.Md.Farm',
  'Vera Resy Sawalyah',
  'M. Iqbal Noor Moedzhieono A.Md.Farm',
  'Bayu Nuswantoro, A.Md. Farm.',
  'Fahroji A.Md.Farm',
  'Rahma Amalia, A.Md. Farm',
  'Bayu Purwanto',
  'Didi Karsono',
  'Mutiara Nurul Ilmi',
  'Eka Hizir Maoladdan',
  'Efi Afiah',
  'Elina Lestiana, S. Farm',
  'Milla Lestariani Ridwan, S. Farm',
  'Ajun Lancar Jaelani',
] as const;

export const ARCHIVE_ROOT_FOLDER_ID = 'fld_arsip_tahunan_root';

export const DEFAULT_CATEGORY_NAMES = [
  'SPK RKK',
  'SIP dan SIPA',
  'STR Aktif',
  'SPO FARMASI',
  'LAPORAN',
  'MONEV',
  'UMAN RAPAT',
  'DAFTAR KEHADIRAN PEGAWAI',
] as const;

export const DEPARTMENTS = DEFAULT_CATEGORY_NAMES;

export const BLUEPRINT_LIMITS = {
  emailMax: 160,
  fullNameMin: 2,
  fullNameMax: 100,
  departmentMin: 2,
  departmentMax: 64,
  folderNameMin: 1,
  folderNameMax: 80,
  folderDescMax: 240,
  fileNameMin: 1,
  fileNameMax: 140,
  fileDescMax: 300,
  noteMax: 240,
  maxBytes: 50 * 1024 * 1024,
} as const;

export const SHIFT_CODES = ['P', 'S', 'M', 'OF', 'L', 'C', 'SK', 'MID', 'CB'] as const;
export type ShiftCode = (typeof SHIFT_CODES)[number];
export type ShiftCodeCell = '' | ShiftCode;

export const SHIFT_CODE_LABELS: Record<ShiftCode, string> = {
  P: 'Pagi',
  S: 'Siang',
  M: 'Malam',
  OF: 'Lepas',
  L: 'Libur',
  C: 'Cuti',
  SK: 'Sakit',
  MID: 'Middle',
  CB: 'Cuti Bersama',
};

export const DEPO_SHIFT_UNITS = [
  'Depo Farmasi IGD',
  'Depo Farmasi Edelweiss',
  'Depo Farmasi OK',
  'Depo Farmasi Rawat Jalan',
  'Depo Farmasi IRK',
  'Depo Farmasi Dahlia',
  'Gudang Farmasi',
] as const;

export interface ShiftScheduleItem {
  id: string;
  monthYm: string;
  depoUnit: string;
  employeeName: string;
  order: number;
  days: ShiftCodeCell[];
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface DefaultShiftSeedRow {
  id: string;
  depoUnit: string;
  employeeName: string;
  order: number;
  days: ShiftCodeCell[];
}

const parseShiftCsv = (csv: string): ShiftCodeCell[] =>
  csv.split(',').map((s) => s.trim().toUpperCase() as ShiftCodeCell);

export const DEFAULT_NOVEMBER_2026_SHIFTS: DefaultShiftSeedRow[] = [
  // Depo Farmasi IGD (9 pegawai)
  {
    id: 'shf_202611_igd_01',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Lingga Ardhana R., S.Farm., Apt',
    order: 1,
    days: parseShiftCsv('L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P'),
  },
  {
    id: 'shf_202611_igd_02',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Reyhan Giyannabil, S.Farm.,Apt',
    order: 2,
    days: parseShiftCsv('OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S'),
  },
  {
    id: 'shf_202611_igd_03',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Noris Arya Saputra , S.Farm.,Apt',
    order: 3,
    days: parseShiftCsv('M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P'),
  },
  {
    id: 'shf_202611_igd_04',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Randi Gilang R., S.Farm., Apt',
    order: 4,
    days: parseShiftCsv('S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L'),
  },
  {
    id: 'shf_202611_igd_05',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Rifky Eka Putra., S.Farm., Apt',
    order: 5,
    days: parseShiftCsv('P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M'),
  },
  {
    id: 'shf_202611_igd_06',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Bayu Nuswantoro, A.Md. Farm.',
    order: 6,
    days: parseShiftCsv('P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF'),
  },
  {
    id: 'shf_202611_igd_07',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'M. Alif Aziz, A.Md. Farm.',
    order: 7,
    days: parseShiftCsv('M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S'),
  },
  {
    id: 'shf_202611_igd_08',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Elina Lestiana, S. Farm',
    order: 8,
    days: parseShiftCsv('L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M'),
  },
  {
    id: 'shf_202611_igd_09',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Fikri Ramdani A. Md.Farm',
    order: 9,
    days: parseShiftCsv('S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,C,S,S,M,M,OF,L,P'),
  },
  // Depo Farmasi Edelweiss (13 pegawai)
  {
    id: 'shf_202611_edelweiss_01',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Dian Permana Putra.,S.Si., Apt.',
    order: 10,
    days: parseShiftCsv('L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P'),
  },
  {
    id: 'shf_202611_edelweiss_02',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Efi Afiah',
    order: 11,
    days: parseShiftCsv('L,P,P,P,P,C,C,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P'),
  },
  {
    id: 'shf_202611_edelweiss_03',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Eko Teguh Santoso., A.Md. Farm.',
    order: 12,
    days: parseShiftCsv('L,P,P,P,P,P,P,L,P,P,P,P,P,P,MID,L,P,P,P,P,P,L,P,P,P,P,C,C,L,P'),
  },
  {
    id: 'shf_202611_edelweiss_04',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Ahmad Khusaeri, A.Md.Farm',
    order: 13,
    days: parseShiftCsv('P,P,P,P,L,P,P,MID,L,P,P,P,P,P,L,P,P,P,P,P,P,MID,L,P,P,P,P,P,L,P'),
  },
  {
    id: 'shf_202611_edelweiss_05',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Egi Pratiska Jayadinata, A.Md.Farm',
    order: 14,
    days: parseShiftCsv('MID,L,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,C,C,L,P,P,P,P,P,P,MID,L'),
  },
  {
    id: 'shf_202611_edelweiss_06',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'apt. Zahra Rachmawati, S.Farm',
    order: 15,
    days: parseShiftCsv('L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,S,S,S,S,S,S,L,P,P,P,P,P,P,L,P'),
  },
  {
    id: 'shf_202611_edelweiss_07',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Rifa Sopiatul Huda, S.Farm., Apt',
    order: 16,
    days: parseShiftCsv('L,P,P,P,P,P,P,L,S,S,S,S,S,S,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P'),
  },
  {
    id: 'shf_202611_edelweiss_08',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Sintia Firdannisa S., S.Farm., Apt',
    order: 17,
    days: parseShiftCsv('L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,S,S,S,S,S,S,L,P'),
  },
  {
    id: 'shf_202611_edelweiss_09',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Rani Hendiyani S.Farm., Apt',
    order: 18,
    days: parseShiftCsv('L,S,S,S,S,S,S,L,P,P,P,P,P,C,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,S'),
  },
  {
    id: 'shf_202611_edelweiss_10',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'M. Pajrin S. G, A.Md.Farm',
    order: 19,
    days: parseShiftCsv('L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M'),
  },
  {
    id: 'shf_202611_edelweiss_11',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Cica Syahida Y, A.md.Farm',
    order: 20,
    days: parseShiftCsv('S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,C,S,S,M,M,OF,L,P'),
  },
  {
    id: 'shf_202611_edelweiss_12',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Asri Rahayu sumirat, A.md.farm',
    order: 21,
    days: parseShiftCsv('M,OF,L,C,C,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S'),
  },
  {
    id: 'shf_202611_edelweiss_13',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Ferry Permana., A.Md. Farm.',
    order: 22,
    days: parseShiftCsv('L,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF'),
  },
  // Depo Farmasi OK (3 pegawai)
  {
    id: 'shf_202611_ok_01',
    depoUnit: 'Depo Farmasi OK',
    employeeName: 'Yolanda V. K, S.Farm., Apt',
    order: 23,
    days: parseShiftCsv('L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,C,C,L,P'),
  },
  {
    id: 'shf_202611_ok_02',
    depoUnit: 'Depo Farmasi OK',
    employeeName: 'Nuryanah, A.Md. Farm',
    order: 24,
    days: parseShiftCsv('L,S,S,S,S,S,S,L,P,P,P,P,P,P,L,S,S,S,S,S,S,L,P,P,P,P,P,P,L,S'),
  },
  {
    id: 'shf_202611_ok_03',
    depoUnit: 'Depo Farmasi OK',
    employeeName: 'Nurlita Ekawati Putri, A.Md. Farm',
    order: 25,
    days: parseShiftCsv('L,P,P,P,P,P,P,L,S,S,S,S,S,S,L,P,P,P,P,P,C,L,S,S,S,S,S,S,L,P'),
  },
];

export const DEFAULT_DECEMBER_2026_SHIFTS: DefaultShiftSeedRow[] = [
  // Depo Farmasi IGD (9 pegawai)
  {
    id: 'shf_202612_igd_01',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Lingga Ardhana R., S.Farm., Apt',
    order: 1,
    days: parseShiftCsv('P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,C,L,L,C,L,P,P,P,P'),
  },
  {
    id: 'shf_202612_igd_02',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Reyhan Giyannabil, S.Farm.,Apt',
    order: 2,
    days: parseShiftCsv('M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,L,L,S,S,M,M,OF,L,P,P,S'),
  },
  {
    id: 'shf_202612_igd_03',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Noris Arya Saputra , S.Farm.,Apt',
    order: 3,
    days: parseShiftCsv('S,S,M,M,OF,L,L,L,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P'),
  },
  {
    id: 'shf_202612_igd_04',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Randi Gilang R., S.Farm., Apt',
    order: 4,
    days: parseShiftCsv('L,L,S,S,M,M,OF,L,L,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF'),
  },
  {
    id: 'shf_202612_igd_05',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Rifky Eka Putra., S.Farm., Apt',
    order: 5,
    days: parseShiftCsv('OF,L,P,P,S,S,M,M,OF,L,L,L,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M'),
  },
  {
    id: 'shf_202612_igd_06',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Bayu Nuswantoro, A.Md. Farm.',
    order: 6,
    days: parseShiftCsv('L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,L,L,S,S,M,M,OF,L,P,P,S,S,M,M'),
  },
  {
    id: 'shf_202612_igd_07',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'M. Alif Aziz, A.Md. Farm.',
    order: 7,
    days: parseShiftCsv('S,M,M,OF,L,P,P,S,S,M,M,OF,L,L,L,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P'),
  },
  {
    id: 'shf_202612_igd_08',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Elina Lestiana, S. Farm',
    order: 8,
    days: parseShiftCsv('M,OF,L,L,L,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S'),
  },
  {
    id: 'shf_202612_igd_09',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Fikri Ramdani A. Md.Farm',
    order: 9,
    days: parseShiftCsv('P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,L,L,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L'),
  },
  // Depo Farmasi Edelweiss (13 pegawai)
  {
    id: 'shf_202612_edelweiss_01',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Dian Permana Putra.,S.Si., Apt.',
    order: 10,
    days: parseShiftCsv('P,P,C,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,L,L,P,L,P,P,P,P'),
  },
  {
    id: 'shf_202612_edelweiss_02',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Efi Afiah',
    order: 11,
    days: parseShiftCsv('P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,L,L,C,L,C,P,P,P'),
  },
  {
    id: 'shf_202612_edelweiss_03',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Eko Teguh Santoso., A.Md. Farm.',
    order: 12,
    days: parseShiftCsv('P,P,P,P,P,MID,L,P,P,P,P,P,L,P,P,P,P,P,P,L,P,C,C,L,L,P,MID,L,P,P,P'),
  },
  {
    id: 'shf_202612_edelweiss_04',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Ahmad Khusaeri, A.Md.Farm',
    order: 13,
    days: parseShiftCsv('P,P,P,P,P,L,P,P,P,P,P,P,MID,L,P,P,P,P,P,L,P,P,P,L,L,P,L,P,P,P,P'),
  },
  {
    id: 'shf_202612_edelweiss_05',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'M. Pajrin S. G, A.Md.Farm',
    order: 14,
    days: parseShiftCsv('M,OF,L,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,MID,L,P,P,L,L,P,L,P,P,P,P'),
  },
  {
    id: 'shf_202612_edelweiss_06',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'apt. Zahra Rachmawati, S.Farm',
    order: 15,
    days: parseShiftCsv('P,P,P,P,P,L,S,S,S,S,S,S,L,P,P,P,P,P,P,L,P,P,P,L,L,P,L,P,P,P,P'),
  },
  {
    id: 'shf_202612_edelweiss_07',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Rifa Sopiatul Huda, S.Farm., Apt',
    order: 16,
    days: parseShiftCsv('P,P,P,P,P,L,C,C,P,P,P,P,L,S,S,S,S,S,S,L,P,P,P,L,L,P,L,P,P,P,P'),
  },
  {
    id: 'shf_202612_edelweiss_08',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Sintia Firdannisa S., S.Farm., Apt',
    order: 17,
    days: parseShiftCsv('P,P,P,P,P,L,P,P,P,P,C,C,L,P,P,P,P,P,P,L,S,S,S,L,L,S,L,P,P,P,P'),
  },
  {
    id: 'shf_202612_edelweiss_09',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Rani Hendiyani S.Farm., Apt',
    order: 18,
    days: parseShiftCsv('S,S,S,S,S,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,C,P,P,L,L,P,L,S,S,S,S'),
  },
  {
    id: 'shf_202612_edelweiss_10',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Egi Pratiska Jayadinata, A.Md.Farm',
    order: 19,
    days: parseShiftCsv('P,P,P,L,L,S,S,M,M,OF,L,L,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S'),
  },
  {
    id: 'shf_202612_edelweiss_11',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Cica Syahida Y, A.md.Farm',
    order: 20,
    days: parseShiftCsv('P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,L,L,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L'),
  },
  {
    id: 'shf_202612_edelweiss_12',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Asri Rahayu sumirat, A.md.farm',
    order: 21,
    days: parseShiftCsv('S,M,M,OF,L,P,P,S,S,M,M,OF,L,L,L,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P'),
  },
  {
    id: 'shf_202612_edelweiss_13',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Ferry Permana., A.Md. Farm.',
    order: 22,
    days: parseShiftCsv('L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,L,L,S,S,M,M,OF,L,P,P,S,S,M,M'),
  },
  // Depo Farmasi OK (3 pegawai)
  {
    id: 'shf_202612_ok_01',
    depoUnit: 'Depo Farmasi OK',
    employeeName: 'Yolanda V. K, S.Farm., Apt',
    order: 23,
    days: parseShiftCsv('P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,L,L,P,L,C,C,P,P'),
  },
  {
    id: 'shf_202612_ok_02',
    depoUnit: 'Depo Farmasi OK',
    employeeName: 'Nuryanah, A.Md. Farm',
    order: 24,
    days: parseShiftCsv('S,S,S,S,S,L,P,P,P,S,P,L,L,S,S,S,S,S,S,L,P,P,P,P,P,L,L,S,S,S,S'),
  },
  {
    id: 'shf_202612_ok_03',
    depoUnit: 'Depo Farmasi OK',
    employeeName: 'Nurlita Ekawati Putri, A.Md. Farm',
    order: 25,
    days: parseShiftCsv('P,P,P,P,L,L,S,S,S,C,S,S,L,P,P,P,P,P,L,L,S,S,S,S,S,S,L,P,P,P,P'),
  },
];

export const DEFAULT_JANUARY_2027_SHIFTS: DefaultShiftSeedRow[] = [
  {
    id: 'shf_202701_igd_01',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Lingga Ardhana R., S.Farm., Apt',
    order: 1,
    days: parseShiftCsv('L,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L'),
  },
  {
    id: 'shf_202701_igd_02',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Reyhan Giyannabil, S.Farm.,Apt',
    order: 2,
    days: parseShiftCsv('S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P'),
  },
  {
    id: 'shf_202701_igd_03',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Noris Arya Saputra , S.Farm.,Apt',
    order: 3,
    days: parseShiftCsv('P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L'),
  },
  {
    id: 'shf_202701_igd_04',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Randi Gilang R., S.Farm., Apt',
    order: 4,
    days: parseShiftCsv('L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M'),
  },
  {
    id: 'shf_202701_igd_05',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Rifky Eka Putra., S.Farm., Apt',
    order: 5,
    days: parseShiftCsv('M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S'),
  },
  {
    id: 'shf_202701_igd_06',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Bayu Nuswantoro, A.Md. Farm.',
    order: 6,
    days: parseShiftCsv('OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M'),
  },
  {
    id: 'shf_202701_igd_07',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'M. Alif Aziz, A.Md. Farm.',
    order: 7,
    days: parseShiftCsv('S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P'),
  },
  {
    id: 'shf_202701_igd_08',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Elina Lestiana, S. Farm',
    order: 8,
    days: parseShiftCsv('M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S'),
  },
  {
    id: 'shf_202701_igd_09',
    depoUnit: 'Depo Farmasi IGD',
    employeeName: 'Fikri Ramdani A. Md.Farm',
    order: 9,
    days: parseShiftCsv('P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF'),
  },
  {
    id: 'shf_202701_edelweiss_01',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Dian Permana Putra.,S.Si., Apt.',
    order: 10,
    days: parseShiftCsv('L,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L'),
  },
  {
    id: 'shf_202701_edelweiss_02',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Efi Afiah',
    order: 11,
    days: parseShiftCsv('L,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L'),
  },
  {
    id: 'shf_202701_edelweiss_03',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Eko Teguh Santoso., A.Md. Farm.',
    order: 12,
    days: parseShiftCsv('L,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,MID,L,P,P,P,P,P,L,P,P,P,P,P,P,L'),
  },
  {
    id: 'shf_202701_edelweiss_04',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Ahmad Khusaeri, A.Md.Farm',
    order: 13,
    days: parseShiftCsv('L,P,MID,L,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,MID,L,P,P,P,P,P,L'),
  },
  {
    id: 'shf_202701_edelweiss_05',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'M. Pajrin S. G, A.Md.Farm',
    order: 14,
    days: parseShiftCsv('L,P,L,P,P,P,P,P,P,MID,L,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,MID'),
  },
  {
    id: 'shf_202701_edelweiss_06',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'apt. Zahra Rachmawati, S.Farm',
    order: 15,
    days: parseShiftCsv('L,P,L,S,S,S,S,S,S,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L'),
  },
  {
    id: 'shf_202701_edelweiss_07',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Rifa Sopiatul Huda, S.Farm., Apt',
    order: 16,
    days: parseShiftCsv('L,P,L,P,P,P,P,P,P,L,S,S,S,S,S,S,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L'),
  },
  {
    id: 'shf_202701_edelweiss_08',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Sintia Firdannisa S., S.Farm., Apt',
    order: 17,
    days: parseShiftCsv('L,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,S,S,S,S,S,S,L,P,P,P,P,P,P,L'),
  },
  {
    id: 'shf_202701_edelweiss_09',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Rani Hendiyani S.Farm., Apt',
    order: 18,
    days: parseShiftCsv('L,S,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,S,S,S,S,S,S,L'),
  },
  {
    id: 'shf_202701_edelweiss_10',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Egi Pratiska Jayadinata, A.Md.Farm',
    order: 19,
    days: parseShiftCsv('M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S'),
  },
  {
    id: 'shf_202701_edelweiss_11',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Cica Syahida Y, A.md.Farm',
    order: 20,
    days: parseShiftCsv('P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF'),
  },
  {
    id: 'shf_202701_edelweiss_12',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Asri Rahayu sumirat, A.md.farm',
    order: 21,
    days: parseShiftCsv('S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P'),
  },
  {
    id: 'shf_202701_edelweiss_13',
    depoUnit: 'Depo Farmasi Edelweiss',
    employeeName: 'Ferry Permana., A.Md. Farm.',
    order: 22,
    days: parseShiftCsv('OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M,M,OF,L,P,P,S,S,M'),
  },
  {
    id: 'shf_202701_ok_01',
    depoUnit: 'Depo Farmasi OK',
    employeeName: 'Yolanda V. K, S.Farm., Apt',
    order: 23,
    days: parseShiftCsv('L,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L,P,P,P,P,P,P,L'),
  },
  {
    id: 'shf_202701_ok_02',
    depoUnit: 'Depo Farmasi OK',
    employeeName: 'Nuryanah, A.Md. Farm',
    order: 24,
    days: parseShiftCsv('L,S,L,P,P,P,P,P,P,L,S,S,S,S,S,S,L,P,P,P,P,P,P,L,S,S,S,S,S,S,L'),
  },
  {
    id: 'shf_202701_ok_03',
    depoUnit: 'Depo Farmasi OK',
    employeeName: 'Nurlita Ekawati Putri, A.Md. Farm',
    order: 25,
    days: parseShiftCsv('L,P,L,S,S,S,S,S,S,L,P,P,P,P,P,P,L,S,S,S,S,S,S,L,P,P,P,P,P,P,L'),
  },
];

export function getDaysInMonthYm(monthYm: string): number {
  const m = /^(\d{4})-(\d{2})$/.exec(monthYm.trim());
  if (!m) return 30;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return 30;
  return new Date(year, month, 0).getDate();
}

export function isSundayInMonthYm(monthYm: string, day1Based: number): boolean {
  const m = /^(\d{4})-(\d{2})$/.exec(monthYm.trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  return new Date(year, month - 1, day1Based).getDay() === 0;
}

export function isRedHolidayInMonthYm(monthYm: string, day1Based: number): boolean {
  if (isSundayInMonthYm(monthYm, day1Based)) return true;
  if (monthYm.trim() === '2026-12' && day1Based === 25) return true;
  if (monthYm.trim() === '2027-01' && day1Based === 1) return true;
  return false;
}

export function isCutiBersamaInMonthYm(monthYm: string, day1Based: number): boolean {
  return monthYm.trim() === '2026-12' && day1Based === 24;
}

export function formatMonthYmLabelId(monthYm: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthYm.trim());
  if (!m) return monthYm;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const names = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  return `${names[monthIdx] || m[2]} ${year}`;
}

export function normalizeEmployeeNameForShiftMatch(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/\bapt\b\.?/g, ' ')
    .replace(/\bs\.?\s*farm\b\.?/g, ' ')
    .replace(/\bs\.?\s*si\b\.?/g, ' ')
    .replace(/\ba\.?\s*md\.?,?\s*farm\b\.?/g, ' ')
    .replace(/\bamd\.?\s*farm\b\.?/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\bgiyannabil\b/g, 'giyanabil')
    .replace(/\bramdhani\b/g, 'ramdani')
    .replace(/\bmuhamad\b/g, 'm')
    .replace(/\s+/g, ' ')
    .trim();
}

export function doesEmployeeNameMatchShift(
  absenceName: string,
  shiftEmployeeName: string
): boolean {
  const a = normalizeEmployeeNameForShiftMatch(absenceName);
  const b = normalizeEmployeeNameForShiftMatch(shiftEmployeeName);
  if (!a || !b) return false;
  if (a === b) return true;
  const ta = a.split(' ');
  const tb = b.split(' ');
  if (ta.length >= 2 && tb.length >= 2 && ta[0] === tb[0] && ta[1] === tb[1]) {
    const la = ta[ta.length - 1];
    const lb = tb[tb.length - 1];
    if (la === lb || la.startsWith(lb) || lb.startsWith(la)) return true;
    if (ta.every((t) => tb.includes(t)) || tb.every((t) => ta.includes(t))) return true;
  }
  return false;
}

export function absenceReasonToShiftCode(
  alasan: AbsenceReasonSlotValue
): 'C' | 'SK' | '' {
  if (alasan === 'CUTI' || alasan === 'CUTI ALASAN PENTING') return 'C';
  if (alasan === 'SAKIT') return 'SK';
  return '';
}

export interface ShiftAbsenceOverride {
  day1Based: number;
  tanggal: string;
  absenceName: string;
  alasan: AbsenceReasonValue;
  code: 'C' | 'SK';
}

export function extractMonthAbsenceOverrides(
  reports: EmployeeAbsenceReportItem[],
  monthYm: string
): ShiftAbsenceOverride[] {
  const prefix = `${monthYm}-`;
  const result: ShiftAbsenceOverride[] = [];
  for (const rep of reports) {
    const tgl = String(rep.tanggal || '').trim();
    if (!tgl.startsWith(prefix) || tgl.length < 10) continue;
    const dayNum = Number(tgl.slice(8, 10));
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) continue;
    const slots: Array<{ nama: string; alasan: AbsenceReasonSlotValue }> = [
      { nama: rep.pegawai1Nama, alasan: rep.pegawai1Alasan },
      { nama: rep.pegawai2Nama, alasan: rep.pegawai2Alasan },
      { nama: rep.pegawai3Nama, alasan: rep.pegawai3Alasan },
      { nama: rep.pegawai4Nama, alasan: rep.pegawai4Alasan },
      { nama: rep.pegawai5Nama, alasan: rep.pegawai5Alasan },
      { nama: rep.pegawai6Nama, alasan: rep.pegawai6Alasan },
      { nama: rep.pegawai7Nama, alasan: rep.pegawai7Alasan },
    ];
    for (const slot of slots) {
      const shiftCode = absenceReasonToShiftCode(slot.alasan);
      if (slot.nama && shiftCode && slot.alasan) {
        result.push({
          day1Based: dayNum,
          tanggal: tgl,
          absenceName: slot.nama,
          alasan: slot.alasan,
          code: shiftCode,
        });
      }
    }
  }
  return result;
}

export type StockOpnameRoleType = 'Ka. Instalasi' | 'PJ' | 'Pelaksana SO' | 'Orientasi';

export type StockOpnameQuarter = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export type StockOpnameTemplateKey =
  | 'modern-3-paired'
  | 'balanced-3'
  | 'symmetric-4'
  | 'classic-5'
  | 'grid-rows';

export interface StockOpnameQuarterMeta {
  id: StockOpnameQuarter;
  title: string;
  shortLabel: string;
  monthsLabel: string;
  defaultPeriodExample: string;
}

export const STOCK_OPNAME_QUARTERS: StockOpnameQuarterMeta[] = [
  {
    id: 'Q1',
    title: 'Triwulan 1 (Januari - Maret)',
    shortLabel: 'Triwulan 1',
    monthsLabel: 'Januari - Maret',
    defaultPeriodExample: 'MARET',
  },
  {
    id: 'Q2',
    title: 'Triwulan 2 (April - Juni)',
    shortLabel: 'Triwulan 2',
    monthsLabel: 'April - Juni',
    defaultPeriodExample: 'JUNI',
  },
  {
    id: 'Q3',
    title: 'Triwulan 3 (Juli - September)',
    shortLabel: 'Triwulan 3',
    monthsLabel: 'Juli - September',
    defaultPeriodExample: 'SEPTEMBER',
  },
  {
    id: 'Q4',
    title: 'Triwulan 4 (Oktober - Desember)',
    shortLabel: 'Triwulan 4',
    monthsLabel: 'Oktober - Desember',
    defaultPeriodExample: 'DESEMBER',
  },
];

export interface StockOpnameColorConfig {
  presetId: string;
  headerBg: string;
  headerBorder: string;
  headerText: string;
  headBg: string;
  headSubBg: string;
  headText: string;
  unitTitleBg: string;
  unitTitleText: string;
  pjBg: string;
  pelaksanaHeaderBg: string;
  pelaksanaHeaderText: string;
  pelaksanaBodyBg: string;
  orientasiBodyBg: string;
  orientasiTitleText: string;
  cardBorder: string;
  noteBg: string;
  noteBorder: string;
  noteText: string;
}

export interface StockOpnameColorPresetMeta {
  id: string;
  name: string;
  description: string;
  swatches: [string, string, string, string];
  colors: StockOpnameColorConfig;
}

export const STOCK_OPNAME_COLOR_PRESETS: StockOpnameColorPresetMeta[] = [
  {
    id: 'classic-navy',
    name: 'Klasik Medis (Biru)',
    description: 'Header biru langit, sub-bar biru tua, isi krem lembut',
    swatches: ['#E0F2FE', '#1E3A8A', '#FEF9E7', '#ECFDF5'],
    colors: {
      presetId: 'classic-navy',
      headerBg: '#F8FAFC',
      headerBorder: '#1E293B',
      headerText: '#0F172A',
      headBg: '#E2E8F0',
      headSubBg: '#F1F5F9',
      headText: '#0F172A',
      unitTitleBg: '#E0F2FE',
      unitTitleText: '#0F172A',
      pjBg: '#F8FAFC',
      pelaksanaHeaderBg: '#1E3A8A',
      pelaksanaHeaderText: '#FFFFFF',
      pelaksanaBodyBg: '#FEF9E7',
      orientasiBodyBg: '#ECFDF5',
      orientasiTitleText: '#065F46',
      cardBorder: '#CBD5E1',
      noteBg: '#FFFFFF',
      noteBorder: '#0F172A',
      noteText: '#0F172A',
    },
  },
  {
    id: 'emerald-farmasi',
    name: 'Emerald Farmasi (Hijau)',
    description: 'Nuansa hijau zamrud klinis yang sejuk dan rapi',
    swatches: ['#D1FAE5', '#065F46', '#F0FDF4', '#EFF6FF'],
    colors: {
      presetId: 'emerald-farmasi',
      headerBg: '#ECFDF5',
      headerBorder: '#065F46',
      headerText: '#064E3B',
      headBg: '#D1FAE5',
      headSubBg: '#ECFDF5',
      headText: '#064E3B',
      unitTitleBg: '#D1FAE5',
      unitTitleText: '#064E3B',
      pjBg: '#F8FAFC',
      pelaksanaHeaderBg: '#065F46',
      pelaksanaHeaderText: '#FFFFFF',
      pelaksanaBodyBg: '#F7FEE7',
      orientasiBodyBg: '#EFF6FF',
      orientasiTitleText: '#1D4ED8',
      cardBorder: '#A7F3D0',
      noteBg: '#FFFFFF',
      noteBorder: '#065F46',
      noteText: '#064E3B',
    },
  },
  {
    id: 'indigo-modern',
    name: 'Indigo Modern',
    description: 'Aksen indigo tegas untuk tampilan bagan kontemporer',
    swatches: ['#E0E7FF', '#3730A3', '#F5F3FF', '#ECFDF5'],
    colors: {
      presetId: 'indigo-modern',
      headerBg: '#EEF2FF',
      headerBorder: '#312E81',
      headerText: '#1E1B4B',
      headBg: '#E0E7FF',
      headSubBg: '#EEF2FF',
      headText: '#1E1B4B',
      unitTitleBg: '#E0E7FF',
      unitTitleText: '#1E1B4B',
      pjBg: '#F8FAFC',
      pelaksanaHeaderBg: '#3730A3',
      pelaksanaHeaderText: '#FFFFFF',
      pelaksanaBodyBg: '#F8FAFC',
      orientasiBodyBg: '#ECFDF5',
      orientasiTitleText: '#065F46',
      cardBorder: '#C7D2FE',
      noteBg: '#FFFFFF',
      noteBorder: '#312E81',
      noteText: '#1E1B4B',
    },
  },
  {
    id: 'teal-hospital',
    name: 'Teal Klinis (Toska)',
    description: 'Warna toska RS modern dengan kontras nama jelas',
    swatches: ['#CCFBF1', '#115E59', '#F0FDFA', '#FEFCE8'],
    colors: {
      presetId: 'teal-hospital',
      headerBg: '#F0FDFA',
      headerBorder: '#134E4A',
      headerText: '#134E4A',
      headBg: '#CCFBF1',
      headSubBg: '#F0FDFA',
      headText: '#134E4A',
      unitTitleBg: '#CCFBF1',
      unitTitleText: '#134E4A',
      pjBg: '#F8FAFC',
      pelaksanaHeaderBg: '#115E59',
      pelaksanaHeaderText: '#FFFFFF',
      pelaksanaBodyBg: '#F0FDFA',
      orientasiBodyBg: '#FEFCE8',
      orientasiTitleText: '#92400E',
      cardBorder: '#99F6E4',
      noteBg: '#FFFFFF',
      noteBorder: '#134E4A',
      noteText: '#134E4A',
    },
  },
  {
    id: 'amber-warm',
    name: 'Hangat Terakota (Amber)',
    description: 'Kombinasi kuning hangat dan cokelat terakota',
    swatches: ['#FEF3C7', '#9A3412', '#FFFBEB', '#ECFDF5'],
    colors: {
      presetId: 'amber-warm',
      headerBg: '#FFF7ED',
      headerBorder: '#7C2D12',
      headerText: '#431407',
      headBg: '#FFEDD5',
      headSubBg: '#FFF7ED',
      headText: '#7C2D12',
      unitTitleBg: '#FEF3C7',
      unitTitleText: '#78350F',
      pjBg: '#FFFDF7',
      pelaksanaHeaderBg: '#9A3412',
      pelaksanaHeaderText: '#FFFFFF',
      pelaksanaBodyBg: '#FFFBEB',
      orientasiBodyBg: '#ECFDF5',
      orientasiTitleText: '#065F46',
      cardBorder: '#FDE68A',
      noteBg: '#FFFFFF',
      noteBorder: '#7C2D12',
      noteText: '#431407',
    },
  },
  {
    id: 'slate-minimal',
    name: 'Monokrom Profesional',
    description: 'Desain formal abu-abu bersih siap cetak dokumen resmi',
    swatches: ['#E2E8F0', '#1E293B', '#F8FAFC', '#F0FDF4'],
    colors: {
      presetId: 'slate-minimal',
      headerBg: '#F8FAFC',
      headerBorder: '#0F172A',
      headerText: '#0F172A',
      headBg: '#E2E8F0',
      headSubBg: '#F8FAFC',
      headText: '#0F172A',
      unitTitleBg: '#E2E8F0',
      unitTitleText: '#0F172A',
      pjBg: '#FFFFFF',
      pelaksanaHeaderBg: '#1E293B',
      pelaksanaHeaderText: '#FFFFFF',
      pelaksanaBodyBg: '#F8FAFC',
      orientasiBodyBg: '#F0FDF4',
      orientasiTitleText: '#166534',
      cardBorder: '#CBD5E1',
      noteBg: '#FFFFFF',
      noteBorder: '#0F172A',
      noteText: '#0F172A',
    },
  },
];

export function resolveStockOpnameColors(
  config?: Partial<StockOpnameColorConfig> | null
): StockOpnameColorConfig {
  const base =
    STOCK_OPNAME_COLOR_PRESETS.find((p) => p.id === config?.presetId)?.colors ||
    STOCK_OPNAME_COLOR_PRESETS[0].colors;
  if (!config) return { ...base };
  const isHex = (v: unknown): v is string =>
    typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v.trim());
  return {
    presetId: config.presetId || base.presetId,
    headerBg: isHex(config.headerBg) ? config.headerBg : base.headerBg,
    headerBorder: isHex(config.headerBorder) ? config.headerBorder : base.headerBorder,
    headerText: isHex(config.headerText) ? config.headerText : base.headerText,
    headBg: isHex(config.headBg) ? config.headBg : base.headBg,
    headSubBg: isHex(config.headSubBg) ? config.headSubBg : base.headSubBg,
    headText: isHex(config.headText) ? config.headText : base.headText,
    unitTitleBg: isHex(config.unitTitleBg) ? config.unitTitleBg : base.unitTitleBg,
    unitTitleText: isHex(config.unitTitleText) ? config.unitTitleText : base.unitTitleText,
    pjBg: isHex(config.pjBg) ? config.pjBg : base.pjBg,
    pelaksanaHeaderBg: isHex(config.pelaksanaHeaderBg)
      ? config.pelaksanaHeaderBg
      : base.pelaksanaHeaderBg,
    pelaksanaHeaderText: isHex(config.pelaksanaHeaderText)
      ? config.pelaksanaHeaderText
      : base.pelaksanaHeaderText,
    pelaksanaBodyBg: isHex(config.pelaksanaBodyBg) ? config.pelaksanaBodyBg : base.pelaksanaBodyBg,
    orientasiBodyBg: isHex(config.orientasiBodyBg) ? config.orientasiBodyBg : base.orientasiBodyBg,
    orientasiTitleText: isHex(config.orientasiTitleText)
      ? config.orientasiTitleText
      : base.orientasiTitleText,
    cardBorder: isHex(config.cardBorder) ? config.cardBorder : base.cardBorder,
    noteBg: isHex(config.noteBg) ? config.noteBg : base.noteBg,
    noteBorder: isHex(config.noteBorder) ? config.noteBorder : base.noteBorder,
    noteText: isHex(config.noteText) ? config.noteText : base.noteText,
  };
}

export function inferStockOpnameQuarterAndYear(
  periodLabel: string,
  explicitQuarter?: StockOpnameQuarter,
  explicitYear?: number
): { quarter: StockOpnameQuarter; year: number } {
  const clean = (periodLabel || '').toUpperCase();
  const yearMatch = /\b(20\d{2})\b/.exec(clean);
  const year =
    typeof explicitYear === 'number' && explicitYear >= 2000 && explicitYear <= 2100
      ? Math.round(explicitYear)
      : yearMatch
        ? Number(yearMatch[1])
        : new Date().getFullYear();

  if (
    explicitQuarter === 'Q1' ||
    explicitQuarter === 'Q2' ||
    explicitQuarter === 'Q3' ||
    explicitQuarter === 'Q4'
  ) {
    return { quarter: explicitQuarter, year };
  }

  if (/\b(TW\s*1|TRIWULAN\s*1|TRIWULAN\s*I\b|Q1|JANUARI|JAN\b|FEBRUARI|FEB\b|MARET|MAR\b)/.test(clean)) {
    return { quarter: 'Q1', year };
  }
  if (/\b(TW\s*2|TRIWULAN\s*2|TRIWULAN\s*II\b|Q2|APRIL|APR\b|MEI\b|MAY\b|JUNI|JUN\b)/.test(clean)) {
    return { quarter: 'Q2', year };
  }
  if (/\b(TW\s*3|TRIWULAN\s*3|TRIWULAN\s*III\b|Q3|JULI|JUL\b|AGUSTUS|AGU\b|AUG\b|SEPTEMBER|SEP\b)/.test(clean)) {
    return { quarter: 'Q3', year };
  }
  if (/\b(TW\s*4|TRIWULAN\s*4|TRIWULAN\s*IV\b|Q4|OKTOBER|OKT\b|OCT\b|NOVEMBER|NOV\b|DESEMBER|DES\b|DEC\b)/.test(clean)) {
    return { quarter: 'Q4', year };
  }
  return { quarter: 'Q1', year };
}

export function getStockOpnameQuarterLabel(quarter: StockOpnameQuarter): string {
  return STOCK_OPNAME_QUARTERS.find((q) => q.id === quarter)?.title || 'Triwulan 1 (Januari - Maret)';
}

export interface StockOpnameBoxPos {
  x: number;
  y: number;
  width?: number;
}

export interface StockOpnameMember {
  id: string;
  name: string;
  scheduleNote?: string;
}

export interface StockOpnameSubGroup {
  id: string;
  title: string;
  pelaksana: StockOpnameMember[];
  orientasi: StockOpnameMember[];
}

export interface StockOpnameUnit {
  id: string;
  columnIndex: 1 | 2 | 3 | 4 | 5;
  order: number;
  title: string;
  pjName: string;
  pelaksanaLabel: string;
  subGroups: StockOpnameSubGroup[];
  accentColor?: string;
  posX?: number;
  posY?: number;
  width?: number;
}

export interface StockOpnamePlanItem {
  id: string;
  title: string;
  periodLabel: string;
  quarter?: StockOpnameQuarter;
  year?: number;
  templateId?: StockOpnameTemplateKey;
  colorConfig?: StockOpnameColorConfig;
  footerLabel: string;
  headRoleLabel: string;
  headName: string;
  headPos?: StockOpnameBoxPos;
  units: StockOpnameUnit[];
  notesTitle: string;
  notes: string[];
  notesColumnIndex: 1 | 2 | 3 | 4 | 5;
  notesPos?: StockOpnameBoxPos;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export const STOCK_OPNAME_CANVAS_WIDTH = 1160;

export function estimateStockOpnameUnitHeight(unit: StockOpnameUnit): number {
  let maxSgHeight = 0;
  const groups = unit.subGroups && unit.subGroups.length > 0 ? unit.subGroups : [];
  for (const sg of groups) {
    let h = groups.length > 1 && sg.title ? 26 : 0;
    const pelCount = Math.max(1, sg.pelaksana?.length || 0);
    // 26px per member row + 14px padding + 34px "Tambah Pelaksana" row
    h += pelCount * 26 + 48;
    // Orientasi bucket (always rendered for admins; includes "Tambah Orientasi" button)
    h += 34;
    if (sg.orientasi && sg.orientasi.length > 0) {
      h += 24;
      for (const m of sg.orientasi) {
        const noteLines = m.scheduleNote ? m.scheduleNote.split('·').length : 0;
        h += 24 + noteLines * 16;
      }
      h += 10;
    }
    if (h > maxSgHeight) maxSgHeight = h;
  }
  const headerH = 30 + (unit.pjName?.trim() ? 26 : 0) + 24;
  return headerH + Math.max(96, maxSgHeight);
}

export function computeDefaultStockOpnamePositions(plan: StockOpnamePlanItem): {
  headPos: Required<StockOpnameBoxPos>;
  notesPos: Required<StockOpnameBoxPos>;
  unitPosById: Record<string, Required<StockOpnameBoxPos>>;
} {
  const colSpecs: Record<1 | 2 | 3 | 4 | 5, { x: number; width: number }> = {
    1: { x: 16, width: 208 },
    2: { x: 240, width: 204 },
    3: { x: 460, width: 256 },
    4: { x: 732, width: 200 },
    5: { x: 948, width: 196 },
  };

  const headPos: Required<StockOpnameBoxPos> = {
    x: 454,
    y: 10,
    width: 252,
  };

  const colY: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 86,
    2: 86,
    3: 86,
    4: 86,
    5: 86,
  };

  const unitPosById: Record<string, Required<StockOpnameBoxPos>> = {};
  const sorted = [...(plan.units || [])].sort(
    (a, b) => a.columnIndex - b.columnIndex || a.order - b.order
  );

  for (const unit of sorted) {
    const col = unit.columnIndex >= 1 && unit.columnIndex <= 5 ? unit.columnIndex : 1;
    const spec = colSpecs[col];
    const w =
      unit.subGroups.length > 1 ? Math.max(spec.width, 256) : spec.width;
    unitPosById[unit.id] = {
      x: spec.x,
      y: colY[col],
      width: w,
    };
    colY[col] += estimateStockOpnameUnitHeight(unit) + 26;
  }

  const noteCol =
    plan.notesColumnIndex >= 1 && plan.notesColumnIndex <= 5
      ? plan.notesColumnIndex
      : 3;
  const noteSpec = colSpecs[noteCol];
  const notesPos: Required<StockOpnameBoxPos> = {
    x: noteSpec.x,
    y: colY[noteCol],
    width: noteSpec.width,
  };

  return { headPos, notesPos, unitPosById };
}

export function buildDefaultStockOpnameMaret2025Template(): Omit<
  StockOpnamePlanItem,
  'createdByUid' | 'createdByName' | 'createdAt' | 'updatedAt'
> {
  return {
    id: 'so_maret_2025',
    title: 'STOCK OPNAME',
    periodLabel: 'MARET 2025',
    quarter: 'Q1',
    year: 2025,
    templateId: 'classic-5',
    colorConfig: { ...STOCK_OPNAME_COLOR_PRESETS[0].colors },
    footerLabel: 'Farmasi 2025',
    headRoleLabel: 'Ka. Instalasi Farmasi',
    headName: 'Gina Dwi Lukasa',
    notesTitle: 'NOTE :',
    notesColumnIndex: 3,
    notes: [
      'Pelaksanaan Stok Opname: (jumat-sabtu) tanggal 21-22 Maret 2025.',
      'Periksa Troly Emergensy: tanggal 21 Maret 2025.',
      'Entry: 23 Maret 2025',
      'Batas Permintaan Barang ke Gudang: (Kamis) 20 Maret 2025. Untuk Depo IGD (Jumat) 21 Maret 2025 (maksimal pukul 09.00)',
    ],
    units: [
      {
        id: 'sou_gudang_farmasi',
        columnIndex: 1,
        order: 1,
        title: 'PJ. Gudang Farmasi',
        pjName: 'Dera Ariani',
        pelaksanaLabel: 'Pelakasana SO',
        subGroups: [
          {
            id: 'sosg_gudang_main',
            title: '',
            pelaksana: [
              { id: 'som_gf_1', name: 'Dera Ariani' },
              { id: 'som_gf_2', name: 'Ati Maryanti' },
              { id: 'som_gf_3', name: 'Munif Asakur' },
              { id: 'som_gf_4', name: 'Yadi Chayadi 2' },
              { id: 'som_gf_5', name: 'Didi Karsono' },
              { id: 'som_gf_6', name: 'Ika Rahmawati' },
              { id: 'som_gf_7', name: 'Ela Nurlaela' },
              { id: 'som_gf_8', name: 'Suratminingsih' },
              { id: 'som_gf_9', name: 'Bayu Purwantoro' },
              { id: 'som_gf_10', name: 'Satrio Nurdianto' },
              { id: 'som_gf_11', name: 'Ina Indiani' },
            ],
            orientasi: [
              {
                id: 'som_gf_o1',
                name: 'Asri',
                scheduleNote: "( Jum'at - Sabtu ) · Dinas Pagi",
              },
              {
                id: 'som_gf_o2',
                name: 'Zahra',
                scheduleNote: "( Jum'at - Sabtu ) · Dinas Pagi",
              },
            ],
          },
        ],
      },
      {
        id: 'sou_depo_irk',
        columnIndex: 2,
        order: 1,
        title: 'PJ. Depo Irk',
        pjName: 'Ria Yusriani M',
        pelaksanaLabel: 'PELAKSANA SO',
        subGroups: [
          {
            id: 'sosg_irk_main',
            title: '',
            pelaksana: [
              { id: 'som_irk_1', name: 'Ria Yusriani M' },
              { id: 'som_irk_2', name: 'Vera Resy S' },
            ],
            orientasi: [],
          },
        ],
      },
      {
        id: 'sou_depo_melati',
        columnIndex: 2,
        order: 2,
        title: 'PJ. Depo Melati',
        pjName: 'Riki Hamdan',
        pelaksanaLabel: 'PELAKSANA SO',
        subGroups: [
          {
            id: 'sosg_melati_main',
            title: '',
            pelaksana: [
              { id: 'som_mel_1', name: 'Riki Hamdan' },
              { id: 'som_mel_2', name: 'Efi Afiah' },
              { id: 'som_mel_3', name: 'Rani Hendiani' },
            ],
            orientasi: [],
          },
        ],
      },
      {
        id: 'sou_depo_flamboyan',
        columnIndex: 2,
        order: 3,
        title: 'PJ. Depo Flamboyan',
        pjName: 'Sekar Ayu W',
        pelaksanaLabel: 'PELAKSANA SO',
        subGroups: [
          {
            id: 'sosg_flam_main',
            title: '',
            pelaksana: [{ id: 'som_flam_1', name: 'Epi Siti Aisyah' }],
            orientasi: [],
          },
        ],
      },
      {
        id: 'sou_igd_ok',
        columnIndex: 3,
        order: 1,
        title: 'PJ. IGD dan OK',
        pjName: 'Ria Yusriani M',
        pelaksanaLabel: 'PELAKSANA SO',
        subGroups: [
          {
            id: 'sosg_igd',
            title: 'IGD',
            pelaksana: [
              { id: 'som_igd_1', name: 'LINGGA' },
              { id: 'som_igd_2', name: 'FAHROJI' },
              { id: 'som_igd_3', name: 'EGI' },
              { id: 'som_igd_4', name: 'AHMAD' },
              { id: 'som_igd_5', name: 'MILLA' },
              { id: 'som_igd_6', name: 'FAJRIN' },
              { id: 'som_igd_7', name: 'ALIF' },
              { id: 'som_igd_8', name: 'KINKIN' },
              { id: 'som_igd_9', name: 'RIFKY' },
            ],
            orientasi: [
              { id: 'som_igd_o1', name: 'Noris' },
              { id: 'som_igd_o2', name: 'Fikri' },
            ],
          },
          {
            id: 'sosg_ok',
            title: 'OK',
            pelaksana: [
              { id: 'som_ok_1', name: 'ERNI' },
              { id: 'som_ok_2', name: 'BAYU NUSWANTORO' },
              { id: 'som_ok_3', name: 'ELINA' },
              { id: 'som_ok_4', name: 'RAHMA' },
              { id: 'som_ok_5', name: 'REGA' },
            ],
            orientasi: [],
          },
        ],
      },
      {
        id: 'sou_edelweis',
        columnIndex: 4,
        order: 1,
        title: 'PJ. Edelweis',
        pjName: 'Sekar Ayu W',
        pelaksanaLabel: 'PELAKSANA SO',
        subGroups: [
          {
            id: 'sosg_edel_main',
            title: '',
            pelaksana: [
              { id: 'som_ed_1', name: 'Sekar Ayu W' },
              { id: 'som_ed_2', name: 'Ratnawati' },
              { id: 'som_ed_3', name: 'Nuryanah' },
              { id: 'som_ed_4', name: 'Yolanda' },
            ],
            orientasi: [
              { id: 'som_ed_o1', name: 'Rifa Sofiatul Huda' },
              { id: 'som_ed_o2', name: 'Ade Apriliani' },
            ],
          },
        ],
      },
      {
        id: 'sou_depo_dahlia',
        columnIndex: 4,
        order: 2,
        title: 'PJ. Depo Dahlia',
        pjName: 'Nilla Dahniar',
        pelaksanaLabel: 'PELAKSANA SO',
        subGroups: [
          {
            id: 'sosg_dahlia_main',
            title: '',
            pelaksana: [
              { id: 'som_dah_1', name: 'Nilla Dahniar' },
              { id: 'som_dah_2', name: 'Nurlita Ekawati Putri' },
            ],
            orientasi: [],
          },
        ],
      },
      {
        id: 'sou_seksi_akomodasi',
        columnIndex: 4,
        order: 3,
        title: 'Seksi Akomodasi',
        pjName: '',
        pelaksanaLabel: 'PELAKSANA SO',
        subGroups: [
          {
            id: 'sosg_akomodasi_main',
            title: '',
            pelaksana: [
              { id: 'som_ako_1', name: 'YADI cahyadi 1' },
              { id: 'som_ako_2', name: 'EKA HIZIR M' },
              { id: 'som_ako_3', name: 'M IQBAL NOOR' },
            ],
            orientasi: [],
          },
        ],
      },
      {
        id: 'sou_rawat_jalan',
        columnIndex: 5,
        order: 1,
        title: 'PJ. Rawat Jalan',
        pjName: 'Dian Permana',
        pelaksanaLabel: 'PELAKSANA SO',
        subGroups: [
          {
            id: 'sosg_rajal_main',
            title: '',
            pelaksana: [
              { id: 'som_rj_1', name: 'Dian Permana' },
              { id: 'som_rj_2', name: 'Riva T.S' },
              { id: 'som_rj_3', name: 'Wulan Puspitasari' },
              { id: 'som_rj_4', name: 'Yeni Erviani' },
              { id: 'som_rj_5', name: 'Reyhan Gyannabil' },
              { id: 'som_rj_6', name: 'Randi Gilang' },
              { id: 'som_rj_7', name: 'Eko Teguh S' },
              { id: 'som_rj_8', name: 'Fery Permana' },
              { id: 'som_rj_9', name: 'Mutiara' },
              { id: 'som_rj_10', name: 'Sintia F' },
            ],
            orientasi: [
              { id: 'som_rj_o1', name: 'Cica', scheduleNote: '( Sabtu )' },
              { id: 'som_rj_o2', name: 'Felia', scheduleNote: '( Sabtu )' },
            ],
          },
        ],
      },
    ],
  };
}

export interface StockOpnameAssignmentDetail {
  planId: string;
  periodLabel: string;
  unitId: string;
  unitTitle: string;
  subGroupTitle: string;
  role: StockOpnameRoleType;
  scheduleNote: string;
}

export interface StockOpnamePersonRecapRow {
  key: string;
  displayName: string;
  roles: StockOpnameRoleType[];
  assignments: StockOpnameAssignmentDetail[];
  assignmentCount: number;
  unitNames: string[];
  hasMultipleUnits: boolean;
}

export interface StockOpnameUnitRecapRow {
  unitId: string;
  columnIndex: number;
  order: number;
  unitTitle: string;
  pjName: string;
  subGroupLabels: string[];
  pelaksanaCount: number;
  orientasiCount: number;
  uniquePeopleCount: number;
  pelaksanaNames: string[];
  orientasiNames: string[];
}

export interface StockOpnameRecapSummary {
  totalUnits: number;
  uniquePersonnelCount: number;
  totalAssignmentsCount: number;
  totalPjSlots: number;
  totalPelaksanaSlots: number;
  totalOrientasiSlots: number;
  multiUnitCount: number;
  personRows: StockOpnamePersonRecapRow[];
  unitRows: StockOpnameUnitRecapRow[];
}

function normalizeSoPersonKey(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function computeStockOpnameRecap(
  plans: StockOpnamePlanItem[]
): StockOpnameRecapSummary {
  const personMap = new Map<
    string,
    {
      displayName: string;
      roles: Set<StockOpnameRoleType>;
      assignments: StockOpnameAssignmentDetail[];
    }
  >();
  const unitRows: StockOpnameUnitRecapRow[] = [];
  let totalPjSlots = 0;
  let totalPelaksanaSlots = 0;
  let totalOrientasiSlots = 0;

  const pushPerson = (
    rawName: string,
    detail: StockOpnameAssignmentDetail
  ) => {
    const clean = String(rawName || '').trim();
    if (!clean) return;
    const key = normalizeSoPersonKey(clean);
    let bucket = personMap.get(key);
    if (!bucket) {
      bucket = {
        displayName: clean,
        roles: new Set<StockOpnameRoleType>(),
        assignments: [],
      };
      personMap.set(key, bucket);
    } else if (
      bucket.displayName === bucket.displayName.toUpperCase() &&
      clean !== clean.toUpperCase()
    ) {
      // Prefer mixed-case display name when available
      bucket.displayName = clean;
    }
    bucket.roles.add(detail.role);
    bucket.assignments.push(detail);
  };

  for (const plan of plans) {
    if (plan.headName && plan.headName.trim()) {
      pushPerson(plan.headName, {
        planId: plan.id,
        periodLabel: plan.periodLabel,
        unitId: 'head',
        unitTitle: plan.headRoleLabel || 'Ka. Instalasi Farmasi',
        subGroupTitle: '',
        role: 'Ka. Instalasi',
        scheduleNote: '',
      });
    }

    const sortedUnits = [...(plan.units || [])].sort(
      (a, b) => a.columnIndex - b.columnIndex || a.order - b.order
    );

    for (const unit of sortedUnits) {
      const unitUnique = new Set<string>();
      const pelaksanaNames: string[] = [];
      const orientasiNames: string[] = [];
      const subGroupLabels: string[] = [];
      let unitPelaksanaCount = 0;
      let unitOrientasiCount = 0;

      if (unit.pjName && unit.pjName.trim()) {
        totalPjSlots += 1;
        unitUnique.add(normalizeSoPersonKey(unit.pjName));
        pushPerson(unit.pjName, {
          planId: plan.id,
          periodLabel: plan.periodLabel,
          unitId: unit.id,
          unitTitle: unit.title,
          subGroupTitle: '',
          role: 'PJ',
          scheduleNote: '',
        });
      }

      for (const sg of unit.subGroups || []) {
        if (sg.title && sg.title.trim()) {
          subGroupLabels.push(sg.title.trim());
        }
        for (const mem of sg.pelaksana || []) {
          const clean = (mem.name || '').trim();
          if (!clean) continue;
          unitPelaksanaCount += 1;
          totalPelaksanaSlots += 1;
          unitUnique.add(normalizeSoPersonKey(clean));
          pelaksanaNames.push(sg.title ? `${clean} (${sg.title})` : clean);
          pushPerson(clean, {
            planId: plan.id,
            periodLabel: plan.periodLabel,
            unitId: unit.id,
            unitTitle: unit.title,
            subGroupTitle: sg.title || '',
            role: 'Pelaksana SO',
            scheduleNote: (mem.scheduleNote || '').trim(),
          });
        }
        for (const mem of sg.orientasi || []) {
          const clean = (mem.name || '').trim();
          if (!clean) continue;
          unitOrientasiCount += 1;
          totalOrientasiSlots += 1;
          unitUnique.add(normalizeSoPersonKey(clean));
          const noteSuffix = mem.scheduleNote ? ` — ${mem.scheduleNote}` : '';
          orientasiNames.push(
            sg.title ? `${clean} (${sg.title}${noteSuffix})` : `${clean}${noteSuffix}`
          );
          pushPerson(clean, {
            planId: plan.id,
            periodLabel: plan.periodLabel,
            unitId: unit.id,
            unitTitle: unit.title,
            subGroupTitle: sg.title || '',
            role: 'Orientasi',
            scheduleNote: (mem.scheduleNote || '').trim(),
          });
        }
      }

      unitRows.push({
        unitId: unit.id,
        columnIndex: unit.columnIndex,
        order: unit.order,
        unitTitle: plans.length > 1 ? `${unit.title} (${plan.periodLabel})` : unit.title,
        pjName: unit.pjName || '-',
        subGroupLabels,
        pelaksanaCount: unitPelaksanaCount,
        orientasiCount: unitOrientasiCount,
        uniquePeopleCount: unitUnique.size,
        pelaksanaNames,
        orientasiNames,
      });
    }
  }

  const roleOrder: Record<StockOpnameRoleType, number> = {
    'Ka. Instalasi': 1,
    PJ: 2,
    'Pelaksana SO': 3,
    Orientasi: 4,
  };

  const personRows: StockOpnamePersonRecapRow[] = Array.from(personMap.entries())
    .map(([key, bucket]) => {
      const roles = Array.from(bucket.roles).sort((a, b) => roleOrder[a] - roleOrder[b]);
      const unitNames = Array.from(new Set(bucket.assignments.map((a) => a.unitTitle)));
      return {
        key,
        displayName: bucket.displayName,
        roles,
        assignments: bucket.assignments,
        assignmentCount: bucket.assignments.length,
        unitNames,
        hasMultipleUnits: unitNames.length > 1 || bucket.assignments.length > 1,
      };
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id'));

  return {
    totalUnits: unitRows.length,
    uniquePersonnelCount: personRows.length,
    totalAssignmentsCount: personRows.reduce((s, r) => s + r.assignmentCount, 0),
    totalPjSlots,
    totalPelaksanaSlots,
    totalOrientasiSlots,
    multiUnitCount: personRows.filter((r) => r.unitNames.length > 1).length,
    personRows,
    unitRows,
  };
}

export type NotulenLetterCategory =
  | 'undangan'
  | 'pemanggilan'
  | 'notulen'
  | 'surat_umum';

export type NotulenKopLogoVariant = 'official_banner' | 'purwakarta' | 'bayu_asih' | 'none';

export const OFFICIAL_BAYU_ASIH_KOP_IMAGE = '/assets/aistudio/KOP_BAYU_ASIH.PDF_7f8b2939.png';

/**
 * Ukuran baku KOP Surat resmi RSUD Bayu Asih pada kertas A4 (170mm x 39mm, rasio asli 767:176).
 * Konsisten di pratinjau A4, cetak browser, ekspor Word (.doc), dan ekspor PDF (482pt x 111pt).
 */
export const OFFICIAL_KOP_BAKU_WIDTH_MM = 170;
export const OFFICIAL_KOP_BAKU_HEIGHT_MM = 39;
export const OFFICIAL_KOP_BAKU_WIDTH_PX = 642;
export const OFFICIAL_KOP_BAKU_HEIGHT_PX = 147;

export type SuratFolderType = 'masuk' | 'keluar';

export interface SuratAttachmentInfo {
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface SuratRegisterItem {
  id: string;
  folderType: SuratFolderType;
  tanggalSurat: string;
  noSurat: string;
  judulSurat: string;
  lampiran: string;
  keterangan: string;
  attachment?: SuratAttachmentInfo | null;
  linkedLetterId?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface SuratRegisterPayload {
  id?: string;
  folderType: SuratFolderType;
  tanggalSurat: string;
  noSurat: string;
  judulSurat: string;
  lampiran: string;
  keterangan: string;
  linkedLetterId?: string;
  file?: File | null;
  clearAttachment?: boolean;
}

export interface NotulenKopConfig {
  instansiParent: string;
  instansiName: string;
  unitName: string;
  address: string;
  contactLine: string;
  websiteLine: string;
  logoVariant: NotulenKopLogoVariant;
}

export interface NotulenScheduleRow {
  id: string;
  hariTanggal: string;
  waktu: string;
  kegiatan: string;
  pemateri: string;
  keterangan: string;
}

export interface NotulenParticipantRow {
  id: string;
  namaLengkap: string;
  nip: string;
  unitKerja: string;
}

export interface NotulenLetterItem {
  id: string;
  category: NotulenLetterCategory;
  status: 'draft' | 'final';
  kop: NotulenKopConfig;
  tempatTanggal: string;
  nomor: string;
  sifat: string;
  lampiran: string;
  hal: string;
  kepadaYth: string;
  kepadaDi: string;
  bodyHtml: string;
  closingText: string;
  signerTitle: string;
  signerName: string;
  signerNip: string;
  tembusan: string[];
  footerNote: string;
  fontSizePt: 11 | 12;
  includeScheduleAttachment: boolean;
  scheduleAttachmentTitle: string;
  scheduleAttachmentNote: string;
  scheduleRows: NotulenScheduleRow[];
  includeParticipantsAttachment: boolean;
  participantsAttachmentTitle: string;
  participantsGroupLabel: string;
  participantsGroupDates: string;
  participantsGroupLink: string;
  participantsRows: NotulenParticipantRow[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type NotulenLetterPayload = Omit<
  NotulenLetterItem,
  'id' | 'createdByUid' | 'createdByName' | 'createdAt' | 'updatedAt'
> & { id?: string };

export const DEFAULT_BAYU_ASIH_KOP: NotulenKopConfig = {
  instansiParent: 'PEMERINTAH KABUPATEN PURWAKARTA',
  instansiName: 'RSUD "BAYU ASIH"',
  unitName: '',
  address: 'Jalan Veteran Nomor 39, Purwakarta, Jawa Barat 41115',
  contactLine: 'Telepon : (0264) 200100',
  websiteLine: 'Laman www.rsba.or.id, Pos-el rsud.bayuasih@gmail.com',
  logoVariant: 'official_banner',
};

export const NOTULEN_CATEGORY_LABELS: Record<NotulenLetterCategory, string> = {
  undangan: 'Undangan Rapat',
  pemanggilan: 'Pemanggilan / Pemberitahuan',
  notulen: 'Notulen Rapat',
  surat_umum: 'Surat Dinas',
};

/**
 * Sanitizes rich letter HTML strictly to safe inline/structural formatting tags.
 * Strips scripts, iframes, objects, event handlers, and non-http(s) URLs.
 */
export function sanitizeNotulenBodyHtml(rawHtml: string): string {
  const input = String(rawHtml || '').slice(0, 120000);
  if (!input.trim()) return '<p></p>';

  // Strip dangerous block tags including their inner contents
  let cleaned = input
    .replace(/<\s*(script|style|iframe|object|embed|form|input|button|textarea|select|svg|math|meta|link|base)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|form|input|button|textarea|select|svg|math|meta|link|base)\b[^>]*\/?\s*>/gi, '');

  const allowedTags = new Set([
    'p',
    'div',
    'br',
    'b',
    'strong',
    'i',
    'em',
    'u',
    'ul',
    'ol',
    'li',
    'span',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'a',
    'hr',
  ]);

  cleaned = cleaned.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (full, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!allowedTags.has(tag)) return '';
    const isClosing = full.startsWith('</');
    if (isClosing) {
      if (tag === 'br' || tag === 'hr') return '';
      return `</${tag}>`;
    }

    const attrsOut: string[] = [];
    // Allow safe text-align & minimal table borders in inline style only
    const styleMatch = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(rawAttrs);
    if (styleMatch) {
      const rawStyle = styleMatch[1] ?? styleMatch[2] ?? '';
      const safeCssParts: string[] = [];
      const alignMatch = /\btext-align\s*:\s*(left|center|right|justify)\b/i.exec(rawStyle);
      if (alignMatch) {
        safeCssParts.push(`text-align:${alignMatch[1].toLowerCase()}`);
      }
      const indentMatch = /\bmargin-left\s*:\s*(\d{1,3}px)\b/i.exec(rawStyle);
      if (indentMatch) {
        safeCssParts.push(`margin-left:${indentMatch[1]}`);
      }
      if (safeCssParts.length > 0) {
        attrsOut.push(`style="${safeCssParts.join(';')}"`);
      }
    }

    const alignAttrMatch = /\balign\s*=\s*(?:"(left|center|right|justify)"|'(left|center|right|justify)'|(left|center|right|justify))/i.exec(
      rawAttrs
    );
    if (alignAttrMatch && !attrsOut.some((a) => a.startsWith('style='))) {
      const alignVal = (alignAttrMatch[1] || alignAttrMatch[2] || alignAttrMatch[3] || '').toLowerCase();
      if (alignVal) attrsOut.push(`style="text-align:${alignVal}"`);
    }

    if (tag === 'a') {
      const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(rawAttrs);
      const rawHref = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? '').trim();
      if (/^https?:\/\//i.test(rawHref)) {
        const safeHref = rawHref.replace(/["<>]/g, '');
        attrsOut.push(`href="${safeHref}"`);
        attrsOut.push('target="_blank"');
        attrsOut.push('rel="noopener noreferrer"');
      }
    }

    if (tag === 'ol') {
      const typeMatch = /\btype\s*=\s*(?:"([1aAiI])"|'([1aAiI])'|([1aAiI]))/.exec(rawAttrs);
      const tVal = typeMatch?.[1] || typeMatch?.[2] || typeMatch?.[3];
      if (tVal) attrsOut.push(`type="${tVal}"`);
    }

    const selfClose = tag === 'br' || tag === 'hr' ? ' /' : '';
    return `<${tag}${attrsOut.length ? ' ' + attrsOut.join(' ') : ''}${selfClose}>`;
  });

  return cleaned.trim() || '<p></p>';
}

export interface NotulenStarterTemplateMeta {
  id: string;
  label: string;
  description: string;
  category: NotulenLetterCategory;
  build: () => NotulenLetterPayload;
}

export function buildNotulenStarterTemplates(): NotulenStarterTemplateMeta[] {
  const year = new Date().getFullYear();
  return [
    {
      id: 'tpl_undangan_rapat',
      label: 'Surat Undangan Rapat',
      description:
        'Surat undangan rapat resmi RSUD Bayu Asih lengkap dengan blok Hari/Tanggal, Waktu, Tempat, Agenda, dan daftar lampiran undangan.',
      category: 'undangan',
      build: () => ({
        category: 'undangan',
        status: 'draft',
        kop: { ...DEFAULT_BAYU_ASIH_KOP },
        tempatTanggal: `Purwakarta, ${new Intl.DateTimeFormat('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }).format(new Date())}`,
        nomor: `800/    /Farmasi/${year}`,
        sifat: 'Penting',
        lampiran: 'Satu Berkas',
        hal: 'Undangan Rapat Koordinasi Instalasi Farmasi',
        kepadaYth: 'Yth. Daftar Terlampir\nSeluruh Staf Instalasi Farmasi RSUD Bayu Asih',
        kepadaDi: 'Purwakarta',
        bodyHtml: [
          '<p>Dengan hormat,</p>',
          '<p>Dalam rangka evaluasi pelayanan kefarmasian, pengendalian mutu, serta penyusunan jadwal kerja dan persiapan Stock Opname, bersama ini kami mengundang Bapak/Ibu untuk hadir pada rapat koordinasi yang akan dilaksanakan pada:</p>',
          '<table><tbody>',
          '<tr><td>Hari / Tanggal</td><td>:</td><td><b>Senin, ... ' + year + '</b></td></tr>',
          '<tr><td>Waktu</td><td>:</td><td>09.00 WIB s.d. selesai</td></tr>',
          '<tr><td>Tempat</td><td>:</td><td>Aula / Ruang Rapat Instalasi Farmasi RSUD Bayu Asih</td></tr>',
          '<tr><td>Agenda</td><td>:</td><td>1. Evaluasi Pelayanan Kefarmasian<br />2. Pembahasan Jadwal &amp; Stock Opname<br />3. Lain-lain</td></tr>',
          '</tbody></table>',
          '<p>Mengingat pentingnya acara tersebut, dimohon kehadiran Bapak/Ibu tepat pada waktunya. Untuk konfirmasi kehadiran dapat menghubungi narahubung Instalasi Farmasi.</p>',
        ].join(''),
        closingText:
          'Demikian surat undangan ini kami sampaikan, atas perhatian dan kerjasamanya diucapkan terima kasih.',
        signerTitle: 'Kepala Instalasi Farmasi\nRSUD Bayu Asih Kabupaten Purwakarta',
        signerName: 'Gina Dwi Lukasa, S.Farm., Apt.',
        signerNip: 'NIP. ........................................',
        tembusan: [
          'Direktur RSUD Bayu Asih Kabupaten Purwakarta;',
          'Kabid Pelayanan Medis & Penunjang;',
          'Arsip.',
        ],
        footerNote:
          'RSUD Bayu Asih Kabupaten Purwakarta — Instalasi Farmasi · Jl. Veteran No. 39 Purwakarta',
        fontSizePt: 12,
        includeScheduleAttachment: false,
        scheduleAttachmentTitle:
          'SUSUNAN ACARA RAPAT KOORDINASI INSTALASI FARMASI\nRSUD BAYU ASIH KABUPATEN PURWAKARTA',
        scheduleAttachmentNote:
          'Peserta dimohon hadir 15 menit sebelum rapat dimulai dan mengisi daftar hadir.',
        scheduleRows: [
          {
            id: 'sch_1',
            hariTanggal: 'Senin, ...',
            waktu: '09.00 - 09.15 WIB',
            kegiatan: 'Pembukaan dan Sambutan Kepala Instalasi',
            pemateri: 'Kepala Instalasi Farmasi',
            keterangan: 'Ruang Rapat Farmasi',
          },
          {
            id: 'sch_2',
            hariTanggal: 'Senin, ...',
            waktu: '09.15 - 10.30 WIB',
            kegiatan: 'Pembahasan Evaluasi Pelayanan & Rencana Kerja',
            pemateri: 'PJ Depo / Gudang',
            keterangan: 'Diskusi & Notulensi',
          },
        ],
        includeParticipantsAttachment: true,
        participantsAttachmentTitle:
          'DAFTAR UNDANGAN RAPAT KOORDINASI\nINSTALASI FARMASI RSUD BAYU ASIH',
        participantsGroupLabel: 'Unit / Kelompok : Instalasi Farmasi RSUD Bayu Asih',
        participantsGroupDates: `Hari / Tanggal : Senin, ... ${year} (Pukul 09.00 WIB - selesai)`,
        participantsGroupLink: '',
        participantsRows: [
          {
            id: 'prt_1',
            namaLengkap: 'Gina Dwi Lukasa, S.Farm., Apt.',
            nip: '—',
            unitKerja: 'RSUD BAYU ASIH — INSTALASI FARMASI',
          },
          {
            id: 'prt_2',
            namaLengkap: 'Dera Ariani, S.Farm., Apt.',
            nip: '—',
            unitKerja: 'RSUD BAYU ASIH — GUDANG FARMASI',
          },
          {
            id: 'prt_3',
            namaLengkap: 'Ria Yusriani Mardja, S.Si., Apt.',
            nip: '—',
            unitKerja: 'RSUD BAYU ASIH — DEPO FARMASI',
          },
        ],
      }),
    },
    {
      id: 'tpl_pemanggilan_pdf',
      label: 'Pemanggilan / Pemberitahuan (Gaya PDF)',
      description:
        'Template identik dengan surat pemanggilan peserta: Nomor/Sifat/Lampiran/Hal, tautan grup, narahubung, Lampiran I Jadwal, dan Lampiran II Daftar Peserta.',
      category: 'pemanggilan',
      build: () => ({
        category: 'pemanggilan',
        status: 'draft',
        kop: { ...DEFAULT_BAYU_ASIH_KOP },
        tempatTanggal: `Purwakarta, ${new Intl.DateTimeFormat('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }).format(new Date())}`,
        nomor: `800.2.1/    -Farmasi/${year}`,
        sifat: 'Segera',
        lampiran: 'Satu Berkas',
        hal: `Pemanggilan Peserta Sosialisasi / Pelatihan Internal\nRSUD Bayu Asih Tahun ${year}`,
        kepadaYth: 'Yth. Daftar Terlampir',
        kepadaDi: 'Purwakarta',
        bodyHtml: [
          `<p>Menindaklanjuti program peningkatan mutu dan kompetensi tenaga kesehatan di lingkungan RSUD Bayu Asih Kabupaten Purwakarta Tahun ${year}, bersama ini kami sampaikan daftar peserta dan jadwal pelaksanaan kegiatan sesuai rincian terlampir.</p>`,
          '<p>Kegiatan diselenggarakan secara <i>Blended Learning</i> (tatap muka dan daring) dengan memanfaatkan materi pembelajaran serta sesi diskusi interaktif sesuai jadwal terlampir.</p>',
          '<p>Untuk kemudahan komunikasi antara Panitia Penyelenggara dan Peserta dimohon kepada para Peserta dapat masuk/ <i>join</i> ke WhatsApp Group melalui tautan/ <i>link</i>, sebagai berikut:</p>',
          '<ol type="a">',
          '<li>Kelompok / Sesi 1 : <a href="https://s.id/BayuAsih-Sesi-1" target="_blank" rel="noopener noreferrer">https://s.id/BayuAsih-Sesi-1</a></li>',
          '<li>Kelompok / Sesi 2 : <a href="https://s.id/BayuAsih-Sesi-2" target="_blank" rel="noopener noreferrer">https://s.id/BayuAsih-Sesi-2</a></li>',
          '</ol>',
          '<p>Hal-hal lain terkait penyelenggaraan kegiatan dapat menghubungi narahubung Instalasi Farmasi RSUD Bayu Asih Kabupaten Purwakarta.</p>',
        ].join(''),
        closingText:
          'Demikian untuk menjadi maklum, atas perhatian dan kerjasamanya diucapkan terima kasih.',
        signerTitle: 'Kepala Instalasi Farmasi\nRSUD Bayu Asih Kabupaten Purwakarta',
        signerName: 'Gina Dwi Lukasa, S.Farm., Apt.',
        signerNip: 'NIP. ........................................',
        tembusan: [
          'Direktur RSUD Bayu Asih Kabupaten Purwakarta;',
          'Kepala Bagian Tata Usaha RSUD Bayu Asih;',
        ],
        footerNote:
          'Sesuai ketentuan tata naskah dinas RSUD Bayu Asih Kabupaten Purwakarta, dokumen ini sah digunakan sebagai arsip internal.',
        fontSizePt: 11,
        includeScheduleAttachment: true,
        scheduleAttachmentTitle: `JADWAL PENYELENGGARAAN KEGIATAN\nINSTALASI FARMASI RSUD BAYU ASIH TAHUN ${year}`,
        scheduleAttachmentNote:
          '1. Tautan rapat daring akan disampaikan lebih lanjut pada WhatsApp Grup para Peserta.',
        scheduleRows: [
          {
            id: 'sch_p1',
            hariTanggal: `Senin, ... ${year}`,
            waktu: '08.30 - selesai',
            kegiatan: 'Pembukaan dan Penjelasan Program Kegiatan',
            pemateri: 'Kepala Instalasi Farmasi',
            keterangan: 'Seluruh Peserta (Main Room)',
          },
          {
            id: 'sch_p2',
            hariTanggal: `Selasa, ... ${year}`,
            waktu: '08.00 - 09.30 WIB',
            kegiatan: 'Materi 1 — Tata Kelola & Mutu Pelayanan Publik',
            pemateri: 'Narasumber Internal',
            keterangan: 'Daring / Aula RSUD Bayu Asih',
          },
          {
            id: 'sch_p3',
            hariTanggal: `Selasa, ... ${year}`,
            waktu: '09.45 - 11.15 WIB',
            kegiatan: 'Materi 2 — Evaluasi & Studi Kasus Unit Kerja',
            pemateri: 'Tim Mutu Farmasi',
            keterangan: 'Wajib Hadir',
          },
        ],
        includeParticipantsAttachment: true,
        participantsAttachmentTitle: `DAFTAR PESERTA KEGIATAN\nRSUD BAYU ASIH KABUPATEN PURWAKARTA TAHUN ${year}`,
        participantsGroupLabel: 'Kelompok / Angkatan 1',
        participantsGroupDates: `Tanggal Penyelenggaraan : ... ${year}`,
        participantsGroupLink: 'https://s.id/BayuAsih-Sesi-1',
        participantsRows: [
          {
            id: 'prtp_1',
            namaLengkap: 'Reyhan Giyannabil, S.Farm., Apt',
            nip: '199406242024211012',
            unitKerja: 'RSUD BAYU ASIH',
          },
          {
            id: 'prtp_2',
            namaLengkap: 'Wulan Puspitasari, S.Farm., Apt',
            nip: '198709092024212010',
            unitKerja: 'RSUD BAYU ASIH',
          },
          {
            id: 'prtp_3',
            namaLengkap: 'Ati Maryati, S.Farm., Apt',
            nip: '—',
            unitKerja: 'RSUD BAYU ASIH',
          },
        ],
      }),
    },
    {
      id: 'tpl_notulen_rapat',
      label: 'Notulen Rapat (UMAN)',
      description:
        'Catatan hasil rapat resmi RSUD Bayu Asih berisi pimpinan rapat, pembahasan agenda, keputusan, dan rencana tindak lanjut.',
      category: 'notulen',
      build: () => ({
        category: 'notulen',
        status: 'draft',
        kop: { ...DEFAULT_BAYU_ASIH_KOP },
        tempatTanggal: `Purwakarta, ${new Intl.DateTimeFormat('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }).format(new Date())}`,
        nomor: `NOT/    /Farmasi/${year}`,
        sifat: 'Biasa',
        lampiran: 'Daftar Hadir',
        hal: 'Notulen Rapat Rutin Instalasi Farmasi',
        kepadaYth: 'Yth. Kepala Instalasi Farmasi & Seluruh Staf',
        kepadaDi: 'Purwakarta',
        bodyHtml: [
          '<p><b>I. PELAKSANAAN RAPAT</b></p>',
          '<table><tbody>',
          '<tr><td>Hari / Tanggal</td><td>:</td><td>...</td></tr>',
          '<tr><td>Waktu</td><td>:</td><td>09.00 WIB s.d. selesai</td></tr>',
          '<tr><td>Tempat</td><td>:</td><td>Ruang Rapat Instalasi Farmasi RSUD Bayu Asih</td></tr>',
          '<tr><td>Pimpinan Rapat</td><td>:</td><td>Kepala Instalasi Farmasi</td></tr>',
          '<tr><td>Notulis</td><td>:</td><td>...</td></tr>',
          '</tbody></table>',
          '<p><b>II. HASIL PEMBAHASAN &amp; KEPUTUSAN RAPAT</b></p>',
          '<ol>',
          '<li>Pembukaan rapat dan arahan terkait disiplin pelayanan serta ketertiban administrasi unit depo.</li>',
          '<li>Evaluasi ketersediaan perbekalan farmasi dan tindak lanjut persiapan stock opname triwulan.</li>',
          '<li>Penetapan penanggung jawab dan batas waktu penyelesaian tindak lanjut masing-masing depo.</li>',
          '</ol>',
          '<p><b>III. RENCANA TINDAK LANJUT</b></p>',
          '<ul>',
          '<li>Setiap penanggung jawab depo melaporkan rekap kendala paling lambat hari Jumat pukul 14.00 WIB.</li>',
          '<li>Jadwal jaga dan ketidakhadiran pegawai diperbarui secara berkala melalui portal internal.</li>',
          '</ul>',
        ].join(''),
        closingText:
          'Demikian notulen rapat ini dibuat untuk dipergunakan sebagaimana mestinya.',
        signerTitle: 'Mengetahui,\nKepala Instalasi Farmasi RSUD Bayu Asih',
        signerName: 'Gina Dwi Lukasa, S.Farm., Apt.',
        signerNip: 'NIP. ........................................',
        tembusan: ['Arsip Instalasi Farmasi RSUD Bayu Asih.'],
        footerNote:
          'RSUD Bayu Asih Kabupaten Purwakarta — Dokumen Notulen Rapat (UMAN)',
        fontSizePt: 11,
        includeScheduleAttachment: false,
        scheduleAttachmentTitle: 'RINCIAN RENCANA TINDAK LANJUT RAPAT',
        scheduleAttachmentNote: '',
        scheduleRows: [],
        includeParticipantsAttachment: true,
        participantsAttachmentTitle: 'DAFTAR HADIR PESERTA RAPAT\nINSTALASI FARMASI RSUD BAYU ASIH',
        participantsGroupLabel: 'Unit Kerja : Instalasi Farmasi RSUD Bayu Asih',
        participantsGroupDates: `Tanggal Rapat : ... ${year}`,
        participantsGroupLink: '',
        participantsRows: [
          {
            id: 'prtn_1',
            namaLengkap: 'Gina Dwi Lukasa, S.Farm., Apt.',
            nip: '—',
            unitKerja: 'RSUD BAYU ASIH — INSTALASI FARMASI',
          },
        ],
      }),
    },
    {
      id: 'tpl_surat_kosong',
      label: 'Surat Dinas Kosong',
      description:
        'Lembar kertas A4 kosong ber-KOP RSUD Bayu Asih bergaya MS Word untuk menyusun surat apa saja dari awal.',
      category: 'surat_umum',
      build: () => ({
        category: 'surat_umum',
        status: 'draft',
        kop: { ...DEFAULT_BAYU_ASIH_KOP },
        tempatTanggal: `Purwakarta, ${new Intl.DateTimeFormat('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }).format(new Date())}`,
        nomor: `800/    /Farmasi/${year}`,
        sifat: 'Biasa',
        lampiran: '-',
        hal: 'Perihal Surat',
        kepadaYth: 'Yth. Bapak/Ibu ...',
        kepadaDi: 'Purwakarta',
        bodyHtml: '<p>Tuliskan isi surat di sini...</p>',
        closingText:
          'Demikian surat ini disampaikan, atas perhatian dan kerjasamanya diucapkan terima kasih.',
        signerTitle: 'Kepala Instalasi Farmasi\nRSUD Bayu Asih Kabupaten Purwakarta',
        signerName: 'Nama Penandatangan',
        signerNip: 'NIP. ........................................',
        tembusan: [],
        footerNote:
          'RSUD Bayu Asih Kabupaten Purwakarta — Instalasi Farmasi',
        fontSizePt: 12,
        includeScheduleAttachment: false,
        scheduleAttachmentTitle: 'JADWAL KEGIATAN',
        scheduleAttachmentNote: '',
        scheduleRows: [],
        includeParticipantsAttachment: false,
        participantsAttachmentTitle: 'DAFTAR PESERTA',
        participantsGroupLabel: '',
        participantsGroupDates: '',
        participantsGroupLink: '',
        participantsRows: [],
      }),
    },
  ];
}

export interface UmanAttachedFileInfo {
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface UmanUndanganSection {
  tempatTanggal: string;
  nomor: string;
  sifat: string;
  lampiran: string;
  hal: string;
  kepadaYth: string;
  kepadaDi: string;
  openingText: string;
  hari: string;
  tanggal: string;
  waktu: string;
  acara: string;
  tempat: string;
  closingText: string;
  signerTitle: string;
  signerName: string;
  signerNip: string;
  footerNote: string;
}

export interface UmanAttendanceRow {
  id: string;
  namaPeserta: string;
  jabatan: string;
  unitDepo: string;
  hadir: boolean;
  signatureDataUrl: string;
}

export interface UmanPhotoItem {
  id: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  caption: string;
  uploadedAt: string;
}

export interface UmanMaterialItem {
  id: string;
  title: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  externalUrl: string;
  notes: string;
  uploadedAt: string;
}

export interface UmanPackageItem {
  id: string;
  title: string;
  meetingDate: string;
  status: 'draft' | 'final';
  linkedLetterId: string;
  includeUndanganInExport: boolean;
  undangan: UmanUndanganSection;
  undanganAttachmentFile: UmanAttachedFileInfo | null;
  includeAttendanceInExport: boolean;
  attendanceTitle: string;
  attendanceSubtitle: string;
  attendanceHariTanggal: string;
  attendanceWaktu: string;
  attendanceTempat: string;
  attendanceAcara: string;
  attendancePimpinan: string;
  attendanceRows: UmanAttendanceRow[];
  attendanceSignerLocationDate: string;
  attendanceSignerRole: string;
  attendanceSignerName: string;
  attendanceFooterNote: string;
  includeNotulenInExport: boolean;
  notulenRapat: string;
  notulenHariTanggal: string;
  notulenWaktuPanggilan: string;
  notulenWaktuRapat: string;
  notulenAcara: string;
  notulenAnggota: string[];
  notulenKegiatan: string[];
  notulenPembahasanHtml: string;
  notulenKeputusanHtml: string;
  notulenSignerRole: string;
  notulenSignerName: string;
  notulenFooterNote: string;
  includeDocumentationInExport: boolean;
  documentationHeading: string;
  photos: UmanPhotoItem[];
  includeMaterialsInExport: boolean;
  materialsSummary: string;
  materials: UmanMaterialItem[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type UmanPackagePayload = Omit<
  UmanPackageItem,
  'id' | 'createdByUid' | 'createdByName' | 'createdAt' | 'updatedAt'
> & { id?: string };

export function buildBlankUmanPackage(masterEmployeeNames: string[] = []): UmanPackagePayload {
  const now = new Date();
  const year = now.getFullYear();
  const dateStr = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
  const weekdayStr = new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(now);
  const defaultParticipants = (
    masterEmployeeNames.length > 0
      ? masterEmployeeNames.slice(0, 5)
      : [
          'Gina Dwi Lukasa., S.Farm., Apt.',
          'Dera Ariani., S.Farm., Apt.',
          'Ria Yusriani Mardja., S.Si., Apt.',
          'Ati Maryati, S.Farm., Apt',
          'Riki Hamdan W, S.Farm., Apt.',
        ]
  ).map((name, i) => ({
    id: `att_${Date.now()}_${i}`,
    namaPeserta: name,
    jabatan: 'Apoteker / Staf Farmasi',
    unitDepo: 'Instalasi Farmasi',
    hadir: true,
    signatureDataUrl: '',
  }));

  return {
    title: 'Rapat Koordinasi Instalasi Farmasi',
    meetingDate: dateStr,
    status: 'draft',
    linkedLetterId: '',
    includeUndanganInExport: true,
    undangan: {
      tempatTanggal: `Purwakarta, ${dateStr}`,
      nomor: `KS.04/    /IFRS/${year}`,
      sifat: 'Biasa',
      lampiran: '-',
      hal: 'Undangan Rapat',
      kepadaYth: 'Yth. Para Koordinator Instalasi Farmasi\nRSUD Bayu Asih Purwakarta',
      kepadaDi: 'Tempat',
      openingText:
        'Bersama ini kami mengundang kehadiran Bapak/Ibu/Saudara/i pada pertemuan yang akan dilaksanakan pada :',
      hari: weekdayStr,
      tanggal: dateStr,
      waktu: '09.00 s.d. Selesai',
      acara: 'Rapat Koordinasi Instalasi Farmasi',
      tempat: 'Ruang Kepala Instalasi',
      closingText:
        'Mengingat pentingnya kegiatan tersebut, maka kami sangat mengharapkan komitmen kehadiran Bapak/Ibu/Saudara/i tepat pada waktunya.\nDemikian undangan ini disampaikan, atas kehadirannya sebelum dan sesudahnya diucapkan terima kasih.',
      signerTitle: 'Kepala Instalasi Farmasi\nRSUD Bayu Asih Kabupaten Purwakarta',
      signerName: 'Gina Dwi Lukasa, S.Farm., Apt',
      signerNip: 'Penata / III c',
      footerNote:
        'Instalasi Farmasi RSUD "BAYU ASIH" Kabupaten Purwakarta · Jl. Veteran Nomor 39, Purwakarta',
    },
    undanganAttachmentFile: null,
    includeAttendanceInExport: true,
    attendanceTitle: 'DAFTAR HADIR RAPAT',
    attendanceSubtitle: 'LAMPIRAN NOTULEN KEGIATAN',
    attendanceHariTanggal: `${weekdayStr}, ${dateStr}`,
    attendanceWaktu: '09:00 - 11:00 WIB',
    attendanceTempat: 'Ruang Kepala Instalasi',
    attendanceAcara: 'Rapat Koordinasi Instalasi Farmasi',
    attendancePimpinan: 'Gina Dwi Lukasa., S.Farm., Apt.',
    attendanceRows: defaultParticipants,
    attendanceSignerLocationDate: `Purwakarta, ${dateStr}`,
    attendanceSignerRole: 'Pimpinan Rapat / Notulis,',
    attendanceSignerName: 'Gina Dwi Lukasa., S.Farm., Apt.',
    attendanceFooterNote:
      'Instalasi Farmasi RSUD "BAYU ASIH" Kabupaten Purwakarta · Lampiran Notulen Rapat Resmi',
    includeNotulenInExport: true,
    notulenRapat: 'Instalasi Farmasi',
    notulenHariTanggal: `${weekdayStr}, ${dateStr}`,
    notulenWaktuPanggilan: '09.00 WIB',
    notulenWaktuRapat: '09.00 WIB - Selesai',
    notulenAcara: 'Rapat Koordinasi Instalasi Farmasi',
    notulenAnggota: defaultParticipants.map((p) => p.namaPeserta),
    notulenKegiatan: [
      'Pembukaan',
      'Presentasi dan Pembahasan Agenda Rapat',
      'Diskusi',
      'Penutup',
    ],
    notulenPembahasanHtml:
      '<ol><li>Pembahasan evaluasi pelaksanaan kegiatan dan tindak lanjut program kerja.</li></ol>',
    notulenKeputusanHtml:
      '<p><b>A. Judul Bagian Keputusan :</b></p><ol><li><b>Administrasi dan Pelaporan</b><ul><li>Menyusun dokumen sesuai kelompok kerja masing-masing.</li></ul></li></ol>',
    notulenSignerRole: 'Pimpinan Rapat',
    notulenSignerName: 'Gina Dwi Lukasa., S.Farm., Apt.',
    notulenFooterNote:
      'Instalasi Farmasi RSUD "BAYU ASIH" Kabupaten Purwakarta · Jl. Veteran Nomor 39, Purwakarta',
    includeDocumentationInExport: true,
    documentationHeading: `Foto Rapat Koordinasi Tanggal ${dateStr}`,
    photos: [],
    includeMaterialsInExport: true,
    materialsSummary: '',
    materials: [],
  };
}




