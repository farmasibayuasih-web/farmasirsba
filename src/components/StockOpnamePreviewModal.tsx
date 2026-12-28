import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  ZoomIn,
  ZoomOut,
  Maximize2,
  X,
  Eye,
} from 'lucide-react';
import {
  computeStockOpnameRecap,
  getStockOpnameQuarterLabel,
  inferStockOpnameQuarterAndYear,
  resolveStockOpnameColors,
  type StockOpnamePlanItem,
  type StockOpnameUnit,
} from '../types/vault';
import {
  downloadAllStockOpnameJpg,
  downloadJpgDataUrl,
  renderStockOpnameBaganJpgDataUrl,
  renderStockOpnameRecapPersonJpgDataUrl,
  renderStockOpnameRecapUnitJpgDataUrl,
} from '../lib/stockOpnameJpg';

interface StockOpnamePreviewModalProps {
  plan: StockOpnamePlanItem;
  downloadingPdf: boolean;
  downloadingExcel: boolean;
  downloadingJpg?: boolean;
  initialFormat?: 'pdf' | 'excel' | 'jpg';
  onDownloadPdf: () => void;
  onDownloadExcel: () => void;
  onDownloadAllJpg?: () => void;
  onClose: () => void;
}

type PreviewFormat = 'pdf' | 'excel' | 'jpg';
type PdfPageFilter = 'all' | 1 | 2 | 3;
type ExcelSheetTab = 'bagan' | 'detail' | 'person' | 'unit';
type JpgSheetTab = 'bagan' | 'unit' | 'person';

const A4_W = 842;
const A4_H = 595;

function measureUnitHeight(unit: StockOpnameUnit, u = 1): number {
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
}

function measureNotesLogicalHeight(notes: string[], bwLogical: number): number {
  if (notes.length === 0) return 0;
  const charsPerLine = Math.max(24, Math.floor((bwLogical - 22) / 5.4));
  let h = 34;
  for (const line of notes) {
    const wrappedLines = Math.max(1, Math.ceil((line || '').length / charsPerLine));
    h += wrappedLines * 16 + 5;
  }
  return Math.max(82, h + 10);
}

function measureNotesPdfHeight(notes: string[], bw: number, u = 0.67): number {
  if (notes.length === 0) return 0;
  const pad = 10 * u;
  const charsPerLine = Math.max(20, Math.floor((bw - pad * 2) / (5.3 * u)));
  let h = 26 * u;
  for (const line of notes) {
    const wrappedLines = Math.max(1, Math.ceil((line || '').length / charsPerLine));
    h += wrappedLines * (12.2 * u) + 4.2 * u;
  }
  return Math.max(44 * u, h + 9 * u);
}

export const StockOpnamePreviewModal: React.FC<StockOpnamePreviewModalProps> = ({
  plan,
  downloadingPdf,
  downloadingExcel,
  downloadingJpg = false,
  initialFormat = 'pdf',
  onDownloadPdf,
  onDownloadExcel,
  onDownloadAllJpg,
  onClose,
}) => {
  const [format, setFormat] = useState<PreviewFormat>(initialFormat);
  const [pdfPageFilter, setPdfPageFilter] = useState<PdfPageFilter>('all');
  const [excelSheet, setExcelSheet] = useState<ExcelSheetTab>('bagan');
  const [jpgSheet, setJpgSheet] = useState<JpgSheetTab>('bagan');
  const [localDownloadingJpg, setLocalDownloadingJpg] = useState(false);
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(860);

  useEffect(() => {
    const updateWidth = () => {
      if (viewportRef.current) {
        setContainerWidth(Math.max(320, viewportRef.current.clientWidth - 48));
      }
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const recap = useMemo(() => computeStockOpnameRecap([plan]), [plan]);
  const colors = useMemo(() => resolveStockOpnameColors(plan.colorConfig), [plan.colorConfig]);
  const quarterInfo = useMemo(
    () => inferStockOpnameQuarterAndYear(plan.periodLabel, plan.quarter, plan.year),
    [plan.periodLabel, plan.quarter, plan.year]
  );
  const quarterLabel = useMemo(
    () => `${getStockOpnameQuarterLabel(quarterInfo.quarter)} ${quarterInfo.year}`,
    [quarterInfo]
  );

  const slug = useMemo(
    () =>
      plan.periodLabel
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'periode',
    [plan.periodLabel]
  );

  const effectiveZoom = useMemo(() => {
    if (zoomMode === 'fit') {
      return Math.min(1.18, Math.max(0.36, containerWidth / A4_W));
    }
    return zoomMode;
  }, [containerWidth, zoomMode]);

  const activeJpgDataUrl = useMemo(() => {
    if (format !== 'jpg') return '';
    try {
      if (jpgSheet === 'bagan') return renderStockOpnameBaganJpgDataUrl(plan);
      if (jpgSheet === 'unit') return renderStockOpnameRecapUnitJpgDataUrl(plan, recap);
      return renderStockOpnameRecapPersonJpgDataUrl(plan, recap);
    } catch {
      return '';
    }
  }, [format, jpgSheet, plan, recap]);

  const activeJpgFilename = useMemo(() => {
    if (jpgSheet === 'bagan') return `stock-opname-bagan-${slug}.jpg`;
    if (jpgSheet === 'unit') return `stock-opname-rekap-unit-${slug}.jpg`;
    return `stock-opname-rekap-pegawai-${slug}.jpg`;
  }, [jpgSheet, slug]);

  const handleDownloadActiveJpg = async () => {
    setLocalDownloadingJpg(true);
    try {
      const dataUrl =
        activeJpgDataUrl ||
        (jpgSheet === 'bagan'
          ? renderStockOpnameBaganJpgDataUrl(plan)
          : jpgSheet === 'unit'
            ? renderStockOpnameRecapUnitJpgDataUrl(plan, recap)
            : renderStockOpnameRecapPersonJpgDataUrl(plan, recap));
      await downloadJpgDataUrl(dataUrl, activeJpgFilename);
    } finally {
      setLocalDownloadingJpg(false);
    }
  };

  const handleDownloadAllModalJpg = async () => {
    if (onDownloadAllJpg) {
      onDownloadAllJpg();
      return;
    }
    setLocalDownloadingJpg(true);
    try {
      await downloadAllStockOpnameJpg(plan, recap);
    } finally {
      setLocalDownloadingJpg(false);
    }
  };

  // Compute PDF Page 1 Layout identically to buildStockOpnamePdfBuffer
  const pdfPage1Layout = useMemo(() => {
    const frameX = 18;
    const frameY = 16;
    const frameW = A4_W - 36;
    const frameH = A4_H - 32;
    const innerX = frameX + 12;
    const innerW = frameW - 24;
    const headerBoxH = 44;
    const boardTopY = frameY + 11 + headerBoxH + 8;
    const maxColY = frameY + frameH - 22;

    const hasCustomLayout =
      Boolean(plan.headPos) ||
      Boolean(plan.notesPos) ||
      plan.units.some((u) => typeof u.posX === 'number' && typeof u.posY === 'number');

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
        unit?: StockOpnameUnit;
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
          h: measureUnitHeight(u, 1),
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
          h: measureNotesLogicalHeight(plan.notes, notesOrigBox.w),
        });
      }

      itemsToCompact.sort((a, b) => a.origY - b.origY || a.x - b.x);
      const settled: CompactBox[] = [];
      for (const item of itemsToCompact) {
        let nextY = item.origY;
        let minSafeY = 0;
        let tightPullY: number | null = null;
        let maxPrevOrigY = -1;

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

      const availBoardH = maxColY - boardTopY;
      const uniformScale = Math.min(innerW / maxLogicalX, availBoardH / maxLogicalY);
      const offsetX = innerX + Math.max(0, (innerW - maxLogicalX * uniformScale) / 2);

      const placedUnits = resolvedUnits.map((r) => ({
        unit: r.unit!,
        x: offsetX + r.x * uniformScale,
        y: boardTopY + r.y * uniformScale,
        w: Math.max(95, r.w * uniformScale),
        s: uniformScale,
      }));

      const notesW = resolvedNotes ? Math.max(115, resolvedNotes.w * uniformScale) : 0;
      const notesY = resolvedNotes ? boardTopY + resolvedNotes.y * uniformScale : 0;
      const placedNotes = resolvedNotes
        ? {
            x: offsetX + resolvedNotes.x * uniformScale,
            y: notesY,
            w: notesW,
            maxH: Math.max(24, maxColY - notesY),
            s: uniformScale,
          }
        : null;

      return {
        frameX,
        frameY,
        frameW,
        frameH,
        innerX,
        innerW,
        headerY: frameY + 11,
        headerBoxH,
        kaBox: {
          x: offsetX + headBox.x * uniformScale,
          y: boardTopY + headBox.y * uniformScale,
          w: Math.max(120, headBox.w * uniformScale),
          s: uniformScale,
        },
        placedUnits,
        placedNotes,
      };
    }

    // Default 5-column proportional layout [208, 204, 256, 200, 196]
    const kaBoxW = 200;
    const kaBoxX = frameX + (frameW - kaBoxW) / 2;
    const kaBoxY = boardTopY;
    const colsStartY = kaBoxY + 38;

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

    const unitsByCol = new Map<number, StockOpnameUnit[]>();
    for (let c = 1; c <= 5; c += 1) unitsByCol.set(c, []);
    for (const u of [...plan.units].sort(
      (a, b) => a.columnIndex - b.columnIndex || a.order - b.order
    )) {
      unitsByCol.get(u.columnIndex)?.push(u);
    }

    const availColsH = maxColY - colsStartY;
    const baseU = 0.64;
    let maxColH = 0;
    for (let c = 1; c <= 5; c += 1) {
      const colUnits = unitsByCol.get(c) || [];
      let ch = 0;
      for (const unit of colUnits) {
        ch += measureUnitHeight(unit, baseU) + 10 * baseU;
      }
      if (plan.notesColumnIndex === c && plan.notes.length > 0) {
        ch += measureNotesPdfHeight(plan.notes, colWidths[c as 1 | 2 | 3 | 4 | 5], baseU);
      }
      if (ch > maxColH) maxColH = ch;
    }
    const colU = maxColH > availColsH ? Math.max(0.38, baseU * ((availColsH - 4) / maxColH)) : baseU;

    const placedUnits: Array<{
      unit: StockOpnameUnit;
      x: number;
      y: number;
      w: number;
      s: number;
    }> = [];
    let placedNotes: {
      x: number;
      y: number;
      w: number;
      maxH: number;
      s: number;
    } | null = null;

    let curX = innerX;
    for (let c = 1; c <= 5; c += 1) {
      const cw = colWidths[c as 1 | 2 | 3 | 4 | 5];
      let cy = colsStartY;
      const colUnits = unitsByCol.get(c) || [];
      for (const unit of colUnits) {
        placedUnits.push({ unit, x: curX, y: cy, w: cw, s: colU });
        cy += measureUnitHeight(unit, colU) + 14 * colU;
      }
      if (plan.notesColumnIndex === c && plan.notes.length > 0) {
        placedNotes = {
          x: curX,
          y: cy,
          w: cw,
          maxH: Math.max(20, maxColY - cy),
          s: colU,
        };
      }
      curX += cw + colGap;
    }

    return {
      frameX,
      frameY,
      frameW,
      frameH,
      innerX,
      innerW,
      headerY: frameY + 11,
      headerBoxH,
      kaBox: { x: kaBoxX, y: kaBoxY, w: kaBoxW, s: 0.65 },
      placedUnits,
      placedNotes,
    };
  }, [plan]);

  // Compute Excel Sheet 1 dynamic visual columns matching server.ts
  const excelVisualCols = useMemo(() => {
    const hasCustomLayout =
      Boolean(plan.headPos) ||
      Boolean(plan.notesPos) ||
      plan.units.some((u) => typeof u.posX === 'number' && typeof u.posY === 'number');

    interface VisualRowItem {
      kind: 'single-unit' | 'side-units' | 'notes';
      units?: StockOpnameUnit[];
    }
    const cols: Array<{ items: VisualRowItem[] }> = [];

    if (hasCustomLayout) {
      interface RawItem {
        kind: 'unit' | 'notes';
        unit?: StockOpnameUnit;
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
        const items: VisualRowItem[] = [];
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
        cols.push({ items });
      }
    } else {
      for (let c = 1; c <= 5; c += 1) {
        const colUnits = [...plan.units]
          .filter((u) => u.columnIndex === c)
          .sort((a, b) => a.order - b.order);
        const items: VisualRowItem[] = colUnits.map((u) => ({
          kind: 'single-unit',
          units: [u],
        }));
        if (plan.notesColumnIndex === c && plan.notes.length > 0) {
          items.push({ kind: 'notes' });
        }
        cols.push({ items });
      }
    }
    return cols;
  }, [plan]);

  const excelDetailRows = useMemo(() => {
    const rows: Array<{
      no: number;
      col: number;
      unit: string;
      pj: string;
      subUnit: string;
      role: 'Pelaksana SO' | 'Orientasi';
      name: string;
      note: string;
    }> = [];
    let seq = 1;
    for (const unit of [...plan.units].sort(
      (a, b) => a.columnIndex - b.columnIndex || a.order - b.order
    )) {
      for (const sg of unit.subGroups) {
        for (const mem of sg.pelaksana) {
          rows.push({
            no: seq++,
            col: unit.columnIndex,
            unit: unit.title,
            pj: unit.pjName || '-',
            subUnit: sg.title || '-',
            role: 'Pelaksana SO',
            name: mem.name,
            note: mem.scheduleNote || '-',
          });
        }
        for (const mem of sg.orientasi) {
          rows.push({
            no: seq++,
            col: unit.columnIndex,
            unit: unit.title,
            pj: unit.pjName || '-',
            subUnit: sg.title || '-',
            role: 'Orientasi',
            name: mem.name,
            note: mem.scheduleNote || '-',
          });
        }
      }
    }
    return rows;
  }, [plan.units]);

  const renderPdfUnitCard = (item: {
    unit: StockOpnameUnit;
    x: number;
    y: number;
    w: number;
    s: number;
  }) => {
    const { unit, x, y, w, s: u } = item;
    const groups =
      unit.subGroups.length > 0
        ? unit.subGroups
        : [{ id: 'g', title: '', pelaksana: [], orientasi: [] }];
    const isSplit = groups.length > 1;
    const titleH = 26 * u;
    const pjH = 24 * u;
    const pelHeadH = 22 * u;
    const radius = Math.max(2.5, Math.min(5, 5.5 * u));

    return (
      <div
        key={unit.id}
        style={{
          position: 'absolute',
          left: `${x}px`,
          top: `${y}px`,
          width: `${w}px`,
          border: `0.75px solid ${colors.cardBorder}`,
          borderRadius: `${radius}px`,
          boxSizing: 'border-box',
          backgroundColor: colors.pelaksanaBodyBg,
          overflow: 'hidden',
        }}
      >
        {/* Title Bar */}
        <div
          style={{
            height: `${titleH}px`,
            backgroundColor: unit.accentColor || colors.unitTitleBg,
            borderBottom: `0.5px solid ${colors.cardBorder}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0 4px',
            fontSize: `${11.2 * u}px`,
            fontWeight: 700,
            color: colors.unitTitleText,
            lineHeight: 1.05,
            textAlign: 'center',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
          }}
        >
          {unit.title}
        </div>

        {/* PJ Bar */}
        {unit.pjName && unit.pjName.trim() && (
          <div
            style={{
              height: `${pjH}px`,
              backgroundColor: colors.pjBg,
              borderBottom: `0.5px solid ${colors.cardBorder}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 4px',
              fontSize: `${10.8 * u}px`,
              fontWeight: 700,
              color: '#0F172A',
              lineHeight: 1.05,
              textAlign: 'center',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
            }}
          >
            {unit.pjName}
          </div>
        )}

        {/* PELAKSANA SO Header */}
        <div
          style={{
            height: `${pelHeadH}px`,
            backgroundColor: colors.pelaksanaHeaderBg,
            display: 'grid',
            gridTemplateColumns: `repeat(${groups.length}, minmax(0, 1fr))`,
          }}
        >
          {groups.map((sg, idx) => (
            <div
              key={sg.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: colors.pelaksanaHeaderText,
                fontSize: `${10 * u}px`,
                fontWeight: 700,
                borderLeft: isSplit && idx > 0 ? '0.5px solid rgba(255,255,255,0.45)' : undefined,
                textAlign: 'center',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                padding: '0 3px',
              }}
            >
              {unit.pelaksanaLabel || 'PELAKSANA SO'}
            </div>
          ))}
        </div>

        {/* SubGroups */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${groups.length}, minmax(0, 1fr))`,
            alignItems: 'stretch',
          }}
        >
          {groups.map((sg, idx) => (
            <div
              key={sg.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: colors.pelaksanaBodyBg,
                borderLeft: isSplit && idx > 0 ? `0.5px solid ${colors.cardBorder}` : undefined,
              }}
            >
              {isSplit && sg.title && (
                <div
                  style={{
                    height: `${20 * u}px`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: `${10.6 * u}px`,
                    fontWeight: 700,
                    color: '#0F172A',
                    textAlign: 'center',
                  }}
                >
                  {sg.title}
                </div>
              )}

              <div style={{ paddingTop: `${4 * u}px`, paddingBottom: `${4 * u}px`, flex: 1 }}>
                {sg.pelaksana.map((mem, mIdx) => (
                  <div
                    key={mem.id}
                    style={{
                      height: `${22 * u}px`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0 4px',
                      borderTop: mIdx > 0 ? '0.4px solid rgba(15,23,42,0.08)' : undefined,
                      fontSize: `${(isSplit ? 9.8 : 10.8) * u}px`,
                      fontStyle: 'italic',
                      color: '#0F172A',
                      textAlign: 'center',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                    }}
                  >
                    {mem.name}
                  </div>
                ))}
              </div>

              {sg.orientasi.length > 0 && (
                <div
                  style={{
                    backgroundColor: colors.orientasiBodyBg,
                    borderTop: `0.5px solid ${colors.cardBorder}`,
                    paddingBottom: `${6 * u}px`,
                  }}
                >
                  <div
                    style={{
                      height: `${20 * u}px`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: `${10.2 * u}px`,
                      fontWeight: 700,
                      color: colors.orientasiTitleText,
                      textAlign: 'center',
                    }}
                  >
                    Orientasi
                  </div>
                  {sg.orientasi.map((mem) => {
                    const parts = mem.scheduleNote
                      ? mem.scheduleNote
                          .split('·')
                          .map((p) => p.trim())
                          .filter(Boolean)
                      : [];
                    return (
                      <div key={mem.id}>
                        <div
                          style={{
                            height: `${21 * u}px`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '0 4px',
                            fontSize: `${10.6 * u}px`,
                            fontStyle: 'italic',
                            color: '#0F172A',
                            textAlign: 'center',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                          }}
                        >
                          {mem.name}
                        </div>
                        {parts.map((part, pIdx) => (
                          <div
                            key={pIdx}
                            style={{
                              height: `${16 * u}px`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: '0 4px',
                              fontSize: `${9.3 * u}px`,
                              fontStyle: 'italic',
                              color: '#475569',
                              textAlign: 'center',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                            }}
                          >
                            {part}
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderScaledA4Sheet = (
    pageNumber: number,
    totalPages: number,
    pageTitle: string,
    children: React.ReactNode
  ) => (
    <div className="flex flex-col items-center gap-2">
      <div className="flex items-center justify-between w-full max-w-[920px] px-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
        <span>{pageTitle}</span>
        <span>
          Halaman {pageNumber} dari {totalPages} · A4 Lanskap
        </span>
      </div>
      <div
        style={{
          width: `${A4_W * effectiveZoom}px`,
          height: `${A4_H * effectiveZoom}px`,
        }}
        className="relative bg-white shadow-xl border border-slate-300 dark:border-slate-700 overflow-hidden shrink-0"
      >
        <div
          style={{
            width: `${A4_W}px`,
            height: `${A4_H}px`,
            transform: `scale(${effectiveZoom})`,
            transformOrigin: 'top left',
            fontFamily: 'Helvetica, Arial, sans-serif',
          }}
          className="relative bg-white text-slate-900 select-text"
        >
          {children}
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-6xl h-[92vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Eye className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                Pratinjau Unduhan — {plan.title} ({plan.periodLabel})
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {format === 'pdf'
                  ? `stock-opname-${slug}.pdf · A4 Lanskap · 3 Halaman`
                  : format === 'excel'
                    ? `stock-opname-${slug}.xlsx · 4 Sheet Terformat`
                    : `${activeJpgFilename} · Gambar JPG Resolusi Tinggi`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Format Switcher */}
            <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setFormat('pdf')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  format === 'pdf'
                    ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Pratinjau PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setFormat('excel')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  format === 'excel'
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Pratinjau Excel</span>
              </button>
              <button
                type="button"
                onClick={() => setFormat('jpg')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  format === 'jpg'
                    ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileImage className="w-3.5 h-3.5" />
                <span>Pratinjau JPG</span>
              </button>
            </div>

            <button
              type="button"
              disabled={downloadingPdf}
              onClick={onDownloadPdf}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-3 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{downloadingPdf ? 'Membuat PDF...' : 'Unduh PDF'}</span>
            </button>
            <button
              type="button"
              disabled={downloadingExcel}
              onClick={onDownloadExcel}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{downloadingExcel ? 'Membuat Excel...' : 'Unduh Excel'}</span>
            </button>
            <button
              type="button"
              disabled={downloadingJpg || localDownloadingJpg}
              onClick={format === 'jpg' ? handleDownloadActiveJpg : handleDownloadAllModalJpg}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
            >
              <FileImage className="w-3.5 h-3.5" />
              <span>
                {downloadingJpg || localDownloadingJpg
                  ? 'Membuat JPG...'
                  : format === 'jpg'
                    ? 'Unduh JPG Ini'
                    : 'Unduh Semua JPG'}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-Toolbar Controls */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900">
          {format === 'pdf' ? (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all' as const, label: 'Semua Halaman (3)' },
                  { id: 1 as const, label: 'Hal 1: Bagan 5 Kolom' },
                  { id: 2 as const, label: 'Hal 2: Rekap Per Unit' },
                  { id: 3 as const, label: 'Hal 3: Rekap Per Pegawai' },
                ].map((opt) => (
                  <button
                    key={String(opt.id)}
                    type="button"
                    onClick={() => setPdfPageFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      pdfPageFilter === opt.id
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setZoomMode((z) =>
                      Math.max(0.4, Number(((z === 'fit' ? effectiveZoom : z) - 0.15).toFixed(2)))
                    )
                  }
                  title="Perkecil"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomMode('fit')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer inline-flex items-center gap-1 ${
                    zoomMode === 'fit'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Pas Layar ({Math.round(effectiveZoom * 100)}%)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setZoomMode((z) =>
                      Math.min(1.5, Number(((z === 'fit' ? effectiveZoom : z) + 0.15).toFixed(2)))
                    )
                  }
                  title="Perbesar"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          ) : format === 'excel' ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'bagan' as const, label: 'Sheet 1: Bagan Stock Opname' },
                { id: 'detail' as const, label: 'Sheet 2: Data Detail Penugasan' },
                { id: 'person' as const, label: 'Sheet 3: Rekap Per Pegawai' },
                { id: 'unit' as const, label: 'Sheet 4: Rekap Per Unit' },
              ].map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => setExcelSheet(sh.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    excelSheet === sh.id
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {sh.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'bagan' as const, label: 'JPG 1: Bagan Stock Opname' },
                  { id: 'unit' as const, label: 'JPG 2: Rekap Per Unit / Depo' },
                  { id: 'person' as const, label: 'JPG 3: Rekap Per Nama Pegawai' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setJpgSheet(opt.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      jpgSheet === opt.id
                        ? 'bg-indigo-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={downloadingJpg || localDownloadingJpg}
                onClick={handleDownloadAllModalJpg}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Semua (3 File JPG)</span>
              </button>
            </div>
          )}
        </div>

        {/* Preview Canvas */}
        <div
          ref={viewportRef}
          className="flex-1 overflow-auto bg-slate-200/85 dark:bg-slate-950 p-4 sm:p-6 space-y-8"
        >
          {format === 'pdf' ? (
            <>
              {/* PAGE 1: BAGAN STOCK OPNAME */}
              {(pdfPageFilter === 'all' || pdfPageFilter === 1) &&
                renderScaledA4Sheet(
                  1,
                  3,
                  'Halaman 1 — Bagan Visual Stock Opname (1:1)',
                  <>
                    {/* Outer Frame */}
                    <div
                      style={{
                        position: 'absolute',
                        left: `${pdfPage1Layout.frameX}px`,
                        top: `${pdfPage1Layout.frameY}px`,
                        width: `${pdfPage1Layout.frameW}px`,
                        height: `${pdfPage1Layout.frameH}px`,
                        border: `0.9px solid ${colors.cardBorder}`,
                        borderRadius: '8px',
                        boxSizing: 'border-box',
                      }}
                    />

                    {/* Top Header Box */}
                    <div
                      style={{
                        position: 'absolute',
                        left: `${pdfPage1Layout.innerX}px`,
                        top: `${pdfPage1Layout.headerY}px`,
                        width: `${pdfPage1Layout.innerW}px`,
                        height: `${pdfPage1Layout.headerBoxH}px`,
                        border: `1.2px solid ${colors.headerBorder}`,
                        borderRadius: '6px',
                        backgroundColor: colors.headerBg,
                        boxSizing: 'border-box',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '20px',
                          fontWeight: 700,
                          color: colors.headerText,
                          lineHeight: 1.08,
                          letterSpacing: '0.02em',
                        }}
                      >
                        {plan.title.toUpperCase()}
                      </div>
                      <div
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 700,
                          color: colors.headerText,
                          lineHeight: 1.15,
                          marginTop: '1px',
                        }}
                      >
                        {plan.periodLabel.toUpperCase()} · {quarterLabel}
                      </div>
                    </div>

                    {/* Ka. Instalasi Box */}
                    <div
                      style={{
                        position: 'absolute',
                        left: `${pdfPage1Layout.kaBox.x}px`,
                        top: `${pdfPage1Layout.kaBox.y}px`,
                        width: `${pdfPage1Layout.kaBox.w}px`,
                        border: `0.65px solid ${colors.cardBorder}`,
                        borderRadius: `${Math.max(2.5, Math.min(5, 5 * pdfPage1Layout.kaBox.s))}px`,
                        overflow: 'hidden',
                        boxSizing: 'border-box',
                      }}
                    >
                      <div
                        style={{
                          height: `${23 * pdfPage1Layout.kaBox.s}px`,
                          backgroundColor: colors.headBg,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: `${11.2 * pdfPage1Layout.kaBox.s}px`,
                          fontWeight: 700,
                          color: colors.headText,
                        }}
                      >
                        {plan.headRoleLabel || 'Ka. Instalasi Farmasi'}
                      </div>
                      <div
                        style={{
                          height: `${23 * pdfPage1Layout.kaBox.s}px`,
                          backgroundColor: colors.headSubBg,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: `${11 * pdfPage1Layout.kaBox.s}px`,
                          fontStyle: 'italic',
                          color: colors.headText,
                        }}
                      >
                        {plan.headName || '-'}
                      </div>
                    </div>

                    {/* Unit Cards */}
                    {pdfPage1Layout.placedUnits.map((item) => renderPdfUnitCard(item))}

                    {/* Notes Box */}
                    {pdfPage1Layout.placedNotes && (
                      <div
                        style={{
                          position: 'absolute',
                          left: `${pdfPage1Layout.placedNotes.x}px`,
                          top: `${pdfPage1Layout.placedNotes.y}px`,
                          width: `${pdfPage1Layout.placedNotes.w}px`,
                          maxHeight: `${pdfPage1Layout.placedNotes.maxH}px`,
                          border: `1.1px solid ${colors.noteBorder}`,
                          borderRadius: `${Math.max(2.5, Math.min(5, 5 * pdfPage1Layout.placedNotes.s))}px`,
                          backgroundColor: colors.noteBg,
                          boxSizing: 'border-box',
                          padding: `${7 * pdfPage1Layout.placedNotes.s}px ${10 * pdfPage1Layout.placedNotes.s}px`,
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            fontSize: `${11.2 * pdfPage1Layout.placedNotes.s}px`,
                            fontWeight: 700,
                            color: colors.noteText,
                            marginBottom: `${5 * pdfPage1Layout.placedNotes.s}px`,
                          }}
                        >
                          {plan.notesTitle || 'NOTE :'}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: `${4 * pdfPage1Layout.placedNotes.s}px` }}>
                          {plan.notes.map((line, i) => (
                            <div
                              key={i}
                              style={{
                                fontSize: `${9.8 * (pdfPage1Layout.placedNotes?.s ?? 1)}px`,
                                fontWeight: 700,
                                fontStyle: 'italic',
                                color: colors.noteText,
                                lineHeight: 1.24,
                              }}
                            >
                              {line}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Footer Label & Summary */}
                    {plan.footerLabel && (
                      <div
                        style={{
                          position: 'absolute',
                          left: `${pdfPage1Layout.innerX + 4}px`,
                          top: `${pdfPage1Layout.frameY + pdfPage1Layout.frameH - 16}px`,
                          fontSize: '9px',
                          fontWeight: 700,
                          fontStyle: 'italic',
                          color: '#0F172A',
                        }}
                      >
                        {plan.footerLabel}
                      </div>
                    )}
                    <div
                      style={{
                        position: 'absolute',
                        right: `${pdfPage1Layout.frameX + 16}px`,
                        top: `${pdfPage1Layout.frameY + pdfPage1Layout.frameH - 15}px`,
                        fontSize: '8px',
                        color: '#64748B',
                      }}
                    >
                      {recap.unitRows.length} unit · {recap.uniquePersonnelCount} personil unik
                    </div>
                  </>
                )}

              {/* PAGE 2: REKAP PER UNIT */}
              {(pdfPageFilter === 'all' || pdfPageFilter === 2) &&
                renderScaledA4Sheet(
                  2,
                  3,
                  'Halaman 2 — Rekapitulasi Penugasan Per Unit / Depo',
                  <div style={{ padding: '22px 24px', height: '100%', boxSizing: 'border-box' }}>
                    <div
                      style={{
                        height: '20px',
                        backgroundColor: '#1E3A8A',
                        color: '#FFFFFF',
                        fontSize: '11px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      RSUD BAYU ASIH — INSTALASI FARMASI · {plan.title} ({plan.periodLabel})
                    </div>
                    <div
                      style={{
                        height: '16px',
                        backgroundColor: '#EFF6FF',
                        color: '#1E3A8A',
                        fontSize: '8.5px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: '6px',
                      }}
                    >
                      REKAPITULASI PENUGASAN PER UNIT / DEPO ({recap.unitRows.length} UNIT ·{' '}
                      {recap.uniquePersonnelCount} PERSONIL UNIK)
                    </div>

                    <table
                      style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        fontSize: '7.2px',
                        color: '#0F172A',
                      }}
                    >
                      <thead>
                        <tr style={{ backgroundColor: '#1D4ED8', color: '#FFFFFF', height: '19px' }}>
                          {[
                            { label: 'No', w: '3.5%' },
                            { label: 'Kol', w: '4%' },
                            { label: 'Unit / Seksi', w: '15%' },
                            { label: 'Penanggung Jawab', w: '14%' },
                            { label: 'Pelaksana', w: '6.5%' },
                            { label: 'Orientasi', w: '6.5%' },
                            { label: 'Unik', w: '5.5%' },
                            { label: 'Daftar Personil', w: '45%' },
                          ].map((col) => (
                            <th
                              key={col.label}
                              style={{
                                width: col.w,
                                border: '0.5px solid #1E40AF',
                                textAlign: 'center',
                                padding: '2px 3px',
                                fontWeight: 700,
                              }}
                            >
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {recap.unitRows.map((ur, idx) => {
                          const members = [...ur.pelaksanaNames, ...ur.orientasiNames].join(', ') || '-';
                          return (
                            <tr
                              key={ur.unitId}
                              style={{
                                backgroundColor: idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF',
                              }}
                            >
                              <td style={{ border: '0.5px solid #CBD5E1', textAlign: 'center', padding: '4px 3px' }}>
                                {idx + 1}
                              </td>
                              <td style={{ border: '0.5px solid #CBD5E1', textAlign: 'center', padding: '4px 3px' }}>
                                {ur.columnIndex}
                              </td>
                              <td
                                style={{
                                  border: '0.5px solid #CBD5E1',
                                  textAlign: 'center',
                                  padding: '4px 3px',
                                  fontWeight: 700,
                                }}
                              >
                                {ur.unitTitle}
                              </td>
                              <td style={{ border: '0.5px solid #CBD5E1', textAlign: 'center', padding: '4px 3px' }}>
                                {ur.pjName || '-'}
                              </td>
                              <td style={{ border: '0.5px solid #CBD5E1', textAlign: 'center', padding: '4px 3px' }}>
                                {ur.pelaksanaCount}
                              </td>
                              <td style={{ border: '0.5px solid #CBD5E1', textAlign: 'center', padding: '4px 3px' }}>
                                {ur.orientasiCount}
                              </td>
                              <td
                                style={{
                                  border: '0.5px solid #CBD5E1',
                                  textAlign: 'center',
                                  padding: '4px 3px',
                                  fontWeight: 700,
                                }}
                              >
                                {ur.uniquePeopleCount}
                              </td>
                              <td style={{ border: '0.5px solid #CBD5E1', textAlign: 'left', padding: '4px 4px' }}>
                                {members}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

              {/* PAGE 3: REKAP PER PEGAWAI */}
              {(pdfPageFilter === 'all' || pdfPageFilter === 3) &&
                renderScaledA4Sheet(
                  3,
                  3,
                  'Halaman 3 — Rekapitulasi Penugasan Per Nama Pegawai',
                  <div style={{ padding: '22px 24px', height: '100%', boxSizing: 'border-box', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '20px',
                        backgroundColor: '#1E3A8A',
                        color: '#FFFFFF',
                        fontSize: '11px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      RSUD BAYU ASIH — INSTALASI FARMASI · {plan.title} ({plan.periodLabel})
                    </div>
                    <div
                      style={{
                        height: '16px',
                        backgroundColor: '#EFF6FF',
                        color: '#1E3A8A',
                        fontSize: '8.5px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: '6px',
                      }}
                    >
                      REKAPITULASI PENUGASAN PER NAMA PEGAWAI ({recap.uniquePersonnelCount} PERSONIL UNIK ·{' '}
                      {recap.totalAssignmentsCount} TOTAL PENUGASAN)
                    </div>

                    <table
                      style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        fontSize: '6.8px',
                        color: '#0F172A',
                      }}
                    >
                      <thead>
                        <tr style={{ backgroundColor: '#1D4ED8', color: '#FFFFFF', height: '18px' }}>
                          {[
                            { label: 'No', w: '3.5%' },
                            { label: 'Nama Pegawai', w: '20%' },
                            { label: 'Jml Tugas', w: '6.5%' },
                            { label: 'Peran', w: '14.5%' },
                            { label: 'Unit / Sub-Unit Penugasan', w: '38%' },
                            { label: 'Catatan Jadwal', w: '17.5%' },
                          ].map((col) => (
                            <th
                              key={col.label}
                              style={{
                                width: col.w,
                                border: '0.5px solid #1E40AF',
                                textAlign: 'center',
                                padding: '2px 3px',
                                fontWeight: 700,
                              }}
                            >
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {recap.personRows.slice(0, 34).map((pr, idx) => {
                          const bg =
                            pr.assignmentCount > 1
                              ? '#FFFBEB'
                              : idx % 2 === 1
                                ? '#F8FAFC'
                                : '#FFFFFF';
                          const notes = pr.assignments
                            .map((a) => a.scheduleNote)
                            .filter(Boolean)
                            .join('; ');
                          return (
                            <tr key={pr.key} style={{ backgroundColor: bg }}>
                              <td style={{ border: '0.5px solid #CBD5E1', textAlign: 'center', padding: '2.2px 3px' }}>
                                {idx + 1}
                              </td>
                              <td
                                style={{
                                  border: '0.5px solid #CBD5E1',
                                  textAlign: 'center',
                                  padding: '2.2px 3px',
                                  fontWeight: 700,
                                }}
                              >
                                {pr.displayName}
                              </td>
                              <td
                                style={{
                                  border: '0.5px solid #CBD5E1',
                                  textAlign: 'center',
                                  padding: '2.2px 3px',
                                  fontWeight: 700,
                                  color: pr.assignmentCount > 1 ? '#B45309' : '#0F172A',
                                }}
                              >
                                {pr.assignmentCount}
                              </td>
                              <td style={{ border: '0.5px solid #CBD5E1', textAlign: 'center', padding: '2.2px 3px' }}>
                                {pr.roles.join(', ')}
                              </td>
                              <td style={{ border: '0.5px solid #CBD5E1', textAlign: 'left', padding: '2.2px 4px' }}>
                                {pr.assignments
                                  .map((a) =>
                                    a.subGroupTitle
                                      ? `${a.unitTitle} (${a.subGroupTitle}) [${a.role}]`
                                      : `${a.unitTitle} [${a.role}]`
                                  )
                                  .join(' · ')}
                              </td>
                              <td style={{ border: '0.5px solid #CBD5E1', textAlign: 'left', padding: '2.2px 4px' }}>
                                {notes || '-'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {recap.personRows.length > 34 && (
                      <div
                        style={{
                          marginTop: '4px',
                          fontSize: '7px',
                          fontStyle: 'italic',
                          color: '#475569',
                          textAlign: 'right',
                        }}
                      >
                        * Sisa {recap.personRows.length - 34} baris dilanjutkan otomatis ke halaman berikutnya pada PDF hasil unduhan.
                      </div>
                    )}
                  </div>
                )}
            </>
          ) : format === 'excel' ? (
            /* EXCEL WORKBOOK PREVIEW */
            <div className="max-w-[1160px] mx-auto bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl shadow-lg overflow-hidden">
              {excelSheet === 'bagan' && (
                <div className="p-4 sm:p-6 overflow-x-auto bg-white text-slate-900">
                  <div className="min-w-[920px] space-y-2.5">
                    {/* Merged Title */}
                    <div
                      className="py-2 text-center rounded border-2"
                      style={{
                        backgroundColor: colors.headerBg,
                        borderColor: colors.headerBorder,
                        color: colors.headerText,
                      }}
                    >
                      <div className="text-lg font-bold tracking-wide">
                        {plan.title.toUpperCase()}
                      </div>
                      <div className="text-xs font-bold opacity-90">
                        {plan.periodLabel.toUpperCase()} · {quarterLabel}
                      </div>
                    </div>

                    {/* Ka. Instalasi centered over middle column */}
                    <div className="flex justify-center">
                      <div
                        className="w-64 border rounded overflow-hidden"
                        style={{ borderColor: colors.cardBorder, color: colors.headText }}
                      >
                        <div
                          className="py-1 text-center text-[11px] font-bold"
                          style={{ backgroundColor: colors.headBg }}
                        >
                          {plan.headRoleLabel || 'Ka. Instalasi Farmasi'}
                        </div>
                        <div
                          className="py-1 text-center text-[11px] font-bold italic"
                          style={{ backgroundColor: colors.headSubBg }}
                        >
                          {plan.headName || '-'}
                        </div>
                      </div>
                    </div>

                    {/* Dynamic Visual Columns matching edited board or 5-col default */}
                    <div
                      className="grid gap-3.5 items-start"
                      style={{ gridTemplateColumns: `repeat(${Math.max(1, excelVisualCols.length)}, minmax(0, 1fr))` }}
                    >
                      {excelVisualCols.map((vCol, cIdx) => (
                        <div key={cIdx} className="space-y-3">
                          {vCol.items.map((item, itemIdx) => {
                            const renderMiniCard = (unit: StockOpnameUnit) => {
                              const groups =
                                unit.subGroups.length > 0
                                  ? unit.subGroups
                                  : [{ id: 'g', title: '', pelaksana: [], orientasi: [] }];
                              const isSplit = groups.length > 1;
                              return (
                                <div
                                  key={unit.id}
                                  className="border rounded overflow-hidden"
                                  style={{
                                    borderColor: colors.cardBorder,
                                    backgroundColor: colors.pelaksanaBodyBg,
                                  }}
                                >
                                  <div
                                    className="border-b py-1 px-1 text-center text-[11px] font-bold"
                                    style={{
                                      backgroundColor: unit.accentColor || colors.unitTitleBg,
                                      borderColor: colors.cardBorder,
                                      color: colors.unitTitleText,
                                    }}
                                  >
                                    {unit.title}
                                  </div>
                                  {unit.pjName && unit.pjName.trim() && (
                                    <div
                                      className="border-b py-1 px-1 text-center text-[11px] font-bold text-slate-900"
                                      style={{
                                        backgroundColor: colors.pjBg,
                                        borderColor: colors.cardBorder,
                                      }}
                                    >
                                      {unit.pjName}
                                    </div>
                                  )}
                                  <div
                                    className="grid"
                                    style={{
                                      gridTemplateColumns: `repeat(${groups.length}, minmax(0, 1fr))`,
                                      backgroundColor: colors.pelaksanaHeaderBg,
                                      color: colors.pelaksanaHeaderText,
                                    }}
                                  >
                                    {groups.map((sg, idx) => (
                                      <div
                                        key={sg.id}
                                        className="py-1 px-1 text-center text-[10px] font-bold"
                                        style={{
                                          borderLeft:
                                            isSplit && idx > 0
                                              ? '1px solid rgba(255,255,255,0.4)'
                                              : undefined,
                                        }}
                                      >
                                        {unit.pelaksanaLabel || 'PELAKSANA SO'}
                                      </div>
                                    ))}
                                  </div>
                                  <div
                                    className="grid"
                                    style={{ gridTemplateColumns: `repeat(${groups.length}, minmax(0, 1fr))` }}
                                  >
                                    {groups.map((sg, idx) => (
                                      <div
                                        key={sg.id}
                                        className="flex flex-col"
                                        style={{
                                          backgroundColor: colors.pelaksanaBodyBg,
                                          borderLeft:
                                            isSplit && idx > 0
                                              ? `1px solid ${colors.cardBorder}`
                                              : undefined,
                                        }}
                                      >
                                        {isSplit && sg.title && (
                                          <div className="py-1 text-center text-[11px] font-bold text-slate-900">
                                            {sg.title}
                                          </div>
                                        )}
                                        <div className="flex-1">
                                          {sg.pelaksana.map((m) => (
                                            <div
                                              key={m.id}
                                              className="py-0.5 px-1 text-center text-[10.5px] italic text-slate-900 border-b border-slate-900/10"
                                            >
                                              {m.name}
                                            </div>
                                          ))}
                                        </div>
                                        {sg.orientasi.length > 0 && (
                                          <div
                                            className="border-t"
                                            style={{
                                              backgroundColor: colors.orientasiBodyBg,
                                              borderColor: colors.cardBorder,
                                            }}
                                          >
                                            <div
                                              className="py-0.5 text-center text-[10.5px] font-bold"
                                              style={{ color: colors.orientasiTitleText }}
                                            >
                                              Orientasi
                                            </div>
                                            {sg.orientasi.map((m) => (
                                              <div key={m.id} className="pb-0.5">
                                                <div className="py-0.5 px-1 text-center text-[10.5px] italic text-slate-900">
                                                  {m.name}
                                                </div>
                                                {m.scheduleNote &&
                                                  m.scheduleNote
                                                    .split('·')
                                                    .map((p) => p.trim())
                                                    .filter(Boolean)
                                                    .map((part, pIdx) => (
                                                      <div
                                                        key={pIdx}
                                                        className="text-center text-[9.5px] italic text-slate-600"
                                                      >
                                                        {part}
                                                      </div>
                                                    ))}
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            };

                            if (item.kind === 'side-units' && item.units && item.units.length >= 2) {
                              return (
                                <div key={`side-${itemIdx}`} className="grid grid-cols-2 gap-2.5 items-start">
                                  {renderMiniCard(item.units[0])}
                                  {renderMiniCard(item.units[1])}
                                </div>
                              );
                            }
                            if (item.kind === 'single-unit' && item.units?.[0]) {
                              return renderMiniCard(item.units[0]);
                            }
                            if (item.kind === 'notes' && plan.notes.length > 0) {
                              return (
                                <div
                                  key={`notes-${itemIdx}`}
                                  className="border-2 rounded p-2.5 space-y-1"
                                  style={{
                                    borderColor: colors.noteBorder,
                                    backgroundColor: colors.noteBg,
                                    color: colors.noteText,
                                  }}
                                >
                                  <div className="text-[10.5px] font-bold">
                                    {plan.notesTitle || 'NOTE :'}
                                  </div>
                                  {plan.notes.map((line, i) => (
                                    <div key={i} className="text-[9.5px] font-bold italic">
                                      {line}
                                    </div>
                                  ))}
                                </div>
                              );
                            }
                            return null;
                          })}
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 flex items-center justify-between text-xs">
                      <span className="font-bold italic text-slate-900">
                        {plan.footerLabel || ''}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {recap.unitRows.length} unit · {recap.uniquePersonnelCount} personil unik
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {excelSheet === 'detail' && (
                <div className="p-4 overflow-x-auto bg-white text-slate-900">
                  <div className="bg-blue-900 text-white text-center font-bold py-2 text-sm">
                    {plan.title} — {plan.periodLabel}
                  </div>
                  <div className="bg-blue-50 text-blue-900 text-center font-semibold py-1.5 text-xs mb-3">
                    {plan.headRoleLabel || 'Ka. Instalasi Farmasi'}: {plan.headName || '-'} |{' '}
                    {plan.footerLabel || ''}
                  </div>
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-blue-700 text-white">
                        {['No', 'Kolom', 'Unit / Seksi', 'Penanggung Jawab', 'Sub-Unit', 'Peran', 'Nama Personil', 'Jadwal / Catatan'].map(
                          (h) => (
                            <th key={h} className="border border-blue-800 px-2 py-1.5 text-center font-bold">
                              {h}
                            </th>
                          )
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {excelDetailRows.map((r) => (
                        <tr
                          key={`${r.no}-${r.name}`}
                          className={r.role === 'Orientasi' ? 'bg-emerald-100' : 'bg-amber-100'}
                        >
                          <td className="border border-slate-300 px-2 py-1 text-center">{r.no}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center">{r.col}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center">{r.unit}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center">{r.pj}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center">{r.subUnit}</td>
                          <td className="border border-slate-300 px-2 py-1">{r.role}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center font-bold">{r.name}</td>
                          <td className="border border-slate-300 px-2 py-1">{r.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {excelSheet === 'person' && (
                <div className="p-4 overflow-x-auto bg-white text-slate-900">
                  <div className="bg-blue-900 text-white text-center font-bold py-2 text-sm mb-3">
                    REKAPITULASI PENUGASAN PER NAMA PEGAWAI — {plan.title} ({plan.periodLabel})
                  </div>
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-blue-700 text-white">
                        {['No', 'Nama Pegawai', 'Jumlah Penugasan', 'Peran', 'Unit / Sub-Unit Penugasan', 'Catatan Jadwal'].map(
                          (h) => (
                            <th key={h} className="border border-blue-800 px-2 py-1.5 text-center font-bold">
                              {h}
                            </th>
                          )
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {recap.personRows.map((pr, idx) => (
                        <tr
                          key={pr.key}
                          className={pr.assignmentCount > 1 ? 'bg-amber-50' : idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}
                        >
                          <td className="border border-slate-300 px-2 py-1 text-center">{idx + 1}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center font-bold">{pr.displayName}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center font-bold">
                            {pr.assignmentCount}
                          </td>
                          <td className="border border-slate-300 px-2 py-1 text-center">{pr.roles.join(', ')}</td>
                          <td className="border border-slate-300 px-2 py-1">
                            {pr.assignments
                              .map((a) =>
                                a.subGroupTitle
                                  ? `${a.unitTitle} (${a.subGroupTitle}) [${a.role}]`
                                  : `${a.unitTitle} [${a.role}]`
                              )
                              .join(' · ')}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {pr.assignments.map((a) => a.scheduleNote).filter(Boolean).join('; ') || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {excelSheet === 'unit' && (
                <div className="p-4 overflow-x-auto bg-white text-slate-900">
                  <div className="bg-blue-900 text-white text-center font-bold py-2 text-sm mb-3">
                    REKAPITULASI PENUGASAN PER UNIT / DEPO — {plan.title} ({plan.periodLabel})
                  </div>
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-blue-700 text-white">
                        {['No', 'Kolom', 'Unit / Seksi', 'Penanggung Jawab', 'Pelaksana SO', 'Orientasi', 'Total Personil Unik', 'Daftar Personil'].map(
                          (h) => (
                            <th key={h} className="border border-blue-800 px-2 py-1.5 text-center font-bold">
                              {h}
                            </th>
                          )
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {recap.unitRows.map((ur, idx) => (
                        <tr key={ur.unitId} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                          <td className="border border-slate-300 px-2 py-1 text-center">{idx + 1}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center">{ur.columnIndex}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center font-bold">{ur.unitTitle}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center">{ur.pjName || '-'}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center">{ur.pelaksanaCount}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center">{ur.orientasiCount}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center font-bold">
                            {ur.uniquePeopleCount}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {[...ur.pelaksanaNames, ...ur.orientasiNames].join(', ') || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            /* JPG HIGH-RES PREVIEW */
            <div className="max-w-[1060px] mx-auto space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span>
                  {jpgSheet === 'bagan'
                    ? 'Pratinjau JPG 1 — Bagan Stock Opname (2526 × 1785 px · Rasio A4 Lanskap)'
                    : jpgSheet === 'unit'
                      ? 'Pratinjau JPG 2 — Rekapitulasi Per Unit / Depo (2240 px · Seluruh Unit)'
                      : 'Pratinjau JPG 3 — Rekapitulasi Per Nama Pegawai (2240 px · Seluruh Personil)'}
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {activeJpgFilename}
                </span>
              </div>
              {activeJpgDataUrl ? (
                <div className="bg-white rounded-xl shadow-xl border border-slate-300 dark:border-slate-700 overflow-hidden p-2">
                  <img
                    src={activeJpgDataUrl}
                    alt={activeJpgFilename}
                    className="w-full h-auto rounded-lg block"
                  />
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Gagal merender pratinjau JPG di browser.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
