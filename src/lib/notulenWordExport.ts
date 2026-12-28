import {
  OFFICIAL_BAYU_ASIH_KOP_IMAGE,
  sanitizeNotulenBodyHtml,
  type NotulenLetterItem,
} from '../types/vault';

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function nl2brEscaped(text: string): string {
  return escapeHtml(text).replace(/\r?\n/g, '<br />');
}

function buildKopCrestSvgDataUri(): string {
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">',
    '<path d="M12 8 H52 L49 40 Q32 58 32 58 Q32 58 15 40 Z" fill="#14532D" stroke="#D97706" stroke-width="3"/>',
    '<rect x="18" y="18" width="28" height="9" fill="#DC2626" stroke="#FDE047" stroke-width="1.2"/>',
    '<rect x="29" y="30" width="6" height="18" fill="#FACC15"/>',
    '<rect x="23" y="36" width="18" height="6" fill="#FACC15"/>',
    '</svg>',
  ].join('');
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

let cachedKopDataUri: string | null = null;

async function resolveAssetDataUri(relativeUrl: string): Promise<string> {
  if (relativeUrl === OFFICIAL_BAYU_ASIH_KOP_IMAGE && cachedKopDataUri) {
    return cachedKopDataUri;
  }
  try {
    const res = await fetch(relativeUrl);
    if (!res.ok) throw new Error('fetch_failed');
    const blob = await res.blob();
    const dataUri = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('read_failed'));
      reader.readAsDataURL(blob);
    });
    if (relativeUrl === OFFICIAL_BAYU_ASIH_KOP_IMAGE && dataUri) {
      cachedKopDataUri = dataUri;
    }
    return dataUri || `${window.location.origin}${relativeUrl}`;
  } catch {
    return `${window.location.origin}${relativeUrl}`;
  }
}

export async function downloadNotulenLetterWord(letter: NotulenLetterItem): Promise<void> {
  const kop = letter.kop;
  const pt = letter.fontSizePt === 11 ? 11 : 12;
  const safeBody = sanitizeNotulenBodyHtml(letter.bodyHtml);

  let kopHtml = '';
  if (kop.logoVariant === 'official_banner') {
    const kopImgSrc = await resolveAssetDataUri(OFFICIAL_BAYU_ASIH_KOP_IMAGE);
    kopHtml = `
      <div style="text-align:center; margin-bottom:12pt;">
        <img src="${escapeHtml(
          kopImgSrc
        )}" width="642" height="147" alt="KOP Surat RSUD Bayu Asih Kabupaten Purwakarta" style="width:170mm; height:39mm; display:block; margin:0 auto;" />
      </div>
    `;
  } else {
    const logoSrc =
      kop.logoVariant === 'purwakarta'
        ? buildKopCrestSvgDataUri()
        : kop.logoVariant === 'bayu_asih'
          ? await resolveAssetDataUri(
              '/assets/aistudio/Logo_Instalasi_Farmasi_Rumah_Sakit__1__444cc1d3.png'
            )
          : '';

    kopHtml = `
      <table style="width:100%; border-collapse:collapse; border-bottom:3pt solid #000000; margin-bottom:2pt;">
        <tr>
          ${
            logoSrc
              ? `<td style="width:68pt; vertical-align:middle; text-align:center; padding-bottom:6pt;"><img src="${escapeHtml(
                  logoSrc
                )}" width="58" height="58" alt="Logo" /></td>`
              : ''
          }
          <td style="text-align:center; vertical-align:middle; padding-bottom:6pt;">
            ${
              kop.instansiParent.trim()
                ? `<div style="font-size:12pt; font-weight:bold; letter-spacing:0.4pt;">${escapeHtml(
                    kop.instansiParent.toUpperCase()
                  )}</div>`
                : ''
            }
            ${
              kop.instansiName.trim()
                ? `<div style="font-size:15pt; font-weight:bold; letter-spacing:0.3pt;">${escapeHtml(
                    kop.instansiName.toUpperCase()
                  )}</div>`
                : ''
            }
            ${
              kop.unitName.trim()
                ? `<div style="font-size:12pt; font-weight:bold;">${escapeHtml(
                    kop.unitName.toUpperCase()
                  )}</div>`
                : ''
            }
            ${
              kop.address.trim()
                ? `<div style="font-size:9.5pt;">${escapeHtml(kop.address)}</div>`
                : ''
            }
            ${
              kop.contactLine.trim()
                ? `<div style="font-size:9.5pt;">${escapeHtml(kop.contactLine)}</div>`
                : ''
            }
            ${
              kop.websiteLine.trim()
                ? `<div style="font-size:9.5pt;">${escapeHtml(kop.websiteLine)}</div>`
                : ''
            }
          </td>
        </tr>
      </table>
      <div style="border-top:0.75pt solid #000000; margin-bottom:14pt;"></div>
    `;
  }

  const signatureHtml = `
    <table style="width:100%; border-collapse:collapse; margin-top:16pt;">
      <tr>
        <td style="width:48%;"></td>
        <td style="width:52%; vertical-align:top; font-size:${pt}pt; line-height:1.35;">
          ${nl2brEscaped(letter.signerTitle)}
          <div style="height:48pt;"></div>
          ${
            letter.signerName.trim()
              ? `<div style="font-weight:bold; text-decoration:underline;">${escapeHtml(
                  letter.signerName
                )}</div>`
              : ''
          }
          ${
            letter.signerNip.trim()
              ? `<div>${escapeHtml(letter.signerNip)}</div>`
              : ''
          }
        </td>
      </tr>
    </table>
  `;

  const scheduleHtml =
    letter.includeScheduleAttachment && letter.scheduleRows.length > 0
      ? `
      <br clear="all" style="page-break-before:always;" />
      <table style="border-collapse:collapse; font-size:10pt; margin-bottom:10pt;">
        <tr><td style="width:76pt;">Lampiran I</td><td style="width:12pt;">:</td><td>${escapeHtml(
          letter.hal.replace(/\s+/g, ' ')
        )}</td></tr>
        <tr><td>Nomor</td><td>:</td><td>${escapeHtml(letter.nomor || '-')}</td></tr>
        <tr><td>Tanggal</td><td>:</td><td>${escapeHtml(
          letter.tempatTanggal.replace(/^Purwakarta,\s*/i, '') || '-'
        )}</td></tr>
      </table>
      <div style="text-align:center; font-weight:bold; font-size:11.5pt; margin-bottom:10pt;">
        ${nl2brEscaped(letter.scheduleAttachmentTitle.toUpperCase())}
      </div>
      <table style="width:100%; border-collapse:collapse; font-size:9.5pt;">
        <thead>
          <tr style="background:#E2E8F0; font-weight:bold; text-align:center;">
            <th style="border:1pt solid #000000; padding:4pt; width:28pt;">No</th>
            <th style="border:1pt solid #000000; padding:4pt;">Hari / Tanggal</th>
            <th style="border:1pt solid #000000; padding:4pt;">Waktu</th>
            <th style="border:1pt solid #000000; padding:4pt;">Kegiatan / Materi</th>
            <th style="border:1pt solid #000000; padding:4pt;">Pemateri / PIC</th>
            <th style="border:1pt solid #000000; padding:4pt;">Keterangan</th>
          </tr>
        </thead>
        <tbody>
          ${letter.scheduleRows
            .map(
              (r, idx) => `
              <tr>
                <td style="border:1pt solid #000000; padding:4pt; text-align:center;">${idx + 1}</td>
                <td style="border:1pt solid #000000; padding:4pt;">${nl2brEscaped(r.hariTanggal)}</td>
                <td style="border:1pt solid #000000; padding:4pt; text-align:center;">${nl2brEscaped(
                  r.waktu
                )}</td>
                <td style="border:1pt solid #000000; padding:4pt;">${nl2brEscaped(r.kegiatan)}</td>
                <td style="border:1pt solid #000000; padding:4pt;">${nl2brEscaped(r.pemateri)}</td>
                <td style="border:1pt solid #000000; padding:4pt;">${nl2brEscaped(r.keterangan)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
      ${
        letter.scheduleAttachmentNote.trim()
          ? `<div style="margin-top:10pt; font-size:10pt;"><b>Keterangan:</b><br />${nl2brEscaped(
              letter.scheduleAttachmentNote
            )}</div>`
          : ''
      }
      ${signatureHtml}
    `
      : '';

  const participantsHtml =
    letter.includeParticipantsAttachment && letter.participantsRows.length > 0
      ? `
      <br clear="all" style="page-break-before:always;" />
      <table style="border-collapse:collapse; font-size:10pt; margin-bottom:10pt;">
        <tr><td style="width:76pt;">${
          letter.includeScheduleAttachment ? 'Lampiran II' : 'Lampiran I'
        }</td><td style="width:12pt;">:</td><td>${escapeHtml(
          letter.hal.replace(/\s+/g, ' ')
        )}</td></tr>
        <tr><td>Nomor</td><td>:</td><td>${escapeHtml(letter.nomor || '-')}</td></tr>
        <tr><td>Tanggal</td><td>:</td><td>${escapeHtml(
          letter.tempatTanggal.replace(/^Purwakarta,\s*/i, '') || '-'
        )}</td></tr>
      </table>
      <div style="text-align:center; font-weight:bold; font-size:11.5pt; margin-bottom:10pt;">
        ${nl2brEscaped(letter.participantsAttachmentTitle.toUpperCase())}
      </div>
      ${
        letter.participantsGroupLabel.trim()
          ? `<div style="font-weight:bold; font-size:10pt;">${escapeHtml(
              letter.participantsGroupLabel
            )}</div>`
          : ''
      }
      ${
        letter.participantsGroupDates.trim()
          ? `<div style="font-size:10pt;">${escapeHtml(letter.participantsGroupDates)}</div>`
          : ''
      }
      ${
        letter.participantsGroupLink.trim()
          ? `<div style="font-size:10pt; margin-bottom:6pt;">Tautan / Link : <a href="${escapeHtml(
              letter.participantsGroupLink
            )}">${escapeHtml(letter.participantsGroupLink)}</a></div>`
          : '<div style="margin-bottom:6pt;"></div>'
      }
      <table style="width:100%; border-collapse:collapse; font-size:10pt;">
        <thead>
          <tr style="background:#E2E8F0; font-weight:bold; text-align:center;">
            <th style="border:1pt solid #000000; padding:5pt; width:30pt;">No</th>
            <th style="border:1pt solid #000000; padding:5pt;">Nama Lengkap</th>
            <th style="border:1pt solid #000000; padding:5pt; width:125pt;">NIP</th>
            <th style="border:1pt solid #000000; padding:5pt;">Unit Kerja</th>
          </tr>
        </thead>
        <tbody>
          ${letter.participantsRows
            .map(
              (r, idx) => `
              <tr>
                <td style="border:1pt solid #000000; padding:5pt; text-align:center;">${idx + 1}</td>
                <td style="border:1pt solid #000000; padding:5pt;">${escapeHtml(r.namaLengkap)}</td>
                <td style="border:1pt solid #000000; padding:5pt; text-align:center;">${escapeHtml(
                  r.nip || '-'
                )}</td>
                <td style="border:1pt solid #000000; padding:5pt; text-align:center;">${escapeHtml(
                  r.unitKerja || '-'
                )}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
      ${signatureHtml}
    `
      : '';

  const fullDocHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(letter.hal || 'Surat RSUD Bayu Asih')}</title>
  <style>
    @page {
      size: A4;
      margin: 1.5cm 2cm 1.8cm 2cm;
    }
    body {
      font-family: "Times New Roman", Times, serif;
      font-size: ${pt}pt;
      color: #000000;
      line-height: 1.45;
    }
    p {
      margin: 0 0 8pt 0;
      text-indent: 24pt;
      text-align: justify;
    }
    table td {
      vertical-align: top;
    }
    ol, ul {
      margin: 4pt 0 8pt 28pt;
    }
  </style>
</head>
<body>
  ${kopHtml}
  ${
    letter.tempatTanggal.trim()
      ? `<div style="text-align:right; margin-bottom:10pt;">${escapeHtml(
          letter.tempatTanggal
        )}</div>`
      : ''
  }
  <table style="border-collapse:collapse; width:100%; margin-bottom:12pt; font-size:${pt}pt;">
    <tr><td style="width:68pt;">Nomor</td><td style="width:12pt;">:</td><td>${escapeHtml(
      letter.nomor || '-'
    )}</td></tr>
    <tr><td>Sifat</td><td>:</td><td>${escapeHtml(letter.sifat || '-')}</td></tr>
    <tr><td>Lampiran</td><td>:</td><td>${escapeHtml(letter.lampiran || '-')}</td></tr>
    <tr><td>Hal</td><td>:</td><td style="font-weight:bold;">${nl2brEscaped(
      letter.hal || '-'
    )}</td></tr>
  </table>
  <div style="margin-bottom:14pt; line-height:1.35;">
    ${nl2brEscaped(letter.kepadaYth)}<br />
    ${letter.kepadaDi.trim() ? `di<br />${escapeHtml(letter.kepadaDi)}` : ''}
  </div>
  <div>${safeBody}</div>
  ${
    letter.closingText.trim()
      ? `<p style="margin-top:8pt;">${escapeHtml(letter.closingText)}</p>`
      : ''
  }
  ${signatureHtml}
  ${
    letter.tembusan.length > 0
      ? `<div style="margin-top:16pt; font-size:${Math.max(10, pt - 1)}pt;">
          <div>Tembusan:</div>
          ${letter.tembusan
            .map((t, i) => `<div style="margin-left:8pt;">${i + 1}. ${escapeHtml(t)}</div>`)
            .join('')}
        </div>`
      : ''
  }
  ${
    letter.footerNote.trim()
      ? `<div style="margin-top:18pt; padding-top:4pt; border-top:0.75pt solid #64748B; font-size:8pt; font-style:italic; text-align:center; color:#334155;">${escapeHtml(
          letter.footerNote
        )}</div>`
      : ''
  }
  ${scheduleHtml}
  ${participantsHtml}
</body>
</html>`;

  const blob = new Blob(['\ufeff', fullDocHtml], { type: 'application/msword;charset=utf-8' });
  const slug =
    (letter.hal || letter.nomor || 'surat-rsud-bayu-asih')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'surat-rsud-bayu-asih';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
