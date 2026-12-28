import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  X,
} from 'lucide-react';
import type { FileItem } from '../types/vault';
import {
  fetchVaultFilePreview,
  fetchVaultFilePreviewBlobUrl,
  formatBytes,
  type FilePreviewResponse,
} from '../lib/vaultApi';

interface FilePreviewModalProps {
  file: FileItem;
  folderLabel: string;
  downloading: boolean;
  onClose: () => void;
  onDownload: () => void;
}

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({
  file,
  folderLabel,
  downloading,
  onClose,
  onDownload,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<FilePreviewResponse | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;

    const load = async () => {
      setLoading(true);
      setError(null);
      setPreview(null);
      setBlobUrl(null);
      setActiveSheetIdx(0);
      try {
        const res = await fetchVaultFilePreview(file.id);
        if (cancelled) return;
        setPreview(res);
        if (res.kind === 'pdf' || res.kind === 'image') {
          const url = await fetchVaultFilePreviewBlobUrl(file.id);
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          createdUrl = url;
          setBlobUrl(url);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Gagal memuat pratinjau berkas.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [file.id]);

  const activeSheet =
    preview && preview.kind === 'excel'
      ? preview.sheets[activeSheetIdx] || preview.sheets[0]
      : null;

  const sheetLayout = React.useMemo(() => {
    if (!activeSheet) return null;

    // Detect Jadwal Jaga Shift date columns (row 2 has day numbers 1..31 starting at col 3)
    const row2 = activeSheet.rows.find((r) => r.rowIndex === 2);
    const shiftDateCols = new Set<number>();
    if (row2) {
      row2.cells.forEach((c) => {
        if (c.colIndex >= 3 && /^(?:[1-9]|[12]\d|3[01])$/.test(c.value.trim())) {
          shiftDateCols.add(c.colIndex);
        }
      });
    }
    const isShiftSheet = shiftDateCols.size >= 15;

    // Detect Matriks Kehadiran date columns (row 6 has dd/mm\nDay headers starting at col 3)
    const row6 = activeSheet.rows.find((r) => r.rowIndex === 6);
    const matrixDateCols = new Set<number>();
    if (row6) {
      row6.cells.forEach((c) => {
        if (c.colIndex >= 3 && /^\d{2}\/\d{2}(?:\s|\n|$)/.test(c.value.trim())) {
          matrixDateCols.add(c.colIndex);
        }
      });
    }
    const isMatrixSheet = !isShiftSheet && matrixDateCols.size >= 1;

    if (!isShiftSheet && !isMatrixSheet) {
      return null;
    }

    const totalCols = Math.max(
      activeSheet.totalCols || 0,
      activeSheet.colWidths?.length || 0
    );
    const dateCols = isShiftSheet ? shiftDateCols : matrixDateCols;
    const squarePx: '36' | '42' = isShiftSheet ? '36' : '42';

    const colWidthClasses: string[] = [];
    for (let c = 1; c <= totalCols; c += 1) {
      if (c === 1) {
        colWidthClasses.push('w-10');
      } else if (c === 2) {
        colWidthClasses.push('w-[240px]');
      } else if (dateCols.has(c)) {
        colWidthClasses.push(squarePx === '36' ? 'w-9' : 'w-[42px]');
      } else if (isShiftSheet) {
        colWidthClasses.push('w-9');
      } else {
        colWidthClasses.push('w-[64px]');
      }
    }

    return {
      isShiftSheet,
      isMatrixSheet,
      dateCols,
      squarePx,
      colWidthClasses,
    };
  }, [activeSheet]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="file-preview-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[90vh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              {preview?.kind === 'excel' ? (
                <FileSpreadsheet className="w-5 h-5" />
              ) : (
                <FileText className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="file-preview-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white truncate"
              >
                {file.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                {folderLabel} · {file.originalName} · {formatBytes(file.sizeBytes)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button
              type="button"
              disabled={downloading}
              onClick={onDownload}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{downloading ? 'Mengunduh...' : 'Unduh Excel / File'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Tutup pratinjau"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Multi-sheet tabs for Excel */}
        {preview?.kind === 'excel' && preview.sheets.length > 1 && (
          <div className="px-4 sm:px-6 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto shrink-0">
            {preview.sheets.map((sheet, idx) => (
              <button
                key={`${sheet.name}-${idx}`}
                type="button"
                onClick={() => setActiveSheetIdx(idx)}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  idx === activeSheetIdx
                    ? 'bg-blue-700 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {sheet.name}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-hidden p-3 sm:p-5 bg-slate-100/70 dark:bg-slate-950/60 flex flex-col">
          {loading ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-blue-700 dark:text-blue-400" />
              <p className="mt-3 text-sm font-medium">Memuat pratinjau dokumen...</p>
            </div>
          ) : error ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
              <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center">
                <AlertCircle className="w-6 h-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">{error}</p>
              <button
                type="button"
                onClick={onDownload}
                className="mt-4 min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh File Langsung</span>
              </button>
            </div>
          ) : preview?.kind === 'excel' && activeSheet ? (
            <div className="flex-1 min-h-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-white overflow-auto shadow-xs">
              <table
                className={`border-collapse text-[11px] leading-snug text-slate-900 tabular-nums ${
                  sheetLayout ? 'table-fixed w-max' : 'min-w-max'
                }`}
              >
                {sheetLayout && (
                  <colgroup>
                    {sheetLayout.colWidthClasses.map((cls, idx) => (
                      <col key={idx} className={cls} />
                    ))}
                  </colgroup>
                )}
                <tbody>
                  {activeSheet.rows.map((row) => {
                    const isSquareGridRow =
                      sheetLayout &&
                      ((sheetLayout.isShiftSheet && row.rowIndex >= 2) ||
                        (sheetLayout.isMatrixSheet && row.rowIndex >= 6));
                    const squareHeightCls = isSquareGridRow
                      ? sheetLayout.squarePx === '36'
                        ? 'h-9'
                        : 'h-[42px]'
                      : '';
                    return (
                      <tr key={row.rowIndex} className={squareHeightCls}>
                        {row.cells.map((cell) => {
                          const isDateColCell =
                            !!sheetLayout &&
                            !cell.colSpan &&
                            sheetLayout.dateCols.has(cell.colIndex);
                          const isLongText = !sheetLayout && cell.value.length > 38;
                          return (
                            <td
                              key={`${row.rowIndex}-${cell.colIndex}`}
                              colSpan={cell.colSpan}
                              rowSpan={cell.rowSpan}
                              className={`border border-slate-300 align-middle ${
                                isDateColCell
                                  ? 'p-0 text-center whitespace-pre-line leading-tight text-[10.5px]'
                                  : `px-2 py-1 ${
                                      isLongText
                                        ? 'min-w-[180px] max-w-[360px] whitespace-normal'
                                        : sheetLayout && cell.colIndex === 2 && !cell.colSpan
                                          ? 'truncate'
                                          : 'whitespace-nowrap'
                                    }`
                              }`}
                              style={{
                                backgroundColor: cell.bg || undefined,
                                color: cell.fg || undefined,
                                fontWeight: cell.bold ? 700 : 400,
                                fontStyle: cell.italic ? 'italic' : 'normal',
                                textAlign: isDateColCell ? 'center' : cell.align || 'left',
                              }}
                            >
                              {cell.value}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {activeSheet.totalRows > activeSheet.rows.length && (
                <div className="p-3 text-xs text-slate-500 bg-slate-50 border-t border-slate-200">
                  Menampilkan {activeSheet.rows.length} dari {activeSheet.totalRows} baris. Unduh file untuk melihat seluruh data.
                </div>
              )}
            </div>
          ) : preview?.kind === 'pdf' && blobUrl ? (
            <iframe
              src={blobUrl}
              title={file.name}
              className="w-full flex-1 min-h-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-white"
            />
          ) : preview?.kind === 'image' && blobUrl ? (
            <div className="flex-1 min-h-0 flex items-center justify-center overflow-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
              <img
                src={blobUrl}
                alt={file.name}
                className="max-w-full max-h-full object-contain rounded-lg"
              />
            </div>
          ) : preview?.kind === 'text' ? (
            <pre className="flex-1 min-h-0 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-xs font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
              {preview.content}
            </pre>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Pratinjau langsung belum didukung untuk format berkas ini.
              </p>
              <button
                type="button"
                onClick={onDownload}
                className="mt-4 min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh File</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
