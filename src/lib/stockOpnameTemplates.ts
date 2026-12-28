import {
  STOCK_OPNAME_CANVAS_WIDTH,
  estimateStockOpnameUnitHeight,
  type StockOpnameBoxPos,
  type StockOpnamePlanItem,
  type StockOpnameUnit,
} from '../types/vault';

export type StockOpnameLayoutTemplateId =
  | 'modern-3-paired'
  | 'balanced-3'
  | 'symmetric-4'
  | 'classic-5'
  | 'grid-rows';

export interface StockOpnameLayoutTemplateMeta {
  id: StockOpnameLayoutTemplateId;
  name: string;
  subtitle: string;
  description: string;
  idealFor: string;
  columnCount: number;
}

export const STOCK_OPNAME_LAYOUT_TEMPLATES: StockOpnameLayoutTemplateMeta[] = [
  {
    id: 'modern-3-paired',
    name: '3 Kolom Modern + Berdampingan',
    subtitle: 'Tiga kolom lebar dengan 2 kartu kecil sejajar',
    description:
      'Menyusun unit utama dalam 3 kolom besar yang seimbang dan memasangkan 2 unit beranggota sedikit secara berdampingan agar bagan padat serta rapi.',
    idealFor: 'Ideal untuk 5–9 unit (gaya Desember 2026)',
    columnCount: 3,
  },
  {
    id: 'balanced-3',
    name: '3 Kolom Seimbang',
    subtitle: 'Tiga kolom seragam tinggi merata',
    description:
      'Membagi seluruh unit secara merata ke 3 kolom lebar berukuran sama, dengan kotak NOTE otomatis ditempatkan di kolom paling pendek.',
    idealFor: 'Ideal untuk 3–9 unit beranggota panjang',
    columnCount: 3,
  },
  {
    id: 'symmetric-4',
    name: '4 Kolom Simetris',
    subtitle: 'Empat kolom proporsional horizontal',
    description:
      'Menyebar unit ke 4 kolom sejajar dengan lebar seragam sehingga tampilan lanskap lebih ringkas dan tidak memanjang ke bawah.',
    idealFor: 'Ideal untuk 6–12 unit',
    columnCount: 4,
  },
  {
    id: 'classic-5',
    name: '5 Kolom Klasik',
    subtitle: 'Format standar dokumen 5 kolom',
    description:
      'Susunan resmi 5 kolom dengan Ka. Instalasi di tengah atas, unit sub-kolom terpisah (seperti IGD & OK) di kolom tengah yang lebih lebar.',
    idealFor: 'Ideal untuk 7–14 unit atau format Maret 2025',
    columnCount: 5,
  },
  {
    id: 'grid-rows',
    name: 'Grid Baris Rata Atas',
    subtitle: 'Baris horizontal sejajar antar kolom',
    description:
      'Menyelaraskan garis atas setiap kartu pada baris yang sama sehingga tata letak tampak seperti matriks bagan organisasi yang tegas.',
    idealFor: 'Ideal untuk jumlah unit sedikit–sedang (2–9 unit)',
    columnCount: 3,
  },
];

export function getRecommendedStockOpnameTemplateId(
  plan: Pick<StockOpnamePlanItem, 'units' | 'notes'>
): StockOpnameLayoutTemplateId {
  const units = plan.units || [];
  const count = units.length;
  if (count <= 4) {
    return 'grid-rows';
  }
  const hasSplitSubGroups = units.some((u) => (u.subGroups?.length || 0) > 1);
  if (hasSplitSubGroups && count >= 8) {
    return 'classic-5';
  }
  const singleCompactUnits = units.filter((u) => {
    if ((u.subGroups?.length || 0) > 1) return false;
    const totalMembers = (u.subGroups || []).reduce(
      (sum, sg) => sum + (sg.pelaksana?.length || 0) + (sg.orientasi?.length || 0),
      0
    );
    return totalMembers <= 5;
  });
  if (count >= 5 && count <= 9 && singleCompactUnits.length >= 2) {
    return 'modern-3-paired';
  }
  if (count >= 9) {
    return 'symmetric-4';
  }
  return 'balanced-3';
}

function estimateNotesBoxHeight(notes: string[]): number {
  const count = notes?.length || 0;
  return Math.max(124, count * 24 + 58);
}

function unitTotalMemberCount(unit: StockOpnameUnit): number {
  return (unit.subGroups || []).reduce(
    (sum, sg) => sum + (sg.pelaksana?.length || 0) + (sg.orientasi?.length || 0),
    0
  );
}

function cloneUnitsPreservingOrder(units: StockOpnameUnit[]): StockOpnameUnit[] {
  return [...units].sort(
    (a, b) => a.columnIndex - b.columnIndex || a.order - b.order || a.title.localeCompare(b.title)
  );
}

function mapVisualXToColumnIndex(x: number, totalCanvasWidth = STOCK_OPNAME_CANVAS_WIDTH): 1 | 2 | 3 | 4 | 5 {
  const ratio = Math.max(0, Math.min(0.999, x / totalCanvasWidth));
  const idx = Math.floor(ratio * 5) + 1;
  return Math.max(1, Math.min(5, idx)) as 1 | 2 | 3 | 4 | 5;
}

export interface AppliedStockOpnameLayoutResult {
  units: StockOpnameUnit[];
  headPos: Required<StockOpnameBoxPos>;
  notesPos: Required<StockOpnameBoxPos>;
  notesColumnIndex: 1 | 2 | 3 | 4 | 5;
}

export function applyStockOpnameLayoutTemplate(
  plan: StockOpnamePlanItem,
  templateId: StockOpnameLayoutTemplateId
): AppliedStockOpnameLayoutResult {
  const rawUnits = cloneUnitsPreservingOrder(plan.units || []);
  const notesHeight = estimateNotesBoxHeight(plan.notes || []);
  const topRowY = 94;
  const verticalGap = 22;

  if (templateId === 'classic-5') {
    const colSpecs: Array<{ colIndex: 1 | 2 | 3 | 4 | 5; x: number; width: number }> = [
      { colIndex: 1, x: 16, width: 208 },
      { colIndex: 2, x: 240, width: 204 },
      { colIndex: 3, x: 460, width: 256 },
      { colIndex: 4, x: 732, width: 200 },
      { colIndex: 5, x: 948, width: 196 },
    ];
    const colY = [topRowY, topRowY, topRowY, topRowY, topRowY];
    const colOrder = [0, 0, 0, 0, 0];
    const placedById = new Map<string, StockOpnameUnit>();

    // Put multi-subgroup units (e.g. IGD & OK) into Column 3 (widest slot) first
    const splitUnits = rawUnits.filter((u) => (u.subGroups?.length || 0) > 1);
    const standardUnits = rawUnits
      .filter((u) => (u.subGroups?.length || 0) <= 1)
      .sort((a, b) => estimateStockOpnameUnitHeight(b) - estimateStockOpnameUnitHeight(a));

    for (const u of splitUnits) {
      const spec = colSpecs[2]; // Column 3
      const estH = estimateStockOpnameUnitHeight(u);
      colOrder[2] += 1;
      placedById.set(u.id, {
        ...u,
        columnIndex: 3,
        order: colOrder[2],
        posX: spec.x,
        posY: colY[2],
        width: spec.width,
      });
      colY[2] += estH + verticalGap;
    }

    for (const u of standardUnits) {
      // Pick the shortest column; prefer outer columns first when tied so top row fills 1..5 cleanly
      let bestIdx = 0;
      for (let i = 1; i < 5; i += 1) {
        if (colY[i] < colY[bestIdx]) bestIdx = i;
      }
      const spec = colSpecs[bestIdx];
      const estH = estimateStockOpnameUnitHeight(u);
      colOrder[bestIdx] += 1;
      placedById.set(u.id, {
        ...u,
        columnIndex: spec.colIndex,
        order: colOrder[bestIdx],
        posX: spec.x,
        posY: colY[bestIdx],
        width: spec.width,
      });
      colY[bestIdx] += estH + verticalGap;
    }

    // Place notes under shortest column (preferring column 3 if close)
    let noteColIdx = 2;
    let minColBottom = colY[2];
    for (let i = 0; i < 5; i += 1) {
      if (colY[i] + 18 < minColBottom) {
        minColBottom = colY[i];
        noteColIdx = i;
      }
    }
    const noteSpec = colSpecs[noteColIdx];

    return {
      headPos: { x: 454, y: 10, width: 252 },
      notesPos: { x: noteSpec.x, y: colY[noteColIdx], width: noteSpec.width },
      notesColumnIndex: noteSpec.colIndex,
      units: rawUnits.map((u) => placedById.get(u.id) || u),
    };
  }

  if (templateId === 'symmetric-4') {
    const colSpecs: Array<{ x: number; width: number; colIndex: 1 | 2 | 3 | 4 | 5 }> = [
      { x: 20, width: 265, colIndex: 1 },
      { x: 305, width: 265, colIndex: 2 },
      { x: 590, width: 265, colIndex: 3 },
      { x: 875, width: 265, colIndex: 4 },
    ];
    const colY = [topRowY, topRowY, topRowY, topRowY];
    const colOrder = [0, 0, 0, 0];
    const placedById = new Map<string, StockOpnameUnit>();

    const sortedByHeight = [...rawUnits].sort(
      (a, b) => estimateStockOpnameUnitHeight(b) - estimateStockOpnameUnitHeight(a)
    );

    for (const u of sortedByHeight) {
      let bestIdx = 0;
      for (let i = 1; i < 4; i += 1) {
        if (colY[i] < colY[bestIdx]) bestIdx = i;
      }
      const spec = colSpecs[bestIdx];
      const estH = estimateStockOpnameUnitHeight(u);
      colOrder[bestIdx] += 1;
      placedById.set(u.id, {
        ...u,
        columnIndex: spec.colIndex,
        order: colOrder[bestIdx],
        posX: spec.x,
        posY: colY[bestIdx],
        width: spec.width,
      });
      colY[bestIdx] += estH + verticalGap;
    }

    let noteColIdx = 0;
    for (let i = 1; i < 4; i += 1) {
      if (colY[i] < colY[noteColIdx]) noteColIdx = i;
    }
    const noteSpec = colSpecs[noteColIdx];

    return {
      headPos: { x: 430, y: 10, width: 300 },
      notesPos: { x: noteSpec.x, y: colY[noteColIdx], width: noteSpec.width },
      notesColumnIndex: noteSpec.colIndex,
      units: rawUnits.map((u) => placedById.get(u.id) || u),
    };
  }

  if (templateId === 'grid-rows') {
    const colCount = rawUnits.length > 0 && rawUnits.length <= 4 ? 2 : 3;
    const colSpecs =
      colCount === 2
        ? [
            { x: 60, width: 500, colIndex: 1 as const },
            { x: 600, width: 500, colIndex: 4 as const },
          ]
        : [
            { x: 22, width: 356, colIndex: 1 as const },
            { x: 402, width: 356, colIndex: 3 as const },
            { x: 782, width: 356, colIndex: 5 as const },
          ];

    // Sort tallest first so each row starts with the tallest card in Column 1,
    // ensuring alignedPeer snapping in PDF keeps all cards in the same row horizontally aligned.
    const sortedByHeight = [...rawUnits].sort(
      (a, b) => estimateStockOpnameUnitHeight(b) - estimateStockOpnameUnitHeight(a)
    );
    const placedById = new Map<string, StockOpnameUnit>();
    const colOrder = new Array(colCount).fill(0);

    let currentRowY = topRowY;
    let lastRowCount = 0;
    let lastRowMaxH = 0;
    let lastRowStartY = topRowY;

    for (let i = 0; i < sortedByHeight.length; i += colCount) {
      const rowSlice = sortedByHeight.slice(i, i + colCount);
      lastRowCount = rowSlice.length;
      lastRowStartY = currentRowY;
      let rowMaxH = 0;

      rowSlice.forEach((u, slotIdx) => {
        const spec = colSpecs[slotIdx];
        const estH = estimateStockOpnameUnitHeight(u);
        if (estH > rowMaxH) rowMaxH = estH;
        colOrder[slotIdx] += 1;
        placedById.set(u.id, {
          ...u,
          columnIndex: spec.colIndex,
          order: colOrder[slotIdx],
          posX: spec.x,
          posY: currentRowY,
          width: spec.width,
        });
      });

      lastRowMaxH = rowMaxH;
      currentRowY += rowMaxH + verticalGap;
    }

    let notesPos: Required<StockOpnameBoxPos>;
    let notesColumnIndex: 1 | 2 | 3 | 4 | 5;
    if (sortedByHeight.length === 0) {
      notesPos = { x: 402, y: topRowY, width: 356 };
      notesColumnIndex = 3;
    } else if (lastRowCount < colCount) {
      const nextSlot = colSpecs[lastRowCount];
      notesPos = {
        x: nextSlot.x,
        y: lastRowStartY,
        width: nextSlot.width,
      };
      notesColumnIndex = nextSlot.colIndex;
    } else {
      const midSpec = colCount === 2 ? { x: 380, width: 400, colIndex: 3 as const } : colSpecs[1];
      notesPos = {
        x: midSpec.x,
        y: lastRowStartY + lastRowMaxH + verticalGap,
        width: midSpec.width,
      };
      notesColumnIndex = midSpec.colIndex;
    }

    return {
      headPos: { x: 402, y: 10, width: 356 },
      notesPos,
      notesColumnIndex,
      units: rawUnits.map((u) => placedById.get(u.id) || u),
    };
  }

  // Shared 3-column wide grid specs ('balanced-3' and 'modern-3-paired')
  const colSpecs3: Array<{ x: number; width: number; colIndex: 1 | 2 | 3 | 4 | 5 }> = [
    { x: 22, width: 356, colIndex: 1 },
    { x: 402, width: 356, colIndex: 3 },
    { x: 782, width: 356, colIndex: 5 },
  ];

  if (templateId === 'modern-3-paired' && rawUnits.length >= 4) {
    const compactCandidates = rawUnits
      .filter((u) => (u.subGroups?.length || 0) <= 1)
      .sort(
        (a, b) =>
          unitTotalMemberCount(a) - unitTotalMemberCount(b) ||
          estimateStockOpnameUnitHeight(a) - estimateStockOpnameUnitHeight(b)
      );

    if (compactCandidates.length >= 2 && rawUnits.length - 2 >= 3) {
      const pairedLeft = compactCandidates[0];
      const pairedRight = compactCandidates[1];
      const pairedIds = new Set([pairedLeft.id, pairedRight.id]);

      const fullWidthUnits = rawUnits
        .filter((u) => !pairedIds.has(u.id))
        .sort((a, b) => estimateStockOpnameUnitHeight(b) - estimateStockOpnameUnitHeight(a));

      const colY = [topRowY, topRowY, topRowY];
      const colOrder = [0, 0, 0];
      const colHasFullCard = [false, false, false];
      const placedById = new Map<string, StockOpnameUnit>();

      for (const u of fullWidthUnits) {
        let bestIdx = 0;
        for (let i = 1; i < 3; i += 1) {
          if (colY[i] < colY[bestIdx]) bestIdx = i;
        }
        const spec = colSpecs3[bestIdx];
        const estH = estimateStockOpnameUnitHeight(u);
        colOrder[bestIdx] += 1;
        colHasFullCard[bestIdx] = true;
        placedById.set(u.id, {
          ...u,
          columnIndex: spec.colIndex,
          order: colOrder[bestIdx],
          posX: spec.x,
          posY: colY[bestIdx],
          width: spec.width,
        });
        colY[bestIdx] += estH + verticalGap;
      }

      // Place the 2 compact paired units side-by-side in the shortest column that already
      // holds at least one full-width card (prefer Column 3 when heights are close, matching DESEMBER 2026)
      let pairColIdx = -1;
      for (let i = 2; i >= 0; i -= 1) {
        if (!colHasFullCard[i]) continue;
        if (pairColIdx === -1 || colY[i] < colY[pairColIdx] - 24) {
          pairColIdx = i;
        }
      }
      if (pairColIdx === -1) pairColIdx = 2;

      const pairColSpec = colSpecs3[pairColIdx];
      const halfGap = 14;
      const halfW = Math.floor((pairColSpec.width - halfGap) / 2); // 171px each
      const pairY = colY[pairColIdx];
      const pairedRowMaxH = Math.max(
        estimateStockOpnameUnitHeight(pairedLeft),
        estimateStockOpnameUnitHeight(pairedRight)
      );

      colOrder[pairColIdx] += 1;
      placedById.set(pairedLeft.id, {
        ...pairedLeft,
        columnIndex: pairColSpec.colIndex,
        order: colOrder[pairColIdx],
        posX: pairColSpec.x,
        posY: pairY,
        width: halfW,
      });

      colOrder[pairColIdx] += 1;
      placedById.set(pairedRight.id, {
        ...pairedRight,
        columnIndex: pairColSpec.colIndex,
        order: colOrder[pairColIdx],
        posX: pairColSpec.x + halfW + halfGap,
        posY: pairY,
        width: halfW,
      });

      colY[pairColIdx] += pairedRowMaxH + verticalGap;

      // Place NOTE in whichever column ends shortest
      let noteColIdx = 0;
      for (let i = 1; i < 3; i += 1) {
        if (colY[i] + (notesHeight * 0.15) < colY[noteColIdx]) {
          noteColIdx = i;
        }
      }
      const noteSpec = colSpecs3[noteColIdx];

      return {
        headPos: { x: 402, y: 10, width: 356 },
        notesPos: { x: noteSpec.x, y: colY[noteColIdx], width: noteSpec.width },
        notesColumnIndex: mapVisualXToColumnIndex(noteSpec.x),
        units: rawUnits.map((u) => placedById.get(u.id) || u),
      };
    }
  }

  // Fallback & 'balanced-3': evenly distribute all units across 3 wide columns
  const colY = [topRowY, topRowY, topRowY];
  const colOrder = [0, 0, 0];
  const placedById = new Map<string, StockOpnameUnit>();
  const sortedByHeight = [...rawUnits].sort(
    (a, b) => estimateStockOpnameUnitHeight(b) - estimateStockOpnameUnitHeight(a)
  );

  for (const u of sortedByHeight) {
    let bestIdx = 0;
    for (let i = 1; i < 3; i += 1) {
      if (colY[i] < colY[bestIdx]) bestIdx = i;
    }
    const spec = colSpecs3[bestIdx];
    const estH = estimateStockOpnameUnitHeight(u);
    colOrder[bestIdx] += 1;
    placedById.set(u.id, {
      ...u,
      columnIndex: spec.colIndex,
      order: colOrder[bestIdx],
      posX: spec.x,
      posY: colY[bestIdx],
      width: spec.width,
    });
    colY[bestIdx] += estH + verticalGap;
  }

  let noteColIdx = 0;
  for (let i = 1; i < 3; i += 1) {
    if (colY[i] < colY[noteColIdx]) noteColIdx = i;
  }
  const noteSpec = colSpecs3[noteColIdx];

  return {
    headPos: { x: 402, y: 10, width: 356 },
    notesPos: { x: noteSpec.x, y: colY[noteColIdx], width: noteSpec.width },
    notesColumnIndex: noteSpec.colIndex,
    units: rawUnits.map((u) => placedById.get(u.id) || u),
  };
}
