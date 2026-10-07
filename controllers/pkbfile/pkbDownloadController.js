const { PkbDownload, Filedownloadpkb  } = require("../../models");
const ExcelJS = require("exceljs");
const { Op } = require("sequelize");
// Asumsi ini adalah contoh import Anda
const { sql, hrPoolPromise } = require("../../config/mssql3");

// 📋 GET semua data
exports.getAll = async (req, res) => {
  try {
    const data = await PkbDownload.findAll({
      order: [["createdAt", "DESC"]],
    });
    res.status(200).json(data);
  } catch (err) {
    console.error("❌ Gagal ambil data pkb_downloads:", err);
    res.status(500).json({ message: "Gagal memuat data." });
  }
};

// 🔍 GET berdasarkan ID
exports.getById = async (req, res) => {
  try {
    const { id } = req.params;
    const record = await PkbDownload.findByPk(id);
    if (!record) {
      return res.status(404).json({ message: "Data tidak ditemukan." });
    }
    res.status(200).json(record);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Gagal memuat data." });
  }
};

// ➕ CREATE data baru
// exports.create = async (req, res) => {
//   try {
//     const { name, no_kp } = req.body;

//     if (!name || !no_kp) {
//       return res.status(400).json({ message: "Field name dan no_kp wajib diisi." });
//     }

//     // Simpan form ke tabel pkb_downloads
//     const newDownload = await PkbDownload.create({ name, no_kp });

//     // Ambil semua file PKB yang tersedia (dari model filepkb)
//     const files = await Filedownloadpkb.findAll({
//       attributes: ["id", "file", "createdAt"],
//       order: [["createdAt", "DESC"]],
//     });

//     res.status(201).json({
//       message: "Data berhasil disimpan. Silakan pilih file untuk diunduh.",
//       form: newDownload,
//       files,
//     });
//   } catch (err) {
//     console.error("❌ Gagal tambah data:", err);
//     res.status(500).json({ message: "Gagal menyimpan data." });
//   }
// };

// ➕ CREATE data baru (dengan Validasi Akhir ke HRDB)
exports.create = async (req, res) => {
    try {
        const { name, no_kp } = req.body;

        if (!name || !no_kp) {
            return res.status(400).json({ message: "Field Nama dan Nomor KP wajib diisi." });
        }

        // 1. VALIDASI AKHIR ke HRDB
        const pool = await hrPoolPromise; // Pastikan ini pool HRDB
        if (!pool) {
            throw new Error("Koneksi ke HRDB gagal.");
        }
        
        const request = pool.request();
        
        // Menggunakan input() dari mssql untuk menghindari SQL Injection
        request.input("NIK_INPUT", sql.NVarChar, no_kp);
        
        const sqlQuery = `
            SELECT TOP 1
                m.xNo AS NIK_Karyawan,
                m.xName AS Nama_Karyawan
            FROM
                ht_empl AS m WITH(NOLOCK)
            INNER JOIN
                hv_dept AS d WITH(NOLOCK) ON d.sID = m.rDept_ID
            INNER JOIN
                hv_job AS j WITH(NOLOCK) ON j.sID = m.rJob_ID
            INNER JOIN
                ht_empl_pact AS p WITH(NOLOCK) ON p.mID = m.sID
            WHERE
                m.xNo = @NIK_INPUT
                AND m.xDimis BETWEEN 1 AND 10 
                AND p.xIsDef = 1
                AND (
                    p.xEDate >= GETDATE() 
                    OR p.xIsLong = 1
                );
        `;
        
        // Eksekusi kueri
        const result = await request.query(sqlQuery); 
        const hrData = result.recordset;

        if (hrData.length === 0) {
            return res.status(404).json({ message: "Nomor KP tidak ditemukan, tidak aktif, atau kontrak sudah habis." });
        }

        const hrName = hrData[0].Nama_Karyawan;

        // Perbandingan case-insensitive
        if (hrName.toLowerCase() !== name.toLowerCase()) {
            return res.status(400).json({ message: `Nama tidak cocok dengan data Karyawan untuk Nomor KP: ${no_kp}. Nama harus sesuai sama yang ada di Kartu KP PT TLSI` });
        }

        // 2. Simpan log akses ke tabel pkb_downloads (Jika Validasi BERHASIL)
        const newDownload = await PkbDownload.create({ 
            name, 
            no_kp,
            // Opsional: Tambahkan Nama dari HRDB untuk akurasi data log
            hr_name: hrName, 
        });

        // 3. Ambil semua file PKB yang tersedia
        const files = await Filedownloadpkb.findAll({
            attributes: ["id", "file", "createdAt"],
            order: [["createdAt", "DESC"]],
        });

        res.status(201).json({
            message: "Verifikasi berhasil. Silakan unduh file.",
            form: newDownload,
            files,
        });
    } catch (err) {
        console.error("❌ Gagal tambah data:", err.message || err);
        // Tampilkan error yang lebih spesifik di console
        res.status(500).json({ message: "Gagal menyimpan data atau terjadi kesalahan server." });
    }
};

// ✏️ UPDATE data
exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, no_kp } = req.body;

    const record = await PkbDownload.findByPk(id);
    if (!record) {
      return res.status(404).json({ message: "Data tidak ditemukan." });
    }

    record.name = name || record.name;
    record.no_kp = no_kp || record.no_kp;
    await record.save();

    res.status(200).json({ message: "Data berhasil diperbarui.", data: record });
  } catch (err) {
    console.error("❌ Gagal update data:", err);
    res.status(500).json({ message: "Gagal memperbarui data." });
  }
};

// 🗑️ DELETE data
exports.delete = async (req, res) => {
  try {
    const { id } = req.params;

    const record = await PkbDownload.findByPk(id);
    if (!record) {
      return res.status(404).json({ message: "Data tidak ditemukan." });
    }

    await record.destroy();
    res.status(200).json({ message: "Data berhasil dihapus." });
  } catch (err) {
    console.error("❌ Gagal hapus data:", err);
    res.status(500).json({ message: "Gagal menghapus data." });
  }
};

// 📤 EXPORT EXCEL berdasarkan tanggal
exports.exportExcel = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({ message: "Harap isi startDate dan endDate" });
    }

    // Tambahkan rentang waktu harian
    const start = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate}T23:59:59`);

    const data = await PkbDownload.findAll({
      where: {
        createdAt: {
          [Op.between]: [start, end],
        },
      },
      order: [["createdAt", "DESC"]],
    });

    // --- sisanya tetap sama seperti sebelumnya ---
    const ExcelJS = require("exceljs");
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("PKB Downloads");

    worksheet.columns = [
      { header: "No", key: "no", width: 8 },
      { header: "Nama Pengunjung", key: "name", width: 25 },
      { header: "No KP", key: "no_kp", width: 20 },
      { header: "Tanggal", key: "createdAt", width: 22 },
    ];

    data.forEach((item, index) => {
      worksheet.addRow({
        no: index + 1,
        name: item.name,
        no_kp: item.no_kp,
        createdAt: new Date(item.createdAt).toLocaleString("id-ID"),
      });
    });

    worksheet.getRow(1).eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF007BFF" } };
      cell.alignment = { horizontal: "center", vertical: "middle" };
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=PKB_Downloads_${startDate}_to_${endDate}.xlsx`
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error("❌ Gagal export Excel:", err);
    res.status(500).json({ message: "Gagal export Excel." });
  }
};

// 📊 GET jumlah visitor berdasarkan rentang tanggal
exports.getVisitorCount = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    // Validasi parameter
    if (!startDate || !endDate) {
      return res
        .status(400)
        .json({ message: "startDate dan endDate wajib diisi" });
    }

    const totalVisitors = await PkbDownload.count({
      where: {
        createdAt: {
          [Op.between]: [
            new Date(`${startDate} 00:00:00`),
            new Date(`${endDate} 23:59:59`),
          ],
        },
      },
    });

    res.status(200).json({
      startDate,
      endDate,
      totalVisitors,
    });
  } catch (err) {
    console.error("❌ Gagal menghitung visitor:", err);
    res.status(500).json({ message: "Terjadi kesalahan server" });
  }
};

// 🆕 VALIDASI NIK/KP dan Ambil Nama Karyawan
exports.validateNik = async (req, res) => {
  try {
    const { no_kp } = req.body; // Menerima Nomor KP (NIK) dari frontend

    if (!no_kp) {
      return res.status(400).json({ message: "Nomor KP (NIK) wajib diisi." });
    }

    // Kueri SQL yang dimodifikasi untuk validasi NIK
    const sqlQuery = `
        SELECT TOP 1
            m.xNo AS NIK_Karyawan,
            m.xName AS Nama_Karyawan
        FROM
            ht_empl AS m WITH(NOLOCK)
        INNER JOIN
            hv_dept AS d WITH(NOLOCK) ON d.sID = m.rDept_ID
        INNER JOIN
            hv_job AS j WITH(NOLOCK) ON j.sID = m.rJob_ID
        INNER JOIN
            ht_empl_pact AS p WITH(NOLOCK) ON p.mID = m.sID
        WHERE
            m.xNo = @NIK_INPUT
            AND m.xDimis BETWEEN 1 AND 10 
            AND p.xIsDef = 1
            AND (
                p.xEDate >= GETDATE() 
                OR p.xIsLong = 1
            );
    `;

    // Asumsi Anda menggunakan library MSSQL dan passing parameter @NIK_INPUT
    const result = await db_hr.queryMSSQL3(sqlQuery, { NIK_INPUT: no_kp }); // Sesuaikan dengan fungsi mssql3.js Anda

    if (result.length > 0) {
        // Data ditemukan
        const employeeData = result[0];
        return res.json({
            message: "Data karyawan ditemukan.",
            nama: employeeData.Nama_Karyawan // Mengembalikan Nama Karyawan
        });
    } else {
        // Data tidak ditemukan
        return res.status(404).json({ message: "NIK/Nomor KP tidak valid atau data karyawan tidak aktif/kontrak habis." });
    }
  } catch (err) {
    console.error("❌ Gagal validasi NIK:", err);
    res.status(500).json({ message: "Terjadi kesalahan pada server HRDB." });
  }
};