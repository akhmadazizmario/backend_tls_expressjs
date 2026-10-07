const { Pelamar, Loker, User } = require('../../models');
const puppeteer = require("puppeteer");
const { PDFDocument } = require("pdf-lib");
const fs = require("fs");
const path = require("path");
const ExcelJS = require("exceljs");
const archiver = require("archiver");
const { Op } = require("sequelize");
const dayjs = require("dayjs");
const transporter = require("../../config/email");

const cron = require("node-cron");
const moment = require("moment-timezone");
const firebaseAdmin = require('firebase-admin');
moment.tz.setDefault("Asia/Jakarta");

// === CRON NOTIFIKASI ===
cron.schedule("0 11 * * *", async () => {
  await sendDailyApplicantNotification("11:00");
});

cron.schedule("0 16 * * *", async () => {
  await sendDailyApplicantNotification("16:00");
});

async function sendDailyApplicantNotification(jam) {
  try {
    console.log(`⏰ RUNNING CRON NOTIF PELAMAR JAM ${jam}...`);

    const todayStart = moment().startOf("day").toDate();
    const todayEnd = moment().endOf("day").toDate();

    const countToday = await Pelamar.count({
      where: {
        createdAt: {
          [Op.between]: [todayStart, todayEnd],
        },
      },
    });

    if (countToday === 0) {
      console.log(`ℹ Tidak ada pelamar hari ini. Notifikasi jam ${jam} dibatalkan.`);
      return;
    }

    const users = await User.findAll({
      attributes: ["fcm_token", "dept"],
      where: {
        fcm_token: { [Op.ne]: null },
        dept: { [Op.in]: ["HRD", "IT"] },
      },
    });

    const tokens = users.map(u => u.fcm_token);

    if (tokens.length === 0) {
      console.log("⚠ Tidak ada token FCM HRD/IT.");
      return;
    }

    await firebaseAdmin.messaging().sendEachForMulticast({
      tokens,
      notification: {
        title: `📢 Pelamar Masuk Hari Ini (${jam})`,
        body: `Hari ini ada ${countToday} pelamar baru.`,
      },
      data: {
        page: "dashboard_pelamar",
        date: moment().format("YYYY-MM-DD"),
      },
    });

    console.log(`📨 Notifikasi pelamar hari ini terkirim jam ${jam}!`);

  } catch (err) {
    console.error("❌ ERROR CRON NOTIF PELAMAR:", err);
  }
}

// Helper untuk filter tanggal
function parseDateRange(req) {
  const from = req.query.from ? dayjs(req.query.from).startOf("day").toDate() : null;
  const to = req.query.to ? dayjs(req.query.to).endOf("day").toDate() : null;
  return { from, to };
}

// GET semua pelamar
exports.getAllPelamar = async (req, res) => {
  try {
    const { from, to } = parseDateRange(req);
    const { posisi, jenis_kelamin } = req.query;

    const where = {};

    if (from && to) {
      where.createdAt = { [Op.between]: [from, to] };
    } else if (from) {
      where.createdAt = { [Op.gte]: from };
    } else if (to) {
      where.createdAt = { [Op.lte]: to };
    }

    if (posisi) {
      where.lokerId = posisi;
    }

    if (jenis_kelamin) {
      where.jenis_kelamin = jenis_kelamin;
    }   

    const pelamar = await Pelamar.findAll({
      include: [{ model: Loker, as: "loker" }],
      where,
      order: [["createdAt", "DESC"]],
    });

    res.json(pelamar);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Gagal mengambil data pelamar" });
  }
};

// GET pelamar by id
exports.getPelamarById = async (req, res) => {
  try {
    const pelamar = await Pelamar.findByPk(req.params.id, {
      include: [{ model: Loker, as: 'loker' }]
    });
    if (!pelamar) return res.status(404).json({ error: 'Pelamar tidak ditemukan' });
    res.json(pelamar);
  } catch (error) {
    res.status(500).json({ error: 'Gagal mengambil pelamar' });
  }
};

// CREATE pelamar
// CREATE pelamar
exports.createPelamar = async (req, res) => {
  try {
    const data = { ...req.body };

    // 📌 WAJIB TERISI SEMUA FIELD
    const requiredFields = [
      "lokerId",
      "nama_lengkap",
      "email",
      "no_hp",
      "nik",
      "jenis_kelamin",
      "tempat_lahir",
      "tanggal_lahir",
      "alamat",
      "posisi",
      "jenjang_pendidikan",
      "nama_sekolah",
      "jurusan",
      // "nilai_sekolah",
      "tinggi_badan",
      "berat_badan",
      "usia",
      "kecamatan",
      "kabupatenkota",
      "provinsi",
      "sumberinfoloker",
      "rt",
      "rw"
    ];

    const emptyFields = requiredFields.filter(
      (field) => !data[field] || data[field].toString().trim() === ""
    );

    if (emptyFields.length > 0) {
      return res.status(400).json({
        error: "Semua data wajib diisi.",
        fields_kosong: emptyFields,
      });
    }

    // 📌 VALIDASI PENGALAMAN TLS
    if (data.pengalaman_kerja_tlsi === 'Ya') {
      if (!data.detail_pengalaman_tls || data.detail_pengalaman_tls.toString().trim() === '') {
        return res.status(400).json({
          error: "Detail pengalaman kerja di TLS wajib diisi karena Anda memilih 'Ya'."
        });
      }
    }

    // 📌 VALIDASI ENUM JENIS KELAMIN
    const allowedGender = ["Laki-laki", "Perempuan"];
    if (!allowedGender.includes(data.jenis_kelamin)) {
      return res.status(400).json({
        error: "Jenis kelamin tidak valid. Pilihan hanya: Laki-laki / Perempuan"
      });
    }

    // 📌 DOKUMEN WAJIB
    if (!req.file) {
      return res.status(400).json({
        error: "Dokumen tambahan wajib diunggah.",
      });
    }

    // Simpan ke direktori lokal (tetap seperti semula)
    data.dokumen_tambahan = `uploads/pelamar/${req.file.filename}`;

    // 🔎 CEK LOKER
    const loker = await Loker.findByPk(data.lokerId);

    if (!loker) {
      return res.status(404).json({ error: "Lowongan tidak ditemukan." });
    }

    if (loker.status.toLowerCase() === "closed") {
      return res.status(400).json({
        error: "Pendaftaran ditutup. Anda tidak dapat melamar.",
      });
    }

    // 📌 VALIDASI KUALIFIKASI JENIS KELAMIN LOKER
    if (loker.gender_target && loker.gender_target !== 'Semua') {
      if (loker.gender_target !== data.jenis_kelamin) {
        return res.status(400).json({
          error: `Mohon maaf, posisi ini khusus diperuntukkan untuk pelamar ${loker.gender_target}.`
        });
      }
    }

    // ❗ CEK DUPLIKASI
    const sudahAda = await Pelamar.findOne({
      where: {
        nik: data.nik,
        lokerId: data.lokerId,
      },
    });

    if (sudahAda) {
      return res.status(400).json({
        error: "Anda sudah melamar pada posisi ini sebelumnya.",
      });
    }

    // ▶ SIMPAN DATA KE DATABASE
    const pelamar = await Pelamar.create(data);

    // -------------------------------------------------------------
    // PROSES COPY DOKUMEN KE NETWORK SHARE
    // -------------------------------------------------------------
    try {
        // Membersihkan karakter ilegal dari input agar aman dijadikan nama folder/file Windows
        const cleanName = (data.nama_lengkap || "Pelamar").replace(/[^a-zA-Z0-9]/g, "_");
        const cleanNik = (data.nik || "000").replace(/[^a-zA-Z0-9]/g, "_");
        const cleanPosisi = (loker.posisi || "Posisi").replace(/[^a-zA-Z0-9]/g, "_");
        const cleanNoHp = (data.no_hp || "000").replace(/[^a-zA-Z0-9]/g, "_");

        // Format Nama Folder: nama_nik_posisi
        const folderNamaNetwork = `${cleanName}_${cleanNik}_${cleanPosisi}`;
        
        // Mengambil ekstensi file asli (misal: .pdf, .jpg)
        const ext = req.file.originalname 
          ? path.extname(req.file.originalname) 
          : path.extname(req.file.filename);
          
        // Format Nama File: nama_nik_posisi_nowhatsapp
        const fileNameNetwork = `${cleanName}_${cleanNik}_${cleanPosisi}_${cleanNoHp}${ext}`;

        // Path lokal (mengikuti struktur direktori dari deletePelamar: naik 2 tingkat folder)
        const originalFilePath = path.join(__dirname, "..", "..", data.dokumen_tambahan);
        
        // Path ke network share
        const networkBaseDir = '//192.168.7.11/HR_Scan/dokumen_pelamar_kerja_web_devihr';
        const targetNetworkDir = `${networkBaseDir}/${folderNamaNetwork}`;

        // Buat folder di Network Share jika belum ada
        if (!fs.existsSync(targetNetworkDir)) {
            fs.mkdirSync(targetNetworkDir, { recursive: true });
        }

        const fullNetworkFilePath = `${targetNetworkDir}/${fileNameNetwork}`;

        // Salin file dari folder lokal ke network share
        fs.copyFileSync(originalFilePath, fullNetworkFilePath);
        console.log(`[LOG] Berhasil menyalin dokumen pelamar ke network share: ${fullNetworkFilePath}`);
    } catch (netErr) {
        // Error handling khusus network share agar tidak menggagalkan proses lamaran utama
        console.error("[ERROR] Gagal menyalin dokumen pelamar ke Network Share:", netErr.message);
    }
    // -------------------------------------------------------------

    // 🌟 Kirim EMAIL NOTIFIKASI
    if (data.email) {
      transporter.sendMail({
        from: `"PT. TRI LESTARI SANDANG INDUSTRI" <${process.env.MAIL_FROM_ADDRESS}>`,
        to: data.email,
        subject: "Terima Kasih | Lamaran Anda Telah Kami Terima",
        html: `
  <div style="font-family: Arial, sans-serif; background: #f5f7fa; padding: 30px;">
    <div style="max-width: 600px; margin: auto; background: white; padding: 25px; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
      <h2 style="text-align:center; color:#0a7c66; margin-top:0;">PT. TRI LESTARI SANDANG INDUSTRI</h2>
      <p>Halo <b>${data.nama_lengkap}</b>,</p>
      <p style="line-height:1.6;">Terima kasih telah melamar pada posisi <b>${loker.posisi}</b> di PT. Tri Lestari Sandang Industri.</p>
      <p style="line-height:1.6;">Lamaran Anda telah kami terima dan akan segera kami proses. Tim HRD kami akan menghubungi Anda jika lolos pada tahap berikutnya.</p>
      <br>
      <div style="background: #e8fdf3; border-left: 6px solid #0a7c66; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
        <p style="margin:0; color:#0a7c66;">
          <b>PERHATIAN:</b><br>
          PT. Tri Lestari Sandang Industri <b>tidak memungut biaya</b> apa pun dalam proses rekrutmen. Jika ada pihak yang meminta pembayaran, <b>itu bukan dari kami</b>.
        </p>
      </div>
      <p style="line-height:1.6;">Salam hormat,<br><b>HRD PT. TLSI</b></p>
    </div>
    <p style="text-align:center; font-size:12px; margin-top:20px; color:#888;">Email ini dikirim secara otomatis. Mohon tidak membalas email ini.</p>
  </div>
`,
      });
      console.log("📨 Email notifikasi berhasil dikirim");
    }

    return res.status(201).json(pelamar);
  } catch (error) {
    console.error("❌ Error createPelamar:", error);
    return res.status(500).json({ error: "Gagal menambahkan pelamar" });
  }
};

// exports.createPelamar = async (req, res) => {
//   try {
//     const data = { ...req.body };

//     // 📌 WAJIB TERISI SEMUA FIELD
//     const requiredFields = [
//       "lokerId",
//       "nama_lengkap",
//       "email",
//       "no_hp",
//       "nik",
//       "jenis_kelamin",
//       "tempat_lahir",
//       "tanggal_lahir",
//       "alamat",
//       "posisi",
//       "jenjang_pendidikan",
//       "nama_sekolah",
//       "jurusan",
//       // "nilai_sekolah",
//       "tinggi_badan",
//       "berat_badan",
//       "usia",
//       "kecamatan",
//       "kabupatenkota",
//       "provinsi",
//       "sumberinfoloker",
//       "rt",
//       "rw"
//     ];

//     const emptyFields = requiredFields.filter(
//       (field) => !data[field] || data[field].toString().trim() === ""
//     );

//     if (emptyFields.length > 0) {
//       return res.status(400).json({
//         error: "Semua data wajib diisi.",
//         fields_kosong: emptyFields,
//       });
//     }

//     // 📌 VALIDASI PENGALAMAN TLS
//     if (data.pengalaman_kerja_tlsi === 'Ya') {
//       if (!data.detail_pengalaman_tls || data.detail_pengalaman_tls.toString().trim() === '') {
//         return res.status(400).json({
//           error: "Detail pengalaman kerja di TLS wajib diisi karena Anda memilih 'Ya'."
//         });
//       }
//     }

//     // 📌 VALIDASI ENUM JENIS KELAMIN
//     const allowedGender = ["Laki-laki", "Perempuan"];
//     if (!allowedGender.includes(data.jenis_kelamin)) {
//       return res.status(400).json({
//         error: "Jenis kelamin tidak valid. Pilihan hanya: Laki-laki / Perempuan"
//       });
//     }

//     // 📌 DOKUMEN WAJIB
//     if (!req.file) {
//       return res.status(400).json({
//         error: "Dokumen tambahan wajib diunggah.",
//       });
//     }

//     data.dokumen_tambahan = `uploads/pelamar/${req.file.filename}`;

//     // 🔎 CEK LOKER
//     const loker = await Loker.findByPk(data.lokerId);

//     if (!loker) {
//       return res.status(404).json({ error: "Lowongan tidak ditemukan." });
//     }

//     if (loker.status.toLowerCase() === "closed") {
//       return res.status(400).json({
//         error: "Pendaftaran ditutup. Anda tidak dapat melamar.",
//       });
//     }

//     // 📌 VALIDASI KUALIFIKASI JENIS KELAMIN LOKER
//     if (loker.gender_target && loker.gender_target !== 'Semua') {
//       if (loker.gender_target !== data.jenis_kelamin) {
//         return res.status(400).json({
//           error: `Mohon maaf, posisi ini khusus diperuntukkan untuk pelamar ${loker.gender_target}.`
//         });
//       }
//     }

//     // ❗ CEK DUPLIKASI
//     const sudahAda = await Pelamar.findOne({
//       where: {
//         nik: data.nik,
//         lokerId: data.lokerId,
//       },
//     });

//     if (sudahAda) {
//       return res.status(400).json({
//         error: "Anda sudah melamar pada posisi ini sebelumnya.",
//       });
//     }

//     // ▶ SIMPAN DATA
//     const pelamar = await Pelamar.create(data);

//     // 🌟 Kirim EMAIL NOTIFIKASI
//     if (data.email) {
//       transporter.sendMail({
//         from: `"PT. TRI LESTARI SANDANG INDUSTRI" <${process.env.MAIL_FROM_ADDRESS}>`,
//         to: data.email,
//         subject: "Terima Kasih | Lamaran Anda Telah Kami Terima",
//         html: `
//   <div style="font-family: Arial, sans-serif; background: #f5f7fa; padding: 30px;">
//     <div style="max-width: 600px; margin: auto; background: white; padding: 25px; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
//       <h2 style="text-align:center; color:#0a7c66; margin-top:0;">PT. TRI LESTARI SANDANG INDUSTRI</h2>
//       <p>Halo <b>${data.nama_lengkap}</b>,</p>
//       <p style="line-height:1.6;">Terima kasih telah melamar pada posisi <b>${loker.posisi}</b> di PT. Tri Lestari Sandang Industri.</p>
//       <p style="line-height:1.6;">Lamaran Anda telah kami terima dan akan segera kami proses. Tim HRD kami akan menghubungi Anda jika lolos pada tahap berikutnya.</p>
//       <br>
//       <div style="background: #e8fdf3; border-left: 6px solid #0a7c66; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
//         <p style="margin:0; color:#0a7c66;">
//           <b>PERHATIAN:</b><br>
//           PT. Tri Lestari Sandang Industri <b>tidak memungut biaya</b> apa pun dalam proses rekrutmen. Jika ada pihak yang meminta pembayaran, <b>itu bukan dari kami</b>.
//         </p>
//       </div>
//       <p style="line-height:1.6;">Salam hormat,<br><b>HRD PT. TLSI</b></p>
//     </div>
//     <p style="text-align:center; font-size:12px; margin-top:20px; color:#888;">Email ini dikirim secara otomatis. Mohon tidak membalas email ini.</p>
//   </div>
// `,
//       });
//       console.log("📨 Email notifikasi berhasil dikirim");
//     }

//     return res.status(201).json(pelamar);
//   } catch (error) {
//     console.error("❌ Error createPelamar:", error);
//     return res.status(500).json({ error: "Gagal menambahkan pelamar" });
//   }
// };

// UPDATE pelamar
exports.updatePelamar = async (req, res) => {
  try {
    const pelamar = await Pelamar.findByPk(req.params.id);
    if (!pelamar) return res.status(404).json({ error: 'Pelamar tidak ditemukan' });

    const data = { ...req.body };
    if (req.file) {
      data.dokumen_tambahan = `uploads/pelamar/${req.file.filename}`;
    }

    await pelamar.update(data);
    res.json(pelamar);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memperbarui pelamar' });
  }
};

// DELETE pelamar
exports.deletePelamar = async (req, res) => {
  try {
    const pelamar = await Pelamar.findByPk(req.params.id);
    if (!pelamar) {
      return res.status(404).json({ error: "Pelamar tidak ditemukan" });
    }

    if (pelamar.dokumen_tambahan) {
      const filePath = path.join(__dirname, "..", "..", pelamar.dokumen_tambahan); 
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        console.log(`File ${filePath} dihapus`);
      }
    }

    await pelamar.destroy();

    res.json({ message: "Pelamar dan dokumen berhasil dihapus" });
  } catch (error) {
    console.error("Gagal hapus pelamar:", error);
    res.status(500).json({ error: "Gagal menghapus pelamar" });
  }
};

// Helper: bangun HTML detail pelamar untuk PDF (dipakai oleh export single & export ZIP)
function buildPelamarDetailHtml(pelamar, logoBase64) {
  return `
<html>
  <head>
    <style>
      body { font-family: Arial, sans-serif; font-size: 12px; }
      .header { text-align: center; margin-bottom: 20px; }
      .header img { height: 60px; }
      .container { width: 100%; }
      .row { display: flex; flex-wrap: wrap; margin-bottom: 10px; }
      .col-6 { flex: 0 0 50%; max-width: 50%; padding: 10px; box-sizing: border-box; }
      .section-title { font-weight: bold; margin-bottom: 8px; font-size: 14px; }
      .detail-row { margin-bottom: 6px; }
      .detail-label { font-weight: bold; display: inline-block; min-width: 150px; }
      .footer { margin-top: 20px; border-top: 1px solid #ccc; padding-top: 10px; }
      a { color: blue; text-decoration: underline; }
    </style>
  </head>
  <body>
    <div class="header">
      <img src="data:image/jpeg;base64,${logoBase64}" />
      <h2>Detail Pelamar</h2>
    </div>

    <div class="container">
      <div class="row">
        <!-- Kolom Kiri -->
        <div class="col-6">
          <div class="section-title">Data Pribadi</div>
          <div class="detail-row"><span class="detail-label">Nama Lengkap:</span> ${pelamar.nama_lengkap}</div>
          <div class="detail-row"><span class="detail-label">Email:</span> ${pelamar.email}</div>
          <div class="detail-row"><span class="detail-label">No HP:</span> ${pelamar.no_hp || '-'}</div>
          <div class="detail-row"><span class="detail-label">NIK:</span> ${pelamar.nik || '-'}</div>
          <div class="detail-row"><span class="detail-label">Jenis Kelamin:</span> ${pelamar.jenis_kelamin || '-'}</div>
          <div class="detail-row"><span class="detail-label">Tempat, Tanggal Lahir:</span> ${pelamar.tempat_lahir || '-'}, ${pelamar.tanggal_lahir || '-'}</div>
          <div class="detail-row"><span class="detail-label">Alamat:</span> ${pelamar.alamat || '-'}</div>
          <div class="detail-row"><span class="detail-label">Usia:</span> ${pelamar.usia || '-'}</div>
          <div class="detail-row"><span class="detail-label">Berat Badan:</span> ${pelamar.berat_badan || '-'}</div>
          <div class="detail-row"><span class="detail-label">Tinggi Badan:</span> ${pelamar.tinggi_badan || '-'}</div>
          <div class="detail-row"><span class="detail-label">Provinsi:</span> ${pelamar.provinsi || '-'}</div>
          <div class="detail-row"><span class="detail-label">Kabupaten/Kota:</span> ${pelamar.kabupatenkota || '-'}</div>
          <div class="detail-row"><span class="detail-label">Kecamatan:</span> ${pelamar.kecamatan || '-'}</div>
        </div>

        <!-- Kolom Kanan -->
        <div class="col-6">
          <div class="section-title">Data Posisi & Pendidikan</div>
          <div class="detail-row"><span class="detail-label">Posisi Dilamar:</span> ${pelamar.loker?.posisi || '-'}</div>
          <div class="detail-row"><span class="detail-label">Jenjang Pendidikan:</span> ${pelamar.jenjang_pendidikan || '-'}</div>
          <div class="detail-row"><span class="detail-label">Nama Sekolah:</span> ${pelamar.nama_sekolah || '-'}</div>
          <div class="detail-row"><span class="detail-label">Jurusan:</span> ${pelamar.jurusan || '-'}</div>
          <div class="detail-row"><span class="detail-label">Nilai:</span> ${pelamar.nilai_sekolah || '-'}</div>
          <br/>
          <div class="section-title">Pengalaman & Informasi</div>
          <div class="detail-row"><span class="detail-label">Pengalaman Kerja TLS:</span> ${pelamar.pengalaman_kerja_tlsi || '-'}</div>
          <div class="detail-row"><span class="detail-label">Detail Pengalaman:</span> ${pelamar.detail_pengalaman_tls || '-'}</div>
        </div>
      </div>

      <!-- Bagian Bawah -->
      <div class="footer">
        <div class="detail-row"><span class="detail-label">Sumber Loker Utama:</span> ${pelamar.sumberinfoloker || '-'}</div>
        <div class="detail-row"><span class="detail-label">Sumber Loker Detail:</span> ${pelamar.sumber_informasidua || '-'}</div>
        <div class="detail-row"><span class="detail-label">Tanggal Lamar:</span> ${new Date(pelamar.createdAt).toLocaleString("id-ID")}</div>
        <div class="detail-row"><b>Dokumen Tambahan:</b><br/>
          ${
            pelamar.dokumen_tambahan
              ? `<a href="http://192.168.7.16:3000/api/${pelamar.dokumen_tambahan}" target="_blank">${pelamar.dokumen_tambahan.split("/").pop()}</a>`
              : 'Tidak ada dokumen'
          }
        </div>
      </div>
    </div>
  </body>
</html>
`;
}

// Helper: generate PDF (biodata + dokumen lampiran digabung) untuk satu pelamar, hasil berupa Buffer.
// Dipakai oleh export single PDF maupun export ZIP (Excel + kumpulan PDF).
async function generatePelamarPdfBuffer(pelamar, logoBase64) {
  const htmlContent = buildPelamarDetailHtml(pelamar, logoBase64);

  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  await page.setContent(htmlContent, { waitUntil: "networkidle0" });

  const biodataPdfBytes = await page.pdf({ format: "A4" });
  await browser.close();

  const dokumenPath = pelamar.dokumen_tambahan
    ? path.resolve(__dirname, `../../${pelamar.dokumen_tambahan}`)
    : null;

  const finalPdf = await PDFDocument.create();

  const biodataDoc = await PDFDocument.load(biodataPdfBytes);
  const biodataPages = await finalPdf.copyPages(biodataDoc, biodataDoc.getPageIndices());
  biodataPages.forEach((p) => finalPdf.addPage(p));

  if (dokumenPath && fs.existsSync(dokumenPath)) {
    const dokumenBytes = fs.readFileSync(dokumenPath);
    const dokumenDoc = await PDFDocument.load(dokumenBytes);
    const dokumenPages = await finalPdf.copyPages(dokumenDoc, dokumenDoc.getPageIndices());
    dokumenPages.forEach((p) => finalPdf.addPage(p));
  }

  const finalPdfBytes = await finalPdf.save();
  return Buffer.from(finalPdfBytes);
}

// EXPORT single PDF
exports.exportSinglePelamarPdf = async (req, res) => {
  try {
    const { id } = req.params;
    const pelamar = await Pelamar.findByPk(id, {
      include: [{ model: Loker, as: "loker" }],
    });

    if (!pelamar) {
      return res.status(404).json({ error: "Pelamar tidak ditemukan" });
    }

    const logoPath = path.resolve(__dirname, "../../public/images/logo.jpg");
    const logoBase64 = fs.readFileSync(logoPath, { encoding: "base64" });

    const pdfBuffer = await generatePelamarPdfBuffer(pelamar, logoBase64);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=pelamar-${pelamar.id}.pdf`
    );
    res.send(pdfBuffer);

  } catch (error) {
    console.error("Error export PDF:", error);
    return res.status(500).json({ error: "Gagal export PDF" });
  }
};

// Helper: bangun where clause umum (tanggal, posisi, jenis kelamin, status TLS) dari query string.
// `overrides` opsional untuk memaksa nilai tertentu tanpa mengubah req.query
// (di Express 5, req.query bersifat read-only / getter-only, jadi TIDAK BOLEH di-assign langsung).
function buildPelamarWhere(req, overrides = {}) {
  const { from, to } = parseDateRange(req);
  const {
    posisi,
    jenis_kelamin,
    pengalaman_kerja_tlsi,
  } = { ...req.query, ...overrides };

  const where = {};

  if (from && to) {
    where.createdAt = { [Op.between]: [from, to] };
  } else if (from) {
    where.createdAt = { [Op.gte]: from };
  } else if (to) {
    where.createdAt = { [Op.lte]: to };
  }

  if (posisi) {
    where.lokerId = posisi;
  }

  if (jenis_kelamin) {
    where.jenis_kelamin = jenis_kelamin;
  }

  if (pengalaman_kerja_tlsi) {
    where.pengalaman_kerja_tlsi = pengalaman_kerja_tlsi;
  }

  return where;
}

// Helper: bangun worksheet "Data Pelamar" dari daftar pelamar (dipakai oleh export excel biasa & export ZIP TLS)
function buildPelamarWorksheet(workbook, pelamarList, sheetName = "Data Pelamar") {
  const worksheet = workbook.addWorksheet(sheetName);

  worksheet.columns = [
      { header: "No", key: "no", width: 5 },
      { header: "Nama Lengkap", key: "nama_lengkap", width: 25 },
      { header: "NIK", key: "nik", width: 25},
      { header: "Email", key: "email", width: 25 },
      { header: "No HP", key: "no_hp", width: 20 },

      { header: "Jenis Kelamin", key: "jenis_kelamin", width: 25 },
      { header: "Tempat Lahir", key: "tempat_lahir", width: 30 },
      { header: "Tanggal Lahir", key: "tanggal_lahir", width: 30 },
      { header: "Tinggi Badan", key: "tinggi_badan", width: 25 },
      { header: "Berat Badan", key: "berat_badan", width: 25 },

      { header: "Alamat", key: "alamat", width: 25 },
      { header: "RT", key: "rt", width: 25 },
      { header: "RW", key: "rw", width: 25 },
      { header: "Usia", key: "usia", width: 25 },
      { header: "Provinsi", key: "provinsi", width: 25 },
      { header: "Kabupaten/Kota", key: "kabupatenkota", width: 25 },
      { header: "Kecamatan", key: "kecamatan", width: 25 },

      { header: "Jenjang Pendidikan", key: "jenjang_pendidikan", width: 25 },
      { header: "Sekolah", key: "nama_sekolah", width: 25 },
      { header: "Jurusan", key: "jurusan", width: 25 },

      { header: "Posisi", key: "posisi", width: 20 },
      { header: "Sumber Loker", key: "sumberinfoloker", width: 25 },
      { header: "Sumber Loker Detail", key: "sumber_informasidua", width: 25 },
      { header: "Pernah Kerja di TLS", key: "pengalaman_kerja_tlsi", width: 20 },
      { header: "Detail Pengalaman TLS", key: "detail_pengalaman_tls", width: 30 },
      { header: "Tanggal Lamar", key: "createdAt", width: 25 },
      { header: "Dokumen Tambahan", key: "dokumen_tambahan", width: 30}
    ];

    pelamarList.forEach((p, idx) => {
      worksheet.addRow({
        no: idx + 1,
        nama_lengkap: p.nama_lengkap,
        nik: p.nik,
        email: p.email,
        no_hp: p.no_hp,
        jenis_kelamin: p.jenis_kelamin,
        
        tempat_lahir: p.tempat_lahir,
        tanggal_lahir: `${p.tanggal_lahir ? dayjs(p.tanggal_lahir).format("DD/MM/YYYY") : "-"}`,
        tinggi_badan: p.tinggi_badan,
        berat_badan: p.berat_badan,
        alamat: p.alamat,
        rt: p.rt,
        rw: p.rw,
        usia: p.usia,
        provinsi: p.provinsi,
        kabupatenkota: p.kabupatenkota,
        kecamatan: p.kecamatan,

        jenjang_pendidikan: p.jenjang_pendidikan,
        nama_sekolah: p.nama_sekolah,
        jurusan: p.jurusan,

        posisi: p.loker ? p.loker.posisi : "-",
        sumberinfoloker: p.sumberinfoloker,
        sumber_informasidua: p.sumber_informasidua || "-",
        pengalaman_kerja_tlsi: p.pengalaman_kerja_tlsi || "-",
        detail_pengalaman_tls: p.detail_pengalaman_tls || "-",
        createdAt: dayjs(p.createdAt).format("DD/MM/YYYY HH:mm"),
        dokumen_tambahan: p.dokumen_tambahan 
          ? { text: p.dokumen_tambahan.split("/").pop(), hyperlink: `http://192.168.7.16:3000/api/${p.dokumen_tambahan}` }
          : "Tidak ada dokumen"
      });
    });

    return worksheet;
}

// EXPORT ke Excel
exports.exportPelamarExcel = async (req, res) => {
  try {
    const where = buildPelamarWhere(req);

    const pelamar = await Pelamar.findAll({
      include: [{ model: Loker, as: "loker" }],
      where,
      order: [["createdAt", "DESC"]],
    });

    const workbook = new ExcelJS.Workbook();
    buildPelamarWorksheet(workbook, pelamar);

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", "attachment; filename=Data-Pelamar.xlsx");

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error("Error export excel:", error);
    res.status(500).json({ error: "Gagal export Excel" });
  }
};

// EXPORT khusus pelamar yang PERNAH KERJA DI TLS -> ZIP berisi Excel + PDF lamaran tiap orang
exports.exportPelamarTlsZip = async (req, res) => {
  try {
    // Paksa filter status TLS = "Ya" via override (JANGAN mutate req.query — read-only di Express 5)
    const where = buildPelamarWhere(req, { pengalaman_kerja_tlsi: "Ya" });

    const pelamar = await Pelamar.findAll({
      include: [{ model: Loker, as: "loker" }],
      where,
      order: [["createdAt", "DESC"]],
    });

    // Guard tambahan: pastikan hanya status "Ya" yang lolos, walau where clause di atas seharusnya sudah cukup
    const pelamarTls = pelamar.filter((p) => p.pengalaman_kerja_tlsi === "Ya");

    if (pelamarTls.length === 0) {
      return res.status(404).json({ error: "Tidak ada pelamar yang pernah kerja di TLS pada filter ini" });
    }

    // 1) Bangun Excel rekap
    const workbook = new ExcelJS.Workbook();
    buildPelamarWorksheet(workbook, pelamarTls, "Pelamar Pernah TLS");
    const excelBuffer = await workbook.xlsx.writeBuffer();

    // 2) Siapkan logo untuk PDF
    const logoPath = path.resolve(__dirname, "../../public/images/logo.jpg");
    const logoBase64 = fs.readFileSync(logoPath, { encoding: "base64" });

    // 3) Siapkan response sebagai stream ZIP
    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=Pelamar-Pernah-TLS-${dayjs().format("YYYYMMDD-HHmmss")}.zip`
    );

    const archive = archiver("zip", { zlib: { level: 9 } });
    archive.on("error", (err) => {
      console.error("Archiver error:", err);
      if (!res.headersSent) res.status(500).json({ error: "Gagal membuat ZIP" });
    });
    archive.pipe(res);

    archive.append(excelBuffer, { name: "Data-Pelamar-Pernah-TLS.xlsx" });

    // 4) Generate PDF tiap pelamar (biodata + dokumen lampiran) lalu masukkan ke folder "Lamaran-PDF" dalam ZIP
    for (const p of pelamarTls) {
      try {
        const pdfBuffer = await generatePelamarPdfBuffer(p, logoBase64);
        const cleanName = (p.nama_lengkap || "pelamar").replace(/[^a-zA-Z0-9]+/g, "_");
        const fileName = `${cleanName}-${p.nik || p.id}-${p.id}.pdf`;
        archive.append(pdfBuffer, { name: `Lamaran-PDF/${fileName}` });
      } catch (pdfErr) {
        console.error(`Gagal generate PDF untuk pelamar id=${p.id}:`, pdfErr.message);
        // lanjut ke pelamar berikutnya, jangan gagalkan seluruh proses
      }
    }

    await archive.finalize();
  } catch (error) {
    console.error("Error export ZIP TLS:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: "Gagal export ZIP pelamar TLS" });
    }
  }
};

// DELETE MASSAL pelamar
exports.deletePelamarMassal = async (req, res) => {
  try {
    let { startDate, endDate } = req.body;

    if (!startDate || !endDate) {
      return res.status(400).json({ 
        error: "startDate dan endDate wajib diisi" 
      });
    }

    startDate = new Date(startDate + " 00:00:00");
    endDate = new Date(endDate + " 23:59:59");

    const pelamars = await Pelamar.findAll({
      where: {
        createdAt: {
          [Op.between]: [startDate, endDate]
        }
      }
    });

    if (pelamars.length === 0) {
      return res.status(404).json({ 
        message: "Tidak ada data pelamar dalam rentang tanggal tersebut" 
      });
    }

    pelamars.forEach(p => {
      if (p.dokumen_tambahan) {
        const filePath = path.join(__dirname, "..", "..", p.dokumen_tambahan);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
          console.log(`File ${filePath} dihapus`);
        }
      }
    });

    await Pelamar.destroy({
      where: {
        createdAt: {
          [Op.between]: [startDate, endDate]
        }
      }
    });

    res.json({
      message: `Berhasil menghapus ${pelamars.length} pelamar`
    });
  } catch (error) {
    console.error("Gagal mass delete:", error);
    res.status(500).json({ error: "Gagal mass delete pelamar" });
  }
};

// DELETE MASSAL pelamar berdasarkan status pernah/tidak pernah kerja di TLS
// body: { status: "Ya" | "Tidak" }  -> "Ya" = pernah kerja di TLS, "Tidak" = tidak pernah kerja di TLS
exports.deletePelamarByTlsStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const allowedStatus = ["Ya", "Tidak"];

    if (!status || !allowedStatus.includes(status)) {
      return res.status(400).json({
        error: "Status wajib diisi dan hanya boleh 'Ya' atau 'Tidak'"
      });
    }

    const pelamars = await Pelamar.findAll({
      where: { pengalaman_kerja_tlsi: status }
    });

    if (pelamars.length === 0) {
      return res.status(404).json({
        message: `Tidak ada data pelamar dengan status pengalaman TLS "${status}"`
      });
    }

    pelamars.forEach(p => {
      if (p.dokumen_tambahan) {
        const filePath = path.join(__dirname, "..", "..", p.dokumen_tambahan);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
          console.log(`File ${filePath} dihapus`);
        }
      }
    });

    await Pelamar.destroy({
      where: { pengalaman_kerja_tlsi: status }
    });

    res.json({
      message: `Berhasil menghapus ${pelamars.length} pelamar dengan status pengalaman TLS "${status}"`
    });
  } catch (error) {
    console.error("Gagal mass delete by status TLS:", error);
    res.status(500).json({ error: "Gagal mass delete pelamar berdasarkan status TLS" });
  }
};