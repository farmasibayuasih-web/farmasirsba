import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import ExcelJS from 'exceljs';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { PDFDocument as PdfLibDocument } from 'pdf-lib';
import PDFDocument from 'pdfkit';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BOOTSTRAP_ADMIN_EMAIL = 'farmasibayuasih@gmail.com';
const PORT = Number(process.env.PORT) || 3000;
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

interface FirebaseConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig: FirebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));

const STORAGE_ROOT = path.join(__dirname, 'storage');
const FILES_DIR = path.join(STORAGE_ROOT, 'files');
const TROLLEY_IMAGES_DIR = path.join(STORAGE_ROOT, 'trolley-images');
const TEMPERATURE_IMAGES_DIR = path.join(STORAGE_ROOT, 'temperature-images');
const UMAN_FILES_DIR = path.join(STORAGE_ROOT, 'uman-files');
const SURAT_FILES_DIR = path.join(STORAGE_ROOT, 'surat-files');
const INDEX_FILE = path.join(STORAGE_ROOT, 'vault-index.json');
const BACKUP_DIR = path.join(__dirname, '.vault-state');
const BACKUP_INDEX_FILE = path.join(BACKUP_DIR, 'vault-index.backup.json');

fs.mkdirSync(FILES_DIR, { recursive: true });
fs.mkdirSync(TROLLEY_IMAGES_DIR, { recursive: true });
fs.mkdirSync(TEMPERATURE_IMAGES_DIR, { recursive: true });
fs.mkdirSync(UMAN_FILES_DIR, { recursive: true });
fs.mkdirSync(SURAT_FILES_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });

const ARCHIVE_ROOT_FOLDER_ID = 'fld_arsip_tahunan_root';

const DEFAULT_CATEGORY_NAMES = [
  'SPK RKK',
  'SIP dan SIPA',
  'STR Aktif',
  'SPO FARMASI',
  'LAPORAN',
  'MONEV',
  'UMAN RAPAT',
  'DAFTAR KEHADIRAN PEGAWAI',
];

const DEFAULT_MASTER_EMPLOYEE_NAMES = [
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
];

export type WorkScheduleType = 'ALL' | 'MON_FRI';

const MON_FRI_MASTER_EMPLOYEE_NAMES = [
  'Gina Dwi Lukasa., S.Farm., Apt.',
  'Dera Ariani., S.Farm., Apt.',
  'Ria Yusriani Mardja., S.Si., Apt.',
  'M. Iqbal Noor Moedzhieono A.Md.Farm',
  'Mutiara Nurul Ilmi',
  'Eka Hizir Maoladdan',
  'Bayu Purwanto',
];

const MON_FRI_MASTER_KEY_SET = new Set(
  MON_FRI_MASTER_EMPLOYEE_NAMES.map((name) => name.trim().toLowerCase())
);

function getDefaultWorkScheduleForName(name: string): WorkScheduleType {
  return MON_FRI_MASTER_KEY_SET.has(name.trim().toLowerCase()) ? 'MON_FRI' : 'ALL';
}

function resolveWorkSchedule(raw: unknown, name: string): WorkScheduleType {
  if (raw === 'MON_FRI' || raw === 'ALL') return raw;
  return getDefaultWorkScheduleForName(name);
}

function isWeekendYmd(ymd: string): boolean {
  const parts = ymd.trim().split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n))) return false;
  const [y, m, d] = parts;
  const dow = new Date(y, m - 1, d).getDay();
  return dow === 0 || dow === 6;
}

function getDayNameId(ymd: string): string {
  const parts = ymd.trim().split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n))) return '';
  const [y, m, d] = parts;
  const names = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  return names[new Date(y, m - 1, d).getDay()] || '';
}


export interface EmployeeDiskRecord {
  id: string;
  email: string;
  fullName: string;
  department: string;
  role: 'admin' | 'staff';
  status: 'active' | 'suspended';
  addedByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface AccessRequestDiskRecord {
  id: string;
  email: string;
  fullName: string;
  department: string;
  note: string;
  requesterUid: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface FolderRecord {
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

export interface FileRecord {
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
  createdAt: string;
  updatedAt: string;
}

export type AuditLogAction = 'create' | 'download' | 'update' | 'delete';

export interface DownloadLogRecord {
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

export interface EmergencyTrolleyReportRecord {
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

export interface TemperatureMonitoringReportRecord {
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

export const VALID_ABSENCE_REASONS = new Set([
  'SAKIT',
  'CUTI',
  'CUTI ALASAN PENTING',
  'TANPA KETERANGAN',
  'CUTI MELAHIRKAN',
]);

export type AbsenceReasonSlotValue =
  | ''
  | 'SAKIT'
  | 'CUTI'
  | 'CUTI ALASAN PENTING'
  | 'TANPA KETERANGAN'
  | 'CUTI MELAHIRKAN';

export interface MaternityLeavePeriodServer {
  employeeName: string;
  startDate: string;
  endDate: string;
  label: string;
}

export const MATERNITY_LEAVE_PERIODS_SERVER: readonly MaternityLeavePeriodServer[] = [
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

function getMaternityLeaveForEmployeeDateServer(
  employeeName: string,
  ymd: string
): MaternityLeavePeriodServer | null {
  const key = employeeName.trim().toLowerCase();
  const dt = ymd.trim().slice(0, 10);
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(dt)) return null;
  for (const period of MATERNITY_LEAVE_PERIODS_SERVER) {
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

function getMaternityLeavesForDateServer(ymd: string): MaternityLeavePeriodServer[] {
  const dt = ymd.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dt)) return [];
  return MATERNITY_LEAVE_PERIODS_SERVER.filter(
    (p) => dt >= p.startDate && dt <= p.endDate
  );
}

export interface EmployeeAbsenceReportRecord {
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

export type AtkUnitValue = 'PAK' | 'PCS' | 'ROLL' | 'RIM';
export type AtkUnitSlotValue = '' | AtkUnitValue;
const VALID_ATK_UNITS = new Set<string>(['PAK', 'PCS', 'ROLL', 'RIM']);

export interface AtkRequestReportRecord {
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

export interface MasterEmployeeRecord {
  id: string;
  name: string;
  order: number;
  workSchedule: WorkScheduleType;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface MasterAtkItemRecord {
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

export type ShiftCode = 'P' | 'S' | 'M' | 'OF' | 'L' | 'C' | 'SK' | 'MID' | 'CB';
export type ShiftCodeCell = '' | ShiftCode;
const VALID_SHIFT_CODES = new Set<string>(['', 'P', 'S', 'M', 'OF', 'L', 'C', 'SK', 'MID', 'CB']);

export interface ShiftScheduleRecord {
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

const parseShiftCsv = (csv: string): ShiftCodeCell[] =>
  csv.split(',').map((s) => s.trim().toUpperCase() as ShiftCodeCell);

const DEFAULT_NOVEMBER_2026_SHIFTS_SEED: Array<{
  id: string;
  depoUnit: string;
  employeeName: string;
  order: number;
  days: ShiftCodeCell[];
}> = [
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

const DEFAULT_DECEMBER_2026_SHIFTS_SEED: Array<{
  id: string;
  depoUnit: string;
  employeeName: string;
  order: number;
  days: ShiftCodeCell[];
}> = [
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

const DEFAULT_JANUARY_2027_SHIFTS_SEED: Array<{
  id: string;
  depoUnit: string;
  employeeName: string;
  order: number;
  days: ShiftCodeCell[];
}> = [
  // Depo Farmasi IGD (9 pegawai) — Kelanjutan siklus 8 hari (P,P,S,S,M,M,OF,L) dari 31 Des 2026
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
  // Depo Farmasi Edelweiss (13 pegawai) — Pagi + rotasi MID Minggu (Ahmad/Pajrin/Eko) + rotasi S mingguan (Rani->Zahra->Rifa->Sintia) + 4 tim shift 24 jam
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
  // Depo Farmasi OK (3 pegawai) — Yolanda selalu P, Nuryanah & Nurlita bergantian P/S mingguan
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

function getDaysInMonthYmServer(monthYm: string): number {
  const m = /^(\d{4})-(\d{2})$/.exec(monthYm.trim());
  if (!m) return 30;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return 30;
  return new Date(year, month, 0).getDate();
}

function normalizeShiftDaysArray(rawDays: unknown, targetLength: number): ShiftCodeCell[] {
  const source = Array.isArray(rawDays) ? rawDays : [];
  const out: ShiftCodeCell[] = [];
  for (let i = 0; i < targetLength; i += 1) {
    const val = typeof source[i] === 'string' ? source[i].trim().toUpperCase() : '';
    out.push((VALID_SHIFT_CODES.has(val) ? val : '') as ShiftCodeCell);
  }
  return out;
}

export interface StockOpnameMemberRecord {
  id: string;
  name: string;
  scheduleNote?: string;
}

export interface StockOpnameSubGroupRecord {
  id: string;
  title: string;
  pelaksana: StockOpnameMemberRecord[];
  orientasi: StockOpnameMemberRecord[];
}

export interface StockOpnameBoxPosServer {
  x: number;
  y: number;
  width?: number;
}

export type StockOpnameQuarterServer = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export interface StockOpnameColorConfigServer {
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

export interface StockOpnameUnitRecord {
  id: string;
  columnIndex: 1 | 2 | 3 | 4 | 5;
  order: number;
  title: string;
  pjName: string;
  pelaksanaLabel: string;
  subGroups: StockOpnameSubGroupRecord[];
  accentColor?: string;
  posX?: number;
  posY?: number;
  width?: number;
}

export interface StockOpnamePlanRecord {
  id: string;
  title: string;
  periodLabel: string;
  quarter?: StockOpnameQuarterServer;
  year?: number;
  templateId?: string;
  colorConfig?: StockOpnameColorConfigServer;
  footerLabel: string;
  headRoleLabel: string;
  headName: string;
  headPos?: StockOpnameBoxPosServer;
  units: StockOpnameUnitRecord[];
  notesTitle: string;
  notes: string[];
  notesColumnIndex: 1 | 2 | 3 | 4 | 5;
  notesPos?: StockOpnameBoxPosServer;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotulenKopConfigServer {
  instansiParent: string;
  instansiName: string;
  unitName: string;
  address: string;
  contactLine: string;
  websiteLine: string;
  logoVariant: 'official_banner' | 'purwakarta' | 'bayu_asih' | 'none';
}

export interface NotulenScheduleRowServer {
  id: string;
  hariTanggal: string;
  waktu: string;
  kegiatan: string;
  pemateri: string;
  keterangan: string;
}

export interface NotulenParticipantRowServer {
  id: string;
  namaLengkap: string;
  nip: string;
  unitKerja: string;
}

export interface NotulenLetterRecord {
  id: string;
  category: 'undangan' | 'pemanggilan' | 'notulen' | 'surat_umum';
  status: 'draft' | 'final';
  kop: NotulenKopConfigServer;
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
  scheduleRows: NotulenScheduleRowServer[];
  includeParticipantsAttachment: boolean;
  participantsAttachmentTitle: string;
  participantsGroupLabel: string;
  participantsGroupDates: string;
  participantsGroupLink: string;
  participantsRows: NotulenParticipantRowServer[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type SuratFolderTypeServer = 'masuk' | 'keluar';

export interface SuratAttachmentInfoServer {
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface SuratRegisterRecord {
  id: string;
  folderType: SuratFolderTypeServer;
  tanggalSurat: string;
  noSurat: string;
  judulSurat: string;
  lampiran: string;
  keterangan: string;
  attachment?: SuratAttachmentInfoServer | null;
  linkedLetterId?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

interface VaultIndex {
  categories: CategoryRecord[];
  folders: FolderRecord[];
  files: FileRecord[];
  logs: DownloadLogRecord[];
  emergencyTrolleyReports: EmergencyTrolleyReportRecord[];
  temperatureMonitoringReports: TemperatureMonitoringReportRecord[];
  employeeAbsenceReports: EmployeeAbsenceReportRecord[];
  masterEmployees: MasterEmployeeRecord[];
  atkRequests: AtkRequestReportRecord[];
  masterAtkItems: MasterAtkItemRecord[];
  shiftSchedules: ShiftScheduleRecord[];
  stockOpnamePlans: StockOpnamePlanRecord[];
  notulenLetters: NotulenLetterRecord[];
  umanPackages: UmanPackageRecord[];
  suratRegisters: SuratRegisterRecord[];
  employees: EmployeeDiskRecord[];
  accessRequests: AccessRequestDiskRecord[];
  seededDefaultEmployees?: boolean;
  deletedFileIds?: string[];
}

export interface UmanAttachedFileInfoServer {
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface UmanUndanganSectionServer {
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

export interface UmanAttendanceRowServer {
  id: string;
  namaPeserta: string;
  jabatan: string;
  unitDepo: string;
  hadir: boolean;
  signatureDataUrl: string;
}

export interface UmanPhotoItemServer {
  id: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  caption: string;
  uploadedAt: string;
}

export interface UmanMaterialItemServer {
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

export interface UmanPackageRecord {
  id: string;
  title: string;
  meetingDate: string;
  status: 'draft' | 'final';
  linkedLetterId: string;
  includeUndanganInExport: boolean;
  undangan: UmanUndanganSectionServer;
  undanganAttachmentFile: UmanAttachedFileInfoServer | null;
  includeAttendanceInExport: boolean;
  attendanceTitle: string;
  attendanceSubtitle: string;
  attendanceHariTanggal: string;
  attendanceWaktu: string;
  attendanceTempat: string;
  attendanceAcara: string;
  attendancePimpinan: string;
  attendanceRows: UmanAttendanceRowServer[];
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
  photos: UmanPhotoItemServer[];
  includeMaterialsInExport: boolean;
  materialsSummary: string;
  materials: UmanMaterialItemServer[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

function buildDefaultCategories(): CategoryRecord[] {
  const now = new Date().toISOString();
  return DEFAULT_CATEGORY_NAMES.map((name, idx) => ({
    id: `cat_default_${idx + 1}`,
    name,
    createdByUid: 'system',
    createdAt: now,
    updatedAt: now,
  }));
}

function writeJsonAtomic(filePath: string, data: VaultIndex): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tempPath, filePath);
}

function writeIndex(data: VaultIndex): void {
  writeJsonAtomic(INDEX_FILE, data);
  writeJsonAtomic(BACKUP_INDEX_FILE, data);
}

function parseIndexFile(filePath: string): {
  index: VaultIndex;
  hadCategories: boolean;
  hadSuratRegisters: boolean;
  upgradedMasterSchedule: boolean;
} | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw) as Partial<VaultIndex>;
    const hadCategories = Array.isArray(parsed.categories) && parsed.categories.length > 0;
    const categories = hadCategories ? parsed.categories! : buildDefaultCategories();
    const folders: FolderRecord[] = Array.isArray(parsed.folders)
      ? parsed.folders.map((f) => ({
          ...f,
          parentId: typeof f.parentId === 'string' ? f.parentId : '',
        }))
      : [];
    let upgradedMasterSchedule = false;
    const masterEmployees: MasterEmployeeRecord[] = Array.isArray(parsed.masterEmployees)
      ? parsed.masterEmployees.map((m) => {
          const validRaw = m?.workSchedule === 'MON_FRI' || m?.workSchedule === 'ALL';
          if (!validRaw) upgradedMasterSchedule = true;
          return {
            ...m,
            workSchedule: resolveWorkSchedule(m?.workSchedule, m?.name || ''),
          };
        })
      : [];
    const hadSuratRegisters = Array.isArray(parsed.suratRegisters);
    return {
      hadCategories,
      hadSuratRegisters,
      upgradedMasterSchedule,
      index: {
        categories,
        folders,
        files: Array.isArray(parsed.files) ? parsed.files : [],
        logs: Array.isArray(parsed.logs) ? parsed.logs : [],
        emergencyTrolleyReports: Array.isArray(parsed.emergencyTrolleyReports)
          ? parsed.emergencyTrolleyReports
          : [],
        temperatureMonitoringReports: Array.isArray(parsed.temperatureMonitoringReports)
          ? parsed.temperatureMonitoringReports
          : [],
        employeeAbsenceReports: Array.isArray(parsed.employeeAbsenceReports)
          ? parsed.employeeAbsenceReports
          : [],
        masterEmployees,
        atkRequests: Array.isArray(parsed.atkRequests) ? parsed.atkRequests : [],
        masterAtkItems: Array.isArray(parsed.masterAtkItems)
          ? parsed.masterAtkItems.map((m) => ({
              ...m,
              stockQty:
                typeof m?.stockQty === 'number' &&
                Number.isInteger(m.stockQty) &&
                m.stockQty >= 0
                  ? Math.min(1000000, m.stockQty)
                  : 0,
            }))
          : [],
        deletedFileIds: Array.isArray(parsed.deletedFileIds)
          ? parsed.deletedFileIds.filter(
              (id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id)
            )
          : [],
        shiftSchedules: Array.isArray(parsed.shiftSchedules)
          ? parsed.shiftSchedules
              .filter(
                (s): s is ShiftScheduleRecord =>
                  Boolean(
                    s &&
                      typeof s.id === 'string' &&
                      typeof s.monthYm === 'string' &&
                      /^\d{4}-\d{2}$/.test(s.monthYm) &&
                      typeof s.employeeName === 'string'
                  )
              )
              .map((s) => ({
                ...s,
                days: normalizeShiftDaysArray(s.days, getDaysInMonthYmServer(s.monthYm)),
              }))
          : [],
        stockOpnamePlans: Array.isArray(parsed.stockOpnamePlans)
          ? parsed.stockOpnamePlans
              .map((p) => normalizeStockOpnamePlanServer(p))
              .filter((p): p is StockOpnamePlanRecord => Boolean(p))
          : [],
        notulenLetters: Array.isArray(parsed.notulenLetters)
          ? parsed.notulenLetters
              .map((l) => normalizeNotulenLetterServer(l))
              .filter((l): l is NotulenLetterRecord => Boolean(l))
          : [],
        umanPackages: Array.isArray(parsed.umanPackages)
          ? parsed.umanPackages
              .map((u) => normalizeUmanPackageServer(u))
              .filter((u): u is UmanPackageRecord => Boolean(u))
          : [],
        suratRegisters: Array.isArray(parsed.suratRegisters)
          ? parsed.suratRegisters
              .map((sr) => normalizeSuratRegisterServer(sr))
              .filter((sr): sr is SuratRegisterRecord => Boolean(sr))
          : [],
        employees: Array.isArray(parsed.employees)
          ? parsed.employees
              .filter(
                (e): e is EmployeeDiskRecord =>
                  Boolean(e && typeof e.email === 'string' && e.email.trim())
              )
              .map((e) => {
                const email = e.email.trim().toLowerCase().slice(0, 160);
                const now = new Date().toISOString();
                return {
                  id:
                    typeof e.id === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(e.id.trim())
                      ? e.id.trim()
                      : emailToKey(email),
                  email,
                  fullName: (typeof e.fullName === 'string' ? e.fullName.trim() : '')
                    .slice(0, 100) || email.split('@')[0],
                  department:
                    (typeof e.department === 'string' ? e.department.trim() : '').slice(0, 64) ||
                    'Umum',
                  role: e.role === 'admin' ? 'admin' : 'staff',
                  status: e.status === 'suspended' ? 'suspended' : 'active',
                  addedByUid: typeof e.addedByUid === 'string' ? e.addedByUid : 'system',
                  createdAt: typeof e.createdAt === 'string' && e.createdAt ? e.createdAt : now,
                  updatedAt: typeof e.updatedAt === 'string' && e.updatedAt ? e.updatedAt : now,
                };
              })
          : [],
        accessRequests: Array.isArray(parsed.accessRequests)
          ? parsed.accessRequests
              .filter(
                (r): r is AccessRequestDiskRecord =>
                  Boolean(r && typeof r.email === 'string' && r.email.trim())
              )
              .map((r) => {
                const email = r.email.trim().toLowerCase().slice(0, 160);
                const now = new Date().toISOString();
                return {
                  id:
                    typeof r.id === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(r.id.trim())
                      ? r.id.trim()
                      : emailToKey(email),
                  email,
                  fullName: (typeof r.fullName === 'string' ? r.fullName.trim() : '')
                    .slice(0, 100) || email.split('@')[0],
                  department:
                    (typeof r.department === 'string' ? r.department.trim() : '').slice(0, 64) ||
                    'Instalasi Farmasi',
                  note: (typeof r.note === 'string' ? r.note.trim() : '').slice(0, 240),
                  requesterUid: typeof r.requesterUid === 'string' ? r.requesterUid : '',
                  status:
                    r.status === 'approved' || r.status === 'rejected' ? r.status : 'pending',
                  createdAt: typeof r.createdAt === 'string' && r.createdAt ? r.createdAt : now,
                  updatedAt: typeof r.updatedAt === 'string' && r.updatedAt ? r.updatedAt : now,
                };
              })
          : [],
        seededDefaultEmployees: Boolean(parsed.seededDefaultEmployees),
      },
    };
  } catch {
    return null;
  }
}

function buildDefaultMasterEmployees(): MasterEmployeeRecord[] {
  const now = new Date().toISOString();
  return DEFAULT_MASTER_EMPLOYEE_NAMES.map((name, idx) => ({
    id: `mst_default_${idx + 1}`,
    name,
    order: idx + 1,
    workSchedule: getDefaultWorkScheduleForName(name),
    createdByUid: 'system',
    createdAt: now,
    updatedAt: now,
  }));
}

function ensureDefaultMasterEmployees(idx: VaultIndex): boolean {
  if (idx.masterEmployees.length > 0) return false;
  idx.masterEmployees = buildDefaultMasterEmployees();
  return true;
}

function buildDefaultNovember2026Shifts(createdByUid = 'system'): ShiftScheduleRecord[] {
  const now = new Date().toISOString();
  return DEFAULT_NOVEMBER_2026_SHIFTS_SEED.map((row) => ({
    id: row.id,
    monthYm: '2026-11',
    depoUnit: row.depoUnit,
    employeeName: row.employeeName,
    order: row.order,
    days: [...row.days],
    createdByUid,
    createdAt: now,
    updatedAt: now,
  }));
}

function buildDefaultDecember2026Shifts(createdByUid = 'system'): ShiftScheduleRecord[] {
  const now = new Date().toISOString();
  return DEFAULT_DECEMBER_2026_SHIFTS_SEED.map((row) => ({
    id: row.id,
    monthYm: '2026-12',
    depoUnit: row.depoUnit,
    employeeName: row.employeeName,
    order: row.order,
    days: [...row.days],
    createdByUid,
    createdAt: now,
    updatedAt: now,
  }));
}

function buildDefaultJanuary2027Shifts(createdByUid = 'system'): ShiftScheduleRecord[] {
  const now = new Date().toISOString();
  return DEFAULT_JANUARY_2027_SHIFTS_SEED.map((row) => ({
    id: row.id,
    monthYm: '2027-01',
    depoUnit: row.depoUnit,
    employeeName: row.employeeName,
    order: row.order,
    days: [...row.days],
    createdByUid,
    createdAt: now,
    updatedAt: now,
  }));
}

function ensureDefaultShiftSchedules(idx: VaultIndex): boolean {
  let changed = false;
  if (!Array.isArray(idx.shiftSchedules)) {
    idx.shiftSchedules = [];
    changed = true;
  }
  if (idx.shiftSchedules.length === 0) {
    idx.shiftSchedules = [
      ...buildDefaultNovember2026Shifts('system'),
      ...buildDefaultDecember2026Shifts('system'),
      ...buildDefaultJanuary2027Shifts('system'),
    ];
    return true;
  }
  if (!idx.shiftSchedules.some((s) => s.monthYm === '2026-12')) {
    idx.shiftSchedules.push(...buildDefaultDecember2026Shifts('system'));
    changed = true;
  }
  if (!idx.shiftSchedules.some((s) => s.monthYm === '2027-01')) {
    idx.shiftSchedules.push(...buildDefaultJanuary2027Shifts('system'));
    changed = true;
  }
  return changed;
}

const VALID_EMPLOYEE_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function ensureBootstrapEmployees(idx: VaultIndex): boolean {
  let changed = false;
  if (!Array.isArray(idx.employees)) {
    idx.employees = [];
    changed = true;
  }
  if (!Array.isArray(idx.accessRequests)) {
    idx.accessRequests = [];
    changed = true;
  }

  const now = new Date().toISOString();
  const adminKey = emailToKey(BOOTSTRAP_ADMIN_EMAIL);
  const existingAdmin = idx.employees.find(
    (e) => e.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL || e.id === adminKey
  );
  if (!existingAdmin) {
    idx.employees.push({
      id: adminKey,
      email: BOOTSTRAP_ADMIN_EMAIL,
      fullName: 'Administrator Farmasi',
      department: 'SPO FARMASI',
      role: 'admin',
      status: 'active',
      addedByUid: 'system',
      createdAt: now,
      updatedAt: now,
    });
    changed = true;
  } else if (existingAdmin.role !== 'admin' || existingAdmin.status !== 'active') {
    existingAdmin.role = 'admin';
    existingAdmin.status = 'active';
    existingAdmin.updatedAt = now;
    changed = true;
  }

  if (!idx.seededDefaultEmployees) {
    const initialEmail = 'iqbalnoor.worktable@gmail.com';
    const initialKey = emailToKey(initialEmail);
    const hasInitial = idx.employees.some(
      (e) => e.email.toLowerCase() === initialEmail || e.id === initialKey
    );
    if (!hasInitial) {
      idx.employees.push({
        id: initialKey,
        email: initialEmail,
        fullName: 'Iqbal Noor',
        department: 'SPK RKK',
        role: 'staff',
        status: 'active',
        addedByUid: 'system',
        createdAt: now,
        updatedAt: now,
      });
    }
    idx.seededDefaultEmployees = true;
    changed = true;
  }

  return changed;
}

function getSortedEmployeesServer(idx: VaultIndex): EmployeeDiskRecord[] {
  return [...(idx.employees || [])].sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
}

function getSortedAccessRequestsServer(idx: VaultIndex): AccessRequestDiskRecord[] {
  const rank: Record<string, number> = { pending: 0, rejected: 1, approved: 2 };
  return [...(idx.accessRequests || [])].sort((a, b) => {
    const rd = (rank[a.status] ?? 3) - (rank[b.status] ?? 3);
    if (rd !== 0) return rd;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

function clampColumnIndex(raw: unknown, fallback: 1 | 2 | 3 | 4 | 5 = 1): 1 | 2 | 3 | 4 | 5 {
  const n = Number(raw);
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n;
  return fallback;
}

function normalizeStockOpnameMembersServer(
  rawList: unknown,
  prefix: string
): StockOpnameMemberRecord[] {
  if (!Array.isArray(rawList)) return [];
  const out: StockOpnameMemberRecord[] = [];
  for (let i = 0; i < rawList.length; i += 1) {
    const item = rawList[i] as Partial<StockOpnameMemberRecord> | null;
    if (!item || typeof item.name !== 'string') continue;
    const name = item.name.trim().slice(0, 120);
    if (!name) continue;
    const id =
      typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(item.id.trim())
        ? item.id.trim()
        : makeId(prefix);
    const scheduleNote =
      typeof item.scheduleNote === 'string' ? item.scheduleNote.trim().slice(0, 160) : '';
    out.push(scheduleNote ? { id, name, scheduleNote } : { id, name });
  }
  return out;
}

function normalizeStockOpnameSubGroupsServer(
  rawGroups: unknown
): StockOpnameSubGroupRecord[] {
  if (!Array.isArray(rawGroups) || rawGroups.length === 0) {
    return [{ id: makeId('sosg'), title: '', pelaksana: [], orientasi: [] }];
  }
  const out: StockOpnameSubGroupRecord[] = [];
  for (let i = 0; i < rawGroups.length; i += 1) {
    const sg = rawGroups[i] as Partial<StockOpnameSubGroupRecord> | null;
    if (!sg) continue;
    const id =
      typeof sg.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(sg.id.trim())
        ? sg.id.trim()
        : makeId('sosg');
    const title = typeof sg.title === 'string' ? sg.title.trim().slice(0, 64) : '';
    out.push({
      id,
      title,
      pelaksana: normalizeStockOpnameMembersServer(sg.pelaksana, 'som'),
      orientasi: normalizeStockOpnameMembersServer(sg.orientasi, 'som'),
    });
  }
  return out.length > 0
    ? out
    : [{ id: makeId('sosg'), title: '', pelaksana: [], orientasi: [] }];
}

function normalizeStockOpnameBoxPosServer(
  raw: unknown
): StockOpnameBoxPosServer | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as { x?: unknown; y?: unknown; width?: unknown };
  if (typeof obj.x !== 'number' || !Number.isFinite(obj.x)) return undefined;
  if (typeof obj.y !== 'number' || !Number.isFinite(obj.y)) return undefined;
  const x = Math.round(Math.max(0, Math.min(2400, obj.x)));
  const y = Math.round(Math.max(0, Math.min(4000, obj.y)));
  const out: StockOpnameBoxPosServer = { x, y };
  if (typeof obj.width === 'number' && Number.isFinite(obj.width) && obj.width >= 120) {
    out.width = Math.round(Math.min(1000, obj.width));
  }
  return out;
}

const DEFAULT_STOCK_OPNAME_COLORS_SERVER: StockOpnameColorConfigServer = {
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
};

function sanitizeHexColorServer(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return /^#[0-9A-Fa-f]{6}$/.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

function normalizeStockOpnameColorConfigServer(
  raw: unknown
): StockOpnameColorConfigServer | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<StockOpnameColorConfigServer>;
  const d = DEFAULT_STOCK_OPNAME_COLORS_SERVER;
  return {
    presetId:
      typeof obj.presetId === 'string' && obj.presetId.trim()
        ? obj.presetId.trim().slice(0, 50)
        : d.presetId,
    headerBg: sanitizeHexColorServer(obj.headerBg, d.headerBg),
    headerBorder: sanitizeHexColorServer(obj.headerBorder, d.headerBorder),
    headerText: sanitizeHexColorServer(obj.headerText, d.headerText),
    headBg: sanitizeHexColorServer(obj.headBg, d.headBg),
    headSubBg: sanitizeHexColorServer(obj.headSubBg, d.headSubBg),
    headText: sanitizeHexColorServer(obj.headText, d.headText),
    unitTitleBg: sanitizeHexColorServer(obj.unitTitleBg, d.unitTitleBg),
    unitTitleText: sanitizeHexColorServer(obj.unitTitleText, d.unitTitleText),
    pjBg: sanitizeHexColorServer(obj.pjBg, d.pjBg),
    pelaksanaHeaderBg: sanitizeHexColorServer(obj.pelaksanaHeaderBg, d.pelaksanaHeaderBg),
    pelaksanaHeaderText: sanitizeHexColorServer(obj.pelaksanaHeaderText, d.pelaksanaHeaderText),
    pelaksanaBodyBg: sanitizeHexColorServer(obj.pelaksanaBodyBg, d.pelaksanaBodyBg),
    orientasiBodyBg: sanitizeHexColorServer(obj.orientasiBodyBg, d.orientasiBodyBg),
    orientasiTitleText: sanitizeHexColorServer(obj.orientasiTitleText, d.orientasiTitleText),
    cardBorder: sanitizeHexColorServer(obj.cardBorder, d.cardBorder),
    noteBg: sanitizeHexColorServer(obj.noteBg, d.noteBg),
    noteBorder: sanitizeHexColorServer(obj.noteBorder, d.noteBorder),
    noteText: sanitizeHexColorServer(obj.noteText, d.noteText),
  };
}

function resolveStockOpnameColorsServer(
  raw?: StockOpnameColorConfigServer | null
): StockOpnameColorConfigServer {
  if (!raw) return { ...DEFAULT_STOCK_OPNAME_COLORS_SERVER };
  return normalizeStockOpnameColorConfigServer(raw) || { ...DEFAULT_STOCK_OPNAME_COLORS_SERVER };
}

function hexToArgbServer(hex: string, fallback = 'FFFFFFFF'): string {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) {
    return `FF${clean.toUpperCase()}`;
  }
  return fallback;
}

function inferStockOpnameQuarterAndYearServer(
  periodLabel: string,
  rawQuarter?: unknown,
  rawYear?: unknown
): { quarter: StockOpnameQuarterServer; year: number } {
  const clean = (periodLabel || '').toUpperCase();
  const yearMatch = /\b(20\d{2})\b/.exec(clean);
  const parsedYear =
    typeof rawYear === 'number' && Number.isFinite(rawYear) && rawYear >= 2000 && rawYear <= 2100
      ? Math.round(rawYear)
      : yearMatch
        ? Number(yearMatch[1])
        : new Date().getFullYear();

  if (rawQuarter === 'Q1' || rawQuarter === 'Q2' || rawQuarter === 'Q3' || rawQuarter === 'Q4') {
    return { quarter: rawQuarter, year: parsedYear };
  }
  if (/\b(TW\s*1|TRIWULAN\s*1|TRIWULAN\s*I\b|Q1|JANUARI|JAN\b|FEBRUARI|FEB\b|MARET|MAR\b)/.test(clean)) {
    return { quarter: 'Q1', year: parsedYear };
  }
  if (/\b(TW\s*2|TRIWULAN\s*2|TRIWULAN\s*II\b|Q2|APRIL|APR\b|MEI\b|MAY\b|JUNI|JUN\b)/.test(clean)) {
    return { quarter: 'Q2', year: parsedYear };
  }
  if (/\b(TW\s*3|TRIWULAN\s*3|TRIWULAN\s*III\b|Q3|JULI|JUL\b|AGUSTUS|AGU\b|AUG\b|SEPTEMBER|SEP\b)/.test(clean)) {
    return { quarter: 'Q3', year: parsedYear };
  }
  if (/\b(TW\s*4|TRIWULAN\s*4|TRIWULAN\s*IV\b|Q4|OKTOBER|OKT\b|OCT\b|NOVEMBER|NOV\b|DESEMBER|DES\b|DEC\b)/.test(clean)) {
    return { quarter: 'Q4', year: parsedYear };
  }
  return { quarter: 'Q1', year: parsedYear };
}

function getStockOpnameQuarterTitleServer(q: StockOpnameQuarterServer): string {
  if (q === 'Q1') return 'Triwulan 1 (Januari - Maret)';
  if (q === 'Q2') return 'Triwulan 2 (April - Juni)';
  if (q === 'Q3') return 'Triwulan 3 (Juli - September)';
  return 'Triwulan 4 (Oktober - Desember)';
}

function normalizeStockOpnameUnitsServer(rawUnits: unknown): StockOpnameUnitRecord[] {
  if (!Array.isArray(rawUnits)) return [];
  const out: StockOpnameUnitRecord[] = [];
  for (let i = 0; i < rawUnits.length; i += 1) {
    const u = rawUnits[i] as Partial<StockOpnameUnitRecord> | null;
    if (!u || typeof u.title !== 'string') continue;
    const title = u.title.trim().slice(0, 100);
    if (!title) continue;
    const id =
      typeof u.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(u.id.trim())
        ? u.id.trim()
        : makeId('sou');
    const columnIndex = clampColumnIndex(u.columnIndex, 1);
    const order =
      typeof u.order === 'number' && Number.isFinite(u.order) && u.order >= 0
        ? Math.floor(u.order)
        : i + 1;
    const pjName = typeof u.pjName === 'string' ? u.pjName.trim().slice(0, 120) : '';
    const pelaksanaLabel =
      typeof u.pelaksanaLabel === 'string' && u.pelaksanaLabel.trim()
        ? u.pelaksanaLabel.trim().slice(0, 60)
        : 'PELAKSANA SO';
    const unitRecord: StockOpnameUnitRecord = {
      id,
      columnIndex,
      order,
      title,
      pjName,
      pelaksanaLabel,
      subGroups: normalizeStockOpnameSubGroupsServer(u.subGroups),
    };
    if (typeof u.accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(u.accentColor.trim())) {
      unitRecord.accentColor = u.accentColor.trim().toUpperCase();
    }
    if (typeof u.posX === 'number' && Number.isFinite(u.posX)) {
      unitRecord.posX = Math.round(Math.max(0, Math.min(2400, u.posX)));
    }
    if (typeof u.posY === 'number' && Number.isFinite(u.posY)) {
      unitRecord.posY = Math.round(Math.max(0, Math.min(4000, u.posY)));
    }
    if (typeof u.width === 'number' && Number.isFinite(u.width) && u.width >= 120) {
      unitRecord.width = Math.round(Math.min(1000, u.width));
    }
    out.push(unitRecord);
  }
  return out.sort((a, b) => a.columnIndex - b.columnIndex || a.order - b.order);
}

function normalizeStockOpnamePlanServer(raw: unknown): StockOpnamePlanRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<StockOpnamePlanRecord>;
  if (typeof p.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(p.id.trim())) return null;
  const now = new Date().toISOString();
  const periodLabel =
    typeof p.periodLabel === 'string' && p.periodLabel.trim()
      ? p.periodLabel.trim().slice(0, 80)
      : 'PERIODE BARU';
  const { quarter, year } = inferStockOpnameQuarterAndYearServer(periodLabel, p.quarter, p.year);
  const colorConfig = normalizeStockOpnameColorConfigServer(p.colorConfig);
  const headPos = normalizeStockOpnameBoxPosServer(p.headPos);
  const notesPos = normalizeStockOpnameBoxPosServer(p.notesPos);
  return {
    id: p.id.trim(),
    title:
      typeof p.title === 'string' && p.title.trim()
        ? p.title.trim().slice(0, 80)
        : 'STOCK OPNAME',
    periodLabel,
    quarter,
    year,
    ...(typeof p.templateId === 'string' && p.templateId.trim()
      ? { templateId: p.templateId.trim().slice(0, 50) }
      : {}),
    ...(colorConfig ? { colorConfig } : {}),
    footerLabel:
      typeof p.footerLabel === 'string' ? p.footerLabel.trim().slice(0, 80) : 'Farmasi',
    headRoleLabel:
      typeof p.headRoleLabel === 'string' && p.headRoleLabel.trim()
        ? p.headRoleLabel.trim().slice(0, 80)
        : 'Ka. Instalasi Farmasi',
    headName: typeof p.headName === 'string' ? p.headName.trim().slice(0, 120) : '',
    ...(headPos ? { headPos } : {}),
    units: normalizeStockOpnameUnitsServer(p.units),
    notesTitle:
      typeof p.notesTitle === 'string' && p.notesTitle.trim()
        ? p.notesTitle.trim().slice(0, 40)
        : 'NOTE :',
    notes: Array.isArray(p.notes)
      ? p.notes
          .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
          .map((n) => n.trim().slice(0, 320))
      : [],
    notesColumnIndex: clampColumnIndex(p.notesColumnIndex, 3),
    ...(notesPos ? { notesPos } : {}),
    createdByUid:
      typeof p.createdByUid === 'string' && p.createdByUid.trim()
        ? p.createdByUid.trim()
        : 'system',
    createdByName:
      typeof p.createdByName === 'string' && p.createdByName.trim()
        ? p.createdByName.trim().slice(0, 100)
        : 'Sistem',
    createdAt: typeof p.createdAt === 'string' && p.createdAt ? p.createdAt : now,
    updatedAt: typeof p.updatedAt === 'string' && p.updatedAt ? p.updatedAt : now,
  };
}

function buildDefaultStockOpnameMaret2025Server(
  createdByUid = 'system',
  createdByName = 'Sistem'
): StockOpnamePlanRecord {
  const now = new Date().toISOString();
  return {
    id: 'so_maret_2025',
    title: 'STOCK OPNAME',
    periodLabel: 'MARET 2025',
    quarter: 'Q1',
    year: 2025,
    templateId: 'classic-5',
    colorConfig: { ...DEFAULT_STOCK_OPNAME_COLORS_SERVER },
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
    createdByUid,
    createdByName,
    createdAt: now,
    updatedAt: now,
  };
}

function ensureDefaultStockOpnamePlans(idx: VaultIndex): boolean {
  if (!Array.isArray(idx.stockOpnamePlans)) {
    idx.stockOpnamePlans = [];
  }
  if (idx.stockOpnamePlans.length > 0) return false;
  idx.stockOpnamePlans = [buildDefaultStockOpnameMaret2025Server('system', 'Sistem')];
  return true;
}

const DEFAULT_BAYU_ASIH_KOP_SERVER: NotulenKopConfigServer = {
  instansiParent: 'PEMERINTAH KABUPATEN PURWAKARTA',
  instansiName: 'RSUD "BAYU ASIH"',
  unitName: '',
  address: 'Jalan Veteran Nomor 39, Purwakarta, Jawa Barat 41115',
  contactLine: 'Telepon : (0264) 200100',
  websiteLine: 'Laman www.rsba.or.id, Pos-el rsud.bayuasih@gmail.com',
  logoVariant: 'official_banner',
};

function sanitizeNotulenBodyHtmlServer(rawHtml: unknown): string {
  const input = typeof rawHtml === 'string' ? rawHtml.slice(0, 120000) : '';
  if (!input.trim()) return '<p></p>';

  let cleaned = input
    .replace(
      /<\s*(script|style|iframe|object|embed|form|input|button|textarea|select|svg|math|meta|link|base)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
      ''
    )
    .replace(
      /<\s*(script|style|iframe|object|embed|form|input|button|textarea|select|svg|math|meta|link|base)\b[^>]*\/?\s*>/gi,
      ''
    );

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

    const alignAttrMatch =
      /\balign\s*=\s*(?:"(left|center|right|justify)"|'(left|center|right|justify)'|(left|center|right|justify))/i.exec(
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

function normalizeNotulenKopServer(raw: unknown): NotulenKopConfigServer {
  const k = raw && typeof raw === 'object' ? (raw as Partial<NotulenKopConfigServer>) : {};
  const logoVariant =
    k.logoVariant === 'official_banner' ||
    k.logoVariant === 'bayu_asih' ||
    k.logoVariant === 'none' ||
    k.logoVariant === 'purwakarta'
      ? k.logoVariant
      : DEFAULT_BAYU_ASIH_KOP_SERVER.logoVariant;
  return {
    instansiParent:
      typeof k.instansiParent === 'string'
        ? k.instansiParent.trim().slice(0, 120)
        : DEFAULT_BAYU_ASIH_KOP_SERVER.instansiParent,
    instansiName:
      typeof k.instansiName === 'string'
        ? k.instansiName.trim().slice(0, 140)
        : DEFAULT_BAYU_ASIH_KOP_SERVER.instansiName,
    unitName:
      typeof k.unitName === 'string'
        ? k.unitName.trim().slice(0, 120)
        : DEFAULT_BAYU_ASIH_KOP_SERVER.unitName,
    address:
      typeof k.address === 'string'
        ? k.address.trim().slice(0, 200)
        : DEFAULT_BAYU_ASIH_KOP_SERVER.address,
    contactLine:
      typeof k.contactLine === 'string'
        ? k.contactLine.trim().slice(0, 200)
        : DEFAULT_BAYU_ASIH_KOP_SERVER.contactLine,
    websiteLine:
      typeof k.websiteLine === 'string'
        ? k.websiteLine.trim().slice(0, 160)
        : DEFAULT_BAYU_ASIH_KOP_SERVER.websiteLine,
    logoVariant,
  };
}

function normalizeNotulenScheduleRowsServer(raw: unknown): NotulenScheduleRowServer[] {
  if (!Array.isArray(raw)) return [];
  const out: NotulenScheduleRowServer[] = [];
  for (const item of raw.slice(0, 250)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Partial<NotulenScheduleRowServer>;
    out.push({
      id:
        typeof r.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(r.id.trim())
          ? r.id.trim()
          : makeId('nsch'),
      hariTanggal: typeof r.hariTanggal === 'string' ? r.hariTanggal.trim().slice(0, 120) : '',
      waktu: typeof r.waktu === 'string' ? r.waktu.trim().slice(0, 80) : '',
      kegiatan: typeof r.kegiatan === 'string' ? r.kegiatan.trim().slice(0, 260) : '',
      pemateri: typeof r.pemateri === 'string' ? r.pemateri.trim().slice(0, 160) : '',
      keterangan: typeof r.keterangan === 'string' ? r.keterangan.trim().slice(0, 220) : '',
    });
  }
  return out;
}

function normalizeNotulenParticipantRowsServer(raw: unknown): NotulenParticipantRowServer[] {
  if (!Array.isArray(raw)) return [];
  const out: NotulenParticipantRowServer[] = [];
  for (const item of raw.slice(0, 500)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Partial<NotulenParticipantRowServer>;
    out.push({
      id:
        typeof r.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(r.id.trim())
          ? r.id.trim()
          : makeId('nprt'),
      namaLengkap: typeof r.namaLengkap === 'string' ? r.namaLengkap.trim().slice(0, 160) : '',
      nip: typeof r.nip === 'string' ? r.nip.trim().slice(0, 60) : '',
      unitKerja: typeof r.unitKerja === 'string' ? r.unitKerja.trim().slice(0, 160) : '',
    });
  }
  return out;
}

function normalizeNotulenLetterServer(raw: unknown): NotulenLetterRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const l = raw as Partial<NotulenLetterRecord>;
  if (typeof l.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(l.id.trim())) return null;
  const now = new Date().toISOString();
  const category =
    l.category === 'undangan' ||
    l.category === 'pemanggilan' ||
    l.category === 'notulen' ||
    l.category === 'surat_umum'
      ? l.category
      : 'undangan';
  return {
    id: l.id.trim(),
    category,
    status: l.status === 'final' ? 'final' : 'draft',
    kop: normalizeNotulenKopServer(l.kop),
    tempatTanggal:
      typeof l.tempatTanggal === 'string' ? l.tempatTanggal.trim().slice(0, 120) : 'Purwakarta',
    nomor: typeof l.nomor === 'string' ? l.nomor.trim().slice(0, 120) : '',
    sifat: typeof l.sifat === 'string' ? l.sifat.trim().slice(0, 60) : 'Penting',
    lampiran: typeof l.lampiran === 'string' ? l.lampiran.trim().slice(0, 80) : '-',
    hal: typeof l.hal === 'string' ? l.hal.trim().slice(0, 320) : 'Surat Undangan Rapat',
    kepadaYth: typeof l.kepadaYth === 'string' ? l.kepadaYth.trim().slice(0, 320) : 'Yth. Daftar Terlampir',
    kepadaDi: typeof l.kepadaDi === 'string' ? l.kepadaDi.trim().slice(0, 120) : 'Purwakarta',
    bodyHtml: sanitizeNotulenBodyHtmlServer(l.bodyHtml),
    closingText: typeof l.closingText === 'string' ? l.closingText.trim().slice(0, 500) : '',
    signerTitle: typeof l.signerTitle === 'string' ? l.signerTitle.trim().slice(0, 240) : '',
    signerName: typeof l.signerName === 'string' ? l.signerName.trim().slice(0, 160) : '',
    signerNip: typeof l.signerNip === 'string' ? l.signerNip.trim().slice(0, 120) : '',
    tembusan: Array.isArray(l.tembusan)
      ? l.tembusan
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .slice(0, 20)
          .map((t) => t.trim().slice(0, 200))
      : [],
    footerNote: typeof l.footerNote === 'string' ? l.footerNote.trim().slice(0, 300) : '',
    fontSizePt: l.fontSizePt === 11 ? 11 : 12,
    includeScheduleAttachment: Boolean(l.includeScheduleAttachment),
    scheduleAttachmentTitle:
      typeof l.scheduleAttachmentTitle === 'string'
        ? l.scheduleAttachmentTitle.trim().slice(0, 300)
        : '',
    scheduleAttachmentNote:
      typeof l.scheduleAttachmentNote === 'string'
        ? l.scheduleAttachmentNote.trim().slice(0, 600)
        : '',
    scheduleRows: normalizeNotulenScheduleRowsServer(l.scheduleRows),
    includeParticipantsAttachment: Boolean(l.includeParticipantsAttachment),
    participantsAttachmentTitle:
      typeof l.participantsAttachmentTitle === 'string'
        ? l.participantsAttachmentTitle.trim().slice(0, 300)
        : '',
    participantsGroupLabel:
      typeof l.participantsGroupLabel === 'string'
        ? l.participantsGroupLabel.trim().slice(0, 160)
        : '',
    participantsGroupDates:
      typeof l.participantsGroupDates === 'string'
        ? l.participantsGroupDates.trim().slice(0, 240)
        : '',
    participantsGroupLink:
      typeof l.participantsGroupLink === 'string'
        ? l.participantsGroupLink.trim().slice(0, 240)
        : '',
    participantsRows: normalizeNotulenParticipantRowsServer(l.participantsRows),
    createdByUid:
      typeof l.createdByUid === 'string' && l.createdByUid.trim()
        ? l.createdByUid.trim()
        : 'system',
    createdByName:
      typeof l.createdByName === 'string' && l.createdByName.trim()
        ? l.createdByName.trim().slice(0, 100)
        : 'Sistem',
    createdAt: typeof l.createdAt === 'string' && l.createdAt ? l.createdAt : now,
    updatedAt: typeof l.updatedAt === 'string' && l.updatedAt ? l.updatedAt : now,
  };
}

function buildDefaultNotulenLettersServer(
  createdByUid = 'system',
  createdByName = 'Sistem'
): NotulenLetterRecord[] {
  const now = new Date().toISOString();
  const year = new Date().getFullYear();
  return [
    {
      id: 'ntl_undangan_rapat_default',
      category: 'undangan',
      status: 'draft',
      kop: { ...DEFAULT_BAYU_ASIH_KOP_SERVER },
      tempatTanggal: `Purwakarta, 15 Desember ${year}`,
      nomor: `800/042/Farmasi/${year}`,
      sifat: 'Penting',
      lampiran: 'Satu Berkas',
      hal: 'Undangan Rapat Koordinasi & Persiapan Stock Opname\nInstalasi Farmasi RSUD Bayu Asih',
      kepadaYth: 'Yth. Daftar Terlampir\nSeluruh Staf Instalasi Farmasi RSUD Bayu Asih',
      kepadaDi: 'Purwakarta',
      bodyHtml: [
        '<p>Dengan hormat,</p>',
        '<p>Dalam rangka evaluasi mutu pelayanan kefarmasian, sinkronisasi jadwal jaga shift bulanan, serta persiapan pelaksanaan Stock Opname Triwulan, bersama ini kami mengundang Bapak/Ibu untuk menghadiri rapat koordinasi yang akan diselenggarakan pada:</p>',
        '<table><tbody>',
        `<tr><td>Hari / Tanggal</td><td>:</td><td><b>Senin, 21 Desember ${year}</b></td></tr>`,
        '<tr><td>Waktu</td><td>:</td><td>09.00 WIB s.d. selesai</td></tr>',
        '<tr><td>Tempat</td><td>:</td><td>Ruang Rapat Instalasi Farmasi RSUD Bayu Asih</td></tr>',
        '<tr><td>Agenda</td><td>:</td><td>1. Evaluasi Pelayanan &amp; Ketidakhadiran Pegawai<br />2. Pembagian Tugas Stock Opname<br />3. Koordinasi Depo &amp; Gudang Farmasi</td></tr>',
        '</tbody></table>',
        '<p>Mengingat pentingnya rapat koordinasi ini, dimohon kehadiran Bapak/Ibu tepat pada waktunya sesuai daftar undangan terlampir.</p>',
      ].join(''),
      closingText:
        'Demikian surat undangan ini kami sampaikan, atas perhatian dan kerjasamanya diucapkan terima kasih.',
      signerTitle: 'Kepala Instalasi Farmasi\nRSUD Bayu Asih Kabupaten Purwakarta',
      signerName: 'Gina Dwi Lukasa, S.Farm., Apt.',
      signerNip: 'NIP. ........................................',
      tembusan: [
        'Direktur RSUD Bayu Asih Kabupaten Purwakarta;',
        'Kepala Bidang Pelayanan Penunjang;',
        'Arsip.',
      ],
      footerNote:
        'RSUD Bayu Asih Kabupaten Purwakarta — Instalasi Farmasi · Jl. Veteran No. 39 Purwakarta',
      fontSizePt: 12,
      includeScheduleAttachment: false,
      scheduleAttachmentTitle: `SUSUNAN ACARA RAPAT KOORDINASI\nINSTALASI FARMASI RSUD BAYU ASIH TAHUN ${year}`,
      scheduleAttachmentNote:
        '1. Peserta rapat dimohon hadir 15 menit sebelum acara dimulai.',
      scheduleRows: [
        {
          id: 'nsch_def_1',
          hariTanggal: `Senin, 21 Des ${year}`,
          waktu: '09.00 - 09.15 WIB',
          kegiatan: 'Pembukaan & Arahan Kepala Instalasi',
          pemateri: 'Kepala Instalasi Farmasi',
          keterangan: 'Ruang Rapat Farmasi',
        },
        {
          id: 'nsch_def_2',
          hariTanggal: `Senin, 21 Des ${year}`,
          waktu: '09.15 - 10.30 WIB',
          kegiatan: 'Evaluasi Depo & Pembagian Tugas Stock Opname',
          pemateri: 'PJ Gudang & PJ Depo',
          keterangan: 'Pembahasan & Notulensi',
        },
      ],
      includeParticipantsAttachment: true,
      participantsAttachmentTitle: `DAFTAR UNDANGAN RAPAT KOORDINASI\nINSTALASI FARMASI RSUD BAYU ASIH TAHUN ${year}`,
      participantsGroupLabel: 'Unit : Instalasi Farmasi RSUD Bayu Asih',
      participantsGroupDates: `Tanggal Pelaksanaan : Senin, 21 Desember ${year}`,
      participantsGroupLink: '',
      participantsRows: [
        {
          id: 'nprt_def_1',
          namaLengkap: 'Gina Dwi Lukasa, S.Farm., Apt.',
          nip: '—',
          unitKerja: 'RSUD BAYU ASIH — KEPALA INSTALASI FARMASI',
        },
        {
          id: 'nprt_def_2',
          namaLengkap: 'Dera Ariani, S.Farm., Apt.',
          nip: '—',
          unitKerja: 'RSUD BAYU ASIH — PJ GUDANG FARMASI',
        },
        {
          id: 'nprt_def_3',
          namaLengkap: 'Ria Yusriani Mardja, S.Si., Apt.',
          nip: '—',
          unitKerja: 'RSUD BAYU ASIH — PJ DEPO IRK / IGD',
        },
        {
          id: 'nprt_def_4',
          namaLengkap: 'Dian Permana Putra, S.Si., Apt.',
          nip: '—',
          unitKerja: 'RSUD BAYU ASIH — PJ DEPO EDELWEISS / RAJAL',
        },
      ],
      createdByUid,
      createdByName,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ntl_pemanggilan_template_pdf',
      category: 'pemanggilan',
      status: 'draft',
      kop: { ...DEFAULT_BAYU_ASIH_KOP_SERVER },
      tempatTanggal: `Purwakarta, 19 November ${year}`,
      nomor: `800.2.1/2086-Farmasi/${year}`,
      sifat: 'Segera',
      lampiran: 'Satu Berkas',
      hal: `Pemanggilan Peserta Sosialisasi &amp; Pelatihan Peningkatan Mutu\nPelayanan Kefarmasian RSUD Bayu Asih Tahun Anggaran ${year}`.replace(/&amp;/g, '&'),
      kepadaYth: 'Yth. Daftar Terlampir',
      kepadaDi: 'Purwakarta',
      bodyHtml: [
        `<p>Menindaklanjuti program peningkatan mutu layanan dan pencegahan maladministrasi pelayanan publik di lingkungan RSUD Bayu Asih Kabupaten Purwakarta Tahun Anggaran ${year}, bersama ini kami sampaikan daftar peserta dan jadwal kegiatan sosialisasi di Instalasi Farmasi RSUD Bayu Asih.</p>`,
        '<p>Kegiatan diselenggarakan secara <i>Blended Learning</i> (pembelajaran campuran) dengan memanfaatkan sesi pemaparan materi serta pembelajaran tatap muka, sesuai jadwal dan mekanisme terlampir.</p>',
        '<p>Untuk kemudahan komunikasi antara Panitia Penyelenggara dan Peserta dimohon kepada para Peserta dapat masuk/ <i>join</i> ke WhatsApp Group melalui tautan/ <i>link</i>, sebagai berikut:</p>',
        '<ol type="a">',
        '<li>Kelompok / Sesi 1 : <a href="https://s.id/Farmasi-BayuAsih-1" target="_blank" rel="noopener noreferrer">https://s.id/Farmasi-BayuAsih-1</a></li>',
        '<li>Kelompok / Sesi 2 : <a href="https://s.id/Farmasi-BayuAsih-2" target="_blank" rel="noopener noreferrer">https://s.id/Farmasi-BayuAsih-2</a></li>',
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
        'Wakil Direktur Pelayanan RSUD Bayu Asih;',
      ],
      footerNote:
        'Sesuai dengan ketentuan tata naskah dinas RSUD Bayu Asih Kabupaten Purwakarta, surat ini merupakan template resmi arsip internal.',
      fontSizePt: 11,
      includeScheduleAttachment: true,
      scheduleAttachmentTitle: `JADWAL PENYELENGGARAAN KEGIATAN\nPENINGKATAN MUTU PELAYANAN RSUD BAYU ASIH TAHUN ${year}`,
      scheduleAttachmentNote:
        '1. Untuk ID Rapat, Kode Sandi dan tautan/link Zoom Meeting akan disampaikan lebih lanjut pada WhatsApp Grup Peserta.',
      scheduleRows: [
        {
          id: 'nsch_p1',
          hariTanggal: `Senin, 23 November ${year}`,
          waktu: '08.30 - selesai',
          kegiatan: 'Pembukaan dan Penjelasan Program Kegiatan',
          pemateri: 'Kepala Instalasi Farmasi',
          keterangan: 'Daring untuk semua peserta (main room)',
        },
        {
          id: 'nsch_p2',
          hariTanggal: `Selasa, 24 November ${year}`,
          waktu: '08.00 - 09.30 WIB',
          kegiatan: 'Materi 1 — Pencegahan Maladministrasi Pelayanan Publik',
          pemateri: 'Narasumber Internal',
          keterangan: 'Kelompok 1 & 2',
        },
        {
          id: 'nsch_p3',
          hariTanggal: `Selasa, 24 November ${year}`,
          waktu: '09.45 - 11.15 WIB',
          kegiatan: 'Materi 2 — Evaluasi Mutu & Keselamatan Pasien',
          pemateri: 'Tim Mutu RSUD Bayu Asih',
          keterangan: 'Kelompok 1 & 2',
        },
      ],
      includeParticipantsAttachment: true,
      participantsAttachmentTitle: `DAFTAR PESERTA KEGIATAN\nRSUD BAYU ASIH KABUPATEN PURWAKARTA TAHUN ${year}`,
      participantsGroupLabel: 'Kelompok / Kelas 1',
      participantsGroupDates: `Tanggal Penyelenggaraan : 23 - 24 November ${year}`,
      participantsGroupLink: 'https://s.id/Farmasi-BayuAsih-1',
      participantsRows: [
        {
          id: 'nprt_p1',
          namaLengkap: 'REYHAN GIYANNABIL, S.Farm., Apt',
          nip: '199406242024211012',
          unitKerja: 'RSUD BAYU ASIH',
        },
        {
          id: 'nprt_p2',
          namaLengkap: 'WULAN PUSPITASARI, S.Farm., Apt',
          nip: '198709092024212010',
          unitKerja: 'RSUD BAYU ASIH',
        },
        {
          id: 'nprt_p3',
          namaLengkap: 'NENENG SUMIATI, S.Kep., Ners.',
          nip: '197804142007012010',
          unitKerja: 'RSUD BAYU ASIH',
        },
        {
          id: 'nprt_p4',
          namaLengkap: 'MAEMUNAH, A.Md.RMIK',
          nip: '198003052024212001',
          unitKerja: 'RSUD BAYU ASIH',
        },
      ],
      createdByUid,
      createdByName,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function ensureDefaultNotulenLetters(idx: VaultIndex): boolean {
  if (!Array.isArray(idx.notulenLetters)) {
    idx.notulenLetters = [];
  }
  if (idx.notulenLetters.length === 0) {
    idx.notulenLetters = buildDefaultNotulenLettersServer('system', 'Sistem');
    return true;
  }
  let changed = false;
  idx.notulenLetters = idx.notulenLetters.map((letter) => {
    if (
      letter.kop &&
      letter.kop.logoVariant === 'purwakarta' &&
      letter.kop.instansiName === 'RUMAH SAKIT UMUM DAERAH BAYU ASIH'
    ) {
      changed = true;
      return {
        ...letter,
        kop: { ...DEFAULT_BAYU_ASIH_KOP_SERVER },
      };
    }
    return letter;
  });
  return changed;
}

function normalizeSuratAttachmentServer(raw: unknown): SuratAttachmentInfoServer | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<SuratAttachmentInfoServer>;
  const fileName = typeof r.fileName === 'string' ? path.basename(r.fileName.trim()) : '';
  if (!fileName || !/^[a-zA-Z0-9_.-]+$/.test(fileName)) return null;
  return {
    fileName,
    originalName:
      typeof r.originalName === 'string' && r.originalName.trim()
        ? r.originalName.trim().slice(0, 180)
        : fileName,
    mimeType:
      typeof r.mimeType === 'string' && r.mimeType.trim()
        ? r.mimeType.trim().slice(0, 120)
        : guessMimeType(fileName),
    sizeBytes: typeof r.sizeBytes === 'number' && r.sizeBytes >= 0 ? Math.round(r.sizeBytes) : 0,
    uploadedAt:
      typeof r.uploadedAt === 'string' && r.uploadedAt.trim()
        ? r.uploadedAt
        : new Date().toISOString(),
  };
}

function normalizeSuratRegisterServer(raw: unknown): SuratRegisterRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<SuratRegisterRecord>;
  const id =
    typeof r.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(r.id.trim())
      ? r.id.trim()
      : `srt_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const folderType: SuratFolderTypeServer = r.folderType === 'masuk' ? 'masuk' : 'keluar';
  const judulSurat = typeof r.judulSurat === 'string' ? r.judulSurat.trim().slice(0, 260) : '';
  if (!judulSurat) return null;
  const now = new Date().toISOString();
  const str = (val: unknown, maxLen: number, fallback = ''): string =>
    typeof val === 'string' ? val.trim().slice(0, maxLen) : fallback;
  const rawDate = str(r.tanggalSurat, 24);
  const tanggalSurat = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : now.slice(0, 10);

  return {
    id,
    folderType,
    tanggalSurat,
    noSurat: str(r.noSurat, 120),
    judulSurat,
    lampiran: str(r.lampiran, 160) || '-',
    keterangan: str(r.keterangan, 600),
    attachment: normalizeSuratAttachmentServer(r.attachment),
    linkedLetterId:
      typeof r.linkedLetterId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(r.linkedLetterId.trim())
        ? r.linkedLetterId.trim()
        : undefined,
    createdByUid: str(r.createdByUid, 128, 'system') || 'system',
    createdByName: str(r.createdByName, 120, 'Sistem') || 'Sistem',
    createdAt: str(r.createdAt, 64, now) || now,
    updatedAt: str(r.updatedAt, 64, now) || now,
  };
}

function buildDefaultSuratRegistersServer(
  createdByUid = 'system',
  createdByName = 'Sistem'
): SuratRegisterRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'srt_keluar_proker_2027',
      folderType: 'keluar',
      tanggalSurat: '2026-12-11',
      noSurat: 'KS.04/064/IFRS/2026',
      judulSurat: 'Undangan Rapat Program Kerja Tahun 2027',
      lampiran: '-',
      keterangan: 'Kepada Para Koordinator Instalasi Farmasi RSUD Bayu Asih Purwakarta',
      attachment: null,
      linkedLetterId: 'ntl_undangan_proker_2027',
      createdByUid,
      createdByName,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'srt_masuk_bkpsdm_2026',
      folderType: 'masuk',
      tanggalSurat: '2026-11-19',
      noSurat: '800.2.1/2086-BangSDM/2026',
      judulSurat: 'Pemanggilan Peserta Pelatihan Pencegahan Maladministrasi Pelayanan Publik',
      lampiran: 'Satu Berkas',
      keterangan: 'Dari BKPSDM Kabupaten Purwakarta — Jadwal & Daftar Peserta RSUD Bayu Asih',
      attachment: null,
      createdByUid,
      createdByName,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function removeSuratFile(fileName: string): void {
  if (!fileName) return;
  const safe = path.basename(fileName);
  const fullPath = path.join(SURAT_FILES_DIR, safe);
  if (fs.existsSync(fullPath)) {
    fs.unlink(fullPath, () => {});
  }
}

function normalizeUmanFileRefServer(raw: unknown): UmanAttachedFileInfoServer | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<UmanAttachedFileInfoServer>;
  const fileName = typeof r.fileName === 'string' ? path.basename(r.fileName.trim()) : '';
  if (!fileName) return null;
  return {
    fileName,
    originalName:
      typeof r.originalName === 'string' && r.originalName.trim()
        ? r.originalName.trim().slice(0, 180)
        : fileName,
    mimeType:
      typeof r.mimeType === 'string' && r.mimeType.trim()
        ? r.mimeType.trim().slice(0, 120)
        : guessMimeType(fileName),
    sizeBytes: typeof r.sizeBytes === 'number' && r.sizeBytes >= 0 ? Math.round(r.sizeBytes) : 0,
    uploadedAt:
      typeof r.uploadedAt === 'string' && r.uploadedAt.trim()
        ? r.uploadedAt
        : new Date().toISOString(),
  };
}

function normalizeUmanPackageServer(raw: unknown): UmanPackageRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const u = raw as Partial<UmanPackageRecord>;
  const now = new Date().toISOString();
  const id =
    typeof u.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(u.id.trim())
      ? u.id.trim()
      : `uman_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

  const rawUnd = u.undangan && typeof u.undangan === 'object' ? u.undangan : ({} as Partial<UmanUndanganSectionServer>);
  const undangan: UmanUndanganSectionServer = {
    tempatTanggal:
      typeof rawUnd.tempatTanggal === 'string' ? rawUnd.tempatTanggal.trim().slice(0, 120) : '',
    nomor: typeof rawUnd.nomor === 'string' ? rawUnd.nomor.trim().slice(0, 120) : '',
    sifat: typeof rawUnd.sifat === 'string' ? rawUnd.sifat.trim().slice(0, 60) : 'Biasa',
    lampiran: typeof rawUnd.lampiran === 'string' ? rawUnd.lampiran.trim().slice(0, 80) : '-',
    hal: typeof rawUnd.hal === 'string' ? rawUnd.hal.trim().slice(0, 200) : 'Undangan Rapat',
    kepadaYth:
      typeof rawUnd.kepadaYth === 'string' ? rawUnd.kepadaYth.trim().slice(0, 300) : '',
    kepadaDi: typeof rawUnd.kepadaDi === 'string' ? rawUnd.kepadaDi.trim().slice(0, 120) : 'Tempat',
    openingText:
      typeof rawUnd.openingText === 'string' ? rawUnd.openingText.trim().slice(0, 600) : '',
    hari: typeof rawUnd.hari === 'string' ? rawUnd.hari.trim().slice(0, 60) : '',
    tanggal: typeof rawUnd.tanggal === 'string' ? rawUnd.tanggal.trim().slice(0, 80) : '',
    waktu: typeof rawUnd.waktu === 'string' ? rawUnd.waktu.trim().slice(0, 80) : '',
    acara: typeof rawUnd.acara === 'string' ? rawUnd.acara.trim().slice(0, 240) : '',
    tempat: typeof rawUnd.tempat === 'string' ? rawUnd.tempat.trim().slice(0, 200) : '',
    closingText:
      typeof rawUnd.closingText === 'string' ? rawUnd.closingText.trim().slice(0, 800) : '',
    signerTitle:
      typeof rawUnd.signerTitle === 'string' ? rawUnd.signerTitle.trim().slice(0, 220) : '',
    signerName:
      typeof rawUnd.signerName === 'string' ? rawUnd.signerName.trim().slice(0, 140) : '',
    signerNip: typeof rawUnd.signerNip === 'string' ? rawUnd.signerNip.trim().slice(0, 120) : '',
    footerNote:
      typeof rawUnd.footerNote === 'string' ? rawUnd.footerNote.trim().slice(0, 260) : '',
  };

  const attendanceRows: UmanAttendanceRowServer[] = Array.isArray(u.attendanceRows)
    ? (u.attendanceRows as unknown[])
        .slice(0, 300)
        .filter((r): r is Partial<UmanAttendanceRowServer> => Boolean(r && typeof r === 'object'))
        .map((r, idx) => {
          const sigRaw = typeof r.signatureDataUrl === 'string' ? r.signatureDataUrl.trim() : '';
          const signatureDataUrl =
            /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(sigRaw) && sigRaw.length <= 80000
              ? sigRaw
              : '';
          return {
            id:
              typeof r.id === 'string' && r.id.trim()
                ? r.id.trim().slice(0, 60)
                : `att_${idx + 1}`,
            namaPeserta:
              typeof r.namaPeserta === 'string' ? r.namaPeserta.trim().slice(0, 160) : '',
            jabatan: typeof r.jabatan === 'string' ? r.jabatan.trim().slice(0, 120) : '',
            unitDepo: typeof r.unitDepo === 'string' ? r.unitDepo.trim().slice(0, 120) : '',
            hadir: typeof r.hadir === 'boolean' ? r.hadir : true,
            signatureDataUrl,
          };
        })
    : [];

  const photos: UmanPhotoItemServer[] = Array.isArray(u.photos)
    ? (u.photos as unknown[])
        .slice(0, 40)
        .filter((p): p is Partial<UmanPhotoItemServer> => Boolean(p && typeof p === 'object'))
        .map((p, idx) => ({
          id: typeof p.id === 'string' && p.id.trim() ? p.id.trim().slice(0, 60) : `pho_${idx + 1}`,
          fileName: typeof p.fileName === 'string' ? path.basename(p.fileName.trim()) : '',
          originalName:
            typeof p.originalName === 'string' ? p.originalName.trim().slice(0, 180) : 'foto.jpg',
          mimeType:
            typeof p.mimeType === 'string' && p.mimeType.trim()
              ? p.mimeType.trim().slice(0, 80)
              : 'image/jpeg',
          sizeBytes: typeof p.sizeBytes === 'number' && p.sizeBytes >= 0 ? Math.round(p.sizeBytes) : 0,
          caption: typeof p.caption === 'string' ? p.caption.trim().slice(0, 260) : '',
          uploadedAt: typeof p.uploadedAt === 'string' && p.uploadedAt.trim() ? p.uploadedAt : now,
        }))
        .filter((p) => Boolean(p.fileName))
    : [];

  const materials: UmanMaterialItemServer[] = Array.isArray(u.materials)
    ? (u.materials as unknown[])
        .slice(0, 40)
        .filter((m): m is Partial<UmanMaterialItemServer> => Boolean(m && typeof m === 'object'))
        .map((m, idx) => {
          const rawUrl = typeof m.externalUrl === 'string' ? m.externalUrl.trim() : '';
          const externalUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl.slice(0, 500) : '';
          return {
            id:
              typeof m.id === 'string' && m.id.trim() ? m.id.trim().slice(0, 60) : `mat_${idx + 1}`,
            title:
              typeof m.title === 'string' && m.title.trim()
                ? m.title.trim().slice(0, 200)
                : typeof m.originalName === 'string' && m.originalName.trim()
                  ? m.originalName.trim().slice(0, 200)
                  : 'Materi Rapat',
            fileName: typeof m.fileName === 'string' ? path.basename(m.fileName.trim()) : '',
            originalName:
              typeof m.originalName === 'string' ? m.originalName.trim().slice(0, 180) : '',
            mimeType:
              typeof m.mimeType === 'string' ? m.mimeType.trim().slice(0, 120) : '',
            sizeBytes:
              typeof m.sizeBytes === 'number' && m.sizeBytes >= 0 ? Math.round(m.sizeBytes) : 0,
            externalUrl,
            notes: typeof m.notes === 'string' ? m.notes.trim().slice(0, 600) : '',
            uploadedAt: typeof m.uploadedAt === 'string' && m.uploadedAt.trim() ? m.uploadedAt : now,
          };
        })
    : [];

  return {
    id,
    title:
      typeof u.title === 'string' && u.title.trim()
        ? u.title.trim().slice(0, 220)
        : undangan.acara || 'UMAN Rapat Instalasi Farmasi',
    meetingDate:
      typeof u.meetingDate === 'string' ? u.meetingDate.trim().slice(0, 80) : undangan.tanggal,
    status: u.status === 'final' ? 'final' : 'draft',
    linkedLetterId: typeof u.linkedLetterId === 'string' ? u.linkedLetterId.trim().slice(0, 80) : '',
    includeUndanganInExport: u.includeUndanganInExport !== false,
    undangan,
    undanganAttachmentFile: normalizeUmanFileRefServer(u.undanganAttachmentFile),
    includeAttendanceInExport: u.includeAttendanceInExport !== false,
    attendanceTitle:
      typeof u.attendanceTitle === 'string' && u.attendanceTitle.trim()
        ? u.attendanceTitle.trim().slice(0, 160)
        : 'DAFTAR HADIR RAPAT',
    attendanceSubtitle:
      typeof u.attendanceSubtitle === 'string'
        ? u.attendanceSubtitle.trim().slice(0, 160)
        : 'LAMPIRAN NOTULEN KEGIATAN',
    attendanceHariTanggal:
      typeof u.attendanceHariTanggal === 'string' ? u.attendanceHariTanggal.trim().slice(0, 100) : '',
    attendanceWaktu:
      typeof u.attendanceWaktu === 'string' ? u.attendanceWaktu.trim().slice(0, 80) : '',
    attendanceTempat:
      typeof u.attendanceTempat === 'string' ? u.attendanceTempat.trim().slice(0, 160) : '',
    attendanceAcara:
      typeof u.attendanceAcara === 'string' ? u.attendanceAcara.trim().slice(0, 220) : '',
    attendancePimpinan:
      typeof u.attendancePimpinan === 'string' ? u.attendancePimpinan.trim().slice(0, 160) : '',
    attendanceRows,
    attendanceSignerLocationDate:
      typeof u.attendanceSignerLocationDate === 'string'
        ? u.attendanceSignerLocationDate.trim().slice(0, 120)
        : '',
    attendanceSignerRole:
      typeof u.attendanceSignerRole === 'string'
        ? u.attendanceSignerRole.trim().slice(0, 120)
        : 'Pimpinan Rapat / Notulis,',
    attendanceSignerName:
      typeof u.attendanceSignerName === 'string' ? u.attendanceSignerName.trim().slice(0, 160) : '',
    attendanceFooterNote:
      typeof u.attendanceFooterNote === 'string' ? u.attendanceFooterNote.trim().slice(0, 260) : '',
    includeNotulenInExport: u.includeNotulenInExport !== false,
    notulenRapat:
      typeof u.notulenRapat === 'string' && u.notulenRapat.trim()
        ? u.notulenRapat.trim().slice(0, 160)
        : 'Instalasi Farmasi',
    notulenHariTanggal:
      typeof u.notulenHariTanggal === 'string' ? u.notulenHariTanggal.trim().slice(0, 100) : '',
    notulenWaktuPanggilan:
      typeof u.notulenWaktuPanggilan === 'string'
        ? u.notulenWaktuPanggilan.trim().slice(0, 80)
        : '',
    notulenWaktuRapat:
      typeof u.notulenWaktuRapat === 'string' ? u.notulenWaktuRapat.trim().slice(0, 80) : '',
    notulenAcara: typeof u.notulenAcara === 'string' ? u.notulenAcara.trim().slice(0, 220) : '',
    notulenAnggota: Array.isArray(u.notulenAnggota)
      ? u.notulenAnggota
          .map((x) => String(x || '').trim().slice(0, 160))
          .filter(Boolean)
          .slice(0, 100)
      : [],
    notulenKegiatan: Array.isArray(u.notulenKegiatan)
      ? u.notulenKegiatan
          .map((x) => String(x || '').trim().slice(0, 200))
          .filter(Boolean)
          .slice(0, 40)
      : [],
    notulenPembahasanHtml: sanitizeNotulenBodyHtmlServer(u.notulenPembahasanHtml),
    notulenKeputusanHtml: sanitizeNotulenBodyHtmlServer(u.notulenKeputusanHtml),
    notulenSignerRole:
      typeof u.notulenSignerRole === 'string'
        ? u.notulenSignerRole.trim().slice(0, 120)
        : 'Pimpinan Rapat',
    notulenSignerName:
      typeof u.notulenSignerName === 'string' ? u.notulenSignerName.trim().slice(0, 160) : '',
    notulenFooterNote:
      typeof u.notulenFooterNote === 'string' ? u.notulenFooterNote.trim().slice(0, 260) : '',
    includeDocumentationInExport: u.includeDocumentationInExport !== false,
    documentationHeading:
      typeof u.documentationHeading === 'string' ? u.documentationHeading.trim().slice(0, 220) : '',
    photos,
    includeMaterialsInExport: u.includeMaterialsInExport !== false,
    materialsSummary:
      typeof u.materialsSummary === 'string' ? u.materialsSummary.trim().slice(0, 1200) : '',
    materials,
    createdByUid: typeof u.createdByUid === 'string' && u.createdByUid.trim() ? u.createdByUid : 'system',
    createdByName:
      typeof u.createdByName === 'string' && u.createdByName.trim() ? u.createdByName : 'Sistem',
    createdAt: typeof u.createdAt === 'string' && u.createdAt.trim() ? u.createdAt : now,
    updatedAt: typeof u.updatedAt === 'string' && u.updatedAt.trim() ? u.updatedAt : now,
  };
}

function buildDefaultUmanPackagesServer(actorUid = 'system', actorName = 'Sistem'): UmanPackageRecord[] {
  const now = new Date().toISOString();
  const participants = [
    'Gina Dwi Lukasa., S.Farm., Apt.',
    'Dera Ariani., S.Farm., Apt.',
    'Ria Yusriani Mardja., S.Si., Apt.',
    'Ati Maryati, S.Farm., Apt',
    'Riki Hamdan W , S.Farm., Apt.',
  ];
  return [
    {
      id: 'uman_rapat_proker_2027',
      title: 'Rapat Program Kerja 2027',
      meetingDate: '14 Desember 2026',
      status: 'final',
      linkedLetterId: '',
      includeUndanganInExport: true,
      undangan: {
        tempatTanggal: 'Purwakarta, 11 Desember 2026',
        nomor: 'KS.04/064/IFRS/2026',
        sifat: 'Biasa',
        lampiran: '-',
        hal: 'Undangan Rapat',
        kepadaYth: 'Yth. Para Koordinator Instalasi Farmasi\nRSUD Bayu Asih Purwakarta',
        kepadaDi: 'Tempat',
        openingText:
          'Bersama ini kami mengundang kehadiran Bapak/Ibu/Saudara/i pada pertemuan yang akan dilaksanakan pada :',
        hari: 'Senin',
        tanggal: '14 Desember 2026',
        waktu: '09.00 s.d. Selesai',
        acara: 'Rapat Program Kerja 2027',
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
      attendanceHariTanggal: 'Senin, 14 Desember 2026',
      attendanceWaktu: '09:00 - 11:00 WIB',
      attendanceTempat: 'Ruang Kepala Instalasi',
      attendanceAcara: 'Rapat Program Kerja 2027',
      attendancePimpinan: 'Gina Dwi Lukasa., S.Farm., Apt.',
      attendanceRows: participants.map((namaPeserta, i) => ({
        id: `att_proker_${i + 1}`,
        namaPeserta,
        jabatan: 'Apoteker',
        unitDepo: 'Instalasi Farmasi',
        hadir: true,
        signatureDataUrl: '',
      })),
      attendanceSignerLocationDate: 'Purwakarta, 14 Desember 2026',
      attendanceSignerRole: 'Pimpinan Rapat / Notulis,',
      attendanceSignerName: 'Gina Dwi Lukasa., S.Farm., Apt.',
      attendanceFooterNote:
        'Instalasi Farmasi RSUD "BAYU ASIH" Kabupaten Purwakarta · Lampiran Notulen Rapat Resmi',
      includeNotulenInExport: true,
      notulenRapat: 'Instalasi Farmasi',
      notulenHariTanggal: 'Senin, 14 Desember 2026',
      notulenWaktuPanggilan: '09.00 WIB',
      notulenWaktuRapat: '09.00 WIB - Selesai',
      notulenAcara: 'Rapat Program Kerja 2027',
      notulenAnggota: participants,
      notulenKegiatan: [
        'Pembukaan',
        'Presentasi dan Pembahasan Rapat Program Kerja 2027',
        'Diskusi',
        'Penutup',
      ],
      notulenPembahasanHtml:
        '<ol><li>Pembahasan evaluasi pelaksanaan kegiatan dan tindak lanjut program kerja.</li></ol>',
      notulenKeputusanHtml: [
        '<p><b>A. Judul Bagian Keputusan :</b></p>',
        '<ol>',
        '<li><b>Administrasi dan Pelaporan</b><ul><li>Menyusun dokumen sesuai dengan kelompok masing-masing</li><li>Dokumen terdiri dari dokumen fisik dan digital dengan nama filenya arsip digital 2027</li><li>Membuat juknis internal terkait CAP</li><li>Membuat rekap kehadiran perbulan dan dilaporkan tiap triwulan</li><li>Membuat penyusunan bukti-bukti dokumen</li></ul></li>',
        '<li><b>Pengelolaan Perbekalan</b><ul><li>Memaksimalkan terpenuhinya obat dan BMHP untuk pelayanan</li><li>Meminimalkan obat expire date</li><li>Optimalisasi penyimpanan obat terutama obat LASA</li><li>Membuat jadwal stock opname 1 tahun kedepan</li><li>Kendali mutu dan biaya perbekalan dengan membuat daftar restriksi</li></ul></li>',
        '<li><b>Mutu</b><ul><li>Indikator mutu unit 2027: Tidak adanya kejadian medication error, Retur obat yang tidak dipakai pasien, Ketersediaan obat alteplase</li><li>Menentukan supervisi bulanan maksimal di tanggal tertentu</li><li>FGD Apoteker dilaksanakan minimal 4 kali dalam setahun</li><li>FGD TTK dilaksanakan minimal 2 kali dalam 1 tahun</li><li>Penyimpanan obat berdasarkan farmakologi dimulai depo rawat jalan</li></ul></li>',
        '<li><b>Pelayanan Farmasi</b><ul><li>Memperkuat farmasi klinis di tahun 2027</li><li>Evaluasi delivery dan sampeur setiap 3 bulan sekali</li><li>Persiapan layanan KJSU 2027 target akhir tahun</li><li>Persiapan poli klinik sore</li><li>Memastikan pelayanan berjalan dengan baik dan kebutuhan SDM terpenuhi</li><li>Persiapan pembukaan depo farmasi rawat inap 2 shift</li></ul></li>',
        '</ol>',
      ].join(''),
      notulenSignerRole: 'Pimpinan Rapat',
      notulenSignerName: 'Gina Dwi Lukasa., S.Farm., Apt.',
      notulenFooterNote:
        'Instalasi Farmasi RSUD "BAYU ASIH" Kabupaten Purwakarta · Jl. Veteran Nomor 39, Purwakarta',
      includeDocumentationInExport: true,
      documentationHeading: 'Foto Rapat Program Kerja 2027 Tanggal 14 Desember 2026',
      photos: [],
      includeMaterialsInExport: true,
      materialsSummary: 'Lampiran bahan presentasi Rapat Program Kerja Instalasi Farmasi Tahun 2027.',
      materials: [],
      createdByUid: actorUid,
      createdByName: actorName,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function ensureDefaultUmanPackages(idx: VaultIndex): boolean {
  if (!Array.isArray(idx.umanPackages)) {
    idx.umanPackages = [];
  }
  if (idx.umanPackages.length > 0) return false;
  idx.umanPackages = buildDefaultUmanPackagesServer('system', 'Sistem');
  return true;
}

function normalizeEmployeeNameForShiftMatchServer(name: string): string {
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

function doesEmployeeNameMatchShiftServer(
  absenceName: string,
  shiftEmployeeName: string
): boolean {
  const a = normalizeEmployeeNameForShiftMatchServer(absenceName);
  const b = normalizeEmployeeNameForShiftMatchServer(shiftEmployeeName);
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

function absenceReasonToShiftCodeServer(alasan: AbsenceReasonSlotValue): 'C' | 'SK' | '' {
  if (alasan === 'CUTI' || alasan === 'CUTI ALASAN PENTING') return 'C';
  if (alasan === 'SAKIT') return 'SK';
  return '';
}

function extractReportAbsenceSlots(rep: EmployeeAbsenceReportRecord): Array<{
  nama: string;
  alasan: AbsenceReasonSlotValue;
  code: 'C' | 'SK';
}> {
  const slots: Array<{ nama: string; alasan: AbsenceReasonSlotValue }> = [
    { nama: rep.pegawai1Nama, alasan: rep.pegawai1Alasan },
    { nama: rep.pegawai2Nama, alasan: rep.pegawai2Alasan },
    { nama: rep.pegawai3Nama, alasan: rep.pegawai3Alasan },
    { nama: rep.pegawai4Nama, alasan: rep.pegawai4Alasan },
    { nama: rep.pegawai5Nama, alasan: rep.pegawai5Alasan },
    { nama: rep.pegawai6Nama, alasan: rep.pegawai6Alasan },
    { nama: rep.pegawai7Nama, alasan: rep.pegawai7Alasan },
  ];
  const out: Array<{ nama: string; alasan: AbsenceReasonSlotValue; code: 'C' | 'SK' }> = [];
  for (const slot of slots) {
    const code = absenceReasonToShiftCodeServer(slot.alasan);
    if (slot.nama && code) {
      out.push({ nama: slot.nama, alasan: slot.alasan, code });
    }
  }
  return out;
}

function syncShiftSchedulesWithAbsencesServer(idx: VaultIndex): {
  changed: boolean;
  touchedRows: ShiftScheduleRecord[];
} {
  if (!Array.isArray(idx.shiftSchedules) || !Array.isArray(idx.employeeAbsenceReports)) {
    return { changed: false, touchedRows: [] };
  }
  let changed = false;
  const touchedMap = new Map<string, ShiftScheduleRecord>();
  const now = new Date().toISOString();

  for (const rep of idx.employeeAbsenceReports) {
    const tgl = String(rep.tanggal || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}/.test(tgl)) continue;
    const monthYm = tgl.slice(0, 7);
    const dayNum = Number(tgl.slice(8, 10));
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) continue;
    const dayIdx = dayNum - 1;
    const slots = extractReportAbsenceSlots(rep);
    if (slots.length === 0) continue;

    for (const row of idx.shiftSchedules) {
      if (row.monthYm !== monthYm || dayIdx >= row.days.length) continue;
      for (const slot of slots) {
        if (!doesEmployeeNameMatchShiftServer(slot.nama, row.employeeName)) continue;
        const current = (row.days[dayIdx] || '').toUpperCase();
        if (current !== 'L' && current !== slot.code) {
          row.days[dayIdx] = slot.code;
          row.updatedAt = now;
          changed = true;
          touchedMap.set(row.id, row);
        }
      }
    }
  }

  return { changed, touchedRows: Array.from(touchedMap.values()) };
}

function revertRemovedAbsenceFromShiftsServer(
  idx: VaultIndex,
  tanggal: string,
  removedSlots: Array<{ nama: string; code: 'C' | 'SK' }>
): ShiftScheduleRecord[] {
  const tgl = String(tanggal || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(tgl) || removedSlots.length === 0) return [];
  const monthYm = tgl.slice(0, 7);
  const dayNum = Number(tgl.slice(8, 10));
  if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) return [];
  const dayIdx = dayNum - 1;
  const now = new Date().toISOString();
  const touchedMap = new Map<string, ShiftScheduleRecord>();

  // Collect remaining active absence codes for the same date
  const remainingForDate = idx.employeeAbsenceReports
    .filter((r) => String(r.tanggal || '').trim() === tgl)
    .flatMap((r) => extractReportAbsenceSlots(r));

  for (const slot of removedSlots) {
    for (const row of idx.shiftSchedules) {
      if (row.monthYm !== monthYm || dayIdx >= row.days.length) continue;
      if (!doesEmployeeNameMatchShiftServer(slot.nama, row.employeeName)) continue;
      const stillAbsent = remainingForDate.some((rem) =>
        doesEmployeeNameMatchShiftServer(rem.nama, row.employeeName)
      );
      if (stillAbsent) continue;
      if (row.days[dayIdx] === slot.code) {
        const seedRow =
          DEFAULT_NOVEMBER_2026_SHIFTS_SEED.find((s) => s.id === row.id) ||
          DEFAULT_DECEMBER_2026_SHIFTS_SEED.find((s) => s.id === row.id) ||
          DEFAULT_JANUARY_2027_SHIFTS_SEED.find((s) => s.id === row.id);
        const restored =
          seedRow && dayIdx < seedRow.days.length
            ? seedRow.days[dayIdx]
            : ('P' as ShiftCodeCell);
        row.days[dayIdx] = restored;
        row.updatedAt = now;
        touchedMap.set(row.id, row);
      }
    }
  }

  return Array.from(touchedMap.values());
}

function ensureDefaultFolders(idx: VaultIndex): boolean {
  let changed = false;
  const now = new Date().toISOString();

  const hasTrolleyFolder = idx.folders.some(
    (f) => f.name.trim().toLowerCase() === 'laporan troli emergensi'
  );
  if (!hasTrolleyFolder) {
    const laporanCategory =
      idx.categories.find((c) => c.name.trim().toUpperCase() === 'LAPORAN')?.name ||
      idx.categories[0]?.name ||
      'LAPORAN';
    idx.folders.unshift({
      id: 'fld_laporan_troli_emergensi',
      name: 'LAPORAN TROLI EMERGENSI',
      department: laporanCategory,
      description: 'Formulir pemantauan dan arsip laporan troli emergensi instalasi farmasi.',
      parentId: '',
      createdByUid: 'system',
      createdByName: 'Sistem',
      createdAt: now,
      updatedAt: now,
    });
    changed = true;
  }

  const hasKehadiranFolder = idx.folders.some((f) =>
    f.name.trim().toLowerCase().includes('kehadiran')
  );
  if (!hasKehadiranFolder) {
    const kehadiranCategory =
      idx.categories.find((c) => c.name.trim().toUpperCase() === 'DAFTAR KEHADIRAN PEGAWAI')
        ?.name || 'DAFTAR KEHADIRAN PEGAWAI';
    idx.folders.push({
      id: 'fld_daftar_kehadiran_pegawai',
      name: 'DAFTAR KEHADIRAN PEGAWAI',
      department: kehadiranCategory,
      description:
        'Formulir ketidakhadiran pegawai dengan master data otomatis dan arsip daftar hadir pegawai.',
      parentId: '',
      createdByUid: 'system',
      createdByName: 'Sistem',
      createdAt: now,
      updatedAt: now,
    });
    changed = true;
  }

  const hasAtkFolder = idx.folders.some((f) =>
    f.name.trim().toLowerCase().includes('permintaan')
  );
  if (!hasAtkFolder) {
    const laporanCategory =
      idx.categories.find((c) => c.name.trim().toUpperCase() === 'LAPORAN')?.name ||
      idx.categories[0]?.name ||
      'LAPORAN';
    idx.folders.push({
      id: 'fld_permintaan_atk',
      name: 'PERMINTAAN ATK',
      department: laporanCategory,
      description: 'Formulir pengajuan permintaan barang dan ATK per depo / unit farmasi.',
      parentId: '',
      createdByUid: 'system',
      createdByName: 'Sistem',
      createdAt: now,
      updatedAt: now,
    });
    changed = true;
  }

  const hasArchiveRoot = idx.folders.some((f) => f.id === ARCHIVE_ROOT_FOLDER_ID);
  if (!hasArchiveRoot) {
    const laporanCategory =
      idx.categories.find((c) => c.name.trim().toUpperCase() === 'LAPORAN')?.name ||
      idx.categories[0]?.name ||
      'LAPORAN';
    idx.folders.unshift({
      id: ARCHIVE_ROOT_FOLDER_ID,
      name: 'ARSIP TAHUNAN',
      department: laporanCategory,
      description: 'Wadah utama folder arsip dokumen per tahun.',
      parentId: '',
      createdByUid: 'system',
      createdByName: 'Sistem',
      createdAt: now,
      updatedAt: now,
    });
    const hasYearFolder = idx.folders.some((f) => f.parentId === ARCHIVE_ROOT_FOLDER_ID);
    if (!hasYearFolder) {
      idx.folders.push({
        id: 'fld_arsip_tahun_2026',
        name: '2026',
        department: laporanCategory,
        description: 'Arsip dokumen instalasi farmasi tahun 2026.',
        parentId: ARCHIVE_ROOT_FOLDER_ID,
        createdByUid: 'system',
        createdByName: 'Sistem',
        createdAt: now,
        updatedAt: now,
      });
    }
    changed = true;
  }

  return changed;
}

function isSpkRkkRecord(
  file: Pick<FileRecord, 'department' | 'folderId'>,
  folders: FolderRecord[]
): boolean {
  if ((file.department || '').trim().toUpperCase().includes('SPK')) {
    return true;
  }
  const folderMap = new Map<string, FolderRecord>();
  folders.forEach((f) => folderMap.set(f.id, f));
  let cursor = file.folderId || '';
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const fld = folderMap.get(cursor);
    if (!fld) break;
    if (
      (fld.name || '').trim().toUpperCase().includes('SPK') ||
      (fld.department || '').trim().toUpperCase().includes('SPK')
    ) {
      return true;
    }
    cursor = fld.parentId || '';
  }
  return false;
}

function ensureActiveSpkRkkFiles(idx: VaultIndex): boolean {
  let changed = false;
  for (const f of idx.files) {
    if (f.status !== 'active' && isSpkRkkRecord(f, idx.folders)) {
      f.status = 'active';
      f.updatedAt = new Date().toISOString();
      changed = true;
    }
  }
  return changed;
}

function collectDescendantFolderIds(rootFolderId: string, folders: FolderRecord[]): Set<string> {
  const result = new Set<string>([rootFolderId]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const f of folders) {
      if (f.parentId && result.has(f.parentId) && !result.has(f.id)) {
        result.add(f.id);
        expanded = true;
      }
    }
  }
  return result;
}

function getFolderPathLabelServer(idx: VaultIndex, folderId?: string): string {
  const cleanId = (folderId || '').trim();
  if (!cleanId) return 'Folder Utama';
  const folderMap = new Map(idx.folders.map((f) => [f.id, f]));
  const parts: string[] = [];
  let cursor = cleanId;
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const fld = folderMap.get(cursor);
    if (!fld) break;
    parts.unshift(fld.name);
    cursor = fld.parentId || '';
  }
  return parts.length > 0 ? parts.join(' / ') : 'Folder Utama';
}

function appendAuditLog(
  idx: VaultIndex,
  emp: VerifiedEmployee,
  entry: {
    action: AuditLogAction;
    fileId: string;
    fileName: string;
    folderId?: string;
    folderName?: string;
    detail?: string;
  }
): DownloadLogRecord {
  const resolvedFolderId = (entry.folderId || '').trim();
  const resolvedFolderName = (
    entry.folderName || getFolderPathLabelServer(idx, resolvedFolderId)
  ).slice(0, 160);
  const log: DownloadLogRecord = {
    id: makeId('log'),
    action: entry.action,
    fileId: entry.fileId,
    fileName: entry.fileName.slice(0, 140),
    folderId: resolvedFolderId,
    folderName: resolvedFolderName,
    detail: (entry.detail || '').slice(0, 240),
    userId: emp.uid,
    userName: emp.fullName,
    userEmail: emp.email,
    department: emp.department,
    downloadedAt: new Date().toISOString(),
  };
  idx.logs.unshift(log);
  if (idx.logs.length > 1000) {
    idx.logs = idx.logs.slice(0, 1000);
  }
  return log;
}

function enrichAuditLogs(idx: VaultIndex, logs: DownloadLogRecord[]): DownloadLogRecord[] {
  const fileMap = new Map(idx.files.map((f) => [f.id, f]));
  return logs.map((log) => {
    const fileMatch = fileMap.get(log.fileId);
    const resolvedFolderId = log.folderId || fileMatch?.folderId || '';
    const resolvedFolderName =
      log.folderName ||
      (resolvedFolderId ? getFolderPathLabelServer(idx, resolvedFolderId) : log.department || 'Folder Utama');
    return {
      ...log,
      action: log.action || 'download',
      folderId: resolvedFolderId,
      folderName: resolvedFolderName,
      detail: log.detail || '',
    };
  });
}

function withDiskAvailability(files: FileRecord[]): Array<FileRecord & { fileAvailableOnDisk: boolean }> {
  return files.map((f) => {
    const safeName = path.basename(f.storageName || '');
    const exists = Boolean(safeName && fs.existsSync(path.join(FILES_DIR, safeName)));
    return {
      ...f,
      fileAvailableOnDisk: exists,
    };
  });
}

function readIndex(): VaultIndex {
  const primary = parseIndexFile(INDEX_FILE);
  const backup = parseIndexFile(BACKUP_INDEX_FILE);

  if (primary) {
    // If primary was accidentally reset/truncated while backup still holds data, recover from backup
    const backupHasLostRecords =
      backup &&
      ((primary.index.files.length === 0 && backup.index.files.length > 0) ||
        (primary.index.emergencyTrolleyReports.length === 0 &&
          backup.index.emergencyTrolleyReports.length > 0) ||
        (primary.index.temperatureMonitoringReports.length === 0 &&
          backup.index.temperatureMonitoringReports.length > 0) ||
        (primary.index.employeeAbsenceReports.length === 0 &&
          backup.index.employeeAbsenceReports.length > 0) ||
        (primary.index.masterEmployees.length === 0 &&
          backup.index.masterEmployees.length > 0) ||
        (primary.index.atkRequests.length === 0 && backup.index.atkRequests.length > 0) ||
        (primary.index.masterAtkItems.length === 0 && backup.index.masterAtkItems.length > 0) ||
        (primary.index.shiftSchedules.length === 0 && backup.index.shiftSchedules.length > 0) ||
        (primary.index.folders.length <= 1 &&
          backup.index.folders.length > primary.index.folders.length));

    if (backupHasLostRecords && backup) {
      ensureDefaultFolders(backup.index);
      ensureDefaultMasterEmployees(backup.index);
      ensureDefaultShiftSchedules(backup.index);
      ensureDefaultStockOpnamePlans(backup.index);
      ensureDefaultNotulenLetters(backup.index);
      ensureDefaultUmanPackages(backup.index);
      if (!backup.hadSuratRegisters) {
        backup.index.suratRegisters = buildDefaultSuratRegistersServer('system', 'Sistem');
      }
      ensureBootstrapEmployees(backup.index);
      syncShiftSchedulesWithAbsencesServer(backup.index);
      ensureActiveSpkRkkFiles(backup.index);
      writeIndex(backup.index);
      return backup.index;
    }

    const seededFolder = ensureDefaultFolders(primary.index);
    const seededMaster = ensureDefaultMasterEmployees(primary.index);
    const seededShifts = ensureDefaultShiftSchedules(primary.index);
    const seededStockOpname = ensureDefaultStockOpnamePlans(primary.index);
    const seededNotulen = ensureDefaultNotulenLetters(primary.index);
    const seededUman = ensureDefaultUmanPackages(primary.index);
    let seededSurat = false;
    if (!primary.hadSuratRegisters) {
      primary.index.suratRegisters = buildDefaultSuratRegistersServer('system', 'Sistem');
      seededSurat = true;
    }
    const seededEmp = ensureBootstrapEmployees(primary.index);
    const syncedAbsenceShifts = syncShiftSchedulesWithAbsencesServer(primary.index).changed;
    const unarchivedSpk = ensureActiveSpkRkkFiles(primary.index);
    if (
      !primary.hadCategories ||
      primary.upgradedMasterSchedule ||
      seededFolder ||
      seededMaster ||
      seededShifts ||
      seededStockOpname ||
      seededNotulen ||
      seededUman ||
      seededSurat ||
      seededEmp ||
      syncedAbsenceShifts ||
      unarchivedSpk ||
      !fs.existsSync(BACKUP_INDEX_FILE)
    ) {
      writeIndex(primary.index);
    }
    return primary.index;
  }

  if (backup) {
    ensureDefaultFolders(backup.index);
    ensureDefaultMasterEmployees(backup.index);
    ensureDefaultShiftSchedules(backup.index);
    ensureDefaultStockOpnamePlans(backup.index);
    ensureDefaultNotulenLetters(backup.index);
    ensureDefaultUmanPackages(backup.index);
    if (!backup.hadSuratRegisters) {
      backup.index.suratRegisters = buildDefaultSuratRegistersServer('system', 'Sistem');
    }
    ensureBootstrapEmployees(backup.index);
    syncShiftSchedulesWithAbsencesServer(backup.index);
    writeIndex(backup.index);
    return backup.index;
  }

  const initial: VaultIndex = {
    categories: buildDefaultCategories(),
    folders: [],
    files: [],
    logs: [],
    emergencyTrolleyReports: [],
    temperatureMonitoringReports: [],
    employeeAbsenceReports: [],
    masterEmployees: buildDefaultMasterEmployees(),
    atkRequests: [],
    masterAtkItems: [],
    shiftSchedules: [
      ...buildDefaultNovember2026Shifts('system'),
      ...buildDefaultDecember2026Shifts('system'),
    ],
    stockOpnamePlans: [buildDefaultStockOpnameMaret2025Server('system', 'Sistem')],
    notulenLetters: buildDefaultNotulenLettersServer('system', 'Sistem'),
    umanPackages: buildDefaultUmanPackagesServer('system', 'Sistem'),
    suratRegisters: buildDefaultSuratRegistersServer('system', 'Sistem'),
    employees: [],
    accessRequests: [],
    seededDefaultEmployees: false,
    deletedFileIds: [],
  };
  ensureDefaultFolders(initial);
  ensureBootstrapEmployees(initial);
  writeIndex(initial);
  return initial;
}

function guessMimeType(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (ext === '.xls') return 'application/vnd.ms-excel';
  if (ext === '.csv') return 'text/csv';
  if (ext === '.docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (ext === '.doc') return 'application/msword';
  if (ext === '.zip') return 'application/zip';
  return 'application/octet-stream';
}

function emailToKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

interface VerifiedEmployee {
  uid: string;
  email: string;
  fullName: string;
  department: string;
  role: 'admin' | 'staff';
  status: 'active' | 'suspended';
  idToken: string;
}

interface VerifiedGoogleUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  idToken: string;
}

interface AuthenticatedRequest extends Request {
  employee?: VerifiedEmployee;
  verifiedUser?: VerifiedGoogleUser;
}

async function verifyFirebaseIdToken(idToken: string): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
} | null> {
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });

  if (!res.ok) return null;
  const payload = (await res.json()) as {
    users?: Array<{
      localId?: string;
      email?: string;
      emailVerified?: boolean;
      displayName?: string;
    }>;
  };
  const user = payload.users?.[0];
  if (!user?.localId || !user.email) return null;
  return {
    uid: user.localId,
    email: user.email.toLowerCase(),
    emailVerified: Boolean(user.emailVerified),
    displayName: user.displayName || user.email.split('@')[0],
  };
}

function resolveEmployeeFromIndex(
  idx: VaultIndex,
  user: { uid: string; email: string; displayName: string },
  idToken: string
): VerifiedEmployee | null {
  const cleanEmail = user.email.trim().toLowerCase();
  const emailKey = emailToKey(cleanEmail);
  const existingDoc = idx.employees.find(
    (e) => e.email.toLowerCase() === cleanEmail || e.id === emailKey
  );

  if (cleanEmail === BOOTSTRAP_ADMIN_EMAIL) {
    return {
      uid: user.uid,
      email: cleanEmail,
      fullName: existingDoc?.fullName || user.displayName,
      department: existingDoc?.department || 'SPO FARMASI',
      role: 'admin',
      status: 'active',
      idToken,
    };
  }

  if (!existingDoc || existingDoc.status !== 'active') {
    return null;
  }

  return {
    uid: user.uid,
    email: cleanEmail,
    fullName: existingDoc.fullName || user.displayName,
    department: existingDoc.department || 'Umum',
    role: existingDoc.role,
    status: existingDoc.status,
    idToken,
  };
}

async function requireVerifiedGoogleUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.' });
      return;
    }

    const idToken = authHeader.slice(7).trim();
    if (!idToken) {
      res.status(401).json({ error: 'Token sesi tidak valid.' });
      return;
    }

    const user = await verifyFirebaseIdToken(idToken);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sesi Google Anda tidak valid atau email belum terverifikasi.' });
      return;
    }

    req.verifiedUser = { ...user, idToken };
    next();
  } catch (err) {
    console.error('Google token verification error:', err);
    res.status(500).json({ error: 'Terjadi kesalahan saat memverifikasi akun Google.' });
  }
}

async function requireEmployee(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.' });
      return;
    }

    const idToken = authHeader.slice(7).trim();
    if (!idToken) {
      res.status(401).json({ error: 'Token sesi tidak valid.' });
      return;
    }

    const user = await verifyFirebaseIdToken(idToken);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sesi Google Anda tidak valid atau email belum terverifikasi.' });
      return;
    }

    const idx = readIndex();
    const resolved = resolveEmployeeFromIndex(idx, user, idToken);
    if (!resolved) {
      res.status(403).json({
        authorized: false,
        email: user.email,
        error:
          'Akses ditolak. Hanya pegawai terdaftar dengan status aktif yang dapat mengakses dan mengunduh data.',
      });
      return;
    }

    req.employee = resolved;
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(500).json({ error: 'Terjadi kesalahan saat memverifikasi status pegawai.' });
  }
}

function requireBootstrapAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const emp = req.employee;
  if (!emp || emp.email.toLowerCase() !== BOOTSTRAP_ADMIN_EMAIL) {
    res.status(403).json({
      error: 'Akses khusus Administrator Utama (Kelola Pegawai).',
    });
    return;
  }
  next();
}

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, FILES_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 16);
    const unique = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: MAX_FILE_SIZE },
});

const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.heic', '.heif']);

const trolleyImageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, TROLLEY_IMAGES_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 10);
    const safeExt = ALLOWED_IMAGE_EXTS.has(ext) ? ext : '.jpg';
    const unique = `trpimg_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${safeExt}`;
    cb(null, unique);
  },
});

const trolleyImageUpload = multer({
  storage: trolleyImageStorage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (mime !== 'image/svg+xml' && mime.startsWith('image/') && ALLOWED_IMAGE_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('File harus berupa gambar (JPG, PNG, WEBP, GIF, HEIC).'));
    }
  },
}).fields([
  { name: 'gambar1', maxCount: 1 },
  { name: 'gambar2', maxCount: 1 },
  { name: 'gambar3', maxCount: 1 },
]);

function handleTrolleyImagesUpload(req: Request, res: Response, next: NextFunction): void {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) {
    next();
    return;
  }
  trolleyImageUpload(req, res, (err) => {
    if (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal mengunggah gambar laporan.',
      });
      return;
    }
    next();
  });
}

function removeTrolleyImageFile(fileName: string): void {
  if (!fileName) return;
  const safe = path.basename(fileName);
  const fullPath = path.join(TROLLEY_IMAGES_DIR, safe);
  if (fs.existsSync(fullPath)) {
    fs.unlink(fullPath, () => {});
  }
}

const temperatureImageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, TEMPERATURE_IMAGES_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 10);
    const safeExt = ALLOWED_IMAGE_EXTS.has(ext) ? ext : '.jpg';
    const unique = `tempimg_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${safeExt}`;
    cb(null, unique);
  },
});

const temperatureImageUpload = multer({
  storage: temperatureImageStorage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (mime !== 'image/svg+xml' && mime.startsWith('image/') && ALLOWED_IMAGE_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('File harus berupa gambar (JPG, PNG, WEBP, GIF, HEIC).'));
    }
  },
}).single('gambar');

function handleTemperatureImageUpload(req: Request, res: Response, next: NextFunction): void {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) {
    next();
    return;
  }
  temperatureImageUpload(req, res, (err) => {
    if (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal mengunggah gambar monitoring suhu.',
      });
      return;
    }
    next();
  });
}

const umanFileStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UMAN_FILES_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 12);
    const unique = `uman_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, unique);
  },
});

const umanPhotosMulter = multer({
  storage: umanFileStorage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (mime !== 'image/svg+xml' && mime.startsWith('image/') && ALLOWED_IMAGE_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Dokumentasi foto harus berupa gambar (JPG, PNG, WEBP, GIF).'));
    }
  },
}).array('photos', 12);

function handleUmanPhotosUpload(req: Request, res: Response, next: NextFunction): void {
  umanPhotosMulter(req, res, (err) => {
    if (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal mengunggah foto dokumentasi.',
      });
      return;
    }
    next();
  });
}

const ALLOWED_UMAN_MATERIAL_EXTS = new Set([
  '.pdf',
  '.ppt',
  '.pptx',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
]);

const umanMaterialMulter = multer({
  storage: umanFileStorage,
  limits: { fileSize: 35 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (mime !== 'image/svg+xml' && ALLOWED_UMAN_MATERIAL_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Materi harus berformat PDF, PPT/PPTX, DOC/DOCX, XLS/XLSX, atau gambar (JPG/PNG/WEBP).'));
    }
  },
}).single('file');

function handleUmanMaterialUpload(req: Request, res: Response, next: NextFunction): void {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) {
    next();
    return;
  }
  umanMaterialMulter(req, res, (err) => {
    if (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal mengunggah file materi.',
      });
      return;
    }
    next();
  });
}

const umanUndanganMulter = multer({
  storage: umanFileStorage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (mime !== 'image/svg+xml' && (ext === '.pdf' || ALLOWED_IMAGE_EXTS.has(ext))) {
      cb(null, true);
    } else {
      cb(new Error('Lampiran surat undangan harus berformat PDF atau gambar (JPG/PNG).'));
    }
  },
}).single('file');

function handleUmanUndanganUpload(req: Request, res: Response, next: NextFunction): void {
  umanUndanganMulter(req, res, (err) => {
    if (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal mengunggah file surat undangan.',
      });
      return;
    }
    next();
  });
}

const suratFileStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, SURAT_FILES_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 12);
    const unique = `surat_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, unique);
  },
});

const suratAttachmentMulter = multer({
  storage: suratFileStorage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (mime !== 'image/svg+xml' && ALLOWED_UMAN_MATERIAL_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Lampiran surat harus berupa PDF, Word, Excel, PowerPoint, atau gambar (JPG/PNG/WEBP).'));
    }
  },
}).single('file');

function handleSuratAttachmentUpload(req: Request, res: Response, next: NextFunction): void {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) {
    next();
    return;
  }
  suratAttachmentMulter(req, res, (err) => {
    if (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal mengunggah lampiran surat.',
      });
      return;
    }
    next();
  });
}

const ALLOWED_UMAN_ATTENDANCE_UPLOAD_EXTS = new Set([
  '.xlsx',
  '.xls',
  '.csv',
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
]);

const umanAttendanceUploadMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (mime !== 'image/svg+xml' && ALLOWED_UMAN_ATTENDANCE_UPLOAD_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          'Format daftar hadir harus berupa Excel (.xlsx/.csv), PDF (.pdf), atau foto/scan (JPG/PNG/WEBP).'
        )
      );
    }
  },
}).single('file');

function handleUmanAttendanceUpload(req: Request, res: Response, next: NextFunction): void {
  umanAttendanceUploadMulter(req, res, (err) => {
    if (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal mengunggah file daftar hadir.',
      });
      return;
    }
    next();
  });
}

interface ParsedUmanAttendanceResult {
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
  attendanceRows: UmanAttendanceRowServer[];
}

function splitCsvLineSmart(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function cellTextFromExcel(cellValue: ExcelJS.CellValue): string {
  if (cellValue === null || cellValue === undefined) return '';
  if (typeof cellValue === 'string') return cellValue.replace(/\s+/g, ' ').trim();
  if (typeof cellValue === 'number' || typeof cellValue === 'boolean') return String(cellValue);
  if (cellValue instanceof Date) {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(cellValue);
  }
  if (typeof cellValue === 'object') {
    if ('richText' in cellValue && Array.isArray(cellValue.richText)) {
      return cellValue.richText
        .map((t) => t.text || '')
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
    }
    if ('text' in cellValue && typeof cellValue.text === 'string') {
      return cellValue.text.replace(/\s+/g, ' ').trim();
    }
    if ('result' in cellValue && cellValue.result !== undefined) {
      return String(cellValue.result).replace(/\s+/g, ' ').trim();
    }
  }
  return '';
}

function extractAttendanceFromGrid(grid: string[][]): ParsedUmanAttendanceResult {
  const cleanRows = grid
    .map((r) => r.map((c) => c.replace(/\s+/g, ' ').trim()))
    .filter((r) => r.some((c) => c.length > 0));

  const parsed: ParsedUmanAttendanceResult = {
    attendanceRows: [],
  };

  let headerRowIdx = -1;
  let noCol = -1;
  let nameCol = -1;
  let jabatanCol = -1;
  let unitCol = -1;

  for (let r = 0; r < Math.min(cleanRows.length, 40); r += 1) {
    const row = cleanRows[r];
    let candidateName = -1;
    let candidateNo = -1;
    let candidateJabatan = -1;
    let candidateUnit = -1;
    for (let c = 0; c < row.length; c += 1) {
      const upper = row[c].toUpperCase();
      if (!upper) continue;
      if (/^(NO|NO\.|NOMOR|#)$/.test(upper)) {
        candidateNo = c;
      } else if (
        /(NAMA PESERTA|NAMA LENGKAP|NAMA PEGAWAI|^NAMA$)/.test(upper) ||
        (upper.includes('NAMA') && !upper.includes('PIMPINAN') && !upper.includes('ACARA'))
      ) {
        if (candidateName === -1) candidateName = c;
      } else if (/(JABATAN|POSISI|PROFESI|PERAN|GOL)/.test(upper)) {
        if (candidateJabatan === -1) candidateJabatan = c;
      } else if (/(UNIT|DEPO|INSTANSI|BAGIAN|RUANG|SATKER)/.test(upper)) {
        if (candidateUnit === -1) candidateUnit = c;
      }
    }
    if (candidateName !== -1) {
      headerRowIdx = r;
      noCol = candidateNo;
      nameCol = candidateName;
      jabatanCol = candidateJabatan;
      unitCol = candidateUnit;
      break;
    }
  }

  // Extract metadata before header row
  const metaLimit = headerRowIdx === -1 ? Math.min(cleanRows.length, 18) : headerRowIdx;
  for (let r = 0; r < metaLimit; r += 1) {
    const row = cleanRows[r].filter(Boolean);
    if (row.length === 0) continue;
    const joined = row.join(' ');
    if (/^DAFTAR\s+HADIR/i.test(joined) && !parsed.attendanceTitle) {
      parsed.attendanceTitle = joined.slice(0, 120);
      continue;
    }
    const extractColonValue = (labelRegex: RegExp): string | null => {
      for (let idx = 0; idx < cleanRows[r].length; idx += 1) {
        const cell = cleanRows[r][idx];
        if (!cell) continue;
        if (labelRegex.test(cell)) {
          const inlineMatch = cell.match(/:\s*(.+)$/);
          if (inlineMatch && inlineMatch[1].trim()) return inlineMatch[1].trim();
          const rest = cleanRows[r]
            .slice(idx + 1)
            .map((x) => x.replace(/^:\s*/, '').trim())
            .filter(Boolean);
          if (rest.length > 0) return rest.join(' ').trim();
        }
      }
      return null;
    };

    const hariVal = extractColonValue(/^(hari\s*\/?\s*tanggal|hari|tanggal)/i);
    if (hariVal && !parsed.attendanceHariTanggal) parsed.attendanceHariTanggal = hariVal.slice(0, 140);

    const waktuVal = extractColonValue(/^(waktu|pukul|jam)/i);
    if (waktuVal && !parsed.attendanceWaktu) parsed.attendanceWaktu = waktuVal.slice(0, 120);

    const tempatVal = extractColonValue(/^(tempat|lokasi|ruang)/i);
    if (tempatVal && !parsed.attendanceTempat) parsed.attendanceTempat = tempatVal.slice(0, 160);

    const acaraVal = extractColonValue(/^(acara|judul rapat|kegiatan|topik|agenda)/i);
    if (acaraVal && !parsed.attendanceAcara) parsed.attendanceAcara = acaraVal.slice(0, 200);

    const pimpinanVal = extractColonValue(/^(pimpinan rapat|pimpinan|ketua|moderator|narasumber)/i);
    if (pimpinanVal && !parsed.attendancePimpinan) parsed.attendancePimpinan = pimpinanVal.slice(0, 140);
  }

  const rowsOut: UmanAttendanceRowServer[] = [];
  const startRow = headerRowIdx === -1 ? 0 : headerRowIdx + 1;

  for (let r = startRow; r < cleanRows.length; r += 1) {
    const row = cleanRows[r];
    const nonEmpty = row.filter(Boolean);
    if (nonEmpty.length === 0) continue;
    const joined = nonEmpty.join(' ').trim();
    if (
      /^(mengetahui|pimpinan rapat|notulis|purwakarta,|jumlah peserta|catatan\s*:)/i.test(joined)
    ) {
      break;
    }

    let nama = '';
    let jabatan = '';
    let unitDepo = '';

    if (nameCol !== -1) {
      nama = (row[nameCol] || '').trim();
      if (jabatanCol !== -1) jabatan = (row[jabatanCol] || '').trim();
      if (unitCol !== -1) unitDepo = (row[unitCol] || '').trim();
      // Skip duplicate header lines on multi-page Excel exports
      if (/^(NAMA PESERTA|NAMA LENGKAP|NAMA)$/i.test(nama)) continue;
      if (noCol !== -1 && /^(NO|NO\.)$/i.test((row[noCol] || '').trim())) continue;
    } else {
      // Heuristic when table has no explicit header row
      const cols = [...row];
      if (cols[0] && /^\d{1,3}[.)]?$/.test(cols[0])) {
        cols.shift();
      }
      const meaningful = cols.filter((c) => c.length > 0 && !/^(hadir|tidak hadir|v|✓)$/i.test(c));
      if (meaningful.length === 0) continue;
      if (/:/.test(meaningful[0]) && meaningful.length === 1) continue;
      nama = meaningful[0] || '';
      jabatan = meaningful[1] || '';
      unitDepo = meaningful[2] || '';
    }

    if (!nama || /^\d+$/.test(nama)) continue;
    rowsOut.push({
      id: `att_${Date.now().toString(36)}_${rowsOut.length + 1}_${crypto.randomBytes(2).toString('hex')}`,
      namaPeserta: nama.slice(0, 140),
      jabatan: jabatan.slice(0, 120),
      unitDepo: unitDepo.slice(0, 120),
      hadir: true,
      signatureDataUrl: '',
    });
  }

  parsed.attendanceRows = rowsOut.slice(0, 250);
  return parsed;
}

async function parseAttendanceFromSpreadsheetBuffer(
  buffer: Buffer,
  ext: string
): Promise<ParsedUmanAttendanceResult> {
  if (ext === '.csv') {
    const rawText = buffer.toString('utf8').replace(/^\uFEFF/, '');
    const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const firstLine = lines[0] || '';
    const semiCount = (firstLine.match(/;/g) || []).length;
    const commaCount = (firstLine.match(/,/g) || []).length;
    const delimiter = semiCount > commaCount ? ';' : ',';
    const grid = lines.map((line) => splitCsvLineSmart(line, delimiter));
    return extractAttendanceFromGrid(grid);
  }

  if (ext === '.xls') {
    throw new Error(
      'Format Excel lama (.xls) belum didukung langsung. Simpan ulang file sebagai .xlsx, .csv, atau .pdf lalu unggah kembali.'
    );
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as Parameters<ExcelJS.Workbook['xlsx']['load']>[0]);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new Error('File Excel tidak memiliki lembar kerja (worksheet).');
  }
  const grid: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const vals: string[] = [];
    const maxCol = Math.max(row.cellCount, 10);
    for (let c = 1; c <= maxCol; c += 1) {
      vals.push(cellTextFromExcel(row.getCell(c).value));
    }
    grid.push(vals);
  });
  return extractAttendanceFromGrid(grid);
}

async function parseAttendanceWithGemini(
  buffer: Buffer,
  mimeType: string,
  ext: string
): Promise<ParsedUmanAttendanceResult> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error(
      'Kunci Gemini API belum diatur di Settings > Secrets untuk membaca file PDF atau foto daftar hadir. Anda juga dapat mengunggah format Excel (.xlsx / .csv).'
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const isPdf = ext === '.pdf' || mimeType === 'application/pdf';
  const normalizedMime = isPdf
    ? 'application/pdf'
    : ext === '.png'
      ? 'image/png'
      : ext === '.webp'
        ? 'image/webp'
        : 'image/jpeg';

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    store: false,
    system_instruction:
      'Anda adalah asisten ekstraksi data dokumen resmi rumah sakit (RSUD Bayu Asih). Ekstrak seluruh peserta dan metadata rapat dari daftar hadir yang diunggah secara akurat sesuai teks aslinya tanpa mengarang nama baru. Abaikan kolom centang Hadir atau coretan tanda tangan (jangan ekstrak tanda tangan).',
    input: [
      {
        type: isPdf ? 'document' : 'image',
        mime_type: normalizedMime,
        data: buffer.toString('base64'),
      },
      {
        type: 'text',
        text: 'Ekstrak informasi header daftar hadir (judul, subjudul, hari/tanggal, waktu, tempat, acara, pimpinan rapat, tempat & tanggal pengesahan, jabatan penanda tangan, nama penanda tangan) serta seluruh baris peserta (namaPeserta lengkap beserta gelar, jabatan/profesi, dan unitDepo/unit kerja/instansi). Jika suatu field tidak ada di dokumen, isi string kosong "".',
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          attendanceTitle: { type: 'string' },
          attendanceSubtitle: { type: 'string' },
          attendanceHariTanggal: { type: 'string' },
          attendanceWaktu: { type: 'string' },
          attendanceTempat: { type: 'string' },
          attendanceAcara: { type: 'string' },
          attendancePimpinan: { type: 'string' },
          attendanceSignerLocationDate: { type: 'string' },
          attendanceSignerRole: { type: 'string' },
          attendanceSignerName: { type: 'string' },
          participants: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                namaPeserta: { type: 'string' },
                jabatan: { type: 'string' },
                unitDepo: { type: 'string' },
              },
              required: ['namaPeserta', 'jabatan', 'unitDepo'],
            },
          },
        },
        required: ['participants'],
      },
    },
  });

  const rawJson = interaction.output_text?.trim();
  if (!rawJson) {
    throw new Error('Tidak dapat membaca isi daftar hadir dari dokumen yang diunggah.');
  }

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    throw new Error('Hasil ekstraksi daftar hadir tidak valid. Pastikan dokumen terlihat jelas.');
  }

  const rawParticipants = Array.isArray(data.participants) ? data.participants : [];
  const rows: UmanAttendanceRowServer[] = [];
  rawParticipants.forEach((item) => {
    if (!item || typeof item !== 'object') return;
    const rec = item as Record<string, unknown>;
    const nama = typeof rec.namaPeserta === 'string' ? rec.namaPeserta.replace(/\s+/g, ' ').trim() : '';
    if (!nama) return;
    rows.push({
      id: `att_${Date.now().toString(36)}_${rows.length + 1}_${crypto.randomBytes(2).toString('hex')}`,
      namaPeserta: nama.slice(0, 140),
      jabatan:
        typeof rec.jabatan === 'string' ? rec.jabatan.replace(/\s+/g, ' ').trim().slice(0, 120) : '',
      unitDepo:
        typeof rec.unitDepo === 'string' ? rec.unitDepo.replace(/\s+/g, ' ').trim().slice(0, 120) : '',
      hadir: true,
      signatureDataUrl: '',
    });
  });

  const optStr = (key: string, maxLen = 160): string | undefined => {
    const val = typeof data[key] === 'string' ? data[key].replace(/\s+/g, ' ').trim() : '';
    return val ? val.slice(0, maxLen) : undefined;
  };

  return {
    attendanceTitle: optStr('attendanceTitle', 120),
    attendanceSubtitle: optStr('attendanceSubtitle', 140),
    attendanceHariTanggal: optStr('attendanceHariTanggal', 140),
    attendanceWaktu: optStr('attendanceWaktu', 120),
    attendanceTempat: optStr('attendanceTempat', 160),
    attendanceAcara: optStr('attendanceAcara', 200),
    attendancePimpinan: optStr('attendancePimpinan', 140),
    attendanceSignerLocationDate: optStr('attendanceSignerLocationDate', 120),
    attendanceSignerRole: optStr('attendanceSignerRole', 120),
    attendanceSignerName: optStr('attendanceSignerName', 140),
    attendanceRows: rows.slice(0, 250),
  };
}

function removeUmanFile(fileName: string): void {
  if (!fileName) return;
  const safe = path.basename(fileName);
  const fullPath = path.join(UMAN_FILES_DIR, safe);
  if (fs.existsSync(fullPath)) {
    fs.unlink(fullPath, () => {});
  }
}

function removeTemperatureImageFile(fileName: string): void {
  if (!fileName) return;
  const safe = path.basename(fileName);
  const fullPath = path.join(TEMPERATURE_IMAGES_DIR, safe);
  if (fs.existsSync(fullPath)) {
    fs.unlink(fullPath, () => {});
  }
}

function formatDateIdShort(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateTimeId(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function loadEmbeddableImageFromDir(
  dir: string,
  fileName: string
): { buffer: Buffer; extension: 'png' | 'jpeg' | 'gif' } | null {
  if (!fileName) return null;
  const safe = path.basename(fileName);
  const fullPath = path.join(dir, safe);
  if (!fs.existsSync(fullPath)) return null;
  const ext = path.extname(safe).toLowerCase();
  let extension: 'png' | 'jpeg' | 'gif' | null = null;
  if (ext === '.png') extension = 'png';
  else if (ext === '.jpg' || ext === '.jpeg') extension = 'jpeg';
  else if (ext === '.gif') extension = 'gif';
  if (!extension) return null;
  try {
    const buffer = fs.readFileSync(fullPath);
    return { buffer, extension };
  } catch {
    return null;
  }
}

function loadEmbeddableTrolleyImage(
  fileName: string
): { buffer: Buffer; extension: 'png' | 'jpeg' | 'gif' } | null {
  return loadEmbeddableImageFromDir(TROLLEY_IMAGES_DIR, fileName);
}

const EXCEL_THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

async function buildBulkTrolleyExcelBuffer(
  reports: EmergencyTrolleyReportRecord[],
  folderName: string
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Arsip Instalasi Farmasi RSUD Bayu Asih';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Laporan Troli Emergensi', {
    views: [{ state: 'frozen', ySplit: 6 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  ws.columns = [
    { key: 'no', width: 6 },
    { key: 'tanggal', width: 16 },
    { key: 'namaApoteker', width: 24 },
    { key: 'depoUnit', width: 20 },
    { key: 'jumlahObat', width: 13 },
    { key: 'keteranganObat', width: 28 },
    { key: 'jumlahBmhp', width: 13 },
    { key: 'keteranganBmhp', width: 28 },
    { key: 'tanggalKadaluarsa', width: 16 },
    { key: 'gambar1', width: 18 },
    { key: 'gambar2', width: 18 },
    { key: 'gambar3', width: 18 },
    { key: 'submittedBy', width: 22 },
  ];

  // Kop Surat / Template RSUD Bayu Asih
  ws.mergeCells('A1:M1');
  const r1 = ws.getCell('A1');
  r1.value = 'PEMERINTAH KABUPATEN PURWAKARTA';
  r1.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };
  r1.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 20;

  ws.mergeCells('A2:M2');
  const r2 = ws.getCell('A2');
  r2.value = 'RSUD BAYU ASIH — INSTALASI FARMASI';
  r2.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  r2.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 26;

  ws.mergeCells('A3:M3');
  const r3 = ws.getCell('A3');
  r3.value = 'REKAPITULASI DATA ISIAN LAPORAN TROLI EMERGENSI';
  r3.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF1E3A8A' } };
  r3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  r3.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(3).height = 22;

  ws.mergeCells('A4:M4');
  const r4 = ws.getCell('A4');
  r4.value = `Folder: ${folderName}   |   Total Catatan: ${reports.length}   |   Tanggal Ekspor: ${formatDateTimeId(new Date().toISOString())}`;
  r4.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
  r4.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(4).height = 18;

  ws.getRow(5).height = 8;

  const headers = [
    'No',
    '1. Tanggal',
    '2. Nama Apoteker',
    'Depo / Unit',
    '3. Jumlah Obat',
    'Keterangan Obat',
    '4. Jumlah BMHP',
    'Keterangan BMHP',
    '5. Tgl Kadaluarsa',
    'Gambar 1',
    'Gambar 2',
    'Gambar 3',
    'Diisi Oleh & Waktu',
  ];

  const headerRow = ws.getRow(6);
  headerRow.values = headers;
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = EXCEL_THIN_BORDER;
  });

  ws.autoFilter = 'A6:M6';

  reports.forEach((rep, idx) => {
    const rowNumber = 7 + idx;
    const row = ws.getRow(rowNumber);
    const hasEmbeddableImg =
      Boolean(loadEmbeddableTrolleyImage(rep.gambar1)) ||
      Boolean(loadEmbeddableTrolleyImage(rep.gambar2)) ||
      Boolean(loadEmbeddableTrolleyImage(rep.gambar3));

    row.values = [
      idx + 1,
      formatDateIdShort(rep.tanggal),
      rep.namaApoteker,
      rep.depoUnit || '-',
      rep.jumlahObat,
      rep.keteranganObat || '-',
      rep.jumlahBmhp,
      rep.keteranganBmhp || '-',
      formatDateIdShort(rep.tanggalKadaluarsa),
      rep.gambar1 ? '' : '-',
      rep.gambar2 ? '' : '-',
      rep.gambar3 ? '' : '-',
      `${rep.submittedByName}\n${formatDateTimeId(rep.createdAt)}`,
    ];

    row.height = hasEmbeddableImg ? 78 : 28;
    const zebraFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' },
    };

    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      cell.fill = zebraFill;
      cell.border = EXCEL_THIN_BORDER;
      if (colNumber === 1 || colNumber === 2 || colNumber === 9 || colNumber >= 10 && colNumber <= 12) {
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      } else if (colNumber === 5 || colNumber === 7) {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        cell.numFmt = '#,##0';
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      }
    });

    const slots: Array<{ fileName: string; colIdx: number }> = [
      { fileName: rep.gambar1, colIdx: 9 },
      { fileName: rep.gambar2, colIdx: 10 },
      { fileName: rep.gambar3, colIdx: 11 },
    ];

    for (const slot of slots) {
      if (!slot.fileName) continue;
      const loaded = loadEmbeddableTrolleyImage(slot.fileName);
      if (loaded) {
        const imgId = workbook.addImage({
          buffer: loaded.buffer as unknown as ExcelJS.Buffer,
          extension: loaded.extension,
        });
        ws.addImage(imgId, {
          tl: { col: slot.colIdx + 0.08, row: rowNumber - 1 + 0.08 },
          ext: { width: 108, height: 82 },
        });
      } else {
        row.getCell(slot.colIdx + 1).value = slot.fileName;
      }
    }
  });

  // Footer Tanda Tangan
  const signStart = 7 + reports.length + 2;
  ws.mergeCells(`J${signStart}:M${signStart}`);
  const placeDate = ws.getCell(`J${signStart}`);
  placeDate.value = `Purwakarta, ${formatDateIdShort(new Date().toISOString().slice(0, 10))}`;
  placeDate.font = { name: 'Calibri', size: 10 };
  placeDate.alignment = { horizontal: 'center' };

  ws.mergeCells(`B${signStart + 1}:D${signStart + 1}`);
  const leftTitle = ws.getCell(`B${signStart + 1}`);
  leftTitle.value = 'Mengetahui,\nKepala Instalasi Farmasi RSUD Bayu Asih';
  leftTitle.font = { name: 'Calibri', size: 10, bold: true };
  leftTitle.alignment = { horizontal: 'center', vertical: 'top', wrapText: true };

  ws.mergeCells(`J${signStart + 1}:M${signStart + 1}`);
  const rightTitle = ws.getCell(`J${signStart + 1}`);
  rightTitle.value = 'Petugas / Apoteker Penanggung Jawab';
  rightTitle.font = { name: 'Calibri', size: 10, bold: true };
  rightTitle.alignment = { horizontal: 'center', vertical: 'top' };
  ws.getRow(signStart + 1).height = 28;

  ws.mergeCells(`B${signStart + 4}:D${signStart + 4}`);
  ws.getCell(`B${signStart + 4}`).value = '( .............................................. )';
  ws.getCell(`B${signStart + 4}`).alignment = { horizontal: 'center' };

  ws.mergeCells(`J${signStart + 4}:M${signStart + 4}`);
  ws.getCell(`J${signStart + 4}`).value = '( .............................................. )';
  ws.getCell(`J${signStart + 4}`).alignment = { horizontal: 'center' };

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

async function buildSingleTrolleyExcelBuffer(
  rep: EmergencyTrolleyReportRecord,
  folderName: string
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Arsip Instalasi Farmasi RSUD Bayu Asih';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Formulir Troli Emergensi', {
    pageSetup: {
      paperSize: 9,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
    },
  });

  ws.columns = [
    { width: 18 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 16 },
    { width: 18 },
  ];

  // Kop Surat RSUD Bayu Asih
  ws.mergeCells('A1:F1');
  const r1 = ws.getCell('A1');
  r1.value = 'PEMERINTAH KABUPATEN PURWAKARTA';
  r1.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };
  r1.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 20;

  ws.mergeCells('A2:F2');
  const r2 = ws.getCell('A2');
  r2.value = 'RSUD BAYU ASIH — INSTALASI FARMASI';
  r2.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  r2.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 26;

  ws.mergeCells('A3:F3');
  const r3 = ws.getCell('A3');
  r3.value = 'FORMULIR LAPORAN PEMERIKSAAN TROLI EMERGENSI';
  r3.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF1E3A8A' } };
  r3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  r3.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(3).height = 22;

  ws.mergeCells('A4:F4');
  const r4 = ws.getCell('A4');
  r4.value = `Folder: ${folderName}   |   ID Laporan: ${rep.id}`;
  r4.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF475569' } };
  r4.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(4).height = 18;

  ws.getRow(5).height = 8;

  const labelFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF1F5F9' },
  };

  const applyRangeStyle = (
    range: string,
    opts: { bold?: boolean; fill?: ExcelJS.Fill; align?: 'left' | 'center' | 'right'; numFmt?: string }
  ) => {
    const [startRef, endRef] = range.split(':');
    const startCell = ws.getCell(startRef);
    const endCell = ws.getCell(endRef || startRef);
    for (let r = Number(startCell.row); r <= Number(endCell.row); r++) {
      for (let c = Number(startCell.col); c <= Number(endCell.col); c++) {
        const cell = ws.getCell(r, c);
        cell.font = { name: 'Calibri', size: 10, bold: Boolean(opts.bold), color: { argb: 'FF0F172A' } };
        if (opts.fill) cell.fill = opts.fill;
        cell.border = EXCEL_THIN_BORDER;
        cell.alignment = {
          horizontal: opts.align || 'left',
          vertical: 'middle',
          wrapText: true,
        };
        if (opts.numFmt) cell.numFmt = opts.numFmt;
      }
    }
  };

  const addSimpleFieldRow = (rowIdx: number, label: string, value: string) => {
    ws.mergeCells(`A${rowIdx}:B${rowIdx}`);
    ws.mergeCells(`C${rowIdx}:F${rowIdx}`);
    ws.getCell(`A${rowIdx}`).value = label;
    ws.getCell(`C${rowIdx}`).value = value;
    applyRangeStyle(`A${rowIdx}:B${rowIdx}`, { bold: true, fill: labelFill });
    applyRangeStyle(`C${rowIdx}:F${rowIdx}`, {});
    ws.getRow(rowIdx).height = 24;
  };

  addSimpleFieldRow(6, '1. Tanggal Pemeriksaan', formatDateIdShort(rep.tanggal));
  addSimpleFieldRow(7, '2. Nama Apoteker', rep.namaApoteker);
  addSimpleFieldRow(8, '    Depo / Unit', rep.depoUnit || '-');

  // Row 9: Jumlah Obat & Keterangan Obat
  ws.mergeCells('A9:B9');
  ws.getCell('A9').value = '3. Jumlah Obat';
  applyRangeStyle('A9:B9', { bold: true, fill: labelFill });
  ws.getCell('C9').value = rep.jumlahObat;
  applyRangeStyle('C9:C9', { bold: true, align: 'center', numFmt: '#,##0' });
  ws.getCell('D9').value = 'Keterangan Obat';
  applyRangeStyle('D9:D9', { bold: true, fill: labelFill });
  ws.mergeCells('E9:F9');
  ws.getCell('E9').value = rep.keteranganObat || '-';
  applyRangeStyle('E9:F9', {});
  ws.getRow(9).height = rep.keteranganObat && rep.keteranganObat.length > 45 ? 42 : 28;

  // Row 10: Jumlah BMHP & Keterangan BMHP
  ws.mergeCells('A10:B10');
  ws.getCell('A10').value = '4. Jumlah BMHP';
  applyRangeStyle('A10:B10', { bold: true, fill: labelFill });
  ws.getCell('C10').value = rep.jumlahBmhp;
  applyRangeStyle('C10:C10', { bold: true, align: 'center', numFmt: '#,##0' });
  ws.getCell('D10').value = 'Keterangan BMHP';
  applyRangeStyle('D10:D10', { bold: true, fill: labelFill });
  ws.mergeCells('E10:F10');
  ws.getCell('E10').value = rep.keteranganBmhp || '-';
  applyRangeStyle('E10:F10', {});
  ws.getRow(10).height = rep.keteranganBmhp && rep.keteranganBmhp.length > 45 ? 42 : 28;

  addSimpleFieldRow(11, '5. Tanggal Kadaluarsa', formatDateIdShort(rep.tanggalKadaluarsa));
  addSimpleFieldRow(12, 'Diisi Oleh & Waktu Input', `${rep.submittedByName} (${formatDateTimeId(rep.createdAt)})`);

  ws.getRow(13).height = 10;

  // Row 14: Header Gambar 3 Kolom
  ws.mergeCells('A14:F14');
  const gHeader = ws.getCell('A14');
  gHeader.value = '6. GAMBAR DOKUMENTASI TROLI EMERGENSI (3 KOLOM)';
  gHeader.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  gHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
  gHeader.alignment = { horizontal: 'center', vertical: 'middle' };
  applyRangeStyle('A14:F14', {
    bold: true,
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } },
    align: 'center',
  });
  ws.getCell('A14').font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(14).height = 24;

  // Row 15: Sub-header Gambar 1, Gambar 2, Gambar 3
  ws.mergeCells('A15:B15');
  ws.mergeCells('C15:D15');
  ws.mergeCells('E15:F15');
  ws.getCell('A15').value = 'Gambar 1';
  ws.getCell('C15').value = 'Gambar 2';
  ws.getCell('E15').value = 'Gambar 3';
  const subFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  applyRangeStyle('A15:B15', { bold: true, fill: subFill, align: 'center' });
  applyRangeStyle('C15:D15', { bold: true, fill: subFill, align: 'center' });
  applyRangeStyle('E15:F15', { bold: true, fill: subFill, align: 'center' });
  ws.getRow(15).height = 20;

  // Row 16: Image boxes
  ws.mergeCells('A16:B16');
  ws.mergeCells('C16:D16');
  ws.mergeCells('E16:F16');
  applyRangeStyle('A16:B16', { align: 'center' });
  applyRangeStyle('C16:D16', { align: 'center' });
  applyRangeStyle('E16:F16', { align: 'center' });
  ws.getRow(16).height = 155;

  const singleSlots = [
    { fileName: rep.gambar1, colIdx: 0, cellRef: 'A16' },
    { fileName: rep.gambar2, colIdx: 2, cellRef: 'C16' },
    { fileName: rep.gambar3, colIdx: 4, cellRef: 'E16' },
  ];

  for (const slot of singleSlots) {
    if (!slot.fileName) {
      ws.getCell(slot.cellRef).value = 'Tidak ada gambar';
      ws.getCell(slot.cellRef).font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF94A3B8' } };
      continue;
    }
    const loaded = loadEmbeddableTrolleyImage(slot.fileName);
    if (loaded) {
      const imgId = workbook.addImage({
        buffer: loaded.buffer as unknown as ExcelJS.Buffer,
        extension: loaded.extension,
      });
      ws.addImage(imgId, {
        tl: { col: slot.colIdx + 0.12, row: 15.1 },
        ext: { width: 215, height: 185 },
      });
    } else {
      ws.getCell(slot.cellRef).value = slot.fileName;
    }
  }

  ws.getRow(17).height = 14;

  // Signature block (Rows 18–22)
  ws.mergeCells('D18:F18');
  const pDate = ws.getCell('D18');
  pDate.value = `Purwakarta, ${formatDateIdShort(rep.tanggal)}`;
  pDate.font = { name: 'Calibri', size: 10 };
  pDate.alignment = { horizontal: 'center' };

  ws.mergeCells('A19:C19');
  const leftSign = ws.getCell('A19');
  leftSign.value = 'Mengetahui,\nKepala Instalasi Farmasi RSUD Bayu Asih';
  leftSign.font = { name: 'Calibri', size: 10, bold: true };
  leftSign.alignment = { horizontal: 'center', vertical: 'top', wrapText: true };

  ws.mergeCells('D19:F19');
  const rightSign = ws.getCell('D19');
  rightSign.value = 'Apoteker Pemeriksa';
  rightSign.font = { name: 'Calibri', size: 10, bold: true };
  rightSign.alignment = { horizontal: 'center', vertical: 'top' };
  ws.getRow(19).height = 28;

  ws.mergeCells('A22:C22');
  const leftName = ws.getCell('A22');
  leftName.value = '( .......................................... )';
  leftName.font = { name: 'Calibri', size: 10 };
  leftName.alignment = { horizontal: 'center' };

  ws.mergeCells('D22:F22');
  const rightName = ws.getCell('D22');
  rightName.value = `( ${rep.namaApoteker} )`;
  rightName.font = { name: 'Calibri', size: 10, bold: true };
  rightName.alignment = { horizontal: 'center' };

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

async function buildTemperatureMonitoringExcelBuffer(
  reports: TemperatureMonitoringReportRecord[],
  folderName: string
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Arsip Instalasi Farmasi RSUD Bayu Asih';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Laporan Monitoring Suhu', {
    views: [{ state: 'frozen', ySplit: 6 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  ws.columns = [
    { key: 'no', width: 6 },
    { key: 'namaUnitDepo', width: 28 },
    { key: 'bulan', width: 15 },
    { key: 'tahun', width: 10 },
    { key: 'gambar', width: 24 },
    { key: 'keterangan', width: 34 },
    { key: 'submittedBy', width: 24 },
  ];

  ws.mergeCells('A1:G1');
  const r1 = ws.getCell('A1');
  r1.value = 'PEMERINTAH KABUPATEN PURWAKARTA';
  r1.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };
  r1.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 20;

  ws.mergeCells('A2:G2');
  const r2 = ws.getCell('A2');
  r2.value = 'RSUD BAYU ASIH — INSTALASI FARMASI';
  r2.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  r2.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 26;

  ws.mergeCells('A3:G3');
  const r3 = ws.getCell('A3');
  r3.value = `LAPORAN MONITORING SUHU — ${folderName.toUpperCase()}`;
  r3.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF1E3A8A' } };
  r3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  r3.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(3).height = 22;

  ws.mergeCells('A4:G4');
  const r4 = ws.getCell('A4');
  r4.value = `Total Catatan: ${reports.length}   |   Tanggal Ekspor: ${formatDateTimeId(new Date().toISOString())}`;
  r4.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
  r4.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(4).height = 18;

  ws.getRow(5).height = 8;

  const headerRow = ws.getRow(6);
  headerRow.values = [
    'No',
    '1. Nama Unit / Depo Farmasi',
    '2. Bulan',
    '3. Tahun',
    '4. Gambar',
    '5. Keterangan',
    'Diisi Oleh & Waktu',
  ];
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = EXCEL_THIN_BORDER;
  });

  ws.autoFilter = 'A6:G6';

  reports.forEach((rep, idx) => {
    const rowNumber = 7 + idx;
    const row = ws.getRow(rowNumber);
    const loadedImg = loadEmbeddableImageFromDir(TEMPERATURE_IMAGES_DIR, rep.gambar);

    row.values = [
      idx + 1,
      rep.namaUnitDepo,
      rep.bulan,
      rep.tahun,
      rep.gambar ? (loadedImg ? '' : rep.gambar) : '-',
      rep.keterangan || '-',
      `${rep.submittedByName}\n${formatDateTimeId(rep.createdAt)}`,
    ];

    row.height = loadedImg ? 82 : 28;
    const zebraFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' },
    };

    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      cell.fill = zebraFill;
      cell.border = EXCEL_THIN_BORDER;
      if (colNumber === 1 || colNumber === 3 || colNumber === 4 || colNumber === 5) {
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      }
    });

    if (loadedImg) {
      const imgId = workbook.addImage({
        buffer: loadedImg.buffer as unknown as ExcelJS.Buffer,
        extension: loadedImg.extension,
      });
      ws.addImage(imgId, {
        tl: { col: 4.1, row: rowNumber - 1 + 0.08 },
        ext: { width: 140, height: 88 },
      });
    }
  });

  const signStart = 7 + reports.length + 2;
  ws.mergeCells(`E${signStart}:G${signStart}`);
  const placeDate = ws.getCell(`E${signStart}`);
  placeDate.value = `Purwakarta, ${formatDateIdShort(new Date().toISOString().slice(0, 10))}`;
  placeDate.font = { name: 'Calibri', size: 10 };
  placeDate.alignment = { horizontal: 'center' };

  ws.mergeCells(`B${signStart + 1}:C${signStart + 1}`);
  const leftTitle = ws.getCell(`B${signStart + 1}`);
  leftTitle.value = 'Mengetahui,\nKepala Instalasi Farmasi RSUD Bayu Asih';
  leftTitle.font = { name: 'Calibri', size: 10, bold: true };
  leftTitle.alignment = { horizontal: 'center', vertical: 'top', wrapText: true };

  ws.mergeCells(`E${signStart + 1}:G${signStart + 1}`);
  const rightTitle = ws.getCell(`E${signStart + 1}`);
  rightTitle.value = 'Petugas / Penanggung Jawab Unit';
  rightTitle.font = { name: 'Calibri', size: 10, bold: true };
  rightTitle.alignment = { horizontal: 'center', vertical: 'top' };
  ws.getRow(signStart + 1).height = 28;

  ws.mergeCells(`B${signStart + 4}:C${signStart + 4}`);
  ws.getCell(`B${signStart + 4}`).value = '( .............................................. )';
  ws.getCell(`B${signStart + 4}`).alignment = { horizontal: 'center' };

  ws.mergeCells(`E${signStart + 4}:G${signStart + 4}`);
  ws.getCell(`E${signStart + 4}`).value = '( .............................................. )';
  ws.getCell(`E${signStart + 4}`).alignment = { horizontal: 'center' };

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

type AbsenceSlotsData = Pick<
  EmployeeAbsenceReportRecord,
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

function extractAbsenceSlotsArray(
  rep: AbsenceSlotsData
): Array<{ code: string; nama: string; alasan: AbsenceReasonSlotValue }> {
  return [
    { code: '2.1', nama: rep.pegawai1Nama || '', alasan: rep.pegawai1Alasan || '' },
    { code: '2.2', nama: rep.pegawai2Nama || '', alasan: rep.pegawai2Alasan || '' },
    { code: '2.3', nama: rep.pegawai3Nama || '', alasan: rep.pegawai3Alasan || '' },
    { code: '2.4', nama: rep.pegawai4Nama || '', alasan: rep.pegawai4Alasan || '' },
    { code: '2.5', nama: rep.pegawai5Nama || '', alasan: rep.pegawai5Alasan || '' },
    { code: '2.6', nama: rep.pegawai6Nama || '', alasan: rep.pegawai6Alasan || '' },
    { code: '2.7', nama: rep.pegawai7Nama || '', alasan: rep.pegawai7Alasan || '' },
  ];
}

function normalizeAbsenceSlotsInput(
  raw: Record<string, unknown> | undefined,
  allowEmpty = false
): { ok: true; slots: AbsenceSlotsData } | { ok: false; error: string } {
  const values: Record<string, string> = {};
  let filledCount = 0;

  for (let i = 1; i <= 7; i += 1) {
    const namaKey = `pegawai${i}Nama`;
    const alasanKey = `pegawai${i}Alasan`;
    const rawNama = typeof raw?.[namaKey] === 'string' ? (raw[namaKey] as string).trim() : '';
    const rawAlasan =
      typeof raw?.[alasanKey] === 'string' ? (raw[alasanKey] as string).trim().toUpperCase() : '';

    if (rawNama.length > 100) {
      return { ok: false, error: `2.${i} Nama Pegawai maksimal 100 karakter.` };
    }
    if (rawAlasan !== '' && !VALID_ABSENCE_REASONS.has(rawAlasan)) {
      return {
        ok: false,
        error: `2.${i} Alasan Tidak Hadir harus salah satu dari: SAKIT, CUTI, CUTI ALASAN PENTING, TANPA KETERANGAN, atau CUTI MELAHIRKAN.`,
      };
    }
    if (rawNama && !rawAlasan) {
      return { ok: false, error: `2.${i} Alasan Tidak Hadir wajib dipilih untuk "${rawNama}".` };
    }
    if (!rawNama && rawAlasan) {
      return { ok: false, error: `2.${i} Nama Pegawai wajib diisi jika alasan sudah dipilih.` };
    }
    if (rawNama) filledCount += 1;
    values[namaKey] = rawNama;
    values[alasanKey] = rawAlasan;
  }

  if (filledCount === 0 && !allowEmpty) {
    return {
      ok: false,
      error:
        'Minimal isi 1 pegawai yang tidak hadir pada poin 2.1 – 2.7, atau centang Semua Pegawai Hadir.',
    };
  }

  return {
    ok: true,
    slots: {
      pegawai1Nama: values.pegawai1Nama,
      pegawai1Alasan: values.pegawai1Alasan as AbsenceReasonSlotValue,
      pegawai2Nama: values.pegawai2Nama,
      pegawai2Alasan: values.pegawai2Alasan as AbsenceReasonSlotValue,
      pegawai3Nama: values.pegawai3Nama,
      pegawai3Alasan: values.pegawai3Alasan as AbsenceReasonSlotValue,
      pegawai4Nama: values.pegawai4Nama,
      pegawai4Alasan: values.pegawai4Alasan as AbsenceReasonSlotValue,
      pegawai5Nama: values.pegawai5Nama,
      pegawai5Alasan: values.pegawai5Alasan as AbsenceReasonSlotValue,
      pegawai6Nama: values.pegawai6Nama,
      pegawai6Alasan: values.pegawai6Alasan as AbsenceReasonSlotValue,
      pegawai7Nama: values.pegawai7Nama,
      pegawai7Alasan: values.pegawai7Alasan as AbsenceReasonSlotValue,
    },
  };
}

function formatMonthYearId(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return 'Semua Bulan';
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) return 'Semua Bulan';
  const monthNames = [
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
  return `${monthNames[m - 1]} ${y}`;
}

interface EmployeeAttendanceRecapRow {
  no: number;
  name: string;
  isMaster: boolean;
  workSchedule: WorkScheduleType;
  hadirCount: number;
  liburCount: number;
  cutiMelahirkanCount: number;
  maternityRanges: string[];
  sakitCount: number;
  cutiCount: number;
  cutiAlasanPentingCount: number;
  tanpaKeteranganCount: number;
  totalAbsentCount: number;
  attendancePercent: number | null;
  details: Array<{ tanggal: string; alasan: AbsenceReasonSlotValue }>;
  dailyStatuses: Record<string, 'HADIR' | 'LIBUR' | AbsenceReasonSlotValue>;
}

function computeAttendanceRecap(
  reports: EmployeeAbsenceReportRecord[],
  masterEmployees: MasterEmployeeRecord[]
): {
  recordedDates: string[];
  rows: EmployeeAttendanceRecapRow[];
  masterCount: number;
  monFriCount: number;
} {
  const sortedMaster = [...masterEmployees].sort(
    (a, b) => a.order - b.order || a.name.localeCompare(b.name, 'id')
  );

  // Build unique recorded dates sorted ascending and map normalized absent names per date
  const absentByDate = new Map<string, Map<string, { displayName: string; alasan: AbsenceReasonSlotValue }>>();
  for (const rep of reports) {
    const dt = (rep.tanggal || '').trim();
    if (!dt) continue;
    let dateMap = absentByDate.get(dt);
    if (!dateMap) {
      dateMap = new Map();
      absentByDate.set(dt, dateMap);
    }
    for (const slot of extractAbsenceSlotsArray(rep)) {
      const cleanName = slot.nama.trim();
      if (!cleanName || !slot.alasan) continue;
      dateMap.set(cleanName.toLowerCase(), {
        displayName: cleanName,
        alasan: slot.alasan,
      });
    }
  }

  const recordedDates = Array.from(absentByDate.keys()).sort((a, b) => a.localeCompare(b));

  const roster: Array<{
    key: string;
    name: string;
    isMaster: boolean;
    workSchedule: WorkScheduleType;
  }> = [];
  const seenKeys = new Set<string>();

  for (const m of sortedMaster) {
    const clean = m.name.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    roster.push({
      key,
      name: clean,
      isMaster: true,
      workSchedule: resolveWorkSchedule(m.workSchedule, clean),
    });
  }

  for (const dateMap of absentByDate.values()) {
    for (const [key, entry] of dateMap.entries()) {
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      roster.push({
        key,
        name: entry.displayName,
        isMaster: false,
        workSchedule: getDefaultWorkScheduleForName(entry.displayName),
      });
    }
  }

  const rows: EmployeeAttendanceRecapRow[] = roster.map((person, idx) => {
    let hadirCount = 0;
    let liburCount = 0;
    let cutiMelahirkanCount = 0;
    const maternityRangeSet = new Set<string>();
    let sakitCount = 0;
    let cutiCount = 0;
    let cutiAlasanPentingCount = 0;
    let tanpaKeteranganCount = 0;
    const details: Array<{ tanggal: string; alasan: AbsenceReasonSlotValue }> = [];
    const dailyStatuses: Record<string, 'HADIR' | 'LIBUR' | AbsenceReasonSlotValue> = {};

    for (const dt of recordedDates) {
      const absentEntry = absentByDate.get(dt)?.get(person.key);
      const matPeriod = getMaternityLeaveForEmployeeDateServer(person.name, dt);
      if (matPeriod) {
        maternityRangeSet.add(matPeriod.label);
      }

      if (absentEntry?.alasan === 'CUTI MELAHIRKAN' || (!absentEntry && matPeriod)) {
        if (person.workSchedule === 'MON_FRI' && isWeekendYmd(dt)) {
          liburCount += 1;
          dailyStatuses[dt] = 'LIBUR';
        } else {
          hadirCount += 1;
          cutiMelahirkanCount += 1;
          dailyStatuses[dt] = 'CUTI MELAHIRKAN';
        }
      } else if (absentEntry) {
        if (absentEntry.alasan === 'SAKIT') sakitCount += 1;
        else if (absentEntry.alasan === 'CUTI') cutiCount += 1;
        else if (absentEntry.alasan === 'CUTI ALASAN PENTING') cutiAlasanPentingCount += 1;
        else if (absentEntry.alasan === 'TANPA KETERANGAN') tanpaKeteranganCount += 1;
        details.push({ tanggal: dt, alasan: absentEntry.alasan });
        dailyStatuses[dt] = absentEntry.alasan;
      } else if (person.workSchedule === 'MON_FRI' && isWeekendYmd(dt)) {
        // Mon-Fri employees are off on Saturday & Sunday
        liburCount += 1;
        dailyStatuses[dt] = 'LIBUR';
      } else {
        hadirCount += 1;
        dailyStatuses[dt] = 'HADIR';
      }
    }

    const totalAbsentCount =
      sakitCount + cutiCount + cutiAlasanPentingCount + tanpaKeteranganCount;
    const applicableDays = hadirCount + totalAbsentCount;
    const attendancePercent =
      applicableDays > 0
        ? Math.round((hadirCount / applicableDays) * 1000) / 10
        : null;

    return {
      no: idx + 1,
      name: person.name,
      isMaster: person.isMaster,
      workSchedule: person.workSchedule,
      hadirCount,
      liburCount,
      cutiMelahirkanCount,
      maternityRanges: Array.from(maternityRangeSet),
      sakitCount,
      cutiCount,
      cutiAlasanPentingCount,
      tanpaKeteranganCount,
      totalAbsentCount,
      attendancePercent,
      details,
      dailyStatuses,
    };
  });

  const monFriCount = sortedMaster.filter(
    (m) => resolveWorkSchedule(m.workSchedule, m.name) === 'MON_FRI'
  ).length;

  return {
    recordedDates,
    rows,
    masterCount: sortedMaster.length,
    monFriCount,
  };
}

async function buildBulkEmployeeAbsenceExcelBuffer(params: {
  periodReports: EmployeeAbsenceReportRecord[];
  dailyReports: EmployeeAbsenceReportRecord[];
  masterEmployees: MasterEmployeeRecord[];
  monthYm?: string;
  yearStr?: string;
  searchQuery?: string;
}): Promise<Buffer> {
  const {
    periodReports,
    dailyReports,
    masterEmployees,
    monthYm = '',
    yearStr = '',
    searchQuery = '',
  } = params;
  const periodLabel = monthYm
    ? formatMonthYearId(monthYm)
    : yearStr
    ? `Januari – Desember ${yearStr}`
    : 'Semua Bulan';
  const recap = computeAttendanceRecap(periodReports, masterEmployees);
  const filteredRecapRows = searchQuery
    ? recap.rows.filter(
        (r) =>
          r.name.toLowerCase().includes(searchQuery) ||
          (r.cutiMelahirkanCount > 0 && 'cuti melahirkan'.includes(searchQuery)) ||
          r.details.some(
            (d) =>
              d.alasan.toLowerCase().includes(searchQuery) ||
              d.tanggal.toLowerCase().includes(searchQuery)
          )
      )
    : recap.rows;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Arsip Instalasi Farmasi RSUD Bayu Asih';
  workbook.created = new Date();

  // Sheet 1: Rekapitulasi Kehadiran & Ketidakhadiran Per Nama Pegawai
  const wsRecap = workbook.addWorksheet('Rekap Per Nama Pegawai', {
    views: [{ state: 'frozen', ySplit: 7 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  wsRecap.columns = [
    { key: 'no', width: 5 },
    { key: 'nama', width: 32 },
    { key: 'jadwal', width: 17 },
    { key: 'hadir', width: 11 },
    { key: 'libur', width: 12 },
    { key: 'sakit', width: 8 },
    { key: 'cuti', width: 8 },
    { key: 'cap', width: 14 },
    { key: 'tk', width: 14 },
    { key: 'totalAbsen', width: 13 },
    { key: 'persen', width: 12 },
    { key: 'rincian', width: 38 },
  ];

  wsRecap.mergeCells('A1:L1');
  const rr1 = wsRecap.getCell('A1');
  rr1.value = 'PEMERINTAH KABUPATEN PURWAKARTA';
  rr1.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };
  rr1.alignment = { horizontal: 'center', vertical: 'middle' };
  wsRecap.getRow(1).height = 20;

  wsRecap.mergeCells('A2:L2');
  const rr2 = wsRecap.getCell('A2');
  rr2.value = 'RSUD BAYU ASIH — INSTALASI FARMASI';
  rr2.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  rr2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  rr2.alignment = { horizontal: 'center', vertical: 'middle' };
  wsRecap.getRow(2).height = 26;

  wsRecap.mergeCells('A3:L3');
  const rr3 = wsRecap.getCell('A3');
  rr3.value = `REKAPITULASI KEHADIRAN & KETIDAKHADIRAN PER NAMA PEGAWAI (${periodLabel.toUpperCase()})`;
  rr3.font = { name: 'Calibri', size: 11.5, bold: true, color: { argb: 'FF1E3A8A' } };
  rr3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  rr3.alignment = { horizontal: 'center', vertical: 'middle' };
  wsRecap.getRow(3).height = 22;

  wsRecap.mergeCells('A4:L4');
  const rr4 = wsRecap.getCell('A4');
  rr4.value = `Periode: ${periodLabel}   |   Hari Terdata: ${recap.recordedDates.length} hari   |   Pegawai Master Data: ${recap.masterCount} orang (${recap.monFriCount} jadwal Senin–Jumat)   |   Diekspor: ${formatDateTimeId(new Date().toISOString())}`;
  rr4.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } };
  rr4.alignment = { horizontal: 'center', vertical: 'middle' };
  wsRecap.getRow(4).height = 18;

  wsRecap.mergeCells('A5:L5');
  const rr5 = wsRecap.getCell('A5');
  rr5.value =
    'Ketentuan: Pegawai tidak tercantum absen pada hari kerja dihitung HADIR; pegawai jadwal Senin–Jumat otomatis LIBUR Sab/Min; Cuti Melahirkan dihitung HADIR & ditandai khusus.';
  rr5.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF065F46' } };
  rr5.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
  rr5.alignment = { horizontal: 'center', vertical: 'middle' };
  wsRecap.getRow(5).height = 19;

  wsRecap.getRow(6).height = 6;

  const recapHeader = wsRecap.getRow(7);
  recapHeader.values = [
    'No',
    'Nama Pegawai (Master Data)',
    'Hari Kerja',
    'Hadir (Hari)',
    'Libur (Sab/Min)',
    'Sakit',
    'Cuti',
    'Cuti Alasan Penting',
    'Tanpa Keterangan',
    'Total Tidak Hadir',
    'Kehadiran (%)',
    'Tanggal & Alasan Tidak Hadir',
  ];
  recapHeader.height = 30;
  recapHeader.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = EXCEL_THIN_BORDER;
  });

  wsRecap.autoFilter = 'A7:L7';

  let sumHadir = 0;
  let sumLibur = 0;
  let sumSakit = 0;
  let sumCuti = 0;
  let sumCap = 0;
  let sumTk = 0;
  let sumTotalAbsent = 0;

  filteredRecapRows.forEach((item, idx) => {
    sumHadir += item.hadirCount;
    sumLibur += item.liburCount;
    sumSakit += item.sakitCount;
    sumCuti += item.cutiCount;
    sumCap += item.cutiAlasanPentingCount;
    sumTk += item.tanpaKeteranganCount;
    sumTotalAbsent += item.totalAbsentCount;

    const cmNote =
      item.cutiMelahirkanCount > 0
        ? `Cuti Melahirkan (${item.maternityRanges.join(', ')}: ${item.cutiMelahirkanCount} hari terdata · Dihitung Hadir)`
        : '';
    const absentText =
      item.details.length > 0
        ? item.details.map((d) => `${formatDateIdShort(d.tanggal)} (${d.alasan})`).join('; ')
        : '';
    const detailText =
      cmNote && absentText
        ? `${cmNote}; ${absentText}`
        : cmNote ||
          absentText ||
          (recap.recordedDates.length > 0
            ? item.hadirCount === 0 && item.liburCount > 0
              ? 'Libur Akhir Pekan'
              : 'Hadir Penuh'
            : '-');

    const row = wsRecap.getRow(8 + idx);
    row.values = [
      idx + 1,
      item.name,
      item.workSchedule === 'MON_FRI' ? 'Senin–Jumat' : 'Senin–Minggu',
      item.hadirCount,
      item.liburCount,
      item.sakitCount,
      item.cutiCount,
      item.cutiAlasanPentingCount,
      item.tanpaKeteranganCount,
      item.totalAbsentCount,
      item.attendancePercent !== null ? `${item.attendancePercent}%` : '-',
      detailText,
    ];
    row.height = item.details.length > 2 ? 32 : 22;

    const zebraFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {
        argb:
          item.totalAbsentCount > 0
            ? 'FFFFFBEB'
            : item.workSchedule === 'MON_FRI'
            ? 'FFF0F9FF'
            : idx % 2 === 1
            ? 'FFF8FAFC'
            : 'FFFFFFFF',
      },
    };

    row.eachCell((cell, colNumber) => {
      cell.font = {
        name: 'Calibri',
        size: 9.5,
        bold:
          colNumber === 2 ||
          (colNumber === 3 && item.workSchedule === 'MON_FRI') ||
          (colNumber === 10 && item.totalAbsentCount > 0),
        color: {
          argb:
            colNumber === 3 && item.workSchedule === 'MON_FRI'
              ? 'FF0369A1'
              : colNumber === 4 && item.hadirCount > 0
              ? 'FF065F46'
              : colNumber === 5 && item.liburCount > 0
              ? 'FF475569'
              : colNumber === 10 && item.totalAbsentCount > 0
              ? 'FF991B1B'
              : 'FF0F172A',
        },
      };
      cell.fill = zebraFill;
      cell.border = EXCEL_THIN_BORDER;
      if (colNumber === 1 || (colNumber >= 3 && colNumber <= 11)) {
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      }
    });
  });

  const recapTotalRowIdx = 8 + filteredRecapRows.length;
  const recapTotalRow = wsRecap.getRow(recapTotalRowIdx);
  wsRecap.mergeCells(`A${recapTotalRowIdx}:C${recapTotalRowIdx}`);
  recapTotalRow.getCell(1).value = `TOTAL (${filteredRecapRows.length} PEGAWAI)`;
  recapTotalRow.getCell(4).value = sumHadir;
  recapTotalRow.getCell(5).value = sumLibur;
  recapTotalRow.getCell(6).value = sumSakit;
  recapTotalRow.getCell(7).value = sumCuti;
  recapTotalRow.getCell(8).value = sumCap;
  recapTotalRow.getCell(9).value = sumTk;
  recapTotalRow.getCell(10).value = sumTotalAbsent;
  const overallDenom = sumHadir + sumTotalAbsent;
  recapTotalRow.getCell(11).value =
    overallDenom > 0 ? `${Math.round((sumHadir / overallDenom) * 1000) / 10}%` : '-';
  recapTotalRow.getCell(12).value = `${recap.recordedDates.length} hari terdata pada periode ${periodLabel}`;
  recapTotalRow.height = 24;
  for (let c = 1; c <= 12; c += 1) {
    const cell = recapTotalRow.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
    cell.border = EXCEL_THIN_BORDER;
    cell.alignment = { horizontal: c === 1 || c === 12 ? 'left' : 'center', vertical: 'middle' };
  }

  const rSignStart = recapTotalRowIdx + 2;
  wsRecap.mergeCells(`J${rSignStart}:L${rSignStart}`);
  wsRecap.getCell(`J${rSignStart}`).value = `Purwakarta, ${formatDateIdShort(new Date().toISOString().slice(0, 10))}`;
  wsRecap.getCell(`J${rSignStart}`).font = { name: 'Calibri', size: 10 };
  wsRecap.getCell(`J${rSignStart}`).alignment = { horizontal: 'center' };

  wsRecap.mergeCells(`B${rSignStart + 1}:D${rSignStart + 1}`);
  wsRecap.getCell(`B${rSignStart + 1}`).value = 'Mengetahui,\nKepala Instalasi Farmasi RSUD Bayu Asih';
  wsRecap.getCell(`B${rSignStart + 1}`).font = { name: 'Calibri', size: 10, bold: true };
  wsRecap.getCell(`B${rSignStart + 1}`).alignment = { horizontal: 'center', vertical: 'top', wrapText: true };

  wsRecap.mergeCells(`J${rSignStart + 1}:L${rSignStart + 1}`);
  wsRecap.getCell(`J${rSignStart + 1}`).value = 'Admin Pengelola Kepegawaian';
  wsRecap.getCell(`J${rSignStart + 1}`).font = { name: 'Calibri', size: 10, bold: true };
  wsRecap.getCell(`J${rSignStart + 1}`).alignment = { horizontal: 'center', vertical: 'top' };
  wsRecap.getRow(rSignStart + 1).height = 28;

  wsRecap.mergeCells(`B${rSignStart + 4}:D${rSignStart + 4}`);
  wsRecap.getCell(`B${rSignStart + 4}`).value = '( .............................................. )';
  wsRecap.getCell(`B${rSignStart + 4}`).alignment = { horizontal: 'center' };

  wsRecap.mergeCells(`J${rSignStart + 4}:L${rSignStart + 4}`);
  wsRecap.getCell(`J${rSignStart + 4}`).value = '( .............................................. )';
  wsRecap.getCell(`J${rSignStart + 4}`).alignment = { horizontal: 'center' };

  // Sheet 1B (for Full-Year / Multi-Month export): Rekap Bulanan Januari - Desember
  if (!monthYm) {
    const targetYear =
      yearStr ||
      recap.recordedDates[recap.recordedDates.length - 1]?.slice(0, 4) ||
      String(new Date().getFullYear());
    const monthNamesShort = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'Mei',
      'Jun',
      'Jul',
      'Agu',
      'Sep',
      'Okt',
      'Nov',
      'Des',
    ];
    const datesByMonth = Array.from({ length: 12 }, (_, mIdx) => {
      const ymPrefix = `${targetYear}-${String(mIdx + 1).padStart(2, '0')}`;
      return recap.recordedDates.filter((dt) => dt.startsWith(ymPrefix));
    });
    const recordedMonthsCount = datesByMonth.filter((d) => d.length > 0).length;

    const wsAnnual = workbook.addWorksheet(`Rekap Jan-Des ${targetYear}`, {
      views: [{ state: 'frozen', xSplit: 2, ySplit: 7 }],
      pageSetup: {
        paperSize: 9,
        orientation: 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    wsAnnual.columns = [
      { key: 'no', width: 5 },
      { key: 'nama', width: 32 },
      { key: 'jadwal', width: 14 },
      ...monthNamesShort.map((_, i) => ({ key: `m${i + 1}`, width: 8.5 })),
      { key: 'hadir', width: 9 },
      { key: 'sakit', width: 7.5 },
      { key: 'cuti', width: 7.5 },
      { key: 'cap', width: 7.5 },
      { key: 'tk', width: 7.5 },
      { key: 'totalAbsen', width: 11 },
      { key: 'persen', width: 10 },
      { key: 'keterangan', width: 34 },
    ];

    wsAnnual.mergeCells('A1:W1');
    wsAnnual.getCell('A1').value = 'PEMERINTAH KABUPATEN PURWAKARTA';
    wsAnnual.getCell('A1').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };
    wsAnnual.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
    wsAnnual.getRow(1).height = 20;

    wsAnnual.mergeCells('A2:W2');
    wsAnnual.getCell('A2').value = 'RSUD BAYU ASIH — INSTALASI FARMASI';
    wsAnnual.getCell('A2').font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
    wsAnnual.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    wsAnnual.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
    wsAnnual.getRow(2).height = 26;

    wsAnnual.mergeCells('A3:W3');
    wsAnnual.getCell('A3').value = `REKAPITULASI KETIDAKHADIRAN BULANAN (JANUARI – DESEMBER ${targetYear})`;
    wsAnnual.getCell('A3').font = { name: 'Calibri', size: 11.5, bold: true, color: { argb: 'FF1E3A8A' } };
    wsAnnual.getCell('A3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
    wsAnnual.getCell('A3').alignment = { horizontal: 'center', vertical: 'middle' };
    wsAnnual.getRow(3).height = 22;

    wsAnnual.mergeCells('A4:W4');
    wsAnnual.getCell('A4').value = `Tahun: ${targetYear}   |   Total Hari Terdata: ${datesByMonth.reduce((s, a) => s + a.length, 0)} hari (${recordedMonthsCount}/12 bulan terisi)   |   Pegawai: ${filteredRecapRows.length} orang   |   Diekspor: ${formatDateTimeId(new Date().toISOString())}`;
    wsAnnual.getCell('A4').font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } };
    wsAnnual.getCell('A4').alignment = { horizontal: 'center', vertical: 'middle' };
    wsAnnual.getRow(4).height = 18;

    wsAnnual.mergeCells('A5:W5');
    wsAnnual.getCell('A5').value =
      'Keterangan: Kolom Jan–Des menunjukkan hari tidak hadir (S+C+CAP+TK); warna hijau toska = bulan Cuti Melahirkan (Dihitung Hadir & ditandai di kolom Keterangan); "-" = belum terdata.';
    wsAnnual.getCell('A5').font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF065F46' } };
    wsAnnual.getCell('A5').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
    wsAnnual.getCell('A5').alignment = { horizontal: 'center', vertical: 'middle' };
    wsAnnual.getRow(5).height = 19;

    wsAnnual.getRow(6).height = 6;

    const annualHeader = wsAnnual.getRow(7);
    annualHeader.values = [
      'No',
      'Nama Pegawai (Master Data)',
      'Hari Kerja',
      ...monthNamesShort.map((mName, mIdx) => `${mName}\n(${datesByMonth[mIdx].length} hr)`),
      'Hadir',
      'Sakit',
      'Cuti',
      'CAP',
      'TK',
      'Total Absen',
      '% Hadir',
      'Keterangan / Cuti Melahirkan',
    ];
    annualHeader.height = 32;
    annualHeader.eachCell((cell) => {
      cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = EXCEL_THIN_BORDER;
    });

    wsAnnual.autoFilter = 'A7:W7';

    const monthAbsentSums = Array.from({ length: 12 }, () => 0);
    let sumCutiMelahirkanTotal = 0;

    filteredRecapRows.forEach((item, idx) => {
      sumCutiMelahirkanTotal += item.cutiMelahirkanCount;
      const monthCmCounts = Array.from({ length: 12 }, () => 0);
      const monthlyAbsentCells = datesByMonth.map((mDates, mIdx) => {
        if (mDates.length === 0) return '-';
        let absentInMonth = 0;
        let cmInMonth = 0;
        for (const dt of mDates) {
          const st = item.dailyStatuses[dt];
          if (st === 'CUTI MELAHIRKAN') {
            cmInMonth += 1;
          } else if (
            st === 'SAKIT' ||
            st === 'CUTI' ||
            st === 'CUTI ALASAN PENTING' ||
            st === 'TANPA KETERANGAN'
          ) {
            absentInMonth += 1;
          }
        }
        monthCmCounts[mIdx] = cmInMonth;
        monthAbsentSums[mIdx] += absentInMonth;
        return absentInMonth;
      });

      const annualNote =
        item.cutiMelahirkanCount > 0
          ? `Cuti Melahirkan (${item.maternityRanges.join(', ')}: ${item.cutiMelahirkanCount} hr · Dihitung Hadir)`
          : '-';

      const aRow = wsAnnual.getRow(8 + idx);
      aRow.values = [
        idx + 1,
        item.name,
        item.workSchedule === 'MON_FRI' ? 'Senin–Jumat' : 'Senin–Minggu',
        ...monthlyAbsentCells,
        item.hadirCount,
        item.sakitCount,
        item.cutiCount,
        item.cutiAlasanPentingCount,
        item.tanpaKeteranganCount,
        item.totalAbsentCount,
        item.attendancePercent !== null ? `${item.attendancePercent}%` : '-',
        annualNote,
      ];
      aRow.height = item.cutiMelahirkanCount > 0 ? 28 : 21;

      const baseBg =
        item.totalAbsentCount > 0
          ? 'FFFFFBEB'
          : item.workSchedule === 'MON_FRI'
          ? 'FFF0F9FF'
          : idx % 2 === 1
          ? 'FFF8FAFC'
          : 'FFFFFFFF';

      aRow.eachCell((cell, colNumber) => {
        cell.border = EXCEL_THIN_BORDER;
        const isMonthCol = colNumber >= 4 && colNumber <= 15;
        const mIdx = colNumber - 4;
        const monthVal = isMonthCol ? monthlyAbsentCells[mIdx] : null;
        const hasMonthAbsence = typeof monthVal === 'number' && monthVal > 0;
        const hasMonthCm = isMonthCol && monthCmCounts[mIdx] > 0;
        const isCmNoteCol = colNumber === 23 && item.cutiMelahirkanCount > 0;

        cell.font = {
          name: 'Calibri',
          size: 9.5,
          bold:
            colNumber === 2 ||
            hasMonthAbsence ||
            hasMonthCm ||
            isCmNoteCol ||
            colNumber === 16 ||
            (colNumber === 21 && item.totalAbsentCount > 0),
          color: {
            argb: hasMonthAbsence
              ? monthVal >= 5
                ? 'FF9F1239'
                : 'FF92400E'
              : hasMonthCm || isCmNoteCol
              ? 'FF115E59'
              : monthVal === '-'
              ? 'FF94A3B8'
              : colNumber === 16 && item.hadirCount > 0
              ? 'FF065F46'
              : colNumber === 21 && item.totalAbsentCount > 0
              ? 'FF991B1B'
              : 'FF0F172A',
          },
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: {
            argb: hasMonthAbsence
              ? monthVal >= 5
                ? 'FFFFE4E6'
                : 'FFFEF3C7'
              : hasMonthCm || isCmNoteCol
              ? 'FFCCFBF1'
              : baseBg,
          },
        };
        cell.alignment = {
          horizontal: colNumber === 2 || colNumber === 23 ? 'left' : 'center',
          vertical: 'middle',
          wrapText: colNumber === 23,
        };
      });
    });

    const annualTotalIdx = 8 + filteredRecapRows.length;
    const annualTotalRow = wsAnnual.getRow(annualTotalIdx);
    wsAnnual.mergeCells(`A${annualTotalIdx}:C${annualTotalIdx}`);
    annualTotalRow.getCell(1).value = `TOTAL (${filteredRecapRows.length} PEGAWAI)`;
    datesByMonth.forEach((mDates, mIdx) => {
      annualTotalRow.getCell(4 + mIdx).value = mDates.length === 0 ? '-' : monthAbsentSums[mIdx];
    });
    annualTotalRow.getCell(16).value = sumHadir;
    annualTotalRow.getCell(17).value = sumSakit;
    annualTotalRow.getCell(18).value = sumCuti;
    annualTotalRow.getCell(19).value = sumCap;
    annualTotalRow.getCell(20).value = sumTk;
    annualTotalRow.getCell(21).value = sumTotalAbsent;
    annualTotalRow.getCell(22).value =
      overallDenom > 0 ? `${Math.round((sumHadir / overallDenom) * 1000) / 10}%` : '-';
    annualTotalRow.getCell(23).value =
      sumCutiMelahirkanTotal > 0
        ? `Cuti Melahirkan (Dihitung Hadir): ${sumCutiMelahirkanTotal} orang-hari`
        : '-';
    annualTotalRow.height = 24;
    for (let c = 1; c <= 23; c += 1) {
      const cell = annualTotalRow.getCell(c);
      cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1E3A8A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
      cell.border = EXCEL_THIN_BORDER;
      cell.alignment = { horizontal: c === 1 || c === 23 ? 'left' : 'center', vertical: 'middle' };
    }
  }

  // Sheet 2: Data Kehadiran & Ketidakhadiran Pertanggal
  const ws = workbook.addWorksheet('Kehadiran Pertanggal', {
    views: [{ state: 'frozen', ySplit: 6 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  ws.columns = [
    { key: 'no', width: 5 },
    { key: 'tanggal', width: 17 },
    { key: 'hadir', width: 15 },
    { key: 's1', width: 22 },
    { key: 's2', width: 22 },
    { key: 's3', width: 22 },
    { key: 's4', width: 22 },
    { key: 's5', width: 22 },
    { key: 's6', width: 22 },
    { key: 's7', width: 22 },
    { key: 'sakit', width: 8 },
    { key: 'cuti', width: 8 },
    { key: 'cap', width: 13 },
    { key: 'tk', width: 12 },
    { key: 'createdBy', width: 22 },
  ];

  ws.mergeCells('A1:O1');
  const r1 = ws.getCell('A1');
  r1.value = 'PEMERINTAH KABUPATEN PURWAKARTA';
  r1.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };
  r1.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 20;

  ws.mergeCells('A2:O2');
  const r2 = ws.getCell('A2');
  r2.value = 'RSUD BAYU ASIH — INSTALASI FARMASI';
  r2.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  r2.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 26;

  ws.mergeCells('A3:O3');
  const r3 = ws.getCell('A3');
  r3.value = `DATA KEHADIRAN & KETIDAKHADIRAN PERTANGGAL (${periodLabel.toUpperCase()})`;
  r3.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF1E3A8A' } };
  r3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  r3.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(3).height = 22;

  ws.mergeCells('A4:O4');
  const r4 = ws.getCell('A4');
  r4.value = `Periode: ${periodLabel}   |   Total Input Tanggal: ${dailyReports.length}   |   Pegawai Master Data: ${recap.masterCount} orang (${recap.monFriCount} jadwal Senin–Jumat libur Sab/Min)   |   Tanggal Ekspor: ${formatDateTimeId(new Date().toISOString())}`;
  r4.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
  r4.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(4).height = 18;

  ws.getRow(5).height = 8;

  const headerRow = ws.getRow(6);
  headerRow.values = [
    'No',
    '1. Tanggal',
    'Hadir / Wajib',
    '2.1 Pegawai & Alasan',
    '2.2 Pegawai & Alasan',
    '2.3 Pegawai & Alasan',
    '2.4 Pegawai & Alasan',
    '2.5 Pegawai & Alasan',
    '2.6 Pegawai & Alasan',
    '2.7 Pegawai & Alasan',
    'Sakit',
    'Cuti',
    'Cuti Alasan Penting',
    'Tanpa Ket.',
    'Diinput Oleh Admin',
  ];
  headerRow.height = 30;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = EXCEL_THIN_BORDER;
  });

  ws.autoFilter = 'A6:O6';

  let grandSakit = 0;
  let grandCuti = 0;
  let grandCap = 0;
  let grandTk = 0;
  let grandHadirDaily = 0;

  dailyReports.forEach((rep, idx) => {
    const slots = extractAbsenceSlotsArray(rep);
    let countSakit = 0;
    let countCuti = 0;
    let countCap = 0;
    let countTk = 0;
    const absentNamesOnRow = new Set<string>();

    for (const s of slots) {
      if (!s.nama) continue;
      if (s.alasan !== 'CUTI MELAHIRKAN') {
        absentNamesOnRow.add(s.nama.trim().toLowerCase());
      }
      if (s.alasan === 'SAKIT') countSakit += 1;
      else if (s.alasan === 'CUTI') countCuti += 1;
      else if (s.alasan === 'CUTI ALASAN PENTING') countCap += 1;
      else if (s.alasan === 'TANPA KETERANGAN') countTk += 1;
    }

    const maternityToday = getMaternityLeavesForDateServer(rep.tanggal);
    const slotKeySet = new Set(slots.map((s) => s.nama.trim().toLowerCase()).filter(Boolean));
    const extraMaternity = maternityToday.filter(
      (p) => !slotKeySet.has(p.employeeName.trim().toLowerCase())
    );

    const weekend = isWeekendYmd(rep.tanggal);
    const dayName = getDayNameId(rep.tanggal);
    const scheduledMasters = masterEmployees.filter(
      (m) => !(weekend && resolveWorkSchedule(m.workSchedule, m.name) === 'MON_FRI')
    );
    const scheduledCount = scheduledMasters.length;
    const liburOnDate = Math.max(0, recap.masterCount - scheduledCount);
    const masterAbsentCount = scheduledMasters.filter((m) =>
      absentNamesOnRow.has(m.name.trim().toLowerCase())
    ).length;
    const hadirOnDate = Math.max(0, scheduledCount - masterAbsentCount);

    grandHadirDaily += hadirOnDate;
    grandSakit += countSakit;
    grandCuti += countCuti;
    grandCap += countCap;
    grandTk += countTk;

    const formatSlotCell = (s: { nama: string; alasan: AbsenceReasonSlotValue }) =>
      s.nama
        ? s.alasan === 'CUTI MELAHIRKAN'
          ? `${s.nama}\n(CUTI MELAHIRKAN · Hadir)`
          : `${s.nama}\n(${s.alasan})`
        : '-';

    const cmBanner =
      extraMaternity.length > 0
        ? `\nCM (Hadir): ${extraMaternity.map((p) => p.employeeName.split(',')[0]).join(', ')}`
        : '';

    const row = ws.getRow(7 + idx);
    row.values = [
      idx + 1,
      dayName ? `${formatDateIdShort(rep.tanggal)}\n(${dayName})` : formatDateIdShort(rep.tanggal),
      liburOnDate > 0
        ? `${hadirOnDate}/${scheduledCount}\n(${liburOnDate} libur)`
        : `${hadirOnDate}/${scheduledCount}`,
      formatSlotCell(slots[0]),
      formatSlotCell(slots[1]),
      formatSlotCell(slots[2]),
      formatSlotCell(slots[3]),
      formatSlotCell(slots[4]),
      formatSlotCell(slots[5]),
      formatSlotCell(slots[6]),
      countSakit,
      countCuti,
      countCap,
      countTk,
      `${rep.createdByName}\n${formatDateTimeId(rep.updatedAt || rep.createdAt)}${cmBanner}`,
    ];
    row.height = 36;

    const zebraFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: weekend ? 'FFF0F9FF' : idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' },
    };

    row.eachCell((cell, colNumber) => {
      cell.font = {
        name: 'Calibri',
        size: 9.5,
        bold: colNumber === 3,
        color: { argb: colNumber === 3 ? 'FF065F46' : 'FF0F172A' },
      };
      cell.fill = zebraFill;
      cell.border = EXCEL_THIN_BORDER;
      if (colNumber <= 3 || (colNumber >= 11 && colNumber <= 14)) {
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      }
    });
  });

  const totalRowIdx = 7 + dailyReports.length;
  const totalRow = ws.getRow(totalRowIdx);
  ws.mergeCells(`A${totalRowIdx}:B${totalRowIdx}`);
  totalRow.getCell(1).value = 'TOTAL';
  totalRow.getCell(3).value = grandHadirDaily;
  ws.mergeCells(`D${totalRowIdx}:J${totalRowIdx}`);
  totalRow.getCell(4).value = 'TOTAL KETIDAKHADIRAN';
  totalRow.getCell(11).value = grandSakit;
  totalRow.getCell(12).value = grandCuti;
  totalRow.getCell(13).value = grandCap;
  totalRow.getCell(14).value = grandTk;
  totalRow.getCell(15).value = `Absen: ${grandSakit + grandCuti + grandCap + grandTk} | Hadir: ${grandHadirDaily}`;
  totalRow.height = 24;
  for (let c = 1; c <= 15; c += 1) {
    const cell = totalRow.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
    cell.border = EXCEL_THIN_BORDER;
    cell.alignment = { horizontal: c === 4 ? 'right' : 'center', vertical: 'middle' };
  }

  // Sheet 3: Rincian Per Kejadian Tidak Hadir (Normalized List)
  const wsDetail = workbook.addWorksheet('Rincian Tidak Hadir', {
    views: [{ state: 'frozen', ySplit: 5 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  wsDetail.columns = [
    { key: 'no', width: 6 },
    { key: 'tanggal', width: 16 },
    { key: 'kode', width: 10 },
    { key: 'namaPegawai', width: 32 },
    { key: 'alasan', width: 26 },
    { key: 'admin', width: 24 },
  ];

  wsDetail.mergeCells('A1:F1');
  wsDetail.getCell('A1').value = 'RSUD BAYU ASIH KABUPATEN PURWAKARTA — INSTALASI FARMASI';
  wsDetail.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  wsDetail.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  wsDetail.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  wsDetail.getRow(1).height = 24;

  wsDetail.mergeCells('A2:F2');
  wsDetail.getCell('A2').value = `RINCIAN PEGAWAI TIDAK HADIR (${periodLabel.toUpperCase()})`;
  wsDetail.getCell('A2').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E3A8A' } };
  wsDetail.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  wsDetail.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
  wsDetail.getRow(2).height = 20;

  wsDetail.mergeCells('A3:F3');
  wsDetail.getCell('A3').value = `Periode: ${periodLabel}   |   Diekspor pada: ${formatDateTimeId(new Date().toISOString())}`;
  wsDetail.getCell('A3').font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF475569' } };
  wsDetail.getCell('A3').alignment = { horizontal: 'center', vertical: 'middle' };
  wsDetail.getRow(3).height = 18;

  wsDetail.getRow(4).height = 6;

  const detailHeader = wsDetail.getRow(5);
  detailHeader.values = ['No', 'Tanggal', 'Poin', 'Nama Pegawai', 'Alasan Tidak Hadir', 'Diinput Oleh Admin'];
  detailHeader.height = 24;
  detailHeader.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = EXCEL_THIN_BORDER;
  });

  let detailNo = 0;
  dailyReports.forEach((rep) => {
    extractAbsenceSlotsArray(rep).forEach((slot) => {
      if (!slot.nama) return;
      detailNo += 1;
      const r = wsDetail.getRow(5 + detailNo);
      r.values = [
        detailNo,
        formatDateIdShort(rep.tanggal),
        slot.code,
        slot.nama,
        slot.alasan === 'CUTI MELAHIRKAN'
          ? 'CUTI MELAHIRKAN (Dihitung Hadir)'
          : slot.alasan,
        rep.createdByName,
      ];
      r.height = 22;
      const zFill: ExcelJS.Fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: detailNo % 2 === 0 ? 'FFF8FAFC' : 'FFFFFFFF' },
      };
      r.eachCell((cell, colNumber) => {
        cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
        cell.fill = zFill;
        cell.border = EXCEL_THIN_BORDER;
        cell.alignment = {
          horizontal: colNumber <= 3 ? 'center' : 'left',
          vertical: 'middle',
        };
      });
    });
  });

  wsDetail.autoFilter = 'A5:F5';

  // Sheet 4: Matriks Tabel Kehadiran Pegawai (Nama Master Data x Tanggal)
  const wsMatrix = workbook.addWorksheet('Matriks Kehadiran', {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 6 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const dateCols = recap.recordedDates;
  const totalMatrixCols = Math.max(5, 2 + dateCols.length + 3);
  const lastMatrixColLetter = wsMatrix.getColumn(totalMatrixCols).letter;

  wsMatrix.columns = [
    { key: 'no', width: 5 },
    { key: 'nama', width: 32 },
    ...dateCols.map(() => ({ width: 5.8 })),
    { key: 'hadir', width: 9 },
    { key: 'absen', width: 9 },
    { key: 'persen', width: 10 },
  ];

  wsMatrix.mergeCells(`A1:${lastMatrixColLetter}1`);
  wsMatrix.getCell('A1').value = 'RSUD BAYU ASIH KABUPATEN PURWAKARTA — INSTALASI FARMASI';
  wsMatrix.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  wsMatrix.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  wsMatrix.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  wsMatrix.getRow(1).height = 24;

  wsMatrix.mergeCells(`A2:${lastMatrixColLetter}2`);
  wsMatrix.getCell('A2').value = `TABEL KEHADIRAN PEGAWAI BERDASAR MASTER DATA & KETIDAKHADIRAN (${periodLabel.toUpperCase()})`;
  wsMatrix.getCell('A2').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E3A8A' } };
  wsMatrix.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  wsMatrix.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
  wsMatrix.getRow(2).height = 20;

  wsMatrix.mergeCells(`A3:${lastMatrixColLetter}3`);
  wsMatrix.getCell('A3').value =
    'Keterangan: H = Hadir | CM = Cuti Melahirkan (Dihitung Hadir) | L = Libur (Sab/Min) | S = Sakit | C = Cuti | CAP = Cuti Alasan Penting | TK = Tanpa Keterangan';
  wsMatrix.getCell('A3').font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF065F46' } };
  wsMatrix.getCell('A3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
  wsMatrix.getCell('A3').alignment = { horizontal: 'center', vertical: 'middle' };
  wsMatrix.getRow(3).height = 18;

  wsMatrix.mergeCells(`A4:${lastMatrixColLetter}4`);
  wsMatrix.getCell('A4').value = `Periode: ${periodLabel}   |   Hari Terdata: ${dateCols.length} hari   |   Pegawai: ${filteredRecapRows.length} orang`;
  wsMatrix.getCell('A4').font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF475569' } };
  wsMatrix.getCell('A4').alignment = { horizontal: 'center', vertical: 'middle' };
  wsMatrix.getRow(4).height = 17;

  wsMatrix.getRow(5).height = 6;

  const matrixHeaders = [
    'No',
    'Nama Pegawai',
    ...dateCols.map((dt) => {
      const [, mStr, dStr] = dt.split('-');
      const dayAbbr = (getDayNameId(dt) || '').slice(0, 3);
      return `${dStr}/${mStr}\n${dayAbbr}`;
    }),
    'Hadir',
    'Absen',
    '% Hadir',
  ];
  const mHeaderRow = wsMatrix.getRow(6);
  mHeaderRow.values = matrixHeaders;
  mHeaderRow.height = 32;
  mHeaderRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = EXCEL_THIN_BORDER;
  });

  const codeForStatus = (st: 'HADIR' | 'LIBUR' | AbsenceReasonSlotValue): string => {
    switch (st) {
      case 'HADIR':
        return 'H';
      case 'CUTI MELAHIRKAN':
        return 'CM';
      case 'LIBUR':
        return 'L';
      case 'SAKIT':
        return 'S';
      case 'CUTI':
        return 'C';
      case 'CUTI ALASAN PENTING':
        return 'CAP';
      case 'TANPA KETERANGAN':
        return 'TK';
      default:
        return '-';
    }
  };

  const styleForStatus = (
    st: 'HADIR' | 'LIBUR' | AbsenceReasonSlotValue
  ): { bg: string; fg: string } => {
    switch (st) {
      case 'HADIR':
        return { bg: 'FFECFDF5', fg: 'FF065F46' };
      case 'CUTI MELAHIRKAN':
        return { bg: 'FFCCFBF1', fg: 'FF115E59' };
      case 'LIBUR':
        return { bg: 'FFF0F9FF', fg: 'FF475569' };
      case 'SAKIT':
        return { bg: 'FFFFFBEB', fg: 'FF92400E' };
      case 'CUTI':
        return { bg: 'FFE0F2FE', fg: 'FF075985' };
      case 'CUTI ALASAN PENTING':
        return { bg: 'FFF3E8FF', fg: 'FF5B21B6' };
      case 'TANPA KETERANGAN':
        return { bg: 'FFFFE4E6', fg: 'FF9F1239' };
      default:
        return { bg: 'FFFFFFFF', fg: 'FF0F172A' };
    }
  };

  filteredRecapRows.forEach((item, idx) => {
    const mRow = wsMatrix.getRow(7 + idx);
    const statusCells = dateCols.map((dt) => item.dailyStatuses[dt] || 'HADIR');
    mRow.values = [
      idx + 1,
      item.name,
      ...statusCells.map((st) => codeForStatus(st)),
      item.hadirCount,
      item.totalAbsentCount,
      item.attendancePercent !== null ? `${item.attendancePercent}%` : '-',
    ];
    mRow.height = 28;

    mRow.eachCell((cell, colNumber) => {
      cell.border = EXCEL_THIN_BORDER;
      if (colNumber >= 3 && colNumber <= 2 + dateCols.length) {
        const st = statusCells[colNumber - 3];
        const stColors = styleForStatus(st);
        cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: stColors.fg } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: stColors.bg } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        cell.font = {
          name: 'Calibri',
          size: 9.5,
          bold: colNumber === 2 || colNumber === 3 + dateCols.length,
          color: { argb: 'FF0F172A' },
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' },
        };
        cell.alignment = {
          horizontal: colNumber === 2 ? 'left' : 'center',
          vertical: 'middle',
        };
      }
    });
  });

  const mTotalIdx = 7 + filteredRecapRows.length;
  const mTotalRow = wsMatrix.getRow(mTotalIdx);
  wsMatrix.mergeCells(`A${mTotalIdx}:B${mTotalIdx}`);
  mTotalRow.getCell(1).value = 'TOTAL HADIR PER TANGGAL';
  dateCols.forEach((dt, dIdx) => {
    const hadirOnDt = filteredRecapRows.filter(
      (r) =>
        r.dailyStatuses[dt] === 'HADIR' || r.dailyStatuses[dt] === 'CUTI MELAHIRKAN'
    ).length;
    mTotalRow.getCell(3 + dIdx).value = hadirOnDt;
  });
  mTotalRow.getCell(3 + dateCols.length).value = sumHadir;
  mTotalRow.getCell(4 + dateCols.length).value = sumTotalAbsent;
  mTotalRow.getCell(5 + dateCols.length).value =
    overallDenom > 0 ? `${Math.round((sumHadir / overallDenom) * 1000) / 10}%` : '-';
  mTotalRow.height = 22;
  for (let c = 1; c <= 5 + dateCols.length; c += 1) {
    const cell = mTotalRow.getCell(c);
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1E3A8A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
    cell.border = EXCEL_THIN_BORDER;
    cell.alignment = { horizontal: c === 1 ? 'left' : 'center', vertical: 'middle' };
  }

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

async function buildShiftScheduleExcelBuffer(
  idx: VaultIndex,
  monthYm: string,
  depoFilter = ''
): Promise<{ buffer: Buffer; monthTitle: string; rowCount: number }> {
  const daysInMonth = getDaysInMonthYmServer(monthYm);
  const rowsForMonth = idx.shiftSchedules
    .filter(
      (s) =>
        s.monthYm === monthYm &&
        (!depoFilter ||
          depoFilter === 'ALL' ||
          s.depoUnit.toLowerCase() === depoFilter.toLowerCase())
    )
    .sort((a, b) => a.order - b.order || a.employeeName.localeCompare(b.employeeName, 'id'));

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Instalasi Farmasi RSUD Bayu Asih';
  workbook.created = new Date();

  const [yNum, mNum] = monthYm.split('-').map(Number);
  const monthNames = [
    'JANUARI',
    'FEBRUARI',
    'MARET',
    'APRIL',
    'MEI',
    'JUNI',
    'JULI',
    'AGUSTUS',
    'SEPTEMBER',
    'OKTOBER',
    'NOVEMBER',
    'DESEMBER',
  ];
  const monthTitle = `${monthNames[(mNum || 11) - 1] || monthYm} ${yNum || 2026}`;

  const ws = workbook.addWorksheet(`Jadwal ${monthTitle}`.slice(0, 31), {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 2 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const totalCols = 2 + daysInMonth + 7;
  ws.columns = [
    { width: 5 },
    { width: 34 },
    ...Array.from({ length: daysInMonth }, () => ({ width: 4.8 })),
    { width: 5.2 },
    { width: 5.2 },
    { width: 5.2 },
    { width: 5.2 },
    { width: 5.2 },
    { width: 5.2 },
    { width: 5.2 },
  ];

  const lastColLetter = ws.getColumn(totalCols).letter;
  const lastDayColLetter = ws.getColumn(2 + daysInMonth).letter;

  ws.mergeCells('A1:A2');
  ws.getCell('A1').value = 'NO';
  ws.mergeCells('B1:B2');
  ws.getCell('B1').value = 'NAMA PEGAWAI';

  ws.mergeCells(`C1:${lastDayColLetter}1`);
  ws.getCell('C1').value = monthTitle;

  const summaryStartIdx = 3 + daysInMonth;
  const summaryStartLetter = ws.getColumn(summaryStartIdx).letter;
  ws.mergeCells(`${summaryStartLetter}1:${lastColLetter}1`);
  ws.getCell(`${summaryStartLetter}1`).value = 'REKAP';

  const r1 = ws.getRow(1);
  const r2 = ws.getRow(2);
  r1.height = 24;
  r2.height = 28;

  for (let d = 1; d <= daysInMonth; d += 1) {
    const colIdx = 2 + d;
    const cell = r2.getCell(colIdx);
    cell.value = d;
    const isSun =
      new Date(yNum, mNum - 1, d).getDay() === 0 ||
      (monthYm === '2026-12' && d === 25) ||
      (monthYm === '2027-01' && d === 1);
    const isCb = monthYm === '2026-12' && d === 24;
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: isSun ? 'FFFFFFFF' : isCb ? 'FF14532D' : 'FF0F172A' },
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: isSun ? 'FFDC2626' : isCb ? 'FF84CC16' : 'FFF8FAFC' },
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = EXCEL_THIN_BORDER;
  }

  const sumHeaders = ['P', 'S', 'M', 'OF', 'L', 'C', 'SK'];
  sumHeaders.forEach((lbl, sIdx) => {
    const c = r2.getCell(summaryStartIdx + sIdx);
    c.value = lbl;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = EXCEL_THIN_BORDER;
  });

  [
    ws.getCell('A1'),
    ws.getCell('B1'),
    ws.getCell('C1'),
    ws.getCell(`${summaryStartLetter}1`),
  ].forEach((cell) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = EXCEL_THIN_BORDER;
  });
  ws.getCell('A2').border = EXCEL_THIN_BORDER;
  ws.getCell('B2').border = EXCEL_THIN_BORDER;

  const depoOrder: string[] = [];
  const byDepo = new Map<string, ShiftScheduleRecord[]>();
  for (const r of rowsForMonth) {
    if (!byDepo.has(r.depoUnit)) {
      depoOrder.push(r.depoUnit);
      byDepo.set(r.depoUnit, []);
    }
    byDepo.get(r.depoUnit)!.push(r);
  }

  let currentRow = 3;
  const shiftColorsExcel: Record<string, { bg: string; fg: string }> = {
    P: { bg: 'FFFFFFFF', fg: 'FF0F172A' },
    S: { bg: 'FFFEF9C3', fg: 'FF854D0E' },
    M: { bg: 'FFE0E7FF', fg: 'FF3730A3' },
    OF: { bg: 'FFF1F5F9', fg: 'FF475569' },
    L: { bg: 'FFDC2626', fg: 'FFFFFFFF' },
    C: { bg: 'FFDCFCE7', fg: 'FF166534' },
    SK: { bg: 'FFFFE4E6', fg: 'FF9F1239' },
    MID: { bg: 'FFEDE9FE', fg: 'FF5B21B6' },
    CB: { bg: 'FF84CC16', fg: 'FF14532D' },
  };

  for (const depo of depoOrder) {
    const groupRows = byDepo.get(depo) || [];
    ws.mergeCells(`A${currentRow}:${lastColLetter}${currentRow}`);
    const grpCell = ws.getCell(`A${currentRow}`);
    grpCell.value = `  ${depo}`;
    grpCell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF1E3A8A' } };
    grpCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    grpCell.alignment = { horizontal: 'left', vertical: 'middle' };
    ws.getRow(currentRow).height = 20;
    for (let c = 1; c <= totalCols; c += 1) {
      ws.getRow(currentRow).getCell(c).border = EXCEL_THIN_BORDER;
    }
    currentRow += 1;

    groupRows.forEach((empRow, idx) => {
      const row = ws.getRow(currentRow);
      row.height = 26;
      row.getCell(1).value = idx + 1;
      row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
      row.getCell(1).font = { name: 'Calibri', size: 10 };
      row.getCell(1).border = EXCEL_THIN_BORDER;

      row.getCell(2).value = empRow.employeeName;
      row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
      row.getCell(2).font = { name: 'Calibri', size: 10, bold: true };
      row.getCell(2).border = EXCEL_THIN_BORDER;

      let cP = 0;
      let cS = 0;
      let cM = 0;
      let cOF = 0;
      let cL = 0;
      let cC = 0;
      let cSK = 0;

      for (let d = 1; d <= daysInMonth; d += 1) {
        const code = (empRow.days[d - 1] || '').toUpperCase();
        if (code === 'P') cP += 1;
        else if (code === 'S') cS += 1;
        else if (code === 'M') cM += 1;
        else if (code === 'OF') cOF += 1;
        else if (code === 'L') cL += 1;
        else if (code === 'C') cC += 1;
        else if (code === 'SK') cSK += 1;

        const cell = row.getCell(2 + d);
        cell.value = code;
        const isSun =
          new Date(yNum, mNum - 1, d).getDay() === 0 ||
          (monthYm === '2026-12' && d === 25) ||
          (monthYm === '2027-01' && d === 1);
        const isCb = monthYm === '2026-12' && d === 24;
        const palette =
          shiftColorsExcel[code] ||
          (isSun ? { bg: 'FFDC2626', fg: 'FFFFFFFF' } : { bg: 'FFFFFFFF', fg: 'FF0F172A' });
        const preserveOnSunday = ['C', 'SK', 'CB'].includes(code);
        const useRed = isSun && !preserveOnSunday;
        const finalBg = isCb ? 'FF84CC16' : useRed ? 'FFDC2626' : palette.bg;
        const finalFg = isCb ? 'FF14532D' : useRed ? 'FFFFFFFF' : palette.fg;
        cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: finalFg } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: finalBg } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.border = EXCEL_THIN_BORDER;
      }

      [cP, cS, cM, cOF, cL, cC, cSK].forEach((cnt, sIdx) => {
        const sc = row.getCell(summaryStartIdx + sIdx);
        sc.value = cnt;
        sc.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
        sc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        sc.alignment = { horizontal: 'center', vertical: 'middle' };
        sc.border = EXCEL_THIN_BORDER;
      });

      currentRow += 1;
    });
  }

  currentRow += 1;
  const legends = [
    ['1. P : PAGI', '3. M : MALAM', '5. L : LIBUR', '7. MID : MIDDLE'],
    ['2. S : SIANG', '4. OF : LEPAS DINAS', '6. C : CUTI', '8. SK : SAKIT · CB : CUTI BERSAMA'],
  ];
  legends.forEach((legRow, lIdx) => {
    const rowNum = currentRow + lIdx;
    const r = ws.getRow(rowNum);
    r.height = 19;
    r.getCell(2).value = lIdx === 0 ? 'Keterangan:' : '';
    r.getCell(2).font = { name: 'Calibri', size: 10, bold: true };

    const legSpans: Array<[number, number, string]> = [
      [3, 8, legRow[0]],
      [9, 14, legRow[1]],
      [15, 20, legRow[2]],
      [21, totalCols, legRow[3]],
    ];
    legSpans.forEach(([startCol, endCol, text]) => {
      if (startCol > totalCols) return;
      const safeEndCol = Math.min(endCol, totalCols);
      if (safeEndCol > startCol) {
        const startLetter = ws.getColumn(startCol).letter;
        const endLetter = ws.getColumn(safeEndCol).letter;
        ws.mergeCells(`${startLetter}${rowNum}:${endLetter}${rowNum}`);
      }
      const c = r.getCell(startCol);
      c.value = text;
      c.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF334155' } };
      c.alignment = { horizontal: 'left', vertical: 'middle' };
    });
  });

  const out = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(out),
    monthTitle,
    rowCount: rowsForMonth.length,
  };
}

let autoArchiveSyncQueue: Promise<unknown> = Promise.resolve();

function syncMonthlyShiftAndAbsenceArchivesServer(options?: {
  forceRestore?: boolean;
  triggeredByUid?: string;
  triggeredByName?: string;
}): Promise<{
  folders: FolderRecord[];
  files: Array<FileRecord & { fileAvailableOnDisk: boolean }>;
  syncedShiftMonths: string[];
  syncedAbsenceMonths: string[];
}> {
  const run = async () => {
    const idx = readIndex();
    ensureDefaultFolders(idx);

    const now = new Date().toISOString();
    const actorUid = options?.triggeredByUid || 'system';
    const actorName = options?.triggeredByName || 'Sistem';
    const laporanCategory =
      idx.categories.find((c) => c.name.trim().toUpperCase() === 'LAPORAN')?.name ||
      idx.categories[0]?.name ||
      'LAPORAN';
    const kehadiranCategory =
      idx.categories.find((c) => c.name.trim().toUpperCase() === 'DAFTAR KEHADIRAN PEGAWAI')
        ?.name ||
      laporanCategory;

    const ensureYearFolder = (yearStr: string): FolderRecord => {
      let existing = idx.folders.find(
        (f) => f.parentId === ARCHIVE_ROOT_FOLDER_ID && f.name.trim() === yearStr
      );
      if (!existing) {
        existing = {
          id: `fld_arsip_tahun_${yearStr}`,
          name: yearStr,
          department: laporanCategory,
          description: `Arsip dokumen instalasi farmasi tahun ${yearStr}.`,
          parentId: ARCHIVE_ROOT_FOLDER_ID,
          createdByUid: actorUid,
          createdByName: actorName,
          createdAt: now,
          updatedAt: now,
        };
        idx.folders.push(existing);
      }
      return existing;
    };

    const ensureCategoryFolderInYear = (
      yearFolder: FolderRecord,
      folderName: string,
      department: string,
      description: string
    ): FolderRecord => {
      let existing = idx.folders.find(
        (f) =>
          f.parentId === yearFolder.id &&
          f.name.trim().toLowerCase() === folderName.trim().toLowerCase()
      );
      if (!existing) {
        existing = {
          id: makeId('fld'),
          name: folderName,
          department,
          description,
          parentId: yearFolder.id,
          createdByUid: actorUid,
          createdByName: actorName,
          createdAt: now,
          updatedAt: now,
        };
        idx.folders.push(existing);
      }
      return existing;
    };

    const shiftMonths = Array.from(
      new Set(
        idx.shiftSchedules
          .map((s) => (s.monthYm || '').trim())
          .filter((ym) => /^\d{4}-\d{2}$/.test(ym))
      )
    ).sort();

    const absenceMonths = Array.from(
      new Set(
        idx.employeeAbsenceReports
          .map((r) => (r.tanggal || '').trim().slice(0, 7))
          .filter((ym) => /^\d{4}-\d{2}$/.test(ym))
      )
    ).sort();

    const syncedShiftMonths: string[] = [];
    const syncedAbsenceMonths: string[] = [];

    for (const monthYm of shiftMonths) {
      const yearStr = monthYm.slice(0, 4);
      const fileId = `fil_auto_shift_${monthYm.replace('-', '')}`;
      if (!options?.forceRestore && (idx.deletedFileIds || []).includes(fileId)) {
        continue;
      }
      if (options?.forceRestore && idx.deletedFileIds) {
        idx.deletedFileIds = idx.deletedFileIds.filter((id) => id !== fileId);
      }

      const yearFolder = ensureYearFolder(yearStr);
      const shiftFolder = ensureCategoryFolderInYear(
        yearFolder,
        'Jadwal Jaga Shift',
        kehadiranCategory,
        `Dokumen jadwal jaga shift Instalasi Farmasi per bulan tahun ${yearStr}.`
      );

      const { buffer, rowCount } = await buildShiftScheduleExcelBuffer(idx, monthYm);
      const storageName = `auto_shift_${monthYm}.xlsx`;
      fs.writeFileSync(path.join(FILES_DIR, storageName), buffer);

      const monthLabel = formatMonthYearId(monthYm);
      const displayName = `Jadwal Jaga Shift - ${monthLabel}`;
      const originalName = `jadwal-jaga-shift-${monthYm}.xlsx`;
      const desc = `Dokumen jadwal jaga shift Instalasi Farmasi bulan ${monthLabel} (${rowCount} pegawai).`;

      const existingIdx = idx.files.findIndex((f) => f.id === fileId);
      if (existingIdx >= 0) {
        const prev = idx.files[existingIdx];
        idx.files[existingIdx] = {
          ...prev,
          name: displayName,
          originalName,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          sizeBytes: buffer.length,
          folderId: shiftFolder.id,
          department: shiftFolder.department,
          description: desc,
          storageName,
          status: 'active',
          updatedAt: now,
        };
      } else {
        idx.files.push({
          id: fileId,
          name: displayName,
          originalName,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          sizeBytes: buffer.length,
          folderId: shiftFolder.id,
          department: shiftFolder.department,
          description: desc,
          storageName,
          uploadedByUid: actorUid,
          uploadedByName: actorName,
          uploadedByEmail: BOOTSTRAP_ADMIN_EMAIL,
          downloadCount: 0,
          status: 'active',
          createdAt: now,
          updatedAt: now,
        });
      }
      syncedShiftMonths.push(monthYm);
    }

    for (const monthYm of absenceMonths) {
      const yearStr = monthYm.slice(0, 4);
      const fileId = `fil_auto_kehadiran_${monthYm.replace('-', '')}`;
      if (!options?.forceRestore && (idx.deletedFileIds || []).includes(fileId)) {
        continue;
      }
      if (options?.forceRestore && idx.deletedFileIds) {
        idx.deletedFileIds = idx.deletedFileIds.filter((id) => id !== fileId);
      }

      const yearFolder = ensureYearFolder(yearStr);
      const absenceFolder = ensureCategoryFolderInYear(
        yearFolder,
        'Kehadiran Pegawai',
        kehadiranCategory,
        `Dokumen rekapitulasi kehadiran & ketidakhadiran pegawai per bulan tahun ${yearStr}.`
      );

      const periodReports = idx.employeeAbsenceReports
        .filter((r) => (r.tanggal || '').startsWith(monthYm))
        .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''));

      const buffer = await buildBulkEmployeeAbsenceExcelBuffer({
        periodReports,
        dailyReports: periodReports,
        masterEmployees: idx.masterEmployees,
        monthYm,
      });
      const storageName = `auto_kehadiran_${monthYm}.xlsx`;
      fs.writeFileSync(path.join(FILES_DIR, storageName), buffer);

      const monthLabel = formatMonthYearId(monthYm);
      const displayName = `Kehadiran Pegawai - ${monthLabel}`;
      const originalName = `kehadiran-pegawai-${monthYm}.xlsx`;
      const desc = `Dokumen rekapitulasi kehadiran pegawai bulan ${monthLabel} (${periodReports.length} hari terdata).`;

      const existingIdx = idx.files.findIndex((f) => f.id === fileId);
      if (existingIdx >= 0) {
        const prev = idx.files[existingIdx];
        idx.files[existingIdx] = {
          ...prev,
          name: displayName,
          originalName,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          sizeBytes: buffer.length,
          folderId: absenceFolder.id,
          department: absenceFolder.department,
          description: desc,
          storageName,
          status: 'active',
          updatedAt: now,
        };
      } else {
        idx.files.push({
          id: fileId,
          name: displayName,
          originalName,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          sizeBytes: buffer.length,
          folderId: absenceFolder.id,
          department: absenceFolder.department,
          description: desc,
          storageName,
          uploadedByUid: actorUid,
          uploadedByName: actorName,
          uploadedByEmail: BOOTSTRAP_ADMIN_EMAIL,
          downloadCount: 0,
          status: 'active',
          createdAt: now,
          updatedAt: now,
        });
      }
      syncedAbsenceMonths.push(monthYm);
    }

    writeIndex(idx);
    return {
      folders: idx.folders,
      files: withDiskAvailability(idx.files),
      syncedShiftMonths,
      syncedAbsenceMonths,
    };
  };

  const next = autoArchiveSyncQueue.then(run, run);
  autoArchiveSyncQueue = next.catch(() => {});
  return next;
}

async function buildSingleEmployeeAbsenceExcelBuffer(
  rep: EmployeeAbsenceReportRecord,
  masterEmployees: MasterEmployeeRecord[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Arsip Instalasi Farmasi RSUD Bayu Asih';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Form Ketidakhadiran', {
    pageSetup: {
      paperSize: 9,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
    },
  });

  ws.columns = [
    { width: 10 },
    { width: 34 },
    { width: 28 },
  ];

  ws.mergeCells('A1:C1');
  const r1 = ws.getCell('A1');
  r1.value = 'PEMERINTAH KABUPATEN PURWAKARTA';
  r1.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };
  r1.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 20;

  ws.mergeCells('A2:C2');
  const r2 = ws.getCell('A2');
  r2.value = 'RSUD BAYU ASIH — INSTALASI FARMASI';
  r2.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  r2.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 26;

  ws.mergeCells('A3:C3');
  const r3 = ws.getCell('A3');
  r3.value = 'FORMULIR DATA KEHADIRAN & KETIDAKHADIRAN PEGAWAI';
  r3.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E3A8A' } };
  r3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  r3.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(3).height = 22;

  ws.getRow(4).height = 8;

  const weekend = isWeekendYmd(rep.tanggal);
  const dayName = getDayNameId(rep.tanggal);

  // Row 5: 1. TANGGAL
  ws.getCell('A5').value = '1.';
  ws.getCell('B5').value = 'Tanggal';
  ws.getCell('C5').value = dayName
    ? `${dayName}, ${formatDateIdShort(rep.tanggal)}`
    : formatDateIdShort(rep.tanggal);
  ws.getRow(5).height = 24;
  ['A5', 'B5', 'C5'].forEach((ref, i) => {
    const c = ws.getCell(ref);
    c.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF0F172A' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i < 2 ? 'FFF1F5F9' : 'FFFFFFFF' } };
    c.border = EXCEL_THIN_BORDER;
    c.alignment = { horizontal: i === 0 ? 'center' : 'left', vertical: 'middle' };
  });

  // Row 6: Header 2. NAMA PEGAWAI YANG TIDAK HADIR
  ws.mergeCells('A6:C6');
  const h6 = ws.getCell('A6');
  h6.value = '2. NAMA PEGAWAI YANG TIDAK HADIR (DI LUAR DAFTAR INI DIANGGAP HADIR SESUAI JADWAL)';
  h6.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  h6.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
  h6.alignment = { horizontal: 'left', vertical: 'middle' };
  h6.border = EXCEL_THIN_BORDER;
  ws.getRow(6).height = 24;

  // Row 7: Column headers
  const thRow = ws.getRow(7);
  thRow.values = ['No', 'Nama Pegawai', 'Alasan Tidak Hadir'];
  thRow.height = 22;
  thRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = EXCEL_THIN_BORDER;
  });

  const slots = extractAbsenceSlotsArray(rep);
  const absentNamesOnRow = new Set(
    slots
      .filter((s) => s.alasan !== 'CUTI MELAHIRKAN')
      .map((s) => s.nama.trim().toLowerCase())
      .filter(Boolean)
  );
  const scheduledMasters = masterEmployees.filter(
    (m) => !(weekend && resolveWorkSchedule(m.workSchedule, m.name) === 'MON_FRI')
  );
  const scheduledCount = scheduledMasters.length;
  const liburCount = Math.max(0, masterEmployees.length - scheduledCount);
  const absentCount = slots.filter(
    (s) => Boolean(s.nama.trim()) && s.alasan !== 'CUTI MELAHIRKAN'
  ).length;
  const filledCount = slots.filter((s) => Boolean(s.nama.trim())).length;
  const maternityOnDate = getMaternityLeavesForDateServer(rep.tanggal);
  const masterAbsentCount = scheduledMasters.filter((m) =>
    absentNamesOnRow.has(m.name.trim().toLowerCase())
  ).length;
  const hadirCount = Math.max(0, scheduledCount - masterAbsentCount);

  slots.forEach((slot, idx) => {
    const row = ws.getRow(8 + idx);
    row.values = [
      slot.code,
      slot.nama || (filledCount === 0 && idx === 0 ? 'NIHIL — SEMUA PEGAWAI HADIR' : '-'),
      slot.alasan === 'CUTI MELAHIRKAN'
        ? 'CUTI MELAHIRKAN (Dihitung Hadir)'
        : slot.alasan || (filledCount === 0 && idx === 0 ? 'HADIR PENUH' : '-'),
    ];
    row.height = 24;
    row.eachCell((cell, colNumber) => {
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: colNumber === 1 || Boolean(slot.nama && colNumber === 2) || (filledCount === 0 && idx === 0),
        color: {
          argb:
            (filledCount === 0 && idx === 0) || slot.alasan === 'CUTI MELAHIRKAN'
              ? 'FF065F46'
              : slot.nama
              ? 'FF0F172A'
              : 'FF94A3B8',
        },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: {
          argb:
            slot.alasan === 'CUTI MELAHIRKAN'
              ? 'FFCCFBF1'
              : idx % 2 === 1
              ? 'FFF8FAFC'
              : 'FFFFFFFF',
        },
      };
      cell.border = EXCEL_THIN_BORDER;
      cell.alignment = {
        horizontal: colNumber === 1 ? 'center' : 'left',
        vertical: 'middle',
      };
    });
  });

  ws.getRow(15).height = maternityOnDate.length > 0 ? 32 : 24;
  ws.getCell('A15').value = 'Hadir';
  ws.getCell('B15').value =
    liburCount > 0
      ? `${hadirCount} dari ${scheduledCount} wajib masuk (${liburCount} libur Sab/Min)`
      : `${hadirCount} dari ${scheduledCount} pegawai master data`;
  ws.getCell('C15').value =
    maternityOnDate.length > 0
      ? `Tidak Hadir: ${absentCount} | Cuti Melahirkan (Hadir): ${maternityOnDate.map((p) => p.employeeName.split(',')[0]).join(', ')}`
      : `Tidak Hadir: ${absentCount} pegawai`;
  ['A15', 'B15', 'C15'].forEach((ref) => {
    const c = ws.getCell(ref);
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF065F46' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
    c.border = EXCEL_THIN_BORDER;
    c.alignment = { horizontal: ref === 'A15' ? 'center' : 'left', vertical: 'middle', wrapText: true };
  });

  ws.getCell('A16').value = 'Diinput';
  ws.getCell('B16').value = `${rep.createdByName} (${formatDateTimeId(rep.createdAt)})`;
  ws.mergeCells('B16:C16');
  ['A16', 'B16', 'C16'].forEach((ref) => {
    const c = ws.getCell(ref);
    c.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } };
  });

  const signStart = 18;
  ws.getCell(`C${signStart}`).value = `Purwakarta, ${formatDateIdShort(rep.tanggal)}`;
  ws.getCell(`C${signStart}`).alignment = { horizontal: 'center' };
  ws.mergeCells(`A${signStart + 1}:B${signStart + 1}`);
  ws.getCell(`A${signStart + 1}`).value = 'Mengetahui,\nKepala Instalasi Farmasi RSUD Bayu Asih';
  ws.getCell(`A${signStart + 1}`).font = { name: 'Calibri', size: 10, bold: true };
  ws.getCell(`A${signStart + 1}`).alignment = { horizontal: 'center', vertical: 'top', wrapText: true };

  ws.getCell(`C${signStart + 1}`).value = 'Admin Pengisi';
  ws.getCell(`C${signStart + 1}`).font = { name: 'Calibri', size: 10, bold: true };
  ws.getCell(`C${signStart + 1}`).alignment = { horizontal: 'center', vertical: 'top' };
  ws.getRow(signStart + 1).height = 28;

  ws.mergeCells(`A${signStart + 4}:B${signStart + 4}`);
  ws.getCell(`A${signStart + 4}`).value = '( .......................................... )';
  ws.getCell(`A${signStart + 4}`).alignment = { horizontal: 'center' };

  ws.getCell(`C${signStart + 4}`).value = `( ${rep.createdByName} )`;
  ws.getCell(`C${signStart + 4}`).font = { name: 'Calibri', size: 10, bold: true };
  ws.getCell(`C${signStart + 4}`).alignment = { horizontal: 'center' };

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

function pdfSafeText(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  return raw
    .replace(/\u2192/g, '->')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/[^\x09\x0A\x20-\x7E\u00A0-\u00FF\u2013\u2014]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function renderPdfBuffer(
  options: PDFKit.PDFDocumentOptions,
  render: (doc: PDFKit.PDFDocument) => void
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      ...options,
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    render(doc);

    const range = doc.bufferedPageRange();
    const footerTime = pdfSafeText(formatDateTimeId(new Date().toISOString()));
    for (let i = 0; i < range.count; i += 1) {
      doc.switchToPage(range.start + i);
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const footerY = doc.page.height - 24;
      const leftX = doc.page.margins.left;
      const usableW = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      doc
        .save()
        .strokeColor('#CBD5E1')
        .lineWidth(0.5)
        .moveTo(leftX, footerY - 5)
        .lineTo(leftX + usableW, footerY - 5)
        .stroke()
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#64748B')
        .text(
          `RSUD Bayu Asih - Instalasi Farmasi | Diekspor: ${footerTime}`,
          leftX,
          footerY,
          { width: usableW * 0.68, lineBreak: false }
        )
        .text(
          `Halaman ${i + 1} dari ${range.count}`,
          leftX + usableW * 0.68,
          footerY,
          { width: usableW * 0.32, align: 'right', lineBreak: false }
        )
        .restore();
      doc.page.margins.bottom = savedBottom;
    }

    doc.end();
  });
}

async function buildBulkEmployeeAbsencePdfBuffer(params: {
  periodReports: EmployeeAbsenceReportRecord[];
  dailyReports: EmployeeAbsenceReportRecord[];
  masterEmployees: MasterEmployeeRecord[];
  monthYm?: string;
  yearStr?: string;
  searchQuery?: string;
}): Promise<Buffer> {
  const {
    periodReports,
    dailyReports,
    masterEmployees,
    monthYm = '',
    yearStr = '',
    searchQuery = '',
  } = params;
  const periodLabel = monthYm
    ? formatMonthYearId(monthYm)
    : yearStr
    ? `Januari – Desember ${yearStr}`
    : 'Semua Bulan';

  const recap = computeAttendanceRecap(periodReports, masterEmployees);
  const filteredRecapRows = searchQuery
    ? recap.rows.filter(
        (r) =>
          r.name.toLowerCase().includes(searchQuery) ||
          (r.cutiMelahirkanCount > 0 && 'cuti melahirkan'.includes(searchQuery)) ||
          r.details.some(
            (d) =>
              d.alasan.toLowerCase().includes(searchQuery) ||
              d.tanggal.toLowerCase().includes(searchQuery)
          )
      )
    : recap.rows;

  let sumHadir = 0;
  let sumLibur = 0;
  let sumSakit = 0;
  let sumCuti = 0;
  let sumCap = 0;
  let sumTk = 0;
  let sumTotalAbsent = 0;
  for (const r of filteredRecapRows) {
    sumHadir += r.hadirCount;
    sumLibur += r.liburCount;
    sumSakit += r.sakitCount;
    sumCuti += r.cutiCount;
    sumCap += r.cutiAlasanPentingCount;
    sumTk += r.tanpaKeteranganCount;
    sumTotalAbsent += r.totalAbsentCount;
  }
  const overallDenom = sumHadir + sumTotalAbsent;
  const overallPct =
    overallDenom > 0 ? `${Math.round((sumHadir / overallDenom) * 1000) / 10}%` : '-';

  return renderPdfBuffer(
    {
      size: 'A4',
      layout: 'landscape',
      margins: { top: 28, bottom: 36, left: 30, right: 30 },
      info: {
        Title: pdfSafeText(`Rekap Kehadiran Pegawai - ${periodLabel}`),
        Author: 'Instalasi Farmasi RSUD Bayu Asih',
      },
    },
    (doc) => {
      const left = doc.page.margins.left;
      const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const maxY = doc.page.height - doc.page.margins.bottom - 8;

      const drawInstitutionalHeader = (subtitle: string): number => {
        let y = 26;
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor('#334155')
          .text('PEMERINTAH KABUPATEN PURWAKARTA', left, y, {
            width: contentWidth,
            align: 'center',
          });
        y += 14;

        doc.rect(left, y, contentWidth, 22).fill('#1E3A8A');
        doc
          .font('Helvetica-Bold')
          .fontSize(12)
          .fillColor('#FFFFFF')
          .text('RSUD BAYU ASIH — INSTALASI FARMASI', left, y + 5, {
            width: contentWidth,
            align: 'center',
          });
        y += 22;

        doc.rect(left, y, contentWidth, 18).fill('#EFF6FF');
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor('#1E3A8A')
          .text(pdfSafeText(subtitle), left, y + 4.5, {
            width: contentWidth,
            align: 'center',
          });
        y += 22;
        return y;
      };

      const drawTableHeaderRow = (
        y: number,
        cols: Array<{ label: string; width: number; align?: 'left' | 'center' | 'right' }>,
        rowHeight = 24
      ): number => {
        doc.rect(left, y, contentWidth, rowHeight).fill('#1D4ED8');
        let x = left;
        for (const col of cols) {
          doc
            .save()
            .strokeColor('#1E40AF')
            .lineWidth(0.5)
            .rect(x, y, col.width, rowHeight)
            .stroke()
            .restore();
          const textH = doc
            .font('Helvetica-Bold')
            .fontSize(7.5)
            .heightOfString(pdfSafeText(col.label), { width: col.width - 4 });
          const textY = y + Math.max(3, (rowHeight - textH) / 2);
          doc
            .font('Helvetica-Bold')
            .fontSize(7.5)
            .fillColor('#FFFFFF')
            .text(pdfSafeText(col.label), x + 2, textY, {
              width: col.width - 4,
              align: col.align || 'center',
            });
          x += col.width;
        }
        return y + rowHeight;
      };

      // --- PAGE 1: Header + KPIs + Rekap Per Nama Pegawai ---
      let curY = drawInstitutionalHeader(
        `REKAPITULASI KEHADIRAN & KETIDAKHADIRAN PER NAMA PEGAWAI (${periodLabel.toUpperCase()})`
      );

      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#475569')
        .text(
          pdfSafeText(
            `Periode: ${periodLabel}   |   Hari Terdata: ${recap.recordedDates.length} hari   |   Master Data: ${recap.masterCount} pegawai (${recap.monFriCount} jadwal Senin–Jumat)${
              searchQuery ? `   |   Filter: "${searchQuery}"` : ''
            }`
          ),
          left,
          curY,
          { width: contentWidth, align: 'center' }
        );
      curY += 13;

      doc
        .rect(left, curY, contentWidth, 16)
        .fillAndStroke('#ECFDF5', '#A7F3D0');
      doc
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor('#065F46')
        .text(
          pdfSafeText(
            'Ketentuan: Pegawai tidak tercantum absen pada hari kerja dihitung HADIR; jadwal Senin–Jumat otomatis LIBUR Sab/Min; Cuti Melahirkan dihitung HADIR & ditandai khusus.'
          ),
          left + 6,
          curY + 4.5,
          { width: contentWidth - 12, align: 'center' }
        );
      curY += 22;

      // KPI Strip (6 cards across 781.89pt)
      const kpis = [
        { label: 'Hari Terdata', val: String(recap.recordedDates.length), bg: '#F8FAFC', bd: '#CBD5E1', fg: '#0F172A' },
        { label: 'Total Hadir (Org-Hr)', val: String(sumHadir), bg: '#ECFDF5', bd: '#A7F3D0', fg: '#065F46' },
        { label: 'Sakit (Hari)', val: String(sumSakit), bg: '#FFFBEB', bd: '#FDE68A', fg: '#B45309' },
        { label: 'Cuti (Hari)', val: String(sumCuti), bg: '#F0F9FF', bd: '#BAE6FD', fg: '#0369A1' },
        { label: 'CAP (Hari)', val: String(sumCap), bg: '#F5F3FF', bd: '#DDD6FE', fg: '#6D28D9' },
        { label: 'Tanpa Ket. / % Hadir', val: `${sumTk} / ${overallPct}`, bg: '#FFF1F2', bd: '#FECDD3', fg: '#BE123C' },
      ];
      const gap = 6;
      const cardW = (contentWidth - gap * (kpis.length - 1)) / kpis.length;
      kpis.forEach((k, i) => {
        const cx = left + i * (cardW + gap);
        doc.roundedRect(cx, curY, cardW, 34, 4).fillAndStroke(k.bg, k.bd);
        doc
          .font('Helvetica')
          .fontSize(7)
          .fillColor('#64748B')
          .text(pdfSafeText(k.label), cx + 6, curY + 5, { width: cardW - 12 });
        doc
          .font('Helvetica-Bold')
          .fontSize(12)
          .fillColor(k.fg)
          .text(pdfSafeText(k.val), cx + 6, curY + 15, { width: cardW - 12 });
      });
      curY += 42;

      const scaleW = contentWidth / 780;
      const recapCols: Array<{ label: string; width: number; align?: 'left' | 'center' | 'right' }> = [
        { label: 'No', width: 24 * scaleW, align: 'center' },
        { label: 'Nama Pegawai', width: 162 * scaleW, align: 'left' },
        { label: 'Hari Kerja', width: 66 * scaleW, align: 'center' },
        { label: 'Hadir', width: 42 * scaleW, align: 'center' },
        { label: 'Libur', width: 40 * scaleW, align: 'center' },
        { label: 'Sakit', width: 36 * scaleW, align: 'center' },
        { label: 'Cuti', width: 36 * scaleW, align: 'center' },
        { label: 'CAP', width: 36 * scaleW, align: 'center' },
        { label: 'TK', width: 34 * scaleW, align: 'center' },
        { label: 'Total Absen', width: 44 * scaleW, align: 'center' },
        { label: '% Hadir', width: 48 * scaleW, align: 'center' },
        { label: 'Keterangan / Tanggal Tidak Hadir', width: 212 * scaleW, align: 'left' },
      ];

      curY = drawTableHeaderRow(curY, recapCols, 24);

      const drawRecapRow = (
        cells: Array<{ text: string; color?: string; bold?: boolean; bg?: string }>,
        y: number,
        minHeight = 18
      ): number => {
        let neededH = minHeight;
        cells.forEach((cell, idx) => {
          const col = recapCols[idx];
          doc.font(cell.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.5);
          const h = doc.heightOfString(pdfSafeText(cell.text), { width: col.width - 6 });
          if (h + 7 > neededH) neededH = h + 7;
        });
        if (y + neededH > maxY) {
          doc.addPage();
          y = drawInstitutionalHeader(
            `REKAPITULASI KEHADIRAN PER NAMA PEGAWAI (${periodLabel.toUpperCase()}) - LANJUTAN`
          );
          y = drawTableHeaderRow(y, recapCols, 24);
        }
        let x = left;
        cells.forEach((cell, idx) => {
          const col = recapCols[idx];
          doc
            .save()
            .rect(x, y, col.width, neededH)
            .fillAndStroke(cell.bg || '#FFFFFF', '#CBD5E1')
            .restore();
          doc.font(cell.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.5);
          const textH = doc.heightOfString(pdfSafeText(cell.text), { width: col.width - 6 });
          const textY = y + Math.max(3, (neededH - textH) / 2);
          doc
            .fillColor(cell.color || '#0F172A')
            .text(pdfSafeText(cell.text), x + 3, textY, {
              width: col.width - 6,
              align: col.align || 'center',
            });
          x += col.width;
        });
        return y + neededH;
      };

      filteredRecapRows.forEach((item, idx) => {
        const cmNote =
          item.cutiMelahirkanCount > 0
            ? `Cuti Melahirkan (${item.maternityRanges.join(', ')}: ${item.cutiMelahirkanCount} hr · Dihitung Hadir)`
            : '';
        const absentText =
          item.details.length > 0
            ? item.details.map((d) => `${formatDateIdShort(d.tanggal)} (${d.alasan})`).join('; ')
            : '';
        const detailText =
          cmNote && absentText
            ? `${cmNote}; ${absentText}`
            : cmNote ||
              absentText ||
              (recap.recordedDates.length > 0
                ? item.hadirCount === 0 && item.liburCount > 0
                  ? 'Libur Akhir Pekan'
                  : 'Hadir Penuh'
                : '-');
        const rowBg =
          item.cutiMelahirkanCount > 0
            ? '#F0FDFA'
            : item.totalAbsentCount > 0
            ? '#FFFBEB'
            : item.workSchedule === 'MON_FRI'
            ? '#F0F9FF'
            : idx % 2 === 1
            ? '#F8FAFC'
            : '#FFFFFF';

        curY = drawRecapRow(
          [
            { text: String(idx + 1), bg: rowBg },
            { text: item.name, bold: true, bg: rowBg },
            {
              text: item.workSchedule === 'MON_FRI' ? 'Senin–Jumat' : 'Senin–Minggu',
              color: item.workSchedule === 'MON_FRI' ? '#0369A1' : '#334155',
              bold: item.workSchedule === 'MON_FRI',
              bg: rowBg,
            },
            {
              text: String(item.hadirCount),
              color: item.hadirCount > 0 ? '#065F46' : '#64748B',
              bold: true,
              bg: rowBg,
            },
            { text: String(item.liburCount), color: '#475569', bg: rowBg },
            {
              text: String(item.sakitCount),
              color: item.sakitCount > 0 ? '#B45309' : '#64748B',
              bold: item.sakitCount > 0,
              bg: rowBg,
            },
            {
              text: String(item.cutiCount),
              color: item.cutiCount > 0 ? '#0369A1' : '#64748B',
              bold: item.cutiCount > 0,
              bg: rowBg,
            },
            {
              text: String(item.cutiAlasanPentingCount),
              color: item.cutiAlasanPentingCount > 0 ? '#6D28D9' : '#64748B',
              bold: item.cutiAlasanPentingCount > 0,
              bg: rowBg,
            },
            {
              text: String(item.tanpaKeteranganCount),
              color: item.tanpaKeteranganCount > 0 ? '#BE123C' : '#64748B',
              bold: item.tanpaKeteranganCount > 0,
              bg: rowBg,
            },
            {
              text: String(item.totalAbsentCount),
              color: item.totalAbsentCount > 0 ? '#991B1B' : '#475569',
              bold: item.totalAbsentCount > 0,
              bg: rowBg,
            },
            { text: item.attendancePercent !== null ? `${item.attendancePercent}%` : '-', bold: true, bg: rowBg },
            {
              text: detailText,
              color: item.cutiMelahirkanCount > 0 ? '#115E59' : '#334155',
              bg: rowBg,
            },
          ],
          curY
        );
      });

      // Total row for Recap
      curY = drawRecapRow(
        [
          { text: '', bg: '#EFF6FF', bold: true },
          { text: `TOTAL (${filteredRecapRows.length} PEGAWAI)`, color: '#1E3A8A', bold: true, bg: '#EFF6FF' },
          { text: '-', color: '#1E3A8A', bold: true, bg: '#EFF6FF' },
          { text: String(sumHadir), color: '#1E3A8A', bold: true, bg: '#EFF6FF' },
          { text: String(sumLibur), color: '#1E3A8A', bold: true, bg: '#EFF6FF' },
          { text: String(sumSakit), color: '#1E3A8A', bold: true, bg: '#EFF6FF' },
          { text: String(sumCuti), color: '#1E3A8A', bold: true, bg: '#EFF6FF' },
          { text: String(sumCap), color: '#1E3A8A', bold: true, bg: '#EFF6FF' },
          { text: String(sumTk), color: '#1E3A8A', bold: true, bg: '#EFF6FF' },
          { text: String(sumTotalAbsent), color: '#1E3A8A', bold: true, bg: '#EFF6FF' },
          { text: overallPct, color: '#1E3A8A', bold: true, bg: '#EFF6FF' },
          {
            text: `${recap.recordedDates.length} hari terdata pada periode ${periodLabel}`,
            color: '#1E3A8A',
            bold: true,
            bg: '#EFF6FF',
          },
        ],
        curY,
        21
      );

      // --- SECTION 2 (Annual Jan-Des Matrix for Multi-Month / Full-Year) ---
      if (!monthYm) {
        const targetYear =
          yearStr ||
          recap.recordedDates[recap.recordedDates.length - 1]?.slice(0, 4) ||
          String(new Date().getFullYear());
        const monthNamesShort = [
          'Jan',
          'Feb',
          'Mar',
          'Apr',
          'Mei',
          'Jun',
          'Jul',
          'Agu',
          'Sep',
          'Okt',
          'Nov',
          'Des',
        ];
        const datesByMonth = Array.from({ length: 12 }, (_, mIdx) => {
          const ymPrefix = `${targetYear}-${String(mIdx + 1).padStart(2, '0')}`;
          return recap.recordedDates.filter((dt) => dt.startsWith(ymPrefix));
        });
        const recordedMonthsCount = datesByMonth.filter((d) => d.length > 0).length;

        doc.addPage();
        let ay = drawInstitutionalHeader(
          `REKAPITULASI BULANAN JANUARI – DESEMBER ${targetYear}`
        );
        doc
          .font('Helvetica')
          .fontSize(7.5)
          .fillColor('#065F46')
          .text(
            pdfSafeText(
              `Total Hari Terdata ${targetYear}: ${datesByMonth.reduce((s, a) => s + a.length, 0)} hari (${recordedMonthsCount}/12 bulan terisi) | Angka kolom Jan–Des = hari tidak hadir; warna toska = Cuti Melahirkan (Dihitung Hadir).`
            ),
            left,
            ay,
            { width: contentWidth, align: 'center' }
          );
        ay += 14;

        const annualCols: Array<{ label: string; width: number; align?: 'left' | 'center' | 'right' }> = [
          { label: 'No', width: 22 * scaleW, align: 'center' },
          { label: 'Nama Pegawai', width: 144 * scaleW, align: 'left' },
          ...monthNamesShort.map((mName, mIdx) => ({
            label: `${mName}\n(${datesByMonth[mIdx].length})`,
            width: 28 * scaleW,
            align: 'center' as const,
          })),
          { label: 'Hadir', width: 36 * scaleW, align: 'center' },
          { label: 'S', width: 24 * scaleW, align: 'center' },
          { label: 'C', width: 24 * scaleW, align: 'center' },
          { label: 'CAP', width: 26 * scaleW, align: 'center' },
          { label: 'TK', width: 24 * scaleW, align: 'center' },
          { label: 'Absen', width: 28 * scaleW, align: 'center' },
          { label: '%', width: 36 * scaleW, align: 'center' },
          { label: 'Ket. CM', width: 80 * scaleW, align: 'left' },
        ];

        ay = drawTableHeaderRow(ay, annualCols, 24);
        const monthAbsentSums = Array.from({ length: 12 }, () => 0);
        let sumCmTotal = 0;

        filteredRecapRows.forEach((item, idx) => {
          sumCmTotal += item.cutiMelahirkanCount;
          const monthCmCounts = Array.from({ length: 12 }, () => 0);
          const monthlyAbsentCells = datesByMonth.map((mDates, mIdx) => {
            if (mDates.length === 0) return '-';
            let absentInMonth = 0;
            let cmInMonth = 0;
            for (const dt of mDates) {
              const st = item.dailyStatuses[dt];
              if (st === 'CUTI MELAHIRKAN') cmInMonth += 1;
              else if (
                st === 'SAKIT' ||
                st === 'CUTI' ||
                st === 'CUTI ALASAN PENTING' ||
                st === 'TANPA KETERANGAN'
              ) {
                absentInMonth += 1;
              }
            }
            monthCmCounts[mIdx] = cmInMonth;
            monthAbsentSums[mIdx] += absentInMonth;
            return absentInMonth;
          });

          const annualNote =
            item.cutiMelahirkanCount > 0
              ? `CM: ${item.cutiMelahirkanCount} hr (Hadir)`
              : '-';

          const baseBg =
            item.totalAbsentCount > 0
              ? '#FFFBEB'
              : item.workSchedule === 'MON_FRI'
              ? '#F0F9FF'
              : idx % 2 === 1
              ? '#F8FAFC'
              : '#FFFFFF';

          const rowCells: Array<{ text: string; color?: string; bold?: boolean; bg?: string }> = [
            { text: String(idx + 1), bg: baseBg },
            { text: item.name, bold: true, bg: baseBg },
            ...monthlyAbsentCells.map((mv, mIdx) => {
              const hasAbs = typeof mv === 'number' && mv > 0;
              const hasCm = monthCmCounts[mIdx] > 0;
              const bg = hasAbs
                ? mv >= 5
                  ? '#FFE4E6'
                  : '#FEF3C7'
                : hasCm
                ? '#CCFBF1'
                : baseBg;
              const color = hasAbs
                ? mv >= 5
                  ? '#9F1239'
                  : '#92400E'
                : hasCm
                ? '#115E59'
                : mv === '-'
                ? '#94A3B8'
                : '#0F172A';
              return { text: String(mv), color, bold: hasAbs || hasCm, bg };
            }),
            { text: String(item.hadirCount), color: '#065F46', bold: true, bg: baseBg },
            { text: String(item.sakitCount), color: item.sakitCount > 0 ? '#B45309' : '#64748B', bg: baseBg },
            { text: String(item.cutiCount), color: item.cutiCount > 0 ? '#0369A1' : '#64748B', bg: baseBg },
            { text: String(item.cutiAlasanPentingCount), color: item.cutiAlasanPentingCount > 0 ? '#6D28D9' : '#64748B', bg: baseBg },
            { text: String(item.tanpaKeteranganCount), color: item.tanpaKeteranganCount > 0 ? '#BE123C' : '#64748B', bg: baseBg },
            { text: String(item.totalAbsentCount), color: item.totalAbsentCount > 0 ? '#991B1B' : '#475569', bold: item.totalAbsentCount > 0, bg: baseBg },
            { text: item.attendancePercent !== null ? `${item.attendancePercent}%` : '-', bold: true, bg: baseBg },
            {
              text: annualNote,
              color: item.cutiMelahirkanCount > 0 ? '#115E59' : '#64748B',
              bold: item.cutiMelahirkanCount > 0,
              bg: item.cutiMelahirkanCount > 0 ? '#CCFBF1' : baseBg,
            },
          ];

          let neededH = 16;
          rowCells.forEach((cell, cIdx) => {
            doc.font(cell.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(7);
            const h = doc.heightOfString(pdfSafeText(cell.text), {
              width: annualCols[cIdx].width - 4,
            });
            if (h + 6 > neededH) neededH = h + 6;
          });
          if (ay + neededH > maxY) {
            doc.addPage();
            ay = drawInstitutionalHeader(
              `REKAPITULASI BULANAN JANUARI – DESEMBER ${targetYear} - LANJUTAN`
            );
            ay = drawTableHeaderRow(ay, annualCols, 24);
          }
          let x = left;
          rowCells.forEach((cell, cIdx) => {
            const col = annualCols[cIdx];
            doc
              .save()
              .rect(x, ay, col.width, neededH)
              .fillAndStroke(cell.bg || '#FFFFFF', '#CBD5E1')
              .restore();
            doc.font(cell.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(7);
            const textH = doc.heightOfString(pdfSafeText(cell.text), { width: col.width - 4 });
            const textY = ay + Math.max(2.5, (neededH - textH) / 2);
            doc
              .fillColor(cell.color || '#0F172A')
              .text(pdfSafeText(cell.text), x + 2, textY, {
                width: col.width - 4,
                align: col.align || 'center',
              });
            x += col.width;
          });
          ay += neededH;
        });

        // Annual totals row
        if (ay + 20 > maxY) {
          doc.addPage();
          ay = drawInstitutionalHeader(
            `REKAPITULASI BULANAN JANUARI – DESEMBER ${targetYear} - TOTAL`
          );
          ay = drawTableHeaderRow(ay, annualCols, 24);
        }
        const totalAnnualCells = [
          '',
          `TOTAL (${filteredRecapRows.length} PEGAWAI)`,
          ...datesByMonth.map((mDates, mIdx) =>
            mDates.length === 0 ? '-' : String(monthAbsentSums[mIdx])
          ),
          String(sumHadir),
          String(sumSakit),
          String(sumCuti),
          String(sumCap),
          String(sumTk),
          String(sumTotalAbsent),
          overallPct,
          sumCmTotal > 0 ? `CM: ${sumCmTotal} hr` : '-',
        ];
        let ax = left;
        totalAnnualCells.forEach((val, cIdx) => {
          const col = annualCols[cIdx];
          doc
            .save()
            .rect(ax, ay, col.width, 19)
            .fillAndStroke('#EFF6FF', '#93C5FD')
            .restore();
          doc
            .font('Helvetica-Bold')
            .fontSize(7)
            .fillColor('#1E3A8A')
            .text(pdfSafeText(val), ax + 2, ay + 5.5, {
              width: col.width - 4,
              align: col.align || 'center',
            });
          ax += col.width;
        });
      }

      // --- SECTION 3: Peringkat Terbanyak (Sakit, Cuti, CAP) ---
      const buildRankingList = (
        reason: 'SAKIT' | 'CUTI' | 'CUTI ALASAN PENTING',
        getCount: (r: EmployeeAttendanceRecapRow) => number
      ) => {
        const sorted = filteredRecapRows
          .filter((r) => getCount(r) > 0)
          .sort(
            (a, b) =>
              getCount(b) - getCount(a) ||
              b.totalAbsentCount - a.totalAbsentCount ||
              a.name.localeCompare(b.name, 'id')
          );
        let prev = -1;
        let rank = 0;
        return sorted.map((r, idx) => {
          const cnt = getCount(r);
          if (cnt !== prev) {
            rank = idx + 1;
            prev = cnt;
          }
          const dates = r.details
            .filter((d) => d.alasan === reason)
            .map((d) => formatDateIdShort(d.tanggal))
            .join(', ');
          return {
            rank,
            name: r.name,
            count: cnt,
            hadir: r.hadirCount,
            totalAbsent: r.totalAbsentCount,
            dates,
          };
        });
      };

      const rankingSections = [
        {
          title: '1. PERINGKAT TERBANYAK SAKIT',
          badgeBg: '#FFFBEB',
          badgeFg: '#B45309',
          items: buildRankingList('SAKIT', (r) => r.sakitCount),
        },
        {
          title: '2. PERINGKAT TERBANYAK CUTI (TIDAK TERMASUK CUTI MELAHIRKAN)',
          badgeBg: '#F0F9FF',
          badgeFg: '#0369A1',
          items: buildRankingList('CUTI', (r) => r.cutiCount),
        },
        {
          title: '3. PERINGKAT TERBANYAK CUTI ALASAN PENTING (CAP)',
          badgeBg: '#F5F3FF',
          badgeFg: '#6D28D9',
          items: buildRankingList('CUTI ALASAN PENTING', (r) => r.cutiAlasanPentingCount),
        },
      ];

      doc.addPage();
      let ry = drawInstitutionalHeader(
        `PERINGKAT TERBANYAK SAKIT, CUTI & CAP (${periodLabel.toUpperCase()})`
      );
      const rankCols: Array<{ label: string; width: number; align?: 'left' | 'center' | 'right' }> = [
        { label: 'Peringkat', width: 52 * scaleW, align: 'center' },
        { label: 'Nama Pegawai', width: 196 * scaleW, align: 'left' },
        { label: 'Jumlah (Hari)', width: 68 * scaleW, align: 'center' },
        { label: 'Total Absen', width: 64 * scaleW, align: 'center' },
        { label: 'Hadir', width: 54 * scaleW, align: 'center' },
        { label: 'Daftar Tanggal', width: 346 * scaleW, align: 'left' },
      ];

      for (const sec of rankingSections) {
        if (ry + 56 > maxY) {
          doc.addPage();
          ry = drawInstitutionalHeader(
            `PERINGKAT TERBANYAK SAKIT, CUTI & CAP (${periodLabel.toUpperCase()}) - LANJUTAN`
          );
        }
        doc
          .rect(left, ry, contentWidth, 18)
          .fillAndStroke(sec.badgeBg, '#CBD5E1');
        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor(sec.badgeFg)
          .text(
            pdfSafeText(`${sec.title} (${sec.items.length} pegawai)`),
            left + 8,
            ry + 5,
            { width: contentWidth - 16 }
          );
        ry += 20;

        if (sec.items.length === 0) {
          doc
            .rect(left, ry, contentWidth, 20)
            .fillAndStroke('#F8FAFC', '#CBD5E1');
          doc
            .font('Helvetica-Oblique')
            .fontSize(8)
            .fillColor('#64748B')
            .text('Tidak ada pegawai pada kategori ini.', left + 8, ry + 6, {
              width: contentWidth - 16,
            });
          ry += 28;
          continue;
        }

        ry = drawTableHeaderRow(ry, rankCols, 20);
        sec.items.forEach((item, idx) => {
          const rowVals = [
            `#${item.rank}`,
            item.name,
            `${item.count} hari`,
            `${item.totalAbsent} hr`,
            `${item.hadir} hr`,
            item.dates || '-',
          ];
          let neededH = 17;
          rowVals.forEach((val, cIdx) => {
            doc.font(cIdx === 1 || cIdx === 2 ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.5);
            const h = doc.heightOfString(pdfSafeText(val), { width: rankCols[cIdx].width - 6 });
            if (h + 6 > neededH) neededH = h + 6;
          });
          if (ry + neededH > maxY) {
            doc.addPage();
            ry = drawInstitutionalHeader(
              `${sec.title} (${periodLabel.toUpperCase()}) - LANJUTAN`
            );
            ry = drawTableHeaderRow(ry, rankCols, 20);
          }
          const bg = item.rank === 1 ? sec.badgeBg : idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
          let x = left;
          rowVals.forEach((val, cIdx) => {
            const col = rankCols[cIdx];
            doc
              .save()
              .rect(x, ry, col.width, neededH)
              .fillAndStroke(bg, '#CBD5E1')
              .restore();
            const isBold = cIdx <= 2;
            doc.font(isBold ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.5);
            const textH = doc.heightOfString(pdfSafeText(val), { width: col.width - 6 });
            const textY = ry + Math.max(3, (neededH - textH) / 2);
            doc
              .fillColor(cIdx === 2 ? sec.badgeFg : '#0F172A')
              .text(pdfSafeText(val), x + 3, textY, {
                width: col.width - 6,
                align: col.align || 'center',
              });
            x += col.width;
          });
          ry += neededH;
        });
        ry += 12;
      }

      // --- SECTION 4: Data Harian Pertanggal + Signature ---
      doc.addPage();
      let dy = drawInstitutionalHeader(
        `DATA KEHADIRAN & KETIDAKHADIRAN PERTANGGAL (${periodLabel.toUpperCase()})`
      );
      const dailyCols: Array<{ label: string; width: number; align?: 'left' | 'center' | 'right' }> = [
        { label: 'No', width: 26 * scaleW, align: 'center' },
        { label: 'Tanggal & Hari', width: 112 * scaleW, align: 'left' },
        { label: 'Hadir / Wajib', width: 78 * scaleW, align: 'center' },
        { label: 'S / C / CAP / TK', width: 74 * scaleW, align: 'center' },
        { label: 'Pegawai Tidak Hadir & Cuti Melahirkan', width: 390 * scaleW, align: 'left' },
        { label: 'Diinput Admin', width: 100 * scaleW, align: 'left' },
      ];
      dy = drawTableHeaderRow(dy, dailyCols, 22);

      let grandSakit = 0;
      let grandCuti = 0;
      let grandCap = 0;
      let grandTk = 0;
      let grandHadirDaily = 0;

      if (dailyReports.length === 0) {
        doc
          .rect(left, dy, contentWidth, 24)
          .fillAndStroke('#F8FAFC', '#CBD5E1');
        doc
          .font('Helvetica-Oblique')
          .fontSize(8.5)
          .fillColor('#64748B')
          .text('Belum ada catatan harian pada periode dan filter ini.', left + 8, dy + 7, {
            width: contentWidth - 16,
            align: 'center',
          });
        dy += 32;
      } else {
        dailyReports.forEach((rep, idx) => {
          const slots = extractAbsenceSlotsArray(rep).filter((s) => Boolean(s.nama.trim()));
          let countSakit = 0;
          let countCuti = 0;
          let countCap = 0;
          let countTk = 0;
          const absentNamesOnRow = new Set<string>();
          for (const s of slots) {
            if (s.alasan !== 'CUTI MELAHIRKAN') {
              absentNamesOnRow.add(s.nama.trim().toLowerCase());
            }
            if (s.alasan === 'SAKIT') countSakit += 1;
            else if (s.alasan === 'CUTI') countCuti += 1;
            else if (s.alasan === 'CUTI ALASAN PENTING') countCap += 1;
            else if (s.alasan === 'TANPA KETERANGAN') countTk += 1;
          }

          const maternityToday = getMaternityLeavesForDateServer(rep.tanggal);
          const slotKeySet = new Set(slots.map((s) => s.nama.trim().toLowerCase()));
          const extraMaternity = maternityToday.filter(
            (p) => !slotKeySet.has(p.employeeName.trim().toLowerCase())
          );

          const weekend = isWeekendYmd(rep.tanggal);
          const dayName = getDayNameId(rep.tanggal);
          const scheduledMasters = masterEmployees.filter(
            (m) => !(weekend && resolveWorkSchedule(m.workSchedule, m.name) === 'MON_FRI')
          );
          const scheduledCount = scheduledMasters.length;
          const liburOnDate = Math.max(0, recap.masterCount - scheduledCount);
          const masterAbsentCount = scheduledMasters.filter((m) =>
            absentNamesOnRow.has(m.name.trim().toLowerCase())
          ).length;
          const hadirOnDate = Math.max(0, scheduledCount - masterAbsentCount);

          grandHadirDaily += hadirOnDate;
          grandSakit += countSakit;
          grandCuti += countCuti;
          grandCap += countCap;
          grandTk += countTk;

          const slotTextList = slots.map((s) =>
            s.alasan === 'CUTI MELAHIRKAN'
              ? `${s.code} ${s.nama} (CUTI MELAHIRKAN · Hadir)`
              : `${s.code} ${s.nama} (${s.alasan})`
          );
          if (extraMaternity.length > 0) {
            slotTextList.push(
              `Cuti Melahirkan (Hadir): ${extraMaternity.map((p) => p.employeeName).join(', ')}`
            );
          }
          const detailCell =
            slotTextList.length > 0 ? slotTextList.join(' | ') : 'Semua Pegawai Hadir (Nihil)';

          const rowVals = [
            String(idx + 1),
            dayName
              ? `${dayName}, ${formatDateIdShort(rep.tanggal)}`
              : formatDateIdShort(rep.tanggal),
            liburOnDate > 0
              ? `${hadirOnDate}/${scheduledCount} (${liburOnDate} libur)`
              : `${hadirOnDate}/${scheduledCount}`,
            `${countSakit} / ${countCuti} / ${countCap} / ${countTk}`,
            detailCell,
            rep.createdByName,
          ];

          let neededH = 18;
          rowVals.forEach((val, cIdx) => {
            doc.font(cIdx === 1 || cIdx === 2 ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.5);
            const h = doc.heightOfString(pdfSafeText(val), { width: dailyCols[cIdx].width - 6 });
            if (h + 6 > neededH) neededH = h + 6;
          });
          if (dy + neededH > maxY) {
            doc.addPage();
            dy = drawInstitutionalHeader(
              `DATA KEHADIRAN PERTANGGAL (${periodLabel.toUpperCase()}) - LANJUTAN`
            );
            dy = drawTableHeaderRow(dy, dailyCols, 22);
          }

          const bg = weekend ? '#F0F9FF' : idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
          let x = left;
          rowVals.forEach((val, cIdx) => {
            const col = dailyCols[cIdx];
            doc
              .save()
              .rect(x, dy, col.width, neededH)
              .fillAndStroke(bg, '#CBD5E1')
              .restore();
            doc.font(cIdx === 1 || cIdx === 2 ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.5);
            const textH = doc.heightOfString(pdfSafeText(val), { width: col.width - 6 });
            const textY = dy + Math.max(3, (neededH - textH) / 2);
            doc
              .fillColor(cIdx === 2 ? '#065F46' : '#0F172A')
              .text(pdfSafeText(val), x + 3, textY, {
                width: col.width - 6,
                align: col.align || 'center',
              });
            x += col.width;
          });
          dy += neededH;
        });

        // Daily totals bar
        if (dy + 22 > maxY) {
          doc.addPage();
          dy = drawInstitutionalHeader(
            `DATA KEHADIRAN PERTANGGAL (${periodLabel.toUpperCase()}) - RINGKASAN`
          );
        }
        const totalDailyVals = [
          '',
          `TOTAL (${dailyReports.length} HARI)`,
          String(grandHadirDaily),
          `${grandSakit} / ${grandCuti} / ${grandCap} / ${grandTk}`,
          `Total Absen: ${grandSakit + grandCuti + grandCap + grandTk} | Total Hadir Orang-Hari: ${grandHadirDaily}`,
          '-',
        ];
        let dx = left;
        totalDailyVals.forEach((val, cIdx) => {
          const col = dailyCols[cIdx];
          doc
            .save()
            .rect(dx, dy, col.width, 20)
            .fillAndStroke('#EFF6FF', '#93C5FD')
            .restore();
          doc
            .font('Helvetica-Bold')
            .fontSize(7.5)
            .fillColor('#1E3A8A')
            .text(pdfSafeText(val), dx + 3, dy + 6, {
              width: col.width - 6,
              align: col.align || 'center',
            });
          dx += col.width;
        });
        dy += 28;
      }

      // Signature block
      if (dy + 95 > maxY) {
        doc.addPage();
        dy = drawInstitutionalHeader(
          `PENGESAHAN REKAPITULASI (${periodLabel.toUpperCase()})`
        );
      }
      const sigLeftX = left + 40;
      const sigRightX = left + contentWidth - 260;
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#0F172A')
        .text(
          pdfSafeText(`Purwakarta, ${formatDateIdShort(new Date().toISOString().slice(0, 10))}`),
          sigRightX,
          dy,
          { width: 220, align: 'center' }
        );
      dy += 14;
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('Mengetahui,\nKepala Instalasi Farmasi RSUD Bayu Asih', sigLeftX, dy, {
          width: 240,
          align: 'center',
        })
        .text('Admin Pengelola Kepegawaian', sigRightX, dy, {
          width: 220,
          align: 'center',
        });
      dy += 54;
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .text('( .............................................. )', sigLeftX, dy, {
          width: 240,
          align: 'center',
        })
        .text('( .............................................. )', sigRightX, dy, {
          width: 220,
          align: 'center',
        });
    }
  );
}

async function buildAbsenceRankingPdfBuffer(params: {
  periodReports: EmployeeAbsenceReportRecord[];
  masterEmployees: MasterEmployeeRecord[];
  monthYm?: string;
  yearStr?: string;
  searchQuery?: string;
  limitMode?: 'top10' | 'all';
}): Promise<Buffer> {
  const {
    periodReports,
    masterEmployees,
    monthYm = '',
    yearStr = '',
    searchQuery = '',
    limitMode = 'top10',
  } = params;

  const periodLabel = monthYm
    ? formatMonthYearId(monthYm)
    : yearStr
    ? `Januari – Desember ${yearStr}`
    : 'Semua Bulan';

  const recap = computeAttendanceRecap(periodReports, masterEmployees);
  const totalSakitAll = recap.rows.reduce((s, r) => s + r.sakitCount, 0);
  const totalCutiAll = recap.rows.reduce((s, r) => s + r.cutiCount, 0);
  const totalCapAll = recap.rows.reduce((s, r) => s + r.cutiAlasanPentingCount, 0);

  const buildRankingList = (
    reason: 'SAKIT' | 'CUTI' | 'CUTI ALASAN PENTING',
    getCount: (r: EmployeeAttendanceRecapRow) => number
  ) => {
    const sorted = recap.rows
      .filter(
        (r) =>
          getCount(r) > 0 &&
          (!searchQuery || r.name.toLowerCase().includes(searchQuery))
      )
      .sort(
        (a, b) =>
          getCount(b) - getCount(a) ||
          b.totalAbsentCount - a.totalAbsentCount ||
          a.name.localeCompare(b.name, 'id')
      );

    let prev = -1;
    let rank = 0;
    const ranked = sorted.map((r, idx) => {
      const cnt = getCount(r);
      if (cnt !== prev) {
        rank = idx + 1;
        prev = cnt;
      }
      const dates = r.details
        .filter((d) => d.alasan === reason)
        .sort((a, b) => a.tanggal.localeCompare(b.tanggal))
        .map((d) => formatDateIdShort(d.tanggal))
        .join(', ');
      return {
        rank,
        name: r.name,
        count: cnt,
        hadir: r.hadirCount,
        totalAbsent: r.totalAbsentCount,
        dates,
      };
    });

    const visible = limitMode === 'top10' ? ranked.slice(0, 10) : ranked;
    const leaders = ranked.length > 0 ? ranked.filter((x) => x.count === ranked[0].count) : [];
    return { totalEmployees: ranked.length, visible, leaders };
  };

  const sakitData = buildRankingList('SAKIT', (r) => r.sakitCount);
  const cutiData = buildRankingList('CUTI', (r) => r.cutiCount);
  const capData = buildRankingList('CUTI ALASAN PENTING', (r) => r.cutiAlasanPentingCount);

  return renderPdfBuffer(
    {
      size: 'A4',
      layout: 'landscape',
      margins: { top: 28, bottom: 36, left: 30, right: 30 },
      info: {
        Title: pdfSafeText(`Peringkat Terbanyak Sakit, Cuti & CAP - ${periodLabel}`),
        Author: 'Instalasi Farmasi RSUD Bayu Asih',
      },
    },
    (doc) => {
      const left = doc.page.margins.left;
      const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const maxY = doc.page.height - doc.page.margins.bottom - 8;
      const scaleW = contentWidth / 780;

      const drawHeader = (subtitle: string): number => {
        let y = 26;
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor('#334155')
          .text('PEMERINTAH KABUPATEN PURWAKARTA', left, y, {
            width: contentWidth,
            align: 'center',
          });
        y += 14;

        doc.rect(left, y, contentWidth, 22).fill('#1E3A8A');
        doc
          .font('Helvetica-Bold')
          .fontSize(12)
          .fillColor('#FFFFFF')
          .text('RSUD BAYU ASIH — INSTALASI FARMASI', left, y + 5, {
            width: contentWidth,
            align: 'center',
          });
        y += 22;

        doc.rect(left, y, contentWidth, 18).fill('#EFF6FF');
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor('#1E3A8A')
          .text(pdfSafeText(subtitle), left, y + 4.5, {
            width: contentWidth,
            align: 'center',
          });
        y += 22;
        return y;
      };

      const drawRankTableHeader = (
        y: number,
        cols: Array<{ label: string; width: number; align?: 'left' | 'center' | 'right' }>
      ): number => {
        doc.rect(left, y, contentWidth, 21).fill('#1D4ED8');
        let x = left;
        for (const col of cols) {
          doc
            .save()
            .strokeColor('#1E40AF')
            .lineWidth(0.5)
            .rect(x, y, col.width, 21)
            .stroke()
            .restore();
          doc
            .font('Helvetica-Bold')
            .fontSize(7.5)
            .fillColor('#FFFFFF')
            .text(pdfSafeText(col.label), x + 3, y + 6.5, {
              width: col.width - 6,
              align: col.align || 'center',
            });
          x += col.width;
        }
        return y + 21;
      };

      let ry = drawHeader(
        `PERINGKAT TERBANYAK SAKIT, CUTI & CUTI ALASAN PENTING (${periodLabel.toUpperCase()})`
      );

      const modeLabel = limitMode === 'top10' ? 'Top 10 Terbanyak' : 'Semua Pegawai';
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#475569')
        .text(
          pdfSafeText(
            `Periode: ${periodLabel}   |   Hari Terdata: ${recap.recordedDates.length} hari   |   Tampilan: ${modeLabel}${
              searchQuery ? `   |   Filter: "${searchQuery}"` : ''
            }`
          ),
          left,
          ry,
          { width: contentWidth, align: 'center' }
        );
      ry += 15;

      // 3 Summary Leader Cards
      const summaryCards = [
        {
          title: 'TERTINGGI (#1) SAKIT',
          leaders:
            sakitData.leaders.length > 0
              ? sakitData.leaders.map((l) => l.name).join(', ')
              : 'Belum ada data',
          stat:
            sakitData.leaders.length > 0
              ? `${sakitData.leaders[0].count} hari (${sakitData.totalEmployees} org · ${totalSakitAll} hr total)`
              : `0 org · ${totalSakitAll} hr total`,
          bg: '#FFFBEB',
          bd: '#FCD34D',
          fg: '#B45309',
        },
        {
          title: 'TERTINGGI (#1) CUTI (NON-CM)',
          leaders:
            cutiData.leaders.length > 0
              ? cutiData.leaders.map((l) => l.name).join(', ')
              : 'Belum ada data',
          stat:
            cutiData.leaders.length > 0
              ? `${cutiData.leaders[0].count} hari (${cutiData.totalEmployees} org · ${totalCutiAll} hr total)`
              : `0 org · ${totalCutiAll} hr total`,
          bg: '#F0F9FF',
          bd: '#7DD3FC',
          fg: '#0369A1',
        },
        {
          title: 'TERTINGGI (#1) CAP',
          leaders:
            capData.leaders.length > 0
              ? capData.leaders.map((l) => l.name).join(', ')
              : 'Belum ada data',
          stat:
            capData.leaders.length > 0
              ? `${capData.leaders[0].count} hari (${capData.totalEmployees} org · ${totalCapAll} hr total)`
              : `0 org · ${totalCapAll} hr total`,
          bg: '#F5F3FF',
          bd: '#C4B5FD',
          fg: '#6D28D9',
        },
      ];

      const cardGap = 8;
      const cardW = (contentWidth - cardGap * 2) / 3;
      const cardH = 48;
      summaryCards.forEach((c, i) => {
        const cx = left + i * (cardW + cardGap);
        doc.roundedRect(cx, ry, cardW, cardH, 5).fillAndStroke(c.bg, c.bd);
        doc
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .fillColor(c.fg)
          .text(pdfSafeText(c.title), cx + 8, ry + 6, { width: cardW - 16 });
        doc
          .font('Helvetica-Bold')
          .fontSize(9)
          .fillColor('#0F172A')
          .text(pdfSafeText(c.leaders), cx + 8, ry + 18, {
            width: cardW - 16,
            height: 14,
            ellipsis: true,
          });
        doc
          .font('Helvetica')
          .fontSize(7.5)
          .fillColor('#475569')
          .text(pdfSafeText(c.stat), cx + 8, ry + 33, { width: cardW - 16 });
      });
      ry += cardH + 12;

      const rankCols: Array<{ label: string; width: number; align?: 'left' | 'center' | 'right' }> = [
        { label: 'Peringkat', width: 52 * scaleW, align: 'center' },
        { label: 'Nama Pegawai', width: 196 * scaleW, align: 'left' },
        { label: 'Jumlah (Hari)', width: 68 * scaleW, align: 'center' },
        { label: 'Total Absen', width: 64 * scaleW, align: 'center' },
        { label: 'Hadir', width: 54 * scaleW, align: 'center' },
        { label: 'Daftar Tanggal', width: 346 * scaleW, align: 'left' },
      ];

      const rankingSections = [
        {
          title: '1. PERINGKAT TERBANYAK SAKIT',
          subtitle: `${totalSakitAll} hari total`,
          badgeBg: '#FFFBEB',
          badgeFg: '#B45309',
          data: sakitData,
        },
        {
          title: '2. PERINGKAT TERBANYAK CUTI (TIDAK TERMASUK CUTI MELAHIRKAN)',
          subtitle: `${totalCutiAll} hari total`,
          badgeBg: '#F0F9FF',
          badgeFg: '#0369A1',
          data: cutiData,
        },
        {
          title: '3. PERINGKAT TERBANYAK CUTI ALASAN PENTING (CAP)',
          subtitle: `${totalCapAll} hari total`,
          badgeBg: '#F5F3FF',
          badgeFg: '#6D28D9',
          data: capData,
        },
      ];

      for (const sec of rankingSections) {
        if (ry + 56 > maxY) {
          doc.addPage();
          ry = drawHeader(
            `PERINGKAT TERBANYAK SAKIT, CUTI & CAP (${periodLabel.toUpperCase()}) - LANJUTAN`
          );
        }

        const shownCountText =
          limitMode === 'top10' && sec.data.totalEmployees > 10
            ? `menampilkan 10 dari ${sec.data.totalEmployees} pegawai · ${sec.subtitle}`
            : `${sec.data.totalEmployees} pegawai · ${sec.subtitle}`;

        doc.rect(left, ry, contentWidth, 19).fillAndStroke(sec.badgeBg, '#CBD5E1');
        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor(sec.badgeFg)
          .text(
            pdfSafeText(`${sec.title} (${shownCountText})`),
            left + 8,
            ry + 5.5,
            { width: contentWidth - 16 }
          );
        ry += 21;

        if (sec.data.visible.length === 0) {
          doc.rect(left, ry, contentWidth, 20).fillAndStroke('#F8FAFC', '#CBD5E1');
          doc
            .font('Helvetica-Oblique')
            .fontSize(8)
            .fillColor('#64748B')
            .text('Tidak ada pegawai pada kategori ini.', left + 8, ry + 6, {
              width: contentWidth - 16,
            });
          ry += 28;
          continue;
        }

        ry = drawRankTableHeader(ry, rankCols);
        sec.data.visible.forEach((item, idx) => {
          const rowVals = [
            `#${item.rank}`,
            item.name,
            `${item.count} hari`,
            `${item.totalAbsent} hr`,
            `${item.hadir} hr`,
            item.dates || '-',
          ];
          let neededH = 17;
          rowVals.forEach((val, cIdx) => {
            doc.font(cIdx <= 2 ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.5);
            const h = doc.heightOfString(pdfSafeText(val), { width: rankCols[cIdx].width - 6 });
            if (h + 6 > neededH) neededH = h + 6;
          });
          if (ry + neededH > maxY) {
            doc.addPage();
            ry = drawHeader(`${sec.title} (${periodLabel.toUpperCase()}) - LANJUTAN`);
            ry = drawRankTableHeader(ry, rankCols);
          }
          const bg = item.rank === 1 ? sec.badgeBg : idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
          let x = left;
          rowVals.forEach((val, cIdx) => {
            const col = rankCols[cIdx];
            doc
              .save()
              .rect(x, ry, col.width, neededH)
              .fillAndStroke(bg, '#CBD5E1')
              .restore();
            doc.font(cIdx <= 2 ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.5);
            const textH = doc.heightOfString(pdfSafeText(val), { width: col.width - 6 });
            const textY = ry + Math.max(3, (neededH - textH) / 2);
            doc
              .fillColor(cIdx === 2 ? sec.badgeFg : '#0F172A')
              .text(pdfSafeText(val), x + 3, textY, {
                width: col.width - 6,
                align: col.align || 'center',
              });
            x += col.width;
          });
          ry += neededH;
        });
        ry += 12;
      }

      // Signature block
      if (ry + 90 > maxY) {
        doc.addPage();
        ry = drawHeader(`PENGESAHAN PERINGKAT TERBANYAK (${periodLabel.toUpperCase()})`);
      }
      const sigLeftX = left + 40;
      const sigRightX = left + contentWidth - 260;
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#0F172A')
        .text(
          pdfSafeText(`Purwakarta, ${formatDateIdShort(new Date().toISOString().slice(0, 10))}`),
          sigRightX,
          ry,
          { width: 220, align: 'center' }
        );
      ry += 14;
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('Mengetahui,\nKepala Instalasi Farmasi RSUD Bayu Asih', sigLeftX, ry, {
          width: 240,
          align: 'center',
        })
        .text('Admin Pengelola Kepegawaian', sigRightX, ry, {
          width: 220,
          align: 'center',
        });
      ry += 54;
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .text('( .............................................. )', sigLeftX, ry, {
          width: 240,
          align: 'center',
        })
        .text('( .............................................. )', sigRightX, ry, {
          width: 220,
          align: 'center',
        });
    }
  );
}

async function buildSingleEmployeeAbsencePdfBuffer(
  rep: EmployeeAbsenceReportRecord,
  masterEmployees: MasterEmployeeRecord[]
): Promise<Buffer> {
  const weekend = isWeekendYmd(rep.tanggal);
  const dayName = getDayNameId(rep.tanggal);
  const slots = extractAbsenceSlotsArray(rep);
  const absentNamesOnRow = new Set(
    slots
      .filter((s) => s.alasan !== 'CUTI MELAHIRKAN')
      .map((s) => s.nama.trim().toLowerCase())
      .filter(Boolean)
  );
  const scheduledMasters = masterEmployees.filter(
    (m) => !(weekend && resolveWorkSchedule(m.workSchedule, m.name) === 'MON_FRI')
  );
  const scheduledCount = scheduledMasters.length;
  const liburCount = Math.max(0, masterEmployees.length - scheduledCount);
  const absentCount = slots.filter(
    (s) => Boolean(s.nama.trim()) && s.alasan !== 'CUTI MELAHIRKAN'
  ).length;
  const filledCount = slots.filter((s) => Boolean(s.nama.trim())).length;
  const maternityOnDate = getMaternityLeavesForDateServer(rep.tanggal);
  const masterAbsentCount = scheduledMasters.filter((m) =>
    absentNamesOnRow.has(m.name.trim().toLowerCase())
  ).length;
  const hadirCount = Math.max(0, scheduledCount - masterAbsentCount);

  return renderPdfBuffer(
    {
      size: 'A4',
      layout: 'portrait',
      margins: { top: 36, bottom: 42, left: 40, right: 40 },
      info: {
        Title: pdfSafeText(`Formulir Kehadiran Pegawai - ${rep.tanggal}`),
        Author: 'Instalasi Farmasi RSUD Bayu Asih',
      },
    },
    (doc) => {
      const left = doc.page.margins.left;
      const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      let y = 36;

      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#334155')
        .text('PEMERINTAH KABUPATEN PURWAKARTA', left, y, {
          width: contentWidth,
          align: 'center',
        });
      y += 15;

      doc.rect(left, y, contentWidth, 24).fill('#1E3A8A');
      doc
        .font('Helvetica-Bold')
        .fontSize(13)
        .fillColor('#FFFFFF')
        .text('RSUD BAYU ASIH — INSTALASI FARMASI', left, y + 6, {
          width: contentWidth,
          align: 'center',
        });
      y += 24;

      doc.rect(left, y, contentWidth, 20).fill('#EFF6FF');
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#1E3A8A')
        .text('FORMULIR DATA KEHADIRAN & KETIDAKHADIRAN PEGAWAI', left, y + 5.5, {
          width: contentWidth,
          align: 'center',
        });
      y += 30;

      // 1. Tanggal
      const dateLabel = dayName
        ? `${dayName}, ${formatDateIdShort(rep.tanggal)}`
        : formatDateIdShort(rep.tanggal);
      doc.rect(left, y, 42, 24).fillAndStroke('#F1F5F9', '#CBD5E1');
      doc.rect(left + 42, y, 160, 24).fillAndStroke('#F1F5F9', '#CBD5E1');
      doc.rect(left + 202, y, contentWidth - 202, 24).fillAndStroke('#FFFFFF', '#CBD5E1');
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#0F172A')
        .text('1.', left, y + 7, { width: 42, align: 'center' })
        .text('Tanggal', left + 48, y + 7, { width: 150 })
        .text(pdfSafeText(dateLabel), left + 210, y + 7, { width: contentWidth - 218 });
      y += 32;

      // 2. Daftar Pegawai Tidak Hadir
      doc.rect(left, y, contentWidth, 22).fillAndStroke('#1D4ED8', '#1E40AF');
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#FFFFFF')
        .text(
          '2. NAMA PEGAWAI YANG TIDAK HADIR (DI LUAR DAFTAR INI DIANGGAP HADIR SESUAI JADWAL)',
          left + 8,
          y + 6.5,
          { width: contentWidth - 16 }
        );
      y += 22;

      const c1 = 48;
      const c2 = 250;
      const c3 = contentWidth - c1 - c2;

      doc.rect(left, y, c1, 22).fillAndStroke('#EFF6FF', '#CBD5E1');
      doc.rect(left + c1, y, c2, 22).fillAndStroke('#EFF6FF', '#CBD5E1');
      doc.rect(left + c1 + c2, y, c3, 22).fillAndStroke('#EFF6FF', '#CBD5E1');
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#1E3A8A')
        .text('No', left, y + 6.5, { width: c1, align: 'center' })
        .text('Nama Pegawai', left + c1 + 6, y + 6.5, { width: c2 - 12 })
        .text('Alasan Tidak Hadir', left + c1 + c2 + 6, y + 6.5, { width: c3 - 12 });
      y += 22;

      slots.forEach((slot, idx) => {
        const namaText =
          slot.nama || (filledCount === 0 && idx === 0 ? 'NIHIL — SEMUA PEGAWAI HADIR' : '-');
        const alasanText =
          slot.alasan === 'CUTI MELAHIRKAN'
            ? 'CUTI MELAHIRKAN (Dihitung Hadir)'
            : slot.alasan || (filledCount === 0 && idx === 0 ? 'HADIR PENUH' : '-');
        const isCm = slot.alasan === 'CUTI MELAHIRKAN';
        const isAllPresentFirst = filledCount === 0 && idx === 0;
        const bg = isCm ? '#CCFBF1' : idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
        const fg = isCm || isAllPresentFirst ? '#065F46' : slot.nama ? '#0F172A' : '#94A3B8';

        doc.rect(left, y, c1, 24).fillAndStroke(bg, '#CBD5E1');
        doc.rect(left + c1, y, c2, 24).fillAndStroke(bg, '#CBD5E1');
        doc.rect(left + c1 + c2, y, c3, 24).fillAndStroke(bg, '#CBD5E1');

        doc
          .font('Helvetica-Bold')
          .fontSize(9)
          .fillColor('#334155')
          .text(slot.code, left, y + 7.5, { width: c1, align: 'center' });
        doc
          .font(slot.nama || isAllPresentFirst ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(9)
          .fillColor(fg)
          .text(pdfSafeText(namaText), left + c1 + 6, y + 7.5, { width: c2 - 12 })
          .text(pdfSafeText(alasanText), left + c1 + c2 + 6, y + 7.5, { width: c3 - 12 });
        y += 24;
      });

      y += 10;

      // Summary Box
      const hadirLine =
        liburCount > 0
          ? `Hadir: ${hadirCount} dari ${scheduledCount} wajib masuk (${liburCount} libur Sab/Min)`
          : `Hadir: ${hadirCount} dari ${scheduledCount} pegawai master data`;
      const absenLine =
        maternityOnDate.length > 0
          ? `Tidak Hadir: ${absentCount} pegawai   |   Cuti Melahirkan (Dihitung Hadir): ${maternityOnDate
              .map((p) => p.employeeName)
              .join(', ')}`
          : `Tidak Hadir: ${absentCount} pegawai`;
      const boxH = maternityOnDate.length > 0 ? 60 : 44;

      doc.roundedRect(left, y, contentWidth, boxH, 5).fillAndStroke('#ECFDF5', '#A7F3D0');
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#065F46')
        .text(pdfSafeText(hadirLine), left + 12, y + 9, { width: contentWidth - 24 });
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#047857')
        .text(pdfSafeText(absenLine), left + 12, y + 25, { width: contentWidth - 24 });
      y += boxH + 10;

      doc
        .font('Helvetica-Oblique')
        .fontSize(8.5)
        .fillColor('#475569')
        .text(
          pdfSafeText(`Diinput oleh Admin: ${rep.createdByName} (${formatDateTimeId(rep.createdAt)})`),
          left,
          y,
          { width: contentWidth }
        );
      y += 30;

      // Signatures
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#0F172A')
        .text(
          pdfSafeText(`Purwakarta, ${formatDateIdShort(rep.tanggal)}`),
          left + contentWidth - 200,
          y,
          { width: 200, align: 'center' }
        );
      y += 16;
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .text('Mengetahui,\nKepala Instalasi Farmasi RSUD Bayu Asih', left, y, {
          width: 240,
          align: 'center',
        })
        .text('Admin Pengisi', left + contentWidth - 200, y, {
          width: 200,
          align: 'center',
        });
      y += 62;
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .text('( .......................................... )', left, y, {
          width: 240,
          align: 'center',
        });
      doc
        .font('Helvetica-Bold')
        .text(pdfSafeText(`( ${rep.createdByName} )`), left + contentWidth - 200, y, {
          width: 200,
          align: 'center',
        });
    }
  );
}

type AtkSlotsData = Pick<
  AtkRequestReportRecord,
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
>;

function extractAtkSlotsArray(
  rep: AtkSlotsData
): Array<{ code: string; nama: string; jumlah: number; satuan: AtkUnitSlotValue }> {
  return [
    { code: '3.1', nama: rep.item1Nama || '', jumlah: rep.item1Jumlah || 0, satuan: rep.item1Satuan || '' },
    { code: '3.2', nama: rep.item2Nama || '', jumlah: rep.item2Jumlah || 0, satuan: rep.item2Satuan || '' },
    { code: '3.3', nama: rep.item3Nama || '', jumlah: rep.item3Jumlah || 0, satuan: rep.item3Satuan || '' },
    { code: '3.4', nama: rep.item4Nama || '', jumlah: rep.item4Jumlah || 0, satuan: rep.item4Satuan || '' },
    { code: '3.5', nama: rep.item5Nama || '', jumlah: rep.item5Jumlah || 0, satuan: rep.item5Satuan || '' },
    { code: '3.6', nama: rep.item6Nama || '', jumlah: rep.item6Jumlah || 0, satuan: rep.item6Satuan || '' },
    { code: '3.7', nama: rep.item7Nama || '', jumlah: rep.item7Jumlah || 0, satuan: rep.item7Satuan || '' },
    { code: '3.8', nama: rep.item8Nama || '', jumlah: rep.item8Jumlah || 0, satuan: rep.item8Satuan || '' },
    { code: '3.9', nama: rep.item9Nama || '', jumlah: rep.item9Jumlah || 0, satuan: rep.item9Satuan || '' },
  ];
}

function normalizeAtkSlotsInput(
  raw: Record<string, unknown> | undefined
): { ok: true; slots: AtkSlotsData } | { ok: false; error: string } {
  const strValues: Record<string, string> = {};
  const numValues: Record<string, number> = {};
  let filledCount = 0;

  for (let i = 1; i <= 9; i += 1) {
    const namaKey = `item${i}Nama`;
    const jumlahKey = `item${i}Jumlah`;
    const satuanKey = `item${i}Satuan`;
    const rawNama = typeof raw?.[namaKey] === 'string' ? (raw[namaKey] as string).trim() : '';
    const rawSatuan =
      typeof raw?.[satuanKey] === 'string' ? (raw[satuanKey] as string).trim().toUpperCase() : '';
    const rawJumlahVal = raw?.[jumlahKey];
    const parsedJumlah =
      rawJumlahVal === '' || rawJumlahVal === null || rawJumlahVal === undefined
        ? 0
        : Number(rawJumlahVal);

    if (rawNama.length > 120) {
      return { ok: false, error: `3.${i} Nama Barang maksimal 120 karakter.` };
    }
    if (!Number.isInteger(parsedJumlah) || parsedJumlah < 0 || parsedJumlah > 1000000) {
      return { ok: false, error: `3.${i} Jumlah Permintaan harus berupa bilangan bulat >= 0.` };
    }
    if (rawSatuan !== '' && !VALID_ATK_UNITS.has(rawSatuan)) {
      return { ok: false, error: `3.${i} Satuan Barang harus PAK, PCS, ROLL, atau RIM.` };
    }

    const anyFilled = Boolean(rawNama) || parsedJumlah > 0 || Boolean(rawSatuan);
    if (anyFilled) {
      if (!rawNama) {
        return { ok: false, error: `3.${i} Nama Barang wajib diisi.` };
      }
      if (parsedJumlah < 1) {
        return { ok: false, error: `3.${i} Jumlah Permintaan untuk "${rawNama}" minimal 1.` };
      }
      if (!rawSatuan) {
        return { ok: false, error: `3.${i} Satuan Barang (PAK/PCS/ROLL/RIM) wajib dipilih untuk "${rawNama}".` };
      }
      filledCount += 1;
      strValues[namaKey] = rawNama;
      numValues[jumlahKey] = parsedJumlah;
      strValues[satuanKey] = rawSatuan;
    } else {
      strValues[namaKey] = '';
      numValues[jumlahKey] = 0;
      strValues[satuanKey] = '';
    }
  }

  if (filledCount === 0) {
    return {
      ok: false,
      error: 'Minimal isi 1 baris barang permintaan (3.1 – 3.9) lengkap dengan jumlah dan satuan.',
    };
  }

  return {
    ok: true,
    slots: {
      item1Nama: strValues.item1Nama,
      item1Jumlah: numValues.item1Jumlah,
      item1Satuan: strValues.item1Satuan as AtkUnitSlotValue,
      item2Nama: strValues.item2Nama,
      item2Jumlah: numValues.item2Jumlah,
      item2Satuan: strValues.item2Satuan as AtkUnitSlotValue,
      item3Nama: strValues.item3Nama,
      item3Jumlah: numValues.item3Jumlah,
      item3Satuan: strValues.item3Satuan as AtkUnitSlotValue,
      item4Nama: strValues.item4Nama,
      item4Jumlah: numValues.item4Jumlah,
      item4Satuan: strValues.item4Satuan as AtkUnitSlotValue,
      item5Nama: strValues.item5Nama,
      item5Jumlah: numValues.item5Jumlah,
      item5Satuan: strValues.item5Satuan as AtkUnitSlotValue,
      item6Nama: strValues.item6Nama,
      item6Jumlah: numValues.item6Jumlah,
      item6Satuan: strValues.item6Satuan as AtkUnitSlotValue,
      item7Nama: strValues.item7Nama,
      item7Jumlah: numValues.item7Jumlah,
      item7Satuan: strValues.item7Satuan as AtkUnitSlotValue,
      item8Nama: strValues.item8Nama,
      item8Jumlah: numValues.item8Jumlah,
      item8Satuan: strValues.item8Satuan as AtkUnitSlotValue,
      item9Nama: strValues.item9Nama,
      item9Jumlah: numValues.item9Jumlah,
      item9Satuan: strValues.item9Satuan as AtkUnitSlotValue,
    },
  };
}

async function buildBulkAtkRequestsExcelBuffer(
  reports: AtkRequestReportRecord[],
  folderName: string,
  monthYm = ''
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Arsip Instalasi Farmasi RSUD Bayu Asih';
  workbook.created = new Date();

  const periodLabel = monthYm ? formatMonthYearId(monthYm) : 'Semua Bulan';

  // Sheet 1: Rekap Permintaan Barang / ATK
  const ws = workbook.addWorksheet('Rekap Permintaan', {
    views: [{ state: 'frozen', ySplit: 6 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  ws.columns = [
    { key: 'no', width: 5 },
    { key: 'tanggal', width: 15 },
    { key: 'depo', width: 24 },
    { key: 'items', width: 52 },
    { key: 'totalJenis', width: 12 },
    { key: 'keterangan', width: 26 },
    { key: 'pengaju', width: 22 },
  ];

  ws.mergeCells('A1:G1');
  ws.getCell('A1').value = 'PEMERINTAH KABUPATEN PURWAKARTA';
  ws.getCell('A1').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 20;

  ws.mergeCells('A2:G2');
  ws.getCell('A2').value = 'RSUD BAYU ASIH — INSTALASI FARMASI';
  ws.getCell('A2').font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 26;

  ws.mergeCells('A3:G3');
  ws.getCell('A3').value = `REKAPITULASI ${folderName.toUpperCase()} (${periodLabel.toUpperCase()})`;
  ws.getCell('A3').font = { name: 'Calibri', size: 11.5, bold: true, color: { argb: 'FF1E3A8A' } };
  ws.getCell('A3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  ws.getCell('A3').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(3).height = 22;

  ws.mergeCells('A4:G4');
  ws.getCell('A4').value = `Periode: ${periodLabel}   |   Total Formulir: ${reports.length}   |   Diekspor: ${formatDateTimeId(new Date().toISOString())}`;
  ws.getCell('A4').font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } };
  ws.getCell('A4').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(4).height = 18;

  ws.getRow(5).height = 6;

  const hRow = ws.getRow(6);
  hRow.values = [
    'No',
    '1. Tanggal Permintaan',
    '2. Depo / Unit Farmasi',
    '3. Daftar Permintaan Barang (3.1 – 3.9)',
    'Jml Item',
    '4. Keterangan',
    'Diinput Oleh',
  ];
  hRow.height = 28;
  hRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = EXCEL_THIN_BORDER;
  });
  ws.autoFilter = 'A6:G6';

  reports.forEach((rep, idx) => {
    const filled = extractAtkSlotsArray(rep).filter((s) => Boolean(s.nama));
    const itemText = filled
      .map((s) => `${s.code} ${s.nama} — ${s.jumlah} ${s.satuan}`)
      .join('\n');
    const r = ws.getRow(7 + idx);
    r.values = [
      idx + 1,
      formatDateIdShort(rep.tanggalPermintaan),
      rep.depoUnit,
      itemText || '-',
      filled.length,
      rep.keterangan || '-',
      `${rep.submittedByName}\n${formatDateTimeId(rep.updatedAt || rep.createdAt)}`,
    ];
    r.height = Math.max(24, filled.length * 16 + 8);
    const zebraFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' },
    };
    r.eachCell((cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' } };
      cell.fill = zebraFill;
      cell.border = EXCEL_THIN_BORDER;
      cell.alignment = {
        horizontal: colNumber === 1 || colNumber === 2 || colNumber === 5 ? 'center' : 'left',
        vertical: 'top',
        wrapText: true,
      };
    });
  });

  // Sheet 2: Rincian Per Item Barang (Normalized)
  const wsDetail = workbook.addWorksheet('Rincian Barang', {
    views: [{ state: 'frozen', ySplit: 5 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });
  wsDetail.columns = [
    { key: 'no', width: 5 },
    { key: 'tanggal', width: 15 },
    { key: 'depo', width: 24 },
    { key: 'poin', width: 8 },
    { key: 'namaBarang', width: 32 },
    { key: 'jumlah', width: 12 },
    { key: 'satuan', width: 12 },
    { key: 'keterangan', width: 24 },
    { key: 'pengaju', width: 20 },
  ];

  wsDetail.mergeCells('A1:I1');
  wsDetail.getCell('A1').value = 'RSUD BAYU ASIH KABUPATEN PURWAKARTA — INSTALASI FARMASI';
  wsDetail.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  wsDetail.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  wsDetail.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  wsDetail.getRow(1).height = 24;

  wsDetail.mergeCells('A2:I2');
  wsDetail.getCell('A2').value = `RINCIAN ITEM ${folderName.toUpperCase()} (${periodLabel.toUpperCase()})`;
  wsDetail.getCell('A2').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E3A8A' } };
  wsDetail.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  wsDetail.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
  wsDetail.getRow(2).height = 20;

  wsDetail.mergeCells('A3:I3');
  wsDetail.getCell('A3').value = `Diekspor pada: ${formatDateTimeId(new Date().toISOString())}`;
  wsDetail.getCell('A3').font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF475569' } };
  wsDetail.getCell('A3').alignment = { horizontal: 'center', vertical: 'middle' };
  wsDetail.getRow(3).height = 18;
  wsDetail.getRow(4).height = 6;

  const dh = wsDetail.getRow(5);
  dh.values = [
    'No',
    'Tanggal Permintaan',
    'Depo / Unit Farmasi',
    'Poin',
    'Nama Barang',
    'Jumlah Permintaan',
    'Satuan',
    'Keterangan',
    'Diinput Oleh',
  ];
  dh.height = 24;
  dh.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = EXCEL_THIN_BORDER;
  });

  let itemNo = 0;
  reports.forEach((rep) => {
    extractAtkSlotsArray(rep).forEach((slot) => {
      if (!slot.nama) return;
      itemNo += 1;
      const r = wsDetail.getRow(5 + itemNo);
      r.values = [
        itemNo,
        formatDateIdShort(rep.tanggalPermintaan),
        rep.depoUnit,
        slot.code,
        slot.nama,
        slot.jumlah,
        slot.satuan,
        rep.keterangan || '-',
        rep.submittedByName,
      ];
      r.height = 21;
      const zFill: ExcelJS.Fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: itemNo % 2 === 0 ? 'FFF8FAFC' : 'FFFFFFFF' },
      };
      r.eachCell((cell, colNumber) => {
        cell.font = { name: 'Calibri', size: 9.5, bold: colNumber === 6 || colNumber === 7, color: { argb: 'FF0F172A' } };
        cell.fill = zFill;
        cell.border = EXCEL_THIN_BORDER;
        cell.alignment = {
          horizontal: colNumber === 1 || colNumber === 2 || colNumber === 4 || colNumber === 6 || colNumber === 7 ? 'center' : 'left',
          vertical: 'middle',
          wrapText: true,
        };
      });
    });
  });
  wsDetail.autoFilter = 'A5:I5';

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

async function buildSingleAtkRequestExcelBuffer(rep: AtkRequestReportRecord): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Arsip Instalasi Farmasi RSUD Bayu Asih';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Form Permintaan Barang', {
    pageSetup: {
      paperSize: 9,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
    },
  });

  ws.columns = [
    { width: 8 },
    { width: 38 },
    { width: 16 },
    { width: 14 },
  ];

  ws.mergeCells('A1:D1');
  ws.getCell('A1').value = 'PEMERINTAH KABUPATEN PURWAKARTA';
  ws.getCell('A1').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 20;

  ws.mergeCells('A2:D2');
  ws.getCell('A2').value = 'RSUD BAYU ASIH — INSTALASI FARMASI';
  ws.getCell('A2').font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 26;

  ws.mergeCells('A3:D3');
  ws.getCell('A3').value = 'FORMULIR PERMINTAAN BARANG / ATK';
  ws.getCell('A3').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E3A8A' } };
  ws.getCell('A3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  ws.getCell('A3').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(3).height = 22;

  ws.getRow(4).height = 8;

  // Row 5: 1. TANGGAL PERMINTAAN
  ws.getCell('A5').value = '1.';
  ws.getCell('B5').value = 'Tanggal Permintaan';
  ws.mergeCells('C5:D5');
  ws.getCell('C5').value = formatDateIdShort(rep.tanggalPermintaan);
  ws.getRow(5).height = 22;

  // Row 6: 2. DEPO / UNIT FARMASI
  ws.getCell('A6').value = '2.';
  ws.getCell('B6').value = 'Depo / Unit Farmasi';
  ws.mergeCells('C6:D6');
  ws.getCell('C6').value = rep.depoUnit;
  ws.getRow(6).height = 22;

  [5, 6].forEach((rIdx) => {
    ['A', 'B', 'C', 'D'].forEach((col, i) => {
      const c = ws.getCell(`${col}${rIdx}`);
      c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i < 2 ? 'FFF1F5F9' : 'FFFFFFFF' } };
      c.border = EXCEL_THIN_BORDER;
      c.alignment = { horizontal: i === 0 ? 'center' : 'left', vertical: 'middle' };
    });
  });

  // Row 7: 3. PERMINTAAN
  ws.mergeCells('A7:D7');
  ws.getCell('A7').value = '3. DAFTAR PERMINTAAN BARANG';
  ws.getCell('A7').font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getCell('A7').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
  ws.getCell('A7').alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getCell('A7').border = EXCEL_THIN_BORDER;
  ws.getRow(7).height = 24;

  // Row 8: Table Header
  const th = ws.getRow(8);
  th.values = ['No', 'Nama Barang', 'Jumlah Permintaan', 'Satuan Barang'];
  th.height = 22;
  th.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = EXCEL_THIN_BORDER;
  });

  const slots = extractAtkSlotsArray(rep);
  slots.forEach((slot, idx) => {
    const row = ws.getRow(9 + idx);
    row.values = [
      slot.code,
      slot.nama || '-',
      slot.nama ? slot.jumlah : '-',
      slot.nama ? slot.satuan : '-',
    ];
    row.height = 22;
    row.eachCell((cell, colNumber) => {
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: colNumber === 1 || (Boolean(slot.nama) && colNumber >= 3),
        color: { argb: slot.nama ? 'FF0F172A' : 'FF94A3B8' },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' },
      };
      cell.border = EXCEL_THIN_BORDER;
      cell.alignment = {
        horizontal: colNumber === 2 ? 'left' : 'center',
        vertical: 'middle',
      };
    });
  });

  // Row 18: 4. KETERANGAN
  ws.getCell('A18').value = '4.';
  ws.getCell('B18').value = 'Keterangan';
  ws.mergeCells('C18:D18');
  ws.getCell('C18').value = rep.keterangan || '-';
  ws.getRow(18).height = 30;
  ['A18', 'B18', 'C18', 'D18'].forEach((ref, i) => {
    const c = ws.getCell(ref);
    c.font = { name: 'Calibri', size: 10, bold: i < 2, color: { argb: 'FF0F172A' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i < 2 ? 'FFF1F5F9' : 'FFFFFFFF' } };
    c.border = EXCEL_THIN_BORDER;
    c.alignment = { horizontal: i === 0 ? 'center' : 'left', vertical: 'middle', wrapText: true };
  });

  ws.getCell('A19').value = 'Pengaju';
  ws.mergeCells('B19:D19');
  ws.getCell('B19').value = `${rep.submittedByName} (${formatDateTimeId(rep.createdAt)})`;
  ['A19', 'B19', 'C19', 'D19'].forEach((ref) => {
    ws.getCell(ref).font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } };
  });

  const signStart = 21;
  ws.mergeCells(`C${signStart}:D${signStart}`);
  ws.getCell(`C${signStart}`).value = `Purwakarta, ${formatDateIdShort(rep.tanggalPermintaan)}`;
  ws.getCell(`C${signStart}`).alignment = { horizontal: 'center' };

  ws.mergeCells(`A${signStart + 1}:B${signStart + 1}`);
  ws.getCell(`A${signStart + 1}`).value = 'Mengetahui,\nKepala Instalasi Farmasi / Gudang';
  ws.getCell(`A${signStart + 1}`).font = { name: 'Calibri', size: 10, bold: true };
  ws.getCell(`A${signStart + 1}`).alignment = { horizontal: 'center', vertical: 'top', wrapText: true };

  ws.mergeCells(`C${signStart + 1}:D${signStart + 1}`);
  ws.getCell(`C${signStart + 1}`).value = `Pemohon (${rep.depoUnit})`;
  ws.getCell(`C${signStart + 1}`).font = { name: 'Calibri', size: 10, bold: true };
  ws.getCell(`C${signStart + 1}`).alignment = { horizontal: 'center', vertical: 'top' };
  ws.getRow(signStart + 1).height = 28;

  ws.mergeCells(`A${signStart + 4}:B${signStart + 4}`);
  ws.getCell(`A${signStart + 4}`).value = '( .......................................... )';
  ws.getCell(`A${signStart + 4}`).alignment = { horizontal: 'center' };

  ws.mergeCells(`C${signStart + 4}:D${signStart + 4}`);
  ws.getCell(`C${signStart + 4}`).value = `( ${rep.submittedByName} )`;
  ws.getCell(`C${signStart + 4}`).font = { name: 'Calibri', size: 10, bold: true };
  ws.getCell(`C${signStart + 4}`).alignment = { horizontal: 'center' };

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

interface StockOpnameRecapPersonServer {
  displayName: string;
  roles: string[];
  unitSummary: string;
  assignmentCount: number;
  notes: string;
}

interface StockOpnameRecapUnitServer {
  columnIndex: number;
  unitTitle: string;
  pjName: string;
  subGroups: string;
  pelaksanaCount: number;
  orientasiCount: number;
  uniqueCount: number;
  memberList: string;
}

function computeStockOpnameRecapServer(planOrPlans: StockOpnamePlanRecord | StockOpnamePlanRecord[]): {
  totalUnits: number;
  uniquePersonnelCount: number;
  totalAssignmentsCount: number;
  totalPjSlots: number;
  totalPelaksanaSlots: number;
  totalOrientasiSlots: number;
  personRows: StockOpnameRecapPersonServer[];
  unitRows: StockOpnameRecapUnitServer[];
} {
  const plans = Array.isArray(planOrPlans) ? planOrPlans : [planOrPlans];
  const isMultiPlan = plans.length > 1;
  const personMap = new Map<
    string,
    {
      displayName: string;
      roles: Set<string>;
      details: string[];
      notes: Set<string>;
      count: number;
    }
  >();
  const unitRows: StockOpnameRecapUnitServer[] = [];
  let totalPjSlots = 0;
  let totalPelaksanaSlots = 0;
  let totalOrientasiSlots = 0;

  const pushPerson = (rawName: string, role: string, unitLabel: string, note = '') => {
    const clean = (rawName || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase().replace(/\s+/g, ' ');
    let b = personMap.get(key);
    if (!b) {
      b = {
        displayName: clean,
        roles: new Set<string>(),
        details: [],
        notes: new Set<string>(),
        count: 0,
      };
      personMap.set(key, b);
    } else if (
      b.displayName === b.displayName.toUpperCase() &&
      clean !== clean.toUpperCase()
    ) {
      b.displayName = clean;
    }
    b.roles.add(role);
    b.details.push(`${role}: ${unitLabel}`);
    if (note.trim()) b.notes.add(note.trim());
    b.count += 1;
  };

  for (const plan of plans) {
    if (plan.headName && plan.headName.trim()) {
      const headUnitLabel = isMultiPlan
        ? `${plan.headRoleLabel || 'Ka. Instalasi Farmasi'} (${plan.periodLabel})`
        : plan.headRoleLabel || 'Ka. Instalasi Farmasi';
      pushPerson(plan.headName, 'Ka. Instalasi', headUnitLabel);
    }

    const sortedUnits = [...plan.units].sort(
      (a, b) => a.columnIndex - b.columnIndex || a.order - b.order
    );

    for (const unit of sortedUnits) {
      const uniqueSet = new Set<string>();
      const subLabels: string[] = [];
      const memberNames: string[] = [];
      let pelCount = 0;
      let oriCount = 0;
      const periodSuffix = isMultiPlan ? ` (${plan.periodLabel})` : '';

      if (unit.pjName && unit.pjName.trim()) {
        totalPjSlots += 1;
        uniqueSet.add(unit.pjName.trim().toLowerCase().replace(/\s+/g, ' '));
        pushPerson(unit.pjName, 'PJ', `${unit.title}${periodSuffix}`);
      }

      for (const sg of unit.subGroups) {
        if (sg.title && sg.title.trim()) subLabels.push(sg.title.trim());
        for (const m of sg.pelaksana) {
          const clean = (m.name || '').trim();
          if (!clean) continue;
          pelCount += 1;
          totalPelaksanaSlots += 1;
          uniqueSet.add(clean.toLowerCase().replace(/\s+/g, ' '));
          const unitLabel = sg.title
            ? `${unit.title} (${sg.title})${periodSuffix}`
            : `${unit.title}${periodSuffix}`;
          memberNames.push(sg.title ? `${clean} [${sg.title}]` : clean);
          pushPerson(clean, 'Pelaksana SO', unitLabel, m.scheduleNote || '');
        }
        for (const m of sg.orientasi) {
          const clean = (m.name || '').trim();
          if (!clean) continue;
          oriCount += 1;
          totalOrientasiSlots += 1;
          uniqueSet.add(clean.toLowerCase().replace(/\s+/g, ' '));
          const unitLabel = sg.title
            ? `${unit.title} (${sg.title})${periodSuffix}`
            : `${unit.title}${periodSuffix}`;
          const noteSuffix = m.scheduleNote ? ` - ${m.scheduleNote}` : '';
          memberNames.push(
            sg.title
              ? `${clean} [Orientasi ${sg.title}${noteSuffix}]`
              : `${clean} [Orientasi${noteSuffix}]`
          );
          pushPerson(clean, 'Orientasi', unitLabel, m.scheduleNote || '');
        }
      }

      unitRows.push({
        columnIndex: unit.columnIndex,
        unitTitle: isMultiPlan ? `${unit.title} (${plan.periodLabel})` : unit.title,
        pjName: unit.pjName || '-',
        subGroups: subLabels.join(', ') || '-',
        pelaksanaCount: pelCount,
        orientasiCount: oriCount,
        uniqueCount: uniqueSet.size,
        memberList: memberNames.join(', ') || '-',
      });
    }
  }

  const personRows: StockOpnameRecapPersonServer[] = Array.from(personMap.values())
    .map((b) => ({
      displayName: b.displayName,
      roles: Array.from(b.roles),
      unitSummary: b.details.join(' | '),
      assignmentCount: b.count,
      notes: Array.from(b.notes).join('; ') || '-',
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id'));

  return {
    totalUnits: unitRows.length,
    uniquePersonnelCount: personRows.length,
    totalAssignmentsCount: personRows.reduce((s, r) => s + r.assignmentCount, 0),
    totalPjSlots,
    totalPelaksanaSlots,
    totalOrientasiSlots,
    personRows,
    unitRows,
  };
}

async function buildStockOpnamePdfBuffer(plan: StockOpnamePlanRecord): Promise<Buffer> {
  const recap = computeStockOpnameRecapServer(plan);
  const colors = resolveStockOpnameColorsServer(plan.colorConfig);
  const qInfo = inferStockOpnameQuarterAndYearServer(plan.periodLabel, plan.quarter, plan.year);
  const quarterTitle = getStockOpnameQuarterTitleServer(qInfo.quarter);

  return renderPdfBuffer(
    {
      size: 'A4',
      layout: 'landscape',
      margins: { top: 20, bottom: 20, left: 20, right: 20 },
      info: {
        Title: pdfSafeText(`${plan.title} - ${plan.periodLabel}`),
        Author: 'Instalasi Farmasi RSUD Bayu Asih',
      },
    },
    (doc) => {
      const pageW = doc.page.width;
      const pageH = doc.page.height;
      const frameX = 18;
      const frameY = 16;
      const frameW = pageW - 36;
      const frameH = pageH - 32;

      // Page 1: Bagan Visual 1:1 Matching Edited Board Layout
      doc
        .save()
        .lineWidth(0.9)
        .strokeColor(colors.cardBorder)
        .roundedRect(frameX, frameY, frameW, frameH, 8)
        .stroke()
        .restore();

      const innerX = frameX + 12;
      const innerW = frameW - 24;
      let y = frameY + 11;

      // Top Header Box (Rounded Frame matching custom theme)
      const headerBoxH = 44;
      doc
        .save()
        .lineWidth(1.2)
        .roundedRect(innerX, y, innerW, headerBoxH, 6)
        .fillAndStroke(colors.headerBg, colors.headerBorder)
        .restore();
      doc
        .font('Helvetica-Bold')
        .fontSize(20)
        .fillColor(colors.headerText)
        .text(pdfSafeText(plan.title.toUpperCase()), innerX, y + 6, {
          width: innerW,
          align: 'center',
        });
      doc
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .fillColor(colors.headerText)
        .text(
          pdfSafeText(`${plan.periodLabel.toUpperCase()}  ·  ${quarterTitle} ${qInfo.year}`),
          innerX,
          y + 27,
          {
            width: innerW,
            align: 'center',
          }
        );
      y += headerBoxH + 8;

      const hasCustomLayout =
        Boolean(plan.headPos) ||
        Boolean(plan.notesPos) ||
        plan.units.some((u) => typeof u.posX === 'number' && typeof u.posY === 'number');

      const fitCenteredText = (
        text: string,
        fontName: string,
        baseFontSize: number,
        minFontSize: number,
        x: number,
        textY: number,
        w: number,
        color: string
      ) => {
        const safe = pdfSafeText(text);
        let fs = baseFontSize;
        doc.font(fontName).fontSize(fs);
        while (fs > minFontSize && doc.widthOfString(safe) > Math.max(10, w)) {
          fs -= 0.25;
          doc.font(fontName).fontSize(fs);
        }
        const adjY = textY + (baseFontSize - fs) * 0.45;
        doc.fillColor(color).text(safe, x, adjY, {
          width: w,
          align: 'center',
          ellipsis: true,
        });
      };

      const drawKaBox = (bx: number, by: number, bw: number, u = 0.67) => {
        const rowH = 23 * u;
        const totalH = rowH * 2;
        const r = Math.max(2.5, Math.min(5, 5 * u));
        doc.save();
        doc.roundedRect(bx, by, bw, totalH, r).clip();
        doc.rect(bx, by, bw, rowH).fill(colors.headBg);
        fitCenteredText(
          plan.headRoleLabel || 'Ka. Instalasi Farmasi',
          'Helvetica-Bold',
          11.2 * u,
          5.6,
          bx + 4,
          by + (rowH - 11.2 * u) * 0.42,
          bw - 8,
          colors.headText
        );
        doc.rect(bx, by + rowH, bw, rowH).fill(colors.headSubBg);
        fitCenteredText(
          plan.headName || '-',
          'Helvetica-Oblique',
          11.0 * u,
          5.6,
          bx + 4,
          by + rowH + (rowH - 11.0 * u) * 0.42,
          bw - 8,
          colors.headText
        );
        doc.restore();
        doc
          .save()
          .lineWidth(0.65)
          .strokeColor(colors.cardBorder)
          .roundedRect(bx, by, bw, totalH, r)
          .stroke()
          .restore();
      };

      const measureNotesLogicalHeight = (bwLogical: number): number => {
        if (plan.notes.length === 0) return 0;
        const charsPerLine = Math.max(24, Math.floor((bwLogical - 22) / 5.4));
        let h = 34;
        for (const line of plan.notes) {
          const linesCount = Math.max(1, Math.ceil((line || '').length / charsPerLine));
          h += linesCount * 16 + 5;
        }
        return Math.max(82, h + 10);
      };

      const measureNotesPdfHeight = (bw: number, u = 0.67): number => {
        if (plan.notes.length === 0) return 0;
        const pad = 10 * u;
        let h = 26 * u;
        doc.font('Helvetica-BoldOblique').fontSize(10.0 * u);
        for (const line of plan.notes) {
          h +=
            doc.heightOfString(pdfSafeText(line), { width: Math.max(40, bw - pad * 2) }) +
            4.2 * u;
        }
        return Math.max(44 * u, h + 9 * u);
      };

      const drawNotesBox = (bx: number, by: number, bw: number, maxBottomY: number, u = 0.67) => {
        if (plan.notes.length === 0 || by + 20 >= maxBottomY) return;
        const pad = 10 * u;
        const measuredH = measureNotesPdfHeight(bw, u);
        const finalH = Math.min(measuredH, maxBottomY - by);
        const r = Math.max(2.5, Math.min(5, 5 * u));
        doc
          .save()
          .lineWidth(1.1)
          .roundedRect(bx, by, bw, finalH, r)
          .fillAndStroke(colors.noteBg, colors.noteBorder)
          .restore();
        doc
          .font('Helvetica-Bold')
          .fontSize(11.2 * u)
          .fillColor(colors.noteText)
          .text(pdfSafeText(plan.notesTitle || 'NOTE :'), bx + pad, by + 7 * u, {
            width: bw - pad * 2,
          });
        let ny = by + 24 * u;
        for (const line of plan.notes) {
          doc.font('Helvetica-BoldOblique').fontSize(9.8 * u);
          const lh = doc.heightOfString(pdfSafeText(line), { width: Math.max(40, bw - pad * 2) });
          if (ny + lh > by + finalH - 3) break;
          doc.fillColor(colors.noteText).text(pdfSafeText(line), bx + pad, ny, {
            width: Math.max(40, bw - pad * 2),
          });
          ny += lh + 4 * u;
        }
      };

      // Unified unit card height formula (u = 1 represents clean logical board pixels without admin buttons)
      const measureUnitCardHeight = (unit: StockOpnameUnitRecord, u = 1): number => {
        const titleH = 26 * u;
        const pjH = unit.pjName && unit.pjName.trim() ? 24 * u : 0;
        const pelHeadH = 22 * u;
        const groups =
          unit.subGroups.length > 0
            ? unit.subGroups
            : [{ id: 'g', title: '', pelaksana: [], orientasi: [] }];
        const isSplit = groups.length > 1;
        let maxSubH = 0;
        for (const sg of groups) {
          let sy = 0;
          if (isSplit && sg.title) sy += 20 * u;
          if (sg.pelaksana.length > 0) {
            sy += sg.pelaksana.length * (22 * u) + 8 * u;
          }
          if (sg.orientasi.length > 0) {
            sy += 20 * u;
            const oriH = sg.orientasi.reduce((sum, mem) => {
              const parts = mem.scheduleNote
                ? mem.scheduleNote.split('·').map((p) => p.trim()).filter(Boolean)
                : [];
              return sum + 21 * u + parts.length * (16 * u);
            }, 6 * u);
            sy += oriH;
          }
          if (sy > maxSubH) maxSubH = sy;
        }
        return titleH + pjH + pelHeadH + Math.max(20 * u, maxSubH);
      };

      const drawUnitCard = (
        unit: StockOpnameUnitRecord,
        cx: number,
        cy: number,
        cw: number,
        u = 0.67
      ): number => {
        const totalCardH = measureUnitCardHeight(unit, u);
        const radius = Math.max(2.5, Math.min(5, 5.5 * u));
        const titleH = 26 * u;
        const pjH = 24 * u;
        const pelHeadH = 22 * u;
        const unitTitleBg = sanitizeHexColorServer(unit.accentColor, colors.unitTitleBg);

        doc.save();
        doc.roundedRect(cx, cy, cw, totalCardH, radius).clip();

        let curY = cy;

        // Title Bar
        doc.rect(cx, curY, cw, titleH).fill(unitTitleBg);
        fitCenteredText(
          unit.title,
          'Helvetica-Bold',
          11.2 * u,
          5.3,
          cx + 4,
          curY + (titleH - 11.2 * u) * 0.42,
          cw - 8,
          colors.unitTitleText
        );
        doc
          .save()
          .lineWidth(0.5)
          .strokeColor(colors.cardBorder)
          .moveTo(cx, curY + titleH)
          .lineTo(cx + cw, curY + titleH)
          .stroke()
          .restore();
        curY += titleH;

        // PJ Bar
        if (unit.pjName && unit.pjName.trim()) {
          doc.rect(cx, curY, cw, pjH).fill(colors.pjBg);
          fitCenteredText(
            unit.pjName,
            'Helvetica-Bold',
            10.8 * u,
            5.3,
            cx + 4,
            curY + (pjH - 10.8 * u) * 0.42,
            cw - 8,
            '#0F172A'
          );
          doc
            .save()
            .lineWidth(0.5)
            .strokeColor(colors.cardBorder)
            .moveTo(cx, curY + pjH)
            .lineTo(cx + cw, curY + pjH)
            .stroke()
            .restore();
          curY += pjH;
        }

        const groups =
          unit.subGroups.length > 0
            ? unit.subGroups
            : [{ id: 'g', title: '', pelaksana: [], orientasi: [] }];
        const isSplit = groups.length > 1;
        const subW = cw / groups.length;

        // PELAKSANA SO Header
        doc.rect(cx, curY, cw, pelHeadH).fill(colors.pelaksanaHeaderBg);
        groups.forEach((_sg, idx) => {
          const sx = cx + idx * subW;
          fitCenteredText(
            unit.pelaksanaLabel || 'PELAKSANA SO',
            'Helvetica-Bold',
            10.0 * u,
            5.0,
            sx + 3,
            curY + (pelHeadH - 10.0 * u) * 0.44,
            subW - 6,
            colors.pelaksanaHeaderText
          );
          if (isSplit && idx > 0) {
            doc
              .save()
              .lineWidth(0.5)
              .strokeColor(colors.cardBorder)
              .moveTo(sx, curY)
              .lineTo(sx, curY + pelHeadH)
              .stroke()
              .restore();
          }
        });
        curY += pelHeadH;

        const pelHeights = groups.map((sg) => {
          let ph = isSplit && sg.title ? 20 * u : 0;
          if (sg.pelaksana.length > 0) {
            ph += sg.pelaksana.length * (22 * u) + 8 * u;
          }
          return ph;
        });
        const maxPelHeight = Math.max(0, ...pelHeights);

        let maxBodyBottom = cy + totalCardH;
        groups.forEach((sg, idx) => {
          const sx = cx + idx * subW;
          if (maxPelHeight > 0) {
            doc.rect(sx, curY, subW, maxPelHeight).fill(colors.pelaksanaBodyBg);
          }

          let sy = curY;
          if (isSplit && sg.title) {
            fitCenteredText(
              sg.title,
              'Helvetica-Bold',
              10.6 * u,
              5.2,
              sx + 3,
              sy + 4 * u,
              subW - 6,
              '#0F172A'
            );
            sy += 20 * u;
          }

          if (sg.pelaksana.length > 0) {
            const rowH = 22 * u;
            sg.pelaksana.forEach((mem, mIdx) => {
              const my = sy + 4 * u + mIdx * rowH;
              if (mIdx > 0) {
                doc
                  .save()
                  .lineWidth(0.3)
                  .strokeColor(colors.cardBorder)
                  .moveTo(sx + 6 * u, my)
                  .lineTo(sx + subW - 6 * u, my)
                  .stroke()
                  .restore();
              }
              fitCenteredText(
                mem.name,
                'Helvetica-Oblique',
                (isSplit ? 9.8 : 10.8) * u,
                5.0,
                sx + 4,
                my + (rowH - 10.8 * u) * 0.42,
                subW - 8,
                '#0F172A'
              );
            });
          }

          if (sg.orientasi.length > 0) {
            let oyStart = curY + maxPelHeight;
            const oriSectionH = Math.max(0, maxBodyBottom - oyStart);
            doc.rect(sx, oyStart, subW, oriSectionH).fill(colors.orientasiBodyBg);
            doc
              .save()
              .lineWidth(0.5)
              .strokeColor(colors.cardBorder)
              .moveTo(sx, oyStart)
              .lineTo(sx + subW, oyStart)
              .stroke()
              .restore();
            fitCenteredText(
              'Orientasi',
              'Helvetica-Bold',
              10.2 * u,
              5.1,
              sx + 4,
              oyStart + 4 * u,
              subW - 8,
              colors.orientasiTitleText
            );
            oyStart += 20 * u;

            let oy = oyStart + 2 * u;
            sg.orientasi.forEach((mem) => {
              fitCenteredText(
                mem.name,
                'Helvetica-Oblique',
                10.6 * u,
                5.0,
                sx + 4,
                oy + 3 * u,
                subW - 8,
                '#0F172A'
              );
              oy += 21 * u;
              if (mem.scheduleNote) {
                const parts = mem.scheduleNote
                  .split('·')
                  .map((p) => p.trim())
                  .filter(Boolean);
                parts.forEach((part) => {
                  fitCenteredText(
                    part,
                    'Helvetica-Oblique',
                    9.3 * u,
                    4.8,
                    sx + 4,
                    oy + 2 * u,
                    subW - 8,
                    '#475569'
                  );
                  oy += 16 * u;
                });
              }
            });
          } else if (isSplit && maxBodyBottom > curY + maxPelHeight) {
            doc
              .rect(sx, curY + maxPelHeight, subW, maxBodyBottom - (curY + maxPelHeight))
              .fill(colors.pelaksanaBodyBg);
          }
        });

        if (isSplit) {
          groups.forEach((_sg, idx) => {
            if (idx > 0) {
              const sx = cx + idx * subW;
              doc
                .save()
                .lineWidth(0.5)
                .strokeColor(colors.cardBorder)
                .moveTo(sx, curY)
                .lineTo(sx, maxBodyBottom)
                .stroke()
                .restore();
            }
          });
        }

        doc.restore(); // End roundedRect clip

        // Crisp rounded card border
        doc
          .save()
          .lineWidth(0.75)
          .strokeColor(colors.cardBorder)
          .roundedRect(cx, cy, cw, totalCardH, radius)
          .stroke()
          .restore();

        return maxBodyBottom + 14 * u;
      };

      const maxColY = frameY + frameH - 22;

      if (hasCustomLayout) {
        const colSpecs: Record<1 | 2 | 3 | 4 | 5, { x: number; w: number }> = {
          1: { x: 16, w: 208 },
          2: { x: 240, w: 204 },
          3: { x: 460, w: 256 },
          4: { x: 732, w: 200 },
          5: { x: 948, w: 196 },
        };
        const colY: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 86, 2: 86, 3: 86, 4: 86, 5: 86 };
        const sortedAll = [...plan.units].sort(
          (a, b) => a.columnIndex - b.columnIndex || a.order - b.order
        );
        const defaultPosById = new Map<string, { x: number; y: number; w: number }>();
        for (const u of sortedAll) {
          const spec = colSpecs[u.columnIndex] || colSpecs[1];
          const w = u.subGroups.length > 1 ? Math.max(spec.w, 256) : spec.w;
          defaultPosById.set(u.id, { x: spec.x, y: colY[u.columnIndex], w });
          const memEst = u.subGroups.reduce(
            (m, sg) => Math.max(m, sg.pelaksana.length * 26 + sg.orientasi.length * 36 + 120),
            120
          );
          colY[u.columnIndex] += memEst + 24;
        }

        const headBox = {
          x: plan.headPos?.x ?? 454,
          y: plan.headPos?.y ?? 10,
          w: plan.headPos?.width ?? 252,
        };
        const noteSpec = colSpecs[plan.notesColumnIndex] || colSpecs[3];
        const notesOrigBox = {
          x: plan.notesPos?.x ?? noteSpec.x,
          y: plan.notesPos?.y ?? colY[plan.notesColumnIndex],
          w: plan.notesPos?.width ?? noteSpec.w,
        };

        interface CompactBox {
          id: string;
          kind: 'unit' | 'notes';
          unit?: StockOpnameUnitRecord;
          x: number;
          origY: number;
          y: number;
          w: number;
          h: number;
        }

        const itemsToCompact: CompactBox[] = sortedAll.map((u) => {
          const fb = defaultPosById.get(u.id)!;
          const x = typeof u.posX === 'number' ? u.posX : fb.x;
          const origY = typeof u.posY === 'number' ? u.posY : fb.y;
          const w = typeof u.width === 'number' ? u.width : fb.w;
          return {
            id: u.id,
            kind: 'unit',
            unit: u,
            x,
            origY,
            y: origY,
            w,
            h: measureUnitCardHeight(u, 1),
          };
        });

        if (plan.notes.length > 0) {
          itemsToCompact.push({
            id: '__notes__',
            kind: 'notes',
            x: notesOrigBox.x,
            origY: notesOrigBox.y,
            y: notesOrigBox.y,
            w: notesOrigBox.w,
            h: measureNotesLogicalHeight(notesOrigBox.w),
          });
        }

        itemsToCompact.sort((a, b) => a.origY - b.origY || a.x - b.x);
        const settled: CompactBox[] = [];
        for (const item of itemsToCompact) {
          let nextY = item.origY;
          let minSafeY = 0;
          let tightPullY: number | null = null;
          let maxPrevOrigY = -1;

          // Keep side-by-side sibling rows (like DEPO OK & Depo Dahlia) horizontally aligned
          const alignedPeer = settled.find(
            (s) =>
              Math.abs(s.origY - item.origY) <= 10 &&
              Math.min(s.x + s.w, item.x + item.w) - Math.max(s.x, item.x) <= 12
          );

          for (const prev of settled) {
            if (prev.origY >= item.origY - 12) continue;
            const xOverlap = Math.min(prev.x + prev.w, item.x + item.w) - Math.max(prev.x, item.x);
            if (xOverlap <= 14) continue;

            const safeCandidate = prev.y + prev.h + 18;
            if (safeCandidate > minSafeY) minSafeY = safeCandidate;

            // On screen admin cards have ~98px extra height (2 add buttons + line spacing)
            const prevScreenBottom = prev.origY + prev.h + (prev.kind === 'unit' ? 105 : 10);
            const origGap = item.origY - prevScreenBottom;
            if (origGap <= 85 && prev.origY > maxPrevOrigY) {
              maxPrevOrigY = prev.origY;
              tightPullY = prev.y + prev.h + Math.max(16, Math.min(24, origGap));
            }
          }

          if (alignedPeer && alignedPeer.y >= (tightPullY ?? 0)) {
            nextY = alignedPeer.y;
          } else if (tightPullY !== null) {
            nextY = Math.max(tightPullY, minSafeY);
          } else {
            nextY = Math.max(item.origY, minSafeY);
          }

          item.y = nextY;
          settled.push(item);
        }

        const resolvedUnits = settled.filter((i) => i.kind === 'unit' && i.unit);
        const resolvedNotes = settled.find((i) => i.kind === 'notes');

        const maxLogicalX = Math.max(
          1160,
          headBox.x + headBox.w + 14,
          resolvedNotes ? resolvedNotes.x + resolvedNotes.w + 14 : 0,
          ...resolvedUnits.map((r) => r.x + r.w + 14)
        );
        const maxLogicalY = Math.max(
          540,
          headBox.y + 62,
          ...settled.map((s) => s.y + s.h + 14)
        );

        const availBoardH = maxColY - y;
        const uniformScale = Math.min(innerW / maxLogicalX, availBoardH / maxLogicalY);
        const offsetX = innerX + Math.max(0, (innerW - maxLogicalX * uniformScale) / 2);

        drawKaBox(
          offsetX + headBox.x * uniformScale,
          y + headBox.y * uniformScale,
          Math.max(120, headBox.w * uniformScale),
          uniformScale
        );

        for (const r of resolvedUnits) {
          drawUnitCard(
            r.unit!,
            offsetX + r.x * uniformScale,
            y + r.y * uniformScale,
            Math.max(95, r.w * uniformScale),
            uniformScale
          );
        }

        if (resolvedNotes) {
          drawNotesBox(
            offsetX + resolvedNotes.x * uniformScale,
            y + resolvedNotes.y * uniformScale,
            Math.max(115, resolvedNotes.w * uniformScale),
            maxColY,
            uniformScale
          );
        }
      } else {
        // Default 5-Column Layout matching Web Bagan Proportions [208, 204, 256, 200, 196]
        const kaBoxW = 200;
        const kaBoxX = frameX + (frameW - kaBoxW) / 2;
        drawKaBox(kaBoxX, y, kaBoxW, 0.65);
        y += 38;

        const colGap = 9;
        const colRatios: Record<1 | 2 | 3 | 4 | 5, number> = {
          1: 208,
          2: 204,
          3: 256,
          4: 200,
          5: 196,
        };
        const totalRatio = 208 + 204 + 256 + 200 + 196;
        const usableW = innerW - colGap * 4;
        const colWidths: Record<1 | 2 | 3 | 4 | 5, number> = {
          1: (usableW * colRatios[1]) / totalRatio,
          2: (usableW * colRatios[2]) / totalRatio,
          3: (usableW * colRatios[3]) / totalRatio,
          4: (usableW * colRatios[4]) / totalRatio,
          5: (usableW * colRatios[5]) / totalRatio,
        };

        const unitsByCol = new Map<number, StockOpnameUnitRecord[]>();
        for (let c = 1; c <= 5; c += 1) unitsByCol.set(c, []);
        for (const u of [...plan.units].sort((a, b) => a.columnIndex - b.columnIndex || a.order - b.order)) {
          unitsByCol.get(u.columnIndex)?.push(u);
        }

        const availColsH = maxColY - y;
        const baseU = 0.64;
        let maxColH = 0;
        for (let c = 1; c <= 5; c += 1) {
          const colUnits = unitsByCol.get(c) || [];
          let ch = 0;
          for (const unit of colUnits) {
            ch += measureUnitCardHeight(unit, baseU) + 10 * baseU;
          }
          if (plan.notesColumnIndex === c && plan.notes.length > 0) {
            ch += measureNotesPdfHeight(colWidths[c as 1 | 2 | 3 | 4 | 5], baseU);
          }
          if (ch > maxColH) maxColH = ch;
        }
        const colU = maxColH > availColsH ? Math.max(0.38, baseU * ((availColsH - 4) / maxColH)) : baseU;

        let curX = innerX;
        for (let c = 1; c <= 5; c += 1) {
          const cw = colWidths[c as 1 | 2 | 3 | 4 | 5];
          let cy = y;
          const colUnits = unitsByCol.get(c) || [];
          for (const unit of colUnits) {
            cy = drawUnitCard(unit, curX, cy, cw, colU);
          }

          if (plan.notesColumnIndex === c) {
            drawNotesBox(curX, cy, cw, maxColY, colU);
          }
          curX += cw + colGap;
        }
      }

      // Bottom-left footer label & bottom-right summary
      if (plan.footerLabel) {
        doc
          .font('Helvetica-BoldOblique')
          .fontSize(9)
          .fillColor('#0F172A')
          .text(pdfSafeText(plan.footerLabel), innerX + 4, frameY + frameH - 16);
      }
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#64748B')
        .text(
          pdfSafeText(`${recap.totalUnits} unit · ${recap.uniquePersonnelCount} personil unik`),
          innerX,
          frameY + frameH - 15,
          { width: innerW - 4, align: 'right' }
        );

      // --- Page 2: Rekapitulasi Per Unit & Per Pegawai ---
      doc.addPage();
      const left = doc.page.margins.left;
      const contentWidth = pageW - doc.page.margins.left - doc.page.margins.right;
      const maxY = pageH - doc.page.margins.bottom - 6;
      const scaleW = contentWidth / 790;

      const drawRecapHeader = (subtitle: string): number => {
        let hy = 22;
        doc.rect(left, hy, contentWidth, 20).fill(colors.pelaksanaHeaderBg);
        doc
          .font('Helvetica-Bold')
          .fontSize(11)
          .fillColor(colors.pelaksanaHeaderText)
          .text(
            pdfSafeText(`RSUD BAYU ASIH — INSTALASI FARMASI · ${plan.title} (${plan.periodLabel} · ${quarterTitle} ${qInfo.year})`),
            left,
            hy + 5,
            { width: contentWidth, align: 'center' }
          );
        hy += 20;
        doc.rect(left, hy, contentWidth, 16).fill(colors.headerBg);
        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor(colors.headerText)
          .text(pdfSafeText(subtitle), left, hy + 4, { width: contentWidth, align: 'center' });
        return hy + 22;
      };

      const drawTableHeader = (
        ty: number,
        cols: Array<{ label: string; width: number; align?: 'left' | 'center' }>
      ): number => {
        doc.rect(left, ty, contentWidth, 19).fill(colors.pelaksanaHeaderBg);
        let x = left;
        for (const col of cols) {
          doc.save().strokeColor(colors.cardBorder).lineWidth(0.5).rect(x, ty, col.width, 19).stroke().restore();
          doc
            .font('Helvetica-Bold')
            .fontSize(7.5)
            .fillColor(colors.pelaksanaHeaderText)
            .text(pdfSafeText(col.label), x + 3, ty + 5.5, {
              width: col.width - 6,
              align: col.align || 'center',
            });
          x += col.width;
        }
        return ty + 19;
      };

      let ry = drawRecapHeader(
        `REKAPITULASI PENUGASAN PER UNIT / DEPO (${recap.totalUnits} UNIT · ${recap.uniquePersonnelCount} PERSONIL UNIK)`
      );

      const unitCols: Array<{ label: string; width: number; align?: 'left' | 'center' }> = [
        { label: 'No', width: 28 * scaleW, align: 'center' },
        { label: 'Kol', width: 32 * scaleW, align: 'center' },
        { label: 'Unit / Seksi', width: 120 * scaleW, align: 'center' },
        { label: 'Penanggung Jawab', width: 110 * scaleW, align: 'center' },
        { label: 'Pelaksana', width: 52 * scaleW, align: 'center' },
        { label: 'Orientasi', width: 52 * scaleW, align: 'center' },
        { label: 'Unik', width: 42 * scaleW, align: 'center' },
        { label: 'Daftar Personil', width: 354 * scaleW, align: 'left' },
      ];
      ry = drawTableHeader(ry, unitCols);

      recap.unitRows.forEach((ur, idx) => {
        const rowVals = [
          String(idx + 1),
          String(ur.columnIndex),
          ur.unitTitle,
          ur.pjName,
          String(ur.pelaksanaCount),
          String(ur.orientasiCount),
          String(ur.uniqueCount),
          ur.memberList,
        ];
        let neededH = 16;
        rowVals.forEach((val, cIdx) => {
          doc.font(cIdx === 2 ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.2);
          const h = doc.heightOfString(pdfSafeText(val), { width: unitCols[cIdx].width - 6 });
          if (h + 6 > neededH) neededH = h + 6;
        });
        if (ry + neededH > maxY) {
          doc.addPage();
          ry = drawRecapHeader('REKAPITULASI PER UNIT / DEPO (LANJUTAN)');
          ry = drawTableHeader(ry, unitCols);
        }
        const bg = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
        let x = left;
        rowVals.forEach((val, cIdx) => {
          const col = unitCols[cIdx];
          doc.save().rect(x, ry, col.width, neededH).fillAndStroke(bg, '#CBD5E1').restore();
          doc.font(cIdx === 2 || cIdx === 6 ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.2);
          const textH = doc.heightOfString(pdfSafeText(val), { width: col.width - 6 });
          const textY = ry + Math.max(3, (neededH - textH) / 2);
          doc.fillColor('#0F172A').text(pdfSafeText(val), x + 3, textY, {
            width: col.width - 6,
            align: col.align || 'center',
          });
          x += col.width;
        });
        ry += neededH;
      });

      // Summary Person Table on New Page
      doc.addPage();
      ry = drawRecapHeader(
        `REKAPITULASI PENUGASAN PER NAMA PEGAWAI (${recap.uniquePersonnelCount} PERSONIL UNIK · ${recap.totalAssignmentsCount} TOTAL PENUGASAN)`
      );

      const personCols: Array<{ label: string; width: number; align?: 'left' | 'center' }> = [
        { label: 'No', width: 28 * scaleW, align: 'center' },
        { label: 'Nama Pegawai', width: 155 * scaleW, align: 'center' },
        { label: 'Jml Tugas', width: 52 * scaleW, align: 'center' },
        { label: 'Peran', width: 115 * scaleW, align: 'center' },
        { label: 'Unit / Sub-Unit Penugasan', width: 300 * scaleW, align: 'left' },
        { label: 'Catatan Jadwal', width: 140 * scaleW, align: 'left' },
      ];
      ry = drawTableHeader(ry, personCols);

      recap.personRows.forEach((pr, idx) => {
        const rowVals = [
          String(idx + 1),
          pr.displayName,
          String(pr.assignmentCount),
          pr.roles.join(', '),
          pr.unitSummary,
          pr.notes,
        ];
        let neededH = 16;
        rowVals.forEach((val, cIdx) => {
          doc.font(cIdx === 1 || cIdx === 2 ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.2);
          const h = doc.heightOfString(pdfSafeText(val), { width: personCols[cIdx].width - 6 });
          if (h + 6 > neededH) neededH = h + 6;
        });
        if (ry + neededH > maxY) {
          doc.addPage();
          ry = drawRecapHeader('REKAPITULASI PENUGASAN PER NAMA PEGAWAI (LANJUTAN)');
          ry = drawTableHeader(ry, personCols);
        }
        const bg = pr.assignmentCount > 1 ? '#FFFBEB' : idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
        let x = left;
        rowVals.forEach((val, cIdx) => {
          const col = personCols[cIdx];
          doc.save().rect(x, ry, col.width, neededH).fillAndStroke(bg, '#CBD5E1').restore();
          doc.font(cIdx === 1 || cIdx === 2 ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.2);
          const textH = doc.heightOfString(pdfSafeText(val), { width: col.width - 6 });
          const textY = ry + Math.max(3, (neededH - textH) / 2);
          doc
            .fillColor(cIdx === 2 && pr.assignmentCount > 1 ? '#B45309' : '#0F172A')
            .text(pdfSafeText(val), x + 3, textY, {
              width: col.width - 6,
              align: col.align || 'center',
            });
          x += col.width;
        });
        ry += neededH;
      });
    }
  );
}

function decodeHtmlEntitiesServer(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function stripTagsToPlainText(html: string): string {
  return decodeHtmlEntitiesServer(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

type NotulenPdfBlock =
  | { type: 'paragraph'; text: string; align: 'left' | 'center' | 'right' | 'justify'; indent: number }
  | { type: 'listItem'; prefix: string; text: string; indentLevel?: number }
  | { type: 'tableRow'; cells: string[] }
  | { type: 'hr' };

function parseNotulenHtmlToPdfBlocks(html: string): NotulenPdfBlock[] {
  const blocks: NotulenPdfBlock[] = [];
  const safe = sanitizeNotulenBodyHtmlServer(html);
  // Extract top-level tables, lists, paragraphs, and hr cleanly
  const tokenRegex =
    /<table\b[^>]*>([\s\S]*?)<\/table>|<ol\b([^>]*)>([\s\S]*?)<\/ol>|<ul\b[^>]*>([\s\S]*?)<\/ul>|<hr\s*\/?>|<(p|div)\b([^>]*)>([\s\S]*?)<\/\5>/gi;

  const pushNestedListItems = (innerHtml: string, basePrefix: string, baseLevel: number) => {
    const nestedRegex = /<(ul|ol)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
    const firstNestedIdx = innerHtml.search(nestedRegex);
    const mainSegment = firstNestedIdx >= 0 ? innerHtml.slice(0, firstNestedIdx) : innerHtml;
    const mainText = stripTagsToPlainText(mainSegment);
    if (mainText) {
      blocks.push({ type: 'listItem', prefix: basePrefix, text: mainText, indentLevel: baseLevel });
    }
    if (firstNestedIdx >= 0) {
      let nMatch: RegExpExecArray | null;
      while ((nMatch = nestedRegex.exec(innerHtml)) !== null) {
        const subTag = nMatch[1].toLowerCase();
        const subAttrs = nMatch[2] || '';
        const subTypeMatch = /\btype\s*=\s*"([aAiI1])"/i.exec(subAttrs);
        const subListType = subTypeMatch?.[1] || '1';
        const subLis = Array.from(nMatch[3].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi));
        subLis.forEach((slm, sIdx) => {
          const subPrefix =
            subTag === 'ul'
              ? '•'
              : subListType === 'a'
                ? `${String.fromCharCode(97 + (sIdx % 26))}.`
                : `${sIdx + 1}.`;
          const subText = stripTagsToPlainText(slm[1]);
          if (subText) {
            blocks.push({
              type: 'listItem',
              prefix: subPrefix,
              text: subText,
              indentLevel: baseLevel + 1,
            });
          }
        });
      }
    }
  };

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(safe)) !== null) {
    if (match.index > lastIndex) {
      const gap = stripTagsToPlainText(safe.slice(lastIndex, match.index));
      if (gap) {
        blocks.push({ type: 'paragraph', text: gap, align: 'justify', indent: 24 });
      }
    }
    lastIndex = tokenRegex.lastIndex;

    if (match[1] !== undefined) {
      // Table
      const rowMatches = Array.from(match[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi));
      for (const rm of rowMatches) {
        const cellMatches = Array.from(rm[1].matchAll(/<(td|th)\b[^>]*>([\s\S]*?)<\/\1>/gi));
        const cells = cellMatches.map((cm) => stripTagsToPlainText(cm[2]));
        if (cells.some(Boolean)) {
          blocks.push({ type: 'tableRow', cells });
        }
      }
    } else if (match[3] !== undefined) {
      // Ordered list
      const listAttrs = match[2] || '';
      const typeMatch = /\btype\s*=\s*"([aAiI1])"/i.exec(listAttrs);
      const listType = typeMatch?.[1] || '1';
      const liMatches = Array.from(match[3].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi));
      liMatches.forEach((lm, idx) => {
        const prefix =
          listType === 'a'
            ? `${String.fromCharCode(97 + (idx % 26))}.`
            : listType === 'A'
              ? `${String.fromCharCode(65 + (idx % 26))}.`
              : `${idx + 1}.`;
        pushNestedListItems(lm[1], prefix, 0);
      });
    } else if (match[4] !== undefined) {
      // Unordered list
      const liMatches = Array.from(match[4].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi));
      liMatches.forEach((lm) => {
        pushNestedListItems(lm[1], '•', 0);
      });
    } else if (match[5] !== undefined) {
      // Paragraph or div
      const attrs = match[6] || '';
      const alignMatch = /\btext-align\s*:\s*(left|center|right|justify)/i.exec(attrs);
      const align = (alignMatch?.[1]?.toLowerCase() || 'justify') as
        | 'left'
        | 'center'
        | 'right'
        | 'justify';
      const text = stripTagsToPlainText(match[7] || '');
      if (text) {
        const indent = align === 'justify' || align === 'left' ? 24 : 0;
        blocks.push({ type: 'paragraph', text, align, indent });
      }
    } else {
      blocks.push({ type: 'hr' });
    }
  }

  if (lastIndex < safe.length) {
    const tail = stripTagsToPlainText(safe.slice(lastIndex));
    if (tail) {
      blocks.push({ type: 'paragraph', text: tail, align: 'justify', indent: 24 });
    }
  }

  if (blocks.length === 0) {
    const plain = stripTagsToPlainText(safe);
    if (plain) {
      blocks.push({ type: 'paragraph', text: plain, align: 'justify', indent: 24 });
    }
  }

  return blocks;
}

function drawKopCrestVector(doc: PDFKit.PDFDocument, x: number, y: number, size: number) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  doc.save();
  // Shield outer body
  doc
    .moveTo(cx - size * 0.36, y + size * 0.14)
    .lineTo(cx + size * 0.36, y + size * 0.14)
    .lineTo(cx + size * 0.32, y + size * 0.62)
    .quadraticCurveTo(cx, y + size * 0.94, cx, y + size * 0.94)
    .quadraticCurveTo(cx, y + size * 0.94, cx - size * 0.32, y + size * 0.62)
    .closePath()
    .fillAndStroke('#14532D', '#D97706');

  // Inner emblem banner
  doc
    .rect(cx - size * 0.25, y + size * 0.28, size * 0.5, size * 0.14)
    .fillAndStroke('#DC2626', '#FDE047');

  // Cross / Medical mark
  doc.rect(cx - size * 0.06, y + size * 0.48, size * 0.12, size * 0.28).fill('#FACC15');
  doc.rect(cx - size * 0.14, y + size * 0.56, size * 0.28, size * 0.12).fill('#FACC15');
  doc.restore();
}

async function buildNotulenLetterPdfBuffer(letter: NotulenLetterRecord): Promise<Buffer> {
  return renderPdfBuffer(
    {
      size: 'A4',
      layout: 'portrait',
      margins: { top: 34, bottom: 44, left: 52, right: 48 },
      info: {
        Title: pdfSafeText(letter.hal || 'Surat RSUD Bayu Asih'),
        Author: pdfSafeText(letter.kop.instansiName || 'RSUD Bayu Asih Kabupaten Purwakarta'),
      },
    },
    (doc) => {
      const pageW = doc.page.width;
      const pageH = doc.page.height;
      const left = doc.page.margins.left;
      const rightMargin = doc.page.margins.right;
      const contentW = pageW - left - rightMargin;
      const maxY = pageH - doc.page.margins.bottom - 14;
      const basePt = letter.fontSizePt === 11 ? 10.5 : 11.5;

      const drawFooterOnPage = () => {
        if (!letter.footerNote.trim()) return;
        const fy = pageH - 34;
        doc.save();
        doc.strokeColor('#64748B').lineWidth(0.6).moveTo(left, fy).lineTo(left + contentW, fy).stroke();
        doc
          .font('Times-Italic')
          .fontSize(7.5)
          .fillColor('#334155')
          .text(pdfSafeText(letter.footerNote), left, fy + 4, {
            width: contentW,
            align: 'center',
          });
        doc.restore();
      };

      const drawSignatureBlock = (startY: number): number => {
        let sy = startY;
        if (sy + 96 > maxY) {
          drawFooterOnPage();
          doc.addPage();
          sy = doc.page.margins.top + 8;
        }
        const sigX = left + contentW * 0.48;
        const sigW = contentW * 0.52;
        if (letter.signerTitle.trim()) {
          doc
            .font('Times-Roman')
            .fontSize(basePt)
            .fillColor('#0F172A')
            .text(pdfSafeText(letter.signerTitle), sigX, sy, { width: sigW, align: 'left' });
          sy = doc.y + 42;
        } else {
          sy += 42;
        }
        if (letter.signerName.trim()) {
          doc
            .font('Times-Bold')
            .fontSize(basePt)
            .fillColor('#0F172A')
            .text(pdfSafeText(letter.signerName), sigX, sy, {
              width: sigW,
              align: 'left',
              underline: true,
            });
          sy = doc.y + 2;
        }
        if (letter.signerNip.trim()) {
          doc
            .font('Times-Roman')
            .fontSize(basePt - 0.5)
            .fillColor('#0F172A')
            .text(pdfSafeText(letter.signerNip), sigX, sy, { width: sigW, align: 'left' });
          sy = doc.y + 6;
        }
        return sy;
      };

      // --- 1. KOP SURAT ---
      let y = doc.page.margins.top;
      const kop = letter.kop;
      const officialBannerPath = path.join(
        process.cwd(),
        'public',
        'assets',
        'aistudio',
        'KOP_BAYU_ASIH.PDF_7f8b2939.png'
      );

      let usedBannerImage = false;
      if (kop.logoVariant === 'official_banner' && fs.existsSync(officialBannerPath)) {
        try {
          // Ukuran Baku KOP Surat: 170mm x 39mm (482pt x 111pt)
          const kopW = Math.min(contentW, 482);
          const kopH = Math.round(kopW * (176 / 767));
          const kopX = left + (contentW - kopW) / 2;
          doc.image(officialBannerPath, kopX, y, { width: kopW, height: kopH });
          y += kopH + 10;
          usedBannerImage = true;
        } catch {
          usedBannerImage = false;
        }
      }

      if (!usedBannerImage) {
        const hasLogo = kop.logoVariant !== 'none' && kop.logoVariant !== 'official_banner';
        const logoSize = 54;
        const textStartX = hasLogo ? left + logoSize + 10 : left;
        const textW = hasLogo ? contentW - logoSize - 10 : contentW;

        if (kop.logoVariant === 'bayu_asih') {
          const logoPath = path.join(
            process.cwd(),
            'public',
            'assets',
            'aistudio',
            'Logo_Instalasi_Farmasi_Rumah_Sakit__1__444cc1d3.png'
          );
          if (fs.existsSync(logoPath)) {
            try {
              doc.image(logoPath, left, y + 4, { width: logoSize, height: logoSize });
            } catch {
              drawKopCrestVector(doc, left, y + 4, logoSize);
            }
          } else {
            drawKopCrestVector(doc, left, y + 4, logoSize);
          }
        } else if (kop.logoVariant === 'purwakarta') {
          drawKopCrestVector(doc, left, y + 4, logoSize);
        }

        let ky = y;
        if (kop.instansiParent.trim()) {
          doc
            .font('Times-Bold')
            .fontSize(12)
            .fillColor('#0F172A')
            .text(pdfSafeText(kop.instansiParent.toUpperCase()), textStartX, ky, {
              width: textW,
              align: 'center',
            });
          ky = doc.y + 1;
        }
        if (kop.instansiName.trim()) {
          doc
            .font('Times-Bold')
            .fontSize(14.5)
            .fillColor('#0F172A')
            .text(pdfSafeText(kop.instansiName.toUpperCase()), textStartX, ky, {
              width: textW,
              align: 'center',
            });
          ky = doc.y + 1;
        }
        if (kop.unitName.trim()) {
          doc
            .font('Times-Bold')
            .fontSize(11.5)
            .fillColor('#0F172A')
            .text(pdfSafeText(kop.unitName.toUpperCase()), textStartX, ky, {
              width: textW,
              align: 'center',
            });
          ky = doc.y + 1;
        }
        const contactLines = [kop.address, kop.contactLine, kop.websiteLine]
          .map((s) => s.trim())
          .filter(Boolean);
        for (const cl of contactLines) {
          doc
            .font('Times-Roman')
            .fontSize(9)
            .fillColor('#0F172A')
            .text(pdfSafeText(cl), textStartX, ky, { width: textW, align: 'center' });
          ky = doc.y;
        }

        y = Math.max(ky + 6, hasLogo ? y + logoSize + 10 : ky + 6);
        doc.save();
        doc.strokeColor('#0F172A').lineWidth(2.2).moveTo(left, y).lineTo(left + contentW, y).stroke();
        doc.strokeColor('#0F172A').lineWidth(0.75).moveTo(left, y + 3).lineTo(left + contentW, y + 3).stroke();
        doc.restore();
        y += 14;
      }

      // --- 2. TANGGAL SURAT ---
      if (letter.tempatTanggal.trim()) {
        doc
          .font('Times-Roman')
          .fontSize(basePt)
          .fillColor('#0F172A')
          .text(pdfSafeText(letter.tempatTanggal), left, y, { width: contentW, align: 'right' });
        y = doc.y + 8;
      }

      // --- 3. NOMOR / SIFAT / LAMPIRAN / HAL ---
      const metaRows: Array<[string, string]> = [
        ['Nomor', letter.nomor || '-'],
        ['Sifat', letter.sifat || '-'],
        ['Lampiran', letter.lampiran || '-'],
        ['Hal', letter.hal || '-'],
      ];
      const labelW = 68;
      const colonW = 12;
      const valX = left + labelW + colonW;
      const valW = contentW * 0.56;
      doc.font('Times-Roman').fontSize(basePt).fillColor('#0F172A');
      for (const [label, val] of metaRows) {
        const startMetaY = y;
        doc.font('Times-Roman').text(label, left, startMetaY, { width: labelW });
        doc.text(':', left + labelW, startMetaY, { width: colonW });
        doc.font(label === 'Hal' ? 'Times-Bold' : 'Times-Roman').text(pdfSafeText(val), valX, startMetaY, {
          width: valW,
          align: 'left',
        });
        y = doc.y + 2;
      }
      y += 10;

      // --- 4. ALAMAT TUJUAN (YTH) ---
      if (letter.kepadaYth.trim()) {
        doc
          .font('Times-Roman')
          .fontSize(basePt)
          .fillColor('#0F172A')
          .text(pdfSafeText(letter.kepadaYth), left, y, { width: contentW * 0.65 });
        y = doc.y + 1;
      }
      if (letter.kepadaDi.trim()) {
        doc.font('Times-Roman').fontSize(basePt).text('di', left, y);
        y = doc.y + 1;
        doc.text(pdfSafeText(letter.kepadaDi), left, y);
        y = doc.y + 12;
      } else {
        y += 8;
      }

      // --- 5. ISI SURAT ---
      const blocks = parseNotulenHtmlToPdfBlocks(letter.bodyHtml);
      for (const blk of blocks) {
        if (blk.type === 'hr') {
          if (y + 10 > maxY) {
            drawFooterOnPage();
            doc.addPage();
            y = doc.page.margins.top + 8;
          }
          doc.save().strokeColor('#CBD5E1').lineWidth(0.75).moveTo(left, y + 4).lineTo(left + contentW, y + 4).stroke().restore();
          y += 10;
          continue;
        }
        if (blk.type === 'paragraph') {
          doc.font('Times-Roman').fontSize(basePt);
          const h = doc.heightOfString(pdfSafeText(blk.text), {
            width: contentW,
            align: blk.align,
            indent: blk.indent,
            lineGap: 2,
          });
          if (y + h > maxY) {
            drawFooterOnPage();
            doc.addPage();
            y = doc.page.margins.top + 8;
          }
          doc
            .font('Times-Roman')
            .fontSize(basePt)
            .fillColor('#0F172A')
            .text(pdfSafeText(blk.text), left, y, {
              width: contentW,
              align: blk.align,
              indent: blk.indent,
              lineGap: 2,
            });
          y = doc.y + 6;
        } else if (blk.type === 'listItem') {
          const itemX = left + 24 + (blk.indentLevel || 0) * 16;
          const prefixW = 20;
          const textX = itemX + prefixW;
          const textW = contentW - (itemX - left) - prefixW;
          doc.font('Times-Roman').fontSize(basePt);
          const h = doc.heightOfString(pdfSafeText(blk.text), { width: textW, lineGap: 1.5 });
          if (y + h > maxY) {
            drawFooterOnPage();
            doc.addPage();
            y = doc.page.margins.top + 8;
          }
          doc.fillColor('#0F172A').text(pdfSafeText(blk.prefix), itemX, y, { width: prefixW });
          doc.text(pdfSafeText(blk.text), textX, y, { width: textW, align: 'justify', lineGap: 1.5 });
          y = doc.y + 3;
        } else if (blk.type === 'tableRow') {
          const c0 = blk.cells[0] || '';
          const c1 = blk.cells.length === 3 ? blk.cells[1] : ':';
          const c2 = blk.cells.length >= 3 ? blk.cells.slice(2).join(' ') : blk.cells[1] || '';
          const col0X = left + 24;
          const col0W = 105;
          const col1X = col0X + col0W;
          const col1W = 14;
          const col2X = col1X + col1W;
          const col2W = contentW - 24 - col0W - col1W;
          doc.font('Times-Roman').fontSize(basePt);
          const h = Math.max(
            doc.heightOfString(pdfSafeText(c0), { width: col0W }),
            doc.heightOfString(pdfSafeText(c2), { width: col2W, lineGap: 1.5 })
          );
          if (y + h > maxY) {
            drawFooterOnPage();
            doc.addPage();
            y = doc.page.margins.top + 8;
          }
          doc.fillColor('#0F172A').text(pdfSafeText(c0), col0X, y, { width: col0W });
          doc.text(pdfSafeText(c1), col1X, y, { width: col1W });
          doc.text(pdfSafeText(c2), col2X, y, { width: col2W, lineGap: 1.5 });
          y = doc.y + 4;
        }
      }

      // --- 6. PENUTUP ---
      if (letter.closingText.trim()) {
        doc.font('Times-Roman').fontSize(basePt);
        const h = doc.heightOfString(pdfSafeText(letter.closingText), {
          width: contentW,
          indent: 24,
          lineGap: 2,
        });
        if (y + h > maxY) {
          drawFooterOnPage();
          doc.addPage();
          y = doc.page.margins.top + 8;
        }
        doc
          .fillColor('#0F172A')
          .text(pdfSafeText(letter.closingText), left, y + 2, {
            width: contentW,
            indent: 24,
            align: 'justify',
            lineGap: 2,
          });
        y = doc.y + 14;
      }

      // --- 7. TANDA TANGAN & TEMBUSAN ---
      y = drawSignatureBlock(y);

      if (letter.tembusan.length > 0) {
        if (y + 30 > maxY) {
          drawFooterOnPage();
          doc.addPage();
          y = doc.page.margins.top + 8;
        }
        doc.font('Times-Roman').fontSize(basePt - 1).fillColor('#0F172A').text('Tembusan:', left, y);
        y = doc.y + 2;
        letter.tembusan.forEach((t, idx) => {
          doc.text(pdfSafeText(`${idx + 1}. ${t}`), left + 4, y, { width: contentW * 0.7 });
          y = doc.y + 1;
        });
      }

      drawFooterOnPage();

      // --- 8. LAMPIRAN I: JADWAL KEGIATAN (OPSIONAL) ---
      if (letter.includeScheduleAttachment && letter.scheduleRows.length > 0) {
        doc.addPage();
        let ay = doc.page.margins.top;
        const drawAttachMeta = (lampTitle: string) => {
          const rows: Array<[string, string]> = [
            [lampTitle, letter.hal.replace(/\n+/g, ' ')],
            ['Nomor', letter.nomor || '-'],
            ['Tanggal', letter.tempatTanggal.replace(/^Purwakarta,\s*/i, '') || '-'],
          ];
          doc.font('Times-Roman').fontSize(9.5).fillColor('#0F172A');
          for (const [lb, vl] of rows) {
            const sy = ay;
            doc.text(lb, left, sy, { width: 78 });
            doc.text(':', left + 78, sy, { width: 10 });
            doc.text(pdfSafeText(vl), left + 88, sy, { width: contentW - 88 });
            ay = doc.y + 1.5;
          }
          ay += 10;
        };

        drawAttachMeta('Lampiran I');
        if (letter.scheduleAttachmentTitle.trim()) {
          doc
            .font('Times-Bold')
            .fontSize(11)
            .fillColor('#0F172A')
            .text(pdfSafeText(letter.scheduleAttachmentTitle.toUpperCase()), left, ay, {
              width: contentW,
              align: 'center',
            });
          ay = doc.y + 12;
        }

        const schCols = [
          { label: 'No', width: 28, align: 'center' as const },
          { label: 'Hari / Tanggal', width: 92, align: 'left' as const },
          { label: 'Waktu', width: 76, align: 'center' as const },
          { label: 'Kegiatan / Materi', width: 144, align: 'left' as const },
          { label: 'Pemateri / PIC', width: 80, align: 'left' as const },
          { label: 'Keterangan', width: contentW - (28 + 92 + 76 + 144 + 80), align: 'left' as const },
        ];

        const drawSchHeader = () => {
          let hx = left;
          const hh = 22;
          for (const col of schCols) {
            doc.save().rect(hx, ay, col.width, hh).fillAndStroke('#E2E8F0', '#334155').restore();
            doc
              .font('Times-Bold')
              .fontSize(8.5)
              .fillColor('#0F172A')
              .text(col.label, hx + 4, ay + 6, { width: col.width - 8, align: 'center' });
            hx += col.width;
          }
          ay += hh;
        };

        drawSchHeader();
        letter.scheduleRows.forEach((row, idx) => {
          const vals = [
            String(idx + 1),
            row.hariTanggal,
            row.waktu,
            row.kegiatan,
            row.pemateri,
            row.keterangan,
          ];
          doc.font('Times-Roman').fontSize(8.5);
          const neededH = Math.max(
            20,
            ...vals.map(
              (v, i) => doc.heightOfString(pdfSafeText(v || '-'), { width: schCols[i].width - 8 }) + 8
            )
          );
          if (ay + neededH > maxY) {
            drawFooterOnPage();
            doc.addPage();
            ay = doc.page.margins.top;
            drawSchHeader();
          }
          let rx = left;
          vals.forEach((v, i) => {
            const col = schCols[i];
            doc.save().rect(rx, ay, col.width, neededH).stroke('#475569').restore();
            doc
              .font('Times-Roman')
              .fontSize(8.5)
              .fillColor('#0F172A')
              .text(pdfSafeText(v || ''), rx + 4, ay + 4, {
                width: col.width - 8,
                align: col.align,
              });
            rx += col.width;
          });
          ay += neededH;
        });

        if (letter.scheduleAttachmentNote.trim()) {
          ay += 10;
          doc.font('Times-Bold').fontSize(9.5).fillColor('#0F172A').text('Keterangan:', left, ay);
          ay = doc.y + 2;
          doc
            .font('Times-Roman')
            .fontSize(9)
            .text(pdfSafeText(letter.scheduleAttachmentNote), left, ay, { width: contentW });
          ay = doc.y + 12;
        } else {
          ay += 14;
        }
        drawSignatureBlock(ay);
        drawFooterOnPage();
      }

      // --- 9. LAMPIRAN II: DAFTAR PESERTA / UNDANGAN (OPSIONAL) ---
      if (letter.includeParticipantsAttachment && letter.participantsRows.length > 0) {
        doc.addPage();
        let py = doc.page.margins.top;
        const lampLabel = letter.includeScheduleAttachment ? 'Lampiran II' : 'Lampiran I';
        const metaRows: Array<[string, string]> = [
          [lampLabel, letter.hal.replace(/\n+/g, ' ')],
          ['Nomor', letter.nomor || '-'],
          ['Tanggal', letter.tempatTanggal.replace(/^Purwakarta,\s*/i, '') || '-'],
        ];
        doc.font('Times-Roman').fontSize(9.5).fillColor('#0F172A');
        for (const [lb, vl] of metaRows) {
          const sy = py;
          doc.text(lb, left, sy, { width: 78 });
          doc.text(':', left + 78, sy, { width: 10 });
          doc.text(pdfSafeText(vl), left + 88, sy, { width: contentW - 88 });
          py = doc.y + 1.5;
        }
        py += 10;

        if (letter.participantsAttachmentTitle.trim()) {
          doc
            .font('Times-Bold')
            .fontSize(11)
            .fillColor('#0F172A')
            .text(pdfSafeText(letter.participantsAttachmentTitle.toUpperCase()), left, py, {
              width: contentW,
              align: 'center',
            });
          py = doc.y + 10;
        }

        if (letter.participantsGroupLabel.trim()) {
          doc.font('Times-Bold').fontSize(9.5).text(pdfSafeText(letter.participantsGroupLabel), left, py);
          py = doc.y + 2;
        }
        if (letter.participantsGroupDates.trim()) {
          doc.font('Times-Roman').fontSize(9).text(pdfSafeText(letter.participantsGroupDates), left, py);
          py = doc.y + 2;
        }
        if (letter.participantsGroupLink.trim()) {
          doc
            .font('Times-Roman')
            .fontSize(9)
            .fillColor('#1D4ED8')
            .text(pdfSafeText(`Tautan / Link : ${letter.participantsGroupLink}`), left, py);
          py = doc.y + 6;
        } else {
          py += 4;
        }

        const prtCols = [
          { label: 'No', width: 32, align: 'center' as const },
          { label: 'Nama Lengkap', width: 195, align: 'left' as const },
          { label: 'NIP', width: 115, align: 'center' as const },
          { label: 'Unit Kerja', width: contentW - (32 + 195 + 115), align: 'center' as const },
        ];

        const drawPrtHeader = () => {
          let hx = left;
          const hh = 24;
          for (const col of prtCols) {
            doc.save().rect(hx, py, col.width, hh).fillAndStroke('#E2E8F0', '#334155').restore();
            doc
              .font('Times-Bold')
              .fontSize(9)
              .fillColor('#0F172A')
              .text(col.label, hx + 4, py + 7, { width: col.width - 8, align: 'center' });
            hx += col.width;
          }
          py += hh;
        };

        drawPrtHeader();
        letter.participantsRows.forEach((row, idx) => {
          const vals = [String(idx + 1), row.namaLengkap, row.nip || '-', row.unitKerja || '-'];
          doc.font('Times-Roman').fontSize(9);
          const neededH = Math.max(
            22,
            ...vals.map(
              (v, i) => doc.heightOfString(pdfSafeText(v), { width: prtCols[i].width - 8 }) + 10
            )
          );
          if (py + neededH > maxY) {
            drawFooterOnPage();
            doc.addPage();
            py = doc.page.margins.top;
            drawPrtHeader();
          }
          let rx = left;
          vals.forEach((v, i) => {
            const col = prtCols[i];
            doc.save().rect(rx, py, col.width, neededH).stroke('#475569').restore();
            doc.font('Times-Roman').fontSize(9).fillColor('#0F172A');
            const th = doc.heightOfString(pdfSafeText(v), { width: col.width - 8 });
            const ty = py + Math.max(4, (neededH - th) / 2);
            doc.text(pdfSafeText(v), rx + 4, ty, {
              width: col.width - 8,
              align: col.align,
            });
            rx += col.width;
          });
          py += neededH;
        });

        py += 16;
        drawSignatureBlock(py);
        drawFooterOnPage();
      }
    }
  );
}

async function buildUmanPackagePdfBuffer(pkg: UmanPackageRecord): Promise<Buffer> {
  const officialBannerPath = path.join(
    process.cwd(),
    'public',
    'assets',
    'aistudio',
    'KOP_BAYU_ASIH.PDF_7f8b2939.png'
  );

  const pdfBuffersToMerge: Buffer[] = [];

  const appendPdfIfValid = async (fileName: string) => {
    const safe = path.basename(fileName || '');
    if (!safe) return;
    const diskPath = path.join(UMAN_FILES_DIR, safe);
    if (!fs.existsSync(diskPath)) return;
    if (path.extname(safe).toLowerCase() !== '.pdf') return;
    try {
      pdfBuffersToMerge.push(fs.readFileSync(diskPath));
    } catch {
      // ignore unreadable pdf
    }
  };

  // Optional: if user attached an external PDF for Undangan and wants it merged first
  const hasUndanganExternalPdf =
    pkg.includeUndanganInExport &&
    pkg.undanganAttachmentFile?.fileName &&
    path.extname(pkg.undanganAttachmentFile.fileName).toLowerCase() === '.pdf';

  if (hasUndanganExternalPdf && pkg.undanganAttachmentFile) {
    await appendPdfIfValid(pkg.undanganAttachmentFile.fileName);
  }

  const corePdf = await renderPdfBuffer(
    {
      size: 'A4',
      layout: 'portrait',
      margins: { top: 34, bottom: 44, left: 52, right: 48 },
      info: {
        Title: pdfSafeText(`UMAN - ${pkg.title}`),
        Author: 'Instalasi Farmasi RSUD Bayu Asih Kabupaten Purwakarta',
      },
    },
    (doc) => {
      const pageW = doc.page.width;
      const pageH = doc.page.height;
      const left = doc.page.margins.left;
      const rightMargin = doc.page.margins.right;
      const contentW = pageW - left - rightMargin;
      const maxY = pageH - doc.page.margins.bottom - 14;
      let startedAnyPage = false;

      const startPage = () => {
        if (startedAnyPage) {
          doc.addPage();
        }
        startedAnyPage = true;
        return doc.page.margins.top;
      };

      const drawOfficialKop = (startY: number): number => {
        if (fs.existsSync(officialBannerPath)) {
          try {
            // Ukuran Baku KOP Surat: 170mm x 39mm (482pt x 111pt)
            const kopW = Math.min(contentW, 482);
            const kopH = Math.round(kopW * (176 / 767));
            const kopX = left + (contentW - kopW) / 2;
            doc.image(officialBannerPath, kopX, startY, { width: kopW, height: kopH });
            return startY + kopH + 10;
          } catch {
            // fallback text header
          }
        }
        doc
          .font('Times-Bold')
          .fontSize(13)
          .fillColor('#0F172A')
          .text('PEMERINTAH KABUPATEN PURWAKARTA - RSUD "BAYU ASIH"', left, startY, {
            width: contentW,
            align: 'center',
          });
        return doc.y + 10;
      };

      const drawSectionFooter = (footerText: string) => {
        const clean = footerText.trim();
        if (!clean) return;
        const fy = pageH - 34;
        doc.save();
        doc.strokeColor('#CBD5E1').lineWidth(0.6).moveTo(left, fy).lineTo(left + contentW, fy).stroke();
        doc
          .font('Helvetica')
          .fontSize(7.5)
          .fillColor('#64748B')
          .text(pdfSafeText(clean), left, fy + 4, { width: contentW, align: 'center' });
        doc.restore();
      };

      // ==========================================================
      // 1. UNDANGAN RAPAT (unless replaced by attached PDF undangan)
      // ==========================================================
      if (pkg.includeUndanganInExport && !hasUndanganExternalPdf) {
        let y = startPage();
        if (
          pkg.undanganAttachmentFile?.fileName &&
          /\.(png|jpg|jpeg)$/i.test(pkg.undanganAttachmentFile.fileName)
        ) {
          const imgInfo = loadEmbeddableImageFromDir(
            UMAN_FILES_DIR,
            pkg.undanganAttachmentFile.fileName
          );
          if (imgInfo) {
            doc.image(imgInfo.buffer, left, y, {
              fit: [contentW, maxY - y],
              align: 'center',
              valign: 'center',
            });
            drawSectionFooter(pkg.undangan.footerNote);
          }
        } else {
          y = drawOfficialKop(y);
          const u = pkg.undangan;
          if (u.tempatTanggal.trim()) {
            doc
              .font('Helvetica')
              .fontSize(10.5)
              .fillColor('#0F172A')
              .text(pdfSafeText(u.tempatTanggal), left, y, { width: contentW, align: 'right' });
            y = doc.y + 10;
          }

          const metaRows: Array<[string, string]> = [
            ['Nomor', u.nomor || '-'],
            ['Sifat', u.sifat || '-'],
            ['Lampiran', u.lampiran || '-'],
            ['Hal', u.hal || 'Undangan Rapat'],
          ];
          doc.font('Helvetica').fontSize(10.5).fillColor('#0F172A');
          for (const [label, val] of metaRows) {
            const sy = y;
            doc.text(label, left, sy, { width: 72 });
            doc.text(':', left + 72, sy, { width: 12 });
            doc.text(pdfSafeText(val), left + 84, sy, { width: contentW - 84 });
            y = doc.y + 2;
          }
          y += 12;

          if (u.kepadaYth.trim()) {
            doc.font('Helvetica').fontSize(10.5).text(pdfSafeText(u.kepadaYth), left, y, {
              width: contentW * 0.7,
            });
            y = doc.y + 1;
          }
          if (u.kepadaDi.trim()) {
            doc.text('di', left, y);
            y = doc.y + 1;
            doc.text(pdfSafeText(u.kepadaDi), left, y);
            y = doc.y + 14;
          } else {
            y += 10;
          }

          if (u.openingText.trim()) {
            doc.text(pdfSafeText(u.openingText), left, y, {
              width: contentW,
              indent: 24,
              align: 'justify',
              lineGap: 2,
            });
            y = doc.y + 8;
          }

          const detailRows: Array<[string, string]> = [
            ['Hari', u.hari],
            ['Tanggal', u.tanggal],
            ['Waktu', u.waktu],
            ['Acara', u.acara],
            ['Tempat', u.tempat],
          ].filter((row): row is [string, string] => Boolean(row[1]?.trim()));

          for (const [lbl, val] of detailRows) {
            const sy = y;
            doc.font('Helvetica').text(lbl, left, sy, { width: 72 });
            doc.text(':', left + 72, sy, { width: 12 });
            doc.text(pdfSafeText(val), left + 84, sy, { width: contentW - 84 });
            y = doc.y + 2;
          }
          y += 10;

          if (u.closingText.trim()) {
            for (const para of u.closingText.split(/\n+/)) {
              const p = para.trim();
              if (!p) continue;
              doc.font('Helvetica').text(pdfSafeText(p), left, y, {
                width: contentW,
                indent: 24,
                align: 'justify',
                lineGap: 2,
              });
              y = doc.y + 5;
            }
            y += 12;
          }

          const sigX = left + contentW * 0.46;
          const sigW = contentW * 0.54;
          if (u.signerTitle.trim()) {
            doc.font('Helvetica').fontSize(10.5).text(pdfSafeText(u.signerTitle), sigX, y, {
              width: sigW,
            });
            y = doc.y + 42;
          }
          if (u.signerName.trim()) {
            doc
              .font('Helvetica-Bold')
              .fontSize(10.5)
              .text(pdfSafeText(u.signerName), sigX, y, { width: sigW, underline: true });
            y = doc.y + 2;
          }
          if (u.signerNip.trim()) {
            doc.font('Helvetica').fontSize(9.5).text(pdfSafeText(u.signerNip), sigX, y, {
              width: sigW,
            });
          }
          drawSectionFooter(u.footerNote);
        }
      }

      // ==========================================================
      // 2. DAFTAR HADIR RAPAT
      // ==========================================================
      if (pkg.includeAttendanceInExport) {
        let y = startPage();
        y = drawOfficialKop(y);

        doc
          .font('Helvetica-Bold')
          .fontSize(12.5)
          .fillColor('#0F172A')
          .text(pdfSafeText(pkg.attendanceTitle || 'DAFTAR HADIR RAPAT'), left, y, {
            width: contentW,
            align: 'center',
            underline: true,
          });
        y = doc.y + 2;
        if (pkg.attendanceSubtitle.trim()) {
          doc
            .font('Helvetica')
            .fontSize(9.5)
            .fillColor('#334155')
            .text(pdfSafeText(pkg.attendanceSubtitle), left, y, {
              width: contentW,
              align: 'center',
            });
          y = doc.y + 10;
        } else {
          y += 8;
        }

        const attMeta: Array<[string, string]> = [
          ['Hari / Tanggal', pkg.attendanceHariTanggal || '-'],
          ['Waktu', pkg.attendanceWaktu || '-'],
          ['Tempat', pkg.attendanceTempat || '-'],
          ['Acara / Judul Rapat', pkg.attendanceAcara || pkg.title],
          ['Pimpinan Rapat', pkg.attendancePimpinan || '-'],
          ['Jumlah Peserta', `${pkg.attendanceRows.length} peserta`],
        ];
        for (const [lbl, val] of attMeta) {
          const sy = y;
          doc.font('Helvetica').fontSize(9.5).fillColor('#0F172A').text(lbl, left, sy, { width: 112 });
          doc.text(':', left + 112, sy, { width: 10 });
          doc
            .font(lbl === 'Acara / Judul Rapat' ? 'Helvetica-Bold' : 'Helvetica')
            .text(pdfSafeText(val), left + 122, sy, { width: contentW - 122 });
          y = doc.y + 2;
        }
        y += 10;

        const attCols = [
          { label: 'NO', width: 28, align: 'center' as const },
          { label: 'NAMA PESERTA', width: 134, align: 'left' as const },
          { label: 'JABATAN', width: 84, align: 'left' as const },
          { label: 'UNIT / DEPO', width: 94, align: 'left' as const },
          { label: 'TANDA TANGAN', width: contentW - (28 + 134 + 84 + 94), align: 'center' as const },
        ];

        const drawAttHeader = () => {
          let hx = left;
          const hh = 26;
          for (const col of attCols) {
            doc.save().rect(hx, y, col.width, hh).fillAndStroke('#F1F5F9', '#0F172A').restore();
            doc
              .font('Helvetica-Bold')
              .fontSize(8.5)
              .fillColor('#0F172A')
              .text(col.label, hx + 3, y + 8, { width: col.width - 6, align: 'center' });
            hx += col.width;
          }
          y += hh;
        };

        drawAttHeader();
        pkg.attendanceRows.forEach((row, idx) => {
          const vals = [
            String(idx + 1),
            row.namaPeserta || '-',
            row.jabatan || '-',
            row.unitDepo || '-',
            '',
          ];
          doc.font('Helvetica').fontSize(8.5);
          const neededH = Math.max(
            52,
            ...vals.map((v, i) =>
              v ? doc.heightOfString(pdfSafeText(v), { width: attCols[i].width - 8 }) + 16 : 52
            )
          );
          if (y + neededH > maxY) {
            drawSectionFooter(pkg.attendanceFooterNote);
            doc.addPage();
            y = doc.page.margins.top;
            drawAttHeader();
          }
          let rx = left;
          vals.forEach((v, i) => {
            const col = attCols[i];
            doc.save().rect(rx, y, col.width, neededH).stroke('#334155').restore();
            if (i === 4) {
              if (row.signatureDataUrl) {
                try {
                  const b64 = row.signatureDataUrl.split(',')[1] || '';
                  const imgBuf = Buffer.from(b64, 'base64');
                  doc.image(imgBuf, rx + 5, y + 4, {
                    fit: [col.width - 10, neededH - 8],
                    align: 'center',
                    valign: 'center',
                  });
                } catch {
                  // Leave cell blank for manual wet signature on decode failure
                }
              }
            } else {
              doc.font('Helvetica').fontSize(8.5).fillColor('#0F172A');
              const th = doc.heightOfString(pdfSafeText(v), { width: col.width - 8 });
              const ty = y + Math.max(6, (neededH - th) / 2);
              doc.text(pdfSafeText(v), rx + 4, ty, { width: col.width - 8, align: col.align });
            }
            rx += col.width;
          });
          y += neededH;
        });

        y += 18;
        if (y + 88 > maxY) {
          drawSectionFooter(pkg.attendanceFooterNote);
          doc.addPage();
          y = doc.page.margins.top + 8;
        }
        const sigX = left + contentW * 0.5;
        const sigW = contentW * 0.5;
        if (pkg.attendanceSignerLocationDate.trim()) {
          doc.font('Helvetica').fontSize(9.5).fillColor('#0F172A').text(
            pdfSafeText(pkg.attendanceSignerLocationDate),
            sigX,
            y,
            { width: sigW, align: 'center' }
          );
          y = doc.y + 2;
        }
        if (pkg.attendanceSignerRole.trim()) {
          doc.text(pdfSafeText(pkg.attendanceSignerRole), sigX, y, { width: sigW, align: 'center' });
          y = doc.y + 38;
        } else {
          y += 38;
        }
        if (pkg.attendanceSignerName.trim()) {
          doc
            .font('Helvetica-Bold')
            .fontSize(9.5)
            .text(pdfSafeText(pkg.attendanceSignerName), sigX, y, {
              width: sigW,
              align: 'center',
              underline: true,
            });
        }
        drawSectionFooter(pkg.attendanceFooterNote);
      }

      // ==========================================================
      // 3. NOTULEN RAPAT
      // ==========================================================
      if (pkg.includeNotulenInExport) {
        let y = startPage();
        y = drawOfficialKop(y);

        doc
          .font('Helvetica-Bold')
          .fontSize(12.5)
          .fillColor('#0F172A')
          .text('NOTULEN', left, y, { width: contentW, align: 'center', underline: true });
        y = doc.y + 10;

        const drawNotulenMetaRow = (label: string, val: string) => {
          doc.font('Helvetica').fontSize(10).fillColor('#0F172A');
          const h = Math.max(14, doc.heightOfString(pdfSafeText(val || '-'), { width: contentW - 122 }));
          if (y + h > maxY) {
            drawSectionFooter(pkg.notulenFooterNote);
            doc.addPage();
            y = doc.page.margins.top;
          }
          const sy = y;
          doc.text(label, left, sy, { width: 112 });
          doc.text(':', left + 112, sy, { width: 10 });
          doc.text(pdfSafeText(val || '-'), left + 122, sy, { width: contentW - 122 });
          y = doc.y + 2;
        };

        drawNotulenMetaRow('Rapat', pkg.notulenRapat);
        drawNotulenMetaRow('Hari, Tanggal', pkg.notulenHariTanggal);
        drawNotulenMetaRow('Waktu Panggilan', pkg.notulenWaktuPanggilan);
        drawNotulenMetaRow('Waktu Rapat', pkg.notulenWaktuRapat);
        drawNotulenMetaRow('Acara', pkg.notulenAcara || pkg.title);

        if (pkg.notulenAnggota.length > 0) {
          const sy = y;
          doc.font('Helvetica').fontSize(10).fillColor('#0F172A');
          doc.text('Anggota Rapat', left, sy, { width: 112 });
          doc.text(':', left + 112, sy, { width: 10 });
          pkg.notulenAnggota.forEach((member, idx) => {
            if (y + 14 > maxY) {
              drawSectionFooter(pkg.notulenFooterNote);
              doc.addPage();
              y = doc.page.margins.top;
            }
            doc.text(`${idx + 1}.`, left + 122, y, { width: 18 });
            doc.text(pdfSafeText(member), left + 140, y, { width: contentW - 140 });
            y = doc.y + 1.5;
          });
          y += 4;
        }

        if (pkg.notulenKegiatan.length > 0) {
          const sy = y;
          doc.font('Helvetica').fontSize(10).fillColor('#0F172A');
          doc.text('Kegiatan Rapat', left, sy, { width: 112 });
          doc.text(':', left + 112, sy, { width: 10 });
          pkg.notulenKegiatan.forEach((item, idx) => {
            if (y + 14 > maxY) {
              drawSectionFooter(pkg.notulenFooterNote);
              doc.addPage();
              y = doc.page.margins.top;
            }
            doc.text(`${idx + 1}.`, left + 122, y, { width: 18 });
            doc.text(pdfSafeText(item), left + 140, y, { width: contentW - 140 });
            y = doc.y + 1.5;
          });
          y += 6;
        }

        const drawNotulenHtmlField = (label: string, html: string) => {
          const blocks = parseNotulenHtmlToPdfBlocks(html);
          if (blocks.length === 0) return;
          if (y + 22 > maxY) {
            drawSectionFooter(pkg.notulenFooterNote);
            doc.addPage();
            y = doc.page.margins.top;
          }
          const sy = y;
          doc.font('Helvetica').fontSize(10).fillColor('#0F172A');
          doc.text(label, left, sy, { width: 112 });
          doc.text(':', left + 112, sy, { width: 10 });

          const bodyX = left + 122;
          const bodyW = contentW - 122;
          blocks.forEach((blk) => {
            if (blk.type === 'paragraph') {
              doc.font('Helvetica').fontSize(9.8);
              const h = doc.heightOfString(pdfSafeText(blk.text), { width: bodyW, lineGap: 1.5 });
              if (y + h > maxY) {
                drawSectionFooter(pkg.notulenFooterNote);
                doc.addPage();
                y = doc.page.margins.top;
              }
              doc.text(pdfSafeText(blk.text), bodyX, y, { width: bodyW, lineGap: 1.5 });
              y = doc.y + 3;
            } else if (blk.type === 'listItem') {
              const lvl = blk.indentLevel || 0;
              const ix = bodyX + lvl * 16;
              const pw = 16;
              const tx = ix + pw;
              const tw = Math.max(120, bodyW - lvl * 16 - pw);
              doc.font('Helvetica').fontSize(9.8);
              const h = doc.heightOfString(pdfSafeText(blk.text), { width: tw, lineGap: 1.5 });
              if (y + h > maxY) {
                drawSectionFooter(pkg.notulenFooterNote);
                doc.addPage();
                y = doc.page.margins.top;
              }
              doc.text(pdfSafeText(blk.prefix), ix, y, { width: pw });
              doc.text(pdfSafeText(blk.text), tx, y, { width: tw, lineGap: 1.5 });
              y = doc.y + 2;
            } else if (blk.type === 'tableRow') {
              const line = blk.cells.join(' — ');
              doc.font('Helvetica').fontSize(9.5).text(pdfSafeText(line), bodyX, y, { width: bodyW });
              y = doc.y + 2;
            }
          });
          y += 8;
        };

        drawNotulenHtmlField('1. Pembahasan', pkg.notulenPembahasanHtml);
        drawNotulenHtmlField('2. Keputusan', pkg.notulenKeputusanHtml);

        y += 14;
        if (y + 82 > maxY) {
          drawSectionFooter(pkg.notulenFooterNote);
          doc.addPage();
          y = doc.page.margins.top + 8;
        }
        const sigX = left + contentW * 0.5;
        const sigW = contentW * 0.5;
        if (pkg.notulenSignerRole.trim()) {
          doc.font('Helvetica').fontSize(10).fillColor('#0F172A').text(
            pdfSafeText(pkg.notulenSignerRole),
            sigX,
            y,
            { width: sigW, align: 'center' }
          );
          y = doc.y + 38;
        } else {
          y += 38;
        }
        if (pkg.notulenSignerName.trim()) {
          doc.font('Helvetica-Bold').fontSize(10).text(pdfSafeText(pkg.notulenSignerName), sigX, y, {
            width: sigW,
            align: 'center',
            underline: true,
          });
        }
        drawSectionFooter(pkg.notulenFooterNote);
      }

      // ==========================================================
      // 4. DOKUMENTASI FOTO
      // ==========================================================
      if (pkg.includeDocumentationInExport && pkg.photos.length > 0) {
        let y = startPage();
        doc
          .font('Helvetica-Bold')
          .fontSize(11.5)
          .fillColor('#0F172A')
          .text(
            pdfSafeText(pkg.documentationHeading || `Dokumentasi ${pkg.title}`),
            left,
            y,
            { width: contentW }
          );
        y = doc.y + 12;

        pkg.photos.forEach((photo, idx) => {
          const img = loadEmbeddableImageFromDir(UMAN_FILES_DIR, photo.fileName);
          if (!img) return;
          const slotHeight = 290;
          if (y + slotHeight > maxY) {
            drawSectionFooter(pkg.notulenFooterNote);
            doc.addPage();
            y = doc.page.margins.top;
          }
          const imgH = photo.caption.trim() ? 255 : 272;
          try {
            doc.image(img.buffer, left, y, {
              fit: [contentW, imgH],
              align: 'center',
              valign: 'center',
            });
          } catch {
            doc
              .font('Helvetica-Oblique')
              .fontSize(9)
              .fillColor('#64748B')
              .text(`Foto ${idx + 1}: ${photo.originalName} (tidak dapat dimuat)`, left, y + 20);
          }
          y += imgH + 6;
          if (photo.caption.trim()) {
            doc
              .font('Helvetica')
              .fontSize(9)
              .fillColor('#334155')
              .text(pdfSafeText(photo.caption), left, y, { width: contentW, align: 'center' });
            y = doc.y + 12;
          } else {
            y += 10;
          }
        });
        drawSectionFooter(pkg.notulenFooterNote);
      }

      // ==========================================================
      // 5. MATERI RAPAT (Ringkasan + Gambar Materi; PDF Materi digabung pdf-lib)
      // ==========================================================
      if (pkg.includeMaterialsInExport && (pkg.materials.length > 0 || pkg.materialsSummary.trim())) {
        let y = startPage();
        y = drawOfficialKop(y);
        doc
          .font('Helvetica-Bold')
          .fontSize(12)
          .fillColor('#0F172A')
          .text('LAMPIRAN MATERI RAPAT', left, y, {
            width: contentW,
            align: 'center',
            underline: true,
          });
        y = doc.y + 10;

        if (pkg.materialsSummary.trim()) {
          doc
            .font('Helvetica')
            .fontSize(10)
            .fillColor('#0F172A')
            .text(pdfSafeText(pkg.materialsSummary), left, y, { width: contentW, lineGap: 2 });
          y = doc.y + 10;
        }

        if (pkg.materials.length > 0) {
          pkg.materials.forEach((mat, idx) => {
            if (y + 42 > maxY) {
              drawSectionFooter(pkg.notulenFooterNote);
              doc.addPage();
              y = doc.page.margins.top;
            }
            doc.font('Helvetica-Bold').fontSize(10).fillColor('#0F172A').text(
              pdfSafeText(`${idx + 1}. ${mat.title}`),
              left,
              y,
              { width: contentW }
            );
            y = doc.y + 2;
            const metaLine = [
              mat.originalName ? `Berkas: ${mat.originalName}` : '',
              mat.externalUrl ? `Tautan: ${mat.externalUrl}` : '',
            ]
              .filter(Boolean)
              .join('  |  ');
            if (metaLine) {
              doc.font('Helvetica').fontSize(9).fillColor('#334155').text(pdfSafeText(metaLine), left + 14, y, {
                width: contentW - 14,
              });
              y = doc.y + 2;
            }
            if (mat.notes.trim()) {
              doc.font('Helvetica').fontSize(9).fillColor('#475569').text(pdfSafeText(mat.notes), left + 14, y, {
                width: contentW - 14,
              });
              y = doc.y + 4;
            }

            // Embed image material directly onto PDF
            if (mat.fileName && /\.(png|jpg|jpeg)$/i.test(mat.fileName)) {
              const img = loadEmbeddableImageFromDir(UMAN_FILES_DIR, mat.fileName);
              if (img) {
                if (y + 240 > maxY) {
                  drawSectionFooter(pkg.notulenFooterNote);
                  doc.addPage();
                  y = doc.page.margins.top;
                }
                doc.image(img.buffer, left + 14, y, {
                  fit: [contentW - 14, 230],
                });
                y += 238;
              }
            }
            y += 6;
          });
        }
        drawSectionFooter(pkg.notulenFooterNote);
      }

      if (!startedAnyPage) {
        const y = startPage();
        doc
          .font('Helvetica-Bold')
          .fontSize(12)
          .text(pdfSafeText(pkg.title), left, y, { width: contentW, align: 'center' });
      }
    }
  );

  // Gather any attached PDF materials
  if (pkg.includeMaterialsInExport) {
    for (const mat of pkg.materials) {
      if (mat.fileName && path.extname(mat.fileName).toLowerCase() === '.pdf') {
        await appendPdfIfValid(mat.fileName);
      }
    }
  }

  // Merge using pdf-lib when there are external PDF attachments (Undangan PDF / Materi PDF)
  if (pdfBuffersToMerge.length === 0) {
    return corePdf;
  }

  const mergedDoc = await PdfLibDocument.create();
  if (hasUndanganExternalPdf) {
    // External undangan PDF first, then corePdf (Daftar Hadir, Notulen, Dokumentasi, Materi summary), then PDF materi
    const externalUndanganBuf = pdfBuffersToMerge[0];
    const extraMateriBufs = pdfBuffersToMerge.slice(1);
    for (const buf of [externalUndanganBuf, corePdf, ...extraMateriBufs]) {
      try {
        const src = await PdfLibDocument.load(buf, { ignoreEncryption: true });
        const copied = await mergedDoc.copyPages(src, src.getPageIndices());
        copied.forEach((p) => mergedDoc.addPage(p));
      } catch {
        // skip corrupted PDF attachment cleanly
      }
    }
  } else {
    for (const buf of [corePdf, ...pdfBuffersToMerge]) {
      try {
        const src = await PdfLibDocument.load(buf, { ignoreEncryption: true });
        const copied = await mergedDoc.copyPages(src, src.getPageIndices());
        copied.forEach((p) => mergedDoc.addPage(p));
      } catch {
        // skip corrupted PDF attachment cleanly
      }
    }
  }

  const mergedBytes = await mergedDoc.save();
  return Buffer.from(mergedBytes);
}

async function buildStockOpnameExcelBuffer(plan: StockOpnamePlanRecord): Promise<Buffer> {
  const recap = computeStockOpnameRecapServer(plan);
  const colors = resolveStockOpnameColorsServer(plan.colorConfig);
  const qInfo = inferStockOpnameQuarterAndYearServer(plan.periodLabel, plan.quarter, plan.year);
  const quarterTitle = getStockOpnameQuarterTitleServer(qInfo.quarter);
  const headerBgArgb = hexToArgbServer(colors.headerBg, 'FFF8FAFC');
  const headerBorderArgb = hexToArgbServer(colors.headerBorder, 'FF0F172A');
  const headerTextArgb = hexToArgbServer(colors.headerText, 'FF0F172A');
  const headBgArgb = hexToArgbServer(colors.headBg, 'FFE2E8F0');
  const headSubBgArgb = hexToArgbServer(colors.headSubBg, 'FFF1F5F9');
  const headTextArgb = hexToArgbServer(colors.headText, 'FF0F172A');
  const unitTitleBgDefaultArgb = hexToArgbServer(colors.unitTitleBg, 'FFE0F2FE');
  const unitTitleTextArgb = hexToArgbServer(colors.unitTitleText, 'FF0F172A');
  const pjBgArgb = hexToArgbServer(colors.pjBg, 'FFF8FAFC');
  const pelHeaderBgArgb = hexToArgbServer(colors.pelaksanaHeaderBg, 'FF1E3A8A');
  const pelHeaderTextArgb = hexToArgbServer(colors.pelaksanaHeaderText, 'FFFFFFFF');
  const pelBodyBgArgb = hexToArgbServer(colors.pelaksanaBodyBg, 'FFFEF9E7');
  const oriBodyBgArgb = hexToArgbServer(colors.orientasiBodyBg, 'FFECFDF5');
  const oriTitleTextArgb = hexToArgbServer(colors.orientasiTitleText, 'FF065F46');
  const cardBorderArgb = hexToArgbServer(colors.cardBorder, 'FFCBD5E1');
  const noteBgArgb = hexToArgbServer(colors.noteBg, 'FFFFFFFF');
  const noteBorderArgb = hexToArgbServer(colors.noteBorder, 'FF0F172A');
  const noteTextArgb = hexToArgbServer(colors.noteText, 'FF0F172A');

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Instalasi Farmasi RSUD Bayu Asih';
  workbook.created = new Date();

  const hasCustomLayout =
    Boolean(plan.headPos) ||
    Boolean(plan.notesPos) ||
    plan.units.some((u) => typeof u.posX === 'number' && typeof u.posY === 'number');

  // Build visual columns (preserving edited horizontal clusters if custom, or 5 columns if default)
  interface VisualExcelRowItem {
    kind: 'single-unit' | 'side-units' | 'notes';
    units?: StockOpnameUnitRecord[];
  }
  interface VisualExcelColumn {
    minX: number;
    maxX: number;
    items: VisualExcelRowItem[];
  }

  const visualCols: VisualExcelColumn[] = [];
  if (hasCustomLayout) {
    interface RawItem {
      kind: 'unit' | 'notes';
      unit?: StockOpnameUnitRecord;
      x: number;
      y: number;
      w: number;
    }
    const rawItems: RawItem[] = plan.units.map((u) => ({
      kind: 'unit',
      unit: u,
      x: typeof u.posX === 'number' ? u.posX : (u.columnIndex - 1) * 230 + 16,
      y: typeof u.posY === 'number' ? u.posY : 86 + u.order * 180,
      w: typeof u.width === 'number' ? u.width : 208,
    }));
    if (plan.notes.length > 0) {
      rawItems.push({
        kind: 'notes',
        x: plan.notesPos?.x ?? (plan.notesColumnIndex - 1) * 230 + 16,
        y: plan.notesPos?.y ?? 500,
        w: plan.notesPos?.width ?? 256,
      });
    }
    rawItems.sort((a, b) => a.x - b.x || a.y - b.y);
    const colBuckets: Array<{ minX: number; maxX: number; entries: RawItem[] }> = [];
    for (const item of rawItems) {
      const itemEnd = item.x + item.w;
      const targetBucket = colBuckets.find((b) => {
        const overlap = Math.min(b.maxX, itemEnd) - Math.max(b.minX, item.x);
        return overlap > 40 || Math.abs(b.minX - item.x) < 70;
      });
      if (targetBucket) {
        targetBucket.entries.push(item);
        targetBucket.minX = Math.min(targetBucket.minX, item.x);
        targetBucket.maxX = Math.max(targetBucket.maxX, itemEnd);
      } else {
        colBuckets.push({ minX: item.x, maxX: itemEnd, entries: [item] });
      }
    }
    for (const bucket of colBuckets) {
      bucket.entries.sort((a, b) => a.y - b.y || a.x - b.x);
      const items: VisualExcelRowItem[] = [];
      let idx = 0;
      while (idx < bucket.entries.length) {
        const cur = bucket.entries[idx];
        const next = bucket.entries[idx + 1];
        if (
          cur.kind === 'unit' &&
          next &&
          next.kind === 'unit' &&
          Math.abs(cur.y - next.y) <= 28 &&
          cur.unit &&
          next.unit &&
          cur.unit.subGroups.length <= 1 &&
          next.unit.subGroups.length <= 1
        ) {
          items.push({ kind: 'side-units', units: [cur.unit, next.unit] });
          idx += 2;
        } else if (cur.kind === 'unit' && cur.unit) {
          items.push({ kind: 'single-unit', units: [cur.unit] });
          idx += 1;
        } else {
          items.push({ kind: 'notes' });
          idx += 1;
        }
      }
      visualCols.push({ minX: bucket.minX, maxX: bucket.maxX, items });
    }
  } else {
    for (let c = 1; c <= 5; c += 1) {
      const colUnits = [...plan.units]
        .filter((u) => u.columnIndex === c)
        .sort((a, b) => a.order - b.order);
      const items: VisualExcelRowItem[] = colUnits.map((u) => ({
        kind: 'single-unit',
        units: [u],
      }));
      if (plan.notesColumnIndex === c && plan.notes.length > 0) {
        items.push({ kind: 'notes' });
      }
      visualCols.push({ minX: c * 220, maxX: c * 220 + 200, items });
    }
  }

  const colCount = Math.max(1, visualCols.length);
  const excelColLetter = (num: number): string => {
    let n = num;
    let s = '';
    while (n > 0) {
      const m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  };

  // Sheet 1: Bagan Visual (Dynamic N Visual Columns matching edited board or 5-col default)
  const wsChart = workbook.addWorksheet('Bagan Stock Opname', {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
    },
  });

  const totalExcelCols = colCount * 2 + (colCount - 1);
  const excelColumnDefs: Array<{ width: number }> = [];
  const colPairs: Array<{ l: string; r: string; lNum: number; rNum: number }> = [];
  for (let i = 0; i < colCount; i += 1) {
    if (i > 0) excelColumnDefs.push({ width: 2.5 });
    const lNum = i * 3 + 1;
    const rNum = lNum + 1;
    colPairs.push({ l: excelColLetter(lNum), r: excelColLetter(rNum), lNum, rNum });
    const isWide = colCount <= 3;
    excelColumnDefs.push({ width: isWide ? 19 : 14 });
    excelColumnDefs.push({ width: isWide ? 19 : 14 });
  }
  wsChart.columns = excelColumnDefs;
  const lastColLetter = excelColLetter(totalExcelCols);

  // Title Box (Rows 1-2)
  wsChart.mergeCells(`A1:${lastColLetter}1`);
  wsChart.getCell('A1').value = plan.title.toUpperCase();
  wsChart.getCell('A1').font = { name: 'Calibri', size: 18, bold: true, color: { argb: headerTextArgb } };
  wsChart.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  wsChart.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerBgArgb } };
  wsChart.getRow(1).height = 28;

  wsChart.mergeCells(`A2:${lastColLetter}2`);
  wsChart.getCell('A2').value = `${plan.periodLabel.toUpperCase()}  ·  ${quarterTitle} ${qInfo.year}`;
  wsChart.getCell('A2').font = { name: 'Calibri', size: 12, bold: true, color: { argb: headerTextArgb } };
  wsChart.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
  wsChart.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerBgArgb } };
  wsChart.getRow(2).height = 20;

  for (let colIdx = 1; colIdx <= totalExcelCols; colIdx += 1) {
    wsChart.getRow(1).getCell(colIdx).border = {
      top: { style: 'medium', color: { argb: headerBorderArgb } },
      ...(colIdx === 1 ? { left: { style: 'medium', color: { argb: headerBorderArgb } } } : {}),
      ...(colIdx === totalExcelCols ? { right: { style: 'medium', color: { argb: headerBorderArgb } } } : {}),
    };
    wsChart.getRow(2).getCell(colIdx).border = {
      bottom: { style: 'medium', color: { argb: headerBorderArgb } },
      ...(colIdx === 1 ? { left: { style: 'medium', color: { argb: headerBorderArgb } } } : {}),
      ...(colIdx === totalExcelCols ? { right: { style: 'medium', color: { argb: headerBorderArgb } } } : {}),
    };
  }
  wsChart.getRow(3).height = 8;

  // Ka. Instalasi Farmasi centered above middle visual column
  const midPair = colPairs[Math.floor(colPairs.length / 2)];
  wsChart.mergeCells(`${midPair.l}4:${midPair.r}4`);
  wsChart.getCell(`${midPair.l}4`).value = plan.headRoleLabel || 'Ka. Instalasi Farmasi';
  wsChart.getCell(`${midPair.l}4`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: headTextArgb } };
  wsChart.getCell(`${midPair.l}4`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headBgArgb } };
  wsChart.getCell(`${midPair.l}4`).alignment = { horizontal: 'center', vertical: 'middle' };
  wsChart.getRow(4).height = 18;

  wsChart.mergeCells(`${midPair.l}5:${midPair.r}5`);
  wsChart.getCell(`${midPair.l}5`).value = plan.headName || '-';
  wsChart.getCell(`${midPair.l}5`).font = { name: 'Calibri', size: 10, italic: true, bold: true, color: { argb: headTextArgb } };
  wsChart.getCell(`${midPair.l}5`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headSubBgArgb } };
  wsChart.getCell(`${midPair.l}5`).alignment = { horizontal: 'center', vertical: 'middle' };
  wsChart.getRow(5).height = 18;
  wsChart.getCell(`${midPair.l}4`).border = { top: { style: 'thin', color: { argb: cardBorderArgb } }, left: { style: 'thin', color: { argb: cardBorderArgb } } };
  wsChart.getCell(`${midPair.r}4`).border = { top: { style: 'thin', color: { argb: cardBorderArgb } }, right: { style: 'thin', color: { argb: cardBorderArgb } } };
  wsChart.getCell(`${midPair.l}5`).border = { bottom: { style: 'thin', color: { argb: cardBorderArgb } }, left: { style: 'thin', color: { argb: cardBorderArgb } } };
  wsChart.getCell(`${midPair.r}5`).border = { bottom: { style: 'thin', color: { argb: cardBorderArgb } }, right: { style: 'thin', color: { argb: cardBorderArgb } } };
  wsChart.getRow(6).height = 10;

  const applyCardBoxBorder = (
    topR: number,
    botR: number,
    lNum: number,
    rNum: number,
    style: 'thin' | 'medium',
    colorArgb: string
  ) => {
    for (let rr = topR; rr <= botR; rr += 1) {
      for (let cc = lNum; cc <= rNum; cc += 1) {
        const cell = wsChart.getRow(rr).getCell(cc);
        const existing = cell.border || {};
        cell.border = {
          ...existing,
          ...(rr === topR ? { top: { style, color: { argb: colorArgb } } } : {}),
          ...(rr === botR ? { bottom: { style, color: { argb: colorArgb } } } : {}),
          ...(cc === lNum ? { left: { style, color: { argb: colorArgb } } } : {}),
          ...(cc === rNum ? { right: { style, color: { argb: colorArgb } } } : {}),
        };
      }
    }
  };

  const ensureRowHeight = (rIdx: number, h: number) => {
    const row = wsChart.getRow(rIdx);
    if (!row.height || row.height < h) row.height = h;
  };

  const renderSingleHalfUnitInCol = (
    unit: StockOpnameUnitRecord,
    colLet: string,
    colNum: number,
    startRow: number
  ): number => {
    let rr = startRow;
    const unitTitleBg = unit.accentColor ? hexToArgbServer(unit.accentColor, unitTitleBgDefaultArgb) : unitTitleBgDefaultArgb;
    const cTitle = wsChart.getCell(`${colLet}${rr}`);
    cTitle.value = unit.title;
    cTitle.font = { name: 'Calibri', size: 10, bold: true, color: { argb: unitTitleTextArgb } };
    cTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: unitTitleBg } };
    cTitle.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    ensureRowHeight(rr, 19);
    rr += 1;

    if (unit.pjName && unit.pjName.trim()) {
      const cPj = wsChart.getCell(`${colLet}${rr}`);
      cPj.value = unit.pjName;
      cPj.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
      cPj.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pjBgArgb } };
      cPj.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      ensureRowHeight(rr, 18);
      rr += 1;
    }

    const cHead = wsChart.getCell(`${colLet}${rr}`);
    cHead.value = unit.pelaksanaLabel || 'PELAKSANA SO';
    cHead.font = { name: 'Calibri', size: 9, bold: true, color: { argb: pelHeaderTextArgb } };
    cHead.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelHeaderBgArgb } };
    cHead.alignment = { horizontal: 'center', vertical: 'middle' };
    ensureRowHeight(rr, 17);
    rr += 1;

    const groups = unit.subGroups.length > 0 ? unit.subGroups : [{ id: 'g', title: '', pelaksana: [], orientasi: [] }];
    for (const sg of groups) {
      for (const m of sg.pelaksana) {
        const cell = wsChart.getCell(`${colLet}${rr}`);
        cell.value = m.name;
        cell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF0F172A' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelBodyBgArgb } };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        ensureRowHeight(rr, 16);
        rr += 1;
      }
      if (sg.orientasi.length > 0) {
        const cOri = wsChart.getCell(`${colLet}${rr}`);
        cOri.value = 'Orientasi';
        cOri.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: oriTitleTextArgb } };
        cOri.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: oriBodyBgArgb } };
        cOri.alignment = { horizontal: 'center', vertical: 'middle' };
        ensureRowHeight(rr, 16);
        rr += 1;
        for (const m of sg.orientasi) {
          const cN = wsChart.getCell(`${colLet}${rr}`);
          cN.value = m.name;
          cN.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF0F172A' } };
          cN.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: oriBodyBgArgb } };
          cN.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
          ensureRowHeight(rr, 15.5);
          rr += 1;
        }
      }
    }
    applyCardBoxBorder(startRow, rr - 1, colNum, colNum, 'thin', cardBorderArgb);
    return rr;
  };

  let maxChartBottomRow = 7;
  for (let colIdx = 0; colIdx < visualCols.length; colIdx += 1) {
    const pair = colPairs[colIdx];
    const vCol = visualCols[colIdx];
    let curRow = 7;

    for (const item of vCol.items) {
      if (item.kind === 'side-units' && item.units && item.units.length >= 2) {
        const endL = renderSingleHalfUnitInCol(item.units[0], pair.l, pair.lNum, curRow);
        const endR = renderSingleHalfUnitInCol(item.units[1], pair.r, pair.rNum, curRow);
        curRow = Math.max(endL, endR);
        ensureRowHeight(curRow, 10);
        curRow += 1;
      } else if (item.kind === 'single-unit' && item.units?.[0]) {
        const unit = item.units[0];
        const cardStartRow = curRow;
        const unitTitleBg = unit.accentColor
          ? hexToArgbServer(unit.accentColor, unitTitleBgDefaultArgb)
          : unitTitleBgDefaultArgb;

        wsChart.mergeCells(`${pair.l}${curRow}:${pair.r}${curRow}`);
        const cTitle = wsChart.getCell(`${pair.l}${curRow}`);
        cTitle.value = unit.title;
        cTitle.font = { name: 'Calibri', size: 10, bold: true, color: { argb: unitTitleTextArgb } };
        cTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: unitTitleBg } };
        cTitle.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        ensureRowHeight(curRow, 19);
        curRow += 1;

        if (unit.pjName && unit.pjName.trim()) {
          wsChart.mergeCells(`${pair.l}${curRow}:${pair.r}${curRow}`);
          const cPj = wsChart.getCell(`${pair.l}${curRow}`);
          cPj.value = unit.pjName;
          cPj.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
          cPj.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pjBgArgb } };
          cPj.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
          ensureRowHeight(curRow, 18);
          curRow += 1;
        }

        const groups =
          unit.subGroups.length > 0
            ? unit.subGroups
            : [{ id: 'g', title: '', pelaksana: [], orientasi: [] }];
        const isSplit = groups.length > 1;

        if (isSplit) {
          const sgL = groups[0];
          const sgR = groups[1];
          [pair.l, pair.r].forEach((colLet) => {
            const cHead = wsChart.getCell(`${colLet}${curRow}`);
            cHead.value = unit.pelaksanaLabel || 'PELAKSANA SO';
            cHead.font = { name: 'Calibri', size: 9, bold: true, color: { argb: pelHeaderTextArgb } };
            cHead.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelHeaderBgArgb } };
            cHead.alignment = { horizontal: 'center', vertical: 'middle' };
          });
          ensureRowHeight(curRow, 17);
          curRow += 1;

          if (sgL.title || sgR.title) {
            [
              { col: pair.l, title: sgL.title },
              { col: pair.r, title: sgR.title },
            ].forEach((entry) => {
              const cSub = wsChart.getCell(`${entry.col}${curRow}`);
              cSub.value = entry.title;
              cSub.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
              cSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelBodyBgArgb } };
              cSub.alignment = { horizontal: 'center', vertical: 'middle' };
            });
            ensureRowHeight(curRow, 17);
            curRow += 1;
          }

          const buildBucketLines = (sg: StockOpnameSubGroupRecord) => {
            const pel = sg.pelaksana.map((m) => m.name);
            const ori: Array<{ text: string; isHeader?: boolean; isNote?: boolean }> = [];
            if (sg.orientasi.length > 0) {
              ori.push({ text: 'Orientasi', isHeader: true });
              sg.orientasi.forEach((m) => {
                ori.push({ text: m.name });
                if (m.scheduleNote) {
                  m.scheduleNote
                    .split('·')
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .forEach((part) => ori.push({ text: part, isNote: true }));
                }
              });
            }
            return { pel, ori };
          };

          const bL = buildBucketLines(sgL);
          const bR = buildBucketLines(sgR);
          const maxPel = Math.max(bL.pel.length, bR.pel.length);
          for (let i = 0; i < maxPel; i += 1) {
            [
              { col: pair.l, val: bL.pel[i] || '' },
              { col: pair.r, val: bR.pel[i] || '' },
            ].forEach((entry) => {
              const cell = wsChart.getCell(`${entry.col}${curRow}`);
              cell.value = entry.val;
              cell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF0F172A' } };
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelBodyBgArgb } };
              cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
            });
            ensureRowHeight(curRow, 16);
            curRow += 1;
          }

          const maxOri = Math.max(bL.ori.length, bR.ori.length);
          for (let i = 0; i < maxOri; i += 1) {
            [
              { col: pair.l, entry: bL.ori[i] },
              { col: pair.r, entry: bR.ori[i] },
            ].forEach((itemEntry) => {
              const cell = wsChart.getCell(`${itemEntry.col}${curRow}`);
              if (itemEntry.entry) {
                cell.value = itemEntry.entry.text;
                cell.font = itemEntry.entry.isHeader
                  ? { name: 'Calibri', size: 9.5, bold: true, color: { argb: oriTitleTextArgb } }
                  : itemEntry.entry.isNote
                    ? { name: 'Calibri', size: 8.5, italic: true, color: { argb: 'FF475569' } }
                    : { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF0F172A' } };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: oriBodyBgArgb } };
              } else {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelBodyBgArgb } };
              }
              cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
            });
            ensureRowHeight(curRow, 16);
            curRow += 1;
          }
        } else {
          wsChart.mergeCells(`${pair.l}${curRow}:${pair.r}${curRow}`);
          const cHead = wsChart.getCell(`${pair.l}${curRow}`);
          cHead.value = unit.pelaksanaLabel || 'PELAKSANA SO';
          cHead.font = { name: 'Calibri', size: 9, bold: true, color: { argb: pelHeaderTextArgb } };
          cHead.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelHeaderBgArgb } };
          cHead.alignment = { horizontal: 'center', vertical: 'middle' };
          ensureRowHeight(curRow, 17);
          curRow += 1;

          for (const sg of groups) {
            for (const m of sg.pelaksana) {
              wsChart.mergeCells(`${pair.l}${curRow}:${pair.r}${curRow}`);
              const cell = wsChart.getCell(`${pair.l}${curRow}`);
              cell.value = m.name;
              cell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF0F172A' } };
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelBodyBgArgb } };
              cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
              ensureRowHeight(curRow, 16);
              curRow += 1;
            }
            if (sg.orientasi.length > 0) {
              wsChart.mergeCells(`${pair.l}${curRow}:${pair.r}${curRow}`);
              const cOriHead = wsChart.getCell(`${pair.l}${curRow}`);
              cOriHead.value = 'Orientasi';
              cOriHead.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: oriTitleTextArgb } };
              cOriHead.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: oriBodyBgArgb } };
              cOriHead.alignment = { horizontal: 'center', vertical: 'middle' };
              ensureRowHeight(curRow, 16);
              curRow += 1;

              for (const m of sg.orientasi) {
                wsChart.mergeCells(`${pair.l}${curRow}:${pair.r}${curRow}`);
                const cName = wsChart.getCell(`${pair.l}${curRow}`);
                cName.value = m.name;
                cName.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF0F172A' } };
                cName.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: oriBodyBgArgb } };
                cName.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
                ensureRowHeight(curRow, 15.5);
                curRow += 1;

                if (m.scheduleNote) {
                  const parts = m.scheduleNote
                    .split('·')
                    .map((p) => p.trim())
                    .filter(Boolean);
                  for (const part of parts) {
                    wsChart.mergeCells(`${pair.l}${curRow}:${pair.r}${curRow}`);
                    const cNote = wsChart.getCell(`${pair.l}${curRow}`);
                    cNote.value = part;
                    cNote.font = { name: 'Calibri', size: 8.5, italic: true, color: { argb: 'FF475569' } };
                    cNote.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: oriBodyBgArgb } };
                    cNote.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
                    ensureRowHeight(curRow, 14.5);
                    curRow += 1;
                  }
                }
              }
            }
          }
        }

        applyCardBoxBorder(cardStartRow, curRow - 1, pair.lNum, pair.rNum, 'thin', cardBorderArgb);
        ensureRowHeight(curRow, 10);
        curRow += 1;
      } else if (item.kind === 'notes' && plan.notes.length > 0) {
        const noteStartRow = curRow;
        wsChart.mergeCells(`${pair.l}${curRow}:${pair.r}${curRow}`);
        const cNoteHead = wsChart.getCell(`${pair.l}${curRow}`);
        cNoteHead.value = plan.notesTitle || 'NOTE :';
        cNoteHead.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: noteTextArgb } };
        cNoteHead.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: noteBgArgb } };
        cNoteHead.alignment = { horizontal: 'left', vertical: 'middle' };
        ensureRowHeight(curRow, 17);
        curRow += 1;

        for (const line of plan.notes) {
          wsChart.mergeCells(`${pair.l}${curRow}:${pair.r}${curRow}`);
          const cLine = wsChart.getCell(`${pair.l}${curRow}`);
          cLine.value = line;
          cLine.font = { name: 'Calibri', size: 8.5, bold: true, italic: true, color: { argb: noteTextArgb } };
          cLine.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: noteBgArgb } };
          cLine.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
          const estLines = Math.max(1, Math.ceil(line.length / 40));
          ensureRowHeight(curRow, Math.max(15, estLines * 13));
          curRow += 1;
        }
        applyCardBoxBorder(noteStartRow, curRow - 1, pair.lNum, pair.rNum, 'medium', noteBorderArgb);
        curRow += 1;
      }
    }

    if (curRow - 1 > maxChartBottomRow) maxChartBottomRow = curRow - 1;
  }

  // Footer Label & Summary
  const footerRow = maxChartBottomRow + 1;
  if (plan.footerLabel) {
    wsChart.mergeCells(`A${footerRow}:B${footerRow}`);
    const cFoot = wsChart.getCell(`A${footerRow}`);
    cFoot.value = plan.footerLabel;
    cFoot.font = { name: 'Calibri', size: 11, bold: true, italic: true, color: { argb: 'FF0F172A' } };
    cFoot.alignment = { horizontal: 'left', vertical: 'middle' };
    ensureRowHeight(footerRow, 20);
  }
  const lastPair = colPairs[colPairs.length - 1];
  wsChart.mergeCells(`${lastPair.l}${footerRow}:${lastPair.r}${footerRow}`);
  const cSummary = wsChart.getCell(`${lastPair.l}${footerRow}`);
  cSummary.value = `${recap.totalUnits} unit · ${recap.uniquePersonnelCount} personil unik`;
  cSummary.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF64748B' } };
  cSummary.alignment = { horizontal: 'right', vertical: 'middle' };
  ensureRowHeight(footerRow, 20);

  // Sheet 2: Data Detail Penugasan (Terstruktur)
  const wsBoard = workbook.addWorksheet('Data Detail Penugasan', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsBoard.columns = [
    { width: 6 },
    { width: 10 },
    { width: 24 },
    { width: 22 },
    { width: 16 },
    { width: 18 },
    { width: 32 },
    { width: 28 },
  ];
  wsBoard.mergeCells('A1:H1');
  wsBoard.getCell('A1').value = `${plan.title} — ${plan.periodLabel} (${quarterTitle} ${qInfo.year})`;
  wsBoard.getCell('A1').font = { name: 'Calibri', size: 14, bold: true, color: { argb: pelHeaderTextArgb } };
  wsBoard.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelHeaderBgArgb } };
  wsBoard.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  wsBoard.getRow(1).height = 26;

  wsBoard.mergeCells('A2:H2');
  wsBoard.getCell('A2').value = `${plan.headRoleLabel || 'Ka. Instalasi Farmasi'}: ${plan.headName || '-'}   |   ${plan.footerLabel || ''}`;
  wsBoard.getCell('A2').font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: unitTitleTextArgb } };
  wsBoard.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: unitTitleBgDefaultArgb } };
  wsBoard.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
  wsBoard.getRow(2).height = 20;

  const hBoard = wsBoard.getRow(4);
  hBoard.values = ['No', 'Kolom', 'Unit / Seksi', 'Penanggung Jawab', 'Sub-Unit', 'Peran', 'Nama Personil', 'Jadwal / Catatan'];
  hBoard.height = 22;
  hBoard.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: pelHeaderTextArgb } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelHeaderBgArgb } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = EXCEL_THIN_BORDER;
  });

  let bRowIdx = 5;
  let seq = 1;
  for (const unit of [...plan.units].sort((a, b) => a.columnIndex - b.columnIndex || a.order - b.order)) {
    for (const sg of unit.subGroups) {
      for (const m of sg.pelaksana) {
        const r = wsBoard.getRow(bRowIdx);
        r.values = [seq, unit.columnIndex, unit.title, unit.pjName || '-', sg.title || '-', 'Pelaksana SO', m.name, m.scheduleNote || '-'];
        r.height = 19;
        r.eachCell((cell, cNum) => {
          cell.font = { name: 'Calibri', size: 10, bold: cNum === 7 };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelBodyBgArgb } };
          cell.border = EXCEL_THIN_BORDER;
          cell.alignment = { horizontal: cNum <= 4 || cNum === 7 ? 'center' : 'left', vertical: 'middle' };
        });
        seq += 1;
        bRowIdx += 1;
      }
      for (const m of sg.orientasi) {
        const r = wsBoard.getRow(bRowIdx);
        r.values = [seq, unit.columnIndex, unit.title, unit.pjName || '-', sg.title || '-', 'Orientasi', m.name, m.scheduleNote || '-'];
        r.height = 19;
        r.eachCell((cell, cNum) => {
          cell.font = { name: 'Calibri', size: 10, bold: cNum === 7, color: { argb: oriTitleTextArgb } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: oriBodyBgArgb } };
          cell.border = EXCEL_THIN_BORDER;
          cell.alignment = { horizontal: cNum <= 4 || cNum === 7 ? 'center' : 'left', vertical: 'middle' };
        });
        seq += 1;
        bRowIdx += 1;
      }
    }
  }
  if (plan.notes.length > 0) {
    bRowIdx += 1;
    wsBoard.getCell(`C${bRowIdx}`).value = plan.notesTitle || 'NOTE :';
    wsBoard.getCell(`C${bRowIdx}`).font = { name: 'Calibri', size: 10, bold: true };
    plan.notes.forEach((n, ni) => {
      wsBoard.mergeCells(`D${bRowIdx + ni}:H${bRowIdx + ni}`);
      wsBoard.getCell(`D${bRowIdx + ni}`).value = n;
      wsBoard.getCell(`D${bRowIdx + ni}`).font = { name: 'Calibri', size: 9.5, italic: true };
    });
  }

  // Sheet 3: Rekap Per Pegawai
  const wsPerson = workbook.addWorksheet('Rekap Per Pegawai', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });
  wsPerson.columns = [
    { width: 6 },
    { width: 30 },
    { width: 12 },
    { width: 24 },
    { width: 52 },
    { width: 30 },
  ];
  wsPerson.mergeCells('A1:F1');
  wsPerson.getCell('A1').value = `REKAPITULASI PENUGASAN PER NAMA PEGAWAI — ${plan.title} (${plan.periodLabel} · ${quarterTitle} ${qInfo.year})`;
  wsPerson.getCell('A1').font = { name: 'Calibri', size: 13, bold: true, color: { argb: pelHeaderTextArgb } };
  wsPerson.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelHeaderBgArgb } };
  wsPerson.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  wsPerson.getRow(1).height = 24;

  wsPerson.mergeCells('A2:F2');
  wsPerson.getCell('A2').value = `Total Personil Unik: ${recap.uniquePersonnelCount}   |   Total Penugasan: ${recap.totalAssignmentsCount}   |   Unit/Depo: ${recap.totalUnits}`;
  wsPerson.getCell('A2').font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF334155' } };
  wsPerson.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
  wsPerson.getRow(2).height = 18;

  const hPerson = wsPerson.getRow(4);
  hPerson.values = ['No', 'Nama Pegawai', 'Jml Tugas', 'Peran', 'Unit / Sub-Unit Penugasan', 'Catatan Jadwal'];
  hPerson.height = 22;
  hPerson.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: pelHeaderTextArgb } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelHeaderBgArgb } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = EXCEL_THIN_BORDER;
  });

  recap.personRows.forEach((pr, idx) => {
    const r = wsPerson.getRow(5 + idx);
    r.values = [idx + 1, pr.displayName, pr.assignmentCount, pr.roles.join(', '), pr.unitSummary, pr.notes];
    r.height = 21;
    r.eachCell((cell, cNum) => {
      cell.font = { name: 'Calibri', size: 10, bold: cNum === 2 || cNum === 3 };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: pr.assignmentCount > 1 ? pelBodyBgArgb : idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' },
      };
      cell.border = EXCEL_THIN_BORDER;
      cell.alignment = { horizontal: cNum <= 3 ? 'center' : 'left', vertical: 'middle', wrapText: true };
    });
  });

  // Sheet 4: Rekap Per Unit
  const wsUnit = workbook.addWorksheet('Rekap Per Unit', {
    views: [{ state: 'frozen', ySplit: 3 }],
  });
  wsUnit.columns = [
    { width: 6 },
    { width: 8 },
    { width: 24 },
    { width: 22 },
    { width: 16 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 58 },
  ];
  wsUnit.mergeCells('A1:I1');
  wsUnit.getCell('A1').value = `REKAPITULASI PER UNIT / DEPO — ${plan.title} (${plan.periodLabel} · ${quarterTitle} ${qInfo.year})`;
  wsUnit.getCell('A1').font = { name: 'Calibri', size: 13, bold: true, color: { argb: pelHeaderTextArgb } };
  wsUnit.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelHeaderBgArgb } };
  wsUnit.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  wsUnit.getRow(1).height = 24;

  const hUnit = wsUnit.getRow(3);
  hUnit.values = ['No', 'Kol', 'Unit / Seksi', 'PJ Unit', 'Sub-Unit', 'Pelaksana', 'Orientasi', 'Unik', 'Daftar Personil'];
  hUnit.height = 22;
  hUnit.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: pelHeaderTextArgb } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pelHeaderBgArgb } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = EXCEL_THIN_BORDER;
  });

  recap.unitRows.forEach((ur, idx) => {
    const r = wsUnit.getRow(4 + idx);
    r.values = [idx + 1, ur.columnIndex, ur.unitTitle, ur.pjName, ur.subGroups, ur.pelaksanaCount, ur.orientasiCount, ur.uniqueCount, ur.memberList];
    r.height = 24;
    r.eachCell((cell, cNum) => {
      cell.font = { name: 'Calibri', size: 10, bold: cNum === 3 || cNum === 8 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' } };
      cell.border = EXCEL_THIN_BORDER;
      cell.alignment = {
        horizontal: cNum <= 4 || (cNum >= 6 && cNum <= 8) ? 'center' : 'left',
        vertical: 'middle',
        wrapText: true,
      };
    });
  });

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

async function buildStockOpnameQuarterlyRecapExcelBuffer(
  plans: StockOpnamePlanRecord[],
  scopeTitle: string
): Promise<Buffer> {
  const recap = computeStockOpnameRecapServer(plans);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Instalasi Farmasi RSUD Bayu Asih';
  workbook.created = new Date();

  const headerArgb = 'FF1E3A8A';

  // Sheet 1: Ringkasan Periode & Rekap Per Pegawai
  const wsPerson = workbook.addWorksheet('Rekap Triwulan Pegawai', {
    views: [{ state: 'frozen', ySplit: 6 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsPerson.columns = [
    { width: 6 },
    { width: 30 },
    { width: 12 },
    { width: 24 },
    { width: 58 },
    { width: 30 },
  ];
  wsPerson.mergeCells('A1:F1');
  wsPerson.getCell('A1').value = `REKAPITULASI TRIWULAN STOCK OPNAME — ${scopeTitle.toUpperCase()}`;
  wsPerson.getCell('A1').font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  wsPerson.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerArgb } };
  wsPerson.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  wsPerson.getRow(1).height = 26;

  wsPerson.mergeCells('A2:F2');
  wsPerson.getCell('A2').value = `Periode Tergabung: ${plans.map((p) => p.periodLabel).join(', ') || '-'}`;
  wsPerson.getCell('A2').font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF1E3A8A' } };
  wsPerson.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  wsPerson.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
  wsPerson.getRow(2).height = 20;

  wsPerson.mergeCells('A3:F3');
  wsPerson.getCell('A3').value = `Jumlah Bagan: ${plans.length}   |   Personil Unik: ${recap.uniquePersonnelCount}   |   Total Penugasan: ${recap.totalAssignmentsCount}   |   Total Unit: ${recap.totalUnits}`;
  wsPerson.getCell('A3').font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF334155' } };
  wsPerson.getCell('A3').alignment = { horizontal: 'center', vertical: 'middle' };
  wsPerson.getRow(3).height = 18;
  wsPerson.getRow(4).height = 8;

  const hPerson = wsPerson.getRow(6);
  hPerson.values = ['No', 'Nama Pegawai', 'Jml Tugas', 'Peran', 'Periode & Unit Penugasan', 'Catatan Jadwal'];
  hPerson.height = 22;
  hPerson.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = EXCEL_THIN_BORDER;
  });

  recap.personRows.forEach((pr, idx) => {
    const r = wsPerson.getRow(7 + idx);
    r.values = [idx + 1, pr.displayName, pr.assignmentCount, pr.roles.join(', '), pr.unitSummary, pr.notes];
    r.height = 22;
    r.eachCell((cell, cNum) => {
      cell.font = { name: 'Calibri', size: 10, bold: cNum === 2 || cNum === 3 };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: pr.assignmentCount > 1 ? 'FFFEF9E7' : idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' },
      };
      cell.border = EXCEL_THIN_BORDER;
      cell.alignment = { horizontal: cNum <= 3 ? 'center' : 'left', vertical: 'middle', wrapText: true };
    });
  });

  // Sheet 2: Rekap Per Unit Gabungan Triwulan
  const wsUnit = workbook.addWorksheet('Rekap Triwulan Unit', {
    views: [{ state: 'frozen', ySplit: 4 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsUnit.columns = [
    { width: 6 },
    { width: 8 },
    { width: 28 },
    { width: 22 },
    { width: 16 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 58 },
  ];
  wsUnit.mergeCells('A1:I1');
  wsUnit.getCell('A1').value = `REKAPITULASI PER UNIT / DEPO — ${scopeTitle.toUpperCase()}`;
  wsUnit.getCell('A1').font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  wsUnit.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerArgb } };
  wsUnit.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  wsUnit.getRow(1).height = 24;

  const hUnit = wsUnit.getRow(3);
  hUnit.values = ['No', 'Kol', 'Unit / Seksi (Periode)', 'PJ Unit', 'Sub-Unit', 'Pelaksana', 'Orientasi', 'Unik', 'Daftar Personil'];
  hUnit.height = 22;
  hUnit.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = EXCEL_THIN_BORDER;
  });

  recap.unitRows.forEach((ur, idx) => {
    const r = wsUnit.getRow(4 + idx);
    r.values = [idx + 1, ur.columnIndex, ur.unitTitle, ur.pjName, ur.subGroups, ur.pelaksanaCount, ur.orientasiCount, ur.uniqueCount, ur.memberList];
    r.height = 24;
    r.eachCell((cell, cNum) => {
      cell.font = { name: 'Calibri', size: 10, bold: cNum === 3 || cNum === 8 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' } };
      cell.border = EXCEL_THIN_BORDER;
      cell.alignment = {
        horizontal: cNum <= 4 || (cNum >= 6 && cNum <= 8) ? 'center' : 'left',
        vertical: 'middle',
        wrapText: true,
      };
    });
  });

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/vault/me', requireVerifiedGoogleUser, (req: AuthenticatedRequest, res) => {
    const user = req.verifiedUser!;
    const idx = readIndex();
    const resolved = resolveEmployeeFromIndex(idx, user, user.idToken);

    if (resolved) {
      res.json({
        authorized: true,
        employee: {
          uid: resolved.uid,
          email: resolved.email,
          fullName: resolved.fullName,
          department: resolved.department,
          role: resolved.role,
          status: resolved.status,
        },
      });
      return;
    }

    const cleanEmail = user.email.trim().toLowerCase();
    const reqKey = emailToKey(cleanEmail);
    let myAccessRequest = idx.accessRequests.find(
      (r) => r.id === reqKey || r.email.toLowerCase() === cleanEmail
    );

    if (!myAccessRequest) {
      const rawName = (user.displayName || cleanEmail.split('@')[0] || 'Pegawai').trim();
      const safeName = (rawName.length >= 2 ? rawName : `${rawName} Pegawai`).slice(0, 100);
      const now = new Date().toISOString();
      myAccessRequest = {
        id: reqKey,
        email: cleanEmail,
        fullName: safeName,
        department: 'Instalasi Farmasi',
        note: 'Mencoba masuk dengan akun Google',
        requesterUid: user.uid,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };
      idx.accessRequests.push(myAccessRequest);
      writeIndex(idx);
    }

    res.status(403).json({
      authorized: false,
      email: cleanEmail,
      myAccessRequest,
      error:
        'Akses ditolak. Hanya pegawai terdaftar dengan status aktif yang dapat mengakses dan mengunduh data.',
    });
  });

  app.post(
    '/api/vault/access-requests/mine',
    requireVerifiedGoogleUser,
    (req: AuthenticatedRequest, res) => {
      const user = req.verifiedUser!;
      const body = (req.body || {}) as {
        fullName?: unknown;
        department?: unknown;
        note?: unknown;
      };
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const department = typeof body.department === 'string' ? body.department.trim() : '';
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 240) : '';

      if (fullName.length < 2 || fullName.length > 100) {
        res.status(400).json({ error: 'Nama lengkap harus 2–100 karakter.' });
        return;
      }
      if (department.length < 2 || department.length > 64) {
        res.status(400).json({ error: 'Unit / bagian harus 2–64 karakter.' });
        return;
      }

      const idx = readIndex();
      const cleanEmail = user.email.trim().toLowerCase();
      const reqKey = emailToKey(cleanEmail);
      const now = new Date().toISOString();
      let existing = idx.accessRequests.find(
        (r) => r.id === reqKey || r.email.toLowerCase() === cleanEmail
      );

      if (existing) {
        existing.fullName = fullName;
        existing.department = department;
        existing.note = note;
        existing.requesterUid = user.uid;
        existing.updatedAt = now;
      } else {
        existing = {
          id: reqKey,
          email: cleanEmail,
          fullName,
          department,
          note,
          requesterUid: user.uid,
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        };
        idx.accessRequests.push(existing);
      }

      writeIndex(idx);
      res.json({ accessRequest: existing });
    }
  );

  app.get(
    '/api/vault/employees',
    requireEmployee,
    requireBootstrapAdmin,
    (_req: AuthenticatedRequest, res) => {
      const idx = readIndex();
      res.json({
        employees: getSortedEmployeesServer(idx),
        accessRequests: getSortedAccessRequestsServer(idx),
      });
    }
  );

  app.post(
    '/api/vault/employees',
    requireEmployee,
    requireBootstrapAdmin,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const body = (req.body || {}) as {
        email?: unknown;
        fullName?: unknown;
        department?: unknown;
        role?: unknown;
      };
      const cleanEmail =
        typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const department =
        typeof body.department === 'string' && body.department.trim()
          ? body.department.trim().slice(0, 64)
          : 'Umum';
      const role: 'admin' | 'staff' = body.role === 'admin' ? 'admin' : 'staff';

      if (
        !cleanEmail ||
        cleanEmail.length > 160 ||
        !VALID_EMPLOYEE_EMAIL_REGEX.test(cleanEmail)
      ) {
        res.status(400).json({ error: 'Format alamat email Google tidak valid.' });
        return;
      }
      if (fullName.length < 2 || fullName.length > 100) {
        res.status(400).json({ error: 'Nama lengkap pegawai harus 2–100 karakter.' });
        return;
      }

      const idx = readIndex();
      const now = new Date().toISOString();
      const empKey = emailToKey(cleanEmail);
      let target = idx.employees.find(
        (e) => e.id === empKey || e.email.toLowerCase() === cleanEmail
      );
      const isCreate = !target;

      if (target) {
        target.email = cleanEmail;
        target.fullName = fullName;
        target.department = department;
        target.role = cleanEmail === BOOTSTRAP_ADMIN_EMAIL ? 'admin' : role;
        target.status = 'active';
        target.updatedAt = now;
      } else {
        target = {
          id: empKey,
          email: cleanEmail,
          fullName,
          department,
          role: cleanEmail === BOOTSTRAP_ADMIN_EMAIL ? 'admin' : role,
          status: 'active',
          addedByUid: emp.uid,
          createdAt: now,
          updatedAt: now,
        };
        idx.employees.push(target);
      }

      const matchingReq = idx.accessRequests.find(
        (r) =>
          (r.id === empKey || r.email.toLowerCase() === cleanEmail) &&
          r.status !== 'approved'
      );
      if (matchingReq) {
        matchingReq.status = 'approved';
        matchingReq.updatedAt = now;
      }

      appendAuditLog(idx, emp, {
        action: isCreate ? 'create' : 'update',
        fileId: target.id,
        fileName: `${target.fullName} (${target.email})`,
        folderName: 'KELOLA PEGAWAI',
        detail: isCreate
          ? `Menambahkan pegawai aktif (${target.role})`
          : `Memperbarui data pegawai (${target.role})`,
      });

      writeIndex(idx);
      res.status(isCreate ? 201 : 200).json({
        employee: target,
        employees: getSortedEmployeesServer(idx),
        accessRequests: getSortedAccessRequestsServer(idx),
      });
    }
  );

  app.post(
    '/api/vault/employees/bulk',
    requireEmployee,
    requireBootstrapAdmin,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const body = (req.body || {}) as {
        entries?: Array<{
          email?: unknown;
          fullName?: unknown;
          department?: unknown;
          role?: unknown;
        }>;
      };
      const entries = Array.isArray(body.entries) ? body.entries : [];
      if (entries.length === 0 || entries.length > 500) {
        res.status(400).json({ error: 'Daftar email massal harus berisi 1–500 entri.' });
        return;
      }

      const idx = readIndex();
      const now = new Date().toISOString();
      let count = 0;

      for (const entry of entries) {
        const cleanEmail =
          typeof entry?.email === 'string' ? entry.email.trim().toLowerCase() : '';
        if (
          !cleanEmail ||
          cleanEmail.length > 160 ||
          !VALID_EMPLOYEE_EMAIL_REGEX.test(cleanEmail)
        ) {
          continue;
        }
        const rawName = typeof entry?.fullName === 'string' ? entry.fullName.trim() : '';
        const fullName =
          (rawName.length >= 2 ? rawName : cleanEmail.split('@')[0] || 'Pegawai').slice(
            0,
            100
          );
        const department =
          typeof entry?.department === 'string' && entry.department.trim()
            ? entry.department.trim().slice(0, 64)
            : 'Umum';
        const role: 'admin' | 'staff' =
          cleanEmail === BOOTSTRAP_ADMIN_EMAIL || entry?.role === 'admin'
            ? 'admin'
            : 'staff';
        const empKey = emailToKey(cleanEmail);

        const existing = idx.employees.find(
          (e) => e.id === empKey || e.email.toLowerCase() === cleanEmail
        );
        if (existing) {
          existing.email = cleanEmail;
          existing.fullName = fullName;
          existing.department = department;
          existing.role = role;
          existing.status = 'active';
          existing.updatedAt = now;
        } else {
          idx.employees.push({
            id: empKey,
            email: cleanEmail,
            fullName,
            department,
            role,
            status: 'active',
            addedByUid: emp.uid,
            createdAt: now,
            updatedAt: now,
          });
        }

        const matchingReq = idx.accessRequests.find(
          (r) =>
            (r.id === empKey || r.email.toLowerCase() === cleanEmail) &&
            r.status !== 'approved'
        );
        if (matchingReq) {
          matchingReq.status = 'approved';
          matchingReq.updatedAt = now;
        }
        count += 1;
      }

      if (count === 0) {
        res.status(400).json({ error: 'Tidak ada alamat email valid untuk disimpan.' });
        return;
      }

      appendAuditLog(idx, emp, {
        action: 'create',
        fileId: 'bulk_employees',
        fileName: `Tambah Massal Pegawai (${count} akun)`,
        folderName: 'KELOLA PEGAWAI',
        detail: `Menyimpan ${count} email pegawai ke daftar akses lokal`,
      });

      writeIndex(idx);
      res.json({
        count,
        employees: getSortedEmployeesServer(idx),
        accessRequests: getSortedAccessRequestsServer(idx),
      });
    }
  );

  app.patch(
    '/api/vault/employees/:employeeId',
    requireEmployee,
    requireBootstrapAdmin,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const employeeId = String(req.params.employeeId || '').trim();
      const idx = readIndex();
      const target = idx.employees.find((e) => e.id === employeeId);
      if (!target) {
        res.status(404).json({ error: 'Pegawai tidak ditemukan.' });
        return;
      }
      if (target.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
        res.status(400).json({ error: 'Akun Administrator Utama tidak dapat diubah status/perannya.' });
        return;
      }

      const body = (req.body || {}) as { status?: unknown; role?: unknown };
      const updates: string[] = [];
      if (body.status === 'active' || body.status === 'suspended') {
        target.status = body.status;
        updates.push(`status=${body.status}`);
      }
      if (body.role === 'admin' || body.role === 'staff') {
        target.role = body.role;
        updates.push(`role=${body.role}`);
      }
      if (updates.length === 0) {
        res.status(400).json({ error: 'Tidak ada perubahan status atau peran yang valid.' });
        return;
      }
      target.updatedAt = new Date().toISOString();

      appendAuditLog(idx, emp, {
        action: 'update',
        fileId: target.id,
        fileName: `${target.fullName} (${target.email})`,
        folderName: 'KELOLA PEGAWAI',
        detail: `Mengubah akses pegawai (${updates.join(', ')})`,
      });

      writeIndex(idx);
      res.json({
        employee: target,
        employees: getSortedEmployeesServer(idx),
      });
    }
  );

  app.delete(
    '/api/vault/employees/:employeeId',
    requireEmployee,
    requireBootstrapAdmin,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const employeeId = String(req.params.employeeId || '').trim();
      const idx = readIndex();
      const targetIndex = idx.employees.findIndex((e) => e.id === employeeId);
      if (targetIndex === -1) {
        res.status(404).json({ error: 'Pegawai tidak ditemukan.' });
        return;
      }
      const target = idx.employees[targetIndex];
      if (target.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
        res.status(400).json({ error: 'Akun Administrator Utama tidak dapat dihapus.' });
        return;
      }

      idx.employees.splice(targetIndex, 1);
      appendAuditLog(idx, emp, {
        action: 'delete',
        fileId: target.id,
        fileName: `${target.fullName} (${target.email})`,
        folderName: 'KELOLA PEGAWAI',
        detail: 'Menghapus pegawai dari daftar akses lokal',
      });

      writeIndex(idx);
      res.json({ employees: getSortedEmployeesServer(idx) });
    }
  );

  app.post(
    '/api/vault/access-requests/:requestId/approve',
    requireEmployee,
    requireBootstrapAdmin,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const requestId = String(req.params.requestId || '').trim();
      const body = (req.body || {}) as { role?: unknown };
      const chosenRole: 'admin' | 'staff' = body.role === 'admin' ? 'admin' : 'staff';

      const idx = readIndex();
      const targetReq = idx.accessRequests.find((r) => r.id === requestId);
      if (!targetReq) {
        res.status(404).json({ error: 'Permintaan akses tidak ditemukan.' });
        return;
      }

      const now = new Date().toISOString();
      const cleanEmail = targetReq.email.trim().toLowerCase();
      const empKey = emailToKey(cleanEmail);
      let empRecord = idx.employees.find(
        (e) => e.id === empKey || e.email.toLowerCase() === cleanEmail
      );

      if (empRecord) {
        empRecord.fullName = targetReq.fullName || empRecord.fullName;
        empRecord.department = targetReq.department || empRecord.department;
        empRecord.role = cleanEmail === BOOTSTRAP_ADMIN_EMAIL ? 'admin' : chosenRole;
        empRecord.status = 'active';
        empRecord.updatedAt = now;
      } else {
        empRecord = {
          id: empKey,
          email: cleanEmail,
          fullName: targetReq.fullName || cleanEmail.split('@')[0],
          department: targetReq.department || 'Instalasi Farmasi',
          role: cleanEmail === BOOTSTRAP_ADMIN_EMAIL ? 'admin' : chosenRole,
          status: 'active',
          addedByUid: emp.uid,
          createdAt: now,
          updatedAt: now,
        };
        idx.employees.push(empRecord);
      }

      targetReq.status = 'approved';
      targetReq.updatedAt = now;

      appendAuditLog(idx, emp, {
        action: 'update',
        fileId: targetReq.id,
        fileName: `${targetReq.fullName} (${cleanEmail})`,
        folderName: 'KELOLA PEGAWAI',
        detail: `Menyetujui permintaan akses sebagai ${empRecord.role}`,
      });

      writeIndex(idx);
      res.json({
        accessRequest: targetReq,
        employee: empRecord,
        employees: getSortedEmployeesServer(idx),
        accessRequests: getSortedAccessRequestsServer(idx),
      });
    }
  );

  app.post(
    '/api/vault/access-requests/:requestId/reject',
    requireEmployee,
    requireBootstrapAdmin,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const requestId = String(req.params.requestId || '').trim();
      const idx = readIndex();
      const targetReq = idx.accessRequests.find((r) => r.id === requestId);
      if (!targetReq) {
        res.status(404).json({ error: 'Permintaan akses tidak ditemukan.' });
        return;
      }
      targetReq.status = 'rejected';
      targetReq.updatedAt = new Date().toISOString();

      appendAuditLog(idx, emp, {
        action: 'update',
        fileId: targetReq.id,
        fileName: `${targetReq.fullName} (${targetReq.email})`,
        folderName: 'KELOLA PEGAWAI',
        detail: 'Menolak permintaan akses login',
      });

      writeIndex(idx);
      res.json({
        accessRequest: targetReq,
        accessRequests: getSortedAccessRequestsServer(idx),
      });
    }
  );

  app.delete(
    '/api/vault/access-requests/:requestId',
    requireEmployee,
    requireBootstrapAdmin,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const requestId = String(req.params.requestId || '').trim();
      const idx = readIndex();
      const targetIndex = idx.accessRequests.findIndex((r) => r.id === requestId);
      if (targetIndex === -1) {
        res.status(404).json({ error: 'Permintaan akses tidak ditemukan.' });
        return;
      }
      const removed = idx.accessRequests[targetIndex];
      idx.accessRequests.splice(targetIndex, 1);

      appendAuditLog(idx, emp, {
        action: 'delete',
        fileId: removed.id,
        fileName: `${removed.fullName} (${removed.email})`,
        folderName: 'KELOLA PEGAWAI',
        detail: 'Menghapus entri antrean permintaan akses',
      });

      writeIndex(idx);
      res.json({ accessRequests: getSortedAccessRequestsServer(idx) });
    }
  );

  app.get('/api/vault/overview', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const idx = readIndex();
    const visibleFiles =
      emp.role === 'admin'
        ? idx.files
        : idx.files.filter((f) => f.status === 'active');

    const rawLogs =
      emp.role === 'admin'
        ? idx.logs.slice(0, 200)
        : idx.logs.filter((l) => l.userId === emp.uid).slice(0, 100);
    const recentDownloads = enrichAuditLogs(idx, rawLogs);

    const sortedMasterEmployees = [...idx.masterEmployees].sort(
      (a, b) => a.order - b.order || a.name.localeCompare(b.name, 'id')
    );
    const sortedMasterAtkItems = [...idx.masterAtkItems].sort((a, b) =>
      a.name.localeCompare(b.name, 'id')
    );

    const sortedShiftSchedules = [...idx.shiftSchedules].sort(
      (a, b) =>
        b.monthYm.localeCompare(a.monthYm) ||
        a.order - b.order ||
        a.employeeName.localeCompare(b.employeeName, 'id')
    );

    const sortedStockOpnamePlans = [...idx.stockOpnamePlans].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );

    const sortedNotulenLetters = [...(idx.notulenLetters || [])].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );

    const sortedUmanPackages = [...(idx.umanPackages || [])].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );

    const sortedSuratRegisters = [...(idx.suratRegisters || [])].sort(
      (a, b) =>
        b.tanggalSurat.localeCompare(a.tanggalSurat) ||
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );

    res.json({
      categories: idx.categories,
      folders: idx.folders,
      files: withDiskAvailability(visibleFiles),
      recentDownloads,
      emergencyTrolleyReports: idx.emergencyTrolleyReports,
      temperatureMonitoringReports: idx.temperatureMonitoringReports,
      employeeAbsenceReports: idx.employeeAbsenceReports,
      masterEmployees: sortedMasterEmployees,
      atkRequests: idx.atkRequests,
      masterAtkItems: sortedMasterAtkItems,
      shiftSchedules: sortedShiftSchedules,
      stockOpnamePlans: sortedStockOpnamePlans,
      notulenLetters: sortedNotulenLetters,
      umanPackages: sortedUmanPackages,
      suratRegisters: sortedSuratRegisters,
      deletedFileIds: idx.deletedFileIds || [],
    });
  });

  app.get('/api/vault/audit-logs', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const idx = readIndex();
    const rawLogs =
      emp.role === 'admin'
        ? idx.logs.slice(0, 300)
        : idx.logs.filter((l) => l.userId === emp.uid).slice(0, 150);
    res.json({ logs: enrichAuditLogs(idx, rawLogs) });
  });

  app.post('/api/vault/sync-restore', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    if (emp.role !== 'admin') {
      res.status(403).json({
        error: 'Hanya admin yang dapat menjalankan sinkronisasi pemulihan data server.',
      });
      return;
    }
    const idx = readIndex();
    const now = new Date().toISOString();

    let restoredCategories = 0;
    let restoredFolders = 0;
    let restoredFiles = 0;
    let restoredReports = 0;
    let restoredTemperatureReports = 0;
    let restoredAbsenceReports = 0;
    let restoredMasterEmployees = 0;
    let restoredAtkRequests = 0;
    let restoredMasterAtkItems = 0;
    let restoredShiftSchedules = 0;

    // 1. Restore missing categories without overwriting existing ones
    const existingCatIds = new Set(idx.categories.map((c) => c.id));
    const existingCatNames = new Set(idx.categories.map((c) => c.name.toLowerCase()));
    const incomingCategories = Array.isArray(req.body?.categories) ? req.body.categories : [];

    for (const rawCat of incomingCategories) {
      const catId = typeof rawCat?.id === 'string' ? rawCat.id.trim() : '';
      const catName = typeof rawCat?.name === 'string' ? rawCat.name.trim() : '';
      if (
        !/^[a-zA-Z0-9_-]{1,128}$/.test(catId) ||
        catName.length < 2 ||
        catName.length > 64 ||
        existingCatIds.has(catId) ||
        existingCatNames.has(catName.toLowerCase())
      ) {
        continue;
      }
      idx.categories.push({
        id: catId,
        name: catName,
        createdByUid:
          typeof rawCat?.createdByUid === 'string' && rawCat.createdByUid.trim()
            ? rawCat.createdByUid.trim()
            : emp.uid,
        createdAt: typeof rawCat?.createdAt === 'string' ? rawCat.createdAt : now,
        updatedAt: typeof rawCat?.updatedAt === 'string' ? rawCat.updatedAt : now,
      });
      existingCatIds.add(catId);
      existingCatNames.add(catName.toLowerCase());
      restoredCategories += 1;
    }

    // 2. Restore missing folders without overwriting existing ones
    const existingFolderIds = new Set(idx.folders.map((f) => f.id));
    const incomingFolders = Array.isArray(req.body?.folders) ? req.body.folders : [];
    const addedFolderIds: string[] = [];

    for (const rawFld of incomingFolders) {
      const fldId = typeof rawFld?.id === 'string' ? rawFld.id.trim() : '';
      const fldName = typeof rawFld?.name === 'string' ? rawFld.name.trim().slice(0, 80) : '';
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(fldId) || fldName.length < 1 || existingFolderIds.has(fldId)) {
        continue;
      }
      // If Firestore already has LAPORAN TROLI EMERGENSI under another ID and our seeded one is empty, replace it cleanly
      if (fldName.toLowerCase() === 'laporan troli emergensi') {
        const seededIdx = idx.folders.findIndex((f) => f.id === 'fld_laporan_troli_emergensi');
        if (seededIdx !== -1) {
          const seededInUse =
            idx.files.some((f) => f.folderId === 'fld_laporan_troli_emergensi') ||
            idx.folders.some((f) => f.parentId === 'fld_laporan_troli_emergensi') ||
            idx.emergencyTrolleyReports.some((r) => r.folderId === 'fld_laporan_troli_emergensi');
          if (!seededInUse) {
            idx.folders.splice(seededIdx, 1);
            existingFolderIds.delete('fld_laporan_troli_emergensi');
          }
        }
      }
      const department =
        typeof rawFld?.department === 'string' && rawFld.department.trim().length >= 2
          ? rawFld.department.trim().slice(0, 64)
          : idx.categories[0]?.name || 'SPK RKK';
      const parentId = typeof rawFld?.parentId === 'string' ? rawFld.parentId.trim() : '';

      idx.folders.push({
        id: fldId,
        name: fldName,
        department,
        description:
          typeof rawFld?.description === 'string' ? rawFld.description.trim().slice(0, 240) : '',
        parentId: parentId !== fldId ? parentId : '',
        createdByUid:
          typeof rawFld?.createdByUid === 'string' && rawFld.createdByUid.trim()
            ? rawFld.createdByUid.trim()
            : emp.uid,
        createdByName:
          typeof rawFld?.createdByName === 'string' && rawFld.createdByName.trim()
            ? rawFld.createdByName.trim().slice(0, 100)
            : emp.fullName,
        createdAt: typeof rawFld?.createdAt === 'string' ? rawFld.createdAt : now,
        updatedAt: typeof rawFld?.updatedAt === 'string' ? rawFld.updatedAt : now,
      });
      existingFolderIds.add(fldId);
      addedFolderIds.push(fldId);
      restoredFolders += 1;
    }

    // Ensure restored folders don't point to non-existent parent folders
    for (const fldId of addedFolderIds) {
      const fld = idx.folders.find((f) => f.id === fldId);
      if (fld && fld.parentId && !existingFolderIds.has(fld.parentId)) {
        fld.parentId = '';
      }
    }

    const ensureFallbackFolder = (preferredDept?: string): FolderRecord => {
      const recoveryId = 'fld_recovered_vault';
      const existing = idx.folders.find((f) => f.id === recoveryId);
      if (existing) return existing;

      const fallbackFolder: FolderRecord = {
        id: recoveryId,
        name: 'Berkas Terpulihkan',
        department:
          preferredDept && preferredDept.length >= 2
            ? preferredDept.slice(0, 64)
            : idx.categories[0]?.name || 'SPK RKK',
        description: 'Folder pemulihan otomatis untuk berkas yang ada di penyimpanan server.',
        parentId: '',
        createdByUid: emp.uid,
        createdByName: emp.fullName,
        createdAt: now,
        updatedAt: now,
      };
      idx.folders.push(fallbackFolder);
      existingFolderIds.add(recoveryId);
      restoredFolders += 1;
      return fallbackFolder;
    };

    // 3. Restore missing files from Firestore metadata (never drop previously uploaded metadata)
    const existingFileIds = new Set(idx.files.map((f) => f.id));
    const existingStorageNames = new Set(idx.files.map((f) => path.basename(f.storageName)));
    const deletedFileIdSet = new Set(idx.deletedFileIds || []);
    const incomingFiles = Array.isArray(req.body?.files) ? req.body.files : [];

    for (const rawFile of incomingFiles) {
      const fileId = typeof rawFile?.id === 'string' ? rawFile.id.trim() : '';
      const storageName =
        typeof rawFile?.storageName === 'string' ? path.basename(rawFile.storageName.trim()) : '';

      if (
        !/^[a-zA-Z0-9_-]{1,128}$/.test(fileId) ||
        !storageName ||
        deletedFileIdSet.has(fileId) ||
        existingFileIds.has(fileId) ||
        existingStorageNames.has(storageName)
      ) {
        continue;
      }

      const diskPath = path.join(FILES_DIR, storageName);
      let diskSize = 0;
      let diskMtimeIso = now;
      if (fs.existsSync(diskPath)) {
        try {
          const stat = fs.statSync(diskPath);
          if (stat.isFile()) {
            diskSize = stat.size;
            diskMtimeIso = stat.mtime.toISOString();
          }
        } catch {
          // keep fallback size
        }
      }

      const requestedFolderId =
        typeof rawFile?.folderId === 'string' ? rawFile.folderId.trim() : '';
      const department =
        typeof rawFile?.department === 'string' && rawFile.department.trim().length >= 2
          ? rawFile.department.trim().slice(0, 64)
          : idx.categories[0]?.name || 'SPK RKK';

      let targetFolderId = requestedFolderId;
      if (!targetFolderId || !existingFolderIds.has(targetFolderId)) {
        const deptFolder = idx.folders.find((f) => f.department === department);
        targetFolderId = deptFolder ? deptFolder.id : ensureFallbackFolder(department).id;
      }

      const fileName =
        typeof rawFile?.name === 'string' && rawFile.name.trim().length > 0
          ? rawFile.name.trim().slice(0, 140)
          : storageName.slice(0, 140);
      const originalName =
        typeof rawFile?.originalName === 'string' && rawFile.originalName.trim().length > 0
          ? rawFile.originalName.trim().slice(0, 180)
          : storageName.slice(0, 180);

      idx.files.push({
        id: fileId,
        name: fileName,
        originalName,
        mimeType:
          typeof rawFile?.mimeType === 'string' && rawFile.mimeType.trim().length > 0
            ? rawFile.mimeType.trim().slice(0, 120)
            : guessMimeType(originalName),
        sizeBytes:
          typeof rawFile?.sizeBytes === 'number' && rawFile.sizeBytes >= 0
            ? rawFile.sizeBytes
            : diskSize,
        folderId: targetFolderId,
        department,
        description:
          typeof rawFile?.description === 'string' ? rawFile.description.trim().slice(0, 300) : '',
        ...(typeof rawFile?.masterEmployeeId === 'string' &&
        /^[a-zA-Z0-9_-]{1,128}$/.test(rawFile.masterEmployeeId.trim())
          ? { masterEmployeeId: rawFile.masterEmployeeId.trim() }
          : {}),
        storageName,
        uploadedByUid:
          typeof rawFile?.uploadedByUid === 'string' && rawFile.uploadedByUid.trim()
            ? rawFile.uploadedByUid.trim()
            : emp.uid,
        uploadedByName:
          typeof rawFile?.uploadedByName === 'string' && rawFile.uploadedByName.trim()
            ? rawFile.uploadedByName.trim().slice(0, 100)
            : emp.fullName,
        uploadedByEmail:
          typeof rawFile?.uploadedByEmail === 'string' && rawFile.uploadedByEmail.trim()
            ? rawFile.uploadedByEmail.trim()
            : emp.email,
        downloadCount:
          typeof rawFile?.downloadCount === 'number' && rawFile.downloadCount >= 0
            ? rawFile.downloadCount
            : 0,
        status: isSpkRkkRecord({ department, folderId: targetFolderId }, idx.folders)
          ? 'active'
          : rawFile?.status === 'archived'
            ? 'archived'
            : 'active',
        createdAt: typeof rawFile?.createdAt === 'string' ? rawFile.createdAt : diskMtimeIso,
        updatedAt: typeof rawFile?.updatedAt === 'string' ? rawFile.updatedAt : now,
      });

      existingFileIds.add(fileId);
      existingStorageNames.add(storageName);
      restoredFiles += 1;
    }

    // 4. Optional fallback: scan disk for any orphaned uploaded files still not indexed
    const shouldRecoverOrphans = Boolean(req.body?.recoverOrphans) && emp.role === 'admin';
    if (shouldRecoverOrphans && fs.existsSync(FILES_DIR)) {
      const diskEntries = fs.readdirSync(FILES_DIR);
      for (const entry of diskEntries) {
        if (entry.startsWith('.')) continue;
        const safeName = path.basename(entry);
        if (existingStorageNames.has(safeName)) continue;

        const diskPath = path.join(FILES_DIR, safeName);
        let stat: fs.Stats;
        try {
          stat = fs.statSync(diskPath);
        } catch {
          continue;
        }
        if (!stat.isFile()) continue;

        const recoveryFolder = ensureFallbackFolder();
        const tsMatch = /^(\d{10,14})_/.exec(safeName);
        const parsedTs = tsMatch ? Number(tsMatch[1]) : NaN;
        const createdAt =
          Number.isFinite(parsedTs) && parsedTs > 1500000000000 && parsedTs < 2500000000000
            ? new Date(parsedTs).toISOString()
            : stat.mtime.toISOString();

        idx.files.push({
          id: makeId('fil'),
          name: safeName,
          originalName: safeName,
          mimeType: guessMimeType(safeName),
          sizeBytes: stat.size,
          folderId: recoveryFolder.id,
          department: recoveryFolder.department,
          description: 'Dipulihkan otomatis dari penyimpanan server',
          storageName: safeName,
          uploadedByUid: emp.uid,
          uploadedByName: emp.fullName,
          uploadedByEmail: emp.email,
          downloadCount: 0,
          status: 'active',
          createdAt,
          updatedAt: now,
        });
        existingStorageNames.add(safeName);
        restoredFiles += 1;
      }
    }

    // 5. Restore missing emergency trolley reports
    const existingReportIds = new Set(idx.emergencyTrolleyReports.map((r) => r.id));
    const incomingReports = Array.isArray(req.body?.emergencyTrolleyReports)
      ? req.body.emergencyTrolleyReports
      : [];
    for (const rawRep of incomingReports) {
      const repId = typeof rawRep?.id === 'string' ? rawRep.id.trim() : '';
      const folderId = typeof rawRep?.folderId === 'string' ? rawRep.folderId.trim() : '';
      const tanggal = typeof rawRep?.tanggal === 'string' ? rawRep.tanggal.trim().slice(0, 20) : '';
      const namaApoteker =
        typeof rawRep?.namaApoteker === 'string' ? rawRep.namaApoteker.trim().slice(0, 100) : '';
      const tanggalKadaluarsa =
        typeof rawRep?.tanggalKadaluarsa === 'string'
          ? rawRep.tanggalKadaluarsa.trim().slice(0, 20)
          : '';
      const jumlahObat = Number(rawRep?.jumlahObat);
      const jumlahBmhp = Number(rawRep?.jumlahBmhp);

      if (
        !/^[a-zA-Z0-9_-]{1,128}$/.test(repId) ||
        existingReportIds.has(repId) ||
        !tanggal ||
        namaApoteker.length < 2 ||
        !tanggalKadaluarsa ||
        !Number.isInteger(jumlahObat) ||
        jumlahObat < 0 ||
        !Number.isInteger(jumlahBmhp) ||
        jumlahBmhp < 0
      ) {
        continue;
      }

      const fallbackTrolleyFolder = idx.folders.find(
        (f) => f.name.trim().toLowerCase() === 'laporan troli emergensi'
      );
      const resolvedFolderId = existingFolderIds.has(folderId)
        ? folderId
        : fallbackTrolleyFolder?.id || ensureFallbackFolder().id;

      idx.emergencyTrolleyReports.push({
        id: repId,
        folderId: resolvedFolderId,
        tanggal,
        namaApoteker,
        depoUnit:
          typeof rawRep?.depoUnit === 'string'
            ? rawRep.depoUnit.trim().slice(0, 100)
            : '',
        jumlahObat,
        keteranganObat:
          typeof rawRep?.keteranganObat === 'string'
            ? rawRep.keteranganObat.trim().slice(0, 300)
            : '',
        jumlahBmhp,
        keteranganBmhp:
          typeof rawRep?.keteranganBmhp === 'string'
            ? rawRep.keteranganBmhp.trim().slice(0, 300)
            : '',
        tanggalKadaluarsa,
        gambar1:
          typeof rawRep?.gambar1 === 'string' ? path.basename(rawRep.gambar1.trim()).slice(0, 180) : '',
        gambar2:
          typeof rawRep?.gambar2 === 'string' ? path.basename(rawRep.gambar2.trim()).slice(0, 180) : '',
        gambar3:
          typeof rawRep?.gambar3 === 'string' ? path.basename(rawRep.gambar3.trim()).slice(0, 180) : '',
        submittedByUid:
          typeof rawRep?.submittedByUid === 'string' && rawRep.submittedByUid.trim()
            ? rawRep.submittedByUid.trim()
            : emp.uid,
        submittedByName:
          typeof rawRep?.submittedByName === 'string' && rawRep.submittedByName.trim()
            ? rawRep.submittedByName.trim().slice(0, 100)
            : emp.fullName,
        createdAt: typeof rawRep?.createdAt === 'string' ? rawRep.createdAt : now,
        updatedAt: typeof rawRep?.updatedAt === 'string' ? rawRep.updatedAt : now,
      });
      existingReportIds.add(repId);
      restoredReports += 1;
    }

    // 6. Restore missing temperature monitoring reports
    const existingTempIds = new Set(idx.temperatureMonitoringReports.map((r) => r.id));
    const incomingTempReports = Array.isArray(req.body?.temperatureMonitoringReports)
      ? req.body.temperatureMonitoringReports
      : [];
    for (const rawTemp of incomingTempReports) {
      const repId = typeof rawTemp?.id === 'string' ? rawTemp.id.trim() : '';
      const folderId = typeof rawTemp?.folderId === 'string' ? rawTemp.folderId.trim() : '';
      const namaUnitDepo =
        typeof rawTemp?.namaUnitDepo === 'string' ? rawTemp.namaUnitDepo.trim().slice(0, 100) : '';
      const bulan = typeof rawTemp?.bulan === 'string' ? rawTemp.bulan.trim().slice(0, 20) : '';
      const tahun = Number(rawTemp?.tahun);

      if (
        !/^[a-zA-Z0-9_-]{1,128}$/.test(repId) ||
        existingTempIds.has(repId) ||
        namaUnitDepo.length < 2 ||
        bulan.length < 2 ||
        !Number.isInteger(tahun) ||
        tahun < 2000 ||
        tahun > 2100
      ) {
        continue;
      }

      const resolvedFolderId = existingFolderIds.has(folderId)
        ? folderId
        : ensureFallbackFolder().id;

      idx.temperatureMonitoringReports.push({
        id: repId,
        folderId: resolvedFolderId,
        namaUnitDepo,
        bulan,
        tahun,
        gambar:
          typeof rawTemp?.gambar === 'string'
            ? path.basename(rawTemp.gambar.trim()).slice(0, 180)
            : '',
        keterangan:
          typeof rawTemp?.keterangan === 'string' ? rawTemp.keterangan.trim().slice(0, 500) : '',
        submittedByUid:
          typeof rawTemp?.submittedByUid === 'string' && rawTemp.submittedByUid.trim()
            ? rawTemp.submittedByUid.trim()
            : emp.uid,
        submittedByName:
          typeof rawTemp?.submittedByName === 'string' && rawTemp.submittedByName.trim()
            ? rawTemp.submittedByName.trim().slice(0, 100)
            : emp.fullName,
        createdAt: typeof rawTemp?.createdAt === 'string' ? rawTemp.createdAt : now,
        updatedAt: typeof rawTemp?.updatedAt === 'string' ? rawTemp.updatedAt : now,
      });
      existingTempIds.add(repId);
      restoredTemperatureReports += 1;
    }

    // 7. Restore missing employee absence reports
    const existingAbsenceIds = new Set(idx.employeeAbsenceReports.map((r) => r.id));
    const incomingAbsenceReports = Array.isArray(req.body?.employeeAbsenceReports)
      ? req.body.employeeAbsenceReports
      : [];
    for (const rawAbs of incomingAbsenceReports) {
      const repId = typeof rawAbs?.id === 'string' ? rawAbs.id.trim() : '';
      const tanggal = typeof rawAbs?.tanggal === 'string' ? rawAbs.tanggal.trim().slice(0, 20) : '';
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(repId) || existingAbsenceIds.has(repId) || tanggal.length < 4) {
        continue;
      }
      const parsedSlots = normalizeAbsenceSlotsInput(rawAbs as Record<string, unknown>, true);
      if (!parsedSlots.ok) continue;

      idx.employeeAbsenceReports.push({
        id: repId,
        tanggal,
        ...parsedSlots.slots,
        createdByUid:
          typeof rawAbs?.createdByUid === 'string' && rawAbs.createdByUid.trim()
            ? rawAbs.createdByUid.trim()
            : emp.uid,
        createdByName:
          typeof rawAbs?.createdByName === 'string' && rawAbs.createdByName.trim()
            ? rawAbs.createdByName.trim().slice(0, 100)
            : emp.fullName,
        createdAt: typeof rawAbs?.createdAt === 'string' ? rawAbs.createdAt : now,
        updatedAt: typeof rawAbs?.updatedAt === 'string' ? rawAbs.updatedAt : now,
      });
      existingAbsenceIds.add(repId);
      restoredAbsenceReports += 1;
    }

    // 8. Restore missing master employees
    const existingMasterIds = new Set(idx.masterEmployees.map((m) => m.id));
    const existingMasterNames = new Set(
      idx.masterEmployees.map((m) => m.name.trim().toLowerCase())
    );
    let maxMasterOrder = idx.masterEmployees.reduce(
      (max, item) => (Number.isFinite(item.order) && item.order > max ? item.order : max),
      0
    );
    const incomingMasterEmployees = Array.isArray(req.body?.masterEmployees)
      ? req.body.masterEmployees
      : [];
    for (const rawMaster of incomingMasterEmployees) {
      const mId = typeof rawMaster?.id === 'string' ? rawMaster.id.trim() : '';
      const name = typeof rawMaster?.name === 'string' ? rawMaster.name.trim().slice(0, 100) : '';
      if (
        !/^[a-zA-Z0-9_-]{1,128}$/.test(mId) ||
        existingMasterIds.has(mId) ||
        name.length < 2 ||
        existingMasterNames.has(name.toLowerCase())
      ) {
        continue;
      }
      const orderVal =
        typeof rawMaster?.order === 'number' && Number.isInteger(rawMaster.order) && rawMaster.order >= 0
          ? rawMaster.order
          : ++maxMasterOrder;
      if (orderVal > maxMasterOrder) maxMasterOrder = orderVal;

      idx.masterEmployees.push({
        id: mId,
        name,
        order: orderVal,
        workSchedule: resolveWorkSchedule(rawMaster?.workSchedule, name),
        createdByUid:
          typeof rawMaster?.createdByUid === 'string' && rawMaster.createdByUid.trim()
            ? rawMaster.createdByUid.trim()
            : emp.uid,
        createdAt: typeof rawMaster?.createdAt === 'string' ? rawMaster.createdAt : now,
        updatedAt: typeof rawMaster?.updatedAt === 'string' ? rawMaster.updatedAt : now,
      });
      existingMasterIds.add(mId);
      existingMasterNames.add(name.toLowerCase());
      restoredMasterEmployees += 1;
    }

    // 9. Restore missing ATK / supply requests
    const existingAtkIds = new Set(idx.atkRequests.map((r) => r.id));
    const incomingAtkRequests = Array.isArray(req.body?.atkRequests) ? req.body.atkRequests : [];
    const fallbackAtkFolder = idx.folders.find((f) =>
      f.name.trim().toLowerCase().includes('permintaan')
    );
    for (const rawAtk of incomingAtkRequests) {
      const repId = typeof rawAtk?.id === 'string' ? rawAtk.id.trim() : '';
      const folderId = typeof rawAtk?.folderId === 'string' ? rawAtk.folderId.trim() : '';
      const tanggalPermintaan =
        typeof rawAtk?.tanggalPermintaan === 'string'
          ? rawAtk.tanggalPermintaan.trim().slice(0, 20)
          : '';
      const depoUnit =
        typeof rawAtk?.depoUnit === 'string' ? rawAtk.depoUnit.trim().slice(0, 100) : '';
      if (
        !/^[a-zA-Z0-9_-]{1,128}$/.test(repId) ||
        existingAtkIds.has(repId) ||
        tanggalPermintaan.length < 4 ||
        depoUnit.length < 2
      ) {
        continue;
      }
      const parsedSlots = normalizeAtkSlotsInput(rawAtk as Record<string, unknown>);
      if (!parsedSlots.ok) continue;

      const resolvedFolderId = existingFolderIds.has(folderId)
        ? folderId
        : fallbackAtkFolder?.id || ensureFallbackFolder().id;

      idx.atkRequests.push({
        id: repId,
        folderId: resolvedFolderId,
        tanggalPermintaan,
        depoUnit,
        ...parsedSlots.slots,
        keterangan:
          typeof rawAtk?.keterangan === 'string' ? rawAtk.keterangan.trim().slice(0, 500) : '',
        submittedByUid:
          typeof rawAtk?.submittedByUid === 'string' && rawAtk.submittedByUid.trim()
            ? rawAtk.submittedByUid.trim()
            : emp.uid,
        submittedByName:
          typeof rawAtk?.submittedByName === 'string' && rawAtk.submittedByName.trim()
            ? rawAtk.submittedByName.trim().slice(0, 100)
            : emp.fullName,
        createdAt: typeof rawAtk?.createdAt === 'string' ? rawAtk.createdAt : now,
        updatedAt: typeof rawAtk?.updatedAt === 'string' ? rawAtk.updatedAt : now,
      });
      existingAtkIds.add(repId);
      restoredAtkRequests += 1;
    }

    // 10. Restore missing master ATK items (admin only)
    const existingMasterAtkIds = new Set(idx.masterAtkItems.map((m) => m.id));
    const existingMasterAtkNames = new Set(
      idx.masterAtkItems.map((m) => m.name.trim().toLowerCase())
    );
    const incomingMasterAtkItems =
      emp.role === 'admin' && Array.isArray(req.body?.masterAtkItems)
        ? req.body.masterAtkItems
        : [];
    for (const rawMatk of incomingMasterAtkItems) {
      const mId = typeof rawMatk?.id === 'string' ? rawMatk.id.trim() : '';
      const name = typeof rawMatk?.name === 'string' ? rawMatk.name.trim().slice(0, 120) : '';
      const rawUnit =
        typeof rawMatk?.defaultUnit === 'string'
          ? rawMatk.defaultUnit.trim().toUpperCase()
          : '';
      const defaultUnit = (VALID_ATK_UNITS.has(rawUnit) ? rawUnit : '') as AtkUnitSlotValue;
      const note = typeof rawMatk?.note === 'string' ? rawMatk.note.trim().slice(0, 120) : '';

      const rawStockQty = Number(rawMatk?.stockQty);
      const stockQty =
        Number.isInteger(rawStockQty) && rawStockQty >= 0 && rawStockQty <= 1000000
          ? rawStockQty
          : 0;

      if (
        !/^[a-zA-Z0-9_-]{1,128}$/.test(mId) ||
        existingMasterAtkIds.has(mId) ||
        name.length < 1 ||
        existingMasterAtkNames.has(name.toLowerCase())
      ) {
        continue;
      }

      idx.masterAtkItems.push({
        id: mId,
        name,
        defaultUnit,
        note,
        stockQty,
        createdByUid:
          typeof rawMatk?.createdByUid === 'string' && rawMatk.createdByUid.trim()
            ? rawMatk.createdByUid.trim()
            : emp.uid,
        createdByName:
          typeof rawMatk?.createdByName === 'string' && rawMatk.createdByName.trim()
            ? rawMatk.createdByName.trim().slice(0, 100)
            : emp.fullName,
        createdAt: typeof rawMatk?.createdAt === 'string' ? rawMatk.createdAt : now,
        updatedAt: typeof rawMatk?.updatedAt === 'string' ? rawMatk.updatedAt : now,
      });
      existingMasterAtkIds.add(mId);
      existingMasterAtkNames.add(name.toLowerCase());
      restoredMasterAtkItems += 1;
    }

    // 11. Restore missing shift schedules
    const existingShiftIds = new Set(idx.shiftSchedules.map((s) => s.id));
    const incomingShiftSchedules = Array.isArray(req.body?.shiftSchedules)
      ? req.body.shiftSchedules
      : [];
    for (const rawShift of incomingShiftSchedules) {
      const sId = typeof rawShift?.id === 'string' ? rawShift.id.trim() : '';
      const monthYm = typeof rawShift?.monthYm === 'string' ? rawShift.monthYm.trim() : '';
      const depoUnit =
        typeof rawShift?.depoUnit === 'string' ? rawShift.depoUnit.trim().slice(0, 80) : '';
      const employeeName =
        typeof rawShift?.employeeName === 'string'
          ? rawShift.employeeName.trim().slice(0, 100)
          : '';
      if (
        !/^[a-zA-Z0-9_-]{1,128}$/.test(sId) ||
        existingShiftIds.has(sId) ||
        !/^\d{4}-\d{2}$/.test(monthYm) ||
        depoUnit.length < 2 ||
        employeeName.length < 2
      ) {
        continue;
      }
      const orderVal =
        typeof rawShift?.order === 'number' && Number.isInteger(rawShift.order) && rawShift.order >= 0
          ? rawShift.order
          : idx.shiftSchedules.length + 1;
      const days = normalizeShiftDaysArray(rawShift?.days, getDaysInMonthYmServer(monthYm));
      idx.shiftSchedules.push({
        id: sId,
        monthYm,
        depoUnit,
        employeeName,
        order: orderVal,
        days,
        createdByUid:
          typeof rawShift?.createdByUid === 'string' && rawShift.createdByUid.trim()
            ? rawShift.createdByUid.trim()
            : emp.uid,
        createdAt: typeof rawShift?.createdAt === 'string' ? rawShift.createdAt : now,
        updatedAt: typeof rawShift?.updatedAt === 'string' ? rawShift.updatedAt : now,
      });
      existingShiftIds.add(sId);
      restoredShiftSchedules += 1;
    }

    if (
      restoredCategories > 0 ||
      restoredFolders > 0 ||
      restoredFiles > 0 ||
      restoredReports > 0 ||
      restoredTemperatureReports > 0 ||
      restoredAbsenceReports > 0 ||
      restoredMasterEmployees > 0 ||
      restoredAtkRequests > 0 ||
      restoredMasterAtkItems > 0 ||
      restoredShiftSchedules > 0
    ) {
      idx.files.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      idx.emergencyTrolleyReports.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      idx.temperatureMonitoringReports.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      idx.employeeAbsenceReports.sort(
        (a, b) =>
          b.tanggal.localeCompare(a.tanggal) ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      idx.masterEmployees.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'id'));
      idx.atkRequests.sort(
        (a, b) =>
          b.tanggalPermintaan.localeCompare(a.tanggalPermintaan) ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      idx.masterAtkItems.sort((a, b) => a.name.localeCompare(b.name, 'id'));
      idx.shiftSchedules.sort(
        (a, b) =>
          b.monthYm.localeCompare(a.monthYm) ||
          a.order - b.order ||
          a.employeeName.localeCompare(b.employeeName, 'id')
      );
      writeIndex(idx);
    }

    const unarchivedSpk = ensureActiveSpkRkkFiles(idx);
    if (unarchivedSpk) {
      writeIndex(idx);
    }

    const visibleFiles =
      emp.role === 'admin' ? idx.files : idx.files.filter((f) => f.status === 'active');
    const sortedMasterEmployees = [...idx.masterEmployees].sort(
      (a, b) => a.order - b.order || a.name.localeCompare(b.name, 'id')
    );
    const sortedMasterAtkItems = [...idx.masterAtkItems].sort((a, b) =>
      a.name.localeCompare(b.name, 'id')
    );
    const sortedShiftSchedules = [...idx.shiftSchedules].sort(
      (a, b) =>
        b.monthYm.localeCompare(a.monthYm) ||
        a.order - b.order ||
        a.employeeName.localeCompare(b.employeeName, 'id')
    );

    res.json({
      restoredCategories,
      restoredFolders,
      restoredFiles,
      restoredReports,
      restoredTemperatureReports,
      restoredAbsenceReports,
      restoredMasterEmployees,
      restoredAtkRequests,
      restoredMasterAtkItems,
      restoredShiftSchedules,
      categories: idx.categories,
      folders: idx.folders,
      files: withDiskAvailability(visibleFiles),
      emergencyTrolleyReports: idx.emergencyTrolleyReports,
      temperatureMonitoringReports: idx.temperatureMonitoringReports,
      employeeAbsenceReports: idx.employeeAbsenceReports,
      masterEmployees: sortedMasterEmployees,
      atkRequests: idx.atkRequests,
      masterAtkItems: sortedMasterAtkItems,
      shiftSchedules: sortedShiftSchedules,
      stockOpnamePlans: idx.stockOpnamePlans,
      notulenLetters: idx.notulenLetters,
      umanPackages: idx.umanPackages,
      deletedFileIds: idx.deletedFileIds || [],
    });
  });

  app.post(
    '/api/vault/emergency-trolley',
    requireEmployee,
    handleTrolleyImagesUpload,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const idx = readIndex();
      const uploadedFiles = req.files as
        | { [fieldname: string]: Express.Multer.File[] }
        | undefined;
      const g1File = uploadedFiles?.gambar1?.[0];
      const g2File = uploadedFiles?.gambar2?.[0];
      const g3File = uploadedFiles?.gambar3?.[0];

      const cleanupUploaded = () => {
        if (g1File) removeTrolleyImageFile(g1File.filename);
        if (g2File) removeTrolleyImageFile(g2File.filename);
        if (g3File) removeTrolleyImageFile(g3File.filename);
      };

      const folderId = typeof req.body?.folderId === 'string' ? req.body.folderId.trim() : '';
      const folder = idx.folders.find((f) => f.id === folderId);
      if (!folder) {
        cleanupUploaded();
        res.status(400).json({ error: 'Folder tujuan tidak ditemukan.' });
        return;
      }

      const tanggal = typeof req.body?.tanggal === 'string' ? req.body.tanggal.trim() : '';
      const namaApoteker =
        typeof req.body?.namaApoteker === 'string' ? req.body.namaApoteker.trim() : '';
      const depoUnit =
        typeof req.body?.depoUnit === 'string'
          ? req.body.depoUnit.trim().slice(0, 100)
          : '';
      const jumlahObat = Number(req.body?.jumlahObat);
      const keteranganObat =
        typeof req.body?.keteranganObat === 'string'
          ? req.body.keteranganObat.trim().slice(0, 300)
          : '';
      const jumlahBmhp = Number(req.body?.jumlahBmhp);
      const keteranganBmhp =
        typeof req.body?.keteranganBmhp === 'string'
          ? req.body.keteranganBmhp.trim().slice(0, 300)
          : '';
      const tanggalKadaluarsa =
        typeof req.body?.tanggalKadaluarsa === 'string' ? req.body.tanggalKadaluarsa.trim() : '';

      if (tanggal.length < 4 || tanggal.length > 20) {
        cleanupUploaded();
        res.status(400).json({ error: 'Tanggal wajib diisi.' });
        return;
      }
      if (namaApoteker.length < 2 || namaApoteker.length > 100) {
        cleanupUploaded();
        res.status(400).json({ error: 'Nama Apoteker wajib diisi (2–100 karakter).' });
        return;
      }
      if (!Number.isInteger(jumlahObat) || jumlahObat < 0 || jumlahObat > 1000000) {
        cleanupUploaded();
        res.status(400).json({ error: 'Jumlah Obat harus berupa angka bulat >= 0.' });
        return;
      }
      if (!Number.isInteger(jumlahBmhp) || jumlahBmhp < 0 || jumlahBmhp > 1000000) {
        cleanupUploaded();
        res.status(400).json({ error: 'Jumlah BMHP harus berupa angka bulat >= 0.' });
        return;
      }
      if (tanggalKadaluarsa.length < 4 || tanggalKadaluarsa.length > 20) {
        cleanupUploaded();
        res.status(400).json({ error: 'Tanggal Kadaluarsa wajib diisi.' });
        return;
      }

      const clientId =
        typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.id)
          ? req.body.id
          : makeId('trp');
      const now = new Date().toISOString();

      const report: EmergencyTrolleyReportRecord = {
        id: clientId,
        folderId: folder.id,
        tanggal,
        namaApoteker,
        depoUnit,
        jumlahObat,
        keteranganObat,
        jumlahBmhp,
        keteranganBmhp,
        tanggalKadaluarsa,
        gambar1: g1File ? g1File.filename : '',
        gambar2: g2File ? g2File.filename : '',
        gambar3: g3File ? g3File.filename : '',
        submittedByUid: emp.uid,
        submittedByName: emp.fullName,
        createdAt: now,
        updatedAt: now,
      };

      idx.emergencyTrolleyReports.unshift(report);
      const auditLog = appendAuditLog(idx, emp, {
        action: 'create',
        fileId: report.id,
        fileName: `Laporan Troli ${report.tanggal}${report.depoUnit ? ` (${report.depoUnit})` : ''} - ${report.namaApoteker}`,
        folderId: folder.id,
        detail: 'Menambahkan laporan troli emergensi baru',
      });
      writeIndex(idx);
      res.status(201).json({ report, auditLog });
    }
  );

  app.get(
    '/api/vault/emergency-trolley/export/excel',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const idx = readIndex();
        const folderId = typeof req.query?.folderId === 'string' ? req.query.folderId.trim() : '';
        const q = typeof req.query?.q === 'string' ? req.query.q.trim().toLowerCase() : '';
        const folder = folderId ? idx.folders.find((f) => f.id === folderId) : undefined;

        let reports = folderId
          ? idx.emergencyTrolleyReports.filter((r) => r.folderId === folderId)
          : idx.emergencyTrolleyReports;

        if (q) {
          reports = reports.filter(
            (r) =>
              r.namaApoteker.toLowerCase().includes(q) ||
              (r.depoUnit || '').toLowerCase().includes(q) ||
              r.tanggal.toLowerCase().includes(q) ||
              r.tanggalKadaluarsa.toLowerCase().includes(q) ||
              (r.keteranganObat || '').toLowerCase().includes(q) ||
              (r.keteranganBmhp || '').toLowerCase().includes(q) ||
              r.submittedByName.toLowerCase().includes(q)
          );
        }

        const buffer = await buildBulkTrolleyExcelBuffer(
          reports,
          folder?.name || 'LAPORAN TROLI EMERGENSI'
        );
        const fileName = `laporan-troli-emergensi-${new Date().toISOString().slice(0, 10)}.xlsx`;
        appendAuditLog(idx, req.employee!, {
          action: 'download',
          fileId: folder?.id || 'fld_laporan_troli_emergensi',
          fileName,
          folderId: folder?.id || '',
          folderName: folder ? getFolderPathLabelServer(idx, folder.id) : 'LAPORAN TROLI EMERGENSI',
          detail: `Mengunduh rekap Excel laporan troli (${reports.length} data)`,
        });
        writeIndex(idx);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.send(buffer);
      } catch (err) {
        console.error('Excel bulk export error:', err);
        res.status(500).json({ error: 'Gagal membuat file Excel laporan.' });
      }
    }
  );

  app.get(
    '/api/vault/emergency-trolley/:reportId/export/excel',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { reportId } = req.params;
        const idx = readIndex();
        const report = idx.emergencyTrolleyReports.find((r) => r.id === reportId);
        if (!report) {
          res.status(404).json({ error: 'Data laporan tidak ditemukan.' });
          return;
        }
        const folder = idx.folders.find((f) => f.id === report.folderId);
        const buffer = await buildSingleTrolleyExcelBuffer(
          report,
          folder?.name || 'LAPORAN TROLI EMERGENSI'
        );
        const safeUnit = (report.depoUnit || report.namaApoteker || 'laporan')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 40);
        const fileName = `laporan-troli-${safeUnit || 'entry'}-${report.tanggal || 'data'}.xlsx`;
        appendAuditLog(idx, req.employee!, {
          action: 'download',
          fileId: report.id,
          fileName,
          folderId: report.folderId,
          detail: `Mengunduh Excel laporan troli (${report.namaApoteker})`,
        });
        writeIndex(idx);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.send(buffer);
      } catch (err) {
        console.error('Excel single export error:', err);
        res.status(500).json({ error: 'Gagal membuat file Excel laporan.' });
      }
    }
  );

  app.get(
    '/api/vault/emergency-trolley/images/:imageName',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const safeName = path.basename(req.params.imageName || '');
      if (!/^[a-zA-Z0-9_.\-]{1,180}$/.test(safeName)) {
        res.status(400).json({ error: 'Nama gambar tidak valid.' });
        return;
      }
      const idx = readIndex();
      const referenced = idx.emergencyTrolleyReports.some(
        (r) => r.gambar1 === safeName || r.gambar2 === safeName || r.gambar3 === safeName
      );
      if (!referenced) {
        res.status(404).json({ error: 'Gambar tidak ditemukan.' });
        return;
      }
      const baseDir = path.resolve(TROLLEY_IMAGES_DIR);
      const diskPath = path.resolve(baseDir, safeName);
      if (!diskPath.startsWith(baseDir + path.sep) || !fs.existsSync(diskPath)) {
        res.status(404).json({ error: 'File gambar tidak tersedia di penyimpanan.' });
        return;
      }
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(diskPath);
    }
  );

  app.patch(
    '/api/vault/emergency-trolley/:reportId',
    requireEmployee,
    handleTrolleyImagesUpload,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const uploadedFiles = req.files as
        | { [fieldname: string]: Express.Multer.File[] }
        | undefined;
      const g1File = uploadedFiles?.gambar1?.[0];
      const g2File = uploadedFiles?.gambar2?.[0];
      const g3File = uploadedFiles?.gambar3?.[0];

      const cleanupUploaded = () => {
        if (g1File) removeTrolleyImageFile(g1File.filename);
        if (g2File) removeTrolleyImageFile(g2File.filename);
        if (g3File) removeTrolleyImageFile(g3File.filename);
      };

      if (emp.role !== 'admin') {
        cleanupUploaded();
        res.status(403).json({ error: 'Hanya admin yang dapat mengedit laporan troli emergensi.' });
        return;
      }
      const { reportId } = req.params;
      const idx = readIndex();
      const target = idx.emergencyTrolleyReports.find((r) => r.id === reportId);
      if (!target) {
        cleanupUploaded();
        res.status(404).json({ error: 'Data laporan tidak ditemukan.' });
        return;
      }

      if (req.body?.tanggal !== undefined) {
        const v = typeof req.body.tanggal === 'string' ? req.body.tanggal.trim() : '';
        if (v.length < 4 || v.length > 20) {
          cleanupUploaded();
          res.status(400).json({ error: 'Tanggal wajib diisi.' });
          return;
        }
        target.tanggal = v;
      }
      if (req.body?.namaApoteker !== undefined) {
        const v = typeof req.body.namaApoteker === 'string' ? req.body.namaApoteker.trim() : '';
        if (v.length < 2 || v.length > 100) {
          cleanupUploaded();
          res.status(400).json({ error: 'Nama Apoteker wajib diisi (2–100 karakter).' });
          return;
        }
        target.namaApoteker = v;
      }
      if (req.body?.depoUnit !== undefined) {
        target.depoUnit =
          typeof req.body.depoUnit === 'string'
            ? req.body.depoUnit.trim().slice(0, 100)
            : '';
      }
      if (req.body?.jumlahObat !== undefined) {
        const v = Number(req.body.jumlahObat);
        if (!Number.isInteger(v) || v < 0 || v > 1000000) {
          cleanupUploaded();
          res.status(400).json({ error: 'Jumlah Obat harus berupa angka bulat >= 0.' });
          return;
        }
        target.jumlahObat = v;
      }
      if (req.body?.keteranganObat !== undefined) {
        target.keteranganObat =
          typeof req.body.keteranganObat === 'string'
            ? req.body.keteranganObat.trim().slice(0, 300)
            : '';
      }
      if (req.body?.jumlahBmhp !== undefined) {
        const v = Number(req.body.jumlahBmhp);
        if (!Number.isInteger(v) || v < 0 || v > 1000000) {
          cleanupUploaded();
          res.status(400).json({ error: 'Jumlah BMHP harus berupa angka bulat >= 0.' });
          return;
        }
        target.jumlahBmhp = v;
      }
      if (req.body?.keteranganBmhp !== undefined) {
        target.keteranganBmhp =
          typeof req.body.keteranganBmhp === 'string'
            ? req.body.keteranganBmhp.trim().slice(0, 300)
            : '';
      }
      if (req.body?.tanggalKadaluarsa !== undefined) {
        const v =
          typeof req.body.tanggalKadaluarsa === 'string' ? req.body.tanggalKadaluarsa.trim() : '';
        if (v.length < 4 || v.length > 20) {
          cleanupUploaded();
          res.status(400).json({ error: 'Tanggal Kadaluarsa wajib diisi.' });
          return;
        }
        target.tanggalKadaluarsa = v;
      }

      if (g1File) {
        if (target.gambar1) removeTrolleyImageFile(target.gambar1);
        target.gambar1 = g1File.filename;
      } else if (req.body?.clearGambar1 === 'true') {
        if (target.gambar1) removeTrolleyImageFile(target.gambar1);
        target.gambar1 = '';
      }

      if (g2File) {
        if (target.gambar2) removeTrolleyImageFile(target.gambar2);
        target.gambar2 = g2File.filename;
      } else if (req.body?.clearGambar2 === 'true') {
        if (target.gambar2) removeTrolleyImageFile(target.gambar2);
        target.gambar2 = '';
      }

      if (g3File) {
        if (target.gambar3) removeTrolleyImageFile(target.gambar3);
        target.gambar3 = g3File.filename;
      } else if (req.body?.clearGambar3 === 'true') {
        if (target.gambar3) removeTrolleyImageFile(target.gambar3);
        target.gambar3 = '';
      }

      target.updatedAt = new Date().toISOString();
      const auditLog = appendAuditLog(idx, emp, {
        action: 'update',
        fileId: target.id,
        fileName: `Laporan Troli ${target.tanggal}${target.depoUnit ? ` (${target.depoUnit})` : ''} - ${target.namaApoteker}`,
        folderId: target.folderId,
        detail: 'Merubah data laporan troli emergensi',
      });
      writeIndex(idx);
      res.json({ report: target, auditLog });
    }
  );

  app.delete('/api/vault/emergency-trolley/:reportId', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    if (emp.role !== 'admin') {
      res.status(403).json({ error: 'Hanya admin yang dapat menghapus laporan troli emergensi.' });
      return;
    }
    const { reportId } = req.params;
    const idx = readIndex();
    const target = idx.emergencyTrolleyReports.find((r) => r.id === reportId);
    if (!target) {
      res.status(404).json({ error: 'Data laporan tidak ditemukan.' });
      return;
    }
    if (target.gambar1) removeTrolleyImageFile(target.gambar1);
    if (target.gambar2) removeTrolleyImageFile(target.gambar2);
    if (target.gambar3) removeTrolleyImageFile(target.gambar3);
    idx.emergencyTrolleyReports = idx.emergencyTrolleyReports.filter((r) => r.id !== reportId);
    const auditLog = appendAuditLog(idx, emp, {
      action: 'delete',
      fileId: target.id,
      fileName: `Laporan Troli ${target.tanggal}${target.depoUnit ? ` (${target.depoUnit})` : ''}`,
      folderId: target.folderId,
      detail: 'Menghapus laporan troli emergensi',
    });
    writeIndex(idx);
    res.json({ deleted: true, reportId, auditLog });
  });

  // --- Temperature Monitoring Form Routes (Sub-folders of LAPORAN MONITORING SUHU) ---
  app.post(
    '/api/vault/temperature-monitoring',
    requireEmployee,
    handleTemperatureImageUpload,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const idx = readIndex();
      const uploadedFile = req.file;

      const cleanupUploaded = () => {
        if (uploadedFile) removeTemperatureImageFile(uploadedFile.filename);
      };

      const folderId = typeof req.body?.folderId === 'string' ? req.body.folderId.trim() : '';
      const folder = idx.folders.find((f) => f.id === folderId);
      if (!folder) {
        cleanupUploaded();
        res.status(400).json({ error: 'Folder tujuan tidak ditemukan.' });
        return;
      }

      const namaUnitDepo =
        typeof req.body?.namaUnitDepo === 'string' ? req.body.namaUnitDepo.trim() : '';
      const bulan = typeof req.body?.bulan === 'string' ? req.body.bulan.trim() : '';
      const tahun = Number(req.body?.tahun);
      const keterangan =
        typeof req.body?.keterangan === 'string' ? req.body.keterangan.trim().slice(0, 500) : '';

      if (namaUnitDepo.length < 2 || namaUnitDepo.length > 100) {
        cleanupUploaded();
        res.status(400).json({ error: 'Nama Unit / Depo Farmasi wajib diisi (2–100 karakter).' });
        return;
      }
      if (bulan.length < 2 || bulan.length > 20) {
        cleanupUploaded();
        res.status(400).json({ error: 'Bulan wajib dipilih.' });
        return;
      }
      if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) {
        cleanupUploaded();
        res.status(400).json({ error: 'Tahun wajib berupa angka 2000–2100.' });
        return;
      }

      const clientId =
        typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.id)
          ? req.body.id
          : makeId('tmp');
      const now = new Date().toISOString();

      const report: TemperatureMonitoringReportRecord = {
        id: clientId,
        folderId: folder.id,
        namaUnitDepo,
        bulan,
        tahun,
        gambar: uploadedFile ? uploadedFile.filename : '',
        keterangan,
        submittedByUid: emp.uid,
        submittedByName: emp.fullName,
        createdAt: now,
        updatedAt: now,
      };

      idx.temperatureMonitoringReports.unshift(report);
      const auditLog = appendAuditLog(idx, emp, {
        action: 'create',
        fileId: report.id,
        fileName: `Monitoring Suhu ${report.namaUnitDepo} (${report.bulan} ${report.tahun})`,
        folderId: folder.id,
        detail: 'Menambahkan laporan monitoring suhu',
      });
      writeIndex(idx);
      res.status(201).json({ report, auditLog });
    }
  );

  app.get(
    '/api/vault/temperature-monitoring/export/excel',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const idx = readIndex();
        const folderId = typeof req.query?.folderId === 'string' ? req.query.folderId.trim() : '';
        const q = typeof req.query?.q === 'string' ? req.query.q.trim().toLowerCase() : '';
        const folder = folderId ? idx.folders.find((f) => f.id === folderId) : undefined;

        let reports = folderId
          ? idx.temperatureMonitoringReports.filter((r) => r.folderId === folderId)
          : idx.temperatureMonitoringReports;

        if (q) {
          reports = reports.filter(
            (r) =>
              r.namaUnitDepo.toLowerCase().includes(q) ||
              r.bulan.toLowerCase().includes(q) ||
              String(r.tahun).includes(q) ||
              (r.keterangan || '').toLowerCase().includes(q) ||
              r.submittedByName.toLowerCase().includes(q)
          );
        }

        const buffer = await buildTemperatureMonitoringExcelBuffer(
          reports,
          folder?.name || 'LAPORAN MONITORING SUHU'
        );
        const safeName = (folder?.name || 'monitoring-suhu')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 40);
        const fileName = `monitoring-suhu-${safeName || 'laporan'}-${new Date().toISOString().slice(0, 10)}.xlsx`;
        appendAuditLog(idx, req.employee!, {
          action: 'download',
          fileId: folder?.id || 'fld_monitoring_suhu',
          fileName,
          folderId: folder?.id || '',
          folderName: folder ? getFolderPathLabelServer(idx, folder.id) : 'LAPORAN MONITORING SUHU',
          detail: `Mengunduh Excel monitoring suhu (${reports.length} data)`,
        });
        writeIndex(idx);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.send(buffer);
      } catch (err) {
        console.error('Temperature Excel export error:', err);
        res.status(500).json({ error: 'Gagal membuat file Excel laporan monitoring suhu.' });
      }
    }
  );

  app.get(
    '/api/vault/temperature-monitoring/images/:imageName',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const safeName = path.basename(req.params.imageName || '');
      if (!/^[a-zA-Z0-9_.\-]{1,180}$/.test(safeName)) {
        res.status(400).json({ error: 'Nama gambar tidak valid.' });
        return;
      }
      const idx = readIndex();
      const referenced = idx.temperatureMonitoringReports.some((r) => r.gambar === safeName);
      if (!referenced) {
        res.status(404).json({ error: 'Gambar tidak ditemukan.' });
        return;
      }
      const baseDir = path.resolve(TEMPERATURE_IMAGES_DIR);
      const diskPath = path.resolve(baseDir, safeName);
      if (!diskPath.startsWith(baseDir + path.sep) || !fs.existsSync(diskPath)) {
        res.status(404).json({ error: 'File gambar tidak tersedia di penyimpanan.' });
        return;
      }
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(diskPath);
    }
  );

  app.patch(
    '/api/vault/temperature-monitoring/:reportId',
    requireEmployee,
    handleTemperatureImageUpload,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const uploadedFile = req.file;
      const cleanupUploaded = () => {
        if (uploadedFile) removeTemperatureImageFile(uploadedFile.filename);
      };

      if (emp.role !== 'admin') {
        cleanupUploaded();
        res.status(403).json({
          error: 'Hanya admin yang dapat mengedit laporan monitoring suhu.',
        });
        return;
      }

      const { reportId } = req.params;
      const idx = readIndex();
      const target = idx.temperatureMonitoringReports.find((r) => r.id === reportId);
      if (!target) {
        cleanupUploaded();
        res.status(404).json({ error: 'Data laporan monitoring suhu tidak ditemukan.' });
        return;
      }

      if (req.body?.namaUnitDepo !== undefined) {
        const v = typeof req.body.namaUnitDepo === 'string' ? req.body.namaUnitDepo.trim() : '';
        if (v.length < 2 || v.length > 100) {
          cleanupUploaded();
          res.status(400).json({
            error: 'Nama Unit / Depo Farmasi wajib diisi (2–100 karakter).',
          });
          return;
        }
        target.namaUnitDepo = v;
      }

      if (req.body?.bulan !== undefined) {
        const v = typeof req.body.bulan === 'string' ? req.body.bulan.trim() : '';
        if (v.length < 2 || v.length > 20) {
          cleanupUploaded();
          res.status(400).json({ error: 'Bulan wajib dipilih.' });
          return;
        }
        target.bulan = v;
      }

      if (req.body?.tahun !== undefined) {
        const v = Number(req.body.tahun);
        if (!Number.isInteger(v) || v < 2000 || v > 2100) {
          cleanupUploaded();
          res.status(400).json({ error: 'Tahun wajib berupa angka 2000–2100.' });
          return;
        }
        target.tahun = v;
      }

      if (req.body?.keterangan !== undefined) {
        target.keterangan =
          typeof req.body.keterangan === 'string'
            ? req.body.keterangan.trim().slice(0, 500)
            : '';
      }

      if (uploadedFile) {
        if (target.gambar) removeTemperatureImageFile(target.gambar);
        target.gambar = uploadedFile.filename;
      } else if (req.body?.clearGambar === 'true') {
        if (target.gambar) removeTemperatureImageFile(target.gambar);
        target.gambar = '';
      }

      target.updatedAt = new Date().toISOString();
      const auditLog = appendAuditLog(idx, emp, {
        action: 'update',
        fileId: target.id,
        fileName: `Monitoring Suhu ${target.namaUnitDepo} (${target.bulan} ${target.tahun})`,
        folderId: target.folderId,
        detail: 'Merubah data laporan monitoring suhu',
      });
      writeIndex(idx);
      res.json({ report: target, auditLog });
    }
  );

  app.delete(
    '/api/vault/temperature-monitoring/:reportId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({
          error: 'Hanya admin yang dapat menghapus laporan monitoring suhu.',
        });
        return;
      }
      const { reportId } = req.params;
      const idx = readIndex();
      const target = idx.temperatureMonitoringReports.find((r) => r.id === reportId);
      if (!target) {
        res.status(404).json({ error: 'Data laporan monitoring suhu tidak ditemukan.' });
        return;
      }
      if (target.gambar) removeTemperatureImageFile(target.gambar);
      idx.temperatureMonitoringReports = idx.temperatureMonitoringReports.filter(
        (r) => r.id !== reportId
      );
      const auditLog = appendAuditLog(idx, emp, {
        action: 'delete',
        fileId: target.id,
        fileName: `Monitoring Suhu ${target.namaUnitDepo} (${target.bulan} ${target.tahun})`,
        folderId: target.folderId,
        detail: 'Menghapus laporan monitoring suhu',
      });
      writeIndex(idx);
      res.json({ deleted: true, reportId, auditLog });
    }
  );

  // --- Admin-Only Employee Absence Form Routes ---
  app.post('/api/vault/employee-absence', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    if (emp.role !== 'admin') {
      res.status(403).json({
        error: 'Hanya admin yang dapat mengisi form ketidakhadiran pegawai.',
      });
      return;
    }

    const tanggal = typeof req.body?.tanggal === 'string' ? req.body.tanggal.trim() : '';
    if (tanggal.length < 4 || tanggal.length > 20) {
      res.status(400).json({ error: '1. Tanggal wajib diisi.' });
      return;
    }

    const allowEmpty = Boolean(req.body?.allPresent);
    const parsedSlots = normalizeAbsenceSlotsInput(
      req.body as Record<string, unknown>,
      allowEmpty
    );
    if (!parsedSlots.ok) {
      res.status(400).json({ error: parsedSlots.error });
      return;
    }

    const clientId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.id)
        ? req.body.id
        : makeId('abs');
    const now = new Date().toISOString();

    const idx = readIndex();
    const report: EmployeeAbsenceReportRecord = {
      id: clientId,
      tanggal,
      ...parsedSlots.slots,
      createdByUid: emp.uid,
      createdByName: emp.fullName,
      createdAt: now,
      updatedAt: now,
    };

    idx.employeeAbsenceReports.unshift(report);
    const { touchedRows: syncedShiftSchedules } = syncShiftSchedulesWithAbsencesServer(idx);
    const absenceFolder = idx.folders.find((f) =>
      f.name.trim().toLowerCase().includes('kehadiran')
    );
    const auditLog = appendAuditLog(idx, emp, {
      action: 'create',
      fileId: report.id,
      fileName: `Daftar Kehadiran Pegawai (${report.tanggal})`,
      folderId: absenceFolder?.id || '',
      folderName: absenceFolder
        ? getFolderPathLabelServer(idx, absenceFolder.id)
        : 'DAFTAR KEHADIRAN PEGAWAI',
      detail: 'Menambahkan catatan kehadiran pegawai',
    });
    writeIndex(idx);
    void syncMonthlyShiftAndAbsenceArchivesServer({
      triggeredByUid: emp.uid,
      triggeredByName: emp.fullName,
    });
    res.status(201).json({ report, auditLog, syncedShiftSchedules });
  });

  app.get(
    '/api/vault/employee-absence/export/excel',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const idx = readIndex();
        const rawMonth = typeof req.query?.month === 'string' ? req.query.month.trim() : '';
        const rawYear = typeof req.query?.year === 'string' ? req.query.year.trim() : '';
        const monthYm = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : '';
        const yearMatch = /^(?:YEAR:)?(\d{4})$/.exec(rawYear || rawMonth);
        const yearStr = !monthYm && yearMatch ? yearMatch[1] : '';
        const q = typeof req.query?.q === 'string' ? req.query.q.trim().toLowerCase() : '';

        let reports = [...idx.employeeAbsenceReports].sort((a, b) =>
          (a.tanggal || '').localeCompare(b.tanggal || '')
        );
        if (monthYm) {
          reports = reports.filter((r) => (r.tanggal || '').startsWith(monthYm));
        } else if (yearStr) {
          reports = reports.filter((r) => (r.tanggal || '').startsWith(`${yearStr}-`));
        }

        const filteredDailyReports = q
          ? reports.filter((r) => {
              const slotsText = extractAbsenceSlotsArray(r)
                .map((s) => `${s.nama} ${s.alasan}`)
                .join(' ')
                .toLowerCase();
              const matText = getMaternityLeavesForDateServer(r.tanggal)
                .map((p) => `${p.employeeName} cuti melahirkan`)
                .join(' ')
                .toLowerCase();
              return (
                r.tanggal.toLowerCase().includes(q) ||
                r.createdByName.toLowerCase().includes(q) ||
                slotsText.includes(q) ||
                matText.includes(q)
              );
            })
          : reports;

        const buffer = await buildBulkEmployeeAbsenceExcelBuffer({
          periodReports: reports,
          dailyReports: filteredDailyReports,
          masterEmployees: idx.masterEmployees,
          monthYm,
          yearStr,
          searchQuery: q,
        });
        const fileName = monthYm
          ? `rekap-kehadiran-pegawai-${monthYm}.xlsx`
          : yearStr
          ? `rekap-kehadiran-pegawai-tahunan-${yearStr}-jan-des.xlsx`
          : `rekap-kehadiran-pegawai-semua-bulan-${new Date().toISOString().slice(0, 10)}.xlsx`;
        const absenceFolder = idx.folders.find((f) =>
          f.name.trim().toLowerCase().includes('kehadiran')
        );
        appendAuditLog(idx, req.employee!, {
          action: 'download',
          fileId: absenceFolder?.id || 'fld_daftar_kehadiran_pegawai',
          fileName,
          folderId: absenceFolder?.id || '',
          folderName: absenceFolder
            ? getFolderPathLabelServer(idx, absenceFolder.id)
            : 'DAFTAR KEHADIRAN PEGAWAI',
          detail: 'Mengunduh rekap Excel daftar kehadiran pegawai',
        });
        writeIndex(idx);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.send(buffer);
      } catch (err) {
        console.error('Absence Excel export error:', err);
        res.status(500).json({ error: 'Gagal membuat file Excel ketidakhadiran pegawai.' });
      }
    }
  );

  app.get(
    '/api/vault/employee-absence/:reportId/export/excel',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { reportId } = req.params;
        const idx = readIndex();
        const report = idx.employeeAbsenceReports.find((r) => r.id === reportId);
        if (!report) {
          res.status(404).json({ error: 'Data ketidakhadiran tidak ditemukan.' });
          return;
        }
        const buffer = await buildSingleEmployeeAbsenceExcelBuffer(
          report,
          idx.masterEmployees.length > 0
            ? idx.masterEmployees
            : buildDefaultMasterEmployees()
        );
        const safeDate = (report.tanggal || 'data').replace(/[^a-zA-Z0-9_-]+/g, '-');
        const fileName = `kehadiran-pegawai-${safeDate}.xlsx`;
        const absenceFolder = idx.folders.find((f) =>
          f.name.trim().toLowerCase().includes('kehadiran')
        );
        appendAuditLog(idx, req.employee!, {
          action: 'download',
          fileId: report.id,
          fileName,
          folderId: absenceFolder?.id || '',
          folderName: absenceFolder
            ? getFolderPathLabelServer(idx, absenceFolder.id)
            : 'DAFTAR KEHADIRAN PEGAWAI',
          detail: `Mengunduh Excel kehadiran pegawai (${report.tanggal})`,
        });
        writeIndex(idx);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.send(buffer);
      } catch (err) {
        console.error('Single absence Excel export error:', err);
        res.status(500).json({ error: 'Gagal membuat file Excel ketidakhadiran pegawai.' });
      }
    }
  );

  app.get(
    '/api/vault/employee-absence/export/pdf',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const idx = readIndex();
        const rawMonth = typeof req.query?.month === 'string' ? req.query.month.trim() : '';
        const rawYear = typeof req.query?.year === 'string' ? req.query.year.trim() : '';
        const monthYm = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : '';
        const yearMatch = /^(?:YEAR:)?(\d{4})$/.exec(rawYear || rawMonth);
        const yearStr = !monthYm && yearMatch ? yearMatch[1] : '';
        const q = typeof req.query?.q === 'string' ? req.query.q.trim().toLowerCase() : '';

        let reports = [...idx.employeeAbsenceReports].sort((a, b) =>
          (a.tanggal || '').localeCompare(b.tanggal || '')
        );
        if (monthYm) {
          reports = reports.filter((r) => (r.tanggal || '').startsWith(monthYm));
        } else if (yearStr) {
          reports = reports.filter((r) => (r.tanggal || '').startsWith(`${yearStr}-`));
        }

        const filteredDailyReports = q
          ? reports.filter((r) => {
              const slotsText = extractAbsenceSlotsArray(r)
                .map((s) => `${s.nama} ${s.alasan}`)
                .join(' ')
                .toLowerCase();
              const matText = getMaternityLeavesForDateServer(r.tanggal)
                .map((p) => `${p.employeeName} cuti melahirkan`)
                .join(' ')
                .toLowerCase();
              return (
                r.tanggal.toLowerCase().includes(q) ||
                r.createdByName.toLowerCase().includes(q) ||
                slotsText.includes(q) ||
                matText.includes(q)
              );
            })
          : reports;

        const buffer = await buildBulkEmployeeAbsencePdfBuffer({
          periodReports: reports,
          dailyReports: filteredDailyReports,
          masterEmployees: idx.masterEmployees,
          monthYm,
          yearStr,
          searchQuery: q,
        });
        const fileName = monthYm
          ? `rekap-kehadiran-pegawai-${monthYm}.pdf`
          : yearStr
          ? `rekap-kehadiran-pegawai-tahunan-${yearStr}-jan-des.pdf`
          : `rekap-kehadiran-pegawai-semua-bulan-${new Date().toISOString().slice(0, 10)}.pdf`;
        const absenceFolder = idx.folders.find((f) =>
          f.name.trim().toLowerCase().includes('kehadiran')
        );
        appendAuditLog(idx, req.employee!, {
          action: 'download',
          fileId: absenceFolder?.id || 'fld_daftar_kehadiran_pegawai',
          fileName,
          folderId: absenceFolder?.id || '',
          folderName: absenceFolder
            ? getFolderPathLabelServer(idx, absenceFolder.id)
            : 'DAFTAR KEHADIRAN PEGAWAI',
          detail: 'Mengunduh rekap PDF daftar kehadiran pegawai',
        });
        writeIndex(idx);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.send(buffer);
      } catch (err) {
        console.error('Absence PDF export error:', err);
        res.status(500).json({ error: 'Gagal membuat file PDF ketidakhadiran pegawai.' });
      }
    }
  );

  app.get(
    '/api/vault/employee-absence/ranking/export/pdf',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const idx = readIndex();
        const rawMonth = typeof req.query?.month === 'string' ? req.query.month.trim() : '';
        const rawYear = typeof req.query?.year === 'string' ? req.query.year.trim() : '';
        const monthYm = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : '';
        const yearMatch = /^(?:YEAR:)?(\d{4})$/.exec(rawYear || rawMonth);
        const yearStr = !monthYm && yearMatch ? yearMatch[1] : '';
        const q = typeof req.query?.q === 'string' ? req.query.q.trim().toLowerCase() : '';
        const limitMode = req.query?.limit === 'all' ? 'all' : 'top10';

        let reports = [...idx.employeeAbsenceReports].sort((a, b) =>
          (a.tanggal || '').localeCompare(b.tanggal || '')
        );
        if (monthYm) {
          reports = reports.filter((r) => (r.tanggal || '').startsWith(monthYm));
        } else if (yearStr) {
          reports = reports.filter((r) => (r.tanggal || '').startsWith(`${yearStr}-`));
        }

        const buffer = await buildAbsenceRankingPdfBuffer({
          periodReports: reports,
          masterEmployees: idx.masterEmployees,
          monthYm,
          yearStr,
          searchQuery: q,
          limitMode,
        });
        const fileName = monthYm
          ? `peringkat-terbanyak-sakit-cuti-cap-${monthYm}.pdf`
          : yearStr
          ? `peringkat-terbanyak-sakit-cuti-cap-${yearStr}.pdf`
          : `peringkat-terbanyak-sakit-cuti-cap-${new Date().toISOString().slice(0, 10)}.pdf`;
        const absenceFolder = idx.folders.find((f) =>
          f.name.trim().toLowerCase().includes('kehadiran')
        );
        appendAuditLog(idx, req.employee!, {
          action: 'download',
          fileId: absenceFolder?.id || 'fld_daftar_kehadiran_pegawai',
          fileName,
          folderId: absenceFolder?.id || '',
          folderName: absenceFolder
            ? getFolderPathLabelServer(idx, absenceFolder.id)
            : 'DAFTAR KEHADIRAN PEGAWAI',
          detail: `Mengunduh PDF peringkat terbanyak Sakit/Cuti/CAP (${limitMode === 'top10' ? 'Top 10' : 'Semua'})`,
        });
        writeIndex(idx);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.send(buffer);
      } catch (err) {
        console.error('Ranking PDF export error:', err);
        res.status(500).json({ error: 'Gagal membuat file PDF peringkat terbanyak.' });
      }
    }
  );

  app.get(
    '/api/vault/employee-absence/:reportId/export/pdf',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { reportId } = req.params;
        const idx = readIndex();
        const report = idx.employeeAbsenceReports.find((r) => r.id === reportId);
        if (!report) {
          res.status(404).json({ error: 'Data ketidakhadiran tidak ditemukan.' });
          return;
        }
        const buffer = await buildSingleEmployeeAbsencePdfBuffer(
          report,
          idx.masterEmployees.length > 0
            ? idx.masterEmployees
            : buildDefaultMasterEmployees()
        );
        const safeDate = (report.tanggal || 'data').replace(/[^a-zA-Z0-9_-]+/g, '-');
        const fileName = `kehadiran-pegawai-${safeDate}.pdf`;
        const absenceFolder = idx.folders.find((f) =>
          f.name.trim().toLowerCase().includes('kehadiran')
        );
        appendAuditLog(idx, req.employee!, {
          action: 'download',
          fileId: report.id,
          fileName,
          folderId: absenceFolder?.id || '',
          folderName: absenceFolder
            ? getFolderPathLabelServer(idx, absenceFolder.id)
            : 'DAFTAR KEHADIRAN PEGAWAI',
          detail: `Mengunduh PDF kehadiran pegawai (${report.tanggal})`,
        });
        writeIndex(idx);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.send(buffer);
      } catch (err) {
        console.error('Single absence PDF export error:', err);
        res.status(500).json({ error: 'Gagal membuat file PDF ketidakhadiran pegawai.' });
      }
    }
  );

  app.patch(
    '/api/vault/employee-absence/:reportId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({
          error: 'Hanya admin yang dapat mengedit form ketidakhadiran pegawai.',
        });
        return;
      }

      const { reportId } = req.params;
      const idx = readIndex();
      const target = idx.employeeAbsenceReports.find((r) => r.id === reportId);
      if (!target) {
        res.status(404).json({ error: 'Data ketidakhadiran tidak ditemukan.' });
        return;
      }

      const tanggal = typeof req.body?.tanggal === 'string' ? req.body.tanggal.trim() : '';
      if (tanggal.length < 4 || tanggal.length > 20) {
        res.status(400).json({ error: '1. Tanggal wajib diisi.' });
        return;
      }

      const allowEmpty = Boolean(req.body?.allPresent);
      const parsedSlots = normalizeAbsenceSlotsInput(
        req.body as Record<string, unknown>,
        allowEmpty
      );
      if (!parsedSlots.ok) {
        res.status(400).json({ error: parsedSlots.error });
        return;
      }

      const oldTanggal = target.tanggal;
      const oldSlots = extractReportAbsenceSlots(target);

      target.tanggal = tanggal;
      target.pegawai1Nama = parsedSlots.slots.pegawai1Nama;
      target.pegawai1Alasan = parsedSlots.slots.pegawai1Alasan;
      target.pegawai2Nama = parsedSlots.slots.pegawai2Nama;
      target.pegawai2Alasan = parsedSlots.slots.pegawai2Alasan;
      target.pegawai3Nama = parsedSlots.slots.pegawai3Nama;
      target.pegawai3Alasan = parsedSlots.slots.pegawai3Alasan;
      target.pegawai4Nama = parsedSlots.slots.pegawai4Nama;
      target.pegawai4Alasan = parsedSlots.slots.pegawai4Alasan;
      target.pegawai5Nama = parsedSlots.slots.pegawai5Nama;
      target.pegawai5Alasan = parsedSlots.slots.pegawai5Alasan;
      target.pegawai6Nama = parsedSlots.slots.pegawai6Nama;
      target.pegawai6Alasan = parsedSlots.slots.pegawai6Alasan;
      target.pegawai7Nama = parsedSlots.slots.pegawai7Nama;
      target.pegawai7Alasan = parsedSlots.slots.pegawai7Alasan;
      target.updatedAt = new Date().toISOString();

      const revertedRows = revertRemovedAbsenceFromShiftsServer(idx, oldTanggal, oldSlots);
      const { touchedRows: syncedRows } = syncShiftSchedulesWithAbsencesServer(idx);
      const syncedMap = new Map<string, ShiftScheduleRecord>();
      [...revertedRows, ...syncedRows].forEach((r) => syncedMap.set(r.id, r));
      const syncedShiftSchedules = Array.from(syncedMap.values());

      const absenceFolder = idx.folders.find((f) =>
        f.name.trim().toLowerCase().includes('kehadiran')
      );
      const auditLog = appendAuditLog(idx, emp, {
        action: 'update',
        fileId: target.id,
        fileName: `Daftar Kehadiran Pegawai (${target.tanggal})`,
        folderId: absenceFolder?.id || '',
        folderName: absenceFolder
          ? getFolderPathLabelServer(idx, absenceFolder.id)
          : 'DAFTAR KEHADIRAN PEGAWAI',
        detail: 'Merubah data daftar kehadiran pegawai',
      });
      writeIndex(idx);
      void syncMonthlyShiftAndAbsenceArchivesServer({
        triggeredByUid: emp.uid,
        triggeredByName: emp.fullName,
      });
      res.json({ report: target, auditLog, syncedShiftSchedules });
    }
  );

  app.delete(
    '/api/vault/employee-absence/:reportId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({
          error: 'Hanya admin yang dapat menghapus data ketidakhadiran pegawai.',
        });
        return;
      }

      const { reportId } = req.params;
      const idx = readIndex();
      const target = idx.employeeAbsenceReports.find((r) => r.id === reportId);
      if (!target) {
        res.status(404).json({ error: 'Data ketidakhadiran tidak ditemukan.' });
        return;
      }

      const oldTanggal = target.tanggal;
      const oldSlots = extractReportAbsenceSlots(target);
      idx.employeeAbsenceReports = idx.employeeAbsenceReports.filter((r) => r.id !== reportId);
      const syncedShiftSchedules = revertRemovedAbsenceFromShiftsServer(idx, oldTanggal, oldSlots);
      const absenceFolder = idx.folders.find((f) =>
        f.name.trim().toLowerCase().includes('kehadiran')
      );
      const auditLog = appendAuditLog(idx, emp, {
        action: 'delete',
        fileId: target.id,
        fileName: `Daftar Kehadiran Pegawai (${target.tanggal})`,
        folderId: absenceFolder?.id || '',
        folderName: absenceFolder
          ? getFolderPathLabelServer(idx, absenceFolder.id)
          : 'DAFTAR KEHADIRAN PEGAWAI',
        detail: 'Menghapus data kehadiran pegawai',
      });
      writeIndex(idx);
      void syncMonthlyShiftAndAbsenceArchivesServer({
        triggeredByUid: emp.uid,
        triggeredByName: emp.fullName,
      });
      res.json({ deleted: true, reportId, auditLog, syncedShiftSchedules });
    }
  );

  app.post('/api/vault/master-employees', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    if (emp.role !== 'admin') {
      res.status(403).json({
        error: 'Hanya admin yang dapat menambahkan master data nama pegawai.',
      });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const clientMasterId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.id)
        ? req.body.id
        : makeId('mst');
    const workSchedule =
      req.body?.workSchedule === 'MON_FRI' || req.body?.workSchedule === 'ALL'
        ? req.body.workSchedule
        : getDefaultWorkScheduleForName(name);

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ error: 'Nama pegawai wajib diisi (2–100 karakter).' });
      return;
    }

    const idx = readIndex();
    if (idx.masterEmployees.some((m) => m.name.trim().toLowerCase() === name.toLowerCase())) {
      res.status(409).json({ error: `Nama "${name}" sudah ada di master data pegawai.` });
      return;
    }

    const maxOrder = idx.masterEmployees.reduce(
      (max, item) => (Number.isFinite(item.order) && item.order > max ? item.order : max),
      0
    );
    const now = new Date().toISOString();
    const masterEmployee: MasterEmployeeRecord = {
      id: clientMasterId,
      name,
      order: maxOrder + 1,
      workSchedule,
      createdByUid: emp.uid,
      createdAt: now,
      updatedAt: now,
    };

    idx.masterEmployees.push(masterEmployee);
    idx.masterEmployees.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'id'));
    writeIndex(idx);
    res.status(201).json({ masterEmployee });
  });

  app.patch(
    '/api/vault/master-employees/:masterId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({
          error: 'Hanya admin yang dapat mengubah jadwal kerja pegawai.',
        });
        return;
      }

      const { masterId } = req.params;
      const idx = readIndex();
      const target = idx.masterEmployees.find((m) => m.id === masterId);
      if (!target) {
        res.status(404).json({ error: 'Data pegawai di master data tidak ditemukan.' });
        return;
      }

      if (req.body?.workSchedule !== 'ALL' && req.body?.workSchedule !== 'MON_FRI') {
        res.status(400).json({
          error: 'Jadwal kerja tidak valid. Gunakan Senin–Minggu (ALL) atau Senin–Jumat (MON_FRI).',
        });
        return;
      }

      target.workSchedule = req.body.workSchedule;
      target.updatedAt = new Date().toISOString();
      writeIndex(idx);
      res.json({ masterEmployee: target });
    }
  );

  app.post(
    '/api/vault/master-employees/seed-defaults',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({
          error: 'Hanya admin yang dapat memulihkan master data pegawai bawaan.',
        });
        return;
      }

      const idx = readIndex();
      const existingNames = new Set(
        idx.masterEmployees.map((m) => m.name.trim().toLowerCase())
      );
      const existingIds = new Set(idx.masterEmployees.map((m) => m.id));
      let maxOrder = idx.masterEmployees.reduce(
        (max, item) => (Number.isFinite(item.order) && item.order > max ? item.order : max),
        0
      );
      const now = new Date().toISOString();
      let addedCount = 0;
      let scheduleUpdated = false;

      // Also ensure the 7 default Mon-Fri names have MON_FRI schedule when restoring defaults
      idx.masterEmployees.forEach((m) => {
        if (MON_FRI_MASTER_KEY_SET.has(m.name.trim().toLowerCase()) && m.workSchedule !== 'MON_FRI') {
          m.workSchedule = 'MON_FRI';
          m.updatedAt = now;
          scheduleUpdated = true;
        }
      });

      DEFAULT_MASTER_EMPLOYEE_NAMES.forEach((rawName, i) => {
        const name = rawName.trim();
        if (!name || existingNames.has(name.toLowerCase())) return;
        const preferredId = `mst_default_${i + 1}`;
        const id = existingIds.has(preferredId) ? makeId('mst') : preferredId;
        maxOrder += 1;
        idx.masterEmployees.push({
          id,
          name,
          order: i + 1,
          workSchedule: getDefaultWorkScheduleForName(name),
          createdByUid: emp.uid,
          createdAt: now,
          updatedAt: now,
        });
        existingNames.add(name.toLowerCase());
        existingIds.add(id);
        addedCount += 1;
      });

      if (addedCount > 0 || scheduleUpdated) {
        idx.masterEmployees.sort(
          (a, b) => a.order - b.order || a.name.localeCompare(b.name, 'id')
        );
        writeIndex(idx);
      }

      const sortedMasterEmployees = [...idx.masterEmployees].sort(
        (a, b) => a.order - b.order || a.name.localeCompare(b.name, 'id')
      );
      res.json({ addedCount, masterEmployees: sortedMasterEmployees });
    }
  );

  app.delete(
    '/api/vault/master-employees/:masterId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({
          error: 'Hanya admin yang dapat menghapus master data nama pegawai.',
        });
        return;
      }

      const { masterId } = req.params;
      const idx = readIndex();
      const target = idx.masterEmployees.find((m) => m.id === masterId);
      if (!target) {
        res.status(404).json({ error: 'Data pegawai di master data tidak ditemukan.' });
        return;
      }

      idx.masterEmployees = idx.masterEmployees.filter((m) => m.id !== masterId);
      writeIndex(idx);
      res.json({ deleted: true, masterId });
    }
  );

  // --- SHIFT SCHEDULE (JADWAL JAGA SHIFT) ROUTES ---
  app.get('/api/vault/shift-schedules', requireEmployee, (req: AuthenticatedRequest, res) => {
    const idx = readIndex();
    const monthParam = typeof req.query.month === 'string' ? req.query.month.trim() : '';
    const rows = monthParam
      ? idx.shiftSchedules.filter((s) => s.monthYm === monthParam)
      : idx.shiftSchedules;
    const sorted = [...rows].sort(
      (a, b) =>
        b.monthYm.localeCompare(a.monthYm) ||
        a.order - b.order ||
        a.employeeName.localeCompare(b.employeeName, 'id')
    );
    res.json({ shiftSchedules: sorted });
  });

  app.post('/api/vault/shift-schedules', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    if (emp.role !== 'admin') {
      res.status(403).json({ error: 'Hanya admin yang dapat menambahkan data jadwal jaga shift.' });
      return;
    }

    const monthYm = typeof req.body?.monthYm === 'string' ? req.body.monthYm.trim() : '';
    const depoUnit =
      typeof req.body?.depoUnit === 'string' ? req.body.depoUnit.trim().slice(0, 80) : '';
    const employeeName =
      typeof req.body?.employeeName === 'string' ? req.body.employeeName.trim().slice(0, 100) : '';

    if (!/^\d{4}-\d{2}$/.test(monthYm)) {
      res.status(400).json({ error: 'Format bulan tidak valid (gunakan YYYY-MM).' });
      return;
    }
    if (depoUnit.length < 2) {
      res.status(400).json({ error: 'Unit / Depo Farmasi wajib diisi minimal 2 karakter.' });
      return;
    }
    if (employeeName.length < 2) {
      res.status(400).json({ error: 'Nama pegawai wajib diisi minimal 2 karakter.' });
      return;
    }

    const idx = readIndex();
    const duplicate = idx.shiftSchedules.some(
      (s) =>
        s.monthYm === monthYm &&
        s.depoUnit.trim().toLowerCase() === depoUnit.toLowerCase() &&
        s.employeeName.trim().toLowerCase() === employeeName.toLowerCase()
    );
    if (duplicate) {
      res.status(409).json({
        error: `Pegawai "${employeeName}" sudah terdaftar di ${depoUnit} pada bulan ini.`,
      });
      return;
    }

    const clientId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.id)
        ? req.body.id
        : makeId('shf');
    const maxOrder = idx.shiftSchedules
      .filter((s) => s.monthYm === monthYm)
      .reduce((max, item) => (item.order > max ? item.order : max), 0);
    const order =
      typeof req.body?.order === 'number' && Number.isInteger(req.body.order) && req.body.order >= 0
        ? req.body.order
        : maxOrder + 1;
    const days = normalizeShiftDaysArray(req.body?.days, getDaysInMonthYmServer(monthYm));
    const now = new Date().toISOString();

    const record: ShiftScheduleRecord = {
      id: clientId,
      monthYm,
      depoUnit,
      employeeName,
      order,
      days,
      createdByUid: emp.uid,
      createdAt: now,
      updatedAt: now,
    };

    idx.shiftSchedules.push(record);
    syncShiftSchedulesWithAbsencesServer(idx);
    const auditLog = appendAuditLog(idx, emp, {
      action: 'create',
      fileId: record.id,
      fileName: `Jadwal Jaga ${record.employeeName} (${record.monthYm})`,
      folderId: '',
      folderName: `JADWAL JAGA SHIFT / ${record.depoUnit}`,
      detail: `Menambahkan jadwal jaga shift ${record.employeeName} pada ${record.depoUnit}`,
    });
    writeIndex(idx);
    void syncMonthlyShiftAndAbsenceArchivesServer({
      triggeredByUid: emp.uid,
      triggeredByName: emp.fullName,
    });
    res.status(201).json({ shiftSchedule: record, auditLog });
  });

  app.post(
    '/api/vault/shift-schedules/clone-month',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({ error: 'Hanya admin yang dapat membuat jadwal bulan baru.' });
        return;
      }

      const sourceMonthYm =
        typeof req.body?.sourceMonthYm === 'string' ? req.body.sourceMonthYm.trim() : '';
      const targetMonthYm =
        typeof req.body?.targetMonthYm === 'string' ? req.body.targetMonthYm.trim() : '';
      if (!/^\d{4}-\d{2}$/.test(targetMonthYm)) {
        res.status(400).json({ error: 'Format bulan tujuan tidak valid (YYYY-MM).' });
        return;
      }

      const idx = readIndex();
      if (idx.shiftSchedules.some((s) => s.monthYm === targetMonthYm)) {
        res.status(409).json({ error: `Jadwal untuk bulan ${targetMonthYm} sudah ada.` });
        return;
      }

      const sourceRows = idx.shiftSchedules
        .filter((s) => s.monthYm === sourceMonthYm)
        .sort((a, b) => a.order - b.order);
      const templateRows =
        sourceRows.length > 0 ? sourceRows : buildDefaultNovember2026Shifts(emp.uid);
      const targetDaysCount = getDaysInMonthYmServer(targetMonthYm);
      const now = new Date().toISOString();

      const createdRows: ShiftScheduleRecord[] = templateRows.map((src, i) => {
        const defaultDays: ShiftCodeCell[] = [];
        for (let d = 1; d <= targetDaysCount; d += 1) {
          const [y, m] = targetMonthYm.split('-').map(Number);
          const isSun = new Date(y, m - 1, d).getDay() === 0;
          defaultDays.push(isSun ? 'L' : 'P');
        }
        return {
          id: makeId('shf'),
          monthYm: targetMonthYm,
          depoUnit: src.depoUnit,
          employeeName: src.employeeName,
          order: src.order || i + 1,
          days: defaultDays,
          createdByUid: emp.uid,
          createdAt: now,
          updatedAt: now,
        };
      });

      idx.shiftSchedules.push(...createdRows);
      syncShiftSchedulesWithAbsencesServer(idx);
      const auditLog = appendAuditLog(idx, emp, {
        action: 'create',
        fileId: `shf_month_${targetMonthYm.replace('-', '')}`,
        fileName: `Jadwal Jaga Shift (${targetMonthYm})`,
        folderId: '',
        folderName: 'JADWAL JAGA SHIFT',
        detail: `Membuat jadwal jaga bulan ${targetMonthYm} (${createdRows.length} pegawai)`,
      });
      writeIndex(idx);
      void syncMonthlyShiftAndAbsenceArchivesServer({
        triggeredByUid: emp.uid,
        triggeredByName: emp.fullName,
      });
      res.status(201).json({ shiftSchedules: createdRows, auditLog });
    }
  );

  app.post(
    '/api/vault/shift-schedules/seed-november-2026',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({
          error: 'Hanya admin yang dapat memulihkan jadwal November 2026 bawaan.',
        });
        return;
      }

      const idx = readIndex();
      const replaceExisting = Boolean(req.body?.replace);
      if (replaceExisting) {
        idx.shiftSchedules = idx.shiftSchedules.filter((s) => s.monthYm !== '2026-11');
      }

      const existingIds = new Set(idx.shiftSchedules.map((s) => s.id));
      const existingMonthKeys = new Set(
        idx.shiftSchedules
          .filter((s) => s.monthYm === '2026-11')
          .map((s) => `${s.depoUnit.toLowerCase()}::${s.employeeName.toLowerCase()}`)
      );

      const defaults = buildDefaultNovember2026Shifts(emp.uid);
      const added: ShiftScheduleRecord[] = [];
      for (const item of defaults) {
        const key = `${item.depoUnit.toLowerCase()}::${item.employeeName.toLowerCase()}`;
        if (!existingIds.has(item.id) && !existingMonthKeys.has(key)) {
          idx.shiftSchedules.push(item);
          added.push(item);
        }
      }

      syncShiftSchedulesWithAbsencesServer(idx);
      writeIndex(idx);
      void syncMonthlyShiftAndAbsenceArchivesServer({
        triggeredByUid: emp.uid,
        triggeredByName: emp.fullName,
      });
      res.json({
        addedCount: added.length,
        shiftSchedules: idx.shiftSchedules.filter((s) => s.monthYm === '2026-11'),
      });
    }
  );

  app.patch(
    '/api/vault/shift-schedules/:scheduleId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({ error: 'Hanya admin yang dapat mengubah jadwal jaga shift.' });
        return;
      }

      const { scheduleId } = req.params;
      const idx = readIndex();
      const target = idx.shiftSchedules.find((s) => s.id === scheduleId);
      if (!target) {
        res.status(404).json({ error: 'Data jadwal jaga tidak ditemukan.' });
        return;
      }

      if (typeof req.body?.depoUnit === 'string' && req.body.depoUnit.trim().length >= 2) {
        target.depoUnit = req.body.depoUnit.trim().slice(0, 80);
      }
      if (typeof req.body?.employeeName === 'string' && req.body.employeeName.trim().length >= 2) {
        target.employeeName = req.body.employeeName.trim().slice(0, 100);
      }
      if (
        typeof req.body?.order === 'number' &&
        Number.isInteger(req.body.order) &&
        req.body.order >= 0
      ) {
        target.order = req.body.order;
      }
      if (Array.isArray(req.body?.days)) {
        target.days = normalizeShiftDaysArray(req.body.days, getDaysInMonthYmServer(target.monthYm));
      }
      target.updatedAt = new Date().toISOString();

      const auditLog = appendAuditLog(idx, emp, {
        action: 'update',
        fileId: target.id,
        fileName: `Jadwal Jaga ${target.employeeName} (${target.monthYm})`,
        folderId: '',
        folderName: `JADWAL JAGA SHIFT / ${target.depoUnit}`,
        detail: `Merubah jadwal jaga shift ${target.employeeName}`,
      });
      writeIndex(idx);
      void syncMonthlyShiftAndAbsenceArchivesServer({
        triggeredByUid: emp.uid,
        triggeredByName: emp.fullName,
      });
      res.json({ shiftSchedule: target, auditLog });
    }
  );

  app.delete(
    '/api/vault/shift-schedules/:scheduleId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({ error: 'Hanya admin yang dapat menghapus baris jadwal jaga shift.' });
        return;
      }

      const { scheduleId } = req.params;
      const idx = readIndex();
      const target = idx.shiftSchedules.find((s) => s.id === scheduleId);
      if (!target) {
        res.status(404).json({ error: 'Data jadwal jaga tidak ditemukan.' });
        return;
      }

      idx.shiftSchedules = idx.shiftSchedules.filter((s) => s.id !== scheduleId);
      const auditLog = appendAuditLog(idx, emp, {
        action: 'delete',
        fileId: target.id,
        fileName: `Jadwal Jaga ${target.employeeName} (${target.monthYm})`,
        folderId: '',
        folderName: `JADWAL JAGA SHIFT / ${target.depoUnit}`,
        detail: `Menghapus baris jadwal jaga ${target.employeeName}`,
      });
      writeIndex(idx);
      void syncMonthlyShiftAndAbsenceArchivesServer({
        triggeredByUid: emp.uid,
        triggeredByName: emp.fullName,
      });
      res.json({ deleted: true, scheduleId, auditLog });
    }
  );

  app.get(
    '/api/vault/shift-schedules/export/excel',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const emp = req.employee!;
        const idx = readIndex();
        const monthYm =
          typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month.trim())
            ? req.query.month.trim()
            : '2026-11';
        const depoFilter =
          typeof req.query.depo === 'string' ? req.query.depo.trim() : '';

        const { buffer, monthTitle } = await buildShiftScheduleExcelBuffer(
          idx,
          monthYm,
          depoFilter
        );

        appendAuditLog(idx, emp, {
          action: 'download',
          fileId: `shf_export_${monthYm.replace('-', '')}`,
          fileName: `Jadwal Jaga Shift ${monthTitle}.xlsx`,
          folderId: '',
          folderName: 'JADWAL JAGA SHIFT',
          detail: `Mengunduh Excel Jadwal Jaga Shift (${monthTitle})`,
        });
        writeIndex(idx);

        const filename = `jadwal-jaga-shift-${monthYm}.xlsx`;
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buffer);
      } catch (err) {
        console.error('Shift schedule Excel export error:', err);
        res.status(500).json({ error: 'Gagal mengekspor Excel jadwal jaga shift.' });
      }
    }
  );

  // --- STOCK OPNAME BOARD & RECAP ROUTES ---
  app.get('/api/vault/stock-opname', requireEmployee, (_req: AuthenticatedRequest, res) => {
    const idx = readIndex();
    const sorted = [...idx.stockOpnamePlans].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    res.json({ stockOpnamePlans: sorted });
  });

  app.post('/api/vault/stock-opname', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    if (emp.role !== 'admin') {
      res.status(403).json({ error: 'Hanya admin yang dapat membuat susunan Stock Opname baru.' });
      return;
    }

    const idx = readIndex();
    const periodLabel =
      typeof req.body?.periodLabel === 'string' ? req.body.periodLabel.trim().slice(0, 80) : '';
    if (periodLabel.length < 2) {
      res.status(400).json({ error: 'Periode Stock Opname wajib diisi (contoh: APRIL 2025).' });
      return;
    }

    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 80)
        : 'STOCK OPNAME';
    const footerLabel =
      typeof req.body?.footerLabel === 'string'
        ? req.body.footerLabel.trim().slice(0, 80)
        : `Farmasi ${new Date().getFullYear()}`;
    const headRoleLabel =
      typeof req.body?.headRoleLabel === 'string' && req.body.headRoleLabel.trim()
        ? req.body.headRoleLabel.trim().slice(0, 80)
        : 'Ka. Instalasi Farmasi';
    const headName =
      typeof req.body?.headName === 'string'
        ? req.body.headName.trim().slice(0, 120)
        : 'Gina Dwi Lukasa';
    const sourcePlanId =
      typeof req.body?.sourcePlanId === 'string' ? req.body.sourcePlanId.trim() : '';

    const clientId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.id.trim())
        ? req.body.id.trim()
        : makeId('so');

    if (idx.stockOpnamePlans.some((p) => p.id === clientId)) {
      res.status(409).json({ error: 'ID susunan Stock Opname sudah digunakan.' });
      return;
    }

    let units: StockOpnameUnitRecord[] = [];
    let notes: string[] = [];
    let notesTitle = 'NOTE :';
    let notesColumnIndex: 1 | 2 | 3 | 4 | 5 = 3;

    let headPos = normalizeStockOpnameBoxPosServer(req.body?.headPos);
    let notesPos = normalizeStockOpnameBoxPosServer(req.body?.notesPos);
    let templateId =
      typeof req.body?.templateId === 'string' && req.body.templateId.trim()
        ? req.body.templateId.trim().slice(0, 50)
        : undefined;
    let colorConfig = normalizeStockOpnameColorConfigServer(req.body?.colorConfig);
    const { quarter, year } = inferStockOpnameQuarterAndYearServer(
      periodLabel,
      req.body?.quarter,
      typeof req.body?.year === 'number' ? req.body.year : Number(req.body?.year)
    );

    if (Array.isArray(req.body?.units)) {
      units = normalizeStockOpnameUnitsServer(req.body.units);
      notes = Array.isArray(req.body?.notes)
        ? req.body.notes
            .filter((n: unknown): n is string => typeof n === 'string' && n.trim().length > 0)
            .map((n: string) => n.trim().slice(0, 320))
        : [];
      notesTitle =
        typeof req.body?.notesTitle === 'string' && req.body.notesTitle.trim()
          ? req.body.notesTitle.trim().slice(0, 40)
          : 'NOTE :';
      notesColumnIndex = clampColumnIndex(req.body?.notesColumnIndex, 3);
    } else if (sourcePlanId) {
      const sourcePlan =
        idx.stockOpnamePlans.find((p) => p.id === sourcePlanId) ||
        buildDefaultStockOpnameMaret2025Server(emp.uid, emp.fullName);
      units = sourcePlan.units.map((u) => ({
        ...u,
        id: makeId('sou'),
        subGroups: u.subGroups.map((sg) => ({
          ...sg,
          id: makeId('sosg'),
          pelaksana: sg.pelaksana.map((m) => ({ ...m, id: makeId('som') })),
          orientasi: sg.orientasi.map((m) => ({ ...m, id: makeId('som') })),
        })),
      }));
      notes = [...sourcePlan.notes];
      notesTitle = sourcePlan.notesTitle;
      notesColumnIndex = sourcePlan.notesColumnIndex;
      if (!headPos && sourcePlan.headPos) headPos = { ...sourcePlan.headPos };
      if (!notesPos && sourcePlan.notesPos) notesPos = { ...sourcePlan.notesPos };
      if (!templateId && sourcePlan.templateId) templateId = sourcePlan.templateId;
      if (!colorConfig && sourcePlan.colorConfig) colorConfig = { ...sourcePlan.colorConfig };
    }

    const now = new Date().toISOString();
    const record: StockOpnamePlanRecord = {
      id: clientId,
      title,
      periodLabel,
      quarter,
      year,
      ...(templateId ? { templateId } : {}),
      ...(colorConfig ? { colorConfig } : {}),
      footerLabel,
      headRoleLabel,
      headName,
      ...(headPos ? { headPos } : {}),
      units,
      notesTitle,
      notes,
      notesColumnIndex,
      ...(notesPos ? { notesPos } : {}),
      createdByUid: emp.uid,
      createdByName: emp.fullName,
      createdAt: now,
      updatedAt: now,
    };

    idx.stockOpnamePlans.unshift(record);
    const auditLog = appendAuditLog(idx, emp, {
      action: 'create',
      fileId: record.id,
      fileName: `${record.title} ${record.periodLabel}`,
      folderId: '',
      folderName: 'STOCK OPNAME',
      detail: `Membuat susunan Stock Opname periode ${record.periodLabel} (${getStockOpnameQuarterTitleServer(quarter)} ${year})`,
    });
    writeIndex(idx);
    res.status(201).json({ stockOpnamePlan: record, auditLog });
  });

  app.get(
    '/api/vault/stock-opname/quarterly/export/excel',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const emp = req.employee!;
        const idx = readIndex();
        const rawQuarter = String(req.query.quarter || 'ALL').toUpperCase();
        const rawYear = req.query.year ? Number(req.query.year) : null;

        const filtered = idx.stockOpnamePlans.filter((p) => {
          const info = inferStockOpnameQuarterAndYearServer(p.periodLabel, p.quarter, p.year);
          if (
            (rawQuarter === 'Q1' || rawQuarter === 'Q2' || rawQuarter === 'Q3' || rawQuarter === 'Q4') &&
            info.quarter !== rawQuarter
          ) {
            return false;
          }
          if (rawYear && Number.isFinite(rawYear) && info.year !== rawYear) {
            return false;
          }
          return true;
        });

        if (filtered.length === 0) {
          res.status(404).json({ error: 'Belum ada data Stock Opname pada triwulan/tahun yang dipilih.' });
          return;
        }

        const qTitle =
          rawQuarter === 'Q1' || rawQuarter === 'Q2' || rawQuarter === 'Q3' || rawQuarter === 'Q4'
            ? getStockOpnameQuarterTitleServer(rawQuarter)
            : 'Semua Triwulan';
        const scopeTitle = `${qTitle}${rawYear && Number.isFinite(rawYear) ? ` ${rawYear}` : ''}`;
        const buf = await buildStockOpnameQuarterlyRecapExcelBuffer(filtered, scopeTitle);
        const safeSlug = scopeTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'triwulan';
        const filename = `rekap-stock-opname-${safeSlug}.xlsx`;

        appendAuditLog(idx, emp, {
          action: 'download',
          fileId: `so_recap_${safeSlug}`,
          fileName: filename,
          folderId: '',
          folderName: 'STOCK OPNAME',
          detail: `Mengunduh Rekap Triwulan Stock Opname (${scopeTitle})`,
        });
        writeIndex(idx);

        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buf);
      } catch (err) {
        console.error('Stock Opname Quarterly Excel export error:', err);
        res.status(500).json({ error: 'Gagal mengekspor Excel Rekap Triwulan Stock Opname.' });
      }
    }
  );

  app.post(
    '/api/vault/stock-opname/seed-default',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({
          error: 'Hanya admin yang dapat memulihkan template Stock Opname Maret 2025.',
        });
        return;
      }

      const idx = readIndex();
      const replaceExisting = Boolean(req.body?.replace);
      const seeded = buildDefaultStockOpnameMaret2025Server(emp.uid, emp.fullName);
      const existingIdx = idx.stockOpnamePlans.findIndex((p) => p.id === 'so_maret_2025');

      let plan: StockOpnamePlanRecord;
      if (existingIdx !== -1 && !replaceExisting) {
        plan = idx.stockOpnamePlans[existingIdx];
      } else if (existingIdx !== -1 && replaceExisting) {
        idx.stockOpnamePlans[existingIdx] = seeded;
        plan = seeded;
        writeIndex(idx);
      } else {
        idx.stockOpnamePlans.push(seeded);
        plan = seeded;
        writeIndex(idx);
      }

      res.json({ stockOpnamePlan: plan, replaced: replaceExisting || existingIdx === -1 });
    }
  );

  app.patch(
    '/api/vault/stock-opname/:planId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({ error: 'Hanya admin yang dapat mengubah data Stock Opname.' });
        return;
      }

      const { planId } = req.params;
      const idx = readIndex();
      const target = idx.stockOpnamePlans.find((p) => p.id === planId);
      if (!target) {
        res.status(404).json({ error: 'Data Stock Opname tidak ditemukan.' });
        return;
      }

      if (typeof req.body?.title === 'string' && req.body.title.trim()) {
        target.title = req.body.title.trim().slice(0, 80);
      }
      if (typeof req.body?.periodLabel === 'string' && req.body.periodLabel.trim()) {
        target.periodLabel = req.body.periodLabel.trim().slice(0, 80);
      }
      if (req.body?.quarter !== undefined || req.body?.year !== undefined || req.body?.periodLabel !== undefined) {
        const inferred = inferStockOpnameQuarterAndYearServer(
          target.periodLabel,
          req.body?.quarter ?? target.quarter,
          typeof req.body?.year === 'number'
            ? req.body.year
            : req.body?.year !== undefined
              ? Number(req.body.year)
              : target.year
        );
        target.quarter = inferred.quarter;
        target.year = inferred.year;
      }
      if (typeof req.body?.templateId === 'string' && req.body.templateId.trim()) {
        target.templateId = req.body.templateId.trim().slice(0, 50);
      }
      if (req.body?.colorConfig !== undefined) {
        const normalizedColors = normalizeStockOpnameColorConfigServer(req.body.colorConfig);
        if (normalizedColors) target.colorConfig = normalizedColors;
      }
      if (typeof req.body?.footerLabel === 'string') {
        target.footerLabel = req.body.footerLabel.trim().slice(0, 80);
      }
      if (typeof req.body?.headRoleLabel === 'string' && req.body.headRoleLabel.trim()) {
        target.headRoleLabel = req.body.headRoleLabel.trim().slice(0, 80);
      }
      if (typeof req.body?.headName === 'string') {
        target.headName = req.body.headName.trim().slice(0, 120);
      }
      if (Array.isArray(req.body?.units)) {
        target.units = normalizeStockOpnameUnitsServer(req.body.units);
      }
      if (typeof req.body?.notesTitle === 'string' && req.body.notesTitle.trim()) {
        target.notesTitle = req.body.notesTitle.trim().slice(0, 40);
      }
      if (Array.isArray(req.body?.notes)) {
        target.notes = req.body.notes
          .filter((n: unknown): n is string => typeof n === 'string' && n.trim().length > 0)
          .map((n: string) => n.trim().slice(0, 320));
      }
      if (req.body?.notesColumnIndex !== undefined) {
        target.notesColumnIndex = clampColumnIndex(req.body.notesColumnIndex, target.notesColumnIndex);
      }
      if (req.body?.headPos === null) {
        delete target.headPos;
      } else if (req.body?.headPos !== undefined) {
        const parsedHeadPos = normalizeStockOpnameBoxPosServer(req.body.headPos);
        if (parsedHeadPos) target.headPos = parsedHeadPos;
      }
      if (req.body?.notesPos === null) {
        delete target.notesPos;
      } else if (req.body?.notesPos !== undefined) {
        const parsedNotesPos = normalizeStockOpnameBoxPosServer(req.body.notesPos);
        if (parsedNotesPos) target.notesPos = parsedNotesPos;
      }
      target.updatedAt = new Date().toISOString();

      const auditLog = appendAuditLog(idx, emp, {
        action: 'update',
        fileId: target.id,
        fileName: `${target.title} ${target.periodLabel}`,
        folderId: '',
        folderName: 'STOCK OPNAME',
        detail: `Memperbarui susunan & nama Stock Opname (${target.periodLabel})`,
      });
      writeIndex(idx);
      res.json({ stockOpnamePlan: target, auditLog });
    }
  );

  app.delete(
    '/api/vault/stock-opname/:planId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({ error: 'Hanya admin yang dapat menghapus periode Stock Opname.' });
        return;
      }

      const { planId } = req.params;
      const idx = readIndex();
      const target = idx.stockOpnamePlans.find((p) => p.id === planId);
      if (!target) {
        res.status(404).json({ error: 'Data Stock Opname tidak ditemukan.' });
        return;
      }

      idx.stockOpnamePlans = idx.stockOpnamePlans.filter((p) => p.id !== planId);
      const auditLog = appendAuditLog(idx, emp, {
        action: 'delete',
        fileId: target.id,
        fileName: `${target.title} ${target.periodLabel}`,
        folderId: '',
        folderName: 'STOCK OPNAME',
        detail: `Menghapus periode Stock Opname (${target.periodLabel})`,
      });
      writeIndex(idx);
      res.json({ deleted: true, planId, auditLog });
    }
  );

  app.get(
    '/api/vault/stock-opname/:planId/export/pdf',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const emp = req.employee!;
        const { planId } = req.params;
        const idx = readIndex();
        const target = idx.stockOpnamePlans.find((p) => p.id === planId);
        if (!target) {
          res.status(404).json({ error: 'Data Stock Opname tidak ditemukan.' });
          return;
        }

        const buf = await buildStockOpnamePdfBuffer(target);
        const safeSlug = target.periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'periode';
        const filename = `stock-opname-${safeSlug}.pdf`;

        appendAuditLog(idx, emp, {
          action: 'download',
          fileId: target.id,
          fileName: `${target.title} ${target.periodLabel}.pdf`,
          folderId: '',
          folderName: 'STOCK OPNAME',
          detail: `Mengunduh PDF Bagan & Rekap Stock Opname (${target.periodLabel})`,
        });
        writeIndex(idx);

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buf);
      } catch (err) {
        console.error('Stock Opname PDF export error:', err);
        res.status(500).json({ error: 'Gagal mengekspor PDF Stock Opname.' });
      }
    }
  );

  app.get(
    '/api/vault/stock-opname/:planId/export/excel',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const emp = req.employee!;
        const { planId } = req.params;
        const idx = readIndex();
        const target = idx.stockOpnamePlans.find((p) => p.id === planId);
        if (!target) {
          res.status(404).json({ error: 'Data Stock Opname tidak ditemukan.' });
          return;
        }

        const buf = await buildStockOpnameExcelBuffer(target);
        const safeSlug = target.periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'periode';
        const filename = `stock-opname-${safeSlug}.xlsx`;

        appendAuditLog(idx, emp, {
          action: 'download',
          fileId: target.id,
          fileName: `${target.title} ${target.periodLabel}.xlsx`,
          folderId: '',
          folderName: 'STOCK OPNAME',
          detail: `Mengunduh Excel Bagan & Rekap Stock Opname (${target.periodLabel})`,
        });
        writeIndex(idx);

        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buf);
      } catch (err) {
        console.error('Stock Opname Excel export error:', err);
        res.status(500).json({ error: 'Gagal mengekspor Excel Stock Opname.' });
      }
    }
  );

  // --- NOTULEN & OFFICIAL LETTERS ROUTES ---
  app.get('/api/vault/notulen-letters', requireEmployee, (_req: AuthenticatedRequest, res) => {
    const idx = readIndex();
    const sorted = [...(idx.notulenLetters || [])].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    res.json({ notulenLetters: sorted });
  });

  app.post('/api/vault/notulen-letters', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const idx = readIndex();
    if (!Array.isArray(idx.notulenLetters)) idx.notulenLetters = [];

    const clientId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.id.trim())
        ? req.body.id.trim()
        : makeId('ntl');

    if (idx.notulenLetters.some((l) => l.id === clientId)) {
      res.status(409).json({ error: 'ID surat notulen sudah digunakan.' });
      return;
    }

    const now = new Date().toISOString();
    const normalized = normalizeNotulenLetterServer({
      ...(req.body || {}),
      id: clientId,
      createdByUid: emp.uid,
      createdByName: emp.fullName,
      createdAt: now,
      updatedAt: now,
    });

    if (!normalized) {
      res.status(400).json({ error: 'Data surat tidak valid.' });
      return;
    }

    idx.notulenLetters.unshift(normalized);
    const auditLog = appendAuditLog(idx, emp, {
      action: 'create',
      fileId: normalized.id,
      fileName: normalized.hal || 'Surat Notulen',
      folderId: '',
      folderName: 'NOTULEN',
      detail: `Menyusun surat baru (${normalized.nomor || 'Tanpa Nomor'})`,
    });
    writeIndex(idx);
    res.status(201).json({ notulenLetter: normalized, auditLog });
  });

  app.patch('/api/vault/notulen-letters/:letterId', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const { letterId } = req.params;
    const idx = readIndex();
    if (!Array.isArray(idx.notulenLetters)) idx.notulenLetters = [];
    const targetIdx = idx.notulenLetters.findIndex((l) => l.id === letterId);
    if (targetIdx === -1) {
      res.status(404).json({ error: 'Surat notulen tidak ditemukan.' });
      return;
    }

    const existing = idx.notulenLetters[targetIdx];
    const now = new Date().toISOString();
    const merged = normalizeNotulenLetterServer({
      ...existing,
      ...(req.body || {}),
      id: existing.id,
      createdByUid: existing.createdByUid,
      createdByName: existing.createdByName,
      createdAt: existing.createdAt,
      updatedAt: now,
    });
    if (!merged) {
      res.status(400).json({ error: 'Data pembaruan surat tidak valid.' });
      return;
    }

    idx.notulenLetters[targetIdx] = merged;
    const auditLog = appendAuditLog(idx, emp, {
      action: 'update',
      fileId: merged.id,
      fileName: merged.hal || 'Surat Notulen',
      folderId: '',
      folderName: 'NOTULEN',
      detail: `Menyimpan perubahan surat (${merged.nomor || 'Draft'})`,
    });
    writeIndex(idx);
    res.json({ notulenLetter: merged, auditLog });
  });

  app.delete('/api/vault/notulen-letters/:letterId', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const { letterId } = req.params;
    const idx = readIndex();
    if (!Array.isArray(idx.notulenLetters)) idx.notulenLetters = [];
    const target = idx.notulenLetters.find((l) => l.id === letterId);
    if (!target) {
      res.status(404).json({ error: 'Surat notulen tidak ditemukan.' });
      return;
    }
    if (emp.role !== 'admin' && target.createdByUid !== emp.uid && target.createdByUid !== 'system') {
      res.status(403).json({ error: 'Anda tidak memiliki izin menghapus surat milik pegawai lain.' });
      return;
    }

    idx.notulenLetters = idx.notulenLetters.filter((l) => l.id !== letterId);
    const auditLog = appendAuditLog(idx, emp, {
      action: 'delete',
      fileId: target.id,
      fileName: target.hal || 'Surat Notulen',
      folderId: '',
      folderName: 'NOTULEN',
      detail: `Menghapus surat (${target.nomor || target.id})`,
    });
    writeIndex(idx);
    res.json({ deleted: true, letterId, auditLog });
  });

  app.get(
    '/api/vault/notulen-letters/:letterId/export/pdf',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const emp = req.employee!;
        const { letterId } = req.params;
        const idx = readIndex();
        const target = (idx.notulenLetters || []).find((l) => l.id === letterId);
        if (!target) {
          res.status(404).json({ error: 'Surat notulen tidak ditemukan.' });
          return;
        }
        const buf = await buildNotulenLetterPdfBuffer(target);
        const safeSlug =
          (target.hal || target.nomor || 'surat-notulen')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 60) || 'surat-notulen';
        const filename = `${safeSlug}.pdf`;

        appendAuditLog(idx, emp, {
          action: 'download',
          fileId: target.id,
          fileName: filename,
          folderId: '',
          folderName: 'NOTULEN',
          detail: `Mengunduh PDF Surat (${target.nomor || target.hal})`,
        });
        writeIndex(idx);

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buf);
      } catch (err) {
        console.error('Notulen PDF export error:', err);
        res.status(500).json({ error: 'Gagal mengekspor PDF surat notulen.' });
      }
    }
  );

  // --- FOLDER SURAT MASUK & SURAT KELUAR ROUTES ---
  app.get('/api/vault/surat-registers', requireEmployee, (_req: AuthenticatedRequest, res) => {
    const idx = readIndex();
    const sorted = [...(idx.suratRegisters || [])].sort(
      (a, b) =>
        b.tanggalSurat.localeCompare(a.tanggalSurat) ||
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    res.json({ suratRegisters: sorted });
  });

  app.get(
    '/api/vault/surat-registers/export/excel',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const folderType: SuratFolderTypeServer =
          req.query.folderType === 'masuk' ? 'masuk' : 'keluar';
        const yearFilter =
          typeof req.query.year === 'string' && /^\d{4}$/.test(req.query.year.trim())
            ? req.query.year.trim()
            : '';
        const idx = readIndex();
        const rows = [...(idx.suratRegisters || [])]
          .filter((item) => {
            if (item.folderType !== folderType) return false;
            if (yearFilter && !item.tanggalSurat.startsWith(yearFilter)) return false;
            return true;
          })
          .sort(
            (a, b) =>
              b.tanggalSurat.localeCompare(a.tanggalSurat) ||
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          );

        const workbook = new ExcelJS.Workbook();
        const folderTitle = folderType === 'masuk' ? 'FOLDER SURAT MASUK' : 'FOLDER SURAT KELUAR';
        const sheet = workbook.addWorksheet(folderTitle);
        sheet.pageSetup = {
          paperSize: 9,
          orientation: 'landscape',
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
        };

        sheet.columns = [
          { key: 'no', width: 7 },
          { key: 'tanggalSurat', width: 17 },
          { key: 'noSurat', width: 28 },
          { key: 'judulSurat', width: 42 },
          { key: 'lampiran', width: 22 },
          { key: 'keterangan', width: 38 },
        ];

        sheet.mergeCells('A1:F1');
        sheet.getCell('A1').value = 'RSUD "BAYU ASIH" KABUPATEN PURWAKARTA - INSTALASI FARMASI';
        sheet.getCell('A1').font = { name: 'Calibri', size: 12, bold: true };
        sheet.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };

        sheet.mergeCells('A2:F2');
        sheet.getCell('A2').value = `AGENDA ${folderTitle}${yearFilter ? ` TAHUN ${yearFilter}` : ''}`;
        sheet.getCell('A2').font = { name: 'Calibri', size: 11, bold: true };
        sheet.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

        const headerRow = sheet.addRow([
          'NO',
          'TANGGAL SURAT',
          'NO SURAT',
          'JUDUL SURAT',
          'LAMPIRAN',
          'KETERANGAN',
        ]);
        headerRow.height = 24;
        headerRow.eachCell((cell) => {
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF1E293B' },
          };
          cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' },
          };
        });

        rows.forEach((item, index) => {
          const row = sheet.addRow([
            index + 1,
            formatDateIdShort(item.tanggalSurat),
            item.noSurat || '-',
            item.judulSurat,
            item.lampiran || '-',
            item.keterangan || '-',
          ]);
          row.eachCell((cell, colNumber) => {
            cell.font = { name: 'Calibri', size: 10 };
            cell.alignment = {
              horizontal: colNumber <= 2 ? 'center' : 'left',
              vertical: 'top',
              wrapText: true,
            };
            cell.border = {
              top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
              left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
              bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
              right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            };
          });
        });

        const arrayBuf = await workbook.xlsx.writeBuffer();
        const filename = `folder-surat-${folderType}${yearFilter ? `-${yearFilter}` : ''}.xlsx`;
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(Buffer.from(arrayBuf));
      } catch (err) {
        console.error('Surat register Excel export error:', err);
        res.status(500).json({ error: 'Gagal mengekspor Excel register surat.' });
      }
    }
  );

  app.get(
    '/api/vault/surat-registers/export/pdf',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const folderType: SuratFolderTypeServer =
          req.query.folderType === 'masuk' ? 'masuk' : 'keluar';
        const yearFilter =
          typeof req.query.year === 'string' && /^\d{4}$/.test(req.query.year.trim())
            ? req.query.year.trim()
            : '';
        const idx = readIndex();
        const rows = [...(idx.suratRegisters || [])]
          .filter((item) => {
            if (item.folderType !== folderType) return false;
            if (yearFilter && !item.tanggalSurat.startsWith(yearFilter)) return false;
            return true;
          })
          .sort(
            (a, b) =>
              b.tanggalSurat.localeCompare(a.tanggalSurat) ||
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          );

        const buf = await new Promise<Buffer>((resolve, reject) => {
          const doc = new PDFDocument({
            size: 'A4',
            layout: 'landscape',
            margins: { top: 28, bottom: 32, left: 32, right: 32 },
          });
          const chunks: Buffer[] = [];
          doc.on('data', (c: Buffer) => chunks.push(c));
          doc.on('end', () => resolve(Buffer.concat(chunks)));
          doc.on('error', reject);

          const pageW = doc.page.width;
          const pageH = doc.page.height;
          const left = doc.page.margins.left;
          const contentW = pageW - left - doc.page.margins.right;
          const maxY = pageH - doc.page.margins.bottom - 10;

          const officialBannerPath = path.join(
            process.cwd(),
            'public',
            'assets',
            'aistudio',
            'KOP_BAYU_ASIH.PDF_7f8b2939.png'
          );

          const drawHeaderKop = (startY: number): number => {
            if (fs.existsSync(officialBannerPath)) {
              try {
                // Ukuran Baku KOP Surat: 170mm x 39mm (482pt x 111pt centered)
                const kopW = Math.min(contentW, 482);
                const kopH = Math.round(kopW * (176 / 767));
                const kopX = left + (contentW - kopW) / 2;
                doc.image(officialBannerPath, kopX, startY, { width: kopW, height: kopH });
                return startY + kopH + 10;
              } catch {
                // fallback
              }
            }
            doc
              .font('Helvetica-Bold')
              .fontSize(12)
              .fillColor('#0F172A')
              .text('PEMERINTAH KABUPATEN PURWAKARTA - RSUD "BAYU ASIH"', left, startY, {
                width: contentW,
                align: 'center',
              });
            return doc.y + 8;
          };

          let y = drawHeaderKop(doc.page.margins.top);
          const folderTitle =
            folderType === 'masuk' ? 'BUKU AGENDA FOLDER SURAT MASUK' : 'BUKU AGENDA FOLDER SURAT KELUAR';
          doc
            .font('Helvetica-Bold')
            .fontSize(11.5)
            .fillColor('#0F172A')
            .text(
              `${folderTitle}${yearFilter ? ` - TAHUN ${yearFilter}` : ''}`,
              left,
              y,
              { width: contentW, align: 'center' }
            );
          y = doc.y + 10;

          // Total width = 777pt (A4 landscape 841.89 - 64 = 777.89)
          const cols = [
            { label: 'NO', width: 34, align: 'center' as const },
            { label: 'TANGGAL SURAT', width: 88, align: 'center' as const },
            { label: 'NO SURAT', width: 145, align: 'left' as const },
            { label: 'JUDUL SURAT', width: 225, align: 'left' as const },
            { label: 'LAMPIRAN', width: 115, align: 'left' as const },
            { label: 'KETERANGAN', width: Math.max(120, contentW - (34 + 88 + 145 + 225 + 115)), align: 'left' as const },
          ];

          const drawTableHeader = (curY: number): number => {
            const headerH = 24;
            let cx = left;
            doc.font('Helvetica-Bold').fontSize(8.5);
            for (const col of cols) {
              doc.save();
              doc.rect(cx, curY, col.width, headerH).fill('#1E293B');
              doc.restore();
              doc.rect(cx, curY, col.width, headerH).stroke('#0F172A');
              doc.fillColor('#FFFFFF').text(col.label, cx + 4, curY + 7, {
                width: col.width - 8,
                align: 'center',
              });
              cx += col.width;
            }
            return curY + headerH;
          };

          y = drawTableHeader(y);

          if (rows.length === 0) {
            doc.rect(left, y, contentW, 28).stroke('#CBD5E1');
            doc
              .font('Helvetica-Oblique')
              .fontSize(9)
              .fillColor('#64748B')
              .text('Belum ada data surat di folder ini.', left, y + 9, {
                width: contentW,
                align: 'center',
              });
          } else {
            rows.forEach((item, index) => {
              const cells = [
                String(index + 1),
                formatDateIdShort(item.tanggalSurat),
                pdfSafeText(item.noSurat || '-'),
                pdfSafeText(item.judulSurat),
                pdfSafeText(item.lampiran || '-'),
                pdfSafeText(item.keterangan || '-'),
              ];

              doc.font('Helvetica').fontSize(8.5);
              const heights = cells.map((txt, ci) =>
                doc.heightOfString(txt, { width: cols[ci].width - 8 })
              );
              const rowH = Math.max(22, Math.max(...heights) + 10);

              if (y + rowH > maxY) {
                doc.addPage();
                y = drawTableHeader(doc.page.margins.top);
              }

              let cx = left;
              cells.forEach((txt, ci) => {
                doc.rect(cx, y, cols[ci].width, rowH).stroke('#CBD5E1');
                doc.fillColor('#0F172A').text(txt, cx + 4, y + 5, {
                  width: cols[ci].width - 8,
                  align: cols[ci].align,
                });
                cx += cols[ci].width;
              });
              y += rowH;
            });
          }

          doc.end();
        });

        const filename = `folder-surat-${folderType}${yearFilter ? `-${yearFilter}` : ''}.pdf`;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buf);
      } catch (err) {
        console.error('Surat register PDF export error:', err);
        res.status(500).json({ error: 'Gagal mengekspor PDF register surat.' });
      }
    }
  );

  app.post(
    '/api/vault/surat-registers',
    requireEmployee,
    handleSuratAttachmentUpload,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const file = req.file;
      const cleanupFile = () => {
        if (file?.filename) removeSuratFile(file.filename);
      };

      const idx = readIndex();
      if (!Array.isArray(idx.suratRegisters)) idx.suratRegisters = [];

      const now = new Date().toISOString();
      const attachment: SuratAttachmentInfoServer | null = file
        ? {
            fileName: path.basename(file.filename),
            originalName: file.originalname.slice(0, 180),
            mimeType: file.mimetype || guessMimeType(file.originalname),
            sizeBytes: file.size,
            uploadedAt: now,
          }
        : null;

      const body = req.body || {};
      const normalized = normalizeSuratRegisterServer({
        id:
          typeof body.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(body.id.trim())
            ? body.id.trim()
            : undefined,
        folderType: body.folderType,
        tanggalSurat: body.tanggalSurat,
        noSurat: body.noSurat,
        judulSurat: body.judulSurat,
        lampiran: body.lampiran,
        keterangan: body.keterangan,
        linkedLetterId: body.linkedLetterId,
        attachment,
        createdByUid: emp.uid,
        createdByName: emp.fullName,
        createdAt: now,
        updatedAt: now,
      });

      if (!normalized) {
        cleanupFile();
        res.status(400).json({ error: 'Judul surat wajib diisi.' });
        return;
      }

      idx.suratRegisters.unshift(normalized);
      const auditLog = appendAuditLog(idx, emp, {
        action: 'create',
        fileId: normalized.id,
        fileName: normalized.judulSurat,
        folderId: '',
        folderName: normalized.folderType === 'masuk' ? 'FOLDER SURAT MASUK' : 'FOLDER SURAT KELUAR',
        detail: `Mencatat surat ${normalized.folderType} (${normalized.noSurat || 'Tanpa Nomor'})`,
      });
      writeIndex(idx);
      res.status(201).json({ suratRegister: normalized, auditLog });
    }
  );

  app.patch(
    '/api/vault/surat-registers/:entryId',
    requireEmployee,
    handleSuratAttachmentUpload,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const { entryId } = req.params;
      const file = req.file;
      const cleanupFile = () => {
        if (file?.filename) removeSuratFile(file.filename);
      };

      const idx = readIndex();
      if (!Array.isArray(idx.suratRegisters)) idx.suratRegisters = [];
      const targetIdx = idx.suratRegisters.findIndex((s) => s.id === entryId);
      if (targetIdx === -1) {
        cleanupFile();
        res.status(404).json({ error: 'Data surat tidak ditemukan.' });
        return;
      }

      const existing = idx.suratRegisters[targetIdx];
      const now = new Date().toISOString();
      const body = req.body || {};
      const clearAttachment =
        body.clearAttachment === true || body.clearAttachment === 'true';

      let nextAttachment: SuratAttachmentInfoServer | null = existing.attachment || null;
      if (file) {
        if (existing.attachment?.fileName) {
          removeSuratFile(existing.attachment.fileName);
        }
        nextAttachment = {
          fileName: path.basename(file.filename),
          originalName: file.originalname.slice(0, 180),
          mimeType: file.mimetype || guessMimeType(file.originalname),
          sizeBytes: file.size,
          uploadedAt: now,
        };
      } else if (clearAttachment && existing.attachment?.fileName) {
        removeSuratFile(existing.attachment.fileName);
        nextAttachment = null;
      }

      const merged = normalizeSuratRegisterServer({
        ...existing,
        folderType: body.folderType !== undefined ? body.folderType : existing.folderType,
        tanggalSurat: body.tanggalSurat !== undefined ? body.tanggalSurat : existing.tanggalSurat,
        noSurat: body.noSurat !== undefined ? body.noSurat : existing.noSurat,
        judulSurat: body.judulSurat !== undefined ? body.judulSurat : existing.judulSurat,
        lampiran: body.lampiran !== undefined ? body.lampiran : existing.lampiran,
        keterangan: body.keterangan !== undefined ? body.keterangan : existing.keterangan,
        linkedLetterId:
          body.linkedLetterId !== undefined ? body.linkedLetterId : existing.linkedLetterId,
        attachment: nextAttachment,
        id: existing.id,
        createdByUid: existing.createdByUid,
        createdByName: existing.createdByName,
        createdAt: existing.createdAt,
        updatedAt: now,
      });

      if (!merged) {
        cleanupFile();
        res.status(400).json({ error: 'Data pembaruan surat tidak valid.' });
        return;
      }

      idx.suratRegisters[targetIdx] = merged;
      const auditLog = appendAuditLog(idx, emp, {
        action: 'update',
        fileId: merged.id,
        fileName: merged.judulSurat,
        folderId: '',
        folderName: merged.folderType === 'masuk' ? 'FOLDER SURAT MASUK' : 'FOLDER SURAT KELUAR',
        detail: `Memperbarui surat ${merged.folderType} (${merged.noSurat || 'Tanpa Nomor'})`,
      });
      writeIndex(idx);
      res.json({ suratRegister: merged, auditLog });
    }
  );

  app.delete('/api/vault/surat-registers/:entryId', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const { entryId } = req.params;
    const idx = readIndex();
    if (!Array.isArray(idx.suratRegisters)) idx.suratRegisters = [];
    const target = idx.suratRegisters.find((s) => s.id === entryId);
    if (!target) {
      res.status(404).json({ error: 'Data surat tidak ditemukan.' });
      return;
    }
    if (emp.role !== 'admin' && target.createdByUid !== emp.uid && target.createdByUid !== 'system') {
      res.status(403).json({ error: 'Anda tidak memiliki izin menghapus data surat pegawai lain.' });
      return;
    }

    if (target.attachment?.fileName) {
      removeSuratFile(target.attachment.fileName);
    }

    idx.suratRegisters = idx.suratRegisters.filter((s) => s.id !== entryId);
    const auditLog = appendAuditLog(idx, emp, {
      action: 'delete',
      fileId: target.id,
      fileName: target.judulSurat,
      folderId: '',
      folderName: target.folderType === 'masuk' ? 'FOLDER SURAT MASUK' : 'FOLDER SURAT KELUAR',
      detail: `Menghapus surat ${target.folderType} (${target.noSurat || target.id})`,
    });
    writeIndex(idx);
    res.json({ deleted: true, entryId, auditLog });
  });

  app.get('/api/vault/surat-files/:fileName', requireEmployee, (req: AuthenticatedRequest, res) => {
    const safeName = path.basename(req.params.fileName || '');
    if (!safeName || !/^[a-zA-Z0-9_.-]+$/.test(safeName)) {
      res.status(400).json({ error: 'Nama file surat tidak valid.' });
      return;
    }
    const idx = readIndex();
    const matchedEntry = (idx.suratRegisters || []).find(
      (item) => item.attachment?.fileName === safeName
    );
    if (!matchedEntry) {
      res.status(404).json({ error: 'Lampiran surat tidak ditemukan.' });
      return;
    }
    const baseDir = path.resolve(SURAT_FILES_DIR);
    const diskPath = path.resolve(baseDir, safeName);
    if (!diskPath.startsWith(baseDir + path.sep) || !fs.existsSync(diskPath)) {
      res.status(404).json({ error: 'File tidak tersedia di penyimpanan.' });
      return;
    }
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const downloadName = matchedEntry.attachment?.originalName || safeName;
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName.replace(/["\\]/g, '_')}"`);
    }
    res.sendFile(diskPath);
  });

  // --- UMAN (Undangan, Daftar Hadir, Notulen, Dokumentasi, Materi) ---
  app.get('/api/vault/uman-packages', requireEmployee, (_req: AuthenticatedRequest, res) => {
    const idx = readIndex();
    const sorted = [...(idx.umanPackages || [])].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    res.json({ umanPackages: sorted });
  });

  app.post('/api/vault/uman-packages', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const idx = readIndex();
    if (!Array.isArray(idx.umanPackages)) idx.umanPackages = [];

    const clientId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(req.body.id.trim())
        ? req.body.id.trim()
        : `uman_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

    if (idx.umanPackages.some((u) => u.id === clientId)) {
      res.status(409).json({ error: 'ID paket UMAN sudah digunakan.' });
      return;
    }

    const now = new Date().toISOString();
    const normalized = normalizeUmanPackageServer({
      ...(req.body || {}),
      id: clientId,
      createdByUid: emp.uid,
      createdByName: emp.fullName,
      createdAt: now,
      updatedAt: now,
    });
    if (!normalized) {
      res.status(400).json({ error: 'Data paket UMAN tidak valid.' });
      return;
    }

    idx.umanPackages.unshift(normalized);
    const auditLog = appendAuditLog(idx, emp, {
      action: 'create',
      fileId: normalized.id,
      fileName: normalized.title,
      folderId: '',
      folderName: 'UMAN',
      detail: `Membuat dokumen UMAN "${normalized.title}"`,
    });
    writeIndex(idx);
    res.status(201).json({ umanPackage: normalized, auditLog });
  });

  app.patch('/api/vault/uman-packages/:packageId', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const { packageId } = req.params;
    const idx = readIndex();
    if (!Array.isArray(idx.umanPackages)) idx.umanPackages = [];
    const targetIdx = idx.umanPackages.findIndex((u) => u.id === packageId);
    if (targetIdx === -1) {
      res.status(404).json({ error: 'Dokumen UMAN tidak ditemukan.' });
      return;
    }

    const existing = idx.umanPackages[targetIdx];
    const now = new Date().toISOString();
    const merged = normalizeUmanPackageServer({
      ...existing,
      ...(req.body || {}),
      id: existing.id,
      photos: existing.photos,
      materials: existing.materials,
      undanganAttachmentFile: existing.undanganAttachmentFile,
      createdByUid: existing.createdByUid,
      createdByName: existing.createdByName,
      createdAt: existing.createdAt,
      updatedAt: now,
    });
    if (!merged) {
      res.status(400).json({ error: 'Data pembaruan UMAN tidak valid.' });
      return;
    }

    // Preserve photo caption updates or material title/notes/url updates if sent
    if (Array.isArray(req.body?.photos)) {
      const captionMap = new Map<string, string>();
      for (const p of req.body.photos) {
        if (p && typeof p.id === 'string' && typeof p.caption === 'string') {
          captionMap.set(p.id, p.caption.trim().slice(0, 260));
        }
      }
      merged.photos = merged.photos.map((p) => ({
        ...p,
        caption: captionMap.has(p.id) ? captionMap.get(p.id)! : p.caption,
      }));
    }

    if (Array.isArray(req.body?.materials)) {
      const matMap = new Map<string, { title?: string; notes?: string; externalUrl?: string }>();
      for (const m of req.body.materials) {
        if (m && typeof m.id === 'string') {
          matMap.set(m.id, m);
        }
      }
      merged.materials = merged.materials.map((m) => {
        const patch = matMap.get(m.id);
        if (!patch) return m;
        const rawUrl = typeof patch.externalUrl === 'string' ? patch.externalUrl.trim() : m.externalUrl;
        return {
          ...m,
          title:
            typeof patch.title === 'string' && patch.title.trim()
              ? patch.title.trim().slice(0, 200)
              : m.title,
          notes: typeof patch.notes === 'string' ? patch.notes.trim().slice(0, 600) : m.notes,
          externalUrl: /^https?:\/\//i.test(rawUrl) ? rawUrl.slice(0, 500) : '',
        };
      });
    }

    idx.umanPackages[targetIdx] = merged;
    const auditLog = appendAuditLog(idx, emp, {
      action: 'update',
      fileId: merged.id,
      fileName: merged.title,
      folderId: '',
      folderName: 'UMAN',
      detail: `Memperbarui dokumen UMAN "${merged.title}"`,
    });
    writeIndex(idx);
    res.json({ umanPackage: merged, auditLog });
  });

  app.delete('/api/vault/uman-packages/:packageId', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const { packageId } = req.params;
    const idx = readIndex();
    if (!Array.isArray(idx.umanPackages)) idx.umanPackages = [];
    const target = idx.umanPackages.find((u) => u.id === packageId);
    if (!target) {
      res.status(404).json({ error: 'Dokumen UMAN tidak ditemukan.' });
      return;
    }
    if (emp.role !== 'admin' && target.createdByUid !== emp.uid && target.createdByUid !== 'system') {
      res.status(403).json({ error: 'Anda tidak memiliki izin menghapus UMAN milik pegawai lain.' });
      return;
    }

    if (target.undanganAttachmentFile?.fileName) removeUmanFile(target.undanganAttachmentFile.fileName);
    target.photos.forEach((p) => removeUmanFile(p.fileName));
    target.materials.forEach((m) => {
      if (m.fileName) removeUmanFile(m.fileName);
    });

    idx.umanPackages = idx.umanPackages.filter((u) => u.id !== packageId);
    const auditLog = appendAuditLog(idx, emp, {
      action: 'delete',
      fileId: target.id,
      fileName: target.title,
      folderId: '',
      folderName: 'UMAN',
      detail: `Menghapus dokumen UMAN "${target.title}"`,
    });
    writeIndex(idx);
    res.json({ deleted: true, packageId, auditLog });
  });

  app.post(
    '/api/vault/uman-packages/:packageId/photos',
    requireEmployee,
    handleUmanPhotosUpload,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const { packageId } = req.params;
      const uploaded = (req.files as Express.Multer.File[]) || [];
      const idx = readIndex();
      const targetIdx = (idx.umanPackages || []).findIndex((u) => u.id === packageId);
      if (targetIdx === -1) {
        uploaded.forEach((f) => removeUmanFile(f.filename));
        res.status(404).json({ error: 'Dokumen UMAN tidak ditemukan.' });
        return;
      }
      if (uploaded.length === 0) {
        res.status(400).json({ error: 'Pilih minimal 1 foto untuk diunggah.' });
        return;
      }

      const now = new Date().toISOString();
      const captionsRaw = typeof req.body?.captions === 'string' ? req.body.captions : '';
      let captions: string[] = [];
      try {
        const parsedCap = captionsRaw ? JSON.parse(captionsRaw) : [];
        if (Array.isArray(parsedCap)) captions = parsedCap.map((c) => String(c || '').trim().slice(0, 260));
      } catch {
        captions = [];
      }

      const addedPhotos: UmanPhotoItemServer[] = uploaded.map((file, i) => ({
        id: `pho_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
        fileName: file.filename,
        originalName: file.originalname.slice(0, 180),
        mimeType: file.mimetype || guessMimeType(file.originalname),
        sizeBytes: file.size || 0,
        caption: captions[i] || '',
        uploadedAt: now,
      }));

      idx.umanPackages[targetIdx] = {
        ...idx.umanPackages[targetIdx],
        photos: [...idx.umanPackages[targetIdx].photos, ...addedPhotos],
        updatedAt: now,
      };
      appendAuditLog(idx, emp, {
        action: 'update',
        fileId: packageId,
        fileName: `${addedPhotos.length} foto dokumentasi`,
        folderId: '',
        folderName: 'UMAN',
        detail: `Mengunggah ${addedPhotos.length} foto ke UMAN "${idx.umanPackages[targetIdx].title}"`,
      });
      writeIndex(idx);
      res.status(201).json({ umanPackage: idx.umanPackages[targetIdx] });
    }
  );

  app.delete(
    '/api/vault/uman-packages/:packageId/photos/:photoId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const { packageId, photoId } = req.params;
      const idx = readIndex();
      const targetIdx = (idx.umanPackages || []).findIndex((u) => u.id === packageId);
      if (targetIdx === -1) {
        res.status(404).json({ error: 'Dokumen UMAN tidak ditemukan.' });
        return;
      }
      const pkg = idx.umanPackages[targetIdx];
      const targetPhoto = pkg.photos.find((p) => p.id === photoId);
      if (!targetPhoto) {
        res.status(404).json({ error: 'Foto tidak ditemukan.' });
        return;
      }
      removeUmanFile(targetPhoto.fileName);
      idx.umanPackages[targetIdx] = {
        ...pkg,
        photos: pkg.photos.filter((p) => p.id !== photoId),
        updatedAt: new Date().toISOString(),
      };
      writeIndex(idx);
      res.json({ umanPackage: idx.umanPackages[targetIdx] });
    }
  );

  app.post(
    '/api/vault/uman-packages/:packageId/materials',
    requireEmployee,
    handleUmanMaterialUpload,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const { packageId } = req.params;
      const file = req.file;
      const idx = readIndex();
      const targetIdx = (idx.umanPackages || []).findIndex((u) => u.id === packageId);
      if (targetIdx === -1) {
        if (file) removeUmanFile(file.filename);
        res.status(404).json({ error: 'Dokumen UMAN tidak ditemukan.' });
        return;
      }

      const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 200) : '';
      const rawUrl = typeof req.body?.externalUrl === 'string' ? req.body.externalUrl.trim() : '';
      const externalUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl.slice(0, 500) : '';
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 600) : '';

      if (!file && !externalUrl && !title) {
        res.status(400).json({ error: 'Unggah file materi atau isi judul/tautan materi.' });
        return;
      }

      const now = new Date().toISOString();
      const item: UmanMaterialItemServer = {
        id: `mat_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
        title: title || file?.originalname || 'Materi Rapat',
        fileName: file?.filename || '',
        originalName: file?.originalname?.slice(0, 180) || '',
        mimeType: file ? file.mimetype || guessMimeType(file.originalname) : '',
        sizeBytes: file?.size || 0,
        externalUrl,
        notes,
        uploadedAt: now,
      };

      idx.umanPackages[targetIdx] = {
        ...idx.umanPackages[targetIdx],
        materials: [...idx.umanPackages[targetIdx].materials, item],
        updatedAt: now,
      };
      appendAuditLog(idx, emp, {
        action: 'update',
        fileId: packageId,
        fileName: item.title,
        folderId: '',
        folderName: 'UMAN',
        detail: `Menambahkan materi "${item.title}" ke UMAN "${idx.umanPackages[targetIdx].title}"`,
      });
      writeIndex(idx);
      res.status(201).json({ umanPackage: idx.umanPackages[targetIdx] });
    }
  );

  app.delete(
    '/api/vault/uman-packages/:packageId/materials/:materialId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const { packageId, materialId } = req.params;
      const idx = readIndex();
      const targetIdx = (idx.umanPackages || []).findIndex((u) => u.id === packageId);
      if (targetIdx === -1) {
        res.status(404).json({ error: 'Dokumen UMAN tidak ditemukan.' });
        return;
      }
      const pkg = idx.umanPackages[targetIdx];
      const targetMat = pkg.materials.find((m) => m.id === materialId);
      if (!targetMat) {
        res.status(404).json({ error: 'Materi tidak ditemukan.' });
        return;
      }
      if (targetMat.fileName) removeUmanFile(targetMat.fileName);
      idx.umanPackages[targetIdx] = {
        ...pkg,
        materials: pkg.materials.filter((m) => m.id !== materialId),
        updatedAt: new Date().toISOString(),
      };
      writeIndex(idx);
      res.json({ umanPackage: idx.umanPackages[targetIdx] });
    }
  );

  app.post(
    '/api/vault/uman-packages/:packageId/undangan-file',
    requireEmployee,
    handleUmanUndanganUpload,
    (req: AuthenticatedRequest, res) => {
      const { packageId } = req.params;
      const file = req.file;
      const idx = readIndex();
      const targetIdx = (idx.umanPackages || []).findIndex((u) => u.id === packageId);
      if (targetIdx === -1) {
        if (file) removeUmanFile(file.filename);
        res.status(404).json({ error: 'Dokumen UMAN tidak ditemukan.' });
        return;
      }
      if (!file) {
        res.status(400).json({ error: 'Pilih file PDF atau gambar surat undangan.' });
        return;
      }
      const oldFile = idx.umanPackages[targetIdx].undanganAttachmentFile?.fileName;
      if (oldFile) removeUmanFile(oldFile);

      const now = new Date().toISOString();
      idx.umanPackages[targetIdx] = {
        ...idx.umanPackages[targetIdx],
        undanganAttachmentFile: {
          fileName: file.filename,
          originalName: file.originalname.slice(0, 180),
          mimeType: file.mimetype || guessMimeType(file.originalname),
          sizeBytes: file.size || 0,
          uploadedAt: now,
        },
        updatedAt: now,
      };
      writeIndex(idx);
      res.json({ umanPackage: idx.umanPackages[targetIdx] });
    }
  );

  app.delete(
    '/api/vault/uman-packages/:packageId/undangan-file',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const { packageId } = req.params;
      const idx = readIndex();
      const targetIdx = (idx.umanPackages || []).findIndex((u) => u.id === packageId);
      if (targetIdx === -1) {
        res.status(404).json({ error: 'Dokumen UMAN tidak ditemukan.' });
        return;
      }
      const oldFile = idx.umanPackages[targetIdx].undanganAttachmentFile?.fileName;
      if (oldFile) removeUmanFile(oldFile);
      idx.umanPackages[targetIdx] = {
        ...idx.umanPackages[targetIdx],
        undanganAttachmentFile: null,
        updatedAt: new Date().toISOString(),
      };
      writeIndex(idx);
      res.json({ umanPackage: idx.umanPackages[targetIdx] });
    }
  );

  app.get('/api/vault/uman-files/:fileName', requireEmployee, (req: AuthenticatedRequest, res) => {
    const safeName = path.basename(String(req.params.fileName || ''));
    if (!safeName || !/^[a-zA-Z0-9_.-]+$/.test(safeName)) {
      res.status(400).json({ error: 'Nama berkas UMAN tidak valid.' });
      return;
    }
    const idx = readIndex();
    const referenced = (idx.umanPackages || []).some(
      (u) =>
        u.undanganAttachmentFile?.fileName === safeName ||
        u.photos.some((p) => p.fileName === safeName) ||
        u.materials.some((m) => m.fileName === safeName)
    );
    if (!referenced) {
      res.status(404).json({ error: 'Berkas UMAN tidak ditemukan.' });
      return;
    }
    const baseDir = path.resolve(UMAN_FILES_DIR);
    const diskPath = path.resolve(baseDir, safeName);
    if (!diskPath.startsWith(baseDir + path.sep) || !fs.existsSync(diskPath)) {
      res.status(404).json({ error: 'File tidak tersedia di penyimpanan.' });
      return;
    }
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    }
    res.sendFile(diskPath);
  });

  app.post(
    '/api/vault/uman-packages/parse-attendance',
    requireEmployee,
    handleUmanAttendanceUpload,
    async (req: AuthenticatedRequest, res) => {
      try {
        const file = req.file;
        if (!file || !file.buffer) {
          res.status(400).json({ error: 'Pilih file daftar hadir (.xlsx, .csv, .pdf, atau foto).' });
          return;
        }
        const ext = path.extname(file.originalname).toLowerCase();
        const mime = (file.mimetype || guessMimeType(file.originalname)).toLowerCase();

        let parsed: ParsedUmanAttendanceResult;
        if (ext === '.xlsx' || ext === '.xls' || ext === '.csv') {
          parsed = await parseAttendanceFromSpreadsheetBuffer(file.buffer, ext);
        } else {
          parsed = await parseAttendanceWithGemini(file.buffer, mime, ext);
        }

        if (parsed.attendanceRows.length === 0) {
          res.status(422).json({
            error:
              'Tidak ditemukan baris nama peserta pada file yang diunggah. Pastikan tabel memuat kolom nama peserta.',
          });
          return;
        }

        res.json({ parsed });
      } catch (err) {
        console.error('Parse attendance error:', err);
        const rawMsg = err instanceof Error ? err.message : 'Gagal membaca file daftar hadir.';
        if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)) {
          res.status(400).json({
            error:
              'Kunci Gemini API tidak valid atau belum memiliki izin. Periksa kunci API di panel Settings > Secrets.',
          });
          return;
        }
        if (/RESOURCE_EXHAUSTED|429/i.test(rawMsg)) {
          res.status(429).json({
            error:
              'Kuota Gemini API sedang penuh (429). Coba lagi beberapa saat atau unggah dalam format Excel (.xlsx / .csv).',
          });
          return;
        }
        res.status(400).json({ error: rawMsg });
      }
    }
  );

  app.get(
    '/api/vault/uman-packages/:packageId/export/pdf',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const emp = req.employee!;
        const { packageId } = req.params;
        const idx = readIndex();
        const target = (idx.umanPackages || []).find((u) => u.id === packageId);
        if (!target) {
          res.status(404).json({ error: 'Dokumen UMAN tidak ditemukan.' });
          return;
        }
        const buf = await buildUmanPackagePdfBuffer(target);
        const safeSlug =
          (target.title || 'uman-rapat')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 60) || 'uman-rapat';
        const filename = `UMAN_${safeSlug}.pdf`;

        appendAuditLog(idx, emp, {
          action: 'download',
          fileId: target.id,
          fileName: filename,
          folderId: '',
          folderName: 'UMAN',
          detail: `Mengunduh PDF gabungan UMAN "${target.title}"`,
        });
        writeIndex(idx);

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buf);
      } catch (err) {
        console.error('UMAN PDF export error:', err);
        res.status(500).json({ error: 'Gagal mengekspor PDF gabungan UMAN.' });
      }
    }
  );

  const aggregateAtkSlotQuantities = (
    reportOrSlots: Partial<AtkRequestReportRecord>
  ): Map<string, number> => {
    const map = new Map<string, number>();
    for (let i = 1; i <= 9; i += 1) {
      const nama = String((reportOrSlots as Record<string, unknown>)[`item${i}Nama`] || '')
        .trim()
        .toLowerCase();
      const jumlah = Number((reportOrSlots as Record<string, unknown>)[`item${i}Jumlah`] || 0);
      if (nama && Number.isInteger(jumlah) && jumlah > 0) {
        map.set(nama, (map.get(nama) || 0) + jumlah);
      }
    }
    return map;
  };

  // --- ATK / Supply Request Form Routes (PERMINTAAN ATK) ---
  app.post('/api/vault/atk-requests', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const idx = readIndex();

    const folderId = typeof req.body?.folderId === 'string' ? req.body.folderId.trim() : '';
    const folder = idx.folders.find((f) => f.id === folderId);
    if (!folder) {
      res.status(400).json({ error: 'Folder tujuan tidak ditemukan.' });
      return;
    }

    const tanggalPermintaan =
      typeof req.body?.tanggalPermintaan === 'string' ? req.body.tanggalPermintaan.trim() : '';
    if (tanggalPermintaan.length < 4 || tanggalPermintaan.length > 20) {
      res.status(400).json({ error: '1. Tanggal Permintaan wajib diisi.' });
      return;
    }

    const depoUnit = typeof req.body?.depoUnit === 'string' ? req.body.depoUnit.trim() : '';
    if (depoUnit.length < 2 || depoUnit.length > 100) {
      res.status(400).json({ error: '2. Depo / Unit Farmasi wajib diisi (2–100 karakter).' });
      return;
    }

    const parsedSlots = normalizeAtkSlotsInput(req.body as Record<string, unknown>);
    if (!parsedSlots.ok) {
      res.status(400).json({ error: parsedSlots.error });
      return;
    }

    const requestedQtyMap = aggregateAtkSlotQuantities(parsedSlots.slots);
    const insufficientMessages: string[] = [];
    for (const masterItem of idx.masterAtkItems) {
      const key = masterItem.name.trim().toLowerCase();
      const requested = requestedQtyMap.get(key) || 0;
      if (requested <= 0) continue;
      const available =
        typeof masterItem.stockQty === 'number' && Number.isInteger(masterItem.stockQty)
          ? masterItem.stockQty
          : 0;
      if (requested > available) {
        const unitLabel = masterItem.defaultUnit ? ` ${masterItem.defaultUnit}` : '';
        insufficientMessages.push(
          `"${masterItem.name}" (diminta ${requested}${unitLabel}, stok tersedia ${available}${unitLabel})`
        );
      }
    }
    if (insufficientMessages.length > 0) {
      res.status(400).json({
        error: `Peringatan: Permintaan melebihi stok di Master Data ATK — ${insufficientMessages.join('; ')}.`,
      });
      return;
    }

    const keterangan =
      typeof req.body?.keterangan === 'string' ? req.body.keterangan.trim().slice(0, 500) : '';
    const clientId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.id)
        ? req.body.id
        : makeId('atk');
    const now = new Date().toISOString();

    for (const masterItem of idx.masterAtkItems) {
      const key = masterItem.name.trim().toLowerCase();
      const requested = requestedQtyMap.get(key) || 0;
      if (requested <= 0) continue;
      const available =
        typeof masterItem.stockQty === 'number' && Number.isInteger(masterItem.stockQty)
          ? masterItem.stockQty
          : 0;
      masterItem.stockQty = Math.max(0, available - requested);
      masterItem.updatedAt = now;
    }

    const report: AtkRequestReportRecord = {
      id: clientId,
      folderId: folder.id,
      tanggalPermintaan,
      depoUnit,
      ...parsedSlots.slots,
      keterangan,
      submittedByUid: emp.uid,
      submittedByName: emp.fullName,
      createdAt: now,
      updatedAt: now,
    };

    idx.atkRequests.unshift(report);
    const auditLog = appendAuditLog(idx, emp, {
      action: 'create',
      fileId: report.id,
      fileName: `Permintaan ATK ${report.depoUnit} (${report.tanggalPermintaan})`,
      folderId: folder.id,
      detail: 'Menambahkan pengajuan permintaan ATK',
    });
    writeIndex(idx);
    const sortedMasterAtkItems = [...idx.masterAtkItems].sort((a, b) =>
      a.name.localeCompare(b.name, 'id')
    );
    res.status(201).json({ report, masterAtkItems: sortedMasterAtkItems, auditLog });
  });

  app.get(
    '/api/vault/atk-requests/export/excel',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const idx = readIndex();
        const folderId = typeof req.query?.folderId === 'string' ? req.query.folderId.trim() : '';
        const rawMonth = typeof req.query?.month === 'string' ? req.query.month.trim() : '';
        const monthYm = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : '';
        const q = typeof req.query?.q === 'string' ? req.query.q.trim().toLowerCase() : '';
        const folder = folderId ? idx.folders.find((f) => f.id === folderId) : undefined;

        let reports = folderId
          ? idx.atkRequests.filter((r) => r.folderId === folderId)
          : [...idx.atkRequests];
        if (monthYm) {
          reports = reports.filter((r) => (r.tanggalPermintaan || '').startsWith(monthYm));
        }
        if (q) {
          reports = reports.filter((r) => {
            const slotText = extractAtkSlotsArray(r)
              .map((s) => `${s.nama} ${s.jumlah} ${s.satuan}`)
              .join(' ')
              .toLowerCase();
            return (
              r.tanggalPermintaan.toLowerCase().includes(q) ||
              r.depoUnit.toLowerCase().includes(q) ||
              (r.keterangan || '').toLowerCase().includes(q) ||
              r.submittedByName.toLowerCase().includes(q) ||
              slotText.includes(q)
            );
          });
        }

        const buffer = await buildBulkAtkRequestsExcelBuffer(
          reports,
          folder?.name || 'PERMINTAAN ATK',
          monthYm
        );
        const fileName = monthYm
          ? `permintaan-atk-${monthYm}.xlsx`
          : `permintaan-atk-${new Date().toISOString().slice(0, 10)}.xlsx`;
        appendAuditLog(idx, req.employee!, {
          action: 'download',
          fileId: folder?.id || 'fld_permintaan_atk',
          fileName,
          folderId: folder?.id || '',
          folderName: folder ? getFolderPathLabelServer(idx, folder.id) : 'PERMINTAAN ATK',
          detail: `Mengunduh rekap Excel permintaan ATK (${reports.length} data)`,
        });
        writeIndex(idx);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.send(buffer);
      } catch (err) {
        console.error('ATK request Excel export error:', err);
        res.status(500).json({ error: 'Gagal membuat file Excel permintaan barang.' });
      }
    }
  );

  app.get(
    '/api/vault/atk-requests/:reportId/export/excel',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { reportId } = req.params;
        const idx = readIndex();
        const report = idx.atkRequests.find((r) => r.id === reportId);
        if (!report) {
          res.status(404).json({ error: 'Data permintaan barang tidak ditemukan.' });
          return;
        }
        const buffer = await buildSingleAtkRequestExcelBuffer(report);
        const safeUnit = report.depoUnit
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 30);
        const safeDate = (report.tanggalPermintaan || 'data').replace(/[^a-zA-Z0-9_-]+/g, '-');
        const fileName = `permintaan-barang-${safeUnit || 'unit'}-${safeDate}.xlsx`;
        appendAuditLog(idx, req.employee!, {
          action: 'download',
          fileId: report.id,
          fileName,
          folderId: report.folderId,
          detail: `Mengunduh Excel permintaan ATK (${report.depoUnit})`,
        });
        writeIndex(idx);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.send(buffer);
      } catch (err) {
        console.error('Single ATK Excel export error:', err);
        res.status(500).json({ error: 'Gagal membuat file Excel permintaan barang.' });
      }
    }
  );

  app.patch(
    '/api/vault/atk-requests/:reportId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({ error: 'Hanya admin yang dapat mengedit permintaan barang.' });
        return;
      }

      const { reportId } = req.params;
      const idx = readIndex();
      const target = idx.atkRequests.find((r) => r.id === reportId);
      if (!target) {
        res.status(404).json({ error: 'Data permintaan barang tidak ditemukan.' });
        return;
      }

      const tanggalPermintaan =
        typeof req.body?.tanggalPermintaan === 'string' ? req.body.tanggalPermintaan.trim() : '';
      if (tanggalPermintaan.length < 4 || tanggalPermintaan.length > 20) {
        res.status(400).json({ error: '1. Tanggal Permintaan wajib diisi.' });
        return;
      }

      const depoUnit = typeof req.body?.depoUnit === 'string' ? req.body.depoUnit.trim() : '';
      if (depoUnit.length < 2 || depoUnit.length > 100) {
        res.status(400).json({ error: '2. Depo / Unit Farmasi wajib diisi (2–100 karakter).' });
        return;
      }

      const parsedSlots = normalizeAtkSlotsInput(req.body as Record<string, unknown>);
      if (!parsedSlots.ok) {
        res.status(400).json({ error: parsedSlots.error });
        return;
      }

      const oldQtyMap = aggregateAtkSlotQuantities(target);
      const newQtyMap = aggregateAtkSlotQuantities(parsedSlots.slots);
      const insufficientMessages: string[] = [];
      for (const masterItem of idx.masterAtkItems) {
        const key = masterItem.name.trim().toLowerCase();
        const netDelta = (newQtyMap.get(key) || 0) - (oldQtyMap.get(key) || 0);
        if (netDelta <= 0) continue;
        const available =
          typeof masterItem.stockQty === 'number' && Number.isInteger(masterItem.stockQty)
            ? masterItem.stockQty
            : 0;
        if (netDelta > available) {
          const unitLabel = masterItem.defaultUnit ? ` ${masterItem.defaultUnit}` : '';
          insufficientMessages.push(
            `"${masterItem.name}" (penambahan ${netDelta}${unitLabel}, sisa stok ${available}${unitLabel})`
          );
        }
      }
      if (insufficientMessages.length > 0) {
        res.status(400).json({
          error: `Peringatan: Perubahan permintaan melebihi stok di Master Data ATK — ${insufficientMessages.join('; ')}.`,
        });
        return;
      }

      const now = new Date().toISOString();
      for (const masterItem of idx.masterAtkItems) {
        const key = masterItem.name.trim().toLowerCase();
        const netDelta = (newQtyMap.get(key) || 0) - (oldQtyMap.get(key) || 0);
        if (netDelta === 0) continue;
        const available =
          typeof masterItem.stockQty === 'number' && Number.isInteger(masterItem.stockQty)
            ? masterItem.stockQty
            : 0;
        masterItem.stockQty = Math.min(1000000, Math.max(0, available - netDelta));
        masterItem.updatedAt = now;
      }

      target.tanggalPermintaan = tanggalPermintaan;
      target.depoUnit = depoUnit;
      target.item1Nama = parsedSlots.slots.item1Nama;
      target.item1Jumlah = parsedSlots.slots.item1Jumlah;
      target.item1Satuan = parsedSlots.slots.item1Satuan;
      target.item2Nama = parsedSlots.slots.item2Nama;
      target.item2Jumlah = parsedSlots.slots.item2Jumlah;
      target.item2Satuan = parsedSlots.slots.item2Satuan;
      target.item3Nama = parsedSlots.slots.item3Nama;
      target.item3Jumlah = parsedSlots.slots.item3Jumlah;
      target.item3Satuan = parsedSlots.slots.item3Satuan;
      target.item4Nama = parsedSlots.slots.item4Nama;
      target.item4Jumlah = parsedSlots.slots.item4Jumlah;
      target.item4Satuan = parsedSlots.slots.item4Satuan;
      target.item5Nama = parsedSlots.slots.item5Nama;
      target.item5Jumlah = parsedSlots.slots.item5Jumlah;
      target.item5Satuan = parsedSlots.slots.item5Satuan;
      target.item6Nama = parsedSlots.slots.item6Nama;
      target.item6Jumlah = parsedSlots.slots.item6Jumlah;
      target.item6Satuan = parsedSlots.slots.item6Satuan;
      target.item7Nama = parsedSlots.slots.item7Nama;
      target.item7Jumlah = parsedSlots.slots.item7Jumlah;
      target.item7Satuan = parsedSlots.slots.item7Satuan;
      target.item8Nama = parsedSlots.slots.item8Nama;
      target.item8Jumlah = parsedSlots.slots.item8Jumlah;
      target.item8Satuan = parsedSlots.slots.item8Satuan;
      target.item9Nama = parsedSlots.slots.item9Nama;
      target.item9Jumlah = parsedSlots.slots.item9Jumlah;
      target.item9Satuan = parsedSlots.slots.item9Satuan;
      target.keterangan =
        typeof req.body?.keterangan === 'string' ? req.body.keterangan.trim().slice(0, 500) : '';
      target.updatedAt = now;

      const auditLog = appendAuditLog(idx, emp, {
        action: 'update',
        fileId: target.id,
        fileName: `Permintaan ATK ${target.depoUnit} (${target.tanggalPermintaan})`,
        folderId: target.folderId,
        detail: 'Merubah data permintaan ATK',
      });
      writeIndex(idx);
      const sortedMasterAtkItems = [...idx.masterAtkItems].sort((a, b) =>
        a.name.localeCompare(b.name, 'id')
      );
      res.json({ report: target, masterAtkItems: sortedMasterAtkItems, auditLog });
    }
  );

  app.delete(
    '/api/vault/atk-requests/:reportId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({ error: 'Hanya admin yang dapat menghapus permintaan barang.' });
        return;
      }
      const { reportId } = req.params;
      const idx = readIndex();
      const target = idx.atkRequests.find((r) => r.id === reportId);
      if (!target) {
        res.status(404).json({ error: 'Data permintaan barang tidak ditemukan.' });
        return;
      }
      const restoreMap = aggregateAtkSlotQuantities(target);
      const now = new Date().toISOString();
      for (const masterItem of idx.masterAtkItems) {
        const restoreQty = restoreMap.get(masterItem.name.trim().toLowerCase()) || 0;
        if (restoreQty <= 0) continue;
        const available =
          typeof masterItem.stockQty === 'number' && Number.isInteger(masterItem.stockQty)
            ? masterItem.stockQty
            : 0;
        masterItem.stockQty = Math.min(1000000, available + restoreQty);
        masterItem.updatedAt = now;
      }
      idx.atkRequests = idx.atkRequests.filter((r) => r.id !== reportId);
      const auditLog = appendAuditLog(idx, emp, {
        action: 'delete',
        fileId: target.id,
        fileName: `Permintaan ATK ${target.depoUnit} (${target.tanggalPermintaan})`,
        folderId: target.folderId,
        detail: 'Menghapus data permintaan ATK',
      });
      writeIndex(idx);
      const sortedMasterAtkItems = [...idx.masterAtkItems].sort((a, b) =>
        a.name.localeCompare(b.name, 'id')
      );
      res.json({ deleted: true, reportId, masterAtkItems: sortedMasterAtkItems, auditLog });
    }
  );

  // --- Master Data Barang ATK Routes (PERMINTAAN ATK - Admin-Only) ---
  app.post('/api/vault/master-atk-items', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    if (emp.role !== 'admin') {
      res.status(403).json({
        error: 'Hanya admin yang dapat menambahkan master data barang permintaan ATK.',
      });
      return;
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawUnit =
      typeof req.body?.defaultUnit === 'string' ? req.body.defaultUnit.trim().toUpperCase() : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 120) : '';
    const rawStock = req.body?.stockQty === undefined ? 0 : Number(req.body.stockQty);
    const clientMasterAtkId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.id)
        ? req.body.id
        : makeId('matk');

    if (name.length < 1 || name.length > 120) {
      res.status(400).json({ error: 'Nama barang wajib diisi (1–120 karakter).' });
      return;
    }
    if (rawUnit !== '' && !VALID_ATK_UNITS.has(rawUnit)) {
      res.status(400).json({ error: 'Satuan default harus PAK, PCS, ROLL, RIM, atau kosong.' });
      return;
    }
    if (!Number.isInteger(rawStock) || rawStock < 0 || rawStock > 1000000) {
      res.status(400).json({ error: 'Jumlah masuk / stok barang harus bilangan bulat 0–1.000.000.' });
      return;
    }

    const idx = readIndex();
    if (idx.masterAtkItems.some((m) => m.name.trim().toLowerCase() === name.toLowerCase())) {
      res.status(409).json({ error: `Barang "${name}" sudah ada di Master Data ATK.` });
      return;
    }

    const now = new Date().toISOString();
    const masterAtkItem: MasterAtkItemRecord = {
      id: clientMasterAtkId,
      name,
      defaultUnit: rawUnit as AtkUnitSlotValue,
      note,
      stockQty: rawStock,
      createdByUid: emp.uid,
      createdByName: emp.fullName,
      createdAt: now,
      updatedAt: now,
    };

    idx.masterAtkItems.push(masterAtkItem);
    idx.masterAtkItems.sort((a, b) => a.name.localeCompare(b.name, 'id'));
    writeIndex(idx);
    res.status(201).json({ masterAtkItem });
  });

  app.patch(
    '/api/vault/master-atk-items/:masterAtkId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({
          error: 'Hanya admin yang dapat mengubah master data barang permintaan ATK.',
        });
        return;
      }
      const { masterAtkId } = req.params;
      const idx = readIndex();
      const target = idx.masterAtkItems.find((m) => m.id === masterAtkId);
      if (!target) {
        res.status(404).json({ error: 'Data barang ATK di master data tidak ditemukan.' });
        return;
      }

      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : target.name;
      const rawUnit =
        typeof req.body?.defaultUnit === 'string'
          ? req.body.defaultUnit.trim().toUpperCase()
          : target.defaultUnit;
      const note =
        typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 120) : target.note;
      const currentStock =
        typeof target.stockQty === 'number' && Number.isInteger(target.stockQty)
          ? target.stockQty
          : 0;
      const rawStock =
        req.body?.stockQty === undefined ? currentStock : Number(req.body.stockQty);

      if (name.length < 1 || name.length > 120) {
        res.status(400).json({ error: 'Nama barang wajib diisi (1–120 karakter).' });
        return;
      }
      if (rawUnit !== '' && !VALID_ATK_UNITS.has(rawUnit)) {
        res.status(400).json({ error: 'Satuan default harus PAK, PCS, ROLL, RIM, atau kosong.' });
        return;
      }
      if (!Number.isInteger(rawStock) || rawStock < 0 || rawStock > 1000000) {
        res.status(400).json({ error: 'Jumlah stok barang harus bilangan bulat 0–1.000.000.' });
        return;
      }
      if (
        idx.masterAtkItems.some(
          (m) => m.id !== masterAtkId && m.name.trim().toLowerCase() === name.toLowerCase()
        )
      ) {
        res.status(409).json({ error: `Barang "${name}" sudah ada di Master Data ATK.` });
        return;
      }

      target.name = name;
      target.defaultUnit = rawUnit as AtkUnitSlotValue;
      target.note = note;
      target.stockQty = rawStock;
      target.updatedAt = new Date().toISOString();

      idx.masterAtkItems.sort((a, b) => a.name.localeCompare(b.name, 'id'));
      writeIndex(idx);
      res.json({ masterAtkItem: target });
    }
  );

  app.delete(
    '/api/vault/master-atk-items/:masterAtkId',
    requireEmployee,
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      if (emp.role !== 'admin') {
        res.status(403).json({
          error: 'Hanya admin yang dapat menghapus master data barang permintaan ATK.',
        });
        return;
      }
      const { masterAtkId } = req.params;
      const idx = readIndex();
      const target = idx.masterAtkItems.find((m) => m.id === masterAtkId);
      if (!target) {
        res.status(404).json({ error: 'Data barang ATK di master data tidak ditemukan.' });
        return;
      }
      idx.masterAtkItems = idx.masterAtkItems.filter((m) => m.id !== masterAtkId);
      writeIndex(idx);
      res.json({ deleted: true, masterAtkId });
    }
  );

  app.post('/api/vault/categories', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    if (emp.role !== 'admin') {
      res.status(403).json({ error: 'Hanya admin yang dapat menambahkan kategori.' });
      return;
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const clientCategoryId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.id)
        ? req.body.id
        : makeId('cat');

    if (name.length < 2 || name.length > 64) {
      res.status(400).json({ error: 'Nama kategori wajib diisi (2–64 karakter).' });
      return;
    }

    const idx = readIndex();
    if (idx.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      res.status(409).json({ error: 'Nama kategori sudah ada.' });
      return;
    }

    const now = new Date().toISOString();
    const category: CategoryRecord = {
      id: clientCategoryId,
      name,
      createdByUid: emp.uid,
      createdAt: now,
      updatedAt: now,
    };

    idx.categories.push(category);
    writeIndex(idx);
    res.status(201).json({ category });
  });

  app.patch('/api/vault/categories/:categoryId', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    if (emp.role !== 'admin') {
      res.status(403).json({ error: 'Hanya admin yang dapat mengedit nama kategori.' });
      return;
    }
    const { categoryId } = req.params;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';

    if (name.length < 2 || name.length > 64) {
      res.status(400).json({ error: 'Nama kategori wajib diisi (2–64 karakter).' });
      return;
    }

    const idx = readIndex();
    const target = idx.categories.find((c) => c.id === categoryId);
    if (!target) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }

    if (
      idx.categories.some(
        (c) => c.id !== categoryId && c.name.toLowerCase() === name.toLowerCase()
      )
    ) {
      res.status(409).json({ error: 'Nama kategori tersebut sudah digunakan.' });
      return;
    }

    const oldName = target.name;
    const now = new Date().toISOString();
    target.name = name;
    target.updatedAt = now;

    if (oldName !== name) {
      idx.folders.forEach((f) => {
        if (f.department === oldName) {
          f.department = name;
          f.updatedAt = now;
        }
      });
      idx.files.forEach((f) => {
        if (f.department === oldName) {
          f.department = name;
          f.updatedAt = now;
        }
      });
    }

    writeIndex(idx);
    res.json({ category: target, oldName });
  });

  app.delete('/api/vault/categories/:categoryId', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    if (emp.role !== 'admin') {
      res.status(403).json({ error: 'Hanya admin yang dapat menghapus kategori.' });
      return;
    }
    const { categoryId } = req.params;
    const idx = readIndex();
    const target = idx.categories.find((c) => c.id === categoryId);
    if (!target) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }
    if (idx.categories.length <= 1) {
      res.status(409).json({ error: 'Minimal harus tersedia satu kategori.' });
      return;
    }

    const usedInFolders = idx.folders.some((f) => f.department === target.name);
    const usedInFiles = idx.files.some((f) => f.department === target.name);
    if (usedInFolders || usedInFiles) {
      res.status(409).json({
        error: 'Kategori masih digunakan oleh folder atau berkas. Ubah kategori pada folder/berkas terlebih dahulu.',
      });
      return;
    }

    idx.categories = idx.categories.filter((c) => c.id !== categoryId);
    writeIndex(idx);
    res.json({ deleted: true, categoryId });
  });

  app.post('/api/vault/folders', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const department = typeof req.body?.department === 'string' ? req.body.department.trim() : emp.department;
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const parentId = typeof req.body?.parentId === 'string' ? req.body.parentId.trim() : '';
    const clientFolderId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.id)
        ? req.body.id
        : makeId('fld');

    if (name.length < 1 || name.length > 80) {
      res.status(400).json({ error: 'Nama folder wajib diisi (maksimal 80 karakter).' });
      return;
    }
    if (department.length < 2 || department.length > 64) {
      res.status(400).json({ error: 'Nama kategori wajib diisi (2–64 karakter).' });
      return;
    }

    const idx = readIndex();
    if (parentId !== '') {
      if (parentId === clientFolderId || !idx.folders.some((f) => f.id === parentId)) {
        res.status(400).json({ error: 'Folder induk tidak ditemukan.' });
        return;
      }
    }

    const now = new Date().toISOString();
    const folder: FolderRecord = {
      id: clientFolderId,
      name,
      department,
      description: description.slice(0, 240),
      parentId,
      createdByUid: emp.uid,
      createdByName: emp.fullName,
      createdAt: now,
      updatedAt: now,
    };

    idx.folders.unshift(folder);
    const auditLog = appendAuditLog(idx, emp, {
      action: 'create',
      fileId: folder.id,
      fileName: folder.name,
      folderId: folder.id,
      folderName: getFolderPathLabelServer(idx, folder.id),
      detail: parentId ? 'Menambahkan sub-folder baru' : 'Menambahkan folder baru',
    });
    writeIndex(idx);

    res.status(201).json({ folder, auditLog });
  });

  app.patch('/api/vault/folders/:folderId', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    if (emp.role !== 'admin') {
      res.status(403).json({ error: 'Hanya admin yang dapat mengedit folder.' });
      return;
    }
    const { folderId } = req.params;
    const idx = readIndex();
    const target = idx.folders.find((f) => f.id === folderId);
    if (!target) {
      res.status(404).json({ error: 'Folder tidak ditemukan.' });
      return;
    }

    if (req.body?.name !== undefined) {
      const nextName = typeof req.body.name === 'string' ? req.body.name.trim() : '';
      if (nextName.length < 1 || nextName.length > 80) {
        res.status(400).json({ error: 'Nama folder wajib diisi (1–80 karakter).' });
        return;
      }
      target.name = nextName;
    }

    if (req.body?.department !== undefined) {
      const nextDept = typeof req.body.department === 'string' ? req.body.department.trim() : '';
      if (nextDept.length < 2 || nextDept.length > 64) {
        res.status(400).json({ error: 'Nama kategori wajib diisi (2–64 karakter).' });
        return;
      }
      target.department = nextDept;
    }

    if (req.body?.description !== undefined) {
      const nextDesc = typeof req.body.description === 'string' ? req.body.description.trim() : '';
      target.description = nextDesc.slice(0, 240);
    }

    if (req.body?.parentId !== undefined) {
      const nextParentId = typeof req.body.parentId === 'string' ? req.body.parentId.trim() : '';
      if (nextParentId !== '') {
        if (nextParentId === folderId || !idx.folders.some((f) => f.id === nextParentId)) {
          res.status(400).json({ error: 'Folder induk tidak valid atau tidak ditemukan.' });
          return;
        }
        // Prevent circular parentage
        const folderById = new Map(idx.folders.map((f) => [f.id, f]));
        let cursor: string | undefined = nextParentId;
        const visited = new Set<string>();
        while (cursor) {
          if (cursor === folderId) {
            res.status(400).json({ error: 'Folder induk tidak boleh merupakan sub-folder dari folder ini sendiri.' });
            return;
          }
          if (visited.has(cursor)) break;
          visited.add(cursor);
          cursor = folderById.get(cursor)?.parentId || '';
        }
      }
      target.parentId = nextParentId;
    }

    target.updatedAt = new Date().toISOString();
    const auditLog = appendAuditLog(idx, emp, {
      action: 'update',
      fileId: target.id,
      fileName: target.name,
      folderId: target.id,
      folderName: getFolderPathLabelServer(idx, target.id),
      detail: 'Merubah detail / lokasi folder',
    });
    writeIndex(idx);
    res.json({ folder: target, auditLog });
  });

  app.delete('/api/vault/folders/:folderId', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const { folderId } = req.params;
    const idx = readIndex();
    const target = idx.folders.find((f) => f.id === folderId);
    if (!target) {
      res.status(404).json({ error: 'Folder tidak ditemukan.' });
      return;
    }
    if (folderId === ARCHIVE_ROOT_FOLDER_ID) {
      res.status(400).json({ error: 'Folder wadah arsip utama tidak dapat dihapus.' });
      return;
    }
    if (emp.role !== 'admin') {
      res.status(403).json({ error: 'Hanya admin yang dapat menghapus folder.' });
      return;
    }
    const hasSubFolders = idx.folders.some((f) => f.parentId === folderId);
    if (hasSubFolders) {
      res.status(409).json({ error: 'Folder masih memiliki sub-folder. Hapus atau pindahkan sub-folder terlebih dahulu.' });
      return;
    }
    const hasFiles = idx.files.some((f) => f.folderId === folderId);
    if (hasFiles) {
      res.status(409).json({ error: 'Folder masih berisi berkas. Pindahkan atau hapus berkas terlebih dahulu.' });
      return;
    }

    idx.folders = idx.folders.filter((f) => f.id !== folderId);
    writeIndex(idx);
    res.json({ deleted: true, folderId });
  });

  app.post('/api/vault/files/upload', requireEmployee, upload.single('file'), (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const uploaded = req.file;
    if (!uploaded) {
      res.status(400).json({ error: 'Berkas wajib dilampirkan.' });
      return;
    }

    const idx = readIndex();
    const folderId = typeof req.body?.folderId === 'string' ? req.body.folderId.trim() : '';
    const folder = idx.folders.find((f) => f.id === folderId);
    if (!folder) {
      fs.unlink(uploaded.path, () => {});
      res.status(400).json({ error: 'Folder tujuan tidak ditemukan. Buat atau pilih folder terlebih dahulu.' });
      return;
    }

    const displayName =
      typeof req.body?.name === 'string' && req.body.name.trim().length > 0
        ? req.body.name.trim().slice(0, 140)
        : uploaded.originalname.slice(0, 140);
    const department =
      typeof req.body?.department === 'string' && req.body.department.trim().length >= 2
        ? req.body.department.trim().slice(0, 64)
        : folder.department;
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 300) : '';
    const rawMasterEmployeeId =
      typeof req.body?.masterEmployeeId === 'string' ? req.body.masterEmployeeId.trim() : '';
    const masterEmployeeId =
      rawMasterEmployeeId && /^[a-zA-Z0-9_-]{1,128}$/.test(rawMasterEmployeeId)
        ? rawMasterEmployeeId
        : '';
    const clientFileId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.id)
        ? req.body.id
        : makeId('fil');

    const now = new Date().toISOString();
    const record: FileRecord = {
      id: clientFileId,
      name: displayName,
      originalName: uploaded.originalname.slice(0, 180),
      mimeType: (uploaded.mimetype || 'application/octet-stream').slice(0, 120),
      sizeBytes: uploaded.size,
      folderId: folder.id,
      department,
      description,
      ...(masterEmployeeId ? { masterEmployeeId } : {}),
      storageName: uploaded.filename,
      uploadedByUid: emp.uid,
      uploadedByName: emp.fullName,
      uploadedByEmail: emp.email,
      downloadCount: 0,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };

    idx.files.unshift(record);
    const auditLog = appendAuditLog(idx, emp, {
      action: 'create',
      fileId: record.id,
      fileName: record.name,
      folderId: folder.id,
      detail: `Menambahkan berkas (${record.originalName})`,
    });
    writeIndex(idx);

    res.status(201).json({ file: { ...record, fileAvailableOnDisk: true }, auditLog });
  });

  app.patch('/api/vault/files/:fileId', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const { fileId } = req.params;
    const idx = readIndex();
    const target = idx.files.find((f) => f.id === fileId);
    if (!target) {
      res.status(404).json({ error: 'Berkas tidak ditemukan.' });
      return;
    }
    if (emp.role !== 'admin') {
      res.status(403).json({ error: 'Hanya admin yang dapat mengedit berkas.' });
      return;
    }

    if (typeof req.body?.name === 'string' && req.body.name.trim().length > 0) {
      target.name = req.body.name.trim().slice(0, 140);
    }
    if (typeof req.body?.description === 'string') {
      target.description = req.body.description.trim().slice(0, 300);
    }
    if (typeof req.body?.department === 'string' && req.body.department.trim().length >= 2) {
      target.department = req.body.department.trim().slice(0, 64);
    }
    if (typeof req.body?.folderId === 'string') {
      const nextFolder = idx.folders.find((f) => f.id === req.body.folderId);
      if (nextFolder) {
        target.folderId = nextFolder.id;
      }
    }
    if (req.body && 'masterEmployeeId' in req.body && typeof req.body.masterEmployeeId === 'string') {
      const nextEmpId = req.body.masterEmployeeId.trim();
      if (nextEmpId === '') {
        delete target.masterEmployeeId;
      } else if (/^[a-zA-Z0-9_-]{1,128}$/.test(nextEmpId)) {
        target.masterEmployeeId = nextEmpId;
      }
    }
    if (req.body?.status === 'archived' && isSpkRkkRecord(target, idx.folders)) {
      res.status(400).json({
        error: 'Berkas SPK RKK tidak boleh diarsipkan dan harus selalu aktif agar dapat diunduh.',
      });
      return;
    }
    if (req.body?.status === 'active' || req.body?.status === 'archived') {
      target.status = isSpkRkkRecord(target, idx.folders) ? 'active' : req.body.status;
    }
    target.updatedAt = new Date().toISOString();

    const auditLog = appendAuditLog(idx, emp, {
      action: 'update',
      fileId: target.id,
      fileName: target.name,
      folderId: target.folderId,
      detail: 'Merubah detail / lokasi / status berkas',
    });
    writeIndex(idx);
    res.json({ file: withDiskAvailability([target])[0], auditLog });
  });

  app.post(
    '/api/vault/files/:fileId/replace',
    requireEmployee,
    upload.single('file'),
    (req: AuthenticatedRequest, res) => {
      const emp = req.employee!;
      const { fileId } = req.params;
      const uploaded = req.file;
      if (!uploaded) {
        res.status(400).json({ error: 'Berkas fisik wajib dilampirkan.' });
        return;
      }

      const idx = readIndex();
      const target = idx.files.find((f) => f.id === fileId);
      if (!target) {
        fs.unlink(uploaded.path, () => {});
        res.status(404).json({ error: 'Data berkas tidak ditemukan.' });
        return;
      }

      const oldSafeName = path.basename(target.storageName || '');
      const oldDiskPath = oldSafeName ? path.join(FILES_DIR, oldSafeName) : '';
      const oldExists = Boolean(oldDiskPath && fs.existsSync(oldDiskPath));

      if (emp.role !== 'admin' && oldExists) {
        fs.unlink(uploaded.path, () => {});
        res.status(403).json({ error: 'Hanya admin yang dapat mengganti berkas yang sudah ada.' });
        return;
      }

      if (oldExists && oldDiskPath !== uploaded.path) {
        fs.unlink(oldDiskPath, () => {});
      }

      target.originalName = uploaded.originalname.slice(0, 180);
      target.mimeType = (uploaded.mimetype || 'application/octet-stream').slice(0, 120);
      target.sizeBytes = uploaded.size;
      target.storageName = uploaded.filename;
      target.status = 'active';
      target.updatedAt = new Date().toISOString();

      const auditLog = appendAuditLog(idx, emp, {
        action: 'update',
        fileId: target.id,
        fileName: target.name,
        folderId: target.folderId,
        detail: `Mengunggah ulang / mengganti lampiran file (${target.originalName})`,
      });
      writeIndex(idx);
      res.json({ file: { ...target, fileAvailableOnDisk: true }, auditLog });
    }
  );

  app.delete('/api/vault/files/:fileId', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const { fileId } = req.params;
    const idx = readIndex();
    const target = idx.files.find((f) => f.id === fileId);
    if (!target) {
      res.status(404).json({ error: 'Berkas tidak ditemukan.' });
      return;
    }
    if (emp.role !== 'admin') {
      res.status(403).json({ error: 'Hanya admin yang dapat menghapus berkas.' });
      return;
    }

    const diskPath = path.join(FILES_DIR, path.basename(target.storageName));
    if (fs.existsSync(diskPath)) {
      fs.unlinkSync(diskPath);
    }

    idx.files = idx.files.filter((f) => f.id !== fileId);
    idx.deletedFileIds = Array.from(new Set([...(idx.deletedFileIds || []), fileId]));
    const auditLog = appendAuditLog(idx, emp, {
      action: 'delete',
      fileId: target.id,
      fileName: target.name,
      folderId: target.folderId,
      detail: 'Menghapus berkas permanen',
    });
    writeIndex(idx);
    res.json({ deleted: true, fileId, deletedFileIds: idx.deletedFileIds, auditLog });
  });

  app.delete('/api/vault/folders/:folderId/files', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const { folderId } = req.params;
    const includeSubfolders = req.query.includeSubfolders !== 'false';
    const idx = readIndex();
    const folder = idx.folders.find((f) => f.id === folderId);
    if (!folder) {
      res.status(404).json({ error: 'Folder tidak ditemukan.' });
      return;
    }
    if (emp.role !== 'admin') {
      res.status(403).json({ error: 'Hanya admin yang dapat menghapus seluruh berkas folder.' });
      return;
    }

    const targetFolderIds = includeSubfolders
      ? collectDescendantFolderIds(folderId, idx.folders)
      : new Set<string>([folderId]);
    const toDelete = idx.files.filter((f) => targetFolderIds.has(f.folderId));
    const deletedIds = toDelete.map((f) => f.id);

    for (const file of toDelete) {
      const safeName = path.basename(file.storageName || '');
      if (safeName) {
        const diskPath = path.join(FILES_DIR, safeName);
        if (fs.existsSync(diskPath)) {
          fs.unlinkSync(diskPath);
        }
      }
    }

    const deleteSet = new Set(deletedIds);
    idx.files = idx.files.filter((f) => !deleteSet.has(f.id));
    idx.deletedFileIds = Array.from(new Set([...(idx.deletedFileIds || []), ...deletedIds]));
    const auditLog =
      deletedIds.length > 0
        ? appendAuditLog(idx, emp, {
            action: 'delete',
            fileId: folder.id,
            fileName: `${deletedIds.length} berkas pada ${folder.name}`,
            folderId: folder.id,
            detail: `Menghapus massal ${deletedIds.length} berkas di folder`,
          })
        : undefined;
    writeIndex(idx);
    res.json({
      deletedCount: deletedIds.length,
      deletedIds,
      deletedFileIds: idx.deletedFileIds,
      auditLog,
    });
  });

  app.post(
    '/api/vault/archives/sync-schedules-attendance',
    requireEmployee,
    async (req: AuthenticatedRequest, res) => {
      try {
        const emp = req.employee!;
        const result = await syncMonthlyShiftAndAbsenceArchivesServer({
          forceRestore: true,
          triggeredByUid: emp.uid,
          triggeredByName: emp.fullName,
        });
        res.json(result);
      } catch (err) {
        console.error('Sync archive schedules & attendance error:', err);
        res.status(500).json({ error: 'Gagal menyinkronkan dokumen jadwal dan kehadiran ke arsip.' });
      }
    }
  );

  app.post('/api/vault/ack-deleted-files', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    if (emp.role !== 'admin') {
      res.status(403).json({ error: 'Hanya admin yang dapat menyinkronkan penghapusan berkas.' });
      return;
    }
    const rawIds: unknown[] = Array.isArray(req.body?.fileIds) ? req.body.fileIds : [];
    const ackSet = new Set(
      rawIds.filter(
        (id: unknown): id is string =>
          typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id)
      )
    );
    if (ackSet.size === 0) {
      const idx = readIndex();
      res.json({ deletedFileIds: idx.deletedFileIds || [] });
      return;
    }
    const idx = readIndex();
    idx.deletedFileIds = (idx.deletedFileIds || []).filter((id) => !ackSet.has(id));
    writeIndex(idx);
    res.json({ deletedFileIds: idx.deletedFileIds });
  });

  app.get('/api/vault/files/:fileId/download', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const { fileId } = req.params;
    const idx = readIndex();
    const target = idx.files.find((f) => f.id === fileId);
    if (!target) {
      res.status(404).json({ error: 'Berkas tidak ditemukan.' });
      return;
    }
    if (target.status !== 'active') {
      if (isSpkRkkRecord(target, idx.folders)) {
        target.status = 'active';
        target.updatedAt = new Date().toISOString();
        writeIndex(idx);
      } else if (emp.role !== 'admin') {
        res.status(403).json({ error: 'Berkas telah diarsipkan dan tidak tersedia untuk diunduh.' });
        return;
      }
    }

    const safeFileName = path.basename(target.storageName);
    const baseFilesDir = path.resolve(FILES_DIR);
    const diskPath = path.resolve(baseFilesDir, safeFileName);
    if (!diskPath.startsWith(baseFilesDir + path.sep) || !fs.existsSync(diskPath)) {
      res.status(404).json({
        error:
          'File fisik PDF belum tersedia di penyimpanan server (status aktif, tidak diarsipkan). Silakan unggah ulang file PDF pada berkas ini agar dapat diunduh.',
      });
      return;
    }

    target.downloadCount += 1;
    target.updatedAt = new Date().toISOString();

    appendAuditLog(idx, emp, {
      action: 'download',
      fileId: target.id,
      fileName: target.name,
      folderId: target.folderId,
      detail: `Mengunduh berkas (${target.originalName})`,
    });
    writeIndex(idx);

    const downloadFilename = target.originalName.replace(/[\r\n"]/g, '_');
    res.setHeader('Content-Type', target.mimeType || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${downloadFilename}"; filename*=UTF-8''${encodeURIComponent(downloadFilename)}`
    );
    res.sendFile(diskPath);
  });

  function argbToHexColor(argb?: string): string | undefined {
    if (!argb || typeof argb !== 'string') return undefined;
    const clean = argb.trim().replace(/^#/, '');
    if (clean.length === 8) {
      if (clean.slice(0, 2).toUpperCase() === '00') return undefined;
      return `#${clean.slice(2).toUpperCase()}`;
    }
    if (clean.length === 6) {
      return `#${clean.toUpperCase()}`;
    }
    return undefined;
  }

  function excelCellValueToString(val: ExcelJS.CellValue): string {
    if (val === null || val === undefined) return '';
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      return String(val);
    }
    if (val instanceof Date) {
      try {
        return new Intl.DateTimeFormat('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(val);
      } catch {
        return val.toISOString().slice(0, 10);
      }
    }
    if (typeof val === 'object') {
      if ('richText' in val && Array.isArray(val.richText)) {
        return val.richText.map((part) => part.text || '').join('');
      }
      if ('result' in val && val.result !== undefined) {
        return excelCellValueToString(val.result as ExcelJS.CellValue);
      }
      if ('text' in val && typeof val.text === 'string') {
        return val.text;
      }
      if ('error' in val && typeof val.error === 'string') {
        return val.error;
      }
    }
    return '';
  }

  function parseExcelRangeCoords(
    rangeStr: string
  ): { top: number; left: number; bottom: number; right: number } | null {
    const match = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i.exec(rangeStr.trim());
    if (!match) return null;
    const colToNum = (letters: string) => {
      let n = 0;
      const up = letters.toUpperCase();
      for (let i = 0; i < up.length; i += 1) {
        n = n * 26 + (up.charCodeAt(i) - 64);
      }
      return n;
    };
    const left = colToNum(match[1]);
    const top = Number(match[2]);
    const right = colToNum(match[3]);
    const bottom = Number(match[4]);
    if (!left || !top || !right || !bottom) return null;
    return {
      top: Math.min(top, bottom),
      left: Math.min(left, right),
      bottom: Math.max(top, bottom),
      right: Math.max(left, right),
    };
  }

  app.get('/api/vault/files/:fileId/preview', requireEmployee, async (req: AuthenticatedRequest, res) => {
    try {
      const emp = req.employee!;
      const { fileId } = req.params;
      const idx = readIndex();
      const target = idx.files.find((f) => f.id === fileId);
      if (!target) {
        res.status(404).json({ error: 'Berkas tidak ditemukan.' });
        return;
      }
      if (target.status !== 'active' && emp.role !== 'admin' && !isSpkRkkRecord(target, idx.folders)) {
        res.status(403).json({ error: 'Berkas telah diarsipkan dan tidak tersedia untuk pratinjau.' });
        return;
      }

      const safeFileName = path.basename(target.storageName);
      const baseFilesDir = path.resolve(FILES_DIR);
      const diskPath = path.resolve(baseFilesDir, safeFileName);
      if (!diskPath.startsWith(baseFilesDir + path.sep) || !fs.existsSync(diskPath)) {
        res.status(404).json({ error: 'File fisik belum tersedia di penyimpanan server.' });
        return;
      }

      const lowerName = (target.originalName || target.name || '').toLowerCase();
      const lowerMime = (target.mimeType || '').toLowerCase();

      if (
        lowerName.endsWith('.xlsx') ||
        lowerMime.includes('spreadsheetml')
      ) {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile(diskPath);

        const sheets = workbook.worksheets.map((ws) => {
          const merges = Array.isArray(ws.model?.merges) ? ws.model.merges : [];
          const masterMergeMap = new Map<string, { colSpan: number; rowSpan: number }>();
          const coveredCellSet = new Set<string>();

          for (const mergeStr of merges) {
            const coords = parseExcelRangeCoords(mergeStr);
            if (!coords) continue;
            masterMergeMap.set(`${coords.top}:${coords.left}`, {
              colSpan: coords.right - coords.left + 1,
              rowSpan: coords.bottom - coords.top + 1,
            });
            for (let r = coords.top; r <= coords.bottom; r += 1) {
              for (let c = coords.left; c <= coords.right; c += 1) {
                if (r !== coords.top || c !== coords.left) {
                  coveredCellSet.add(`${r}:${c}`);
                }
              }
            }
          }

          const maxRows = Math.min(Math.max(ws.rowCount || 0, ws.actualRowCount || 0), 400);
          const maxCols = Math.min(Math.max(ws.columnCount || 0, ws.actualColumnCount || 0), 55);

          const rows: Array<{
            rowIndex: number;
            cells: Array<{
              colIndex: number;
              value: string;
              colSpan?: number;
              rowSpan?: number;
              bg?: string;
              fg?: string;
              bold?: boolean;
              italic?: boolean;
              align?: 'left' | 'center' | 'right';
            }>;
          }> = [];

          for (let r = 1; r <= maxRows; r += 1) {
            const wsRow = ws.getRow(r);
            const rowCells: Array<{
              colIndex: number;
              value: string;
              colSpan?: number;
              rowSpan?: number;
              bg?: string;
              fg?: string;
              bold?: boolean;
              italic?: boolean;
              align?: 'left' | 'center' | 'right';
            }> = [];

            for (let c = 1; c <= maxCols; c += 1) {
              const key = `${r}:${c}`;
              if (coveredCellSet.has(key)) continue;

              const cell = wsRow.getCell(c);
              const span = masterMergeMap.get(key);
              const rawFill = cell.fill;
              const bg =
                rawFill && rawFill.type === 'pattern'
                  ? argbToHexColor(rawFill.fgColor?.argb)
                  : undefined;
              const fg = argbToHexColor(cell.font?.color?.argb);
              const rawAlign = cell.alignment?.horizontal;
              const align =
                rawAlign === 'center' || rawAlign === 'right' || rawAlign === 'left'
                  ? rawAlign
                  : undefined;

              rowCells.push({
                colIndex: c,
                value: excelCellValueToString(cell.value),
                ...(span && span.colSpan > 1 ? { colSpan: span.colSpan } : {}),
                ...(span && span.rowSpan > 1 ? { rowSpan: span.rowSpan } : {}),
                ...(bg ? { bg } : {}),
                ...(fg ? { fg } : {}),
                ...(cell.font?.bold ? { bold: true } : {}),
                ...(cell.font?.italic ? { italic: true } : {}),
                ...(align ? { align } : {}),
              });
            }

            rows.push({ rowIndex: r, cells: rowCells });
          }

          const colWidths = Array.from({ length: maxCols }, (_, i) => {
            const rawW = ws.getColumn(i + 1).width;
            return typeof rawW === 'number' && Number.isFinite(rawW) ? Math.round(rawW * 10) / 10 : 0;
          });

          return {
            name: ws.name,
            totalRows: ws.rowCount || maxRows,
            totalCols: ws.columnCount || maxCols,
            colWidths,
            rows,
          };
        });

        res.json({
          kind: 'excel',
          fileId: target.id,
          fileName: target.name,
          originalName: target.originalName,
          mimeType: target.mimeType,
          sheets,
        });
        return;
      }

      if (lowerName.endsWith('.csv') || lowerMime.includes('text/csv')) {
        const rawText = fs.readFileSync(diskPath, 'utf-8').slice(0, 200000);
        const lines = rawText.split(/\r?\n/).slice(0, 400);
        const rows = lines.map((line, rIdx) => ({
          rowIndex: rIdx + 1,
          cells: line.split(',').slice(0, 50).map((val, cIdx) => ({
            colIndex: cIdx + 1,
            value: val.replace(/^"|"$/g, ''),
          })),
        }));
        res.json({
          kind: 'excel',
          fileId: target.id,
          fileName: target.name,
          originalName: target.originalName,
          mimeType: target.mimeType,
          sheets: [{ name: 'CSV', totalRows: rows.length, totalCols: rows[0]?.cells.length || 0, rows }],
        });
        return;
      }

      if (lowerName.endsWith('.pdf') || lowerMime.includes('pdf')) {
        res.json({
          kind: 'pdf',
          fileId: target.id,
          fileName: target.name,
          originalName: target.originalName,
          mimeType: target.mimeType,
        });
        return;
      }

      if (
        lowerMime.startsWith('image/') ||
        /\.(png|jpg|jpeg|webp|gif|svg)$/i.test(lowerName)
      ) {
        res.json({
          kind: 'image',
          fileId: target.id,
          fileName: target.name,
          originalName: target.originalName,
          mimeType: target.mimeType,
        });
        return;
      }

      if (
        lowerMime.startsWith('text/') ||
        /\.(txt|json|log|md)$/i.test(lowerName)
      ) {
        const text = fs.readFileSync(diskPath, 'utf-8').slice(0, 150000);
        res.json({
          kind: 'text',
          fileId: target.id,
          fileName: target.name,
          originalName: target.originalName,
          mimeType: target.mimeType,
          content: text,
        });
        return;
      }

      res.json({
        kind: 'unsupported',
        fileId: target.id,
        fileName: target.name,
        originalName: target.originalName,
        mimeType: target.mimeType,
      });
    } catch (err) {
      console.error('File preview error:', err);
      res.status(500).json({ error: 'Gagal memuat pratinjau dokumen.' });
    }
  });

  app.get('/api/vault/files/:fileId/preview-raw', requireEmployee, (req: AuthenticatedRequest, res) => {
    const emp = req.employee!;
    const { fileId } = req.params;
    const idx = readIndex();
    const target = idx.files.find((f) => f.id === fileId);
    if (!target) {
      res.status(404).json({ error: 'Berkas tidak ditemukan.' });
      return;
    }
    if (target.status !== 'active' && emp.role !== 'admin' && !isSpkRkkRecord(target, idx.folders)) {
      res.status(403).json({ error: 'Berkas telah diarsipkan.' });
      return;
    }
    const safeFileName = path.basename(target.storageName);
    const baseFilesDir = path.resolve(FILES_DIR);
    const diskPath = path.resolve(baseFilesDir, safeFileName);
    if (!diskPath.startsWith(baseFilesDir + path.sep) || !fs.existsSync(diskPath)) {
      res.status(404).json({ error: 'File fisik tidak ditemukan.' });
      return;
    }
    const safeOriginal = target.originalName.replace(/[\r\n"]/g, '_');
    res.setHeader('Content-Type', target.mimeType || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${safeOriginal}"`);
    res.sendFile(diskPath);
  });

  // Error handler for Multer file size / API errors
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const message = err instanceof Error ? err.message : 'Terjadi kesalahan server.';
      res.status(400).json({ error: message });
      return;
    }
    next(err);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Ensure initial backup snapshot and monthly Shift & Attendance archive files are synchronized on startup
  readIndex();
  await syncMonthlyShiftAndAbsenceArchivesServer();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ArsipPegawai server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
