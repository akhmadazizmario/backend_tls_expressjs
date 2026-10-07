function buildPoHtml({
  companyName,
  companyAddress,      // array of string, boleh kosong []
  logoBase64,
  no_memo,
  attention,
  nama_peminta,
  nama_pemimpin,
  nama_kabag,
  nama_checker,
  uniqueItems
}) {
  const tanggalDokumen = new Date().toLocaleDateString('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric'
  });

  const rowsHtml = uniqueItems.map((it, idx) => {
    return `
    <tr>
      <td class="col-no">${idx + 1}</td>
      <td class="col-item">
        <div class="item-name">${it.item_name || '-'}</div>
        <div class="item-spec">${it.spesifikasi || '-'}</div>
      </td>
      <td class="col-keperluan">${it.untuk_apa || '-'}</td>
      <td class="col-center">${it.min_stock} ${it.unit || ''}</td>
      <td class="col-center">${it.max_stock} ${it.unit || ''}</td>
      <td class="col-center">
        ${it.stok_akhir} ${it.unit || ''}
      </td>
      <td class="col-center col-qty"><strong>${it.qty_permintaan} ${it.unit || ''}</strong></td>
    </tr>`;
  }).join('');

  const addressHtml = (companyAddress || [])
    .map(line => `<div class="company-address">${line}</div>`)
    .join('');

  return `
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body {
    font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
    color: #1a1d29;
    /* margin halaman disamakan 0.5in di semua sisi (top/bottom/left/right) */
    padding: 0.5in;
    line-height: 1.5;
    font-size: 10.5pt;
  }

  /* ===== HEADER ===== */
  .header-container {
    display: flex;
    align-items: center;
    gap: 18px;
    padding-bottom: 14px;
    border-bottom: 3px solid #11182c;
  }
  .logo-section { width: 78px; flex-shrink: 0; }
  .logo-section img { width: 78px; height: auto; }
  .logo-placeholder {
    width: 78px; height: 78px; border-radius: 10px;
    background: #eef0f3; display: flex; align-items: center; justify-content: center;
    font-size: 8pt; font-weight: 700; color: #9aa1ac; text-align: center;
  }
  .company-info { flex-grow: 1; text-align: center; }
  .company-name { font-size: 15pt; font-weight: 800; margin: 0 0 3px 0; color: #11182c; letter-spacing: 0.2px; }
  .company-address { font-size: 8.7pt; color: #5b6270; margin: 1px 0; }

  /* ===== TITLE STRIP ===== */
  .title-strip {
    text-align: center;
    margin: 14px 0 12px 0;
  }
  .title-strip .main-title {
    font-size: 15pt; font-weight: 800; letter-spacing: 0.12em;
    color: #11182c; text-transform: uppercase;
  }
  .title-strip .sub-title {
    font-size: 8.5pt; color: #868e96; margin-top: 2px;
  }

  /* ===== META INFO (Attn / From / Tanggal) ===== */
  .meta-section {
    display: flex; justify-content: space-between; align-items: flex-start;
    margin-bottom: 16px;
    font-size: 9.5pt;
  }
  .meta-section p { margin: 2px 0; color: #33384a; }
  .meta-section p strong { color: #11182c; }
  .meta-section .meta-right { text-align: right; color: #33384a; }

  /* ===== OPENING TEXT ===== */
  .opening-text {
    font-size: 9.7pt; color: #33384a; margin-bottom: 12px;
  }

  /* ===== TABLE ===== */
  table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
  thead th {
    background: #868e9641; color: #000000;
    font-size: 7.7pt; font-weight: 700; text-transform: uppercase;
    letter-spacing: 0.03em; text-align: center;
    padding: 9px 6px; border: 1px solid #11182c46;
  }
  tbody td {
    font-size: 9pt; padding: 8px 7px; border: 1px solid #e3e6ea;
    vertical-align: top;
  }
  tbody tr:nth-child(even) { background: #f8f9fb; }
  .col-no { text-align: center; width: 4%; color: #868e96; }
  .col-item { width: 30%; }
  .item-name { font-weight: 700; color: #11182c; }
  .item-spec { font-size: 7.8pt; color: #868e96; margin-top: 1px; }
  .col-center { text-align: center; }
  .col-qty { background: #fff9e6; font-weight: 800; }
  .col-keperluan { width: 18%; font-size: 8.5pt; color: #33384a; }

  /* ===== LEGEND ===== */
  .legend-box {
    font-size: 7.6pt; color: #868e96; background: #f8f9fb;
    border: 1px dashed #dee2e6; border-radius: 8px;
    padding: 6px 12px; margin: 4px 0 10px 0;
  }
  .legend-box b { color: #5b6270; }

  /* ===== CLOSING ===== */
  .closing-text { font-size: 9.5pt; color: #33384a; margin-bottom: 32px; }

  /* ===== SIGNATURES ===== */
  .signature-wrapper {
    display: flex; justify-content: space-between; text-align: center;
    font-size: 8.7pt; gap: 8px;
    margin-top: 50px;
  }
  .sign-box { flex: 1; }
  .sign-role-top {
    font-size: 7.6pt; font-weight: 700; text-transform: uppercase;
    letter-spacing: 0.04em; color: #2c3035; margin-bottom: 2px;
  }
  .sign-space { height: 70px; }
  .sign-name { font-weight: 800; color: #2c3035; padding-top: 4px; }
  .sign-jabatan { font-size: 7.8pt; color: #2c3035; font-style: italic; }

  /* ===== FOOTER ===== */
  .doc-footer {
    margin-top: 22px; padding-top: 8px; border-top: 1px solid #eef0f31e;
    font-size: 7.2pt; color: #adb5bd; text-align: center;
  }

  /* ===== PRINT / PAGE-BREAK RULES =====
     Tidak lagi memaksa tinggi halaman penuh (min-height 267mm) — itu yang
     menyebabkan halaman kosong tambahan + thead ter-print ulang berwarna
     gelap (terlihat seperti bar hitam) saat isi tabel sedikit.
     Sebagai gantinya, konten mengalir alami dan hanya blok kritikal yang
     dijaga agar tidak terpotong di antara halaman. */
  /* Set 0 di sini karena margin sudah diatur lewat body padding (0.5in) di atas —
     kalau @page dan body padding sama-sama diisi, sebagian renderer (mis. yang
     menghormati @page) akan menjumlahkan keduanya jadi margin dobel. */
  @page { margin: 0; }

  .header-container,
  .title-strip,
  .meta-section {
    page-break-inside: avoid;
  }

  table { page-break-inside: auto; }
  thead { display: table-header-group; }   /* header tabel otomatis berulang tiap halaman baru jika tabel panjang */
  tfoot { display: table-footer-group; }
  tbody tr { page-break-inside: avoid; page-break-after: auto; }

  .closing-block {
    margin-top: 10px;
  }
  .signature-wrapper { page-break-inside: avoid; }
  .doc-footer { page-break-inside: avoid; }
</style>
</head>

<body>

  <!-- HEADER -->
  <div class="header-container">
    <div class="logo-section">
      ${logoBase64
        ? `<img src="data:image/jpeg;base64,${logoBase64}" />`
        : `<div class="logo-placeholder">LOGO</div>`}
    </div>
    <div class="company-info">
      <div class="company-name">${companyName}</div>
      ${addressHtml}
    </div>
    <div class="logo-section" style="visibility:hidden;">
      <div class="logo-placeholder"></div>
    </div>
  </div>

  <!-- TITLE -->
  <div class="title-strip">
    <div class="main-title">Purchase Order</div>
  </div>

  <!-- META (Attn / From / Tanggal) -->
  <div class="meta-section">
    <div>
      <p><strong>Attn:</strong> ${attention}</p>
      <p><strong>From:</strong> ${nama_peminta}</p>
    </div>
    <div class="meta-right">
      <p>${tanggalDokumen}</p>
    </div>
  </div>

  <div class="opening-text">
    Dengan hormat,<br> Bersama dengan memo ini, kami mengajukan permohonan order barang untuk stok sebagai berikut:
  </div>

  <!-- TABLE -->
  <table>
    <thead>
      <tr>
        <th>No</th>
        <th>Nama &amp; Spesifikasi Barang</th>
        <th>Kebutuhan</th>
        <th>Min. Stok Pembelian</th>
        <th>Max. Stok Pembelian</th>
        <th>Sisa Stok Saat Ini</th>
        <th>Permintaan</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="closing-block">
    <div class="closing-text">
      Demikian memo ini kami buat. Atas perhatian dan kerjasamanya, kami ucapkan terima kasih
    </div>

    <!-- SIGNATURES -->
    <div class="signature-wrapper mt-4" >
      <div class="sign-box">
        <div class="sign-role-top">Dibuat Oleh,</div>
        <div class="sign-space"></div>
        <div class="sign-name">${nama_peminta}</div>
      </div>
      <div class="sign-box">
        <div class="sign-role-top">Mengetahui,</div>
        <div class="sign-space"></div>
        <div class="sign-name">${nama_kabag}</div>
      </div>
      <div class="sign-box">
        <div class="sign-role-top">Checker,</div>
        <div class="sign-space"></div>
        <div class="sign-name">${nama_checker}</div>
      </div>
      <div class="sign-box">
        <div class="sign-role-top">Menyetujui,</div>
        <div class="sign-space"></div>
        <div class="sign-name">${nama_pemimpin}</div>
      </div>
    </div>
  </div>

</body>
</html>`;
}

module.exports = { buildPoHtml };