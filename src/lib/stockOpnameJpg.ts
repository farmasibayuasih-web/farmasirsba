import {
  computeStockOpnameRecap,
  getStockOpnameQuarterLabel,
  inferStockOpnameQuarterAndYear,
  resolveStockOpnameColors,
  type StockOpnamePlanItem,
  type StockOpnameRecapSummary,
  type StockOpnameRoleType,
  type StockOpnameUnit,
} from '../types/vault';

const FONT_FAMILY = 'Helvetica, Arial, "Segoe UI", sans-serif';

export function buildStockOpnameSlug(periodLabel: string): string {
  return (
    periodLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'periode'
  );
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fillStyle: string,
  strokeStyle?: string,
  lineWidth = 1
) {
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fillStyle;
  ctx.fill();
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function setFont(
  ctx: CanvasRenderingContext2D,
  size: number,
  weight: 'normal' | 'bold' = 'normal',
  italic = false
) {
  const stylePart = italic ? 'italic ' : '';
  const weightPart = weight === 'bold' ? 'bold ' : '';
  ctx.font = `${stylePart}${weightPart}${size}px ${FONT_FAMILY}`;
}

function fitCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxFontSize: number,
  minFontSize: number,
  cx: number,
  cy: number,
  maxWidth: number,
  color: string,
  weight: 'normal' | 'bold' = 'normal',
  italic = false
) {
  const clean = (text || '').trim();
  if (!clean || maxWidth <= 4) return;
  let size = maxFontSize;
  setFont(ctx, size, weight, italic);
  while (size > minFontSize && ctx.measureText(clean).width > maxWidth) {
    size -= 0.4;
    setFont(ctx, size, weight, italic);
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, cx, cy, maxWidth);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const raw = (text || '').trim();
  if (!raw) return [''];
  if (maxWidth <= 20) return [raw];

  const paragraphs = raw.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  return lines.length > 0 ? lines : [''];
}

function measureUnitCardHeight(unit: StockOpnameUnit, u = 1): number {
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

/**
 * Render Bagan Stock Opname ke JPG Resolusi Tinggi (A4 Landscape @ 3x = 2526 x 1785 px)
 * Mengikuti layout papan yang sudah diedit user atau grid 5 kolom default.
 */
export function renderStockOpnameBaganJpgDataUrl(plan: StockOpnamePlanItem): string {
  const A4_W = 842;
  const A4_H = 595;
  const SCALE = 3;

  const canvas = document.createElement('canvas');
  canvas.width = A4_W * SCALE;
  canvas.height = A4_H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas browser tidak tersedia.');

  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, A4_W, A4_H);

  const recap = computeStockOpnameRecap([plan]);
  const colors = resolveStockOpnameColors(plan.colorConfig);
  const qInfo = inferStockOpnameQuarterAndYear(plan.periodLabel, plan.quarter, plan.year);
  const quarterTitle = getStockOpnameQuarterLabel(qInfo.quarter);
  const frameX = 18;
  const frameY = 16;
  const frameW = A4_W - 36;
  const frameH = A4_H - 32;
  const innerX = frameX + 12;
  const innerW = frameW - 24;
  const headerBoxH = 44;
  const headerY = frameY + 11;
  const boardTopY = headerY + headerBoxH + 8;
  const maxColY = frameY + frameH - 22;

  // Outer Frame
  drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = colors.cardBorder;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Top Header Box
  fillRoundedRect(ctx, innerX, headerY, innerW, headerBoxH, 6, colors.headerBg, colors.headerBorder, 1.2);
  fitCenteredText(
    ctx,
    plan.title.toUpperCase(),
    20,
    12,
    innerX + innerW / 2,
    headerY + 16.5,
    innerW - 24,
    colors.headerText,
    'bold',
    false
  );
  fitCenteredText(
    ctx,
    `${plan.periodLabel.toUpperCase()}  ·  ${quarterTitle} ${qInfo.year}`,
    10.5,
    7.5,
    innerX + innerW / 2,
    headerY + 34,
    innerW - 24,
    colors.headerText,
    'bold',
    false
  );

  const drawKaBox = (kx: number, ky: number, kw: number, u: number) => {
    const kh1 = 23 * u;
    const kh2 = 23 * u;
    const totalH = kh1 + kh2;
    const radius = Math.max(2.5, Math.min(5, 5 * u));
    ctx.save();
    drawRoundedRectPath(ctx, kx, ky, kw, totalH, radius);
    ctx.clip();

    ctx.fillStyle = colors.headBg;
    ctx.fillRect(kx, ky, kw, kh1);
    fitCenteredText(
      ctx,
      plan.headRoleLabel || 'Ka. Instalasi Farmasi',
      11.2 * u,
      5.2,
      kx + kw / 2,
      ky + kh1 / 2,
      kw - 10,
      colors.headText,
      'bold',
      false
    );

    ctx.fillStyle = colors.headSubBg;
    ctx.fillRect(kx, ky + kh1, kw, kh2);
    fitCenteredText(
      ctx,
      plan.headName || '-',
      11 * u,
      5.2,
      kx + kw / 2,
      ky + kh1 + kh2 / 2,
      kw - 10,
      colors.headText,
      'normal',
      true
    );
    ctx.restore();

    drawRoundedRectPath(ctx, kx, ky, kw, totalH, radius);
    ctx.strokeStyle = colors.cardBorder;
    ctx.lineWidth = 0.65;
    ctx.stroke();
  };

  const drawUnitCard = (unit: StockOpnameUnit, cx: number, cy: number, cw: number, u: number) => {
    const totalCardH = measureUnitCardHeight(unit, u);
    const radius = Math.max(2.5, Math.min(5, 5.5 * u));
    const titleH = 26 * u;
    const pjH = 24 * u;
    const pelHeadH = 22 * u;
    const unitTitleBg = unit.accentColor || colors.unitTitleBg;

    ctx.save();
    drawRoundedRectPath(ctx, cx, cy, cw, totalCardH, radius);
    ctx.clip();

    let curY = cy;

    // Title Bar
    ctx.fillStyle = unitTitleBg;
    ctx.fillRect(cx, curY, cw, titleH);
    fitCenteredText(
      ctx,
      unit.title,
      11.2 * u,
      5.2,
      cx + cw / 2,
      curY + titleH / 2,
      cw - 8,
      colors.unitTitleText,
      'bold',
      false
    );
    ctx.strokeStyle = colors.cardBorder;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(cx, curY + titleH);
    ctx.lineTo(cx + cw, curY + titleH);
    ctx.stroke();
    curY += titleH;

    // PJ Bar
    if (unit.pjName && unit.pjName.trim()) {
      ctx.fillStyle = colors.pjBg;
      ctx.fillRect(cx, curY, cw, pjH);
      fitCenteredText(
        ctx,
        unit.pjName,
        10.8 * u,
        5.2,
        cx + cw / 2,
        curY + pjH / 2,
        cw - 8,
        '#0F172A',
        'bold',
        false
      );
      ctx.strokeStyle = colors.cardBorder;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(cx, curY + pjH);
      ctx.lineTo(cx + cw, curY + pjH);
      ctx.stroke();
      curY += pjH;
    }

    const groups =
      unit.subGroups.length > 0
        ? unit.subGroups
        : [{ id: 'g', title: '', pelaksana: [], orientasi: [] }];
    const isSplit = groups.length > 1;
    const subW = cw / groups.length;

    // PELAKSANA SO Header
    ctx.fillStyle = colors.pelaksanaHeaderBg;
    ctx.fillRect(cx, curY, cw, pelHeadH);
    groups.forEach((_sg, idx) => {
      const sx = cx + idx * subW;
      fitCenteredText(
        ctx,
        unit.pelaksanaLabel || 'PELAKSANA SO',
        10 * u,
        4.8,
        sx + subW / 2,
        curY + pelHeadH / 2,
        subW - 6,
        colors.pelaksanaHeaderText,
        'bold',
        false
      );
      if (isSplit && idx > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(sx, curY);
        ctx.lineTo(sx, curY + pelHeadH);
        ctx.stroke();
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
    const maxBodyBottom = cy + totalCardH;

    groups.forEach((sg, idx) => {
      const sx = cx + idx * subW;
      if (maxPelHeight > 0) {
        ctx.fillStyle = colors.pelaksanaBodyBg;
        ctx.fillRect(sx, curY, subW, maxPelHeight);
      }

      let sy = curY;
      if (isSplit && sg.title) {
        fitCenteredText(
          ctx,
          sg.title,
          10.6 * u,
          5.0,
          sx + subW / 2,
          sy + 10 * u,
          subW - 6,
          '#0F172A',
          'bold',
          false
        );
        sy += 20 * u;
      }

      if (sg.pelaksana.length > 0) {
        const rowH = 22 * u;
        sg.pelaksana.forEach((mem, mIdx) => {
          const my = sy + 4 * u + mIdx * rowH;
          if (mIdx > 0) {
            ctx.strokeStyle = '#FEF0C7';
            ctx.lineWidth = 0.35;
            ctx.beginPath();
            ctx.moveTo(sx + 6 * u, my);
            ctx.lineTo(sx + subW - 6 * u, my);
            ctx.stroke();
          }
          fitCenteredText(
            ctx,
            mem.name,
            (isSplit ? 9.8 : 10.8) * u,
            4.8,
            sx + subW / 2,
            my + rowH / 2,
            subW - 8,
            '#0F172A',
            'normal',
            true
          );
        });
      }

      if (sg.orientasi.length > 0) {
        let oyStart = curY + maxPelHeight;
        const oriSectionH = Math.max(0, maxBodyBottom - oyStart);
        ctx.fillStyle = colors.orientasiBodyBg;
        ctx.fillRect(sx, oyStart, subW, oriSectionH);
        ctx.strokeStyle = colors.cardBorder;
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(sx, oyStart);
        ctx.lineTo(sx + subW, oyStart);
        ctx.stroke();

        fitCenteredText(
          ctx,
          'Orientasi',
          10.2 * u,
          5.0,
          sx + subW / 2,
          oyStart + 10 * u,
          subW - 8,
          colors.orientasiTitleText,
          'bold',
          false
        );
        oyStart += 20 * u;

        let oy = oyStart + 2 * u;
        sg.orientasi.forEach((mem) => {
          fitCenteredText(
            ctx,
            mem.name,
            10.6 * u,
            4.8,
            sx + subW / 2,
            oy + 10.5 * u,
            subW - 8,
            '#0F172A',
            'normal',
            true
          );
          oy += 21 * u;
          if (mem.scheduleNote) {
            const parts = mem.scheduleNote
              .split('·')
              .map((p) => p.trim())
              .filter(Boolean);
            parts.forEach((part) => {
              fitCenteredText(
                ctx,
                part,
                9.3 * u,
                4.5,
                sx + subW / 2,
                oy + 8 * u,
                subW - 8,
                '#475569',
                'normal',
                true
              );
              oy += 16 * u;
            });
          }
        });
      } else if (isSplit && maxBodyBottom > curY + maxPelHeight) {
        ctx.fillStyle = colors.pelaksanaBodyBg;
        ctx.fillRect(sx, curY + maxPelHeight, subW, maxBodyBottom - (curY + maxPelHeight));
      }
    });

    if (isSplit) {
      groups.forEach((_sg, idx) => {
        if (idx > 0) {
          const sx = cx + idx * subW;
          ctx.strokeStyle = colors.cardBorder;
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.moveTo(sx, curY);
          ctx.lineTo(sx, maxBodyBottom);
          ctx.stroke();
        }
      });
    }

    ctx.restore();

    drawRoundedRectPath(ctx, cx, cy, cw, totalCardH, radius);
    ctx.strokeStyle = colors.cardBorder;
    ctx.lineWidth = 0.75;
    ctx.stroke();
  };

  const drawNotesBox = (bx: number, by: number, bw: number, maxBottomY: number, u: number) => {
    if (plan.notes.length === 0) return;
    const padX = 10 * u;
    const padY = 7 * u;
    const titleFontSize = 11.2 * u;
    const lineFontSize = 9.8 * u;
    const lineStep = 12.2 * u;

    setFont(ctx, lineFontSize, 'bold', true);
    const wrappedBlocks: string[][] = plan.notes.map((line) =>
      wrapTextLines(ctx, line, Math.max(40, bw - padX * 2))
    );

    let estH = padY + titleFontSize + 5 * u;
    for (const lines of wrappedBlocks) {
      estH += lines.length * lineStep + 4 * u;
    }
    estH = Math.max(44 * u, estH + padY * 0.6);
    const boxH = Math.min(estH, Math.max(28, maxBottomY - by));
    const radius = Math.max(2.5, Math.min(5, 5 * u));

    fillRoundedRect(ctx, bx, by, bw, boxH, radius, colors.noteBg, colors.noteBorder, 1.1);

    ctx.save();
    drawRoundedRectPath(ctx, bx, by, bw, boxH, radius);
    ctx.clip();

    setFont(ctx, titleFontSize, 'bold', false);
    ctx.fillStyle = colors.noteText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(plan.notesTitle || 'NOTE :', bx + padX, by + padY);

    let ny = by + padY + titleFontSize + 5 * u;
    setFont(ctx, lineFontSize, 'bold', true);
    ctx.fillStyle = colors.noteText;
    for (const lines of wrappedBlocks) {
      for (const l of lines) {
        if (ny + lineStep > by + boxH - 3) break;
        ctx.fillText(l, bx + padX, ny);
        ny += lineStep;
      }
      ny += 3.5 * u;
    }

    ctx.restore();
  };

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

    drawKaBox(
      offsetX + headBox.x * uniformScale,
      boardTopY + headBox.y * uniformScale,
      Math.max(120, headBox.w * uniformScale),
      uniformScale
    );

    for (const r of resolvedUnits) {
      drawUnitCard(
        r.unit!,
        offsetX + r.x * uniformScale,
        boardTopY + r.y * uniformScale,
        Math.max(95, r.w * uniformScale),
        uniformScale
      );
    }

    if (resolvedNotes) {
      drawNotesBox(
        offsetX + resolvedNotes.x * uniformScale,
        boardTopY + resolvedNotes.y * uniformScale,
        Math.max(115, resolvedNotes.w * uniformScale),
        maxColY,
        uniformScale
      );
    }
  } else {
    // Default 5-column proportional layout
    const kaBoxW = 200;
    const kaBoxX = frameX + (frameW - kaBoxW) / 2;
    const kaBoxY = boardTopY;
    drawKaBox(kaBoxX, kaBoxY, kaBoxW, 0.65);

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
        ch += measureUnitCardHeight(unit, baseU) + 10 * baseU;
      }
      if (plan.notesColumnIndex === c && plan.notes.length > 0) {
        ch += measureNotesPdfHeight(plan.notes, colWidths[c as 1 | 2 | 3 | 4 | 5], baseU);
      }
      if (ch > maxColH) maxColH = ch;
    }
    const colU = maxColH > availColsH ? Math.max(0.38, baseU * ((availColsH - 4) / maxColH)) : baseU;

    let curX = innerX;
    for (let c = 1; c <= 5; c += 1) {
      const cw = colWidths[c as 1 | 2 | 3 | 4 | 5];
      let cy = colsStartY;
      const colUnits = unitsByCol.get(c) || [];
      for (const unit of colUnits) {
        drawUnitCard(unit, curX, cy, cw, colU);
        cy += measureUnitCardHeight(unit, colU) + 14 * colU;
      }
      if (plan.notesColumnIndex === c && plan.notes.length > 0) {
        drawNotesBox(curX, cy, cw, maxColY, colU);
      }
      curX += cw + colGap;
    }
  }

  // Footer
  if (plan.footerLabel) {
    setFont(ctx, 9, 'bold', true);
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(plan.footerLabel, innerX + 4, frameY + frameH - 11);
  }
  setFont(ctx, 8, 'normal', false);
  ctx.fillStyle = '#64748B';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `${recap.unitRows.length} unit · ${recap.uniquePersonnelCount} personil unik`,
    frameX + frameW - 16,
    frameY + frameH - 11
  );

  return canvas.toDataURL('image/jpeg', 0.95);
}

function drawRecapHeaderAndKpis(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  padX: number,
  topY: number,
  headingTitle: string,
  subHeading: string,
  recap: StockOpnameRecapSummary,
  accentBg = '#1E3A8A',
  accentText = '#FFFFFF',
  subBg = '#EFF6FF',
  subText = '#1E3A8A',
  borderHex = '#BFDBFE'
): number {
  const innerW = logicalW - padX * 2;
  let y = topY;

  // Theme Banner
  fillRoundedRect(ctx, padX, y, innerW, 38, 6, accentBg);
  setFont(ctx, 15, 'bold', false);
  ctx.fillStyle = accentText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(headingTitle, padX + innerW / 2, y + 19, innerW - 24);
  y += 42;

  // Sub-banner
  fillRoundedRect(ctx, padX, y, innerW, 28, 5, subBg, borderHex, 1);
  setFont(ctx, 11.5, 'bold', false);
  ctx.fillStyle = subText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(subHeading, padX + innerW / 2, y + 14, innerW - 24);
  y += 38;

  // 6 KPI Cards
  const kpis = [
    { label: 'Unit / Depo', val: String(recap.totalUnits), color: '#0F172A', bg: '#F8FAFC' },
    {
      label: 'Personil Unik',
      val: String(recap.uniquePersonnelCount),
      color: '#1D4ED8',
      bg: '#EFF6FF',
    },
    {
      label: 'Penanggung Jawab',
      val: String(recap.totalPjSlots),
      color: '#0369A1',
      bg: '#F0F9FF',
    },
    {
      label: 'Pelaksana SO',
      val: String(recap.totalPelaksanaSlots),
      color: '#B45309',
      bg: '#FFFBEB',
    },
    {
      label: 'Orientasi',
      val: String(recap.totalOrientasiSlots),
      color: '#047857',
      bg: '#ECFDF5',
    },
    {
      label: 'Total Penugasan',
      val: String(recap.totalAssignmentsCount),
      color: '#0F172A',
      bg: '#F8FAFC',
    },
  ];
  const gap = 10;
  const cardW = (innerW - gap * (kpis.length - 1)) / kpis.length;
  const cardH = 54;
  kpis.forEach((k, idx) => {
    const cx = padX + idx * (cardW + gap);
    fillRoundedRect(ctx, cx, y, cardW, cardH, 7, k.bg, '#CBD5E1', 0.9);
    setFont(ctx, 10, 'bold', false);
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(k.label, cx + cardW / 2, y + 16, cardW - 12);

    setFont(ctx, 19, 'bold', false);
    ctx.fillStyle = k.color;
    ctx.fillText(k.val, cx + cardW / 2, y + 38, cardW - 12);
  });

  return y + cardH + 14;
}

/**
 * Render Rekapitulasi Per Unit / Depo ke JPG Resolusi Tinggi (full rows, tanpa terpotong)
 */
export function renderStockOpnameRecapUnitJpgDataUrl(
  plan: StockOpnamePlanItem,
  customRecap?: StockOpnameRecapSummary,
  scopeSubtitle?: string
): string {
  const recap = customRecap || computeStockOpnameRecap([plan]);
  const LOGICAL_W = 1120;
  const SCALE = 2;
  const PAD_X = 28;
  const TOP_Y = 26;
  const INNER_W = LOGICAL_W - PAD_X * 2;

  const cols = [
    { label: 'No', w: 42, align: 'center' as const },
    { label: 'Kol', w: 46, align: 'center' as const },
    { label: 'Unit / Seksi', w: 175, align: 'center' as const },
    { label: 'Penanggung Jawab', w: 155, align: 'center' as const },
    { label: 'Pelaksana', w: 66, align: 'center' as const },
    { label: 'Orientasi', w: 66, align: 'center' as const },
    { label: 'Unik', w: 58, align: 'center' as const },
    { label: 'Daftar Personil', w: INNER_W - (42 + 46 + 175 + 155 + 66 + 66 + 58), align: 'left' as const },
  ];

  // Measure offscreen context first
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) throw new Error('Kanvas browser tidak tersedia.');

  const headerRowH = 30;
  const rowFont = 10.5;
  const lineH = 14.5;
  const rowPadY = 8;

  const measuredRows = recap.unitRows.map((ur, idx) => {
    setFont(mCtx, rowFont, 'bold', false);
    const unitTitleLines = wrapTextLines(
      mCtx,
      ur.subGroupLabels.length > 0 ? `${ur.unitTitle}\n(Sub: ${ur.subGroupLabels.join(' · ')})` : ur.unitTitle,
      cols[2].w - 14
    );
    setFont(mCtx, rowFont, 'normal', false);
    const pjLines = wrapTextLines(mCtx, ur.pjName || '-', cols[3].w - 14);
    const membersText =
      [
        ...ur.pelaksanaNames,
        ...ur.orientasiNames.map((n) => `Orientasi: ${n}`),
      ].join(', ') || '-';
    const memberLines = wrapTextLines(mCtx, membersText, cols[7].w - 16);

    const maxLines = Math.max(1, unitTitleLines.length, pjLines.length, memberLines.length);
    const rowH = Math.max(28, maxLines * lineH + rowPadY * 2);
    return {
      idx,
      ur,
      unitTitleLines,
      pjLines,
      memberLines,
      rowH,
    };
  });

  const tableBodyH =
    measuredRows.length > 0 ? measuredRows.reduce((s, r) => s + r.rowH, 0) : 48;
  const headerBlockH = 38 + 4 + 28 + 10 + 54 + 14; // matches drawRecapHeaderAndKpis
  const footerH = 36;
  const LOGICAL_H = Math.max(420, TOP_Y + headerBlockH + headerRowH + tableBodyH + footerH + 16);

  const canvas = document.createElement('canvas');
  canvas.width = LOGICAL_W * SCALE;
  canvas.height = LOGICAL_H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas browser tidak tersedia.');

  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  // Subtle page border
  drawRoundedRectPath(ctx, 12, 12, LOGICAL_W - 24, LOGICAL_H - 24, 10);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.stroke();

  const colors = resolveStockOpnameColors(plan.colorConfig);
  const periodText = scopeSubtitle || plan.periodLabel;
  let y = drawRecapHeaderAndKpis(
    ctx,
    LOGICAL_W,
    PAD_X,
    TOP_Y,
    `RSUD BAYU ASIH — INSTALASI FARMASI · ${plan.title} (${periodText})`,
    `REKAPITULASI PENUGASAN PER UNIT / DEPO (${recap.unitRows.length} UNIT · ${recap.uniquePersonnelCount} PERSONIL UNIK)`,
    recap,
    colors.pelaksanaHeaderBg,
    colors.pelaksanaHeaderText,
    colors.unitTitleBg,
    colors.unitTitleText,
    colors.cardBorder
  );

  // Table Header
  let x = PAD_X;
  cols.forEach((col) => {
    ctx.fillStyle = colors.pelaksanaHeaderBg;
    ctx.fillRect(x, y, col.w, headerRowH);
    ctx.strokeStyle = colors.cardBorder;
    ctx.lineWidth = 0.75;
    ctx.strokeRect(x, y, col.w, headerRowH);

    setFont(ctx, 10.5, 'bold', false);
    ctx.fillStyle = colors.pelaksanaHeaderText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(col.label, x + col.w / 2, y + headerRowH / 2, col.w - 8);
    x += col.w;
  });
  y += headerRowH;

  if (measuredRows.length === 0) {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(PAD_X, y, INNER_W, 48);
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(PAD_X, y, INNER_W, 48);
    setFont(ctx, 11, 'normal', true);
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Belum ada data unit Stock Opname.', PAD_X + INNER_W / 2, y + 24);
    y += 48;
  } else {
    for (const row of measuredRows) {
      const bg = row.idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
      let cx = PAD_X;

      const cells: Array<{
        lines: string[];
        bold?: boolean;
        color?: string;
        align: 'center' | 'left';
      }> = [
        { lines: [String(row.idx + 1)], color: '#475569', align: 'center' },
        { lines: [String(row.ur.columnIndex)], color: '#334155', align: 'center' },
        { lines: row.unitTitleLines, bold: true, color: '#0F172A', align: 'center' },
        { lines: row.pjLines, color: '#1E293B', align: 'center' },
        { lines: [String(row.ur.pelaksanaCount)], bold: true, color: '#B45309', align: 'center' },
        { lines: [String(row.ur.orientasiCount)], bold: true, color: '#047857', align: 'center' },
        { lines: [String(row.ur.uniquePeopleCount)], bold: true, color: '#1D4ED8', align: 'center' },
        { lines: row.memberLines, color: '#1E293B', align: 'left' },
      ];

      cols.forEach((col, cIdx) => {
        ctx.fillStyle = bg;
        ctx.fillRect(cx, y, col.w, row.rowH);
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 0.65;
        ctx.strokeRect(cx, y, col.w, row.rowH);

        const cell = cells[cIdx];
        setFont(ctx, rowFont, cell.bold ? 'bold' : 'normal', false);
        ctx.fillStyle = cell.color || '#0F172A';
        ctx.textAlign = cell.align;
        ctx.textBaseline = 'middle';

        const blockH = cell.lines.length * lineH;
        const startTextY = y + (row.rowH - blockH) / 2 + lineH / 2;
        cell.lines.forEach((line, lIdx) => {
          const textX = cell.align === 'center' ? cx + col.w / 2 : cx + 8;
          ctx.fillText(line, textX, startTextY + lIdx * lineH, col.w - 14);
        });
        cx += col.w;
      });

      y += row.rowH;
    }
  }

  // Footer
  setFont(ctx, 9.5, 'bold', true);
  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(plan.footerLabel || 'Instalasi Farmasi RSUD Bayu Asih', PAD_X, LOGICAL_H - 24);

  setFont(ctx, 9, 'normal', false);
  ctx.fillStyle = '#64748B';
  ctx.textAlign = 'right';
  ctx.fillText(
    `Diunduh: ${new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}`,
    LOGICAL_W - PAD_X,
    LOGICAL_H - 24
  );

  return canvas.toDataURL('image/jpeg', 0.95);
}

/**
 * Render Rekapitulasi Per Nama Pegawai ke JPG Resolusi Tinggi (semua baris tampil lengkap)
 */
export function renderStockOpnameRecapPersonJpgDataUrl(
  plan: StockOpnamePlanItem,
  customRecap?: StockOpnameRecapSummary,
  scopeSubtitle?: string
): string {
  const recap = customRecap || computeStockOpnameRecap([plan]);
  const LOGICAL_W = 1120;
  const SCALE = 2;
  const PAD_X = 28;
  const TOP_Y = 26;
  const INNER_W = LOGICAL_W - PAD_X * 2;

  const cols = [
    { label: 'No', w: 42, align: 'center' as const },
    { label: 'Nama Pegawai', w: 210, align: 'center' as const },
    { label: 'Jml Tugas', w: 72, align: 'center' as const },
    { label: 'Peran', w: 156, align: 'center' as const },
    { label: 'Unit / Sub-Unit Penugasan', w: 390, align: 'left' as const },
    { label: 'Catatan Jadwal', w: INNER_W - (42 + 210 + 72 + 156 + 390), align: 'left' as const },
  ];

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) throw new Error('Kanvas browser tidak tersedia.');

  const headerRowH = 30;
  const rowFont = 10.2;
  const lineH = 14.2;
  const rowPadY = 7;

  const multiPeriod = new Set(
    recap.personRows.flatMap((pr) => pr.assignments.map((a) => a.periodLabel))
  ).size > 1;

  const measuredRows = recap.personRows.map((pr, idx) => {
    setFont(mCtx, rowFont, 'bold', false);
    const nameLines = wrapTextLines(mCtx, pr.displayName, cols[1].w - 14);
    setFont(mCtx, rowFont, 'normal', false);
    const roleLines = wrapTextLines(mCtx, pr.roles.join(', '), cols[3].w - 14);
    const unitText = pr.assignments
      .map((a) => {
        const base = a.subGroupTitle
          ? `${a.unitTitle} (${a.subGroupTitle}) [${a.role}]`
          : `${a.unitTitle} [${a.role}]`;
        return multiPeriod ? `${base} · ${a.periodLabel}` : base;
      })
      .join(' · ');
    const unitLines = wrapTextLines(mCtx, unitText || '-', cols[4].w - 16);
    const notesText =
      pr.assignments
        .map((a) => a.scheduleNote)
        .filter(Boolean)
        .join('; ') || '-';
    const noteLines = wrapTextLines(mCtx, notesText, cols[5].w - 16);

    const maxLines = Math.max(1, nameLines.length, roleLines.length, unitLines.length, noteLines.length);
    const rowH = Math.max(26, maxLines * lineH + rowPadY * 2);
    return {
      idx,
      pr,
      nameLines,
      roleLines,
      unitLines,
      noteLines,
      rowH,
    };
  });

  const tableBodyH =
    measuredRows.length > 0 ? measuredRows.reduce((s, r) => s + r.rowH, 0) : 48;
  const headerBlockH = 38 + 4 + 28 + 10 + 54 + 14;
  const footerH = 36;
  const LOGICAL_H = Math.max(420, TOP_Y + headerBlockH + headerRowH + tableBodyH + footerH + 16);

  const canvas = document.createElement('canvas');
  canvas.width = LOGICAL_W * SCALE;
  canvas.height = LOGICAL_H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas browser tidak tersedia.');

  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  drawRoundedRectPath(ctx, 12, 12, LOGICAL_W - 24, LOGICAL_H - 24, 10);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.stroke();

  const colors = resolveStockOpnameColors(plan.colorConfig);
  const periodText = scopeSubtitle || plan.periodLabel;
  let y = drawRecapHeaderAndKpis(
    ctx,
    LOGICAL_W,
    PAD_X,
    TOP_Y,
    `RSUD BAYU ASIH — INSTALASI FARMASI · ${plan.title} (${periodText})`,
    `REKAPITULASI PENUGASAN PER NAMA PEGAWAI (${recap.uniquePersonnelCount} PERSONIL UNIK · ${recap.totalAssignmentsCount} TOTAL PENUGASAN)`,
    recap,
    colors.pelaksanaHeaderBg,
    colors.pelaksanaHeaderText,
    colors.unitTitleBg,
    colors.unitTitleText,
    colors.cardBorder
  );

  // Table Header
  let x = PAD_X;
  cols.forEach((col) => {
    ctx.fillStyle = colors.pelaksanaHeaderBg;
    ctx.fillRect(x, y, col.w, headerRowH);
    ctx.strokeStyle = colors.cardBorder;
    ctx.lineWidth = 0.75;
    ctx.strokeRect(x, y, col.w, headerRowH);

    setFont(ctx, 10.5, 'bold', false);
    ctx.fillStyle = colors.pelaksanaHeaderText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(col.label, x + col.w / 2, y + headerRowH / 2, col.w - 8);
    x += col.w;
  });
  y += headerRowH;

  const roleColorMap: Record<StockOpnameRoleType, string> = {
    'Ka. Instalasi': '#334155',
    PJ: '#0369A1',
    'Pelaksana SO': '#B45309',
    Orientasi: '#047857',
  };

  if (measuredRows.length === 0) {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(PAD_X, y, INNER_W, 48);
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(PAD_X, y, INNER_W, 48);
    setFont(ctx, 11, 'normal', true);
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Belum ada data penugasan personil.', PAD_X + INNER_W / 2, y + 24);
    y += 48;
  } else {
    for (const row of measuredRows) {
      const bg =
        row.pr.assignmentCount > 1
          ? '#FFFBEB'
          : row.idx % 2 === 1
            ? '#F8FAFC'
            : '#FFFFFF';
      let cx = PAD_X;
      const primaryRole = row.pr.roles[0];

      const cells: Array<{
        lines: string[];
        bold?: boolean;
        color?: string;
        align: 'center' | 'left';
      }> = [
        { lines: [String(row.idx + 1)], color: '#475569', align: 'center' },
        { lines: row.nameLines, bold: true, color: '#0F172A', align: 'center' },
        {
          lines: [String(row.pr.assignmentCount)],
          bold: true,
          color: row.pr.assignmentCount > 1 ? '#B45309' : '#0F172A',
          align: 'center',
        },
        {
          lines: row.roleLines,
          bold: true,
          color: primaryRole ? roleColorMap[primaryRole] : '#1E293B',
          align: 'center',
        },
        { lines: row.unitLines, color: '#1E293B', align: 'left' },
        { lines: row.noteLines, color: '#475569', align: 'left' },
      ];

      cols.forEach((col, cIdx) => {
        ctx.fillStyle = bg;
        ctx.fillRect(cx, y, col.w, row.rowH);
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 0.65;
        ctx.strokeRect(cx, y, col.w, row.rowH);

        const cell = cells[cIdx];
        setFont(ctx, rowFont, cell.bold ? 'bold' : 'normal', false);
        ctx.fillStyle = cell.color || '#0F172A';
        ctx.textAlign = cell.align;
        ctx.textBaseline = 'middle';

        const blockH = cell.lines.length * lineH;
        const startTextY = y + (row.rowH - blockH) / 2 + lineH / 2;
        cell.lines.forEach((line, lIdx) => {
          const textX = cell.align === 'center' ? cx + col.w / 2 : cx + 8;
          ctx.fillText(line, textX, startTextY + lIdx * lineH, col.w - 14);
        });
        cx += col.w;
      });

      y += row.rowH;
    }
  }

  // Legend & Footer
  setFont(ctx, 9, 'normal', true);
  ctx.fillStyle = '#B45309';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    '* Baris kuning menandakan personil dengan lebih dari 1 penugasan',
    PAD_X,
    LOGICAL_H - 24
  );

  setFont(ctx, 9, 'normal', false);
  ctx.fillStyle = '#64748B';
  ctx.textAlign = 'right';
  ctx.fillText(
    `${plan.footerLabel || 'Farmasi RSUD Bayu Asih'} · ${new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })}`,
    LOGICAL_W - PAD_X,
    LOGICAL_H - 24
  );

  return canvas.toDataURL('image/jpeg', 0.95);
}

export async function downloadJpgDataUrl(dataUrl: string, filename: string): Promise<void> {
  const parts = dataUrl.split(',');
  if (parts.length < 2) {
    throw new Error('Format gambar JPG tidak valid.');
  }
  const binary = atob(parts[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'image/jpeg' });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}

export async function downloadStockOpnameBaganJpg(plan: StockOpnamePlanItem): Promise<void> {
  const slug = buildStockOpnameSlug(plan.periodLabel);
  const dataUrl = renderStockOpnameBaganJpgDataUrl(plan);
  await downloadJpgDataUrl(dataUrl, `stock-opname-bagan-${slug}.jpg`);
}

export async function downloadStockOpnameRecapUnitJpg(
  plan: StockOpnamePlanItem,
  customRecap?: StockOpnameRecapSummary,
  scopeSubtitle?: string
): Promise<void> {
  const slug = buildStockOpnameSlug(scopeSubtitle || plan.periodLabel);
  const dataUrl = renderStockOpnameRecapUnitJpgDataUrl(plan, customRecap, scopeSubtitle);
  await downloadJpgDataUrl(dataUrl, `stock-opname-rekap-unit-${slug}.jpg`);
}

export async function downloadStockOpnameRecapPersonJpg(
  plan: StockOpnamePlanItem,
  customRecap?: StockOpnameRecapSummary,
  scopeSubtitle?: string
): Promise<void> {
  const slug = buildStockOpnameSlug(scopeSubtitle || plan.periodLabel);
  const dataUrl = renderStockOpnameRecapPersonJpgDataUrl(plan, customRecap, scopeSubtitle);
  await downloadJpgDataUrl(dataUrl, `stock-opname-rekap-pegawai-${slug}.jpg`);
}

export async function downloadAllStockOpnameJpg(
  plan: StockOpnamePlanItem,
  customRecap?: StockOpnameRecapSummary,
  scopeSubtitle?: string
): Promise<void> {
  await downloadStockOpnameBaganJpg(plan);
  await new Promise((resolve) => setTimeout(resolve, 240));
  await downloadStockOpnameRecapUnitJpg(plan, customRecap, scopeSubtitle);
  await new Promise((resolve) => setTimeout(resolve, 240));
  await downloadStockOpnameRecapPersonJpg(plan, customRecap, scopeSubtitle);
}
