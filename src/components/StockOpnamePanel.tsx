import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Copy,
  Download,
  Eye,
  FileImage,
  FileSpreadsheet,
  FileText,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Move,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { StockOpnamePreviewModal } from './StockOpnamePreviewModal';
import {
  STOCK_OPNAME_LAYOUT_TEMPLATES,
  applyStockOpnameLayoutTemplate,
  getRecommendedStockOpnameTemplateId,
  type StockOpnameLayoutTemplateId,
} from '../lib/stockOpnameTemplates';
import {
  STOCK_OPNAME_CANVAS_WIDTH,
  STOCK_OPNAME_COLOR_PRESETS,
  STOCK_OPNAME_QUARTERS,
  computeDefaultStockOpnamePositions,
  computeStockOpnameRecap,
  estimateStockOpnameUnitHeight,
  getStockOpnameQuarterLabel,
  inferStockOpnameQuarterAndYear,
  resolveStockOpnameColors,
  type StockOpnameBoxPos,
  type StockOpnameColorConfig,
  type StockOpnameMember,
  type StockOpnamePlanItem,
  type StockOpnameQuarter,
  type StockOpnameRoleType,
  type StockOpnameSubGroup,
  type StockOpnameTemplateKey,
  type StockOpnameUnit,
} from '../types/vault';
import {
  createStockOpnamePlan,
  downloadStockOpnameExcel,
  downloadStockOpnamePdf,
  downloadStockOpnameQuarterlyExcel,
  updateStockOpnamePlan,
} from '../lib/vaultApi';
import {
  downloadAllStockOpnameJpg,
  downloadStockOpnameBaganJpg,
  downloadStockOpnameRecapPersonJpg,
  downloadStockOpnameRecapUnitJpg,
} from '../lib/stockOpnameJpg';

interface StockOpnamePanelProps {
  plans: StockOpnamePlanItem[];
  isAdmin: boolean;
  masterEmployeeNames: string[];
  onCreatePlan: (
    payload: Parameters<typeof createStockOpnamePlan>[0]
  ) => Promise<StockOpnamePlanItem | null>;
  onUpdatePlan: (
    planId: string,
    payload: Parameters<typeof updateStockOpnamePlan>[1]
  ) => Promise<void>;
  onDeletePlan: (plan: StockOpnamePlanItem) => Promise<void>;
  onSeedDefaultPlan: (replace?: boolean) => Promise<void>;
}

type InnerTab = 'form' | 'board' | 'recap';
type RecapScope = 'active' | 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'all';
type RecapSubView = 'person' | 'unit';
type RecapRoleFilter = 'ALL' | 'MULTI' | StockOpnameRoleType;

const QUARTER_MONTH_SUGGESTIONS: Record<StockOpnameQuarter, string[]> = {
  Q1: ['JANUARI', 'FEBRUARI', 'MARET'],
  Q2: ['APRIL', 'MEI', 'JUNI'],
  Q3: ['JULI', 'AGUSTUS', 'SEPTEMBER'],
  Q4: ['OKTOBER', 'NOVEMBER', 'DESEMBER'],
};

const COLOR_FIELD_GROUPS: Array<{
  title: string;
  fields: Array<{ key: keyof StockOpnameColorConfig; label: string }>;
}> = [
  {
    title: 'Header & Banner Judul',
    fields: [
      { key: 'headerBg', label: 'Latar Header' },
      { key: 'headerBorder', label: 'Garis Header' },
      { key: 'headerText', label: 'Teks Judul' },
    ],
  },
  {
    title: 'Kotak Ka. Instalasi',
    fields: [
      { key: 'headBg', label: 'Header Pimpinan' },
      { key: 'headSubBg', label: 'Latar Nama Pimpinan' },
      { key: 'headText', label: 'Teks Pimpinan' },
    ],
  },
  {
    title: 'Kartu Unit & Bar Pelaksana',
    fields: [
      { key: 'unitTitleBg', label: 'Header Unit' },
      { key: 'unitTitleText', label: 'Teks Header Unit' },
      { key: 'pjBg', label: 'Latar Bar PJ' },
      { key: 'pelaksanaHeaderBg', label: 'Bar Pelaksana SO' },
      { key: 'pelaksanaHeaderText', label: 'Teks Bar Pelaksana' },
    ],
  },
  {
    title: 'Daftar Anggota, Orientasi & NOTE',
    fields: [
      { key: 'pelaksanaBodyBg', label: 'Latar Daftar Pelaksana' },
      { key: 'orientasiBodyBg', label: 'Latar Orientasi' },
      { key: 'orientasiTitleText', label: 'Teks Judul Orientasi' },
      { key: 'cardBorder', label: 'Garis Tepi Kartu' },
      { key: 'noteBg', label: 'Latar Kotak NOTE' },
      { key: 'noteBorder', label: 'Garis Kotak NOTE' },
      { key: 'noteText', label: 'Teks Kotak NOTE' },
    ],
  },
];

function makeLocalId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  return `${prefix}_${rand}`;
}

function cloneUnitsWithFreshIds(units: StockOpnameUnit[]): StockOpnameUnit[] {
  return units.map((u, idx) => ({
    ...u,
    id: makeLocalId('sou'),
    order: u.order || idx + 1,
    subGroups: (u.subGroups || []).map((sg) => ({
      id: makeLocalId('sosg'),
      title: sg.title || '',
      pelaksana: (sg.pelaksana || []).map((m) => ({
        id: makeLocalId('som'),
        name: m.name,
        ...(m.scheduleNote ? { scheduleNote: m.scheduleNote } : {}),
      })),
      orientasi: (sg.orientasi || []).map((m) => ({
        id: makeLocalId('som'),
        name: m.name,
        ...(m.scheduleNote ? { scheduleNote: m.scheduleNote } : {}),
      })),
    })),
  }));
}

function buildStandardPharmacyUnits(): StockOpnameUnit[] {
  const defs: Array<{
    title: string;
    col: 1 | 2 | 3 | 4 | 5;
    order: number;
    split?: string[];
  }> = [
    { title: 'PJ. Gudang Farmasi', col: 1, order: 1 },
    { title: 'PJ. Depo IRK', col: 2, order: 1 },
    { title: 'PJ. Depo Dahlia', col: 2, order: 2 },
    { title: 'PJ. Depo Edelweiss', col: 2, order: 3 },
    { title: 'PJ. IGD dan OK', col: 3, order: 1, split: ['IGD', 'OK'] },
    { title: 'PJ. Rawat Jalan', col: 4, order: 1 },
    { title: 'PJ. Ruang Aseptik', col: 4, order: 2 },
    { title: 'Seksi Akomodasi', col: 5, order: 1 },
  ];
  return defs.map((d) => ({
    id: makeLocalId('sou'),
    columnIndex: d.col,
    order: d.order,
    title: d.title,
    pjName: '',
    pelaksanaLabel: 'PELAKSANA SO',
    subGroups: (d.split || ['']).map((sgTitle) => ({
      id: makeLocalId('sosg'),
      title: sgTitle,
      pelaksana: [],
      orientasi: [],
    })),
  }));
}

function createEmptySingleUnit(order: number): StockOpnameUnit {
  return {
    id: makeLocalId('sou'),
    columnIndex: 1,
    order,
    title: '',
    pjName: '',
    pelaksanaLabel: 'PELAKSANA SO',
    subGroups: [
      {
        id: makeLocalId('sosg'),
        title: '',
        pelaksana: [],
        orientasi: [],
      },
    ],
  };
}

function getDefaultPeriodLabel(quarter: StockOpnameQuarter, year: number): string {
  const qMeta = STOCK_OPNAME_QUARTERS.find((q) => q.id === quarter);
  return `${qMeta?.defaultPeriodExample || 'MARET'} ${year}`;
}

function renderTemplateSchematicSvg(templateId: StockOpnameLayoutTemplateId): React.ReactNode {
  return (
    <svg viewBox="0 0 180 100" className="w-full h-24 text-slate-400" aria-hidden="true">
      <rect
        x="8"
        y="4"
        width="164"
        height="11"
        rx="1.5"
        className="fill-white dark:fill-slate-950 stroke-slate-300 dark:stroke-slate-700"
        strokeWidth="1"
      />
      <rect
        x="66"
        y="18"
        width="48"
        height="9"
        rx="1.5"
        className="fill-slate-200 dark:fill-slate-700 stroke-slate-300 dark:stroke-slate-600"
        strokeWidth="0.8"
      />

      {templateId === 'modern-3-paired' && (
        <>
          <rect x="8" y="31" width="52" height="44" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
          <rect x="8" y="31" width="52" height="7" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="8" y="79" width="52" height="16" rx="2" className="fill-white dark:fill-slate-950 stroke-slate-700 dark:stroke-slate-500" strokeWidth="1" />
          <rect x="64" y="31" width="52" height="36" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
          <rect x="64" y="31" width="52" height="7" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="64" y="71" width="52" height="24" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
          <rect x="64" y="71" width="52" height="6" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="120" y="31" width="52" height="34" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
          <rect x="120" y="31" width="52" height="7" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="120" y="69" width="24" height="26" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
          <rect x="120" y="69" width="24" height="6" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="148" y="69" width="24" height="26" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
          <rect x="148" y="69" width="24" height="6" rx="1" className="fill-sky-200 dark:fill-sky-900" />
        </>
      )}

      {templateId === 'balanced-3' && (
        <>
          <rect x="8" y="31" width="52" height="62" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
          <rect x="8" y="31" width="52" height="7" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="64" y="31" width="52" height="36" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
          <rect x="64" y="31" width="52" height="7" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="64" y="71" width="52" height="22" rx="2" className="fill-white dark:fill-slate-950 stroke-slate-700 dark:stroke-slate-500" strokeWidth="1" />
          <rect x="120" y="31" width="52" height="30" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
          <rect x="120" y="31" width="52" height="7" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="120" y="65" width="52" height="28" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
          <rect x="120" y="65" width="52" height="7" rx="1" className="fill-sky-200 dark:fill-sky-900" />
        </>
      )}

      {templateId === 'symmetric-4' && (
        <>
          {[8, 50, 92, 134].map((cx, i) => (
            <g key={cx}>
              <rect
                x={cx}
                y="31"
                width="38"
                height={i === 0 ? 58 : i === 1 ? 34 : i === 2 ? 32 : 28}
                rx="2"
                className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700"
                strokeWidth="0.9"
              />
              <rect x={cx} y="31" width="38" height="6.5" rx="1" className="fill-sky-200 dark:fill-sky-900" />
              {i === 1 && (
                <>
                  <rect x={cx} y="69" width="38" height="22" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
                  <rect x={cx} y="69" width="38" height="6" rx="1" className="fill-sky-200 dark:fill-sky-900" />
                </>
              )}
              {i === 2 && (
                <rect x={cx} y="67" width="38" height="24" rx="2" className="fill-white dark:fill-slate-950 stroke-slate-700 dark:stroke-slate-500" strokeWidth="1" />
              )}
              {i === 3 && (
                <>
                  <rect x={cx} y="63" width="38" height="28" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
                  <rect x={cx} y="63" width="38" height="6" rx="1" className="fill-sky-200 dark:fill-sky-900" />
                </>
              )}
            </g>
          ))}
        </>
      )}

      {templateId === 'classic-5' && (
        <>
          <rect x="8" y="31" width="29" height="62" rx="1.5" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.8" />
          <rect x="8" y="31" width="29" height="6" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="41" y="31" width="28" height="26" rx="1.5" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.8" />
          <rect x="41" y="31" width="28" height="6" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="41" y="61" width="28" height="32" rx="1.5" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.8" />
          <rect x="41" y="61" width="28" height="6" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="73" y="31" width="34" height="38" rx="1.5" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.8" />
          <rect x="73" y="31" width="34" height="6" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="73" y="73" width="34" height="20" rx="1.5" className="fill-white dark:fill-slate-950 stroke-slate-700 dark:stroke-slate-500" strokeWidth="1" />
          <rect x="111" y="31" width="28" height="30" rx="1.5" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.8" />
          <rect x="111" y="31" width="28" height="6" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="111" y="65" width="28" height="28" rx="1.5" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.8" />
          <rect x="111" y="65" width="28" height="6" rx="1" className="fill-sky-200 dark:fill-sky-900" />
          <rect x="143" y="31" width="29" height="62" rx="1.5" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.8" />
          <rect x="143" y="31" width="29" height="6" rx="1" className="fill-sky-200 dark:fill-sky-900" />
        </>
      )}

      {templateId === 'grid-rows' && (
        <>
          {[8, 64, 120].map((cx) => (
            <g key={`r1-${cx}`}>
              <rect x={cx} y="31" width="52" height="28" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
              <rect x={cx} y="31" width="52" height="6.5" rx="1" className="fill-sky-200 dark:fill-sky-900" />
            </g>
          ))}
          {[8, 64].map((cx) => (
            <g key={`r2-${cx}`}>
              <rect x={cx} y="65" width="52" height="28" rx="2" className="fill-amber-50/90 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="0.9" />
              <rect x={cx} y="65" width="52" height="6.5" rx="1" className="fill-sky-200 dark:fill-sky-900" />
            </g>
          ))}
          <rect x="120" y="65" width="52" height="28" rx="2" className="fill-white dark:fill-slate-950 stroke-slate-700 dark:stroke-slate-500" strokeWidth="1" />
        </>
      )}
    </svg>
  );
}

export const StockOpnamePanel: React.FC<StockOpnamePanelProps> = ({
  plans,
  isAdmin,
  masterEmployeeNames,
  onCreatePlan,
  onUpdatePlan,
  onDeletePlan,
  onSeedDefaultPlan,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [innerTab, setInnerTab] = useState<InnerTab>(isAdmin ? 'form' : 'board');
  const [boardSearch, setBoardSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [downloadingQuarterExcel, setDownloadingQuarterExcel] = useState(false);
  const [downloadingJpg, setDownloadingJpg] = useState(false);
  const [showJpgMenu, setShowJpgMenu] = useState(false);
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [showDownloadPreview, setShowDownloadPreview] = useState(false);
  const [previewInitialFormat, setPreviewInitialFormat] = useState<'pdf' | 'excel' | 'jpg'>('pdf');
  const [panelError, setPanelError] = useState<string | null>(null);
  const jpgMenuRef = useRef<HTMLDivElement | null>(null);
  const colorMenuRef = useRef<HTMLDivElement | null>(null);

  // Recap controls (quarter + year)
  const currentYear = new Date().getFullYear();
  const [recapScope, setRecapScope] = useState<RecapScope>('active');
  const [recapYear, setRecapYear] = useState<'ALL' | number>('ALL');
  const [recapSubView, setRecapSubView] = useState<RecapSubView>('person');
  const [recapSearch, setRecapSearch] = useState('');
  const [recapRoleFilter, setRecapRoleFilter] = useState<RecapRoleFilter>('ALL');

  // Structured Form Isian state
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [formTargetPlanId, setFormTargetPlanId] = useState<string>('');
  const [formTitle, setFormTitle] = useState('STOCK OPNAME');
  const [formQuarter, setFormQuarter] = useState<StockOpnameQuarter>('Q1');
  const [formYear, setFormYear] = useState<number>(currentYear);
  const [formPeriodLabel, setFormPeriodLabel] = useState<string>(
    getDefaultPeriodLabel('Q1', currentYear)
  );
  const [formHeadRoleLabel, setFormHeadRoleLabel] = useState('Ka. Instalasi Farmasi');
  const [formHeadName, setFormHeadName] = useState('Gina Dwi Lukasa');
  const [formFooterLabel, setFormFooterLabel] = useState(`Farmasi ${currentYear}`);
  const [formTemplateId, setFormTemplateId] = useState<'AUTO' | StockOpnameLayoutTemplateId>(
    'AUTO'
  );
  const [formColorConfig, setFormColorConfig] = useState<StockOpnameColorConfig>(() =>
    resolveStockOpnameColors(null)
  );
  const [formUnits, setFormUnits] = useState<StockOpnameUnit[]>(() =>
    buildStandardPharmacyUnits()
  );
  const [formNotesTitle, setFormNotesTitle] = useState('NOTE :');
  const [formNotesText, setFormNotesText] = useState(
    'Pelaksanaan Stok Opname: ...\nPeriksa Troly Emergency: ...\nEntry: ...\nBatas Permintaan Barang ke Gudang: ...'
  );
  const [formDraftPelaksana, setFormDraftPelaksana] = useState<Record<string, string>>({});
  const [formBulkMode, setFormBulkMode] = useState<Record<string, boolean>>({});
  const [formBulkText, setFormBulkText] = useState<Record<string, string>>({});
  const [formDraftOrientasi, setFormDraftOrientasi] = useState<
    Record<string, { name: string; note: string }>
  >({});

  // Layout template recommendation modal
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] =
    useState<StockOpnameLayoutTemplateId>('modern-3-paired');

  // Header & Notes modal
  const [showMetaModal, setShowMetaModal] = useState(false);
  const [metaTitle, setMetaTitle] = useState('');
  const [metaPeriodLabel, setMetaPeriodLabel] = useState('');
  const [metaQuarter, setMetaQuarter] = useState<StockOpnameQuarter>('Q1');
  const [metaYear, setMetaYear] = useState<number>(currentYear);
  const [metaFooterLabel, setMetaFooterLabel] = useState('');
  const [metaHeadRoleLabel, setMetaHeadRoleLabel] = useState('');
  const [metaHeadName, setMetaHeadName] = useState('');
  const [metaNotesTitle, setMetaNotesTitle] = useState('NOTE :');
  const [metaNotesColumnIndex, setMetaNotesColumnIndex] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [metaNotesText, setMetaNotesText] = useState('');

  // Unit Add / Edit modal
  const [unitModalMode, setUnitModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingUnitId, setEditingUnitId] = useState<string>('');
  const [unitTitle, setUnitTitle] = useState('');
  const [unitPjName, setUnitPjName] = useState('');
  const [unitPelaksanaLabel, setUnitPelaksanaLabel] = useState('PELAKSANA SO');
  const [unitColumnIndex, setUnitColumnIndex] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [unitAccentColor, setUnitAccentColor] = useState<string>('');
  const [unitSubGroupTitles, setUnitSubGroupTitles] = useState<string[]>(['']);

  // Inline Member Add / Edit states
  const [addingTarget, setAddingTarget] = useState<{
    unitId: string;
    subGroupId: string;
    bucket: 'pelaksana' | 'orientasi';
  } | null>(null);
  const [addingName, setAddingName] = useState('');
  const [addingNote, setAddingNote] = useState('');

  const [editingMember, setEditingMember] = useState<{
    unitId: string;
    subGroupId: string;
    bucket: 'pelaksana' | 'orientasi';
    memberId: string;
    name: string;
    scheduleNote: string;
  } | null>(null);

  const [confirmDeletePlan, setConfirmDeletePlan] = useState(false);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const [topBoxKey, setTopBoxKey] = useState<string>('');
  const [dragState, setDragState] = useState<{
    mode: 'move' | 'resize';
    targetKind: 'head' | 'notes' | 'unit';
    unitId?: string;
    boxKey: string;
    startClientX: number;
    startClientY: number;
    orig: Required<StockOpnameBoxPos>;
    preview: Required<StockOpnameBoxPos>;
    scaleX: number;
    moved: boolean;
  } | null>(null);
  const dragStateRef = useRef(dragState);
  dragStateRef.current = dragState;

  const activePlan = useMemo(() => {
    if (plans.length === 0) return null;
    if (selectedPlanId) {
      const found = plans.find((p) => p.id === selectedPlanId);
      if (found) return found;
    }
    return plans.find((p) => p.id === 'so_maret_2025') || plans[0];
  }, [plans, selectedPlanId]);

  const activeColors = useMemo(
    () => resolveStockOpnameColors(activePlan?.colorConfig),
    [activePlan?.colorConfig]
  );

  const activeQuarterMeta = useMemo(
    () =>
      activePlan
        ? inferStockOpnameQuarterAndYear(
            activePlan.periodLabel,
            activePlan.quarter,
            activePlan.year
          )
        : null,
    [activePlan]
  );

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>();
    for (const p of plans) {
      const qy = inferStockOpnameQuarterAndYear(p.periodLabel, p.quarter, p.year);
      yearSet.add(qy.year);
    }
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [plans]);

  const yearScopedPlans = useMemo(() => {
    if (recapYear === 'ALL') return plans;
    return plans.filter((p) => {
      const qy = inferStockOpnameQuarterAndYear(p.periodLabel, p.quarter, p.year);
      return qy.year === recapYear;
    });
  }, [plans, recapYear]);

  const quarterBuckets = useMemo(() => {
    return STOCK_OPNAME_QUARTERS.map((qMeta) => {
      const matching = yearScopedPlans.filter((p) => {
        const qy = inferStockOpnameQuarterAndYear(p.periodLabel, p.quarter, p.year);
        return qy.quarter === qMeta.id;
      });
      return {
        ...qMeta,
        plans: matching,
      };
    });
  }, [yearScopedPlans]);

  const recapPlans = useMemo(() => {
    if (recapScope === 'active') {
      return activePlan ? [activePlan] : [];
    }
    if (recapScope === 'all') {
      return yearScopedPlans;
    }
    return yearScopedPlans.filter((p) => {
      const qy = inferStockOpnameQuarterAndYear(p.periodLabel, p.quarter, p.year);
      return qy.quarter === recapScope;
    });
  }, [activePlan, recapScope, yearScopedPlans]);

  const recapSummary = useMemo(() => computeStockOpnameRecap(recapPlans), [recapPlans]);
  const activeBoardRecapSummary = useMemo(
    () => computeStockOpnameRecap(activePlan ? [activePlan] : []),
    [activePlan]
  );

  const recapScopeTitle = useMemo(() => {
    const yearSuffix = recapYear === 'ALL' ? '' : ` TAHUN ${recapYear}`;
    if (recapScope === 'active') {
      return activePlan ? `PERIODE ${activePlan.periodLabel}` : 'PERIODE AKTIF';
    }
    if (recapScope === 'all') {
      return `SEMUA TRIWULAN${yearSuffix}`;
    }
    return `${getStockOpnameQuarterLabel(recapScope).toUpperCase()}${yearSuffix}`;
  }, [activePlan, recapScope, recapYear]);

  const recommendedTemplateId = useMemo(
    () =>
      activePlan
        ? getRecommendedStockOpnameTemplateId(activePlan)
        : ('modern-3-paired' as StockOpnameLayoutTemplateId),
    [activePlan]
  );

  const filteredPersonRows = useMemo(() => {
    const q = recapSearch.trim().toLowerCase();
    return recapSummary.personRows.filter((row) => {
      if (q) {
        const hay = `${row.displayName} ${row.unitNames.join(' ')} ${row.roles.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (recapRoleFilter === 'MULTI') {
        return row.assignmentCount > 1;
      }
      if (recapRoleFilter !== 'ALL') {
        return row.roles.includes(recapRoleFilter);
      }
      return true;
    });
  }, [recapRoleFilter, recapSearch, recapSummary.personRows]);

  const filteredUnitRows = useMemo(() => {
    const q = recapSearch.trim().toLowerCase();
    if (!q) return recapSummary.unitRows;
    return recapSummary.unitRows.filter((row) => {
      const hay = `${row.unitTitle} ${row.pjName} ${row.pelaksanaNames.join(' ')} ${row.orientasiNames.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [recapSearch, recapSummary.unitRows]);

  const normalizedBoardSearch = boardSearch.trim().toLowerCase();

  const isNameMatch = (val?: string): boolean => {
    if (!normalizedBoardSearch) return false;
    return String(val || '').toLowerCase().includes(normalizedBoardSearch);
  };

  const defaultPositions = useMemo(
    () => (activePlan ? computeDefaultStockOpnamePositions(activePlan) : null),
    [activePlan]
  );

  const getResolvedBoxLayout = (
    targetKind: 'head' | 'notes' | 'unit',
    unit?: StockOpnameUnit
  ): Required<StockOpnameBoxPos> => {
    const boxKey = targetKind === 'unit' && unit ? `unit_${unit.id}` : targetKind;
    if (dragState && dragState.boxKey === boxKey) {
      return dragState.preview;
    }
    if (targetKind === 'head') {
      const fb = defaultPositions?.headPos || { x: 454, y: 10, width: 252 };
      return {
        x: activePlan?.headPos?.x ?? fb.x,
        y: activePlan?.headPos?.y ?? fb.y,
        width: activePlan?.headPos?.width ?? fb.width,
      };
    }
    if (targetKind === 'notes') {
      const fb = defaultPositions?.notesPos || { x: 460, y: 420, width: 256 };
      return {
        x: activePlan?.notesPos?.x ?? fb.x,
        y: activePlan?.notesPos?.y ?? fb.y,
        width: activePlan?.notesPos?.width ?? fb.width,
      };
    }
    const fb = (unit && defaultPositions?.unitPosById[unit.id]) || {
      x: 16,
      y: 86,
      width: 210,
    };
    return {
      x: typeof unit?.posX === 'number' ? unit.posX : fb.x,
      y: typeof unit?.posY === 'number' ? unit.posY : fb.y,
      width: typeof unit?.width === 'number' ? unit.width : fb.width,
    };
  };

  const startBoxInteraction = (
    e: React.PointerEvent<HTMLElement>,
    mode: 'move' | 'resize',
    targetKind: 'head' | 'notes' | 'unit',
    unit?: StockOpnameUnit
  ) => {
    if (!isAdmin || !activePlan || e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    if (
      mode === 'move' &&
      targetEl?.closest('button, input, textarea, select, a, form, [data-no-drag="true"]')
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const boxKey = targetKind === 'unit' && unit ? `unit_${unit.id}` : targetKind;
    const rect = boardRef.current?.getBoundingClientRect();
    const scaleX = rect && rect.width > 0 ? STOCK_OPNAME_CANVAS_WIDTH / rect.width : 1;
    const orig = getResolvedBoxLayout(targetKind, unit);
    setTopBoxKey(boxKey);
    setDragState({
      mode,
      targetKind,
      unitId: unit?.id,
      boxKey,
      startClientX: e.clientX,
      startClientY: e.clientY,
      orig,
      preview: orig,
      scaleX,
      moved: false,
    });
  };

  const isDraggingActive = Boolean(dragState);

  useEffect(() => {
    if (!isDraggingActive) return;

    const handlePointerMove = (ev: PointerEvent) => {
      const cur = dragStateRef.current;
      if (!cur) return;
      const dx = (ev.clientX - cur.startClientX) * cur.scaleX;
      const dy = ev.clientY - cur.startClientY;
      const moved = cur.moved || Math.abs(dx) > 2 || Math.abs(dy) > 2;

      if (cur.mode === 'move') {
        const nextX = Math.max(
          4,
          Math.min(STOCK_OPNAME_CANVAS_WIDTH - cur.orig.width - 4, Math.round(cur.orig.x + dx))
        );
        const nextY = Math.max(4, Math.round(cur.orig.y + dy));
        setDragState((prev) =>
          prev
            ? {
                ...prev,
                moved,
                preview: { ...prev.orig, x: nextX, y: nextY },
              }
            : null
        );
      } else {
        const minW = cur.targetKind === 'unit' ? 165 : 170;
        const maxW = Math.min(620, STOCK_OPNAME_CANVAS_WIDTH - cur.orig.x - 6);
        const nextW = Math.max(minW, Math.min(maxW, Math.round(cur.orig.width + dx)));
        setDragState((prev) =>
          prev
            ? {
                ...prev,
                moved,
                preview: { ...prev.orig, width: nextW },
              }
            : null
        );
      }
    };

    const handlePointerUp = () => {
      const finalDrag = dragStateRef.current;
      setDragState(null);
      if (!finalDrag || !finalDrag.moved || !activePlan) return;

      const { targetKind, unitId, preview } = finalDrag;
      if (targetKind === 'head') {
        void runMutation(() =>
          onUpdatePlan(activePlan.id, {
            headPos: {
              x: Math.round(preview.x),
              y: Math.round(preview.y),
              width: Math.round(preview.width),
            },
          })
        );
      } else if (targetKind === 'notes') {
        void runMutation(() =>
          onUpdatePlan(activePlan.id, {
            notesPos: {
              x: Math.round(preview.x),
              y: Math.round(preview.y),
              width: Math.round(preview.width),
            },
          })
        );
      } else if (targetKind === 'unit' && unitId) {
        const nextUnits = activePlan.units.map((u) =>
          u.id === unitId
            ? {
                ...u,
                posX: Math.round(preview.x),
                posY: Math.round(preview.y),
                width: Math.round(preview.width),
              }
            : u
        );
        void runMutation(() => onUpdatePlan(activePlan.id, { units: nextUnits }));
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isDraggingActive, activePlan]);

  const hasCustomLayout = useMemo(() => {
    if (!activePlan) return false;
    return (
      Boolean(activePlan.headPos) ||
      Boolean(activePlan.notesPos) ||
      activePlan.units.some((u) => typeof u.posX === 'number' && typeof u.posY === 'number')
    );
  }, [activePlan]);

  const handleResetBoardPositions = async () => {
    if (!activePlan) return;
    const resetUnits = activePlan.units.map(({ posX: _x, posY: _y, width: _w, ...rest }) => rest);
    await runMutation(() =>
      onUpdatePlan(activePlan.id, {
        headPos: null,
        notesPos: null,
        templateId: 'classic-5',
        units: resetUnits,
      })
    );
  };

  const boardMinHeight = useMemo(() => {
    if (!activePlan) return 760;
    const headBox = getResolvedBoxLayout('head');
    const notesBox = getResolvedBoxLayout('notes');
    let maxBottom = Math.max(
      760,
      headBox.y + 80,
      notesBox.y + Math.max(140, activePlan.notes.length * 26 + 70)
    );
    for (const u of activePlan.units) {
      const box = getResolvedBoxLayout('unit', u);
      const estH = estimateStockOpnameUnitHeight(u);
      maxBottom = Math.max(maxBottom, box.y + estH + 56);
    }
    return Math.ceil(maxBottom);
  }, [activePlan, defaultPositions, dragState]);

  const runMutation = async (fn: () => Promise<void>) => {
    setSaving(true);
    setPanelError(null);
    try {
      await fn();
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan Stock Opname.');
    } finally {
      setSaving(false);
    }
  };

  // --- Form Isian Builders ---
  const loadPlanIntoForm = (plan: StockOpnamePlanItem, mode: 'edit' | 'clone') => {
    const qy = inferStockOpnameQuarterAndYear(plan.periodLabel, plan.quarter, plan.year);
    setFormMode(mode === 'edit' ? 'edit' : 'create');
    setFormTargetPlanId(mode === 'edit' ? plan.id : '');
    setFormTitle(plan.title || 'STOCK OPNAME');
    setFormQuarter(qy.quarter);
    setFormYear(qy.year);
    setFormPeriodLabel(
      mode === 'edit' ? plan.periodLabel : getDefaultPeriodLabel(qy.quarter, qy.year)
    );
    setFormHeadRoleLabel(plan.headRoleLabel || 'Ka. Instalasi Farmasi');
    setFormHeadName(plan.headName || 'Gina Dwi Lukasa');
    setFormFooterLabel(plan.footerLabel || `Farmasi ${qy.year}`);
    setFormTemplateId(
      mode === 'edit' && plan.templateId ? plan.templateId : 'AUTO'
    );
    setFormColorConfig(resolveStockOpnameColors(plan.colorConfig));
    setFormUnits(
      mode === 'edit'
        ? JSON.parse(JSON.stringify(plan.units || []))
        : cloneUnitsWithFreshIds(plan.units || [])
    );
    setFormNotesTitle(plan.notesTitle || 'NOTE :');
    setFormNotesText((plan.notes || []).join('\n'));
    setFormDraftPelaksana({});
    setFormBulkMode({});
    setFormBulkText({});
    setFormDraftOrientasi({});
    setPanelError(null);
    setInnerTab('form');
  };

  const openNewFormForQuarter = (
    targetQuarter: StockOpnameQuarter = 'Q1',
    targetYear: number = currentYear,
    presetUnits: 'standard' | 'blank' = 'standard'
  ) => {
    setFormMode('create');
    setFormTargetPlanId('');
    setFormTitle('STOCK OPNAME');
    setFormQuarter(targetQuarter);
    setFormYear(targetYear);
    setFormPeriodLabel(getDefaultPeriodLabel(targetQuarter, targetYear));
    setFormHeadRoleLabel(activePlan?.headRoleLabel || 'Ka. Instalasi Farmasi');
    setFormHeadName(activePlan?.headName || 'Gina Dwi Lukasa');
    setFormFooterLabel(`Farmasi ${targetYear}`);
    setFormTemplateId('AUTO');
    setFormColorConfig(resolveStockOpnameColors(activePlan?.colorConfig || null));
    setFormUnits(
      presetUnits === 'standard'
        ? buildStandardPharmacyUnits()
        : [createEmptySingleUnit(1)]
    );
    setFormNotesTitle('NOTE :');
    setFormNotesText(
      'Pelaksanaan Stok Opname: ...\nPeriksa Troly Emergency: ...\nEntry: ...\nBatas Permintaan Barang ke Gudang: ...'
    );
    setFormDraftPelaksana({});
    setFormBulkMode({});
    setFormBulkText({});
    setFormDraftOrientasi({});
    setPanelError(null);
    setInnerTab('form');
  };

  const handleFormQuarterSelect = (q: StockOpnameQuarter) => {
    const prevDefault = getDefaultPeriodLabel(formQuarter, formYear);
    setFormQuarter(q);
    if (!formPeriodLabel.trim() || formPeriodLabel.trim().toUpperCase() === prevDefault.toUpperCase()) {
      setFormPeriodLabel(getDefaultPeriodLabel(q, formYear));
    }
  };

  const handleFormYearChange = (nextY: number) => {
    const safeYear = Math.max(2020, Math.min(2099, nextY || currentYear));
    const prevYearStr = String(formYear);
    setFormYear(safeYear);
    if (formPeriodLabel.includes(prevYearStr)) {
      setFormPeriodLabel(formPeriodLabel.replace(prevYearStr, String(safeYear)));
    }
    if (formFooterLabel.includes(prevYearStr)) {
      setFormFooterLabel(formFooterLabel.replace(prevYearStr, String(safeYear)));
    }
  };

  const handleFormAddUnit = () => {
    setFormUnits((prev) => [...prev, createEmptySingleUnit(prev.length + 1)]);
  };

  const handleFormRemoveUnit = (unitId: string) => {
    setFormUnits((prev) => prev.filter((u) => u.id !== unitId));
  };

  const handleFormMoveUnit = (idx: number, dir: 'up' | 'down') => {
    setFormUnits((prev) => {
      const target = dir === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy.map((u, i) => ({ ...u, order: i + 1 }));
    });
  };

  const handleFormUpdateUnit = (unitId: string, patch: Partial<StockOpnameUnit>) => {
    setFormUnits((prev) => prev.map((u) => (u.id === unitId ? { ...u, ...patch } : u)));
  };

  const handleFormToggleSplit = (unitId: string) => {
    setFormUnits((prev) =>
      prev.map((u) => {
        if (u.id !== unitId) return u;
        if (u.subGroups.length <= 1) {
          const baseSg = u.subGroups[0] || {
            id: makeLocalId('sosg'),
            title: '',
            pelaksana: [],
            orientasi: [],
          };
          return {
            ...u,
            subGroups: [
              { ...baseSg, title: baseSg.title || 'Bagian A' },
              {
                id: makeLocalId('sosg'),
                title: 'Bagian B',
                pelaksana: [],
                orientasi: [],
              },
            ],
          };
        }
        const mergedPelaksana = u.subGroups.flatMap((sg) => sg.pelaksana);
        const mergedOrientasi = u.subGroups.flatMap((sg) => sg.orientasi);
        return {
          ...u,
          subGroups: [
            {
              id: u.subGroups[0].id,
              title: '',
              pelaksana: mergedPelaksana,
              orientasi: mergedOrientasi,
            },
          ],
        };
      })
    );
  };

  const handleFormAddMember = (
    unitId: string,
    subGroupId: string,
    bucket: 'pelaksana' | 'orientasi'
  ) => {
    const key = `${unitId}_${subGroupId}`;
    if (bucket === 'pelaksana') {
      const name = (formDraftPelaksana[key] || '').trim();
      if (!name) return;
      const newMem: StockOpnameMember = { id: makeLocalId('som'), name };
      setFormUnits((prev) =>
        prev.map((u) =>
          u.id === unitId
            ? {
                ...u,
                subGroups: u.subGroups.map((sg) =>
                  sg.id === subGroupId ? { ...sg, pelaksana: [...sg.pelaksana, newMem] } : sg
                ),
              }
            : u
        )
      );
      setFormDraftPelaksana((prev) => ({ ...prev, [key]: '' }));
    } else {
      const draft = formDraftOrientasi[key] || { name: '', note: '' };
      const name = draft.name.trim();
      if (!name) return;
      const newMem: StockOpnameMember = {
        id: makeLocalId('som'),
        name,
        ...(draft.note.trim() ? { scheduleNote: draft.note.trim() } : {}),
      };
      setFormUnits((prev) =>
        prev.map((u) =>
          u.id === unitId
            ? {
                ...u,
                subGroups: u.subGroups.map((sg) =>
                  sg.id === subGroupId ? { ...sg, orientasi: [...sg.orientasi, newMem] } : sg
                ),
              }
            : u
        )
      );
      setFormDraftOrientasi((prev) => ({ ...prev, [key]: { name: '', note: '' } }));
    }
  };

  const handleFormBulkAddPelaksana = (unitId: string, subGroupId: string) => {
    const key = `${unitId}_${subGroupId}`;
    const raw = formBulkText[key] || '';
    const lines = raw
      .split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    const newMembers: StockOpnameMember[] = lines.map((name) => ({
      id: makeLocalId('som'),
      name,
    }));
    setFormUnits((prev) =>
      prev.map((u) =>
        u.id === unitId
          ? {
              ...u,
              subGroups: u.subGroups.map((sg) =>
                sg.id === subGroupId
                  ? { ...sg, pelaksana: [...sg.pelaksana, ...newMembers] }
                  : sg
              ),
            }
          : u
      )
    );
    setFormBulkText((prev) => ({ ...prev, [key]: '' }));
    setFormBulkMode((prev) => ({ ...prev, [key]: false }));
  };

  const handleFormRemoveMember = (
    unitId: string,
    subGroupId: string,
    bucket: 'pelaksana' | 'orientasi',
    memberId: string
  ) => {
    setFormUnits((prev) =>
      prev.map((u) =>
        u.id === unitId
          ? {
              ...u,
              subGroups: u.subGroups.map((sg) =>
                sg.id === subGroupId
                  ? { ...sg, [bucket]: sg[bucket].filter((m) => m.id !== memberId) }
                  : sg
              ),
            }
          : u
      )
    );
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPeriod = formPeriodLabel.trim();
    if (!cleanedPeriod) {
      setPanelError('Isi nama periode atau bulan pelaksanaan terlebih dahulu.');
      return;
    }
    const validUnits = formUnits
      .map((u, idx) => ({
        ...u,
        order: idx + 1,
        title: u.title.trim(),
        pjName: u.pjName.trim(),
        pelaksanaLabel: u.pelaksanaLabel.trim() || 'PELAKSANA SO',
        subGroups: (u.subGroups || []).map((sg) => ({
          ...sg,
          title: sg.title.trim(),
          pelaksana: sg.pelaksana.filter((m) => m.name.trim()),
          orientasi: sg.orientasi.filter((m) => m.name.trim()),
        })),
      }))
      .filter((u) => u.title);

    if (validUnits.length === 0) {
      setPanelError('Tambahkan minimal 1 Unit / Depo beserta nama unitnya.');
      return;
    }

    const notes = formNotesText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const draftPlan: StockOpnamePlanItem = {
      id: formTargetPlanId || 'so_draft',
      title: formTitle.trim() || 'STOCK OPNAME',
      periodLabel: cleanedPeriod,
      quarter: formQuarter,
      year: formYear,
      footerLabel: formFooterLabel.trim() || `Farmasi ${formYear}`,
      headRoleLabel: formHeadRoleLabel.trim() || 'Ka. Instalasi Farmasi',
      headName: formHeadName.trim(),
      units: validUnits,
      notesTitle: formNotesTitle.trim() || 'NOTE :',
      notes,
      notesColumnIndex: 3,
      colorConfig: formColorConfig,
      createdByUid: '',
      createdByName: '',
      createdAt: '',
      updatedAt: '',
    };

    const resolvedTemplate: StockOpnameLayoutTemplateId =
      formTemplateId === 'AUTO'
        ? getRecommendedStockOpnameTemplateId(draftPlan)
        : formTemplateId;

    const appliedLayout = applyStockOpnameLayoutTemplate(draftPlan, resolvedTemplate);

    await runMutation(async () => {
      if (formMode === 'edit' && formTargetPlanId) {
        await onUpdatePlan(formTargetPlanId, {
          title: draftPlan.title,
          periodLabel: draftPlan.periodLabel,
          quarter: formQuarter,
          year: formYear,
          templateId: resolvedTemplate as StockOpnameTemplateKey,
          colorConfig: formColorConfig,
          footerLabel: draftPlan.footerLabel,
          headRoleLabel: draftPlan.headRoleLabel,
          headName: draftPlan.headName,
          units: appliedLayout.units,
          notesTitle: draftPlan.notesTitle,
          notes: draftPlan.notes,
          notesColumnIndex: appliedLayout.notesColumnIndex,
          headPos: appliedLayout.headPos,
          notesPos: appliedLayout.notesPos,
        });
        setSelectedPlanId(formTargetPlanId);
      } else {
        const created = await onCreatePlan({
          title: draftPlan.title,
          periodLabel: draftPlan.periodLabel,
          quarter: formQuarter,
          year: formYear,
          templateId: resolvedTemplate as StockOpnameTemplateKey,
          colorConfig: formColorConfig,
          footerLabel: draftPlan.footerLabel,
          headRoleLabel: draftPlan.headRoleLabel,
          headName: draftPlan.headName,
          sourcePlanId: '',
          units: appliedLayout.units,
          notesTitle: draftPlan.notesTitle,
          notes: draftPlan.notes,
          notesColumnIndex: appliedLayout.notesColumnIndex,
          headPos: appliedLayout.headPos,
          notesPos: appliedLayout.notesPos,
        });
        if (created) {
          setSelectedPlanId(created.id);
        }
      }
      setInnerTab('board');
    });
  };

  const openTemplateModal = () => {
    if (!activePlan) return;
    setSelectedTemplateId(
      (activePlan.templateId as StockOpnameLayoutTemplateId) || recommendedTemplateId
    );
    setShowTemplateModal(true);
  };

  const handleApplyLayoutTemplate = async (templateId: StockOpnameLayoutTemplateId) => {
    if (!activePlan) return;
    const applied = applyStockOpnameLayoutTemplate(activePlan, templateId);
    await runMutation(async () => {
      await onUpdatePlan(activePlan.id, {
        templateId: templateId as StockOpnameTemplateKey,
        headPos: applied.headPos,
        notesPos: applied.notesPos,
        notesColumnIndex: applied.notesColumnIndex,
        units: applied.units,
      });
      setInnerTab('board');
      setShowTemplateModal(false);
    });
  };

  const handleQuickColorPreset = async (nextColors: StockOpnameColorConfig) => {
    if (!activePlan) return;
    await runMutation(async () => {
      await onUpdatePlan(activePlan.id, {
        colorConfig: nextColors,
      });
    });
  };

  useEffect(() => {
    if (!showTemplateModal) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setShowTemplateModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showTemplateModal]);

  const openMetaModal = () => {
    if (!activePlan) return;
    const qy = inferStockOpnameQuarterAndYear(
      activePlan.periodLabel,
      activePlan.quarter,
      activePlan.year
    );
    setMetaTitle(activePlan.title);
    setMetaPeriodLabel(activePlan.periodLabel);
    setMetaQuarter(qy.quarter);
    setMetaYear(qy.year);
    setMetaFooterLabel(activePlan.footerLabel);
    setMetaHeadRoleLabel(activePlan.headRoleLabel);
    setMetaHeadName(activePlan.headName);
    setMetaNotesTitle(activePlan.notesTitle || 'NOTE :');
    setMetaNotesColumnIndex(activePlan.notesColumnIndex || 3);
    setMetaNotesText((activePlan.notes || []).join('\n'));
    setShowMetaModal(true);
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan) return;
    const notes = metaNotesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    await runMutation(async () => {
      await onUpdatePlan(activePlan.id, {
        title: metaTitle.trim() || 'STOCK OPNAME',
        periodLabel: metaPeriodLabel.trim() || activePlan.periodLabel,
        quarter: metaQuarter,
        year: metaYear,
        footerLabel: metaFooterLabel.trim(),
        headRoleLabel: metaHeadRoleLabel.trim() || 'Ka. Instalasi Farmasi',
        headName: metaHeadName.trim(),
        notesTitle: metaNotesTitle.trim() || 'NOTE :',
        notesColumnIndex: metaNotesColumnIndex,
        notes,
      });
      setShowMetaModal(false);
    });
  };

  const openCreateUnitModal = (defaultCol: 1 | 2 | 3 | 4 | 5 = 1) => {
    setUnitModalMode('create');
    setEditingUnitId('');
    setUnitTitle('');
    setUnitPjName('');
    setUnitPelaksanaLabel('PELAKSANA SO');
    setUnitColumnIndex(defaultCol);
    setUnitAccentColor('');
    setUnitSubGroupTitles(['']);
  };

  const openEditUnitModal = (unit: StockOpnameUnit) => {
    setUnitModalMode('edit');
    setEditingUnitId(unit.id);
    setUnitTitle(unit.title);
    setUnitPjName(unit.pjName);
    setUnitPelaksanaLabel(unit.pelaksanaLabel || 'PELAKSANA SO');
    setUnitColumnIndex(unit.columnIndex);
    setUnitAccentColor(unit.accentColor || '');
    setUnitSubGroupTitles(
      unit.subGroups.length > 0 ? unit.subGroups.map((sg) => sg.title) : ['']
    );
  };

  const handleSaveUnitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan || !unitTitle.trim()) return;
    const cleanTitles = unitSubGroupTitles.length > 0 ? unitSubGroupTitles : [''];

    await runMutation(async () => {
      if (unitModalMode === 'create') {
        const colUnits = activePlan.units.filter((u) => u.columnIndex === unitColumnIndex);
        const maxOrder = colUnits.reduce((m, u) => (u.order > m ? u.order : m), 0);
        const colBottomY = colUnits.reduce((maxB, u) => {
          const box = getResolvedBoxLayout('unit', u);
          return Math.max(maxB, box.y + estimateStockOpnameUnitHeight(u) + 24);
        }, 86);
        const colXMap: Record<1 | 2 | 3 | 4 | 5, number> = {
          1: 16,
          2: 240,
          3: 460,
          4: 732,
          5: 948,
        };
        const newUnit: StockOpnameUnit = {
          id: makeLocalId('sou'),
          columnIndex: unitColumnIndex,
          order: maxOrder + 1,
          title: unitTitle.trim(),
          pjName: unitPjName.trim(),
          pelaksanaLabel: unitPelaksanaLabel.trim() || 'PELAKSANA SO',
          ...(unitAccentColor ? { accentColor: unitAccentColor } : {}),
          posX: colXMap[unitColumnIndex],
          posY: colBottomY,
          width: cleanTitles.length > 1 ? 256 : 204,
          subGroups: cleanTitles.map((t) => ({
            id: makeLocalId('sosg'),
            title: t.trim(),
            pelaksana: [],
            orientasi: [],
          })),
        };
        await onUpdatePlan(activePlan.id, {
          units: [...activePlan.units, newUnit],
        });
      } else if (unitModalMode === 'edit') {
        const nextUnits = activePlan.units.map((u) => {
          if (u.id !== editingUnitId) return u;
          const nextSubGroups: StockOpnameSubGroup[] = cleanTitles.map((t, idx) => {
            const existing = u.subGroups[idx];
            if (existing) {
              return { ...existing, title: t.trim() };
            }
            return {
              id: makeLocalId('sosg'),
              title: t.trim(),
              pelaksana: [],
              orientasi: [],
            };
          });
          const updated: StockOpnameUnit = {
            ...u,
            title: unitTitle.trim(),
            pjName: unitPjName.trim(),
            pelaksanaLabel: unitPelaksanaLabel.trim() || 'PELAKSANA SO',
            columnIndex: unitColumnIndex,
            subGroups: nextSubGroups,
          };
          if (unitAccentColor) {
            updated.accentColor = unitAccentColor;
          } else {
            delete updated.accentColor;
          }
          return updated;
        });
        await onUpdatePlan(activePlan.id, { units: nextUnits });
      }
      setUnitModalMode(null);
    });
  };

  const handleDeleteUnit = async (unitId: string) => {
    if (!activePlan) return;
    const nextUnits = activePlan.units.filter((u) => u.id !== unitId);
    await runMutation(async () => {
      await onUpdatePlan(activePlan.id, { units: nextUnits });
    });
  };

  const handleAddMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan || !addingTarget || !addingName.trim()) return;
    const { unitId, subGroupId, bucket } = addingTarget;
    const newMember: StockOpnameMember = {
      id: makeLocalId('som'),
      name: addingName.trim(),
      ...(addingNote.trim() ? { scheduleNote: addingNote.trim() } : {}),
    };

    const nextUnits = activePlan.units.map((u) => {
      if (u.id !== unitId) return u;
      return {
        ...u,
        subGroups: u.subGroups.map((sg) => {
          if (sg.id !== subGroupId) return sg;
          return {
            ...sg,
            [bucket]: [...sg[bucket], newMember],
          };
        }),
      };
    });

    await runMutation(async () => {
      await onUpdatePlan(activePlan.id, { units: nextUnits });
      setAddingName('');
      setAddingNote('');
      setAddingTarget(null);
    });
  };

  const handleSaveMemberEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan || !editingMember || !editingMember.name.trim()) return;
    const { unitId, subGroupId, bucket, memberId, name, scheduleNote } = editingMember;

    const nextUnits = activePlan.units.map((u) => {
      if (u.id !== unitId) return u;
      return {
        ...u,
        subGroups: u.subGroups.map((sg) => {
          if (sg.id !== subGroupId) return sg;
          return {
            ...sg,
            [bucket]: sg[bucket].map((m) =>
              m.id === memberId
                ? {
                    ...m,
                    name: name.trim(),
                    scheduleNote: scheduleNote.trim() || undefined,
                  }
                : m
            ),
          };
        }),
      };
    });

    await runMutation(async () => {
      await onUpdatePlan(activePlan.id, { units: nextUnits });
      setEditingMember(null);
    });
  };

  const handleDeleteMember = async (
    unitId: string,
    subGroupId: string,
    bucket: 'pelaksana' | 'orientasi',
    memberId: string
  ) => {
    if (!activePlan) return;
    const nextUnits = activePlan.units.map((u) => {
      if (u.id !== unitId) return u;
      return {
        ...u,
        subGroups: u.subGroups.map((sg) => {
          if (sg.id !== subGroupId) return sg;
          return {
            ...sg,
            [bucket]: sg[bucket].filter((m) => m.id !== memberId),
          };
        }),
      };
    });

    await runMutation(async () => {
      await onUpdatePlan(activePlan.id, { units: nextUnits });
    });
  };

  const handleMoveMemberOrder = async (
    unitId: string,
    subGroupId: string,
    bucket: 'pelaksana' | 'orientasi',
    memberId: string,
    direction: 'up' | 'down'
  ) => {
    if (!activePlan) return;
    const nextUnits = activePlan.units.map((u) => {
      if (u.id !== unitId) return u;
      return {
        ...u,
        subGroups: u.subGroups.map((sg) => {
          if (sg.id !== subGroupId) return sg;
          const list = [...sg[bucket]];
          const idx = list.findIndex((m) => m.id === memberId);
          const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (idx === -1 || swapIdx < 0 || swapIdx >= list.length) return sg;
          const [item] = list.splice(idx, 1);
          list.splice(swapIdx, 0, item);
          return { ...sg, [bucket]: list };
        }),
      };
    });
    await runMutation(async () => {
      await onUpdatePlan(activePlan.id, { units: nextUnits });
    });
  };

  const handleDownloadPdf = async () => {
    if (!activePlan) return;
    setDownloadingPdf(true);
    setPanelError(null);
    try {
      const slug =
        activePlan.periodLabel
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'periode';
      await downloadStockOpnamePdf(activePlan.id, slug);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Gagal mengunduh PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadExcel = async () => {
    if (!activePlan) return;
    setDownloadingExcel(true);
    setPanelError(null);
    try {
      const slug =
        activePlan.periodLabel
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'periode';
      await downloadStockOpnameExcel(activePlan.id, slug);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Gagal mengunduh Excel.');
    } finally {
      setDownloadingExcel(false);
    }
  };

  const handleDownloadQuarterlyExcel = async () => {
    if (recapPlans.length === 0) return;
    setDownloadingQuarterExcel(true);
    setPanelError(null);
    try {
      if (recapScope === 'active') {
        if (activePlan) {
          await handleDownloadExcel();
        }
      } else {
        const qArg: StockOpnameQuarter | 'ALL' = recapScope === 'all' ? 'ALL' : recapScope;
        await downloadStockOpnameQuarterlyExcel(qArg, recapYear);
      }
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Gagal mengunduh Excel Rekap Triwulan.'
      );
    } finally {
      setDownloadingQuarterExcel(false);
    }
  };

  useEffect(() => {
    if (!showJpgMenu && !showColorMenu) return;
    const handleOutside = (ev: MouseEvent) => {
      if (jpgMenuRef.current && !jpgMenuRef.current.contains(ev.target as Node)) {
        setShowJpgMenu(false);
      }
      if (colorMenuRef.current && !colorMenuRef.current.contains(ev.target as Node)) {
        setShowColorMenu(false);
      }
    };
    const handleEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setShowJpgMenu(false);
        setShowColorMenu(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showJpgMenu, showColorMenu]);

  const handleDownloadJpg = async (
    target: 'bagan' | 'unit' | 'person' | 'all',
    useCurrentRecapScope = false
  ) => {
    const basePlan = recapPlans[0] || activePlan;
    if (!basePlan) return;
    setShowJpgMenu(false);
    setDownloadingJpg(true);
    setPanelError(null);
    try {
      const isCombinedScope = useCurrentRecapScope && recapScope !== 'active';
      const scopeSummary = isCombinedScope ? recapSummary : undefined;
      const scopeSubtitle = isCombinedScope ? recapScopeTitle : undefined;

      if (target === 'bagan') {
        await downloadStockOpnameBaganJpg(basePlan);
      } else if (target === 'unit') {
        await downloadStockOpnameRecapUnitJpg(basePlan, scopeSummary, scopeSubtitle);
      } else if (target === 'person') {
        await downloadStockOpnameRecapPersonJpg(basePlan, scopeSummary, scopeSubtitle);
      } else {
        await downloadAllStockOpnameJpg(basePlan, scopeSummary, scopeSubtitle);
      }
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Gagal membuat unduhan JPG.');
    } finally {
      setDownloadingJpg(false);
    }
  };

  const handleConfirmDeletePlan = async () => {
    if (!activePlan) return;
    await runMutation(async () => {
      await onDeletePlan(activePlan);
      setConfirmDeletePlan(false);
      setSelectedPlanId('');
    });
  };

  const renderMemberRow = (
    unit: StockOpnameUnit,
    sg: StockOpnameSubGroup,
    bucket: 'pelaksana' | 'orientasi',
    mem: StockOpnameMember,
    idx: number,
    total: number
  ) => {
    const isEditing =
      editingMember &&
      editingMember.unitId === unit.id &&
      editingMember.subGroupId === sg.id &&
      editingMember.bucket === bucket &&
      editingMember.memberId === mem.id;
    const matched = isNameMatch(mem.name) || isNameMatch(mem.scheduleNote);

    if (isEditing && isAdmin) {
      return (
        <form
          key={mem.id}
          onSubmit={handleSaveMemberEdit}
          className="p-1.5 rounded-lg bg-white border border-blue-400 space-y-1.5"
        >
          <input
            type="text"
            list="so-master-employee-list"
            value={editingMember.name}
            onChange={(e) => setEditingMember({ ...editingMember, name: e.target.value })}
            placeholder="Nama pegawai"
            required
            className="w-full min-h-[32px] px-2 rounded border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <input
            type="text"
            value={editingMember.scheduleNote}
            onChange={(e) =>
              setEditingMember({ ...editingMember, scheduleNote: e.target.value })
            }
            placeholder="Catatan jadwal (opsional, misal: ( Sabtu ))"
            className="w-full min-h-[30px] px-2 rounded border border-slate-300 bg-white text-[11px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => setEditingMember(null)}
              className="px-2 py-1 rounded text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-700 text-white text-[11px] font-semibold hover:bg-blue-800 cursor-pointer"
            >
              <Check className="w-3 h-3" />
              <span>Simpan</span>
            </button>
          </div>
        </form>
      );
    }

    return (
      <div
        key={mem.id}
        tabIndex={isAdmin ? 0 : undefined}
        className={`group relative flex items-center justify-center px-2.5 py-1 min-h-[26px] rounded transition-colors focus:outline-none ${
          matched
            ? 'bg-blue-100 ring-1 ring-blue-600 text-blue-950'
            : 'hover:bg-white/70 focus:bg-white/70'
        }`}
      >
        <div className="w-full text-center">
          <p className="text-[12.5px] leading-snug italic font-medium text-slate-900 break-words text-center">
            {mem.name}
          </p>
          {mem.scheduleNote && (
            <p className="text-[11px] leading-tight italic text-slate-600 mt-0.5 break-words text-center">
              {mem.scheduleNote}
            </p>
          )}
        </div>

        {isAdmin && (
          <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5 bg-white/95 border border-slate-200 rounded-md px-0.5 py-0.5 shadow-sm opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus:opacity-100 group-focus:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto transition-opacity z-20">
            {idx > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleMoveMemberOrder(unit.id, sg.id, bucket, mem.id, 'up')}
                title="Geser ke atas"
                aria-label={`Geser ${mem.name} ke atas`}
                className="p-1 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
              >
                <ArrowUp className="w-3 h-3" />
              </button>
            )}
            {idx < total - 1 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleMoveMemberOrder(unit.id, sg.id, bucket, mem.id, 'down')}
                title="Geser ke bawah"
                aria-label={`Geser ${mem.name} ke bawah`}
                className="p-1 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
              >
                <ArrowDown className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                setEditingMember({
                  unitId: unit.id,
                  subGroupId: sg.id,
                  bucket,
                  memberId: mem.id,
                  name: mem.name,
                  scheduleNote: mem.scheduleNote || '',
                })
              }
              title="Edit nama"
              aria-label={`Edit ${mem.name}`}
              className="p-1 rounded text-blue-700 hover:bg-blue-100 cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleDeleteMember(unit.id, sg.id, bucket, mem.id)}
              title="Hapus nama"
              aria-label={`Hapus ${mem.name}`}
              className="p-1 rounded text-red-600 hover:bg-red-100 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderInlineAddForm = (
    unit: StockOpnameUnit,
    sg: StockOpnameSubGroup,
    bucket: 'pelaksana' | 'orientasi'
  ) => {
    if (!isAdmin) return null;
    const isAddingHere =
      addingTarget &&
      addingTarget.unitId === unit.id &&
      addingTarget.subGroupId === sg.id &&
      addingTarget.bucket === bucket;

    if (!isAddingHere) {
      return (
        <button
          type="button"
          onClick={() => {
            setAddingTarget({ unitId: unit.id, subGroupId: sg.id, bucket });
            setAddingName('');
            setAddingNote('');
          }}
          className="w-full mt-1 py-1 px-2 rounded border border-dashed border-slate-400/70 text-[11px] font-semibold text-slate-700 hover:text-blue-700 hover:border-blue-500 inline-flex items-center justify-center gap-1 transition-colors cursor-pointer bg-white/50"
        >
          <UserPlus className="w-3 h-3" />
          <span>{bucket === 'pelaksana' ? 'Tambah Pelaksana' : 'Tambah Orientasi'}</span>
        </button>
      );
    }

    return (
      <form
        onSubmit={handleAddMemberSubmit}
        className="mt-1.5 p-2 rounded-lg bg-white border border-blue-400 space-y-1.5"
      >
        <input
          type="text"
          list="so-master-employee-list"
          value={addingName}
          onChange={(e) => setAddingName(e.target.value)}
          placeholder="Ketik / pilih nama..."
          required
          autoFocus
          className="w-full min-h-[32px] px-2 rounded border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
        {bucket === 'orientasi' && (
          <input
            type="text"
            value={addingNote}
            onChange={(e) => setAddingNote(e.target.value)}
            placeholder="Catatan (misal: ( Sabtu ) · Dinas Pagi)"
            className="w-full min-h-[30px] px-2 rounded border border-slate-300 bg-white text-[11px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        )}
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => setAddingTarget(null)}
            className="px-2 py-1 rounded text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || !addingName.trim()}
            className="px-2.5 py-1 rounded bg-blue-700 text-white text-[11px] font-semibold hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            Tambah
          </button>
        </div>
      </form>
    );
  };

  const selectedFormQuarterMeta = useMemo(
    () =>
      STOCK_OPNAME_QUARTERS.find((q) => q.id === formQuarter) || STOCK_OPNAME_QUARTERS[0],
    [formQuarter]
  );

  return (
    <div className="space-y-5">
      <datalist id="so-master-employee-list">
        {masterEmployeeNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Top Toolbar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                  Form Bagan &amp; Rekap Triwulan Stock Opname
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Isi form untuk membuat bagan otomatis sesuai template dan warna pilihan, lalu simpan &amp; rekap per Triwulan 1–4.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {plans.length > 0 && (
              <select
                aria-label="Pilih periode Stock Opname"
                value={activePlan?.id || ''}
                onChange={(e) => {
                  setSelectedPlanId(e.target.value);
                  setConfirmDeletePlan(false);
                }}
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {plans.map((p) => {
                  const qy = inferStockOpnameQuarterAndYear(p.periodLabel, p.quarter, p.year);
                  return (
                    <option key={p.id} value={p.id}>
                      [{qy.quarter} {qy.year}] {p.title} — {p.periodLabel}
                    </option>
                  );
                })}
              </select>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => openNewFormForQuarter('Q1', currentYear, 'standard')}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Isi Form Baru</span>
              </button>
            )}

            {activePlan && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewInitialFormat('pdf');
                    setShowDownloadPreview(true);
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-3.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-4 h-4" />
                  <span>Pratinjau</span>
                </button>
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={handleDownloadPdf}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-3.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-4 h-4" />
                  <span>{downloadingPdf ? 'PDF...' : 'Unduh PDF'}</span>
                </button>
                <button
                  type="button"
                  disabled={downloadingExcel}
                  onClick={handleDownloadExcel}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>{downloadingExcel ? 'Excel...' : 'Unduh Excel'}</span>
                </button>
                <div ref={jpgMenuRef} className="relative">
                  <button
                    type="button"
                    disabled={downloadingJpg}
                    onClick={() => setShowJpgMenu((prev) => !prev)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FileImage className="w-4 h-4" />
                    <span>{downloadingJpg ? 'JPG...' : 'Unduh JPG'}</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                  </button>
                  {showJpgMenu && (
                    <div className="absolute right-0 mt-1.5 w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5 z-40">
                      <button
                        type="button"
                        onClick={() => handleDownloadJpg('bagan')}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center gap-2 cursor-pointer"
                      >
                        <FileImage className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span>Bagan Stock Opname (.jpg)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadJpg('unit', innerTab === 'recap')}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center gap-2 cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                        <span>Rekap Per Unit / Depo (.jpg)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadJpg('person', innerTab === 'recap')}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center gap-2 cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>Rekap Per Nama Pegawai (.jpg)</span>
                      </button>
                      <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                      <button
                        type="button"
                        onClick={() => handleDownloadJpg('all', innerTab === 'recap')}
                        className="w-full px-3.5 py-2 text-left text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center gap-2 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span>Unduh Semua (3 File JPG)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowJpgMenu(false);
                          setPreviewInitialFormat('jpg');
                          setShowDownloadPreview(true);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span>Pratinjau Hasil JPG...</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Sub-Navigation & Secondary Actions */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setInnerTab('form')}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  innerTab === 'form'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Form Isian &amp; Warna</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setInnerTab('board')}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                innerTab === 'board'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Bagan Otomatis</span>
            </button>
            <button
              type="button"
              onClick={() => setInnerTab('recap')}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                innerTab === 'recap'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Rekap Triwulan ({plans.length} Periode)</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {innerTab === 'board' && activePlan && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={boardSearch}
                  onChange={(e) => setBoardSearch(e.target.value)}
                  placeholder="Cari nama di bagan..."
                  className="min-h-[38px] w-44 sm:w-52 pl-8 pr-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {boardSearch && (
                  <button
                    type="button"
                    onClick={() => setBoardSearch('')}
                    aria-label="Bersihkan pencarian"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {isAdmin && activePlan && innerTab === 'board' && (
              <>
                <button
                  type="button"
                  onClick={() => loadPlanIntoForm(activePlan, 'edit')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/50 px-3 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit di Form Isian</span>
                </button>

                <div ref={colorMenuRef} className="relative">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setShowColorMenu((prev) => !prev)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <Palette className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Warna Bagan</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                  </button>
                  {showColorMenu && (
                    <div className="absolute right-0 mt-1.5 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-3 z-40 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          Pilih Tema Warna Cepat
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setShowColorMenu(false);
                            loadPlanIntoForm(activePlan, 'edit');
                          }}
                          className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Kustom Detail
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {STOCK_OPNAME_COLOR_PRESETS.map((preset) => {
                          const isCurrent = activeColors.presetId === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              disabled={saving}
                              onClick={() => {
                                setShowColorMenu(false);
                                void handleQuickColorPreset(preset.colors);
                              }}
                              className={`w-full px-2.5 py-2 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                isCurrent
                                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                  {preset.name}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {preset.swatches.map((hex, idx) => (
                                  <span
                                    key={idx}
                                    className="w-3.5 h-3.5 rounded-sm border border-slate-300 dark:border-slate-600"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openCreateUnitModal(1)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Unit</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={openTemplateModal}
                  title="Pilih template tata letak otomatis agar bagan rapi dan seimbang"
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <LayoutTemplate className="w-3.5 h-3.5" />
                  <span>Template Tata Letak</span>
                </button>
                {hasCustomLayout && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleResetBoardPositions}
                    title="Kembalikan seluruh kotak ke posisi grid 5 kolom"
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Rapikan 5 Kolom</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => runMutation(() => onSeedDefaultPlan(true))}
                  title="Pulihkan susunan default Maret 2025 sesuai dokumen"
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Template Maret 2025</span>
                </button>
                {plans.length > 1 &&
                  (confirmDeletePlan ? (
                    <div className="inline-flex items-center gap-1.5 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl px-2.5 py-1">
                      <span className="text-[11px] font-semibold text-red-700 dark:text-red-300">
                        Hapus periode ini?
                      </span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleConfirmDeletePlan}
                        className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                      >
                        Ya
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePlan(false)}
                        className="px-2 py-1 rounded text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePlan(true)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Periode</span>
                    </button>
                  ))}
              </>
            )}
          </div>
        </div>

        {panelError && (
          <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
            <span>{panelError}</span>
            <button
              type="button"
              onClick={() => setPanelError(null)}
              className="text-red-600 dark:text-red-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>

      {innerTab === 'form' && isAdmin ? (
        /* TAB FORM ISIAN & KUSTOMISASI WARNA */
        <form onSubmit={handleFormSubmit} className="space-y-5">
          {/* Mode Bar & Quick Seed Presets */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {formMode === 'edit'
                  ? `Mengedit Periode: ${formPeriodLabel || '-'}`
                  : 'Formulir Pembuatan Bagan Stock Opname Baru'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Lengkapi unit, penanggung jawab, pelaksana, template, dan warna di bawah. Saat disimpan, sistem menata bagan secara otomatis dan menyimpannya ke Triwulan terpilih.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {activePlan && (
                <>
                  <button
                    type="button"
                    onClick={() => loadPlanIntoForm(activePlan, 'edit')}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      formMode === 'edit' && formTargetPlanId === activePlan.id
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Periode Aktif</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => loadPlanIntoForm(activePlan, 'clone')}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin dari {activePlan.periodLabel}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => openNewFormForQuarter(formQuarter, formYear, 'standard')}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Isi 8 Unit Depo Standar</span>
              </button>
              <button
                type="button"
                onClick={() => openNewFormForQuarter(formQuarter, formYear, 'blank')}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Mulai Form Kosong</span>
              </button>
            </div>
          </section>

          {/* Section A: Identitas Periode & Triwulan */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                1. Identitas Periode &amp; Kategori Triwulan
              </h4>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-9">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Pilih Triwulan Rekapitulasi
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                  {STOCK_OPNAME_QUARTERS.map((qMeta) => {
                    const selected = formQuarter === qMeta.id;
                    return (
                      <button
                        key={qMeta.id}
                        type="button"
                        onClick={() => handleFormQuarterSelect(qMeta.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          selected
                            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-600/20'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {qMeta.shortLabel}
                          </span>
                          {selected && (
                            <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                          {qMeta.monthsLabel}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tahun Pelaksanaan
                </label>
                <input
                  type="number"
                  min={2020}
                  max={2099}
                  value={formYear}
                  onChange={(e) => handleFormYearChange(Number(e.target.value))}
                  required
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Masuk ke arsip {selectedFormQuarterMeta.shortLabel} ({selectedFormQuarterMeta.monthsLabel}) {formYear}.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Label Periode / Bulan di Header Bagan
                </label>
                <input
                  type="text"
                  value={formPeriodLabel}
                  onChange={(e) => setFormPeriodLabel(e.target.value)}
                  placeholder={`Contoh: ${selectedFormQuarterMeta.defaultPeriodExample} ${formYear}`}
                  required
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  {QUARTER_MONTH_SUGGESTIONS[formQuarter].map((monthName) => {
                    const labelVal = `${monthName} ${formYear}`;
                    return (
                      <button
                        key={monthName}
                        type="button"
                        onClick={() => setFormPeriodLabel(labelVal)}
                        className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-700 dark:hover:text-blue-300 cursor-pointer"
                      >
                        {labelVal}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Judul Bagan
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  required
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Ka. Instalasi
                </label>
                <input
                  type="text"
                  list="so-master-employee-list"
                  value={formHeadName}
                  onChange={(e) => setFormHeadName(e.target.value)}
                  placeholder="Pilih / ketik nama..."
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Teks Kaki Bagan
                </label>
                <input
                  type="text"
                  value={formFooterLabel}
                  onChange={(e) => setFormFooterLabel(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </section>

          {/* Section B: Template Tata Letak Otomatis */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  2. Pilih Template Tata Letak Bagan Otomatis
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setFormTemplateId('AUTO')}
                className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                  formTemplateId === 'AUTO'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Otomatis Sesuaikan Jumlah Unit</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {STOCK_OPNAME_LAYOUT_TEMPLATES.map((tpl) => {
                const isSelected = formTemplateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setFormTemplateId(tpl.id)}
                    className={`text-left rounded-xl border p-3 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/35 ring-2 ring-blue-600/20'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-1.5">
                        {renderTemplateSchematicSvg(tpl.id)}
                      </div>
                      <div className="flex items-start justify-between gap-1.5">
                        <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                          {tpl.name}
                        </p>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {tpl.idealFor}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Section C: Pengaturan & Pratinjau Warna Bagan */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                3. Skema &amp; Kustomisasi Warna Bagan
              </h4>
            </div>

            {/* Curated Color Presets */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {STOCK_OPNAME_COLOR_PRESETS.map((preset) => {
                const isSelected = formColorConfig.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setFormColorConfig({ ...preset.colors })}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/40 ring-2 ring-blue-600/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {preset.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {preset.description}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {preset.swatches.map((hex, idx) => (
                        <span
                          key={idx}
                          className="w-4 h-4 rounded border border-slate-300 dark:border-slate-600"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Custom Hex Pickers + Live Color Mini Preview */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="xl:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
                {COLOR_FIELD_GROUPS.map((group) => (
                  <div
                    key={group.title}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-3 space-y-2.5"
                  >
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {group.title}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {group.fields.map((field) => (
                        <label
                          key={field.key}
                          className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 cursor-pointer"
                        >
                          <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate">
                            {field.label}
                          </span>
                          <input
                            type="color"
                            value={formColorConfig[field.key]}
                            onChange={(e) =>
                              setFormColorConfig((prev) => ({
                                ...prev,
                                presetId: 'custom',
                                [field.key]: e.target.value.toUpperCase(),
                              }))
                            }
                            className="w-7 h-6 rounded border-0 bg-transparent p-0 cursor-pointer shrink-0"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Live Mini Bagan Preview */}
              <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-3">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Pratinjau Warna Bagan
                </p>
                <div className="rounded-lg bg-white p-3 border border-slate-200 space-y-2.5 shadow-xs">
                  <div
                    className="rounded px-2.5 py-1.5 text-center border"
                    style={{
                      backgroundColor: formColorConfig.headerBg,
                      borderColor: formColorConfig.headerBorder,
                      color: formColorConfig.headerText,
                    }}
                  >
                    <p className="text-xs font-extrabold">{formTitle || 'STOCK OPNAME'}</p>
                    <p className="text-[10px] font-bold">{formPeriodLabel || 'MARET 2026'}</p>
                  </div>

                  <div
                    className="mx-auto w-3/4 rounded overflow-hidden border"
                    style={{ borderColor: formColorConfig.cardBorder }}
                  >
                    <div
                      className="px-2 py-1 text-center text-[10px] font-bold"
                      style={{
                        backgroundColor: formColorConfig.headBg,
                        color: formColorConfig.headText,
                      }}
                    >
                      {formHeadRoleLabel || 'Ka. Instalasi Farmasi'}
                    </div>
                    <div
                      className="px-2 py-1 text-center text-[10px] italic"
                      style={{
                        backgroundColor: formColorConfig.headSubBg,
                        color: formColorConfig.headText,
                      }}
                    >
                      {formHeadName || 'Gina Dwi Lukasa'}
                    </div>
                  </div>

                  <div
                    className="rounded overflow-hidden border"
                    style={{ borderColor: formColorConfig.cardBorder }}
                  >
                    <div
                      className="px-2 py-1 text-center text-[11px] font-bold"
                      style={{
                        backgroundColor: formUnits[0]?.accentColor || formColorConfig.unitTitleBg,
                        color: formColorConfig.unitTitleText,
                      }}
                    >
                      {formUnits[0]?.title || 'PJ. Gudang Farmasi'}
                    </div>
                    <div
                      className="px-2 py-1 text-center text-[10px] font-bold border-b"
                      style={{
                        backgroundColor: formColorConfig.pjBg,
                        borderColor: formColorConfig.cardBorder,
                        color: '#0F172A',
                      }}
                    >
                      {formUnits[0]?.pjName || 'Nama PJ Depo'}
                    </div>
                    <div
                      className="px-2 py-0.5 text-center text-[9px] font-bold uppercase"
                      style={{
                        backgroundColor: formColorConfig.pelaksanaHeaderBg,
                        color: formColorConfig.pelaksanaHeaderText,
                      }}
                    >
                      {formUnits[0]?.pelaksanaLabel || 'PELAKSANA SO'}
                    </div>
                    <div
                      className="px-2 py-1.5 text-center text-[10px] italic space-y-0.5"
                      style={{
                        backgroundColor: formColorConfig.pelaksanaBodyBg,
                        color: '#0F172A',
                      }}
                    >
                      <p>{formUnits[0]?.subGroups[0]?.pelaksana[0]?.name || 'Nama Pelaksana 1'}</p>
                      <p>{formUnits[0]?.subGroups[0]?.pelaksana[1]?.name || 'Nama Pelaksana 2'}</p>
                    </div>
                    <div
                      className="px-2 py-1 text-center border-t"
                      style={{
                        backgroundColor: formColorConfig.orientasiBodyBg,
                        borderColor: formColorConfig.cardBorder,
                      }}
                    >
                      <p
                        className="text-[9px] font-bold"
                        style={{ color: formColorConfig.orientasiTitleText }}
                      >
                        Orientasi
                      </p>
                      <p className="text-[10px] italic text-slate-900">
                        {formUnits[0]?.subGroups[0]?.orientasi[0]?.name || 'Nama Orientasi'}
                      </p>
                    </div>
                  </div>

                  <div
                    className="rounded p-2 border-2"
                    style={{
                      backgroundColor: formColorConfig.noteBg,
                      borderColor: formColorConfig.noteBorder,
                      color: formColorConfig.noteText,
                    }}
                  >
                    <p className="text-[10px] font-extrabold">{formNotesTitle || 'NOTE :'}</p>
                    <p className="text-[9px] italic font-semibold mt-0.5 truncate">
                      {formNotesText.split('\n')[0] || 'Catatan pelaksanaan Stock Opname...'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section D: Daftar Unit / Depo & Personil */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  4. Susunan Unit / Depo, Penanggung Jawab &amp; Personil ({formUnits.length} Unit)
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tambahkan depo/unit dan isi daftar Pelaksana SO maupun Orientasi. Gunakan &ldquo;Tambah Banyak&rdquo; untuk menempel daftar nama sekaligus.
                </p>
              </div>
              <button
                type="button"
                onClick={handleFormAddUnit}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Unit / Depo</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {formUnits.map((unit, uIdx) => (
                <div
                  key={unit.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                      Unit #{uIdx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleFormToggleSplit(unit.id)}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {unit.subGroups.length > 1 ? 'Gabung 1 Kolom' : 'Bagi 2 Sub-Unit (IGD/OK)'}
                      </button>
                      {uIdx > 0 && (
                        <button
                          type="button"
                          onClick={() => handleFormMoveUnit(uIdx, 'up')}
                          title="Geser unit naik"
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {uIdx < formUnits.length - 1 && (
                        <button
                          type="button"
                          onClick={() => handleFormMoveUnit(uIdx, 'down')}
                          title="Geser unit turun"
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {formUnits.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleFormRemoveUnit(unit.id)}
                          title="Hapus unit ini"
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Nama Unit / Depo
                      </label>
                      <input
                        type="text"
                        value={unit.title}
                        onChange={(e) => handleFormUpdateUnit(unit.id, { title: e.target.value })}
                        placeholder="Misal: PJ. Depo IGD"
                        required
                        className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Penanggung Jawab (PJ)
                      </label>
                      <input
                        type="text"
                        list="so-master-employee-list"
                        value={unit.pjName}
                        onChange={(e) => handleFormUpdateUnit(unit.id, { pjName: e.target.value })}
                        placeholder="Opsional (pilih / ketik)"
                        className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Label Bar Pelaksana
                      </label>
                      <input
                        type="text"
                        value={unit.pelaksanaLabel}
                        onChange={(e) =>
                          handleFormUpdateUnit(unit.id, { pelaksanaLabel: e.target.value })
                        }
                        className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Warna Header Khusus Unit
                      </label>
                      <div className="flex items-center gap-2 min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                        <input
                          type="color"
                          value={unit.accentColor || formColorConfig.unitTitleBg}
                          onChange={(e) =>
                            handleFormUpdateUnit(unit.id, {
                              accentColor: e.target.value.toUpperCase(),
                            })
                          }
                          className="w-7 h-5 border-0 bg-transparent p-0 cursor-pointer"
                        />
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 flex-1 truncate">
                          {unit.accentColor || 'Ikuti Tema Utama'}
                        </span>
                        {unit.accentColor && (
                          <button
                            type="button"
                            onClick={() =>
                              handleFormUpdateUnit(unit.id, { accentColor: undefined })
                            }
                            className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Sub-groups within Unit */}
                  <div
                    className={`grid gap-3 ${
                      unit.subGroups.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    {unit.subGroups.map((sg) => {
                      const sgKey = `${unit.id}_${sg.id}`;
                      const isBulk = Boolean(formBulkMode[sgKey]);
                      const orientasiDraft = formDraftOrientasi[sgKey] || {
                        name: '',
                        note: '',
                      };
                      return (
                        <div
                          key={sg.id}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2.5"
                        >
                          {unit.subGroups.length > 1 && (
                            <input
                              type="text"
                              value={sg.title}
                              onChange={(e) =>
                                handleFormUpdateUnit(unit.id, {
                                  subGroups: unit.subGroups.map((item) =>
                                    item.id === sg.id ? { ...item, title: e.target.value } : item
                                  ),
                                })
                              }
                              placeholder="Judul sub-unit (misal: IGD)"
                              className="w-full min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-white"
                            />
                          )}

                          {/* Pelaksana SO list */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                Pelaksana SO ({sg.pelaksana.length})
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setFormBulkMode((prev) => ({ ...prev, [sgKey]: !isBulk }))
                                }
                                className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                              >
                                {isBulk ? 'Input Satuan' : 'Tambah Banyak Sekaligus'}
                              </button>
                            </div>

                            {sg.pelaksana.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {sg.pelaksana.map((mem) => (
                                  <span
                                    key={mem.id}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-[11px] font-medium text-slate-800 dark:text-amber-200"
                                  >
                                    <span>{mem.name}</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleFormRemoveMember(unit.id, sg.id, 'pelaksana', mem.id)
                                      }
                                      className="text-slate-500 hover:text-red-600 cursor-pointer"
                                      aria-label={`Hapus ${mem.name}`}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}

                            {isBulk ? (
                              <div className="space-y-1.5">
                                <textarea
                                  rows={3}
                                  value={formBulkText[sgKey] || ''}
                                  onChange={(e) =>
                                    setFormBulkText((prev) => ({
                                      ...prev,
                                      [sgKey]: e.target.value,
                                    }))
                                  }
                                  placeholder="Ketik atau tempel banyak nama (pisahkan baris atau koma)..."
                                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2 text-xs text-slate-900 dark:text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleFormBulkAddPelaksana(unit.id, sg.id)}
                                  className="px-2.5 py-1 rounded-lg bg-blue-700 text-white text-[11px] font-semibold hover:bg-blue-800 cursor-pointer"
                                >
                                  Tambahkan Daftar Nama
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  list="so-master-employee-list"
                                  value={formDraftPelaksana[sgKey] || ''}
                                  onChange={(e) =>
                                    setFormDraftPelaksana((prev) => ({
                                      ...prev,
                                      [sgKey]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleFormAddMember(unit.id, sg.id, 'pelaksana');
                                    }
                                  }}
                                  placeholder="Tambah nama pelaksana..."
                                  className="flex-1 min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleFormAddMember(unit.id, sg.id, 'pelaksana')}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                                >
                                  + Tambah
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Orientasi list */}
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                            <span className="block text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                              Orientasi ({sg.orientasi.length})
                            </span>
                            {sg.orientasi.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {sg.orientasi.map((mem) => (
                                  <span
                                    key={mem.id}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-[11px] font-medium text-emerald-900 dark:text-emerald-200"
                                  >
                                    <span>
                                      {mem.name}
                                      {mem.scheduleNote ? ` ${mem.scheduleNote}` : ''}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleFormRemoveMember(unit.id, sg.id, 'orientasi', mem.id)
                                      }
                                      className="text-emerald-700 hover:text-red-600 cursor-pointer"
                                      aria-label={`Hapus ${mem.name}`}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                              <input
                                type="text"
                                list="so-master-employee-list"
                                value={orientasiDraft.name}
                                onChange={(e) =>
                                  setFormDraftOrientasi((prev) => ({
                                    ...prev,
                                    [sgKey]: { ...orientasiDraft, name: e.target.value },
                                  }))
                                }
                                placeholder="Nama orientasi..."
                                className="sm:col-span-5 min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                              />
                              <input
                                type="text"
                                value={orientasiDraft.note}
                                onChange={(e) =>
                                  setFormDraftOrientasi((prev) => ({
                                    ...prev,
                                    [sgKey]: { ...orientasiDraft, note: e.target.value },
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleFormAddMember(unit.id, sg.id, 'orientasi');
                                  }
                                }}
                                placeholder="Catatan (misal: ( Sabtu ))"
                                className="sm:col-span-4 min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => handleFormAddMember(unit.id, sg.id, 'orientasi')}
                                className="sm:col-span-3 min-h-[34px] px-2.5 rounded-lg bg-emerald-700 text-white text-[11px] font-semibold hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                              >
                                + Orientasi
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Section E: Catatan Pelaksanaan & Submit */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Judul Kotak Catatan
                </label>
                <input
                  type="text"
                  value={formNotesTitle}
                  onChange={(e) => setFormNotesTitle(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Isi Catatan / NOTE (1 baris per poin)
                </label>
                <textarea
                  rows={4}
                  value={formNotesText}
                  onChange={(e) => setFormNotesText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Disimpan sebagai{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {selectedFormQuarterMeta.title} {formYear}
                </strong>
                . Tata letak akan dirapikan otomatis dan dapat disesuaikan warna maupun posisinya kapan saja.
              </p>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {saving
                    ? 'Menyimpan & Menyusun Bagan...'
                    : formMode === 'edit'
                      ? 'Simpan Perubahan & Susun Bagan'
                      : 'Buat Bagan Otomatis & Simpan ke Triwulan'}
                </span>
              </button>
            </div>
          </section>
        </form>
      ) : !activePlan && innerTab !== 'recap' ? (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Belum ada susunan Stock Opname tersimpan.
          </p>
          {isAdmin && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => openNewFormForQuarter('Q1', currentYear, 'standard')}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Isi Form Stock Opname Baru</span>
              </button>
              <button
                type="button"
                onClick={() => runMutation(() => onSeedDefaultPlan(true))}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Muat Template Stock Opname Maret 2025</span>
              </button>
            </div>
          )}
        </section>
      ) : innerTab === 'board' && activePlan ? (
        /* TAB: BAGAN OTOMATIS & EDITOR NAMA */
        <section className="bg-white dark:bg-slate-900 border-2 border-slate-800 dark:border-slate-700 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs">
          {/* Bagan Title Frame with Active Theme Colors */}
          <div
            style={{
              backgroundColor: activeColors.headerBg,
              borderColor: activeColors.headerBorder,
              color: activeColors.headerText,
            }}
            className="border rounded-lg px-4 py-3 text-center relative"
          >
            <h3 className="text-2xl sm:text-3xl font-extrabold tracking-wide font-display">
              {activePlan.title}
            </h3>
            <p className="mt-0.5 text-sm sm:text-base font-bold tracking-widest">
              {activePlan.periodLabel}
            </p>
            {activeQuarterMeta && (
              <p className="mt-0.5 text-[11px] font-semibold opacity-80">
                {getStockOpnameQuarterLabel(activeQuarterMeta.quarter)} · Tahun{' '}
                {activeQuarterMeta.year}
              </p>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={openMetaModal}
                title="Ubah judul, periode, triwulan, atau Ka. Instalasi"
                style={{ color: activeColors.headerText }}
                className="absolute right-2.5 top-2.5 p-2 rounded-lg opacity-70 hover:opacity-100 hover:bg-black/5 cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2">
              <div className="flex items-center gap-2">
                <Move className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                <span>
                  Seret bagian atas kotak untuk memindahkan posisi, tarik tepi kanan untuk mengubah lebar, atau klik <strong>Warna Bagan</strong> / <strong>Template Tata Letak</strong> di atas.
                </span>
              </div>
              {dragState && (
                <span className="font-mono font-semibold text-blue-700 dark:text-blue-300 tabular-nums">
                  X:{Math.round(dragState.preview.x)} · Y:{Math.round(dragState.preview.y)} · L:
                  {Math.round(dragState.preview.width)}
                </span>
              )}
            </div>
          )}

          {/* Free-Form Movable Canvas Board */}
          <div className="overflow-x-auto pb-2">
            <div
              ref={boardRef}
              className="relative min-w-[940px] w-full rounded-xl bg-white dark:bg-slate-950/60 border border-dashed border-slate-200 dark:border-slate-800"
              style={{ height: `${boardMinHeight}px` }}
            >
              {/* Draggable Ka. Instalasi Card */}
              {(() => {
                const headBox = getResolvedBoxLayout('head');
                const isDraggingHead = dragState?.boxKey === 'head';
                return (
                  <div
                    onPointerDown={(e) => startBoxInteraction(e, 'move', 'head')}
                    style={{
                      left: `${(headBox.x / STOCK_OPNAME_CANVAS_WIDTH) * 100}%`,
                      top: `${headBox.y}px`,
                      width: `${(headBox.width / STOCK_OPNAME_CANVAS_WIDTH) * 100}%`,
                      borderColor: isNameMatch(activePlan.headName)
                        ? '#2563EB'
                        : activeColors.cardBorder,
                    }}
                    className={`group/head absolute rounded-md overflow-hidden border transition-shadow ${
                      isDraggingHead
                        ? 'z-30 ring-2 ring-blue-500 shadow-xl'
                        : topBoxKey === 'head'
                          ? 'z-20'
                          : 'z-10'
                    } ${isNameMatch(activePlan.headName) ? 'ring-2 ring-blue-500' : ''} ${
                      isAdmin ? 'cursor-grab active:cursor-grabbing select-none touch-none' : ''
                    }`}
                  >
                    <div
                      style={{
                        backgroundColor: activeColors.headBg,
                        color: activeColors.headText,
                      }}
                      className="relative px-3 py-1.5 text-center text-xs font-bold"
                    >
                      {isAdmin && (
                        <Move className="w-3 h-3 opacity-50 group-hover/head:opacity-100 absolute left-1.5 top-1/2 -translate-y-1/2" />
                      )}
                      <span className="block text-center">
                        {activePlan.headRoleLabel || 'Ka. Instalasi Farmasi'}
                      </span>
                    </div>
                    <div
                      style={{
                        backgroundColor: activeColors.headSubBg,
                        color: activeColors.headText,
                      }}
                      className="px-3 py-1.5 text-center text-xs italic font-medium"
                    >
                      {activePlan.headName || '-'}
                    </div>
                    {isAdmin && (
                      <div
                        data-no-drag="true"
                        onPointerDown={(e) => startBoxInteraction(e, 'resize', 'head')}
                        title="Tarik untuk mengubah lebar kotak"
                        className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-blue-500/30 transition-colors"
                      />
                    )}
                  </div>
                );
              })()}

              {/* Draggable & Resizable Unit Cards */}
              {activePlan.units.map((unit) => {
                const box = getResolvedBoxLayout('unit', unit);
                const boxKey = `unit_${unit.id}`;
                const isDraggingThis = dragState?.boxKey === boxKey;
                const isSplit = unit.subGroups.length > 1;
                const unitHighlighted =
                  isNameMatch(unit.title) || isNameMatch(unit.pjName);
                const unitHeaderFill = unit.accentColor || activeColors.unitTitleBg;

                return (
                  <article
                    key={unit.id}
                    style={{
                      left: `${(box.x / STOCK_OPNAME_CANVAS_WIDTH) * 100}%`,
                      top: `${box.y}px`,
                      width: `${(box.width / STOCK_OPNAME_CANVAS_WIDTH) * 100}%`,
                      borderColor: unitHighlighted ? '#2563EB' : activeColors.cardBorder,
                      backgroundColor: activeColors.pelaksanaBodyBg,
                    }}
                    className={`group/card absolute rounded-lg overflow-hidden border transition-shadow ${
                      isDraggingThis
                        ? 'z-30 ring-2 ring-blue-500 shadow-xl'
                        : topBoxKey === boxKey
                          ? 'z-20 shadow-sm'
                          : 'z-10'
                    } ${unitHighlighted ? 'ring-2 ring-blue-500/60' : ''}`}
                  >
                    {/* Unit Header */}
                    <div
                      onPointerDown={(e) => startBoxInteraction(e, 'move', 'unit', unit)}
                      style={{
                        backgroundColor: unitHeaderFill,
                        color: activeColors.unitTitleText,
                        borderColor: activeColors.cardBorder,
                      }}
                      className={`relative px-3 py-1.5 flex items-center justify-center border-b ${
                        isAdmin ? 'cursor-grab active:cursor-grabbing select-none touch-none' : ''
                      }`}
                    >
                      {isAdmin && (
                        <Move className="w-3 h-3 opacity-50 group-hover/card:opacity-100 absolute left-1.5 top-1/2 -translate-y-1/2" />
                      )}
                      <h4 className="w-full text-xs font-bold text-center break-words">
                        {unit.title}
                      </h4>
                      {isAdmin && (
                        <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5 bg-white/95 border border-slate-200 rounded-md px-0.5 py-0.5 shadow-sm opacity-0 pointer-events-none group-hover/card:opacity-100 group-hover/card:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity z-20">
                          <button
                            type="button"
                            onClick={() => openEditUnitModal(unit)}
                            title="Edit unit, PJ & warna"
                            className="p-0.5 rounded text-blue-800 hover:bg-sky-100 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleDeleteUnit(unit.id)}
                            title="Hapus unit"
                            className="p-0.5 rounded text-red-700 hover:bg-red-100 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* PJ Name Bar */}
                    {unit.pjName && (
                      <div
                        onPointerDown={(e) => startBoxInteraction(e, 'move', 'unit', unit)}
                        style={{
                          backgroundColor: activeColors.pjBg,
                          borderColor: activeColors.cardBorder,
                        }}
                        className={`px-2.5 py-1 text-center border-b ${
                          isAdmin ? 'cursor-grab active:cursor-grabbing select-none touch-none' : ''
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900 text-center break-words">
                          {unit.pjName}
                        </p>
                      </div>
                    )}

                    {/* PELAKSANA SO Header */}
                    <div
                      onPointerDown={(e) => startBoxInteraction(e, 'move', 'unit', unit)}
                      style={{
                        backgroundColor: activeColors.pelaksanaHeaderBg,
                        color: activeColors.pelaksanaHeaderText,
                      }}
                      className={`px-2 py-1 text-center text-[11px] font-bold tracking-wide uppercase ${
                        isAdmin ? 'cursor-grab active:cursor-grabbing select-none touch-none' : ''
                      }`}
                    >
                      {unit.pelaksanaLabel || 'PELAKSANA SO'}
                    </div>

                    {/* SubGroups Body */}
                    <div
                      style={{ borderColor: activeColors.cardBorder }}
                      className={
                        isSplit
                          ? `grid ${
                              unit.subGroups.length === 2
                                ? 'grid-cols-2'
                                : 'grid-cols-1 sm:grid-cols-2'
                            } divide-x divide-slate-300/70`
                          : ''
                      }
                    >
                      {unit.subGroups.map((sg) => (
                        <div key={sg.id} className="flex flex-col min-w-0">
                          {/* Pelaksana SO List */}
                          <div
                            style={{ backgroundColor: activeColors.pelaksanaBodyBg }}
                            className="px-1.5 py-1.5 space-y-0.5 flex-1"
                          >
                            {isSplit && sg.title && (
                              <p className="text-xs font-extrabold text-slate-900 text-center pb-1">
                                {sg.title}
                              </p>
                            )}
                            {sg.pelaksana.map((mem, mIdx) =>
                              renderMemberRow(
                                unit,
                                sg,
                                'pelaksana',
                                mem,
                                mIdx,
                                sg.pelaksana.length
                              )
                            )}
                            {sg.pelaksana.length === 0 && (
                              <p className="text-[11px] italic text-slate-500 text-center py-1">
                                Belum ada pelaksana
                              </p>
                            )}
                            {renderInlineAddForm(unit, sg, 'pelaksana')}
                          </div>

                          {/* Orientasi List */}
                          {(sg.orientasi.length > 0 || isAdmin) && (
                            <div
                              style={{
                                backgroundColor: activeColors.orientasiBodyBg,
                                borderColor: activeColors.cardBorder,
                              }}
                              className="border-t px-1.5 py-1.5 space-y-0.5"
                            >
                              {sg.orientasi.length > 0 && (
                                <p
                                  style={{ color: activeColors.orientasiTitleText }}
                                  className="text-[11px] font-bold text-center pb-0.5"
                                >
                                  Orientasi
                                </p>
                              )}
                              {sg.orientasi.map((mem, mIdx) =>
                                renderMemberRow(
                                  unit,
                                  sg,
                                  'orientasi',
                                  mem,
                                  mIdx,
                                  sg.orientasi.length
                                )
                              )}
                              {renderInlineAddForm(unit, sg, 'orientasi')}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Right-Edge Width Resize Handle */}
                    {isAdmin && (
                      <div
                        data-no-drag="true"
                        onPointerDown={(e) => startBoxInteraction(e, 'resize', 'unit', unit)}
                        title="Tarik untuk mengubah lebar kotak"
                        className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-blue-500/30 transition-colors"
                      />
                    )}
                  </article>
                );
              })}

              {/* Draggable & Resizable NOTE Box */}
              {(activePlan.notes.length > 0 || isAdmin) &&
                (() => {
                  const notesBox = getResolvedBoxLayout('notes');
                  const isDraggingNotes = dragState?.boxKey === 'notes';
                  return (
                    <div
                      style={{
                        left: `${(notesBox.x / STOCK_OPNAME_CANVAS_WIDTH) * 100}%`,
                        top: `${notesBox.y}px`,
                        width: `${(notesBox.width / STOCK_OPNAME_CANVAS_WIDTH) * 100}%`,
                        backgroundColor: activeColors.noteBg,
                        borderColor: activeColors.noteBorder,
                        color: activeColors.noteText,
                      }}
                      className={`group/notes absolute border-2 rounded-md p-3 space-y-1.5 transition-shadow ${
                        isDraggingNotes
                          ? 'z-30 ring-2 ring-blue-500 shadow-xl'
                          : topBoxKey === 'notes'
                            ? 'z-20'
                            : 'z-10'
                      }`}
                    >
                      <div
                        onPointerDown={(e) => startBoxInteraction(e, 'move', 'notes')}
                        className={`relative flex items-center justify-between gap-2 ${
                          isAdmin ? 'cursor-grab active:cursor-grabbing select-none touch-none' : ''
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          {isAdmin && (
                            <Move className="w-3 h-3 opacity-60 group-hover/notes:opacity-100 shrink-0" />
                          )}
                          <h4 className="text-xs font-extrabold tracking-wide">
                            {activePlan.notesTitle || 'NOTE :'}
                          </h4>
                        </div>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={openMetaModal}
                            title="Edit catatan"
                            className="p-1 rounded text-blue-700 hover:bg-black/5 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {activePlan.notes.length === 0 ? (
                        <p className="text-[11px] italic opacity-60">
                          Belum ada catatan pelaksanaan.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {activePlan.notes.map((line, nIdx) => (
                            <p
                              key={`${nIdx}_${line.slice(0, 12)}`}
                              className="text-[11px] leading-snug font-bold italic break-words"
                            >
                              {line}
                            </p>
                          ))}
                        </div>
                      )}
                      {isAdmin && (
                        <div
                          data-no-drag="true"
                          onPointerDown={(e) => startBoxInteraction(e, 'resize', 'notes')}
                          title="Tarik untuk mengubah lebar kotak"
                          className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-blue-500/30 transition-colors"
                        />
                      )}
                    </div>
                  );
                })()}
            </div>
          </div>

          {/* Bagan Bottom Footer Label */}
          <div className="pt-2 flex items-center justify-between text-xs">
            <span className="font-bold italic text-slate-900 dark:text-slate-200">
              {activePlan.footerLabel}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {activeBoardRecapSummary.totalUnits} unit ·{' '}
              {activeBoardRecapSummary.uniquePersonnelCount} personil unik
            </span>
          </div>
        </section>
      ) : (
        /* TAB: REKAPITULASI PER TRIWULAN (Q1–Q4) */
        <section className="space-y-4">
          {/* Quarterly Folder / Overview Cards */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Arsip &amp; Rekapitulasi Per Triwulan
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Klik salah satu Triwulan untuk memfilter, meninjau daftar periode tersimpan, atau mengunduh Excel rekap triwulan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter Tahun Rekap"
                  value={recapYear}
                  onChange={(e) =>
                    setRecapYear(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                  }
                  className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="ALL">Semua Tahun</option>
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      Tahun {yr}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setRecapScope('active')}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                    recapScope === 'active'
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  Periode Aktif
                </button>
                <button
                  type="button"
                  onClick={() => setRecapScope('all')}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                    recapScope === 'all'
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  Gabungan Semua Triwulan
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {quarterBuckets.map((qb) => {
                const isSelected = recapScope === qb.id;
                const targetYearForNew = recapYear === 'ALL' ? currentYear : recapYear;
                return (
                  <div
                    key={qb.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setRecapScope(qb.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setRecapScope(qb.id);
                      }
                    }}
                    className={`rounded-xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/35 ring-2 ring-blue-600/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {qb.shortLabel}
                        </span>
                        <span className="text-xs font-extrabold text-blue-700 dark:text-blue-400 tabular-nums">
                          {qb.plans.length} Periode
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {qb.monthsLabel}
                      </p>
                    </div>

                    {qb.plans.length > 0 ? (
                      <div className="space-y-1 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                        {qb.plans.slice(0, 3).map((p) => (
                          <p
                            key={p.id}
                            className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate"
                          >
                            • {p.periodLabel}
                          </p>
                        ))}
                        {qb.plans.length > 3 && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            +{qb.plans.length - 3} periode lainnya
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400">Belum ada data</span>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openNewFormForQuarter(qb.id, targetYearForNew, 'standard');
                            }}
                            className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                          >
                            + Isi Form
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Saved Plans inside Selected Quarter / Scope */}
            {recapPlans.length > 0 ? (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Periode Tersimpan dalam Cakupan: {recapScopeTitle} ({recapPlans.length})
                  </span>
                  <button
                    type="button"
                    disabled={downloadingQuarterExcel || downloadingExcel}
                    onClick={handleDownloadQuarterlyExcel}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>
                      {downloadingQuarterExcel || downloadingExcel
                        ? 'Membuat Excel...'
                        : 'Unduh Excel Rekap Triwulan'}
                    </span>
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {recapPlans.map((p) => {
                    const qy = inferStockOpnameQuarterAndYear(p.periodLabel, p.quarter, p.year);
                    const pColors = resolveStockOpnameColors(p.colorConfig);
                    return (
                      <div
                        key={p.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex flex-col gap-0.5 shrink-0">
                            <span
                              className="w-4 h-2.5 rounded-t-xs border border-slate-300"
                              style={{ backgroundColor: pColors.unitTitleBg }}
                            />
                            <span
                              className="w-4 h-2.5 rounded-b-xs"
                              style={{ backgroundColor: pColors.pelaksanaHeaderBg }}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {p.title} — {p.periodLabel}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {qy.quarter} {qy.year} · {p.units.length} unit
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPlanId(p.id);
                              setInnerTab('board');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                          >
                            Buka Bagan
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPlanId(p.id);
                                loadPlanIntoForm(p, 'edit');
                              }}
                              title="Edit di Form Isian"
                              className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 hover:border-blue-500 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center space-y-2.5">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Belum ada data Stock Opname tersimpan untuk {recapScopeTitle}.
                </p>
                {isAdmin && recapScope !== 'active' && recapScope !== 'all' && (
                  <button
                    type="button"
                    onClick={() =>
                      openNewFormForQuarter(
                        recapScope,
                        recapYear === 'ALL' ? currentYear : recapYear,
                        'standard'
                      )
                    }
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      Buat Stock Opname {getStockOpnameQuarterLabel(recapScope)}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* KPI Strip */}
          {recapPlans.length > 0 && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Unit / Depo
                  </p>
                  <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {recapSummary.totalUnits}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Personil Unik
                  </p>
                  <p className="mt-1 text-2xl font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                    {recapSummary.uniquePersonnelCount}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Penanggung Jawab
                  </p>
                  <p className="mt-1 text-2xl font-bold text-sky-700 dark:text-sky-400 tabular-nums">
                    {recapSummary.totalPjSlots}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Pelaksana SO
                  </p>
                  <p className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                    {recapSummary.totalPelaksanaSlots}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Orientasi
                  </p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {recapSummary.totalOrientasiSlots}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Total Penugasan
                  </p>
                  <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {recapSummary.totalAssignmentsCount}
                  </p>
                </div>
              </div>

              {/* Recap Table Controls */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRecapSubView('person')}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        recapSubView === 'person'
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Rekap Per Nama Pegawai ({recapSummary.personRows.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecapSubView('unit')}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        recapSubView === 'unit'
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Rekap Per Unit / Depo ({recapSummary.unitRows.length})</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={recapSearch}
                        onChange={(e) => setRecapSearch(e.target.value)}
                        placeholder={
                          recapSubView === 'person'
                            ? 'Cari nama atau unit...'
                            : 'Cari unit atau personil...'
                        }
                        className="min-h-[38px] w-52 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    {recapSubView === 'person' && (
                      <select
                        aria-label="Filter peran"
                        value={recapRoleFilter}
                        onChange={(e) => setRecapRoleFilter(e.target.value as RecapRoleFilter)}
                        className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        <option value="ALL">Semua Peran</option>
                        <option value="PJ">Penanggung Jawab (PJ)</option>
                        <option value="Pelaksana SO">Pelaksana SO</option>
                        <option value="Orientasi">Orientasi</option>
                        <option value="Ka. Instalasi">Ka. Instalasi</option>
                        <option value="MULTI">Multi-Tugas (&gt;1 penugasan)</option>
                      </select>
                    )}

                    <button
                      type="button"
                      disabled={downloadingJpg}
                      onClick={() =>
                        handleDownloadJpg(recapSubView === 'person' ? 'person' : 'unit', true)
                      }
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FileImage className="w-3.5 h-3.5" />
                      <span>
                        {downloadingJpg
                          ? 'Membuat JPG...'
                          : recapSubView === 'person'
                            ? 'Unduh JPG Pegawai'
                            : 'Unduh JPG Unit'}
                      </span>
                    </button>
                  </div>
                </div>

                {recapSubView === 'person' ? (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200">
                          <th className="py-2.5 px-3 font-bold w-10 text-center">No</th>
                          <th className="py-2.5 px-3 font-bold text-center">Nama Pegawai</th>
                          <th className="py-2.5 px-3 font-bold text-center">Tugas</th>
                          <th className="py-2.5 px-3 font-bold">Peran</th>
                          <th className="py-2.5 px-3 font-bold">Unit / Depo &amp; Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredPersonRows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-6 px-4 text-center text-slate-500 dark:text-slate-400"
                            >
                              Tidak ada data personil yang cocok dengan filter.
                            </td>
                          </tr>
                        ) : (
                          filteredPersonRows.map((row, idx) => (
                            <tr
                              key={row.key}
                              className={
                                row.assignmentCount > 1
                                  ? 'bg-amber-50/40 dark:bg-amber-950/15'
                                  : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                              }
                            >
                              <td className="py-2.5 px-3 text-center tabular-nums text-slate-500 dark:text-slate-400">
                                {idx + 1}
                              </td>
                              <td className="py-2.5 px-3 text-center font-semibold text-slate-900 dark:text-white">
                                {row.displayName}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono font-bold tabular-nums text-slate-800 dark:text-slate-200">
                                {row.assignmentCount}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex flex-wrap gap-1">
                                  {row.roles.map((role) => (
                                    <span
                                      key={role}
                                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                        role === 'PJ'
                                          ? 'bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300'
                                          : role === 'Orientasi'
                                            ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                                            : role === 'Ka. Instalasi'
                                              ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                                              : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                                      }`}
                                    >
                                      {role}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                                <ul className="space-y-0.5">
                                  {row.assignments.map((a, aIdx) => (
                                    <li key={`${a.unitId}_${a.role}_${aIdx}`}>
                                      <span className="font-semibold text-slate-900 dark:text-white">
                                        {a.role}
                                      </span>{' '}
                                      · {a.unitTitle}
                                      {a.subGroupTitle ? ` (${a.subGroupTitle})` : ''}
                                      {recapPlans.length > 1 ? ` · ${a.periodLabel}` : ''}
                                      {a.scheduleNote ? ` — ${a.scheduleNote}` : ''}
                                    </li>
                                  ))}
                                </ul>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200">
                          <th className="py-2.5 px-3 font-bold w-10 text-center">No</th>
                          <th className="py-2.5 px-3 font-bold w-14 text-center">Kolom</th>
                          <th className="py-2.5 px-3 font-bold text-center">Unit / Seksi</th>
                          <th className="py-2.5 px-3 font-bold text-center">Penanggung Jawab</th>
                          <th className="py-2.5 px-3 font-bold text-center">Pelaksana</th>
                          <th className="py-2.5 px-3 font-bold text-center">Orientasi</th>
                          <th className="py-2.5 px-3 font-bold text-center">Unik</th>
                          <th className="py-2.5 px-3 font-bold">Daftar Personil</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredUnitRows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={8}
                              className="py-6 px-4 text-center text-slate-500 dark:text-slate-400"
                            >
                              Tidak ada unit yang cocok dengan pencarian.
                            </td>
                          </tr>
                        ) : (
                          filteredUnitRows.map((ur, idx) => (
                            <tr
                              key={`${ur.unitId}_${idx}`}
                              className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                            >
                              <td className="py-2.5 px-3 text-center tabular-nums text-slate-500 dark:text-slate-400">
                                {idx + 1}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {ur.columnIndex}
                              </td>
                              <td className="py-2.5 px-3 text-center font-semibold text-slate-900 dark:text-white">
                                {ur.unitTitle}
                                {ur.subGroupLabels.length > 0 && (
                                  <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                    Sub: {ur.subGroupLabels.join(' · ')}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center font-medium text-slate-800 dark:text-slate-200">
                                {ur.pjName}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono font-bold tabular-nums text-amber-700 dark:text-amber-400">
                                {ur.pelaksanaCount}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                                {ur.orientasiCount}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono font-bold tabular-nums text-blue-700 dark:text-blue-400">
                                {ur.uniquePeopleCount}
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 leading-relaxed">
                                {[
                                  ...ur.pelaksanaNames,
                                  ...ur.orientasiNames.map((n) => `Orientasi: ${n}`),
                                ].join(', ') || '-'}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {/* Modal: Edit Header & Catatan (NOTE) */}
      {showMetaModal && activePlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowMetaModal(false)}
        >
          <form
            onSubmit={handleSaveMeta}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Edit Header, Triwulan &amp; NOTE
              </h3>
              <button
                type="button"
                onClick={() => setShowMetaModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Judul Bagan
                </label>
                <input
                  type="text"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  required
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Periode / Bulan
                </label>
                <input
                  type="text"
                  value={metaPeriodLabel}
                  onChange={(e) => setMetaPeriodLabel(e.target.value)}
                  required
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Triwulan
                </label>
                <select
                  value={metaQuarter}
                  onChange={(e) => setMetaQuarter(e.target.value as StockOpnameQuarter)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {STOCK_OPNAME_QUARTERS.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tahun
                </label>
                <input
                  type="number"
                  min={2020}
                  max={2099}
                  value={metaYear}
                  onChange={(e) => setMetaYear(Number(e.target.value) || currentYear)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Jabatan Pimpinan
                </label>
                <input
                  type="text"
                  value={metaHeadRoleLabel}
                  onChange={(e) => setMetaHeadRoleLabel(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Ka. Instalasi
                </label>
                <input
                  type="text"
                  list="so-master-employee-list"
                  value={metaHeadName}
                  onChange={(e) => setMetaHeadName(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Judul Kotak Catatan
                </label>
                <input
                  type="text"
                  value={metaNotesTitle}
                  onChange={(e) => setMetaNotesTitle(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Posisi Kolom Catatan
                </label>
                <select
                  value={metaNotesColumnIndex}
                  onChange={(e) =>
                    setMetaNotesColumnIndex(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value={1}>Kolom 1</option>
                  <option value={2}>Kolom 2</option>
                  <option value={3}>Kolom 3</option>
                  <option value={4}>Kolom 4</option>
                  <option value={5}>Kolom 5</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Isi Catatan / NOTE (1 baris per poin)
              </label>
              <textarea
                rows={4}
                value={metaNotesText}
                onChange={(e) => setMetaNotesText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Teks Kaki Bagan (Footer)
              </label>
              <input
                type="text"
                value={metaFooterLabel}
                onChange={(e) => setMetaFooterLabel(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowMetaModal(false)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-4 rounded-xl bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Tambah / Edit Unit / Seksi */}
      {unitModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setUnitModalMode(null)}
        >
          <form
            onSubmit={handleSaveUnitModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {unitModalMode === 'create' ? 'Tambah Unit / Seksi Baru' : 'Edit Unit & PJ'}
              </h3>
              <button
                type="button"
                onClick={() => setUnitModalMode(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Unit / Seksi
                </label>
                <input
                  type="text"
                  value={unitTitle}
                  onChange={(e) => setUnitTitle(e.target.value)}
                  placeholder="Contoh: PJ. Depo Melati atau Seksi Akomodasi"
                  required
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Penanggung Jawab (PJ) — Opsional
                </label>
                <input
                  type="text"
                  list="so-master-employee-list"
                  value={unitPjName}
                  onChange={(e) => setUnitPjName(e.target.value)}
                  placeholder="Kosongkan jika tidak memakai baris PJ"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kolom Bagan
                  </label>
                  <select
                    value={unitColumnIndex}
                    onChange={(e) =>
                      setUnitColumnIndex(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value={1}>Kolom 1</option>
                    <option value={2}>Kolom 2</option>
                    <option value={3}>Kolom 3</option>
                    <option value={4}>Kolom 4</option>
                    <option value={5}>Kolom 5</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Label Pelaksana
                  </label>
                  <input
                    type="text"
                    value={unitPelaksanaLabel}
                    onChange={(e) => setUnitPelaksanaLabel(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Warna Header Unit (Opsional)
                </label>
                <div className="flex items-center gap-2 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <input
                    type="color"
                    value={unitAccentColor || activeColors.unitTitleBg}
                    onChange={(e) => setUnitAccentColor(e.target.value.toUpperCase())}
                    className="w-7 h-6 border-0 bg-transparent p-0 cursor-pointer"
                  />
                  <span className="text-xs text-slate-600 dark:text-slate-300 flex-1">
                    {unitAccentColor || 'Ikuti Warna Tema Bagan'}
                  </span>
                  {unitAccentColor && (
                    <button
                      type="button"
                      onClick={() => setUnitAccentColor('')}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Sub-Kelompok (Opsional, misal: IGD &amp; OK)
                  </label>
                  <button
                    type="button"
                    onClick={() => setUnitSubGroupTitles((prev) => [...prev, ''])}
                    className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    + Bagi Kolom
                  </button>
                </div>
                <div className="space-y-1.5">
                  {unitSubGroupTitles.map((sgTitle, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={sgTitle}
                        onChange={(e) =>
                          setUnitSubGroupTitles((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v))
                          )
                        }
                        placeholder={
                          unitSubGroupTitles.length > 1
                            ? `Nama Sub-Unit ${idx + 1} (misal: IGD)`
                            : 'Kosongkan untuk 1 daftar standar'
                        }
                        className="flex-1 min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      {unitSubGroupTitles.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setUnitSubGroupTitles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUnitModalMode(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || !unitTitle.trim()}
                className="min-h-[40px] px-4 rounded-xl bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Unit'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Rekomendasi Template Tata Letak */}
      {showTemplateModal && activePlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="so-template-modal-title"
          onClick={() => setShowTemplateModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <LayoutTemplate className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                  <h3
                    id="so-template-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-white"
                  >
                    Rekomendasi Template Tata Letak Bagan
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Menata posisi, lebar kolom, dan catatan secara otomatis agar rapi di kanvas, Pratinjau, PDF, dan Excel tanpa mengubah nama personil maupun unit.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                aria-label="Tutup modal rekomendasi template"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5">
                <span className="font-medium">
                  Periode aktif:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {activePlan.periodLabel}
                  </strong>
                </span>
                <span className="tabular-nums text-slate-500 dark:text-slate-400">
                  {activePlan.units.length} unit · {activeBoardRecapSummary.uniquePersonnelCount}{' '}
                  personil unik
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {STOCK_OPNAME_LAYOUT_TEMPLATES.map((tpl) => {
                  const isRecommended = tpl.id === recommendedTemplateId;
                  const isSelected = tpl.id === selectedTemplateId;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedTemplateId(tpl.id)}
                      className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                        isSelected
                          ? 'border-blue-600 dark:border-blue-500 bg-blue-50/40 dark:bg-blue-950/30 ring-2 ring-blue-600/20'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-2">
                          {renderTemplateSchematicSvg(tpl.id)}
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                              {tpl.name}
                            </h4>
                            {isSelected && (
                              <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            {tpl.subtitle}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                            {tpl.description}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tpl.idealFor}
                        </span>
                        {isRecommended && (
                          <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 whitespace-nowrap shrink-0">
                            Rekomendasi
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Setelah diterapkan, kotak tetap bisa digeser manual atau diubah lebarnya sesuai kebutuhan.
              </p>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setShowTemplateModal(false)}
                  className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={saving || activePlan.units.length === 0}
                  onClick={() => handleApplyLayoutTemplate(selectedTemplateId)}
                  className="min-h-[38px] px-4 rounded-xl bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {saving ? 'Menerapkan...' : 'Terapkan ke Bagan'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showDownloadPreview && activePlan && (
        <StockOpnamePreviewModal
          plan={activePlan}
          downloadingPdf={downloadingPdf}
          downloadingExcel={downloadingExcel}
          downloadingJpg={downloadingJpg}
          initialFormat={previewInitialFormat}
          onDownloadPdf={handleDownloadPdf}
          onDownloadExcel={handleDownloadExcel}
          onDownloadAllJpg={() => handleDownloadJpg('all')}
          onClose={() => setShowDownloadPreview(false)}
        />
      )}
    </div>
  );
};
