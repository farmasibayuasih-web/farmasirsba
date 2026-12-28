import React, { useState } from 'react';
import { Smartphone, Download, Share, Copy, Check, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const InstallAppSection: React.FC = () => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
              Aplikasi Web Progresif (PWA)
            </p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              Unduh & Pasang di Android atau iPhone
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              ArsipPegawai mendukung pemasangan langsung ke layar utama Android maupun iPhone tanpa perlu Play Store atau App Store, berjalan layar penuh seperti aplikasi asli, dan menyimpan antarmuka untuk akses cepat.
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-2 shrink-0">
            {isInstalled ? (
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-5 h-5" />
                <span>Sudah Terpasang sebagai Aplikasi</span>
              </div>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={install}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Pasang Aplikasi Sekarang</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Tautan Disalin' : 'Salin Tautan untuk Dibuka di HP'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950 flex items-center justify-center text-blue-700 dark:text-blue-400">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Cara Pasang di Android
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Google Chrome / Samsung Internet / Edge
              </p>
            </div>
          </div>

          <ol className="mt-5 space-y-3 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
            <li>
              Buka alamat portal ini di browser <strong className="text-slate-900 dark:text-white">Google Chrome</strong> pada ponsel Android Anda.
            </li>
            <li>
              Ketuk tombol <strong className="text-slate-900 dark:text-white">Pasang Aplikasi</strong> di bilah atas, atau buka menu titik tiga di pojok kanan atas Chrome.
            </li>
            <li>
              Pilih <strong className="text-slate-900 dark:text-white">Instal aplikasi</strong> atau <strong className="text-slate-900 dark:text-white">Tambahkan ke layar utama</strong>, lalu konfirmasi <strong className="text-slate-900 dark:text-white">Instal</strong>.
            </li>
            <li>
              Ikon <strong className="text-slate-900 dark:text-white">ArsipPegawai</strong> akan muncul di laci aplikasi dan layar utama Android Anda.
            </li>
          </ol>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950 flex items-center justify-center text-blue-700 dark:text-blue-400">
              <Share className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Cara Pasang di iPhone & iPad
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Apple Safari (iOS 16+)
              </p>
            </div>
          </div>

          <ol className="mt-5 space-y-3 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
            <li>
              Buka alamat portal ini menggunakan browser bawaan <strong className="text-slate-900 dark:text-white">Safari</strong> di iPhone Anda.
            </li>
            <li>
              Ketuk ikon <strong className="text-slate-900 dark:text-white">Bagikan (Share)</strong> berbentuk kotak dengan panah ke atas di bilah bawah Safari.
            </li>
            <li>
              Gulir ke bawah dan pilih <strong className="text-slate-900 dark:text-white">Tambah ke Layar Utama (Add to Home Screen)</strong>.
            </li>
            <li>
              Ketuk <strong className="text-slate-900 dark:text-white">Tambah</strong> di kanan atas. Aplikasi kini terbuka dalam mode layar penuh mandiri.
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
};
