import React, { useState } from 'react';
import { Download, Share, Smartphone, X, Check, Copy } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  onOpenInstallTab?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  onOpenInstallTab,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (onOpenInstallTab && !isIOS) {
      onOpenInstallTab();
      return;
    }
    setShowGuideModal(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleAction}
        className={`inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-200 dark:hover:bg-blue-900/60 transition-colors font-medium whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'min-h-[44px] px-3 text-xs' : 'min-h-[40px] px-3.5 py-2 text-xs'
        }`}
      >
        {isInstallable ? (
          <Download className="w-4 h-4 shrink-0" />
        ) : (
          <Smartphone className="w-4 h-4 shrink-0" />
        )}
        <span>{isInstallable ? 'Pasang Aplikasi' : 'Unduh di HP'}</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3
                  id="pwa-guide-title"
                  className="text-lg font-bold text-slate-900 dark:text-white"
                >
                  Pasang ArsipPegawai di {isIOS ? 'iPhone / iPad' : 'Android & iPhone'}
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Jadikan portal ini aplikasi mandiri di layar utama perangkat Anda.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup panduan"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  iPhone / iPad (Safari)
                </p>
                <ol className="mt-2 space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                  <li>
                    Buka tautan ini di browser <strong className="text-slate-900 dark:text-white">Safari</strong>.
                  </li>
                  <li className="flex items-center gap-1.5 flex-wrap">
                    <span>1. Ketuk tombol</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400">
                      <Share className="w-3.5 h-3.5" /> Bagikan (Share)
                    </span>
                    <span>di bilah bawah Safari.</span>
                  </li>
                  <li>
                    Pilih <strong className="text-slate-900 dark:text-white">Tambah ke Layar Utama (Add to Home Screen)</strong>, lalu ketuk <strong className="text-slate-900 dark:text-white">Tambah</strong>.
                  </li>
                </ol>
              </div>

              {!isIOS && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Android (Google Chrome)
                  </p>
                  <ol className="mt-2 space-y-1.5 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                    <li>Buka halaman ini menggunakan Google Chrome.</li>
                    <li>Ketuk ikon menu tiga titik di kanan atas.</li>
                    <li>
                      Pilih <strong className="text-slate-900 dark:text-white">Tambahkan ke layar utama</strong> atau <strong className="text-slate-900 dark:text-white">Instal aplikasi</strong>.
                    </li>
                  </ol>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Tautan Disalin' : 'Salin Tautan Aplikasi'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  className="min-h-[44px] rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  Mengerti
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
